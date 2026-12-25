import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { heightToSize } from "@/lib/booking";
import { jsonBody } from "@/lib/capped-body";
import { emAbsent } from "@/lib/emergency";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { t100BikeAsk } from "@/lib/t100";

// POST /api/account/t100-bike {entryId, type, height}: the bike type and the height of the rider's own T100 registration,
// from its ticket (components/booking/T100Bike.tsx), through customer_t100_bike (rentals 20261227230000). The frame size is
// the owner's chart's, as in the booking app. The database checks the rest and answers what it kept.
// {ok: true} | {ok: false, error: late | early | full | changed (the row or its race is another by now) | signin | busy |
// invalid | absent (no such function yet) | generic}.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const s = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!s) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-save", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const b = t100BikeAsk(body);
  if (!b) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcServer<{ ok?: unknown; error?: unknown }>("customer_t100_bike", {
    p_id: s.id, p_token: s.token, p_entry_id: b.entryId, p_type: b.type, p_height: b.height, p_size: b.height ? heightToSize(b.height, b.type) : "",
  });
  if (r.status >= 400 && r.status < 500 && emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
  if (r.status !== 200) return json({ ok: false, error: /RATE_LIMITED/.test(r.message) ? "busy" : "generic" }, /RATE_LIMITED/.test(r.message) ? 429 : 502);
  if (r.data?.ok === true) return json({ ok: true });
  const e = r.data?.error;
  if (e === "denied") return json({ ok: false, error: "signin" }, 401);
  if (e === "late" || e === "early" || e === "full") return json({ ok: false, error: e }, 409);
  return json({ ok: false, error: e === "gone" || e === "bad" ? "changed" : "generic" }, 409);
}
