import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { helpAsk, readHelp } from "@/lib/arrive-help";
import { jsonBody } from "@/lib/capped-body";
import { crossSiteRead } from "@/lib/cross-site";
import { emAbsent } from "@/lib/emergency";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";

// Help when I arrive (lib/arrive-help.ts), for the signed-in account's own page (components/account/ArriveHelp.tsx).
// GET   {signedIn: false} | {signedIn: true, help: {kinds, on} | null}: customer_help; null on a database without it.
// POST  {kinds, yes} saves the ticks with the rider's yes, or clears them with none (customer_help_set): {ok: true, kinds}
//       | {ok: false, error: gone (a kind no longer offered) | signin | busy | bad | generic}.
// Health information: nothing here is logged, the answers are never cached, and only this site's pages may ask or save.
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const s = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!s) return json({ signedIn: false });
  if (!(await withinLimit(req, "account-check", undefined, s.id))) return json({ error: "busy" }, 429);
  const r = await rpcServer<unknown>("customer_help", { p_id: s.id, p_token: s.token });
  if (r.status >= 400 && emAbsent(r)) return json({ signedIn: true, help: null });
  if (r.status !== 200) return json({ error: "generic" }, 502);
  if ((r.data as { error?: unknown } | null)?.error === "denied") return json({ signedIn: false });
  return json({ signedIn: true, help: readHelp(r.data) });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const s = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!s) return json({ ok: false, error: "signin" }, 401);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const ask = helpAsk(body);
  if (!ask) return json({ ok: false, error: "bad" }, 400);
  if (!(await withinLimit(req, "account-save", undefined, s.id))) return json({ ok: false, error: "busy" }, 429);
  const r = await rpcServer<{ ok?: unknown; error?: unknown; kinds?: unknown }>("customer_help_set", { p_id: s.id, p_token: s.token, p_kinds: ask.kinds, p_yes: ask.yes });
  if (r.status !== 200) return json({ ok: false, error: "generic" }, 502);
  const saved = readHelp({ ...(r.data && typeof r.data === "object" ? r.data : {}), on: [] });
  if (saved) return json({ ok: true, kinds: saved.kinds });
  const e = r.data?.error;
  return e === "denied" ? json({ ok: false, error: "signin" }, 401) : json({ ok: false, error: e === "gone" ? "gone" : "generic" }, e === "gone" ? 409 : 502);
}
