import { sameOrigin } from "@/lib/account-core";
import { jsonBody } from "@/lib/capped-body";
import { json } from "@/lib/pay/http";
import { MOYASAR_ID } from "@/lib/pay/moyasar";
import { payView, settleById } from "@/lib/pay/server";
import { tabbyLetGo } from "@/lib/pay/tabby";
import { withinLimit } from "@/lib/rate-limit";
import { storeEnv } from "@/lib/store-api";

// POST /api/pay/attach {pay, id}: the payment form's on_completed, right after Moyasar made the payment
// and before 3-D Secure (Moyasar: "highly recommended to save the payment ID before redirecting"). This
// server fetches it and records it against ours (Apple Pay and STC Pay are already paid here, and are
// settled at once). Best effort: the return page, the webhook and the reconcile run do the same. Counted by the payment, as
// its return is (lib/rate-limit.ts): on a venue's Wi-Fi the others' requests used up the thirty a minute and the id was
// never saved. Our own payment is read first, so a made-up one never reaches Moyasar (review of 2026-12-25).
export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false }, 403);
  let b: { pay?: unknown; id?: unknown } = {};
  try { b = ((await jsonBody(req)) ?? {}) as typeof b; } catch { /* empty */ }
  const pay = typeof b.pay === "string" ? b.pay : "", id = typeof b.id === "string" ? b.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(pay) || !MOYASAR_ID.test(id)) return json({ ok: false }, 400);
  if (!(await withinLimit(req, "pay", undefined, pay.toLowerCase()))) return json({ ok: false }, 429);
  if (!(await payView(pay))) return json({ ok: false }, 404);
  const r = await settleById(id, "attach", pay);
  await tabbyLetGo(pay, id, r, storeEnv()); // a Tabby approval this order no longer needs
  return json({ ok: r.ok, status: r.status });
}
