import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { announceAnswer, announceBody } from "@/lib/announce-ask";
import { emAbsent } from "@/lib/emergency";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";

// POST /api/account/announce: "Tell me when it is announced" on a kind's page with no date (lib/announce-ask.ts, XpAnnounce),
// with the account cookie's id and token, as /api/account/remind does for a date's opening: {op: "mine"} answers
// {ok: true, kinds}, {op: "set", kind, on} answers {ok: true, on}. Or {ok: false, error}: "invalid" for a body it cannot
// read, "none" (a kind not shown to this account), "absent" when the database has no such function yet (the button is not
// drawn), "signin", "busy" or "generic". Only this site's pages may call it; it counts in the account's saves' meter.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const b = announceBody(body);
  if (!b) return json({ ok: false, error: "invalid" }, 400);
  const r = b.op === "mine"
    ? await rpcServer<unknown>("announce_asks_mine", { p_id: acct.id, p_token: acct.token })
    : await rpcServer<unknown>("announce_ask_set", { p_id: acct.id, p_token: acct.token, p_kind: b.kind, p_on: b.on });
  if (r.status >= 400 && r.status < 500 && emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
  if (r.status === 0 || r.status >= 400) return json({ ok: false, error: "generic" }, 502);
  const a = announceAnswer(b.op, r.data);
  return json(a, a.ok ? 200 : a.error === "signin" ? 401 : a.error === "none" ? 409 : 502);
}
