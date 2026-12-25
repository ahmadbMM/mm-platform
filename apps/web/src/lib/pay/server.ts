import { type RpcName, pickedCall } from "@/lib/rpc-types";
import { forVisitor, rpcServer } from "@/lib/account";
import { UUID } from "./checking";
import { payEnv, type PayEnv } from "./config";
import { fetchPayment, givenBack, paymentsFor, refundPayment, sourceInfo, toHalalas, voidable, voidPayment, type MoyasarPayment } from "./moyasar";

// The database's half of a payment, from this server: every pay_* function takes the server key
// (PAY_SERVER_KEY; the database keeps its sha256), so the public key alone opens none of them.

export type PayView = {
  /** "xp": a gift ride or a pack of sessions bought for Experiences (2026-11-18, rentals SX B6). */
  id: string; kind: "order" | "booking" | "locker" | "topup" | "workshop" | "xp"; ref: string; amount: number; currency: string;
  description: string; status: "initiated" | "paid" | "expired" | "cancelled" | "refunded" | "partly_refunded";
  hold: boolean; expires_at: string; paid_at: string | null; method: string | null; brand: string | null; last4: string | null;
  message: string | null; refunded: number; receipt_no: number | null; created_at: string;
  order_no?: number; order_key?: string; order_status?: string; delivery_fee?: number; wallet_paid?: number;
  /** The store build (2026-11-15, pay_view): the order's goods, its discount, what a gift card paid, its total, and who
   *  took the card part ("moyasar", or "tabby" once instalments are on). */
  subtotal?: number; discount?: number; gift_paid?: number; total?: number; provider?: string;
  /** A store order's buyer and where it goes, for Tabby alone (F84; CONTRACTS.md, additions by w4): read by this server,
   *  never drawn on the payment page. A signed-in buyer's record with the store comes with it: since when they have an
   *  account, how many orders they paid before this one, and the last of those, newest first. Absent for a guest, and from
   *  a database whose pay_view does not say it yet. */
  buyer?: { name: string; phone: string; email: string | null; since?: string | null; paid_orders?: number; orders?: PastOrder[] } | null;
  ship?: { city?: string; district?: string; street?: string; postal?: string } | null;
  items?: { name: string; variant: string | null; qty: number; unit_price: number; image: string | null; gift_card?: boolean }[];
  rides?: { id: string; name: string; type: string; date: string; title: string | null; kind: string | null; status: string; paid: boolean }[];
  lockers?: { code: string; day: string; period: string; status: string }[];
  job?: string;
  /** Every payment at Moyasar or Tabby opened for this one, oldest first (payment_attempts), for the reconcile run. */
  provider_ids?: string[];
};

/** One order a buyer paid before: when, its total, its status here, and how it was paid (payments.method; null when the
 *  wallet or a gift card paid it all). */
export type PastOrder = { at: string; amount: number; status: string; method: string | null };

/** Whether a store order's payment buys a gift card (its lines say so: _store_order_json items.gift_card). Stored value
 *  is never offered on instalments: a card bought that way could become wallet money (full review 2026-12-24). */
export const holdsGiftCard = (v: Pick<PayView, "items">): boolean => (v.items ?? []).some((i) => i.gift_card === true);

export type Refund = { id: string; provider_id: string | null; amount: number };
/** A refund whose payment Moyasar does not know, handed to the other provider that may hold it (Tabby: its payment ids
 *  are UUIDs as Moyasar's are, and the database's refund names no provider; bug hunt 2026-11-18): true when it recorded
 *  the refund done, false when it is left pending or failed there, null when that provider does not hold the payment
 *  either (judged here as before). */
export type RefundElsewhere = (rf: Refund) => Promise<boolean | null>;
/** The other provider's half of the reconcile run for one payment still open or let go, given the ids Moyasar listed for it
 *  (Tabby: lib/pay/tabby.ts tabbyReconcile): true when it settled one as paid. */
export type SettleElsewhere = (payId: string, moyasar: ReadonlySet<string>) => Promise<boolean>;
/** A refund the reconcile run lists: 'already' is what the database counted as refunded on that Moyasar payment. */
export type PendingRefund = Refund & { already?: number; created_at?: string };
type RpcAnswer<T> = Awaited<ReturnType<typeof rpcServer<T>>>;

/** A pay_* function with the server key. `from`: the shopper's request, for a function the database meters per visitor
 *  (store_stock_request, store_promo_check, store_gift_card_check: _ip_gate on x-mm-visitor-ip, rentals 20261115235500):
 *  without it every shopper shares the Worker's one address and its one meter (lib/account.ts forVisitor). */
export function payRpc<T>(fn: RpcName, args: Record<string, unknown>, env: PayEnv = payEnv(), from?: Request): Promise<RpcAnswer<T>> {
  const c = pickedCall(fn, { p_key: env.PAY_SERVER_KEY ?? "", ...args });
  return rpcServer<T>(...(from ? forVisitor(from, ...c) : c), 8000);
}

/** The refusal the database named (its exception text up to a colon), for the page's words. "" for any other message: an
 *  outage is said in a sentence, and its first letter was read as a refusal ("Timed out acquiring connection from
 *  connection pool." as T, "JWT expired" as JWT), so a payment already taken read as one that did not go through (review of
 *  2026-12-25). */
export const refusal = (r: { message: string }) => (/^[A-Z][A-Z_]{2,}(?=:|\s*$)/.exec(r.message ?? "")?.[0] ?? "");

/** Our payment as the database has it: null when there is none (pay_view answers 200 with null, and an id of another form
 *  names none), "unread" when it could not be read just now (a timeout, an outage). The payment page and a payment's return
 *  tell the two apart: a rider back from the bank while the database was out, perhaps charged, read "Page not found" or was
 *  sent Home (review of 2026-12-25). */
export async function readPay(id: string, env?: PayEnv): Promise<PayView | null | "unread"> {
  if (!UUID.test(id)) return null;
  const r = await payRpc<PayView | null>("pay_view", { p_pay: id }, env);
  if (r.status !== 200) return "unread";
  return r.data && typeof r.data === "object" ? r.data : null;
}

/** The payment alone, for a caller that does the same without one as with one it could not read: null for both. */
export async function payView(id: string, env?: PayEnv): Promise<PayView | null> {
  const v = await readPay(id, env);
  return v === "unread" ? null : v;
}

/** A refund made at the provider itself (Moyasar's or Tabby's own dashboard): the database is told how much the provider
 *  has given back of one of its payments in all, and records what our own refunds of it do not account for as a refund
 *  made there (pay_refund_seen, 2026-12-25: no money is sent). A total is told, never "one more refund", so a webhook
 *  that comes twice or late adds nothing; while a refund of ours is still on its way the database adds nothing either,
 *  and whoever sent that one tells the total again (sendRefund). False only when it could not be told just now, for the
 *  webhook to be sent again: a database without the function yet, or one that refused, is not asked twice. */
export async function refundSeen(provider: "moyasar" | "tabby", providerId: string, halalas: number, env: PayEnv = payEnv()): Promise<boolean> {
  if (!(halalas > 0)) return true;
  const r = await payRpc("pay_refund_seen", { p_provider: provider, p_provider_id: providerId, p_refunded_halalas: halalas }, env);
  return r.status > 0 && r.status < 500;
}

/** Sends a refund the database wrote 'pending' to Moyasar and records the answer. Moyasar documents no
 *  idempotency key for refunds, so the payment's refunded total is read first: an answer lost on the way (a
 *  timeout) is judged by whether that total grew by this refund, never by sending it again.
 *  The whole of a payment made in the last two hours (paid twice, the wrong amount, a place no longer held, a cancel right
 *  after paying) is voided, not refunded: the card is let go at once, where a refund takes its bank days, and Moyasar takes
 *  no fee. What Moyasar will not void is refunded as before.
 *  `afterVoid`: the reconcile run's, minutes after a void that did not happen (confirmRefunds): the refund alone, only
 *  while nothing of the payment went back, and a payment that cannot be read is left for the next run. */
export async function sendRefund(rf: Refund, env: PayEnv = payEnv(), elsewhere?: RefundElsewhere, afterVoid = false): Promise<boolean> {
  if (!rf.provider_id || !env.MOYASAR_SECRET_KEY) return false;
  const sk = env.MOYASAR_SECRET_KEY, want = toHalalas(rf.amount);
  // Done only once the database recorded it so: an answer it could not record (a timeout, an error) leaves the refund
  // pending for the reconcile run, which confirms it by Moyasar's total; it was reported done while still pending.
  const seen = (total: number) => refundSeen("moyasar", rf.provider_id!, total, env);
  const done = async (total: number) => {
    const d = await payRpc<{ status?: string }>("pay_refund_done", { p_refund: rf.id, p_ok: true, p_refunded_halalas: total, p_error: null }, env);
    if (d.status !== 200 || d.data?.status !== "done") return false;
    if (total > want) await seen(total); // more than this refund: the rest is others of ours, or was given back there
    return true;
  };
  const fail = (why: string) => payRpc("pay_refund_done", { p_refund: rf.id, p_ok: false, p_refunded_halalas: 0, p_error: why.slice(0, 300) }, env);
  const before = await fetchPayment(sk, rf.provider_id);
  if (!before.ok && before.status === 404 && elsewhere) {
    const there = await elsewhere(rf);
    if (there !== null) return there;
  }
  if (!before.ok && afterVoid) return false;
  if (!before.ok) { await fail(`gateway ${before.status} ${before.message}`); return false; }
  const p = before.data;
  if (p.status === "voided") return done(p.amount); // all of it went back already: a void whose record was lost, or one made on Moyasar's dashboard
  if (afterVoid && (p.status !== "paid" || givenBack(p) > 0)) return false; // something went back meanwhile: judged on the next run
  if (!afterVoid && want === p.amount && voidable(p)) {
    const v = await voidPayment(sk, rf.provider_id);
    let gone = v.ok && v.data.status === "voided";
    if (!gone && (v.ok || v.status === 0 || v.status >= 500)) { // not a plain refusal: the payment is read again
      const now = await fetchPayment(sk, rf.provider_id);
      gone = now.ok && now.data.status === "voided";
      // no answer, or none that says: it may still be let go after that reading, so no refund is sent beside it. Left
      // pending, as a refund without an answer is below; the reconcile run reads which it was (confirmRefunds)
      if (!gone && (v.ok || v.status === 0 || !now.ok)) return false;
    }
    if (gone) return done(p.amount);
  }
  const r0 = p.refunded ?? 0;
  const r = await refundPayment(sk, rf.provider_id, want);
  if (r.ok) return done(r.data.refunded ?? r0 + want);
  const after = await fetchPayment(sk, rf.provider_id);
  // Moyasar's total grew by this much although the request failed: this refund, or another refund of the same payment
  // sent at the same moment (the total is one number for all of them; a failed refund was recorded done on the other
  // one's money). Left pending: the reconcile run tells them apart by the amounts the database counts (confirmRefunds).
  if (after.ok && givenBack(after.data) >= r0 + want) return false;
  // No answer (a timeout: the request may still land after that reading), or Moyasar's own error with its total not
  // read again: the refund may have gone through. It stays pending for the reconcile run to judge by Moyasar's total
  // minutes later (confirmRefunds). Failed is what staff retry, and a retry of a refund that went through pays twice.
  if (r.status === 0 || (r.status >= 500 && !after.ok)) return false;
  await fail(`${r.status} ${r.message}`);
  if (after.ok) await seen(givenBack(after.data)); // refused, often because it was refunded there already: then it is recorded so
  return false;
}

/** Refunds left 'pending' minutes ago on one Moyasar payment (the server stopped between Moyasar and the database,
 *  or Moyasar never answered): never sent again, but for the whole of a payment (below). Moyasar's refunded total is one number for all of them. What it holds
 *  beyond the card refunds the database counts done (the oldest one's 'already', pay_reconcile_list, rentals
 *  20261110235200) is the money these pending ones may account for, and only refunds whose amounts add up to exactly
 *  that went through (bug hunt 2026-11-11: oldest first, an older refund that never left was confirmed by a newer
 *  one's money, and the newer one marked failed for staff to send again). When one set of amounts adds up, those
 *  refunds are confirmed and the rest marked failed for staff to check and retry; when none does (a refund still being
 *  sent, or one made on Moyasar's dashboard at the same moment) or two different ones do, nothing is judged for an hour,
 *  then all are marked failed for staff to check Moyasar's dashboard, and what Moyasar gave back is recorded as given
 *  back there (refundSeen). The database is told the total counted so far, not Moyasar's
 *  whole total; it keeps whichever is more of that and the refunds done (pay_refund_done). Answers how many were
 *  confirmed and recorded.
 *  The whole of a payment that Moyasar still reads as paid with nothing given back is the one sent again, as a refund: its
 *  void had no answer and did not happen (sendRefund), and Moyasar's guide says to refund what cannot be voided. It cannot
 *  pay twice: Moyasar gives back no more than was paid, so of a void or a refund still on its way and this one only one
 *  goes through, and the other is refused. It is marked failed for staff only when Moyasar refuses it. */
export async function confirmRefunds(list: PendingRefund[], env: PayEnv = payEnv(), elsewhere?: RefundElsewhere): Promise<number> {
  const id = list[0]?.provider_id;
  if (!id || !env.MOYASAR_SECRET_KEY || list.some((rf) => rf.provider_id !== id)) return 0;
  const f = await fetchPayment(env.MOYASAR_SECRET_KEY, id);
  if (!f.ok && f.status === 404 && elsewhere) return confirmElsewhere(list, env, elsewhere);
  if (!f.ok) return 0; // asked again on the next run
  const total = givenBack(f.data); // a voided payment gave all of it back
  if (list.length === 1 && f.data.status === "paid" && !total && !Number(list[0].already) && toHalalas(list[0].amount) === f.data.amount) {
    return (await sendRefund(list[0], env, undefined, true)) ? 1 : 0;
  }
  // the smallest 'already' is the oldest refund's: the done ones alone (a database before 20261110235200 gave every
  // refund the same, the payment's refunded total, which this reads the same way)
  let counted = toHalalas(Math.max(0, Math.min(...list.map((rf) => Number(rf.already) || 0))));
  const order = (rf: PendingRefund) => `${rf.created_at ?? ""}|${rf.id}`;
  const sorted = [...list].sort((a, b) => order(a).localeCompare(order(b))).slice(0, 12); // the rest wait for a later run
  const wants = sorted.map((rf) => toHalalas(rf.amount));
  // every set of these refunds whose amounts add up to what Moyasar refunded beyond the ones done (the empty set when
  // nothing more left), told apart by their amounts alone: two refunds of one amount are the same money
  const extra = total - counted;
  const amounts = (m: number) => wants.filter((w, i) => w > 0 && m & (1 << i)).sort((a, b) => a - b).join(",");
  const fits: string[] = [];
  for (let m = 0; m < 1 << sorted.length; m++) {
    if (wants.reduce((s, w, i) => (m & (1 << i) ? s + w : s), 0) === extra && !fits.includes(amounts(m))) fits.push(amounts(m));
  }
  const fail = (rf: PendingRefund) =>
    payRpc("pay_refund_done", { p_refund: rf.id, p_ok: false, p_refunded_halalas: 0, p_error: "not confirmed by Moyasar: check its dashboard, then retry" }, env);
  if (fits.length !== 1) {
    const newest = Math.max(...sorted.map((rf) => Date.parse(rf.created_at ?? "") || 0));
    if (Date.now() - newest < 3600000) return 0; // asked again on the next run
    for (const rf of sorted) await fail(rf);
    await refundSeen("moyasar", id, total, env);
    return 0;
  }
  // the refunds that went through, oldest first for each amount
  const left = fits[0] ? fits[0].split(",").map(Number) : [];
  let n = 0;
  for (const [i, rf] of sorted.entries()) {
    const k = left.indexOf(wants[i]);
    if (k < 0) { await fail(rf); continue; }
    left.splice(k, 1);
    counted += wants[i]; // in Moyasar's total either way: a record that failed is judged again on the next run
    const d = await payRpc<{ status?: string }>("pay_refund_done", { p_refund: rf.id, p_ok: true, p_refunded_halalas: counted, p_error: null }, env);
    if (d.status === 200 && d.data?.status === "done") n++;
  }
  return n;
}

/** Pending refunds on a payment Moyasar does not know (a Tabby one left pending by a timeout): sent to the provider
 *  that holds it again, which takes each refund once by its own reference (lib/pay/tabby.ts tabbyRefund); one still
 *  without an answer an hour on is marked failed for staff to check that provider's dashboard and retry, as Moyasar's
 *  are (bug hunt 2026-11-18: they were asked of Moyasar on every run and stayed pending for good). */
async function confirmElsewhere(list: PendingRefund[], env: PayEnv, elsewhere: RefundElsewhere): Promise<number> {
  let n = 0;
  for (const rf of list) {
    const there = await elsewhere(rf);
    if (there === true) { n++; continue; }
    if (there === null || Date.now() - (Date.parse(rf.created_at ?? "") || 0) < 3600000) continue; // asked again on the next run
    await payRpc("pay_refund_done", { p_refund: rf.id, p_ok: false, p_refunded_halalas: 0, p_error: "not confirmed by Tabby: check its dashboard, then retry" }, env);
  }
  return n;
}

export type Settled = { ok: boolean; status: string; error?: string };

/** A settle whose outcome is not known: it was not tried (over the meter), or the gateway or the database could not be
 *  reached. The money may have been taken, so the rider is never told the payment did not go through (the return
 *  routes; full review 2026-12-24), and Tabby is asked to send its webhook again. */
export const unsettled = (s: Settled | null): boolean => !s || (!s.ok && (s.error === "gateway" || s.error === "generic" || s.error === "config"));

/** One Moyasar payment, fetched by this server, settled against ours: it must carry our id in its
 *  metadata (the form puts it there), then the database checks amount and currency and applies it.
 *  A refund the database answers (paid twice, wrong amount, no longer held) is sent at once. A payment Moyasar has
 *  given back since, in part or whole (staff refunding or voiding it on Moyasar's dashboard: its webhook), is recorded
 *  so (refundSeen); one that could not be recorded just now reads as "gateway", for the webhook to be sent again. */
export async function settle(payId: string, p: MoyasarPayment, source: "return" | "webhook" | "reconcile" | "attach", env: PayEnv = payEnv()): Promise<Settled> {
  if (p.metadata?.pay_id !== payId) return { ok: false, status: "unknown", error: "metadata" };
  const info = sourceInfo(p);
  const r = await payRpc<{ ok: boolean; status: string; error?: string; refund: Refund | null }>("pay_settle", {
    p_pay: payId, p_provider_id: p.id, p_status: p.status, p_amount_halalas: p.amount, p_currency: p.currency,
    p_info: info, p_source: source,
  }, env);
  if (r.status !== 200 || !r.data) return { ok: false, status: "unknown", error: refusal(r) || "generic" };
  if (r.data.refund) await sendRefund(r.data.refund, env);
  else if (!(await refundSeen("moyasar", p.id, givenBack(p), env))) return { ok: false, status: r.data.status, error: "gateway" };
  return { ok: r.data.ok, status: r.data.status, error: r.data.error };
}

/** Asks Moyasar about one Moyasar payment id and settles it (the return page, the webhook). */
export async function settleById(moyasarId: string, source: "return" | "webhook" | "attach", expectPay: string | null, env: PayEnv = payEnv()): Promise<Settled & { payId?: string }> {
  if (!env.MOYASAR_SECRET_KEY) return { ok: false, status: "unknown", error: "config" };
  const f = await fetchPayment(env.MOYASAR_SECRET_KEY, moyasarId);
  if (!f.ok) return { ok: false, status: "unknown", error: f.status === 404 ? "not_found" : "gateway" };
  const payId = f.data.metadata?.pay_id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(payId) || (expectPay && payId !== expectPay)) return { ok: false, status: "unknown", error: "metadata" };
  return { ...(await settle(payId, f.data, source, env)), payId };
}

/** The reconcile run: every unpaid payment Moyasar may hold money for, asked by its metadata, then the other provider
 *  about its own (`settleElsewhere`: Tabby), and card refunds that never reached Moyasar. Webhooks and the return page
 *  settle nearly everything; this catches a rider who closed the tab after 3-D Secure, or after Tabby approved them,
 *  while a webhook was lost. A refund left pending is confirmed against Moyasar, never paid twice (confirmRefunds). */
export async function reconcile(env: PayEnv = payEnv(), elsewhere?: RefundElsewhere, settleElsewhere?: SettleElsewhere): Promise<{ checked: number; settled: number; refunds: number }> {
  const out = { checked: 0, settled: 0, refunds: 0 };
  if (!env.MOYASAR_SECRET_KEY) return out;
  const list = await payRpc<{ payments: string[]; refunds: PendingRefund[] }>("pay_reconcile_list", {}, env);
  if (list.status !== 200 || !list.data) return out;
  for (const id of list.data.payments ?? []) {
    out.checked++;
    const r = await paymentsFor(env.MOYASAR_SECRET_KEY, id);
    const here = r.ok ? r.data : [];
    for (const p of here) {
      if (["paid", "captured"].includes(p.status) && (await settle(id, p, "reconcile", env)).status === "paid") out.settled++;
    }
    // after Moyasar's, so one a card just paid is read as paid there; asked too when Moyasar did not answer
    if (settleElsewhere && (await settleElsewhere(id, new Set(here.map((p) => p.id))))) out.settled++;
  }
  if ((list.data.payments ?? []).length) await payRpc("pay_checked", { p_pays: list.data.payments }, env);
  // the pending refunds by Moyasar payment: its one refunded total judges them together (confirmRefunds)
  const byPayment = new Map<string, PendingRefund[]>();
  for (const rf of list.data.refunds ?? []) {
    if (!rf.provider_id) continue;
    byPayment.set(rf.provider_id, [...(byPayment.get(rf.provider_id) ?? []), rf]);
  }
  for (const group of byPayment.values()) out.refunds += await confirmRefunds(group, env, elsewhere);
  return out;
}
