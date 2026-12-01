import { MK_PRICE_MAX, type MkCheck, type MkCheckItem, type MkListingMine, type MkSellerView } from "./core";

// Round 2 of the Marketplace (owner's picks 2026-12-01): the plain rules of the workshop check (B06) and the seller
// card (K09), kept apart from their components so they can be tested. Browser-safe: it imports lib/market/core.ts only.

/* ------------------------------------------------------------------ the workshop check (B06) */

const RIYADH = 3 * 3_600_000;
/** Today on Riyadh's calendar, as YYYY-MM-DD. */
export const riyadhToday = (now: number = Date.now()): string => new Date(now + RIYADH).toISOString().slice(0, 10);
/** A day as the check's date picker sends it: a real day from today to 60 days on (Riyadh's calendar); null else. */
export function checkDate(v: unknown, now: number = Date.now()): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const t = Date.parse(`${v}T00:00:00+03:00`);
  if (!Number.isFinite(t) || new Date(t + RIYADH).toISOString().slice(0, 10) !== v) return null;
  const today = Date.parse(`${riyadhToday(now)}T00:00:00+03:00`);
  return t >= today && t <= today + 60 * 86_400_000 ? v : null;
}
/** The last day the picker offers. */
export const checkLastDay = (now: number = Date.now()): string => riyadhToday(now + 60 * 86_400_000);

/** Whether My listings offers "Book a workshop check · SAR N" on a listing: staff set a price, the listing is a
 *  private seller's and on sale, and it has no check open (requested or booked). A done or cancelled check does not
 *  stand in the way of another. */
export function canBookCheck(l: Pick<MkListingMine, "status" | "seller_kind"> & { check?: MkCheck | null }, price: number | null): boolean {
  if (price === null || l.seller_kind !== "private" || l.status !== "live") return false;
  const c = l.check;
  return !c || c.status === "done" || c.status === "cancelled";
}
/** A check still open: what My listings says in place of the button. */
export const checkOpen = (c: MkCheck | null | undefined): c is MkCheck => !!c && (c.status === "requested" || c.status === "booked");

/** A done check's list as a listing page draws it: the lines with a text, 30 at most. */
export function checkItems(v: unknown): MkCheckItem[] {
  if (!Array.isArray(v)) return [];
  const out: MkCheckItem[] = [];
  for (const x of v) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const item = typeof o.item === "string" ? o.item.trim().slice(0, 120) : "";
    if (item) out.push({ item, ok: o.ok === true });
    if (out.length >= 30) break;
  }
  return out;
}

/* ------------------------------------------------------------------ the seller card (K09) */

export type SellerSignals = { initial: string; since: string | null; replyHours: number | null; sold: number | null; cr: string | null };
/** What the seller card shows beside the name: the name's first letter in a circle (the shop's or the name the seller
 *  chose; none for "Private seller"), the year the account was made, about how many hours it takes to reply (only
 *  when the database had enough threads to say), how many it sold, and a shop's CR number. Never "phone verified": the
 *  site cannot verify a phone without a text message, so it never says so. */
export function sellerSignals(v: MkSellerView, name: string): SellerSignals {
  const since = typeof v.since === "string" && /^\d{4}$/.test(v.since) ? v.since : null;
  const rh = typeof v.reply_hours === "number" && Number.isFinite(v.reply_hours) && v.reply_hours >= 0 ? Math.max(1, Math.round(v.reply_hours)) : null;
  const sold = typeof v.sold === "number" && Number.isInteger(v.sold) && v.sold > 0 && v.sold <= MK_PRICE_MAX ? v.sold : null;
  const cr = v.kind === "shop" && typeof v.cr_no === "string" && /^\d{6,15}$/.test(v.cr_no.trim()) ? v.cr_no.trim() : null;
  const first = [...name.trim()][0] ?? "";
  return { initial: first.toLocaleUpperCase(), since, replyHours: rh, sold, cr };
}
