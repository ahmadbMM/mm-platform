// No new bookings for now (the owner, 2026-12-30; the booking app's migration 20261231170800): an admin's switch in the staff
// panel with an end and one line for riders. It is kept in the public business settings (site_content biz.public, key
// book_stop: {until, en, ar}), and while it stands the database refuses a rider's new booking or waitlist place on both
// sites (BOOKINGS_STOPPED: the end in the detail, the words in the hint). Bookings already made stay as they are. Past its
// end it is nothing: no page shows it and the database takes bookings again.

export type BookStop = { until: string; en: string; ar: string };

const line = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 160) : "");

/** The switch as the settings hold it, or null with no readable end. */
export function bookStopOf(v: unknown): BookStop | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>, at = typeof o.until === "string" ? Date.parse(o.until) : NaN;
  return Number.isFinite(at) ? { until: new Date(at).toISOString(), en: line(o.en), ar: line(o.ar) } : null;
}

/** Whether it is on at `now`: until its end, not including it. */
export const bookStopOn = (b: BookStop | null | undefined, now: number): b is BookStop => !!b && now < Date.parse(b.until);

/** The owner's line in the page's language: the Arabic page's own, every other language the English one, and the other of
 *  the two where only one was written. */
export const bookStopLine = (b: BookStop, locale: string): string => (locale === "ar" ? b.ar || b.en : b.en || b.ar);

/** The database's refusal as one word the page can carry (the booking answer's `detail`), and read back. */
export function bookStopDetail(err: { details?: string; hint?: string }): string {
  let w: Record<string, unknown> = {};
  try { const h: unknown = JSON.parse(err.hint ?? ""); if (h && typeof h === "object") w = h as Record<string, unknown>; } catch { /* no words: the end alone is said */ }
  const b = bookStopOf({ until: err.details, en: w.en, ar: w.ar });
  return b ? JSON.stringify(b) : "";
}
export function bookStopFrom(detail: string | undefined): BookStop | null {
  try { return bookStopOf(JSON.parse(detail ?? "")); } catch { return null; }
}
