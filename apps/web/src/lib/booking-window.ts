import { intlOf } from "@/i18n/locales";
import type { L } from "@/i18n/tx";
import { fill } from "./fill";
import type { SiteContent } from "./site";
import { dayText, fmtClock } from "./clock";
import { durText, opensIn, riyadhMs } from "./opens-in";

// The booking window (site_content 'booking.window' = {"days": N, "at": "HH:MM"}, Riyadh time; set
// by admins on the booking app's Sessions): a rider may not book a session more than N days
// ahead, and on the day a session comes within reach it opens at the hour given. The database
// refuses a booking that jumps the window (_booking_window_guard, NOT_OPEN_YET), so the site's
// lists grey such a date out - never hide it - and say when it opens. No window, or a malformed
// one, holds nobody. The arithmetic is exactly the database's:
//   openDay = session_date - days; not open if openDay > today, or openDay == today and now < at.

export type BookingWindow = { days: number; at: string | null };

const HM = /^(\d{1,2}):(\d{2})$/;

/** The window as staff saved it, or null for none (missing, null, malformed). */
export function bookingWindow(v: unknown): BookingWindow | null {
  if (!v || typeof v !== "object") return null;
  const o = v as { days?: unknown; at?: unknown };
  const days = typeof o.days === "number" ? o.days : typeof o.days === "string" && o.days.trim() ? Number(o.days) : NaN;
  if (!Number.isInteger(days) || days < 0 || days > 3650) return null;
  let at: string | null = null;
  if (typeof o.at === "string" && o.at.trim()) {
    const m = HM.exec(o.at.trim());
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
    at = `${m[1].padStart(2, "0")}:${m[2]}`;
  }
  return { days, at };
}

/** The site's window, read with the rest of the staff content. */
export const siteBookingWindow = (content: SiteContent | null): BookingWindow | null => bookingWindow(content?.["booking.window"]);

/** The day (YYYY-MM-DD) booking opens for a session, and the hour on that day (null = from midnight). */
export function opensOn(sessionDate: string, w: BookingWindow): { day: string; at: string | null } {
  const [y, m, d] = sessionDate.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d - w.days)).toISOString().slice(0, 10);
  return { day, at: w.at };
}

/** Whether the window holds a session of this kind: Victory Lap and Arena Heros are booked from the day they are
 *  announced (the database's _booking_window_guard and the booking app's _bwOpensOn let them through). */
export const windowApplies = (kind: string | null | undefined): boolean => kind !== "vlap" && kind !== "arena";

/** Whether the session cannot be booked yet at `now` (Riyadh, "YYYY-MM-DDTHH:MM"); `kind`, the session's, frees the races. */
export function notOpenYet(sessionDate: string, w: BookingWindow | null, now: string, kind?: string | null): boolean {
  if (!w || !windowApplies(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) return false;
  const { day, at } = opensOn(sessionDate, w);
  const today = now.slice(0, 10), hm = now.slice(11, 16);
  if (day > today) return true;
  return day === today && at !== null && hm < at;
}

/** The moment booking opens for a session (Riyadh), as epoch ms: the browser counts down to it. */
export const opensAt = (sessionDate: string, w: BookingWindow): number => {
  const o = opensOn(sessionDate, w);
  return riyadhMs(o.day, o.at);
};

/** The countdown's words in the page's language ("Booking opens in {0}", {0} "2 h 10 min"), for the browser. */
export const opensInWords = (tx: L) => ({
  opensIn: tx("Booking opens in {0}", "يبدأ الحجز بعد {0}"),
  hm: tx("{h} h {m} min", "{h} و{m}"), h: tx("{h} h", "ساعة واحدة|ساعتين|{h} ساعات|{h} ساعة"), m: tx("{m} min", "دقيقة واحدة|دقيقتين|{m} دقائق|{m} دقيقة"),
});

/** "Booking opens Sun 5 Oct" / "Booking opens Sun 5 Oct at 9 AM", in the page's language; with `nowMs`, an opening
 *  within a day reads as a countdown instead: "Booking opens in 2 h 10 min" (the real window, never a timer of its own). */
export function opensText(sessionDate: string, w: BookingWindow, locale: string, tx: L, nowMs?: number): string {
  const o = opensOn(sessionDate, w);
  const left = nowMs === undefined ? null : opensIn(riyadhMs(o.day, o.at), nowMs);
  if (left) {
    const ws = opensInWords(tx);
    return fill(ws.opensIn.replace("{0}", "{left}"), { left: durText(left, ws) });
  }
  const date = dayText(new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${o.day}T00:00:00Z`)), locale);
  return o.at
    ? fill(tx("Booking opens {date} at {time}", "يبدأ الحجز {date} في {time}"), { date, time: fmtClock(o.at, locale) })
    : fill(tx("Booking opens {date}", "يبدأ الحجز {date}"), { date });
}
