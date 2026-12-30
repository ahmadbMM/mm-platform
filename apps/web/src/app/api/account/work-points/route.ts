import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";
import { crossSiteRead } from "@/lib/cross-site";

// GET /api/account/work-points: the signed-in account's points, the levels they reach, a new code's last day and the
// codes not used yet (customer_work_points, the booking app's own), for the Volunteering card's "Get my code".
// POST {points}: a code for that level (customer_work_redeem): {ok: true, code, pct, expires_at}, or {ok: false, error}:
// "short" (not enough points any more), "changed" (the levels changed, or the rule is off), "signin", "busy" or "generic".
// Only this site's pages may call it.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const r = await rpcServer<Record<string, unknown>>("customer_work_points", { p_id: acct.id, p_token: acct.token });
  if (r.status !== 200) return json({ error: "generic" }, 502);
  if (!r.data) return json({ error: "signin" }, 401); // the token is no longer the account's
  const d = r.data;
  return json({ points: Number(d.points) || 0, levels: Array.isArray(d.levels) ? d.levels : [], until: typeof d.until === "string" ? d.until : null, codes: Array.isArray(d.codes) ? d.codes : [] });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const points = body && typeof body === "object" ? (body as Record<string, unknown>).points : undefined;
  if (typeof points !== "number" || !Number.isFinite(points) || points <= 0) return json({ ok: false, error: "changed" }, 400);
  const r = await rpcServer<{ ok?: boolean; reason?: string; code?: string; pct?: number; expires_at?: string }>("customer_work_redeem", { p_id: acct.id, p_token: acct.token, p_points: points });
  if (r.status !== 200 || !r.data) return json({ ok: false, error: "generic" }, 502);
  if (r.data.ok && r.data.code) return json({ ok: true, code: r.data.code, pct: r.data.pct ?? null, expires_at: r.data.expires_at ?? null });
  const why = r.data.reason;
  return why === "auth" ? json({ ok: false, error: "signin" }, 401) : json({ ok: false, error: why === "short" ? "short" : "changed" }, 409);
}
