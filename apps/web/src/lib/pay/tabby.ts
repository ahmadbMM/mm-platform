import { getCloudflareContext } from "@opennextjs/cloudflare";
import { payRpc, payView, refundSeen, refusal, type PayView, type Refund, type Settled } from "./server";
import { safeEqual } from "./moyasar";

// Tabby's "Pay in 4" for a store order (F84; store build 2026-11-15, chain w4). Built but off: it is offered only while
// staff switch it on (site_content store.tabby.on) and the Worker holds Tabby's keys (TABBY_SECRET_KEY for every call this
// server makes, TABBY_PUBLIC_KEY for the address of Tabby's "Learn more" page alone, TABBY_MERCHANT_CODE,
// TABBY_WEBHOOK_SECRET for its webhook), none of which exist yet. The flow is Tabby's API v2: as the payment page opens,
// this server asks whether Tabby takes this buyer and amount (tabbyRefusal); on the shopper's press it opens a checkout
// session for our payment (its id is the order's reference at Tabby), the shopper approves it on Tabby's own page, and
// Tabby sends them back to /api/pay/tabby/return (and posts to /api/pay/tabby/webhook). Neither address is believed: this
// server reads the payment from Tabby, captures it, and settles it in the database (pay_settle, provider "tabby") as a
// Moyasar payment is settled. A payment the database will not keep (paid twice, no longer held) is refunded through Tabby.
// Tabby's id for the payment is kept as the session opens (payment_attempts), so when the return and the webhook are both
// lost the reconcile run, every 5 minutes, asks Tabby itself (tabbyReconcile).
// Register the webhook once with Tabby, at the same Saudi host as every call: POST https://api.tabby.sa/api/v1/webhooks
// {"url": "https://<host>/api/pay/tabby/webhook", "header": {"title": "X-Webhook-Secret", "value": <TABBY_WEBHOOK_SECRET>}}
// with the headers Authorization: Bearer <TABBY_SECRET_KEY> and X-Merchant-Code: <TABBY_MERCHANT_CODE>.

/** Tabby's host for Saudi merchants (its docs' Base URLs). api.tabby.ai is the UAE's: a Saudi merchant's call there is
 *  refused (403, "merchant region does not match cluster region"). */
export const TABBY_API = "https://api.tabby.sa/api/v2";
export const TABBY_HOOK_HEADER = "x-webhook-secret";
export type TabbyEnv = { TABBY_SECRET_KEY?: string; TABBY_PUBLIC_KEY?: string; TABBY_MERCHANT_CODE?: string; TABBY_WEBHOOK_SECRET?: string };
type Answer<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

/** Whether Tabby can be offered here: the keys, the merchant code and the webhook's secret are all in the Worker
 *  (without the secret every webhook is refused, and a shopper who approves and never comes back is never settled). */
export const tabbyKeys = (e: TabbyEnv) => !!(e.TABBY_SECRET_KEY && e.TABBY_PUBLIC_KEY && e.TABBY_MERCHANT_CODE && e.TABBY_WEBHOOK_SECRET);
/** Whether the order's buyer is one Tabby's checkout takes: it needs a name, a Saudi mobile and an email, and the
 *  email is optional at our checkout. */
export const tabbyBuyerOk = (v: TabbyOrder) => !!v.buyer?.name?.trim() && /^9665\d{8}$/.test(v.buyer.phone ?? "") && /^\S+@\S+\.\S+$/.test(v.buyer.email ?? "");

async function call<T>(key: string, path: string, init: { method?: string; body?: unknown; ms?: number } = {}, f: typeof fetch = fetch): Promise<Answer<T>> {
  try {
    const r = await f(`${TABBY_API}${path}`, {
      method: init.method ?? "GET",
      headers: { authorization: `Bearer ${key}`, accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(init.ms ?? 10000),
    });
    const data = (await r.json().catch(() => null)) as T | null;
    if (!r.ok || data == null) return { ok: false, status: r.status, message: String((data as { error?: unknown } | null)?.error ?? r.statusText ?? "") };
    return { ok: true, data };
  } catch (e) {
    return { ok: false, status: 0, message: e instanceof Error ? e.message : "network" };
  }
}

const money = (n: number) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);
const halalas = (s: unknown) => Math.round(Number(s) * 100);
/** A date as Tabby reads them (ISO 8601, UTC), or nothing for one that is not a date. */
const iso = (s: string | null | undefined) => { const t = Date.parse(s ?? ""); return Number.isFinite(t) ? new Date(t).toISOString() : undefined; };

/** The order's buyer and address as pay_view gives them (server only; CONTRACTS.md, additions by w4). */
export type TabbyOrder = Pick<PayView, "buyer" | "ship">;

// Tabby's testing checklist: an optional field we have nothing for is left out, never sent as "" or a placeholder
// (JSON.stringify drops what is undefined here). The shipping address is not one of those: its reference marks city,
// address and zip as required, so all three always go (addressOf).
const buyerOf = (v: TabbyOrder) => ({
  name: v.buyer?.name?.trim() || undefined,
  phone: v.buyer?.phone && /^9665\d{8}$/.test(v.buyer.phone) ? `+${v.buyer.phone}` : undefined,
  email: v.buyer?.email || undefined,
});

/** Our order statuses in Tabby's words for a past order; any other reads "unknown". */
const PAST: Record<string, string> = {
  pending: "new", paid: "processing", preparing: "processing", ready: "processing", shipped: "processing", out: "processing",
  delivered: "complete", cancelled: "canceled", refunded: "refunded",
};
/** The buyer's own record with the store, which Tabby scores (a long-standing account with paid orders is approved more
 *  often): since when they have an account, how many orders they paid (its loyalty_level is that count) and their last
 *  ones. A guest has none of it, nor does an order read from a database whose pay_view does not say yet: only when this
 *  order began, the one date Tabby will not do without. */
function historyOf(v: PayView) {
  const b = v.buyer;
  const past = (Array.isArray(b?.orders) ? b.orders : []).slice(0, 10).map((o) => ({
    purchased_at: iso(o.at), amount: money(o.amount), status: PAST[o.status] ?? "unknown",
    // Tabby knows "card" and "cod" only: STC Pay, the wallet and Tabby itself are neither
    payment_method: o.method && /^(creditcard|applepay|samsungpay|googlepay)$/.test(o.method) ? "card" : undefined,
  }));
  return {
    buyer_history: { registered_since: iso(b?.since) ?? iso(v.created_at), loyalty_level: typeof b?.paid_orders === "number" ? b.paid_orders : undefined },
    order_history: past.length ? past : undefined,
  };
}

/** The showroom's postal code: the one in the address staff keep (Website > Whole site > Contact), else its own. */
const showroomZip = (address: string) => /(?<!\d)\d{5}(?!\d)/.exec(address)?.[0] ?? "23218";
/** Where the order goes: the buyer's address, or the showroom for one collected there. The postal code is optional at our
 *  checkout and required by Tabby's reference, which does not say what to send without one: it goes empty then, as it did
 *  before 2026-12-25, never missing (a missing required field can be a 400 on every press, and fails Tabby's go-live check). */
const addressOf = (s: TabbyOrder["ship"], showroom: string) => (s && s.city
  ? { city: s.city, address: [s.street, s.district].filter(Boolean).join(", "), zip: s.postal ?? "" }
  : { city: "Jeddah", address: showroom, zip: showroomZip(showroom) });

/** The checkout session Tabby is asked for: what the card part of the order is (the amount still to pay after a gift
 *  card or the wallet), the order's lines, the buyer, and where Tabby sends the shopper back. */
export function tabbyBody(v: PayView & TabbyOrder, a: { origin: string; lang: string; merchant: string; showroom: string }): Record<string, unknown> {
  const items = (v.items ?? []).map((i, n) => ({
    title: [i.name, i.variant].filter(Boolean).join(" · ").slice(0, 120), quantity: i.qty, unit_price: money(i.unit_price),
    discount_amount: "0.00", reference_id: `${v.order_no ?? v.ref}-${n + 1}`, category: "Bikes and accessories",
    ...(i.image && /^\//.test(i.image) ? { image_url: `${a.origin}${i.image}` } : {}),
  }));
  const goods = (v.items ?? []).reduce((n, i) => n + i.unit_price * i.qty, 0) + (v.delivery_fee ?? 0);
  const back = (q: string) => `${a.origin}/pay/${v.id}?tabby=${q}`;
  return {
    payment: {
      amount: money(v.amount), currency: "SAR", description: v.description.slice(0, 200),
      buyer: buyerOf(v),
      shipping_address: addressOf(v.ship, a.showroom),
      order: {
        // the VAT in the order's total, as the database works it out (_store_order_json: total * 15 / 115)
        reference_id: v.id, items, shipping_amount: money(v.delivery_fee ?? 0), tax_amount: money(((v.total ?? v.amount) * 15) / 115),
        // what the gift card, the wallet and the discounts took: the lines and delivery less the amount Tabby takes
        discount_amount: money(Math.max(0, goods - v.amount)),
        updated_at: new Date().toISOString(),
      },
      ...historyOf(v),
      meta: { order_id: v.order_no != null ? `#${v.order_no}` : v.ref },
    },
    lang: a.lang === "ar" ? "ar" : "en",
    merchant_code: a.merchant,
    merchant_urls: { success: `${a.origin}/api/pay/tabby/return?pay=${v.id}`, cancel: back("cancel"), failure: back("fail") },
  };
}

type Session = {
  id?: string; status?: string; payment?: { id?: string };
  configuration?: { available_products?: { installments?: { web_url?: string }[] }; products?: { installments?: { rejection_reason?: string | null } } };
};

/** Why Tabby will not take an order, as it names it (rejection_reason); a reason it does not list reads as its general
 *  one. The words for each are Tabby's own (components/store/w4.text.ts tabbyErr). */
const REASONS = ["not_available", "order_amount_too_high", "order_amount_too_low"];
const reasonOf = (s: Session) => REASONS.find((r) => r === s.configuration?.products?.installments?.rejection_reason) ?? "not_available";

/** Tabby's background check (its "pre-scoring"), asked as the payment page opens, before the shopper chooses Tabby: why
 *  it will not take this buyer and amount, or null to offer it. It sends Tabby's minimal request (the amount, the buyer's
 *  mobile and email, the merchant code) and the buyer's history here: this check comes before the session, so one that
 *  knew less than the session could turn away a returning buyer whom the session would have been let through for. No
 *  order and nowhere to come back to are in it, so it opens no checkout. Only Tabby's own "rejected" counts: with an error
 *  or no answer in 5 seconds Tabby is offered, as its guide asks, and the press then says what is wrong. Never throws:
 *  the payment page is drawn whatever happens here. */
export async function tabbyRefusal(v: PayView, lang: string, env: TabbyEnv, f: typeof fetch = fetch): Promise<string | null> {
  if (!tabbyKeys(env)) return null;
  try {
    const { phone, email } = buyerOf(v);
    const r = await call<Session>(env.TABBY_SECRET_KEY!, "/checkout", {
      method: "POST", ms: 5000,
      body: { payment: { amount: money(v.amount), currency: "SAR", buyer: { phone, email }, ...historyOf(v) }, lang: lang === "ar" ? "ar" : "en", merchant_code: env.TABBY_MERCHANT_CODE },
    }, f);
    if (!r.ok) console.error(`tabby pre-scoring ${r.status} ${r.message}`.slice(0, 300));
    return r.ok && r.data.status === "rejected" ? reasonOf(r.data) : null;
  } catch { return null; }
}

/** Opens Tabby's checkout for one of our payments: Tabby's page to send the shopper to, or why not ("tabby_rejected",
 *  with Tabby's reason, when Tabby will not take this buyer or amount). Tabby's id for the payment is kept against ours
 *  before the shopper leaves (pay_attach); if it cannot be, they go all the same: the return and the webhook carry it too. */
export async function tabbyCheckout(v: PayView & TabbyOrder, a: { origin: string; lang: string; showroom: string }, env: TabbyEnv, f: typeof fetch = fetch):
  Promise<{ ok: true; data: { url: string } } | { ok: false; error: string; status: number; reason?: string }> {
  if (!tabbyKeys(env)) return { ok: false, error: "tabby_off", status: 503 };
  const r = await call<Session>(env.TABBY_SECRET_KEY!, "/checkout", { method: "POST", body: tabbyBody(v, { ...a, merchant: env.TABBY_MERCHANT_CODE! }) }, f);
  // Tabby's refusal of the buyer or the amount is a session it made with the status "rejected" (below). A call it would
  // not take is our fault, never the shopper's: a wrong key reads as Tabby being off, a body it could not read as an error.
  if (!r.ok) {
    console.error(`tabby checkout ${r.status} ${r.message}`.slice(0, 300));
    return r.status === 401 || r.status === 403 ? { ok: false, error: "tabby_off", status: 503 } : { ok: false, error: "generic", status: 502 };
  }
  const url = r.data.configuration?.available_products?.installments?.[0]?.web_url;
  if (r.data.status !== "created" || !url || !/^https:\/\//.test(url)) return { ok: false, error: "tabby_rejected", status: 409, reason: reasonOf(r.data) };
  const id = r.data.payment?.id ?? "";
  const kept = isTabbyId(id) && (await payRpc("pay_attach", { p_pay: v.id, p_provider_id: id, p_status: "created", p_amount_halalas: halalas(v.amount), p_method: "tabby" })).status === 200;
  if (!kept) console.error(`tabby checkout: the payment id for MM-${v.order_no} was not kept`);
  return { ok: true, data: { url } };
}

export type TabbyPayment = { id: string; status: string; amount: string; currency: string; order?: { reference_id?: string }; captures?: { amount?: string }[]; refunds?: { amount?: string }[] };
const TABBY_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isTabbyId = (s: string) => TABBY_ID.test(s);
/** What Tabby has given back of a payment so far, in halalas: the sum of its refunds, whatever their order. */
const tabbyGivenBack = (p: Pick<TabbyPayment, "refunds">) => (p.refunds ?? []).reduce((n, x) => n + (halalas(x.amount) || 0), 0);

/** Settles one Tabby payment for our payment `payId`: read from Tabby (the address or the webhook is never believed),
 *  captured while it is only approved, then given to the database (pay_settle, provider "tabby"). A payment of another
 *  amount, one for a payment of ours already paid some other way, or one whose order can no longer be filled, is closed at
 *  Tabby, never captured. A refund the database answers (no longer held, paid twice) is sent through Tabby. An end without
 *  money (rejected, expired, closed) is recorded when the return or the webhook brings it, not by the reconcile run, which
 *  reads the same end on every run. */
export async function tabbySettle(payId: string, tabbyId: string, source: "return" | "webhook" | "reconcile", view: PayView | null, env: TabbyEnv, f: typeof fetch = fetch): Promise<Settled> {
  if (!env.TABBY_SECRET_KEY || !isTabbyId(tabbyId)) return { ok: false, status: "unknown", error: "config" };
  const sk = env.TABBY_SECRET_KEY;
  const got = await call<TabbyPayment>(sk, `/payments/${tabbyId}`, {}, f);
  if (!got.ok) return { ok: false, status: "unknown", error: got.status === 404 ? "not_found" : "gateway" };
  let p = got.data;
  if (p.order?.reference_id !== payId) return { ok: false, status: "unknown", error: "metadata" };
  const st = String(p.status ?? "").toUpperCase();
  const settle = (status: string, amount: number, message: string | null = null) => payRpc<{ ok: boolean; status: string; error?: string; refund: { id: string; provider_id: string; amount: number } | null }>("pay_settle", {
    p_pay: payId, p_provider_id: tabbyId, p_status: status, p_amount_halalas: amount, p_currency: String(p.currency ?? "").toUpperCase(),
    p_info: { provider: "tabby", method: "tabby", message }, p_source: source,
  });
  const ended = async (why: string) => { if (source !== "reconcile") await settle("failed", halalas(p.amount), why); };
  if (st === "REJECTED" || st === "EXPIRED") {
    await ended(st.toLowerCase());
    return { ok: false, status: view?.status ?? "initiated", error: st.toLowerCase() };
  }
  // What Tabby holds as captured: only its captures count. A CLOSED payment with none was closed without the money ever
  // being taken (this server closed it below: another amount, or ours paid another way), so it pays nothing.
  const capturedOf = (x: TabbyPayment) => (x.captures ?? []).reduce((n, c) => n + (halalas(c.amount) || 0), 0);
  let captured: number;
  if (st === "AUTHORIZED") {
    // our own payment not read (a database blip): left authorised at Tabby for the webhook or the return to take again,
    // never closed for it (a close cannot be undone, and the shopper did approve)
    if (!view) return { ok: false, status: "unknown", error: "gateway" };
    // never captured: another amount, or ours already paid another way (the authorisation is let go at Tabby)
    const taken = view.status === "paid" || view.status === "refunded" || view.status === "partly_refunded";
    if (halalas(p.amount) !== Math.round(view.amount * 100) || String(p.currency).toUpperCase() !== "SAR" || taken) {
      await call(sk, `/payments/${tabbyId}/close`, { method: "POST", body: {} }, f);
      await settle("failed", halalas(p.amount), "closed");
      return { ok: false, status: view.status, error: "amount" };
    }
    // ours ran out or was cancelled meanwhile: the database says whether the order can still be filled (its stock may be
    // sold), and one it surely cannot is let go at Tabby, not captured only to be refunded (pay_can_apply, review of
    // 2026-12-25). Any other answer (no answer, a database without the function) captures: a late payment that no longer
    // fits is refunded by the settle below, as it always was.
    if (view.status === "expired" || view.status === "cancelled") {
      const can = await payRpc<boolean>("pay_can_apply", { p_pay: payId });
      if (can.status === 200 && can.data === false) {
        await call(sk, `/payments/${tabbyId}/close`, { method: "POST", body: {} }, f);
        await settle("failed", halalas(p.amount), "closed");
        return { ok: false, status: view.status, error: "closed" };
      }
    }
    const asked = halalas(p.amount);
    const cap = await call<TabbyPayment>(sk, `/payments/${tabbyId}/captures`, { method: "POST", body: { amount: p.amount, reference_id: `cap-${payId}` } }, f);
    if (cap.ok) {
      p = cap.data;
      captured = capturedOf(p) || asked; // the capture went through: what was asked, when its answer lists no captures
    } else {
      // refused or unanswered: the webhook and the return both capture, and the other one may have taken it by now (or
      // this one's answer was lost). Read once more; captured there, it is settled as any captured payment is.
      const again = await call<TabbyPayment>(sk, `/payments/${tabbyId}`, {}, f);
      if (!again.ok || String(again.data.status ?? "").toUpperCase() !== "CLOSED" || !capturedOf(again.data)) return { ok: false, status: view.status, error: "gateway" };
      p = again.data;
      captured = capturedOf(p);
    }
  } else if (st === "CLOSED") {
    captured = capturedOf(p);
    if (!captured) {
      await ended("closed");
      return { ok: false, status: view?.status ?? "unknown", error: "closed" };
    }
  } else {
    return { ok: false, status: view?.status ?? "initiated", error: "not_paid" }; // still on Tabby's page
  }
  // The money is at Tabby now and the database holds nothing of it until this lands: an answer lost on the way (a
  // timeout, a blip) is asked again, and one still not recorded answers "gateway" so the webhook is sent again
  // (the payment is then CLOSED with its capture, and settled above). A refusal the database named is final.
  let r = await settle("captured", captured);
  for (let i = 0; i < 2 && (r.status !== 200 || !r.data) && !refusal(r); i++) r = await settle("captured", captured);
  if (r.status !== 200 || !r.data) return { ok: false, status: "unknown", error: refusal(r) || "gateway" };
  // What Tabby has given back of it since is recorded too (2026-12-25): staff refunding it on Tabby's own dashboard, which
  // Tabby posts as "closed" once more, its refunds in the payment. Not recorded just now: "gateway", so it is sent again.
  if (r.data.refund) await tabbyRefund(r.data.refund, env, f);
  else if (!(await refundSeen("tabby", tabbyId, tabbyGivenBack(p)))) return { ok: false, status: r.data.status, error: "gateway" };
  return { ok: r.data.ok, status: r.data.status, error: r.data.error };
}

/** The reconcile run's question to Tabby about one payment of ours still open, or let go unpaid (lib/pay/server.ts
 *  SettleElsewhere): every Tabby session opened for it (its id kept by tabbyCheckout; `moyasar`: the ids Moyasar listed for
 *  it, never asked here) is read and settled as the return and the webhook do it, so a shopper Tabby approved gets the
 *  order although neither reached us. Once one of them paid it, another one approved is let go at Tabby, never captured
 *  too. The last ten are asked: no shopper opens more. True when one was settled as paid. */
export async function tabbyReconcile(payId: string, moyasar: ReadonlySet<string>, env: TabbyEnv, f: typeof fetch = fetch): Promise<boolean> {
  if (!env.TABBY_SECRET_KEY) return false;
  const v = await payView(payId);
  return !!v && v.kind === "order" && askTabby(v, moyasar, env, f);
}

/** Each Tabby session kept for a payment of ours (`not`: the ids that are not to be asked), settled one after another. */
async function askTabby(view: PayView, not: ReadonlySet<string>, env: TabbyEnv, f: typeof fetch): Promise<boolean> {
  let v = view, paid = false;
  for (const id of (v.provider_ids ?? []).filter((x) => isTabbyId(x) && !not.has(x)).slice(-10)) {
    const r = await tabbySettle(v.id, id, "reconcile", v, env, f);
    if (r.ok && r.status === "paid") { paid = true; v = { ...v, status: "paid" }; }
  }
  return paid;
}

/** An order has just been paid by `paidBy` (a card payment at Moyasar, or one of Tabby's): any other approval the shopper
 *  gave at Tabby whose answer never reached us is let go there. The reconcile run asks only about payments not paid, so
 *  without this it stayed approved: a plan for an order already paid, which Tabby may capture itself after 14 days. Our
 *  payment is read again first and nothing is asked unless it reads as paid, and tabbySettle never captures for a paid one.
 *  Behind the visitor (the Worker is asked to stay until it is done), and never throws. */
export async function tabbyLetGo(payId: string, paidBy: string, settled: Settled | null, env: TabbyEnv, f: typeof fetch = fetch): Promise<void> {
  if (!env.TABBY_SECRET_KEY || !settled?.ok || settled.status !== "paid") return;
  const work = payView(payId)
    .then((v) => (v && v.kind === "order" && v.status === "paid" ? askTabby(v, new Set([paidBy]), env, f) : false))
    .then(() => undefined, () => undefined);
  try { getCloudflareContext().ctx.waitUntil(work); } catch { await work; }
}

/** A refund the database wrote for a Tabby payment, sent to Tabby and recorded (pay_refund_done). Tabby takes a
 *  reference per refund, so a refund sent twice is one refund. */
export async function tabbyRefund(rf: { id: string; provider_id: string; amount: number }, env: TabbyEnv, f: typeof fetch = fetch): Promise<boolean> {
  if (!env.TABBY_SECRET_KEY || !isTabbyId(rf.provider_id)) return false;
  const r = await call<TabbyPayment>(env.TABBY_SECRET_KEY, `/payments/${rf.provider_id}/refunds`,
    { method: "POST", body: { amount: money(rf.amount), reference_id: rf.id } }, f);
  if (!r.ok) {
    if (r.status === 0 || r.status >= 500) return false; // left pending: it may have gone through
    await payRpc("pay_refund_done", { p_refund: rf.id, p_ok: false, p_refunded_halalas: 0, p_error: `tabby ${r.status} ${r.message}`.slice(0, 300) });
    // refused, often because it was given back on Tabby's own dashboard already: then it is recorded so, as sendRefund does
    const now = await call<TabbyPayment>(env.TABBY_SECRET_KEY, `/payments/${rf.provider_id}`, {}, f);
    if (now.ok) await refundSeen("tabby", rf.provider_id, tabbyGivenBack(now.data));
    return false;
  }
  const total = tabbyGivenBack(r.data) || halalas(rf.amount);
  const d = await payRpc<{ status?: string }>("pay_refund_done", { p_refund: rf.id, p_ok: true, p_refunded_halalas: total, p_error: null });
  if (d.status !== 200 || d.data?.status !== "done") return false;
  if (total > halalas(rf.amount)) await refundSeen("tabby", rf.provider_id, total); // more than this refund: as sendRefund does
  return true;
}

/** A refund whose payment Moyasar does not know (lib/pay/server.ts RefundElsewhere): sent through Tabby when Tabby holds
 *  that payment; null when it does not (or Tabby is off), false when Tabby could not be asked (left pending for the
 *  reconcile run). Staff refunds of a Tabby-paid order went to Moyasar and failed every time (bug hunt 2026-11-18). */
export async function tabbyRefundHeld(rf: Refund, env: TabbyEnv, f: typeof fetch = fetch): Promise<boolean | null> {
  if (!env.TABBY_SECRET_KEY || !rf.provider_id || !isTabbyId(rf.provider_id)) return null;
  const got = await call<TabbyPayment>(env.TABBY_SECRET_KEY, `/payments/${rf.provider_id}`, {}, f);
  if (!got.ok) return got.status === 404 ? null : false;
  return tabbyRefund({ id: rf.id, provider_id: rf.provider_id, amount: rf.amount }, env, f);
}

/** Whether a webhook carries the secret we registered it with (constant time). */
export const tabbyHookOk = (header: string | null, env: TabbyEnv) => !!env.TABBY_WEBHOOK_SECRET && !!header && safeEqual(header, env.TABBY_WEBHOOK_SECRET);

/** Tabby's own page about paying in parts ("Learn more"), without the price, which the line adds (components/store/
 *  TabbyLine.tsx): its guide's address for a site that writes the line itself, since our security headers load no script
 *  of Tabby's. The merchant code and the public key are made to be public (Tabby's snippets carry them). */
export const tabbyPromo = (env: TabbyEnv, locale: string): string =>
  `https://checkout.tabby.sa/promos/product-page/installments/${locale === "ar" ? "ar" : "en"}/?${new URLSearchParams({ currency: "SAR", merchant_code: env.TABBY_MERCHANT_CODE ?? "", public_key: env.TABBY_PUBLIC_KEY ?? "" })}`;
