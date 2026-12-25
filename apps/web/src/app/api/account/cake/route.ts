import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { photoBase } from "@/lib/account-profile";
import { emAbsent } from "@/lib/emergency";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { cakeChoice, cakeOf, cakePicOk, cakeRefusal } from "@/lib/cake";
import { jsonBody } from "@/lib/capped-body";
import { crossSiteRead } from "@/lib/cross-site";

// GET /api/account/cake: what goes on the signed-in account's birthday cake (lib/cake.ts), read through customer_cake with
// the account cookie's id and token: {signedIn: true, asked, choice, pic}, asked being the database's own (a live
// Community member with no answer). Signed out it answers from the cookie alone; a token that is no longer the account's
// (no row) is signed out too. A database without the function: {signedIn: true, asked: false, choice: null, pic: null,
// absent: true}. A connection asks 30 times a minute at most (lib/rate-limit.ts; past that, 429). My Account reads it
// server-side itself.
//
// POST /api/account/cake {choice: "pic", pic} or {choice: "name"}: saves it through customer_set_cake. The picture is one
// /api/account/cake/picture stored first, an address of this site's own photos bucket under p/. Answers {ok: true}, or
// {ok: false, error}: "refused" with problem "pick" (neither choice) or "pic" ('pic' without a picture the database
// takes), "absent" when the database cannot store it yet, "signin" when the account's session has ended, "busy" or
// "generic". Only this site's pages may call it.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ signedIn: false });
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const r = await rpcServer<unknown[]>("customer_cake", { p_id: acct.id, p_token: acct.token });
  if (r.status >= 400 && emAbsent(r)) return json({ signedIn: true, asked: false, choice: null, pic: null, absent: true });
  if (!Array.isArray(r.data)) return json({ error: "generic" }, 502);
  const row = cakeOf(r.data[0]);
  if (!row) return json({ signedIn: false });
  return json({ signedIn: true, asked: row.asked, choice: row.choice, pic: row.pic });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const choice = cakeChoice(b.choice);
  if (!choice) return json({ ok: false, error: "refused", problem: "pick" }, 400);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const pic = choice === "pic" ? b.pic : null;
  if (choice === "pic" && !cakePicOk(pic, url ? photoBase(url) : undefined)) return json({ ok: false, error: "refused", problem: "pic" }, 400);
  const r = await rpcServer<boolean>("customer_set_cake", { p_id: acct.id, p_token: acct.token, p_choice: choice, p_pic: pic });
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) {
    if (emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
    const bad = cakeRefusal(r);
    if (bad) return json({ ok: false, error: "refused", problem: bad }, 400);
    const busy = /RATE_LIMITED/.test(r.message);
    return json({ ok: false, error: busy ? "busy" : "generic" }, busy ? 429 : 502);
  }
  // false: the token is no longer the account's (its session ended)
  if (r.data !== true) return json({ ok: false, error: "signin" }, 401);
  return json({ ok: true });
}
