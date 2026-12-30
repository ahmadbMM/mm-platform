import { intlOf } from "@/i18n/locales";

/** A time of day as the rider reads it: "9 PM" / "5:45 AM" in English and "9 م" / "5:45 ص" in Arabic, as the booking app
 *  writes them; every other language in its own clock (Latin digits, as everywhere on the site). */
export function fmtClock(hhmm: string, locale: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;
  const d = new Date(Date.UTC(2000, 0, 1, Number(m[1]), Number(m[2])));
  const en = locale === "en", short = en || locale === "ar";
  try {
    return new Intl.DateTimeFormat(en ? "en-US" : intlOf(locale), {
      hour: "numeric", minute: short && m[2] === "00" ? undefined : "2-digit", timeZone: "UTC", ...(short ? { hour12: true } : {}),
    }).format(d);
  } catch { return hhmm; }
}

const msOf = (at: string | number | null | undefined) => (typeof at === "number" ? at : at ? Date.parse(at) : NaN);

/** That clock for a moment, in Jeddah's time: when a rider checked in ("8:40 PM"). */
export function clockAt(at: string | number | null | undefined, locale: string): string {
  const ms = msOf(at);
  return Number.isFinite(ms) ? fmtClock(new Date(ms + 3 * 3600_000).toISOString().slice(11, 16), locale) : "";
}

/** A moment's day and that clock, in Jeddah's time: "Wed 18 Nov, 9 PM". English read 21:00 here while
 *  every ride beside it read 9 PM (2026-12-30), and Arabic 9:00 م beside 9 م. `day` says how much of the date it writes. */
export function dayClock(at: string | number | null | undefined, locale: string, day: Intl.DateTimeFormatOptions): string {
  const ms = msOf(at);
  if (!Number.isFinite(ms)) return "";
  try {
    if (locale === "en" || locale === "ar") return `${new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { ...day, timeZone: "Asia/Riyadh" }).format(ms)}${locale === "en" ? "," : "،"} ${clockAt(ms, locale)}`;
    return new Intl.DateTimeFormat(intlOf(locale), { ...day, hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" }).format(ms);
  } catch { return ""; }
}
