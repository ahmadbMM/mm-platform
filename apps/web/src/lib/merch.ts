import { proofKind } from "./badge-request";

// The MMC x KAUST collection (the owner, 2026-12-02: "create a new featured t-shirts and hoodies selling page on both
// website and booking app i want it to be pinned in the home page on loading ... put the micromobility bank account
// details and ask them to transfer the money to it in order to purchase it and ask them to attach the payment proof and
// let staff approve it later in order to reserve them a t-shirt"). micromobility.sa/merch reads the booking app's
// functions (rentals migration 2026120212xxxx_merch_kaust): merch_public for anyone, customer_merch for a signed-in rider
// (their price, the bank details and their own orders), customer_merch_order (the order, its receipt required) and
// customer_merch_cancel, through app/api/account/merch. The plain logic lives here, apart from the page, so it can be
// tested: reading the answers, the order being put together, the IBAN in groups, the refusals.
// Prices always come from the database's tier, never from the page; stock is only "in stock" or "sold out" (no counts
// for customers, the house rule).

export const MERCH_PATH = "/merch";
export const COLORS = ["black", "white"] as const;
/** Every size the collection may sell, in order; each item and colour offers the ones its stock lists (item.sizes keys):
 *  the T-shirt XS to 2XL, the hoodie S to 3XL (the owner, 2026-12-02). */
export const SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"] as const;
export const PICKUPS = ["ktri", "branch", "jcc"] as const;
export type Color = (typeof COLORS)[number];
export type Size = (typeof SIZES)[number];
export type Pickup = (typeof PICKUPS)[number];
export type Tier = "full" | "member" | "attendee" | "participant";
export type OrderStatus = "pending" | "approved" | "rejected" | "handed" | "cancelled";

/** Up to 20 lines, 1 to 10 of each (the database's limits). */
export const MAX_LINES = 20;
export const MAX_QTY = 10;
/** The receipt as the database takes it (3 MB at most, as a badge request's). */
export const PROOF_MAX = 3_000_000;

export type MerchItem = {
  id: string; name: string; nameAr: string;
  /** The full and the member price, incl. VAT. */
  full: number; member: number;
  /** The signed-in rider's own price for it (their tier's), or null when signed out. */
  unit: number | null;
  /** In stock (true) or sold out, per colour and size: only the colours and sizes the item comes in (the white hoodie
   *  was dropped, 2026-12-02), so never index it without a guard - use colorsOf / sizesFor / inStockAt. */
  sizes: Partial<Record<Color, Partial<Record<Size, boolean>>>>;
};
export type Bank = { bank: string; bankAr: string; beneficiary: string; beneficiaryAr: string; iban: string; accountNo: string };
export type OrderLine = { item: string; color: Color; size: Size; qty: number; unit: number };
export type MerchOrder = { ref: string; lines: OrderLine[]; total: number; pickup: Pickup; status: OrderStatus; at: string; reply: string | null };
/** The size chart staff fill in: free text per item and size ("Chest 52 cm · Length 71 cm"); none until they do. */
export type SizeChart = Record<string, Partial<Record<Size, string>>>;
export type Merch = {
  open: boolean; items: MerchItem[]; ktriOpen: boolean; vatNo: string; crNo: string;
  /** Signed in only: the rider's tier, the bank details and their own orders. */
  tier: Tier | null; bank: Bank | null; orders: MerchOrder[] | null;
  chart: SizeChart | null;
};

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
const isColor = (v: unknown): v is Color => (COLORS as readonly unknown[]).includes(v);
const isSize = (v: unknown): v is Size => (SIZES as readonly unknown[]).includes(v);
const isPickup = (v: unknown): v is Pickup => (PICKUPS as readonly unknown[]).includes(v);
const ITEM_ID = /^[a-z][a-z0-9_]{1,19}$/;
const TIERS = new Set<Tier>(["full", "member", "attendee", "participant"]);
const STATUSES = new Set<OrderStatus>(["pending", "approved", "rejected", "handed", "cancelled"]);

/** A size's stock as the database says it: true / "in" / a number above 0 is in stock; anything else sold out. */
const inStock = (v: unknown) => v === true || v === "in" || (typeof v === "number" && v > 0);

function sizesOf(v: unknown): MerchItem["sizes"] {
  const o = obj(v);
  const out: MerchItem["sizes"] = {};
  for (const c of COLORS) {
    const row = obj(o?.[c]);
    if (!row) continue;
    const sizes: Partial<Record<Size, boolean>> = {};
    for (const s of SIZES) if (s in row) sizes[s] = inStock(row[s]);
    if (Object.keys(sizes).length) out[c] = sizes;
  }
  return out;
}

function linesOf(v: unknown): OrderLine[] {
  let a = v;
  if (typeof a === "string") { try { a = JSON.parse(a); } catch { a = null; } }
  if (!Array.isArray(a)) return [];
  return a.flatMap((x) => {
    const l = obj(x);
    if (!l || typeof l.item !== "string" || !isColor(l.color) || !isSize(l.size)) return [];
    const qty = Math.round(Number(l.qty));
    return qty >= 1 ? [{ item: l.item, color: l.color, size: l.size, qty, unit: num(l.unit) ?? 0 }] : [];
  });
}

/** The rider's own orders, newest first. */
export function ordersOf(v: unknown): MerchOrder[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const o = obj(x);
    if (!o || typeof o.ref !== "string" || !o.ref || !isPickup(o.pickup) || !STATUSES.has(o.status as OrderStatus)) return [];
    return [{ ref: o.ref, lines: linesOf(o.lines), total: num(o.total) ?? 0, pickup: o.pickup, status: o.status as OrderStatus,
      at: str(o.created_at) || str(o.at), reply: str(o.reply) || null }];
  }).sort((a, b) => b.at.localeCompare(a.at));
}

function bankOf(v: unknown): Bank | null {
  const b = obj(v);
  if (!b) return null;
  const iban = str(b.iban).replace(/\s+/g, "").toUpperCase();
  if (!iban) return null;
  return { bank: str(b.bank_name) || str(b.bank), bankAr: str(b.bank_name_ar) || str(b.bank_ar), beneficiary: str(b.beneficiary), beneficiaryAr: str(b.beneficiary_ar),
    iban, accountNo: str(b.account_no) || str(b.account) };
}

function chartOf(v: unknown): SizeChart | null {
  const o = obj(v);
  if (!o) return null;
  const out: SizeChart = {};
  for (const [id, row] of Object.entries(o)) {
    const r = obj(row);
    if (!r || !ITEM_ID.test(id)) continue;
    for (const s of SIZES) {
      const t = str(r[s]).slice(0, 120);
      if (t) (out[id] ??= {})[s] = t;
    }
  }
  return Object.keys(out).length ? out : null;
}

/** merch_public's or customer_merch's answer; null for anything else (customer_merch answers null for a bad token). */
export function readMerch(v: unknown): Merch | null {
  const o = obj(v);
  if (!o || !Array.isArray(o.items)) return null;
  // the rider's own price: on the item (unit), or in a map by item id (unit / units)
  const units = obj(o.units) ?? obj(o.unit);
  const items = (o.items as unknown[]).flatMap((x) => {
    const i = obj(x);
    if (!i || typeof i.id !== "string" || !ITEM_ID.test(i.id)) return [];
    const full = num(i.price_full), member = num(i.price_member);
    if (full == null || member == null) return [];
    const unit = num(i.unit) ?? num(units?.[i.id]);
    return [{ id: i.id, name: str(i.name) || i.id, nameAr: str(i.name_ar), full, member, unit, sizes: sizesOf(i.sizes) }];
  });
  const tier = TIERS.has(o.tier as Tier) ? (o.tier as Tier) : null;
  return {
    open: o.open === true, items, ktriOpen: o.ktri_open === true, vatNo: str(o.vat_no), crNo: str(o.cr_no),
    tier, bank: bankOf(o.bank), orders: tier || "orders" in o ? ordersOf(o.orders) : null,
    chart: chartOf(o.size_chart),
  };
}

/** The route's answer, which is already read (readMerch) on the server: checked for its shape, not read again. */
export function asMerch(v: unknown): Merch | null {
  const o = obj(v);
  return o && Array.isArray(o.items) && typeof o.open === "boolean" ? (o as unknown as Merch) : null;
}

/** Whether a rider still has an order on its way (waiting for the check, or reserved): the account menu keeps its row to
 *  /merch for them after the shop closes (the owner's default, 2026-12-02). */
export const hasLiveOrder = (m: Merch | null): boolean => !!m?.orders?.some((o) => o.status === "pending" || o.status === "approved");

/** Whether the home card and pop-up show: orders are open and there is something to sell. */
export const merchOn = (m: Merch | null): boolean => !!m && m.open && m.items.length > 0;

/** Whether a colour has any size left. */
export const colorLeft = (it: MerchItem, c: Color) => SIZES.some((s) => inStockAt(it, c, s));
/** The colours an item comes in, in order (black, white). */
export const colorsOf = (it: MerchItem): Color[] => COLORS.filter((c) => !!it.sizes[c]);
/** The sizes an item comes in for a colour, in order (XS to 3XL). */
export const sizesFor = (it: MerchItem, c: Color): Size[] => SIZES.filter((s) => it.sizes[c]?.[s] !== undefined);
/** Whether an item has a colour and size in stock (false for one it does not come in). */
export const inStockAt = (it: MerchItem, c: Color, s: Size): boolean => it.sizes[c]?.[s] === true;
/** Whether an item has anything left at all. */
export const itemLeft = (it: MerchItem) => colorsOf(it).some((c) => colorLeft(it, c));

/** The price a rider pays for an item: their tier's (from the database), else the full price. */
export const priceOf = (it: MerchItem) => it.unit ?? it.full;
/** The tier's word: an event price (attendee or participant), the member price, or none. */
export const tierKind = (t: Tier | null): "event" | "member" | null => (t === "attendee" || t === "participant" ? "event" : t === "member" ? "member" : null);

// ── The order being put together, in the browser ────────────────────────────────────────────────────────────────────
export type CartLine = { item: string; color: Color; size: Size; qty: number };
const same = (a: CartLine, b: CartLine) => a.item === b.item && a.color === b.color && a.size === b.size;

/** The cart with `l` added: to the same item, colour and size when it is there (10 at most), else as a new line (20 at most). */
export function addLine(cart: CartLine[], l: CartLine): CartLine[] {
  const i = cart.findIndex((x) => same(x, l));
  if (i >= 0) return cart.map((x, j) => (j === i ? { ...x, qty: Math.min(MAX_QTY, x.qty + l.qty) } : x));
  if (cart.length >= MAX_LINES) return cart;
  return [...cart, { ...l, qty: Math.max(1, Math.min(MAX_QTY, l.qty)) }];
}
export const setQty = (cart: CartLine[], i: number, qty: number): CartLine[] =>
  qty < 1 ? cart.filter((_, j) => j !== i) : cart.map((x, j) => (j === i ? { ...x, qty: Math.min(MAX_QTY, qty) } : x));

/** The cart's total at the rider's own prices (what the database will charge, as far as the page knows). */
export function cartTotal(cart: CartLine[], items: MerchItem[]): number {
  const t = cart.reduce((s, l) => s + (priceOf(items.find((x) => x.id === l.item) ?? ({ full: 0, unit: null } as MerchItem)) * l.qty), 0);
  return Math.round(t * 100) / 100;
}
/** The cart's lines no longer in stock (a size that sold out since it was added). */
export const soldOutLines = (cart: CartLine[], items: MerchItem[]) =>
  cart.filter((l) => { const it = items.find((x) => x.id === l.item); return !it || !inStockAt(it, l.color, l.size); });

// ── What the page posts, read safely on the server ──────────────────────────────────────────────────────────────────
const NAME_MAX = 120;
export type OrderBody = { lines: CartLine[]; pickup: Pickup; proof: string; proofName: string | null; ref: string | null };

/** The order a page posts, {lines, pickup, proof, proofName?, ref?}; null when it cannot be one. The receipt is required. */
export function orderBody(body: unknown): OrderBody | null {
  const b = obj(body);
  if (!b || !Array.isArray(b.lines) || !b.lines.length || b.lines.length > MAX_LINES || !isPickup(b.pickup)) return null;
  const lines: CartLine[] = [];
  for (const x of b.lines) {
    const l = obj(x);
    if (!l || typeof l.item !== "string" || !ITEM_ID.test(l.item) || !isColor(l.color) || !isSize(l.size)) return null;
    if (typeof l.qty !== "number" || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY) return null;
    lines.push({ item: l.item, color: l.color, size: l.size, qty: l.qty });
  }
  if (!proofKind(b.proof)) return null;
  const name = typeof b.proofName === "string" ? b.proofName.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(-NAME_MAX) : "";
  return { lines, pickup: b.pickup, proof: b.proof as string, proofName: name || null, ref: proposedRef(b.ref) };
}

/** An order reference as the database makes them (MK7QX2; MK-4821 before 2026-12-03): letters, digits and at most one dash, 3 to 16 long. */
export const REF = /^[A-Z0-9]{1,6}-?[A-Z0-9]{2,10}$/;
/** The characters of a reference the page makes (no 0, 1, I or O, which read alike), as the database's. */
export const REF_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
/** A reference the page makes before the transfer, for the buyer to write in its note (customer_merch_order's p_ref:
 *  the database keeps it when well formed and unused, else makes another; the page always shows the one it answers). */
export function newRef(rand: (n: number) => number = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }): string {
  let r = "MK"; // no hyphen: a bank's transfer note refuses one (the user, 2026-12-03)
  for (let i = 0; i < 4; i++) r += REF_CHARS[rand(REF_CHARS.length)];
  return r;
}
/** A reference a page proposes, as the route passes it on; null for anything else. */
export const proposedRef = (v: unknown): string | null => (typeof v === "string" && /^MK-?[2-9A-HJ-NP-Z]{4}$/.test(v) ? v : null); // a page loaded before 2026-12-03 proposes MK-XXXX
export const refOf = (v: unknown): string | null => (typeof v === "string" && REF.test(v.trim().toUpperCase()) ? v.trim().toUpperCase() : null);

/** "limit": three orders already wait for staff's check (the database refuses a fourth pending one per person). */
export type MerchRefusal = "signin" | "closed" | "stock" | "proof" | "reused" | "pickup" | "limit" | "gone" | "generic";
const REFUSALS: MerchRefusal[] = ["closed", "stock", "proof", "reused", "pickup", "limit"];

/** The database's refusal, as the route says it: from an answer {ok: false, error} or from a raised message. */
export function merchRefusal(v: unknown, message = ""): MerchRefusal {
  const e = obj(v)?.error;
  if (e === "token") return "signin";
  if (typeof e === "string" && (REFUSALS as string[]).includes(e)) return e as MerchRefusal;
  if (e === "state" || e === "gone" || e === "not_pending" || e === "status") return "gone";
  const m = message.toLowerCase();
  if (/\btoken\b|bad_token/.test(m)) return "signin";
  for (const r of REFUSALS) if (new RegExp(`\\b${r}\\b`).test(m)) return r;
  return "generic";
}
/** The lines a 'stock' refusal names (the ones sold out), as far as the database says them. */
export function stockLines(v: unknown): { item: string; color: Color; size: Size }[] {
  const a = obj(v)?.lines;
  return Array.isArray(a) ? a.flatMap((x) => { const l = obj(x); return l && typeof l.item === "string" && isColor(l.color) && isSize(l.size) ? [{ item: l.item, color: l.color, size: l.size }] : []; }) : [];
}

// ── Showing it ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** An IBAN in groups of four, as it is printed: "SA82 0500 0068 2062 0017 5000". */
export const ibanGroups = (iban: string) => iban.replace(/\s+/g, "").replace(/(.{4})(?=.)/g, "$1 ");

/** The picture of an item in a colour, front or back (public/site/merch). */
export const merchImg = (item: string, color: Color, side: "front" | "back") => `/site/merch/${item}-${color}-${side}.webp`;
/** The art on the home card and the pop-up. */
export const MERCH_ART = "/site/merch/art-back-dark.webp";

/** This browser's mark that the pop-up was shown: per device before sign-in, per account after (storeKey of the id). */
export const popKey = (who: string | null) => (who ? `mm_merch_pop_${who}` : "mm_merch_pop");
/** A browser test that is not about the pop-up starts with this cookie (e2e/site/xp-state.ts), as if it had seen it. */
export const POP_QUIET_COOKIE = "mm_merch_pop";

/** The contact the page names (the tech support number the booking app and My Account give). */
export const MERCH_WA = "966566668818";
export const MERCH_WA_SHOWN = "+966 56 666 8818";
