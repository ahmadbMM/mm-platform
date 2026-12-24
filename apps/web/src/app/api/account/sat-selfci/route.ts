import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { emAbsent } from "@/lib/emergency";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { selfCiAnswer, selfCiBody } from "@/lib/sat-selfci";
import { jsonBody } from "@/lib/capped-body";

// POST /api/account/sat-selfci {booking, code, lat, lng, acc}: self check-in on a Saturday ride's ticket (TicketCard,
// TicketSelfCheckIn; the booking app's _sr3mGo, 2026-12-13), through customer_sat_selfci (rentals migration 20261213220000)
// with the account cookie's id and token, and the poster's code the camera read or the phone's position (either one is
// enough since rentals migration 20261224235000; both may come). The database decides
// everything (the booking is the account's, a Saturday ride on, an active Community member, an approved place not checked in,
// the window, the code, the distance) and writes nothing when it refuses. Answers {ok: true, at}, or {ok: false, error}
// with the database's word (denied, booking, member, place, window with f and t, code, point, location, far), "invalid"
// for a body it cannot read, "absent" when the database has no such function yet, "signin" when the account is signed
// out, "busy" or "generic". Only this site's pages may call it; a connection sends 30 a minute at most.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const b = selfCiBody(body);
  if (!b) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcServer<unknown>("customer_sat_selfci", {
    p_id: acct.id, p_token: acct.token, p_booking: b.booking, p_code: b.code, p_lat: b.lat, p_lng: b.lng, p_acc: b.acc,
  });
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) return emAbsent(r) ? json({ ok: false, error: "absent" }, 404) : json({ ok: false, error: "generic" }, 502);
  const a = selfCiAnswer(r.data);
  if (a.ok) return json(a);
  return json(a, a.error === "denied" ? 401 : a.error === "generic" ? 502 : 409);
}
