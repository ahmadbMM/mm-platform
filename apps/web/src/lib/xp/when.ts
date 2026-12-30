import { intlOf } from "@/i18n/locales";
import { dayText, fmtClock } from "@/lib/clock";
import { xpDayLabel, type XpSession } from "./session";

/** A day and a time as the app says them on a card (_hxWhen): Today, Tomorrow, else "Tue 22 Dec"; then the start, or `at`:
 *  on a date that gathers first, the time to turn up (XpSession.gather). */
export function xpWhen(s: Pick<XpSession, "date" | "start" | "stay">, locale: string, today: string, w: { today: string; tomorrow: string }, at: string | null | undefined = s.start): string {
  // the AlUla Trail Race Trip: its two days, "Thu 21 Jan - Sat 23 Jan" (the booking app's _hxWhen, 2026-12-28)
  if (s.stay) {
    const d = (iso: string) => { try { return dayText(new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`)).replace(",", ""), locale); } catch { return iso; } };
    return `${d(s.stay.in)} - ${d(s.stay.out)}`;
  }
  const near = xpDayLabel(s.date, locale, today, w);
  let day = near.split(" · ")[0];
  if (near === day || !(day === w.today || day === w.tomorrow)) {
    try { day = dayText(new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${s.date}T12:00:00Z`)).replace(",", ""), locale); } catch { day = s.date; }
  }
  return at ? `${day} · ${fmtClock(at, locale)}` : day;
}
