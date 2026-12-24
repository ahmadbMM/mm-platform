import { payView, unsettled } from "@/lib/pay/server";
import { isTabbyId, tabbySettle } from "@/lib/pay/tabby";
import { storeEnv } from "@/lib/store-api";
import { withinLimit } from "@/lib/rate-limit";

// GET /api/pay/tabby/return?pay=<ours>&payment_id=<Tabby's>: where Tabby sends the shopper after they approve (F84).
// The address is never believed: the payment is read from Tabby, captured and settled (lib/pay/tabby.ts). A paid store
// order goes to its order page; anything else back to its payment page, which says Tabby did not go through. Our own
// payment is read first: an address naming none never reaches Tabby, and the settles are metered per connection as the
// other pay routes are (bug hunt 2026-11-18); over the meter, the payment page, and the webhook settles it. Each
// payment's return is counted on its own, and one whose settle was skipped or could not reach Tabby or the database
// lands on ?checking=1 (the page says the payment is being confirmed), not on "Tabby didn't approve" (full review
// 2026-12-24).
export const dynamic = "force-dynamic";

const go = (req: Request, path: string) => Response.redirect(new URL(path, req.url).toString(), 303);

export async function GET(req: Request) {
  const u = new URL(req.url);
  const pay = u.searchParams.get("pay") ?? "";
  const id = u.searchParams.get("payment_id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(pay)) return go(req, "/");
  const first = await payView(pay);
  if (!first) return go(req, "/");
  const asked = isTabbyId(id);
  const settled = asked && (await withinLimit(req, "pay", undefined, pay.toLowerCase())) ? await tabbySettle(pay, id, "return", first, storeEnv()) : null;
  let v = settled ? (await payView(pay)) ?? first : first;
  // the webhook may be settling the same payment at this moment (it took the capture, ours was refused): read once more
  // after a moment before telling the shopper anything about it
  if (settled?.error === "gateway" && v.status === "initiated") {
    await new Promise((r) => setTimeout(r, 1500));
    v = (await payView(pay)) ?? v;
  }
  const unknown = asked && unsettled(settled);
  if (v.kind === "order" && v.order_no && v.order_key && v.status !== "initiated") return go(req, `/store/order/${v.order_no}?k=${v.order_key}`);
  return go(req, `/pay/${pay}${v.status === "initiated" ? (unknown ? "?checking=1" : "?tabby=fail") : ""}`);
}
