import { checkingPath } from "@/lib/pay/checking";
import { go } from "@/lib/pay/http";
import { MOYASAR_ID } from "@/lib/pay/moyasar";
import { payView, readPay, settleById, unsettled } from "@/lib/pay/server";
import { tabbyLetGo } from "@/lib/pay/tabby";
import { withinLimit } from "@/lib/rate-limit";
import { storeEnv } from "@/lib/store-api";

// GET /api/pay/return?pay=<ours>&id=<Moyasar's>&status=&message=: Moyasar's callback_url, where the
// rider's browser lands after paying (after 3-D Secure, or at once for Apple Pay and STC Pay). The
// status in the address is never believed: this server fetches the payment from Moyasar and settles it
// (lib/pay/server.ts), then sends the rider on - a store order to its order page, anything else back to
// its payment page, which says paid, or why not and lets them try again. Our own payment is read first: an address
// naming none never reaches Moyasar (each settle is a call with the secret key), and the settles are metered per
// connection as the other pay routes are; a rider over the meter lands on the payment page all the same, and the webhook
// or the reconcile settles it (bug hunt 2026-11-18). Each payment's return is counted on its own (lib/rate-limit.ts), and
// a return whose settle was skipped or could not reach the gateway or the database lands on ?checking=<Moyasar's>, where the
// page says the payment is being confirmed and asks here again (lib/pay/checking.ts), never on "it didn't go through" for a
// rider who may well have paid (full review 2026-12-24), nor, when our payment ran out or was cancelled meanwhile, on
// "Nothing was charged" (review of 2026-12-25). So does one whose own payment could not be read, before the settle (it was
// sent Home) or after it: Home is for an address that names no payment.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const pay = u.searchParams.get("pay") ?? "";
  const id = u.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(pay)) return go(req, "/");
  const asked = MOYASAR_ID.test(id);
  const first = await readPay(pay);
  if (first === "unread" && asked) return go(req, checkingPath(pay, id));
  if (!first || first === "unread") return go(req, "/");
  const settled = asked && (await withinLimit(req, "pay", undefined, pay.toLowerCase())) ? await settleById(id, "return", pay) : null;
  if (first.kind === "order") await tabbyLetGo(pay, id, settled, storeEnv()); // a Tabby approval this order no longer needs
  const after = settled ? await payView(pay) : first; // null: not read again, and `first` is from before the settle
  const v = after ?? first;
  const unpaid = v.status === "initiated" || v.status === "expired" || v.status === "cancelled";
  if (asked && unpaid && (!after || unsettled(settled))) return go(req, checkingPath(pay, id));
  if (v.kind === "order" && v.order_no && v.order_key && v.status !== "initiated") {
    return go(req, `/store/order/${v.order_no}?k=${v.order_key}`);
  }
  return go(req, `/pay/${pay}${v.status === "initiated" ? "?tried=1" : ""}`);
}
