import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcCall } from "@/lib/booking-server";
import { riderIdOk, savedRidersOf } from "@/lib/booking-xp";
import { cookieValue } from "@/lib/live";
import { ridersRemovable, savedRidersOn } from "@/lib/xp/riders-on";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";
import { crossSiteRead } from "@/lib/cross-site";

// The riders an account keeps (the owner's pick XK03-B, 2026-12-01: "booking = ticking who is coming"), for the booking
// steps' Riders step: GET lists them (customer_riders_list: a name, a height and a usual bike type each, never a frame
// size) and DELETE removes one (customer_rider_remove), both with the id and token from the account cookie only. A new
// rider is kept as the booking is made, by the booking's own route (app/api/booking). A database without these
// functions, a refusal, or no sign-in all answer { ok: false }: the steps then ask for each rider as they always did,
// and say nothing of it. My Account's "Riders I book for" (components/account/AccRiders.tsx) removes through here too.
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const s = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!s || !(await savedRidersOn())) return json({ ok: false });
  const r = await rpcCall<unknown>("customer_riders_list", { p_id: s.id, p_token: s.token });
  const riders = r.error ? null : savedRidersOf(r.data);
  return riders ? json({ ok: true, riders }) : json({ ok: false });
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false }, 403);
  const s = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!s) return json({ ok: false }, 401);
  if (!(await withinLimit(req, "account-save", undefined, s.id))) return json({ ok: false }, 429);
  let id: unknown = null;
  try { id = ((await jsonBody(req)) as { id?: unknown })?.id; } catch { /* no body */ }
  if (!riderIdOk(id)) return json({ ok: false }, 400);
  if (!(await ridersRemovable())) return json({ ok: false }, 409);
  const r = await rpcCall<boolean>("customer_rider_remove", { p_id: s.id, p_token: s.token, p_rider_id: id });
  // false: the account holds no such rider any more, which leaves the list as the rider asked
  return r.error ? json({ ok: false }, r.status === 0 || r.status >= 500 ? 502 : 409) : json({ ok: true });
}
