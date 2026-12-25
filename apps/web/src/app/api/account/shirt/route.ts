import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { emAbsent } from "@/lib/emergency";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { shirtClean, shirtOf, shirtRefused } from "@/lib/shirt";
import { jsonBody } from "@/lib/capped-body";
import { crossSiteRead } from "@/lib/cross-site";

// GET /api/account/shirt: the signed-in account's T-shirt size (lib/shirt.ts), read through customer_shirt with the
// account cookie's id and token, for the booking step of a ride that asks it (ShirtPick: the size held is picked already)
// and the check-up (FixGateLoader): {signedIn: true, size, asked}, asked being the database's own (a booked ride asks it
// and none is held). Signed out it answers from the cookie alone; a token that is no longer the account's (no row) is
// signed out too. A database without the function: {signedIn: true, size: null, asked: false, absent: true}. A connection
// asks 30 times a minute at most (lib/rate-limit.ts; past that, 429). My Account reads it server-side itself.
//
// POST /api/account/shirt {size: "XS" | "S" | "M" | "L" | "XL" | "2XL" | ""}: saves it through customer_set_shirt ('' clears
// it, which My Account allows: the size is optional there). Answers {ok: true, size}, or {ok: false, error}: "refused" with
// problem "size" (not one of the six) or "owed" (cleared while a booked ride asks it: the database's BAD_INPUT 'shirt'),
// "absent" when the database cannot store it yet, "signin" when the account's session has ended, "busy" or "generic".
// Only this site's pages may call it.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ signedIn: false });
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const r = await rpcServer<unknown[]>("customer_shirt", { p_id: acct.id, p_token: acct.token });
  if (r.status >= 400 && emAbsent(r)) return json({ signedIn: true, size: null, asked: false, absent: true });
  if (!Array.isArray(r.data)) return json({ error: "generic" }, 502);
  const row = shirtOf(r.data[0]);
  if (!row) return json({ signedIn: false });
  return json({ signedIn: true, size: row.size, asked: row.asked });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>).size : undefined;
  const clear = raw === "" || raw === null;
  const size = shirtClean(raw);
  if (!clear && !size) return json({ ok: false, error: "refused", problem: "size" }, 400);
  const r = await rpcServer<boolean>("customer_set_shirt", { p_id: acct.id, p_token: acct.token, p_size: size ?? "" });
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) {
    if (emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
    if (shirtRefused(r)) return json({ ok: false, error: "refused", problem: clear ? "owed" : "size" }, 400);
    const busy = /RATE_LIMITED/.test(r.message);
    return json({ ok: false, error: busy ? "busy" : "generic" }, busy ? 429 : 502);
  }
  // false: the token is no longer the account's (its session ended)
  if (r.data !== true) return json({ ok: false, error: "signin" }, 401);
  return json({ ok: true, size });
}
