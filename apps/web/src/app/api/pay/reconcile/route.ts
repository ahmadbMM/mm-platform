import { payEnv } from "@/lib/pay/config";
import { safeEqual } from "@/lib/pay/moyasar";
import { reconcile } from "@/lib/pay/server";
import { tabbyReconcile, tabbyRefundHeld } from "@/lib/pay/tabby";
import { storeEnv } from "@/lib/store-api";

// POST /api/pay/reconcile: the Worker's own cron (site.js scheduled, every 5 minutes) asks Moyasar, and Tabby about the
// store orders sent to it, about payments still open or let go, and confirms card refunds left pending. Only the Worker
// itself calls it: the request carries the server key.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const env = payEnv();
  const k = req.headers.get("x-pay-key") ?? "";
  if (!env.PAY_SERVER_KEY || !safeEqual(k, env.PAY_SERVER_KEY)) return new Response("forbidden", { status: 403 });
  const store = storeEnv();
  const r = await reconcile(env, (rf) => tabbyRefundHeld(rf, store), (pay, moyasar) => tabbyReconcile(pay, moyasar, store));
  return Response.json(r, { headers: { "cache-control": "no-store" } });
}
