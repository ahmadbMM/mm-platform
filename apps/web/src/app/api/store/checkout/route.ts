import { guard, json, langOf, payError, refusedVariant } from "@/lib/pay/http";
import { payRpc, type PayView } from "@/lib/pay/server";
import { extrasOf, needsPlus, sxRefusal } from "@/lib/sx-b3";

// POST /api/store/checkout: places a store order (store_checkout) and answers where to pay it. A guest
// may order (name and a Saudi mobile; the order is tracked by its number and that phone); a signed-in
// account's order is theirs, and only they may let the wallet pay part of it. The body names variants and
// quantities, never a price: every price, the delivery fee and the total are the database's. Stock is held
// for store.orderMinutes while the customer pays, and put back if they do not.
// Body: {items:[{variant, qty}], fulfil, contact:{name, phone, email}, address?, note?, wallet?, lang}, and since the store
// build (2026-11-15, CONTRACTS.md section 5.1) promo?, giftCard?, gift?, giftNote?, slot?: {day, time}; fulfil "digital"
// for gift cards alone. The database checks every one of them (the licence, the code, the card, the slot).
// An order that buys gift cards also answers its gift key (giftKey): the checkout's browser keeps it, and it alone then
// sees the cards' whole codes on the order's page (CONTRACTS.md Additions by lead: gift card codes).
export async function POST(req: Request) {
  const g = await guard(req, { signin: false });
  if (!g.ok) return g.res;
  const b = g.body;
  const items = Array.isArray(b.items)
    ? b.items.slice(0, 20).map((x) => {
        const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
        return { variant: typeof o.variant === "string" ? o.variant : "", qty: Number(o.qty) };
      }).filter((x) => /^[0-9a-f-]{36}$/i.test(x.variant) && Number.isInteger(x.qty) && x.qty >= 1 && x.qty <= 10)
    : [];
  if (!items.length) return json({ ok: false, error: "empty" }, 400);
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
  const c = (b.contact && typeof b.contact === "object" ? b.contact : {}) as Record<string, unknown>;
  const a = (b.address && typeof b.address === "object" ? b.address : {}) as Record<string, unknown>;
  const order = {
    items,
    fulfil: str(b.fulfil, 10),
    contact: { name: str(c.name, 60), phone: str(c.phone, 20), email: str(c.email, 120) },
    address: { city: str(a.city, 40), district: str(a.district, 60), street: str(a.street, 80), building: str(a.building, 10),
               postal: str(a.postal, 5), extra: str(a.extra, 4), short: str(a.short, 8), notes: str(a.notes, 200) },
    note: str(b.note, 300),
    wallet: b.wallet === true && !!g.acct,
    lang: langOf(b.lang),
    promo: str(b.promo, 24),
    gift_card: str(b.giftCard, 20),
    gift: b.gift === true || undefined,
    gift_note: b.gift === true ? str(b.giftNote, 200) : undefined,
    slot: slotOf(b.slot),
  };
  // The build of 2026-11-18 (B3, lib/sx-b3.ts extrasOf): a quote's token (N23), a company (N34), a Jeddah map pin (N07),
  // a handover slot (N13), a booked session (N15), still learning (N17), a Ramadan slot (N36). An order with any of them
  // goes through store_checkout_plus, which places it with store_checkout and checks and keeps them in the same
  // transaction (a refusal undoes the whole order); the pages send them only while their settings are on, which the
  // database work brings.
  const extras = extrasOf(b);
  const plus = needsPlus(extras, order.fulfil, order.slot); // every Jeddah slot too: the season rule is only there
  const r = await payRpc<{ order: { id: string; no: number; status: string; total: number }; key: string; payment: PayView | null; gift_key?: string | null }>(plus ? "store_checkout_plus" : "store_checkout", {
    p_id: g.acct?.id ?? null, p_token: g.acct?.token ?? null, p_order: plus ? { ...order, ...extras } : order,
  }, undefined, req); // the shopper's own address, for a meter the database keeps per visitor (_store_visitor)
  if (r.status !== 200 || !r.data) {
    const mine = sxRefusal(r.message);
    if (mine) return json({ ok: false, error: mine }, 409);
    const e = payError(r);
    return json({ ok: false, error: e.error, variant: refusedVariant(r.message) }, e.status);
  }
  const { order: o, key, payment, gift_key } = r.data;
  return json({
    ok: true, no: o.no, key,
    url: payment ? `/pay/${payment.id}` : `/store/order/${o.no}?k=${key}`,
    ...(typeof gift_key === "string" && /^[0-9a-f]{32}$/.test(gift_key) ? { giftKey: gift_key } : {}),
  });
}

/** A delivery slot as the body names it ({day: YYYY-MM-DD, time: an id}), or nothing. */
function slotOf(v: unknown): { day: string; time: string } | undefined {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return typeof o.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.day) && typeof o.time === "string" && /^[a-z0-9]{1,12}$/.test(o.time)
    ? { day: o.day, time: o.time } : undefined;
}
