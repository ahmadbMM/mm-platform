import { deliveryRange } from "./store-delivery";
import type { PaySettings } from "./pay/settings";

// A store order as its page shows it (store_order_get / store_order_track / customer_orders, which answer
// _store_order_json of rentals migration 20261110150000): its state, where it is on the way, how it was
// paid and when it is expected. The customer's own copy: the phone masked, the address only its city and
// district, and only the events staff marked public.

// The store build (2026-11-15, rentals migration 20261115235500; CONTRACTS.md section 3) added: out for delivery (F96), a
// gift card alone ("digital", F57), discounts (bundle F31, code F67), what a gift card paid, the gift note (F58), the
// delivery slot (F78), the day it was delivered, returns asked for (F93), the gift cards it bought, each line's own
// photo and address (X08) and whether it was reviewed (F94), and every refund with where it went (X09).
export type OrderStatus = "pending" | "paid" | "preparing" | "ready" | "shipped" | "out" | "delivered" | "cancelled" | "refunded";
export type OrderFulfil = "pickup" | "jeddah" | "ksa" | "digital";
export type OrderItem = {
  id: number | null; name: string; variant: string | null; qty: number; unit_price: number; product_id: string | null; variant_id: string | null;
  image: string | null; slug: string | null; gift_card: boolean; reviewed: boolean;
  /** A pre-order line (the product-management build 2026-11-19, _store_order_json), and its product's ships-on day
   *  (YYYY-MM-DD); absent on a database without them: not a pre-order. */
  preorder?: boolean; ships_on?: string | null;
};
export type OrderDiscount = { kind: "bundle" | "promo"; ref: string; amount: number };
export const RETURN_REASONS = ["wrong_size", "changed_mind", "damaged", "not_as_described", "other"] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];
export type OrderReturn = {
  id: string; kind: "return" | "exchange"; status: "open" | "approved" | "refused"; items: { item_id: number; qty: number }[];
  reason: ReturnReason; note: string | null; amount: number | null; created_at: string; decided_at: string | null;
};
/** expires_at: a year after it was issued (the owner, 2026-11-15; CONTRACTS.md Additions by lead 3), null from a database
 *  that does not say yet. masked: the code is shown as "GC-••••-••••-JKLM" (CONTRACTS.md Additions by lead: gift card
 *  codes): a code is the money, so the database gives the whole one only to staff and to its buyer (the order's gift key
 *  this browser kept from the checkout, or the account that placed the order); the order's link and Track order alone
 *  read it masked. */
export type IssuedGiftCard = { code: string; amount: number; balance: number; status: "active" | "void"; expires_at: string | null; masked: boolean };
/** dest: "card", "wallet" or "gift" (back onto the gift card that paid). */
export type OrderRefund = { amount: number; dest: string; status: string; at: string };
export type CreditReason = "return" | "cancelled" | "other";
/** A credit note: the document of money given back on an invoiced order (rentals store_credit_notes; ZATCA: a refund after
 *  an invoice is one, with a number of its own, the invoice it corrects, a reason and its own QR). number: "CN-000001";
 *  at: when it was issued; vat: the VAT inside the amount; dest: where the money went, as a refund's; items: the lines a
 *  return took back, empty when it is an amount alone; zatca_qr: as the order's. */
export type CreditNote = { number: string; at: string; amount: number; vat: number; dest: string; reason: CreditReason; items: { item_id: number; qty: number }[]; zatca_qr: string | null };
/** The seller as the order kept it when its invoice was issued (rentals _store_invoice, bug hunt 2026-11-18 stg11-4): the
 *  legal name in English and Arabic, the VAT number and the CR; each null when the database does not give it (an order
 *  issued before it kept them, or not issued yet). */
export type OrderSeller = { name_en: string | null; name_ar: string | null; vat: string | null; cr: string | null };
export type OrderPayment = { id: string; status: string; method: string | null; brand: string | null; last4: string | null; receipt_no: number | null; expires_at: string; paid_at: string | null; amount: number };
export type Order = {
  id: string; no: number; key: string | null; status: OrderStatus; fulfil: OrderFulfil; name: string; phone: string;
  address: { city?: string; district?: string } | null;
  subtotal: number; delivery_fee: number; total: number; wallet_paid: number; vat: number;
  courier: string | null; tracking_no: string | null; expires_at: string | null; paid_at: string | null; created_at: string; cancel_reason: string | null;
  /** The order's receipt number (receipt_numbers 'ord-<no>'), also for an order the wallet paid whole. */
  receipt_no: number | null;
  /** The store invoice's own number, "INV-000001", given when the order is paid (L06; CONTRACTS.md Additions by lead 4
   *  and by db 2: the JSON's `invoice`, or its number `invoice_no`); null before, and from a database that does not give
   *  it yet. */
  invoice_no: string | null;
  payment_id: string | null; payment: OrderPayment | null; items: OrderItem[];
  events: { at: string; status: string; note: string | null }[];
  refunds: OrderRefund[];
  /** subtotal - discount + delivery_fee = total; the card pays total - gift_paid - wallet_paid. */
  discount: number; discounts: OrderDiscount[]; promo_code: string | null; gift_paid: number;
  gift: boolean; gift_note: string | null; slot: { day: string; time: string; from?: string | null; to?: string | null } | null;
  /** The first "delivered" event: returns are counted from it (F93). */
  delivered_at: string | null;
  returns: OrderReturn[]; gift_cards: IssuedGiftCard[];
  /** The seller its invoice was issued under, or null (lib/store-after.ts invoiceSeller falls back to today's settings). */
  seller: OrderSeller | null;
  /** The credit notes issued on its invoice, oldest first; none from a database that does not issue them yet. */
  credit_notes: CreditNote[];
  /** ZATCA phase 2 (integration): the QR the company's certified e-invoicing service answered for this invoice (the JSON's
   *  `zatca.qr`), drawn in place of our own phase 1 one; null while no service is connected. */
  zatca_qr: string | null;
};

const STATUSES: readonly string[] = ["pending", "paid", "preparing", "ready", "shipped", "out", "delivered", "cancelled", "refunded"];
const FULFILS: readonly string[] = ["pickup", "jeddah", "ksa", "digital"];
const n = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : 0) || 0;
const s = (v: unknown) => (typeof v === "string" && v ? v : null);
const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);

/** The database's answer as an order, or null for anything else. */
export function orderOf(data: unknown, key: string | null = null): Order | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  const no = n(o.no);
  if (!no || !STATUSES.includes(String(o.status)) || !FULFILS.includes(String(o.fulfil))) return null;
  const p = o.payment && typeof o.payment === "object" ? (o.payment as Record<string, unknown>) : null;
  const a = o.address && typeof o.address === "object" ? (o.address as Record<string, unknown>) : null;
  return {
    id: String(o.id ?? ""), no, key: s(o.key) ?? key, status: o.status as OrderStatus, fulfil: o.fulfil as Order["fulfil"], name: String(o.name ?? ""), phone: String(o.phone ?? ""),
    address: a ? { city: s(a.city) ?? undefined, district: s(a.district) ?? undefined } : null,
    subtotal: n(o.subtotal), delivery_fee: n(o.delivery_fee), total: n(o.total), wallet_paid: n(o.wallet_paid), vat: n(o.vat),
    courier: s(o.courier), tracking_no: s(o.tracking_no), expires_at: s(o.expires_at), paid_at: s(o.paid_at), created_at: String(o.created_at ?? ""),
    receipt_no: o.receipt_no == null ? (p?.receipt_no == null ? null : n(p.receipt_no)) : n(o.receipt_no),
    invoice_no: docNoOf("INV", o.invoice) ?? docNoOf("INV", o.invoice_no),
    cancel_reason: s(o.cancel_reason), payment_id: s(o.payment_id),
    payment: p ? { id: String(p.id ?? ""), status: String(p.status ?? ""), method: s(p.method), brand: s(p.brand), last4: s(p.last4),
      receipt_no: p.receipt_no == null ? null : n(p.receipt_no), expires_at: String(p.expires_at ?? ""), paid_at: s(p.paid_at), amount: n(p.amount) } : null,
    items: arr(o.items).map((i) => ({
      id: i.id == null || !Number.isFinite(Number(i.id)) ? null : Number(i.id), name: String(i.name ?? ""), variant: s(i.variant), qty: n(i.qty),
      unit_price: n(i.unit_price), product_id: s(i.product_id), variant_id: s(i.variant_id), image: s(i.image), slug: s(i.slug),
      gift_card: i.gift_card === true, reviewed: i.reviewed === true,
      preorder: i.preorder === true, ships_on: typeof i.ships_on === "string" && /^\d{4}-\d{2}-\d{2}/.test(i.ships_on) ? i.ships_on.slice(0, 10) : null,
    })),
    events: arr(o.events).map((e) => ({ at: String(e.at ?? ""), status: String(e.status ?? ""), note: s(e.note) })),
    refunds: arr(o.refunds).map((r) => ({ amount: n(r.amount), dest: String(r.dest ?? ""), status: String(r.status ?? ""), at: String(r.at ?? "") })),
    discount: n(o.discount),
    discounts: arr(o.discounts).filter((d) => d.kind === "bundle" || d.kind === "promo").map((d) => ({ kind: d.kind as OrderDiscount["kind"], ref: String(d.ref ?? ""), amount: n(d.amount) })),
    promo_code: s(o.promo_code), gift_paid: n(o.gift_paid), gift: o.gift === true, gift_note: s(o.gift_note),
    slot: slotOf(o.slot), delivered_at: s(o.delivered_at),
    returns: arr(o.returns).map(returnOf).filter((r): r is OrderReturn => !!r),
    gift_cards: arr(o.gift_cards).filter((g) => typeof g.code === "string" && g.code).map((g) => ({
      code: String(g.code), amount: n(g.amount), balance: n(g.balance), status: g.status === "void" ? "void" : "active", expires_at: s(g.expires_at),
      masked: g.masked === true || String(g.code).includes("•") })),
    seller: sellerOf(o),
    credit_notes: arr(o.credit_notes).map(creditNoteOf).filter((c): c is CreditNote => !!c).sort((a, b) => a.number.localeCompare(b.number, "en", { numeric: true })),
    zatca_qr: zatcaQrOf(o.zatca),
  };
}

/** The seller kept on the order: its `seller` object ({name_en, name_ar, vat, cr}) or the columns themselves (seller_name_en,
 *  seller_name_ar, seller_vat, seller_cr), whichever the database answers; null when it carries none. A VAT number counts
 *  only as 15 digits, as the invoice's QR needs it. */
function sellerOf(o: Record<string, unknown>): OrderSeller | null {
  const x = o.seller && typeof o.seller === "object" ? (o.seller as Record<string, unknown>) : null;
  const t = (a: unknown, b: unknown) => (typeof a === "string" && a.trim() ? a.trim() : typeof b === "string" && b.trim() ? b.trim() : null);
  const vat = t(x?.vat ?? x?.seller_vat, o.seller_vat);
  const seller: OrderSeller = {
    name_en: t(x?.name_en ?? x?.seller_name_en, o.seller_name_en), name_ar: t(x?.name_ar ?? x?.seller_name_ar, o.seller_name_ar),
    vat: vat && /^\d{15}$/.test(vat) ? vat : null, cr: t(x?.cr ?? x?.seller_cr, o.seller_cr),
  };
  return seller.name_en || seller.name_ar || seller.vat || seller.cr ? seller : null;
}

/** A document's number as the database writes it (an invoice's "INV-000042", its `invoice`; a credit note's "CN-000001"), or
 *  its number alone (`invoice_no`, `no`) written that way. */
function docNoOf(series: "INV" | "CN", v: unknown): string | null {
  if (typeof v === "number" && Number.isInteger(v) && v > 0) return `${series}-${String(v).padStart(6, "0")}`;
  const t = typeof v === "string" ? v.trim() : "";
  return t.startsWith(`${series}-`) && /^\d{6,}$/.test(t.slice(series.length + 1)) ? t : null;
}

/** A credit note the page can draw whole, or null: without its number, its day, its amount and its VAT it is no document. */
function creditNoteOf(r: Record<string, unknown>): CreditNote | null {
  const number = docNoOf("CN", r.number) ?? docNoOf("CN", r.no), at = s(r.at);
  const amount = n(r.amount), vat = r.vat == null ? NaN : Number(r.vat);
  if (!number || !at || !Number.isFinite(Date.parse(at)) || amount <= 0 || !(vat >= 0 && vat <= amount)) return null;
  return {
    number, at, amount, vat, dest: String(r.dest ?? ""), reason: r.reason === "return" || r.reason === "cancelled" ? r.reason : "other",
    items: linesOf(r.items), zatca_qr: zatcaQrOf(r.zatca),
  };
}

/** The QR inside a document's `zatca` ({uuid, hash, qr, status}, as the certified service answered); base64, and under 700
 *  characters as ZATCA builds it. */
function zatcaQrOf(v: unknown): string | null {
  const q = v && typeof v === "object" ? (v as Record<string, unknown>).qr : null;
  return typeof q === "string" && q.length <= 1000 && /^[A-Za-z0-9+/]+={0,2}$/.test(q) ? q : null;
}

const linesOf = (v: unknown) => arr(v).map((x) => ({ item_id: n(x.item_id), qty: n(x.qty) })).filter((x) => x.item_id > 0 && x.qty > 0);

function slotOf(v: unknown): { day: string; time: string; from?: string | null; to?: string | null } | null {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!(o && typeof o.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.day) && typeof o.time === "string" && o.time)) return null;
  // the window's hours as the order was booked (store_checkout keeps them with the slot, bug hunt 2026-11-18), when it has them
  const hm = (x: unknown) => (typeof x === "string" && /^\d{2}:\d{2}$/.test(x) ? x : null);
  const from = hm(o.from), to = hm(o.to);
  return from && to ? { day: o.day, time: o.time, from, to } : { day: o.day, time: o.time };
}

function returnOf(r: Record<string, unknown>): OrderReturn | null {
  const status = r.status === "approved" || r.status === "refused" ? r.status : r.status === "open" ? "open" : null;
  if (!s(r.id) || !status) return null;
  const reason = (RETURN_REASONS as readonly string[]).includes(String(r.reason)) ? (r.reason as ReturnReason) : "other";
  return {
    id: String(r.id), kind: r.kind === "exchange" ? "exchange" : "return", status,
    items: linesOf(r.items),
    reason, note: s(r.note), amount: r.amount == null ? null : n(r.amount), created_at: String(r.created_at ?? ""), decided_at: s(r.decided_at),
  };
}

/** "MM-1001". */
export const orderNo = (no: number) => `MM-${no}`;

/** The steps an order goes through, for its kind: paid, preparing, ready (pickup) or on its way, then
 *  collected or delivered. `at` is the index of the step it has reached, -1 before it is paid; null when it
 *  left the way (cancelled, refunded). */
export function orderSteps(o: Pick<Order, "status" | "fulfil">): { steps: string[]; at: number | null } {
  if (o.fulfil === "digital") {
    // a gift card alone: paid, then delivered at once (its code is on the order's page)
    const at: Record<string, number> = { pending: -1, paid: 0, preparing: 0, delivered: 1 };
    return { steps: ["paid", "delivered"], at: o.status in at ? at[o.status] : null };
  }
  const pickup = o.fulfil === "pickup";
  // out for delivery (F96) takes the place of "shipped" on the third step
  const steps = ["paid", "preparing", pickup ? "ready" : o.status === "out" ? "out" : "shipped", pickup ? "collected" : "delivered"];
  const at: Record<string, number> = { pending: -1, paid: 0, preparing: 1, ready: 2, shipped: 2, out: 2, delivered: 3 };
  return { steps, at: o.status in at ? at[o.status] : null };
}

/** When the order went out for delivery, if it is out now (F96): the "out" event's time, for "Out for delivery today". */
export const outAt = (o: Pick<Order, "status" | "events">): string | null =>
  o.status === "out" ? [...o.events].reverse().find((e) => e.status === "out")?.at ?? null : null;

/** The products of this order a review can still be left for (F94): delivered, not a gift card, not yet reviewed; one
 *  id per product. */
export function reviewable(o: Pick<Order, "status" | "items">): string[] {
  if (o.status !== "delivered") return [];
  return [...new Set(o.items.filter((i) => i.product_id && !i.gift_card && !i.reviewed).map((i) => i.product_id as string))];
}

/** Whether "Pay now" still has a payment to go to: unpaid, and its hold not over. */
export const payable = (o: Order, now: number) =>
  o.status === "pending" && !!o.payment && o.payment.status === "initiated" && Date.parse(o.payment.expires_at) > now;

/** "Report a mistake in this order" is offered for a day after it was placed. */
export const reportable = (o: Pick<Order, "created_at" | "status">, now: number) =>
  o.status !== "pending" && now - Date.parse(o.created_at) < 24 * 3600 * 1000;

/** Never paid and cancelled (its hold ran out): its items can go back into the cart. */
export const unpaidCancel = (o: Order) => o.status === "cancelled" && !o.paid_at;

/** The days a delivery is expected, counted from the day it was paid (else placed) in Riyadh, or from a pre-order line's
 *  later ships-on day; null for a
 *  pickup, an order already delivered or no longer on its way. */
export function orderExpected(o: Order, s: PaySettings): { from: string; to: string } | null {
  if (o.fulfil === "pickup" || o.fulfil === "digital" || !["paid", "preparing", "shipped", "out"].includes(o.status)) return null;
  const from = o.paid_at ?? o.created_at;
  const d = Date.parse(from);
  if (!Number.isFinite(d)) return null;
  const paidDay = new Date(d + 3 * 3600 * 1000).toISOString().slice(0, 10); // Riyadh is UTC+3 all year
  // A pre-order line ships on its own day: the order is counted from the latest of those when it is later than the paid day
  const day = o.items.reduce((b, i) => (i.preorder && i.ships_on && i.ships_on > b ? i.ships_on : b), paidDay);
  return deliveryRange(s.delivery[o.fulfil].days, day);
}

/** How a payment was made, as the receipt says it: "mada •••• 1234", "Apple Pay · Visa •••• 1234", "Tabby" (which has
 *  no card), or null when nothing is known. The order page and the pay page say the same words. */
export function paidWithOf(p: { method: string | null; brand: string | null; last4: string | null }): string | null {
  const brands: Record<string, string> = { mada: "mada", visa: "Visa", master: "Mastercard", mastercard: "Mastercard", amex: "American Express" };
  const methods: Record<string, string> = { applepay: "Apple Pay", stcpay: "STC Pay", samsungpay: "Samsung Pay", googlepay: "Google Pay", tabby: "Tabby" };
  const brand = p.brand ? brands[p.brand.toLowerCase()] ?? p.brand : null;
  const method = p.method ? methods[p.method.toLowerCase()] ?? null : null;
  const name = [method, brand].filter(Boolean).join(" · ") || null;
  return name ? `${name}${p.last4 ? ` •••• ${p.last4}` : ""}` : p.last4 ? `•••• ${p.last4}` : null;
}

/** How it was paid, as the receipt says it: "mada •••• 1234", "Apple Pay", "Tabby", or null when not paid online. */
export function paidWith(p: OrderPayment | null): string | null {
  if (!p || !["paid", "refunded", "partly_refunded"].includes(p.status)) return null;
  return paidWithOf(p);
}
