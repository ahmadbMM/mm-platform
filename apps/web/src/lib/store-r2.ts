import { bookingLink, BOOKING_URL } from "./links";
import type { PaySettings } from "./pay/settings";
import type { SiteContent } from "./site";
import { isBike, priceRange, type StoreProduct } from "./store-core";
import { warrantyMonths } from "./store-policy";
import { words as searchText } from "./sx-B1-search";

// Store + Marketplace round 2 (owner picks 2026-12-01, the store's side): the rules the store's new lines follow, pure so
// the server's first drawing and the browser agree and every one is unit-tested. Every setting and product field read
// here is new and optional (SPEC contract item 13): absent, the line it drives is not drawn.

// ── Settings (site_content) ─────────────────────────────────────────────────────────────────────

const pos = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 100000 ? v : null);

/** "Free delivery over SAR X" (ST01) and "Add SAR N for free delivery" (ST09): the existing store.delivery.freeOver, the
 *  amount the database prices delivery as free from (lib/pay/settings.ts), while staff set one and deliver at all;
 *  otherwise nothing. */
export function freeDeliveryOver(pay: Pick<PaySettings, "delivery">): number | null {
  const over = pos(pay.delivery.freeOver);
  if (over === null || (!pay.delivery.jeddah.on && !pay.delivery.ksa.on)) return null;
  return over;
}

/** What the cart still needs for free delivery: null when nothing is promised or it already has it. */
export function freeDeliveryLeft(over: number | null, subtotal: number): number | null {
  if (over === null) return null;
  const left = Math.round((over - subtotal) * 100) / 100;
  return left > 0 ? left : null;
}

/** store.tabby_line (default off): staff's own switch for "or 4 payments with Tabby" under a bike's price (ST06), on top
 *  of Tabby itself being on (store.tabby.on and its keys: pdp-top.ts). */
export const tabbyLineOn = (c: SiteContent | null | undefined): boolean => c?.["store.tabby_line"] === true;

/** Tabby's pay-in-4 range in Saudi Arabia (riyals, VAT included): the line is drawn only for a price inside it. */
export const TABBY_MIN = 1;
export const TABBY_MAX = 5000;
export const tabbyFits = (amount: number): boolean => Number.isFinite(amount) && amount >= TABBY_MIN && amount <= TABBY_MAX;

/** The Tabby line under a product's price (ST06): a bike's, while the line is on and the price is in Tabby's range. */
export const tabbyLineFor = (p: Pick<StoreProduct, "category" | "top">, on: boolean, amount: number): boolean => on && isBike(p) && tabbyFits(amount);

/** The Marketplace switch (site_content marketplace.on, off by default). */
export const marketOn = (c: SiteContent | null | undefined): boolean => c?.["marketplace.on"] === true;

// ── A pre-owned product (G02) ───────────────────────────────────────────────────────────────────

export const isPreOwned = (p: Pick<StoreProduct, "condition">): boolean => p.condition === "certified";

/** "Rented 14 times · serviced 12 Nov 2026": each part only when staff said it; "" for neither. The date comes written. */
export function preOwnedRecord(p: Pick<StoreProduct, "condition" | "rentals_count" | "serviced_on">, t: { rented: (n: number) => string; serviced: (d: string) => string }, day: (iso: string) => string): string {
  if (!isPreOwned(p)) return "";
  return [p.rentals_count !== null ? t.rented(p.rentals_count) : "", p.serviced_on ? t.serviced(day(p.serviced_on)) : ""].filter(Boolean).join(" · ");
}

// ── The booking app (B04, ST11) ─────────────────────────────────────────────────────────────────

const TYPE = /^[A-Za-z][A-Za-z0-9 &+/-]{0,39}$/;
/** "Rent it first" (B04): the booking app's normal rental of the bike's type (`rent`, its type as the booking app names
 *  it), in the visitor's language. Null when the product has no rental type. */
export function rentHref(p: Pick<StoreProduct, "rental_type" | "kind">, booking: string, locale: string): string | null {
  if (p.kind !== "item" || !p.rental_type || !TYPE.test(p.rental_type)) return null;
  let u: URL;
  try { u = new URL(/^https:\/\//i.test(booking) ? booking : BOOKING_URL); } catch { u = new URL(BOOKING_URL); }
  u.search = ""; u.hash = "";
  u.searchParams.set("rent", p.rental_type);
  return bookingLink(u.toString(), locale);
}

/** "Try it on a ride" (ST11): Experiences, the rides that use this bike type (`bike_type`). Only a bike with a rental type
 *  (the owner: not every bike on sale is in the rental fleet). */
export function rideHref(p: Pick<StoreProduct, "rental_type" | "kind" | "category" | "top">): string | null {
  if (p.kind !== "item" || !isBike(p) || !p.rental_type || !TYPE.test(p.rental_type)) return null;
  return `/experiences?bike_type=${encodeURIComponent(p.rental_type)}`;
}

// ── Kits (ST13) ─────────────────────────────────────────────────────────────────────────────────

/** The ride-ready kits: the products staff flag kit, in the store's order. */
export const kitsOf = <P extends Pick<StoreProduct, "kit" | "kind">>(products: readonly P[]): P[] => products.filter((p) => p.kit && p.kind === "item");

// ── The shelf (G04) ─────────────────────────────────────────────────────────────────────────────

/** The products the store's lists show: those with a photo (G04). One without stays reachable by its own address. */
export const onShelf = <P extends Pick<StoreProduct, "images">>(products: readonly P[]): P[] => products.filter((p) => p.images.length > 0);

// ── The list's blocks (G03, G06) ────────────────────────────────────────────────────────────────

/** A list as its blocks: the bikes first, together (their wider card on a computer), then everything else, so a row on
 *  a computer never mixes the two card sizes. */
export function inBlocks<P>(list: readonly P[], wide: (p: P) => boolean): { wide: P[]; rest: P[] } {
  return { wide: list.filter(wide), rest: list.filter((p) => !wide(p)) };
}

// ── The Added pop-up (ST07) ─────────────────────────────────────────────────────────────────────

/** A variant's price, by its id (lower case), for every product of the store: what the Added pop-up totals the cart
 *  with, whatever page added it. */
export type PriceMap = Record<string, number>;
export function priceMap(products: readonly StoreProduct[]): PriceMap {
  const out: PriceMap = {};
  for (const p of products) for (const v of p.variants) out[v.id.toLowerCase()] = v.price ?? p.price;
  return out;
}
/** The cart's goods as the pop-up says them (VAT included, before delivery and codes): what the map knows of it, less
 *  the starter sets' saving when `sets` are given (the free-delivery mark is checked after it, as store_checkout does). */
export const cartGoods = (cart: readonly { variant: string; qty: number }[], prices: PriceMap, sets: readonly AddedSet[] = []): number =>
  Math.round((cart.reduce((n, l) => n + (prices[l.variant.toLowerCase()] ?? 0) * l.qty, 0) - setSaving(cart, prices, sets)) * 100) / 100;

/** A starter set as the Added pop-up counts it (F31, lib/cart.ts bundleDiscount): each product's variant ids (lower
 *  case), the set's own product first, and the set's price. Only beside a discount licence. */
export type AddedSet = { products: string[][]; price: number };
export function addedSets(products: readonly StoreProduct[], licence: string | boolean | null): AddedSet[] {
  if (!licence) return [];
  const byId = new Map(products.map((p) => [p.id, p]));
  return products.filter((p) => p.bundle && p.kind !== "gift_card").sort((a, b) => a.sort - b.sort || a.name_en.localeCompare(b.name_en)).flatMap((p) => {
    const all = [p, ...(p.bundle?.items ?? []).map((id) => byId.get(id))];
    if (all.some((x) => !x)) return [];
    return [{ products: all.map((x) => (x as StoreProduct).variants.map((v) => v.id.toLowerCase())), price: p.bundle?.price ?? 0 }];
  });
}
/** What the starter sets take off these lines, worked out as lib/cart.ts bundleDiscount does. */
function setSaving(cart: readonly { variant: string; qty: number }[], prices: PriceMap, sets: readonly AddedSet[]): number {
  const used = new Map<string, number>(); // units of a product (its variant ids, joined) already counted in a set
  let off = 0;
  for (const s of sets) {
    const per = s.products.map((ids) => {
      const key = ids.join(","), own = new Set(ids);
      const lines = cart.filter((l) => own.has(l.variant.toLowerCase()) && prices[l.variant.toLowerCase()] !== undefined);
      return { key, qty: lines.reduce((n, l) => n + l.qty, 0) - (used.get(key) ?? 0), unit: Math.min(...lines.map((l) => prices[l.variant.toLowerCase()])) };
    });
    if (per.some((x) => x.qty < 1)) continue;
    const n = Math.min(...per.map((x) => x.qty));
    const each = Math.round((per.reduce((m, x) => m + x.unit, 0) - s.price) * 100) / 100;
    if (each <= 0) continue;
    for (const x of per) used.set(x.key, (used.get(x.key) ?? 0) + n);
    off += each * n;
  }
  return off;
}

// ── The order page (ST15) ───────────────────────────────────────────────────────────────────────

/** The day a bike's warranty runs to: its term in months from the day it was handed over (delivered or collected).
 *  YYYY-MM-DD in Riyadh; null before it is handed over. */
export function warrantyUntil(p: Pick<StoreProduct, "condition" | "warranty_months">, deliveredAt: string | null): string | null {
  const t = deliveredAt ? Date.parse(deliveredAt) : NaN;
  if (!Number.isFinite(t)) return null;
  const d = new Date(t + 3 * 3600 * 1000); // Riyadh's day
  const m = warrantyMonths(p);
  const y = d.getUTCFullYear(), mo = d.getUTCMonth() + m, day = d.getUTCDate();
  const end = new Date(Date.UTC(y, mo, 1));
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, last));
  return end.toISOString().slice(0, 10);
}

/** The code staff scan at the showroom when a pickup order is collected: the Wallet pass's own (the booking app's
 *  store pass, "MMO-<no>-<first 6 of the key>"). Null without the order's key. */
export const pickupCode = (no: number, key: string | null | undefined): string | null => (key && key.length >= 6 ? `MMO-${no}-${key.slice(0, 6)}` : null);

/** The order's status steps with the day each was reached (its events' first time at that status). */
export function stepDays(events: readonly { status: string; at: string }[], steps: readonly string[]): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const st of steps) out[st] = events.find((e) => e.status === st || (st === "collected" && e.status === "delivered"))?.at ?? null;
  return out;
}

// ── The store's search (B09: /store?q= and the shell's "Also N results in the Store") ──────────

// Read as the header's search reads (lib/sx-B1-search.ts words): no accents or harakat, one form for each Arabic letter
// written several ways (ة as ه, ى as ي, أ إ آ as ا), Western digits, no leading "ال", so both searches find the same names.
/** The words a search looks for: up to five, each two letters or more. */
export const searchWords = (q: string): string[] => [...new Set(searchText(q.slice(0, 200)).filter((w) => w.length >= 2))].slice(0, 5);
/** Whether a product's name (either language), brand or tags hold every word, each as the start of a word of them: the
 *  Store page's ?q= list (StoreGrid) and the shell's count (storeSearchCount) find the same products. */
export function productMatches(p: Pick<StoreProduct, "brand" | "name_en" | "name_ar" | "tags">, words: readonly string[]): boolean {
  if (!words.length) return false;
  const text = ` ${searchText([p.brand, p.name_en, p.name_ar, ...p.tags].filter(Boolean).join(" ")).join(" ")}`;
  return words.every((w) => text.includes(` ${w}`));
}
/** How many of these products a search finds (never a Preview, never one off the shelf). */
export const searchCount = (products: readonly StoreProduct[], q: string): number => {
  const words = searchWords(q);
  return words.length ? onShelf(products).filter((p) => !p.preview && productMatches(p, words)).length : 0;
};

// ── The Marketplace line on a product page (B05-C) ─────────────────────────────────────────────

/** What the Marketplace is asked for a product's used ones: its brand and the first words of its model name (Latin
 *  letters and numbers, as sellers type them), at most four words; "" when there is nothing to ask by. */
export function marketQuery(p: Pick<StoreProduct, "brand" | "name_en" | "kind">): string {
  if (p.kind !== "item") return "";
  const brand = (p.brand ?? "").trim();
  let name = p.name_en.trim();
  if (brand && name.toLowerCase().startsWith(brand.toLowerCase())) name = name.slice(brand.length);
  const words = [...brand.split(/\s+/), ...name.split(/\s+/)].map((w) => w.replace(/[^A-Za-z0-9-]/g, "")).filter((w) => w.length >= 2);
  return [...new Set(words.map((w) => w.toLowerCase()))].slice(0, 4).join(" ");
}

/** The Marketplace's answer as the line says it: how many listings (24 or more when it has another page) and the lowest
 *  price among them; null when none (the line is not drawn). Only listings that can be bought: the answer also holds
 *  reserved ones (market_browse), which neither count nor set the price (full review 2026-12-24). */
export function marketSummary(data: unknown): { n: number; more: boolean; from: number } | null {
  const o = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  const items = Array.isArray(o?.items) ? (o.items as unknown[]) : [];
  const live = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && (typeof (x as Record<string, unknown>).status !== "string" || (x as Record<string, unknown>).status === "live");
  const prices = items.map((x) => (live(x) ? Number(x.price) : NaN)).filter((n) => Number.isFinite(n) && n > 0);
  if (!prices.length) return null;
  return { n: prices.length, more: typeof o?.next === "string" && !!o.next, from: Math.min(...prices) };
}

/** The lowest price of a product, as a card says it. */
export const lowPrice = (p: StoreProduct): number => priceRange(p).lo;

/** The Store filtered to its certified pre-owned (ex-rental) products (B03-A: the header's "Pre-owned"). */
export const PRE_OWNED_HREF = "/store?condition=certified";
