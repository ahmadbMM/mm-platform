import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { forVisitor, rpcServer } from "@/lib/account";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { isTrackToken, trackItems } from "@/lib/learn-track";
import { builtCall } from "@/lib/rpc-types";
import { jsonBody } from "@/lib/capped-body";
import { crossSiteRead } from "@/lib/cross-site";

// A Learn to ride sign-up's status page (components/learn/LearnTrack.tsx; lib/learn-track.ts).
//
// GET /api/account/learn-track: the signed-in account's newest sign-ups (customer_learn_track with the account
// cookie), so the form can point to one still open. {signedIn: false}, or {signedIn: true, items}.
//
// POST /api/account/learn-track {track, id?, token?}: the sign-up's status (learn_track), metered per visitor by the
// database. The account asked with it is the session the learn form holds in its page (id, token), else the account
// cookie's: only the sign-up's own account gets the changes staff asked for and their link. Only this site's pages
// may call it.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ signedIn: false });
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const r = await rpcServer<unknown>("customer_learn_track", { p_id: acct.id, p_token: acct.token });
  return json({ signedIn: true, items: trackItems(r.data) ?? [] });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  let b: Record<string, unknown> = {};
  try { const x = (await jsonBody(req)) as unknown; if (x && typeof x === "object") b = x as Record<string, unknown>; } catch { /* empty body */ }
  if (!isTrackToken(b.track)) return json({ ok: false, error: "gone" });
  const page = typeof b.id === "string" && typeof b.token === "string" && b.id.length <= 64 && b.token.length <= 200 ? { id: b.id, token: b.token } : null;
  const acct = page ?? decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  const r = await rpcServer<unknown>(...forVisitor(req, ...builtCall("learn_track", { p_token: b.track, ...(acct ? { p_cid: acct.id, p_ctoken: acct.token } : {}) })));
  // learn_track's own answer, which the page reads (readLearnTrack); none at all is a server it could not reach
  return json(r.data && typeof r.data === "object" ? r.data : { ok: false, error: "network" });
}
