import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { forVisitor, rpcServer } from "@/lib/account";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";

// POST /api/booking/workshop {p}: a workshop request (workshop_request) carrying a code that belongs to the signed-in
// rider (promo_codes.customer_id), sent with the rider's own id and token from the cookie, so the database knows whose
// code it is (_promo_valid). Any other request the Workshop form sends to workshop_request itself, with the public key.
// Metered here per connection and names the rider's address to the database, as /api/booking/promo. Only this site's own
// pages may call it. The answer is workshop_request's own: {ok, ref, repeat} or {ok: false, error}.
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_BODY = 8_000;

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check"))) return json({ ok: false, error: "busy" }, 429);
  let p: unknown = null;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ ok: false, error: "generic" }, 413);
    p = (JSON.parse(raw) as { p?: unknown })?.p;
  } catch { /* not JSON */ }
  if (!p || typeof p !== "object" || Array.isArray(p)) return json({ ok: false, error: "generic" }, 400);
  const r = await rpcServer<Record<string, unknown>>("workshop_request", forVisitor(req, { p: { ...(p as Record<string, unknown>), customer_id: acct.id, token: acct.token } }));
  if (r.status !== 200 || !r.data || typeof r.data !== "object") return json({ ok: false, error: "generic" }, 502);
  return json(r.data);
}
