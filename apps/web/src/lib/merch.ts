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
export const PICKUPS = ["ktri", "branch", "jcc", "saturday"] as const; // saturday: the Saturday Social Ride (the user, 2026-12-03; migration 20261203140000)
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
  /** Staff's look for the item (merch_items.look): its words, pictures and colour names; empty = today's. */
  look: ItemLook;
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
  /** The database compares an order's total with the one the page showed (customer_merch's checks_total, 2026-12-25,
   *  rentals 20261225200200): the page sends its total only then, since an older customer_merch_order has no p_total and
   *  would refuse the whole call. Absent on a copy from before. */
  checksTotal?: boolean;
  chart: SizeChart | null;
  /** Staff's look for the page (merch_settings.look); empty = today's page exactly. */
  look: MerchLook;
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
export function readMerch(v: unknown, store?: string): Merch | null {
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
    return [{ id: i.id, name: str(i.name) || i.id, nameAr: str(i.name_ar), full, member, unit, sizes: sizesOf(i.sizes), look: readItemLook(i.look, store) }];
  });
  const tier = TIERS.has(o.tier as Tier) ? (o.tier as Tier) : null;
  return {
    open: o.open === true, items, ktriOpen: o.ktri_open === true, vatNo: str(o.vat_no), crNo: str(o.cr_no),
    tier, bank: bankOf(o.bank), orders: tier || "orders" in o ? ordersOf(o.orders) : null,
    ...(o.checks_total === true ? { checksTotal: true } : {}),
    chart: chartOf(o.size_chart), look: readLook(o.look, store),
  };
}

// ── Staff's look (the user, 2026-12-03: "include customizationn as much as possible ... in the merch page too") ──────
// merch_settings.look and merch_items.look (rentals migration 20261203120000_merch_look), as the booking app's page reads
// them: a text staff wrote, per language, in the visitor's language, else English, else the page's own word; switches
// that are on unless staff turned them off; an accent colour; a banner; the collection places staff do not offer; and
// per item a name, a description, a badge, pictures per colour and colour names. A picture is taken only from the
// booking app's photo store or from the MicroMobility sites (okImg); anything else is dropped. Missing = today's page.
export type LangText = Record<string, string>;
export const LOOK_TEXTS = ["title", "intro", "card_title", "card_text", "popup_title", "popup_text", "returns", "collect_note", "badge"] as const;
export type LookText = (typeof LOOK_TEXTS)[number];
export const LOOK_SHOWS = ["home_card", "popup", "size_chart", "returns", "vat", "seller"] as const;
export type LookShow = (typeof LOOK_SHOWS)[number];
export const ACCENTS = ["green", "black", "orange", "blue", "red", "purple"] as const;
export type Accent = (typeof ACCENTS)[number];
export type MerchLook = {
  text: Partial<Record<LookText, LangText>>;
  show: Record<LookShow, boolean>;
  accent: Accent | null;
  hero: string | null;
  /** false: staff do not offer the place to riders. */
  pickups: Record<Pickup, boolean>;
  pickupText: Partial<Record<Pickup, LangText>>;
};
export type ItemLook = {
  name: LangText | null; desc: LangText | null; badge: LangText | null;
  photos: Partial<Record<Color, string[]>>;
  colors: Partial<Record<Color, LangText>>;
};
export const NO_LOOK: MerchLook = {
  text: {}, show: { home_card: true, popup: true, size_chart: true, returns: true, vat: true, seller: true },
  accent: null, hero: null, pickups: { ktri: true, branch: true, jcc: true, saturday: true }, pickupText: {},
};
export const NO_ITEM_LOOK: ItemLook = { name: null, desc: null, badge: null, photos: {}, colors: {} };

const LANG = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
const TEXT_MAX = 2000;
const PHOTOS_MAX = 8;
/** A text in several languages: only language codes with a non-empty text; null when there is none. */
function langText(v: unknown): LangText | null {
  const o = obj(v);
  if (!o) return null;
  const out: LangText = {};
  for (const [k, t] of Object.entries(o)) {
    const s = typeof t === "string" ? t.replace(/\r\n?/g, "\n").trim().slice(0, TEXT_MAX) : "";
    if (s && LANG.test(k)) out[k] = s;
  }
  return Object.keys(out).length ? out : null;
}
/** A text in the visitor's language, else English; null when staff wrote neither (the page's own word then). */
export const lookText = (t: LangText | null | undefined, locale: string): string | null => (t ? t[locale] || t.en || null : null);

/** Whether a picture may be shown: https only, from the booking app's photo store (the `photos` bucket, on the site's
 *  database or on a supabase.co project, as the booking app takes them) or from micromobility.sa /
 *  experiences.micromobility.sa. */
export function okImg(v: unknown, store: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL): v is string {
  if (typeof v !== "string" || v.length > 1000) return false;
  let u: URL;
  try { u = new URL(v); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  if (u.hostname === "micromobility.sa" || u.hostname === "experiences.micromobility.sa") return true;
  if (!u.pathname.startsWith("/storage/v1/object/public/photos/") || u.pathname.length <= 33) return false;
  if (/^[a-z0-9]+\.supabase\.co$/.test(u.hostname)) return true;
  let base: URL;
  try { base = new URL(store || ""); } catch { return false; }
  return base.protocol === "https:" && u.host === base.host;
}

function textsOf<K extends string>(v: unknown, keys: readonly K[]): Partial<Record<K, LangText>> {
  const o = obj(v);
  const out: Partial<Record<K, LangText>> = {};
  for (const k of keys) { const t = langText(o?.[k]); if (t) out[k] = t; }
  return out;
}

/** merch_settings.look, read: anything staff did not set is today's. */
export function readLook(v: unknown, store?: string): MerchLook {
  const o = obj(v);
  if (!o) return NO_LOOK;
  const show = obj(o.show), pk = obj(o.pickups);
  return {
    text: textsOf(o.text, LOOK_TEXTS),
    show: Object.fromEntries(LOOK_SHOWS.map((k) => [k, show?.[k] !== false])) as MerchLook["show"],
    accent: (ACCENTS as readonly unknown[]).includes(o.accent) ? (o.accent as Accent) : null,
    hero: okImg(o.hero, store) ? o.hero : null,
    pickups: Object.fromEntries(PICKUPS.map((p) => [p, pk?.[p] !== false])) as MerchLook["pickups"],
    pickupText: textsOf(o.pickup_text, PICKUPS),
  };
}

/** merch_items.look, read: its words, its pictures per colour (allowed ones only, 8 at most) and its colour names. */
export function readItemLook(v: unknown, store?: string): ItemLook {
  const o = obj(v);
  if (!o) return NO_ITEM_LOOK;
  const t = obj(o.text), ph = obj(o.photos);
  const photos: ItemLook["photos"] = {};
  for (const c of COLORS) {
    const a = Array.isArray(ph?.[c]) ? (ph[c] as unknown[]).filter((u): u is string => okImg(u, store)).slice(0, PHOTOS_MAX) : [];
    if (a.length) photos[c] = a;
  }
  return { name: langText(t?.name), desc: langText(t?.desc), badge: langText(t?.badge), photos, colors: textsOf(o.colors, COLORS) };
}

/** The collection places offered to a rider: the KAUST Triathlon's only while it is open, and none staff turned off. */
export const pickupsFor = (m: Pick<Merch, "ktriOpen" | "look">): Pickup[] =>
  PICKUPS.filter((p) => (p !== "ktri" || m.ktriOpen) && m.look.pickups[p]);

/** An item's pictures in a colour: staff's (look.photos), else the built-in front and back. */
export const photosOf = (it: MerchItem, c: Color): string[] => it.look.photos[c] ?? [merchImg(it.id, c, "front"), merchImg(it.id, c, "back")];

/** The accent's colour on the page's light ground (the booking app's own) and on the dark Home card. */
export const ACCENT_HEX: Record<Accent, { on: string; dark: string }> = {
  green: { on: "#16a34a", dark: "#03ff89" }, black: { on: "#111827", dark: "#fbf9f4" }, orange: { on: "#ea580c", dark: "#ff9a3c" },
  blue: { on: "#2563eb", dark: "#6cb6ff" }, red: { on: "#dc2626", dark: "#ff6b6b" }, purple: { on: "#7c3aed", dark: "#c9a2ff" },
};
/** The style that carries an accent (merch.css .mc-ac / .mch-ac); nothing without one. */
export const accentStyle = (a: Accent | null) =>
  a ? ({ "--mc-ac": ACCENT_HEX[a].on, "--mc-ac-dk": ACCENT_HEX[a].dark } as Record<string, string>) : undefined;

/** The route's answer, which is already read (readMerch) on the server: checked for its shape, not read again. */
export function asMerch(v: unknown): Merch | null {
  const o = obj(v);
  if (!o || !Array.isArray(o.items) || typeof o.open !== "boolean") return null;
  const m = o as unknown as Merch;
  // an answer from before the look (a page still open across a deploy) reads as today's page
  if (m.look && m.items.every((i) => i.look)) return m;
  return { ...m, look: m.look ?? NO_LOOK, items: m.items.map((i) => (i.look ? i : { ...i, look: NO_ITEM_LOOK })) };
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

/** Whether `l` can go into the cart whole: "qty" when its line would pass 10, "full" when it would be a 21st line, else null
 *  (addLine would add a part or nothing, and the card must not say "Added"; full review 2026-12-24, web-components14-1). */
export function addRefused(cart: CartLine[], l: CartLine): "qty" | "full" | null {
  const at = cart.find((x) => same(x, l));
  if (at) return at.qty + l.qty > MAX_QTY ? "qty" : null;
  return cart.length >= MAX_LINES ? "full" : l.qty > MAX_QTY ? "qty" : null;
}

// The order being put together, kept in this tab while the rider signs in again (their sign-in ran out at Send): the
// lines, the place, the reference already written in the transfer's note and the receipt, taken back once on return
// (components/account/quiet.ts MERCH_KEPT) - by the account that wrote it only (`who`, its key in this browser), and
// within the hour: the receipt is a person's bank transfer, and the next to sign in on the tab may be someone else.
const DRAFT_MS = 60 * 60_000;
export type Draft = { lines: CartLine[]; pickup: Pickup | null; ref: string; proof: { url: string; kind: "image" | "pdf"; name: string } | null };
/** The kept order as the tab's storage holds it; null when there is none, it cannot be one, it is another account's or
 *  it was kept too long ago. */
export function readDraft(text: string | null | undefined, who: string, now: number = Date.now()): Draft | null {
  let b: Record<string, unknown> | null = null;
  try { b = obj(JSON.parse(text || "null")); } catch { return null; }
  if (!b || !who || b.who !== who || typeof b.at !== "number" || now - b.at > DRAFT_MS) return null;
  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > MAX_LINES) return null;
  const lines: CartLine[] = [];
  for (const x of b.lines) {
    const l = obj(x);
    if (!l || typeof l.item !== "string" || !ITEM_ID.test(l.item) || !isColor(l.color) || !isSize(l.size)) return null;
    if (typeof l.qty !== "number" || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY) return null;
    lines.push({ item: l.item, color: l.color, size: l.size, qty: l.qty });
  }
  const pr = obj(b.proof), kind = pr ? proofKind(pr.url) : null;
  const proof = pr && kind && typeof pr.url === "string" ? { url: pr.url, kind, name: typeof pr.name === "string" ? pr.name.slice(-NAME_MAX) : "" } : null;
  return { lines, pickup: isPickup(b.pickup) ? b.pickup : null, ref: proposedRef(b.ref) ?? "", proof };
}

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
export type OrderBody = { lines: CartLine[]; pickup: Pickup; proof: string; proofName: string | null; ref: string | null; total: number | null };

/** The order a page posts, {lines, pickup, proof, proofName?, ref?, total?}; null when it cannot be one. The receipt is
 *  required. `total`: what the page showed the rider, sent only while the database compares it (Merch.checksTotal). */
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
  return { lines, pickup: b.pickup, proof: b.proof as string, proofName: name || null, ref: proposedRef(b.ref),
    total: typeof b.total === "number" ? num(b.total) : null };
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

/** "limit": three orders already wait for staff's check (the database refuses a fourth pending one per person). "price"
 *  (2026-12-25): the order does not come to the total the page showed; nothing is taken, and the answer says its own. */
export type MerchRefusal = "signin" | "closed" | "stock" | "price" | "proof" | "reused" | "ref" | "pickup" | "limit" | "gone" | "generic";
const REFUSALS: MerchRefusal[] = ["closed", "stock", "proof", "reused", "ref", "pickup", "limit"];

/** The database's refusal, as the route says it: from an answer {ok: false, error} or from a raised message. */
export function merchRefusal(v: unknown, message = ""): MerchRefusal {
  const e = obj(v)?.error;
  if (e === "token") return "signin";
  if (e === "price") return "price"; // from an answer alone, never read out of a raised message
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
/** The same on Home's card, 276 px for the 92 it is shown at: sharp on a phone with three pixels to a point, 11 KB in place of 59. */
export const MERCH_ART_CARD = "/site/merch/art-back-dark-card.webp";

/** This browser's mark that the pop-up was shown: per device before sign-in, per account after (storeKey of the id). */
export const popKey = (who: string | null) => (who ? `mm_merch_pop_${who}` : "mm_merch_pop");
/** A browser test that is not about the pop-up starts with this cookie (e2e/site/xp-state.ts), as if it had seen it. */
export const POP_QUIET_COOKIE = "mm_merch_pop";

/** The contact the page names (the tech support number the booking app and My Account give). */
export const MERCH_WA = "966566668818";
export const MERCH_WA_SHOWN = "+966 56 666 8818";
