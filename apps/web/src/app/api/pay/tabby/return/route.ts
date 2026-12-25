import { checkingPath } from "@/lib/pay/checking";
import { go } from "@/lib/pay/http";
import { payView, readPay, unsettled } from "@/lib/pay/server";
import { isTabbyId, tabbyLetGo, tabbySettle } from "@/lib/pay/tabby";
import { storeEnv } from "@/lib/store-api";
import { withinLimit } from "@/lib/rate-limit";

// GET /api/pay/tabby/return?pay=<ours>&payment_id=<Tabby's>: where Tabby sends the shopper after they approve (F84).
// The address is never believed: the payment is read from Tabby, captured and settled (lib/pay/tabby.ts). A paid store
// order goes to its order page; anything else back to its payment page, which says Tabby did not go through. Our own
// payment is read first: an address naming none never reaches Tabby, and the settles are metered per connection as the
// other pay routes are (bug hunt 2026-11-18); over the meter, the payment page, and the webhook settles it. Each
// payment's return is counted on its own, and one whose settle was skipped or could not reach Tabby or the database
// lands on ?checking=<Tabby's>&by=tabby (the page says the payment is being confirmed and asks here again:
// lib/pay/checking.ts), not on "Tabby didn't approve" (full review 2026-12-24), nor on an order that reads as never paid
// (review of 2026-12-25). So does one whose own payment could not be read, before the settle or after it, as Moyasar's.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const pay = u.searchParams.get("pay") ?? "";
  const id = u.searchParams.get("payment_id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(pay)) return go(req, "/");
  const asked = isTabbyId(id);
  const first = await readPay(pay);
  if (first === "unread" && asked) return go(req, checkingPath(pay, id, "tabby"));
  if (!first || first === "unread") return go(req, "/");
  const settled = asked && (await withinLimit(req, "pay", undefined, pay.toLowerCase())) ? await tabbySettle(pay, id, "return", first, storeEnv()) : null;
  await tabbyLetGo(pay, id, settled, storeEnv()); // another approval of this order's, from an earlier try
  const after = settled ? await payView(pay) : first; // null: not read again, and `first` is from before the settle
  let v = after ?? first;
  // the webhook may be settling the same payment at this moment (it took the capture, ours was refused): read once more
  // after a moment before telling the shopper anything about it
  if (settled?.error === "gateway" && v.status === "initiated") {
    await new Promise((r) => setTimeout(r, 1500));
    v = (await payView(pay)) ?? v;
  }
  const unpaid = v.status === "initiated" || v.status === "expired" || v.status === "cancelled";
  if (asked && unpaid && (!after || unsettled(settled))) return go(req, checkingPath(pay, id, "tabby"));
  if (v.kind === "order" && v.order_no && v.order_key && v.status !== "initiated") return go(req, `/store/order/${v.order_no}?k=${v.order_key}`);
  return go(req, `/pay/${pay}${v.status === "initiated" ? "?tabby=fail" : ""}`);
}
