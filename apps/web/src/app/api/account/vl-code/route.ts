import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { crossSiteRead } from "@/lib/cross-site";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { VL_SESSION_ID, vlCodeOf } from "@/lib/vl-ticket";

// GET /api/account/vl-code?session=<id>: the members' discount code at the organiser's own checkout, for a Victory Lap
// date paid on their website (the booking app's _vkLoad, 2026-12-28; lib/vlap.ts vlKamin). The code is in no page, no
// session row and no file of this site: the database answers it through customer_vl_code(p_id, p_token, p_session) to a
// signed-in Community member alone, and null to anybody else (rentals migration 20261228150000). Asked by the ticket
// itself, with the account cookie's id and token, each time it is drawn: the answer is the account's own and is never
// kept in a shared cache (no-store, private). Answers {code: {code, pct}} or {code: null}: null too when the account is
// signed out, when the database has no such function yet, and on any error, so the ticket shows no code and nothing breaks.
// Another site's page may not ask (lib/cross-site.ts).
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ code: null });
  const session = new URL(req.url).searchParams.get("session") ?? "";
  if (!VL_SESSION_ID.test(session)) return json({ code: null }, 400);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ code: null }, 429);
  const r = await rpcServer<unknown>("customer_vl_code", { p_id: acct.id, p_token: acct.token, p_session: session });
  return json({ code: r.status >= 200 && r.status < 300 ? vlCodeOf(r.data) : null });
}
