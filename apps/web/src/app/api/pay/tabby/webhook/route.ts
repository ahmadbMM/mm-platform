import { jsonBody } from "@/lib/capped-body";
import { payView, unsettled } from "@/lib/pay/server";
import { isTabbyId, TABBY_HOOK_HEADER, tabbyHookOk, tabbyLetGo, tabbySettle } from "@/lib/pay/tabby";
import { storeEnv } from "@/lib/store-api";

// POST /api/pay/tabby/webhook: Tabby's webhook (F84), registered with the header X-Webhook-Secret =
// TABBY_WEBHOOK_SECRET (lib/pay/tabby.ts says how). It catches a shopper who approved on Tabby's page and never came
// back. The header is compared in constant time; the body's own copy of the payment is never believed (the payment is
// read from Tabby by its id, then captured and settled). The settle is waited for: when Tabby or the database could not
// be reached it answers 503, so Tabby sends the webhook again (up to 4 more times); it used to answer 200 first and a
// settle that failed was never tried again (full review 2026-12-24). One that never lands is caught by the reconcile run,
// which asks Tabby itself (lib/pay/tabby.ts tabbyReconcile).
export const dynamic = "force-dynamic";

type Hook = { id?: unknown; status?: unknown; order?: { reference_id?: unknown } };

export async function POST(req: Request) {
  const env = storeEnv();
  if (!tabbyHookOk(req.headers.get(TABBY_HOOK_HEADER), env)) return new Response("forbidden", { status: 401 });
  let h: Hook = {};
  try { h = (await jsonBody(req)) as Hook; } catch { return new Response("bad request", { status: 400 }); }
  const id = typeof h.id === "string" ? h.id : "";
  const pay = typeof h.order?.reference_id === "string" ? h.order.reference_id : "";
  // (a refund made on Tabby's own dashboard comes as "closed" once more, and is recorded as made there: 2026-12-25)
  if (isTabbyId(id) && /^[0-9a-f-]{36}$/i.test(pay) && /^(authorized|closed)$/i.test(String(h.status ?? ""))) {
    const done = await payView(pay).then((v) => tabbySettle(pay, id, "webhook", v, env)).catch(() => null);
    if (unsettled(done)) return new Response("try again", { status: 503 });
    await tabbyLetGo(pay, id, done, env); // another approval of this order's, from an earlier try
  }
  return new Response("ok");
}
