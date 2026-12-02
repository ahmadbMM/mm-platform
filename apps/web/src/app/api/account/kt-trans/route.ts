import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { emAbsent } from "@/lib/emergency";
import { ktbOptBody } from "@/lib/ktbus";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";

// POST /api/account/kt-trans {entryId, opt}: a member on KAUST Triathlon Transport picks or changes their option on their
// ticket (TicketCard, KtbusKnow): 'bus', 'van' or 'both', through the booking app's customer_set_kt_trans (rentals migration
// 20261202160000) with the account cookie's id and token, as the booking app's own ticket does. The database checks the
// rest and sets the price from the option (100, 50 or 135 SAR): the row is the account's own live transport booking, the
// account a Community member (NOT_MEMBER), the option one of the three (BAD_OPT), and not once staff confirmed the payment
// (PAID); a token that is no longer the account's is DENIED. Answers {ok: true}, or {ok: false, error}: "invalid" for a body it cannot read, "absent" when the database has no
// such function yet, "signin" when the account is signed out, "paid" once staff confirmed the transfer, "bus_full" when the bus's seats are taken (BUS_FULL), "refused" when the
// database would not change the row, "busy" or "generic". Only this site's pages may call it; a connection sends 30 a
// minute at most.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await req.json(); } catch { /* empty body */ }
  const b = ktbOptBody(body);
  if (!b) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcServer<unknown>("customer_set_kt_trans", { p_id: acct.id, p_token: acct.token, p_entry: b.entryId, p_opt: b.opt });
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) {
    if (emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
    if (/\bPAID\b/.test(r.message)) return json({ ok: false, error: "paid" }, 409);
    // the bus's seats are taken (2026-12-02, 15 seats): the van is still open
    if (/BUS_FULL/.test(`${r.message} ${r.details ?? ""}`)) return json({ ok: false, error: "bus_full" }, 409);
    if (/STALE_SESSION|NOT_AUTH|DENIED/.test(r.message)) return json({ ok: false, error: "signin" }, 401);
    if (/NOT_MEMBER|NOT_KTBUS|BAD_OPT/.test(r.message)) return json({ ok: false, error: "refused" }, 409);
    return json({ ok: false, error: /RATE_LIMITED/.test(r.message) ? "busy" : "generic" }, /RATE_LIMITED/.test(r.message) ? 429 : 502);
  }
  // false or an {ok:false} answer: the token is no longer the account's, or the row is not one it would change
  const d = r.data as { ok?: unknown } | boolean | null;
  if (d === false || (d && typeof d === "object" && d.ok === false)) return json({ ok: false, error: "refused" }, 409);
  return json({ ok: true });
}
