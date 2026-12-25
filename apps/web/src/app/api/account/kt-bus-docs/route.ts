import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { emAbsent } from "@/lib/emergency";
import { ktbDocsOf } from "@/lib/ktbus";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { crossSiteRead } from "@/lib/cross-site";

// GET /api/account/kt-bus-docs: the driver's and the bus's documents for a rider on KAUST Triathlon Transport's bus (the
// user, 2026-12-02 night: "show these for people reserving the bus"), to apply for their KAUST gate pass through their hotel.
// Read through the booking app's customer_kt_bus_docs(p_id, p_token) with the account cookie's id and token: the database
// gives them only to an account holding a live bus or bus + van place, and [] to anyone else. The pictures are never kept:
// no store anywhere on the way (Cache-Control no-store), never in this repository, the browser's storage or a log.
// Answers {ok: true, docs: [{label, img}]}, or {ok: false, error}: "signin", "absent" (no such function yet), "busy",
// "generic". A connection asks 30 a minute at most.
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private, max-age=0" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  const r = await rpcServer<unknown>("customer_kt_bus_docs", { p_id: acct.id, p_token: acct.token }, 15_000);
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) {
    if (emAbsent(r)) return json({ ok: false, error: "absent" }, 404);
    return json({ ok: false, error: /STALE_SESSION|DENIED/.test(r.message) ? "signin" : "generic" }, /STALE_SESSION|DENIED/.test(r.message) ? 401 : 502);
  }
  return json({ ok: true, docs: ktbDocsOf(r.data) });
}
