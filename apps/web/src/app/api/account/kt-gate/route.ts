import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { emAbsent } from "@/lib/emergency";
import { ktbGateBody } from "@/lib/ktbus";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";

// POST /api/account/kt-gate {entryId, yes}: a member on KAUST Triathlon Transport says on their ticket that they have KAUST
// gate access now ("I have it now", 2026-12-02), through the booking app's customer_set_kt_gate(p_id, p_token, p_entry,
// p_yes) with the account cookie's id and token. The database checks the rest: the row is the account's own live transport
// booking. Answers {ok: true}, or {ok: false, error}: "invalid" for a body it cannot read, "absent" when the database has no
// such function yet, "signin" when the account is signed out, "refused" when the database would not change the row, "busy"
// or "generic". Only this site's pages may call it; a connection sends 30 a minute at most.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const b = ktbGateBody(body);
  if (!b) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcServer<unknown>("customer_set_kt_gate", { p_id: acct.id, p_token: acct.token, p_entry: b.entryId, p_yes: b.yes });
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) {
    if (emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
    if (/STALE_SESSION|NOT_AUTH|DENIED/.test(r.message)) return json({ ok: false, error: "signin" }, 401);
    if (/NOT_KTBUS|NOT_MEMBER/.test(r.message)) return json({ ok: false, error: "refused" }, 409);
    return json({ ok: false, error: /RATE_LIMITED/.test(r.message) ? "busy" : "generic" }, /RATE_LIMITED/.test(r.message) ? 429 : 502);
  }
  const d = r.data as { ok?: unknown } | boolean | null;
  if (d === false || (d && typeof d === "object" && d.ok === false)) return json({ ok: false, error: "refused" }, 409);
  return json({ ok: true });
}
