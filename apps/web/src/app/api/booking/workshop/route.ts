import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { forVisitor, rpcServer } from "@/lib/account";
import { TOO_BIG, jsonCapped } from "@/lib/capped-body";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";

// POST /api/booking/workshop {p}: a workshop request (workshop_request) carrying a code that belongs to the signed-in
// rider (promo_codes.customer_id), sent with the rider's own id and token from the cookie, so the database knows whose
// code it is (_promo_valid). Any other request the Workshop form sends to workshop_request itself, with the public key.
// Metered here per account and names the rider's address to the database, as /api/booking/promo. Only this site's own
// pages may call it. The answer is workshop_request's own: {ok, ref, repeat} or {ok: false, error}.
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_BODY = 8_000;

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return json({ ok: false, error: "generic" }, 413);
  const b = await jsonCapped(req, MAX_BODY); // read no further than the cap, whatever the header says
  if (b === TOO_BIG) return json({ ok: false, error: "generic" }, 413);
  const p: unknown = b && typeof b === "object" ? (b as { p?: unknown }).p : null;
  if (!p || typeof p !== "object" || Array.isArray(p)) return json({ ok: false, error: "generic" }, 400);
  const r = await rpcServer<Record<string, unknown>>("workshop_request", forVisitor(req, { p: { ...(p as Record<string, unknown>), customer_id: acct.id, token: acct.token } }));
  if (r.status !== 200 || !r.data || typeof r.data !== "object") return json({ ok: false, error: "generic" }, 502);
  return json(r.data);
}
