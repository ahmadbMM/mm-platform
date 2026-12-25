import { intlOf, isRtl } from "@/i18n/locales";
import { fill } from "@/i18n/tx";
import { inRamadan, type Season } from "@/lib/season";
import { rentsBikes } from "@/lib/event-info";
import { fmtClock } from "@/lib/tickets";
import { xpShortDay } from "@/lib/xp/kind-view";
import type { XpWeekly } from "@/lib/xp/weekly";
import { xpHomeMoreWords } from "./XpHomeMore.words";
import { xpKindWords } from "./XpKind.words";

/** What a weekly ride says in a week without a date (the booking app's _hxWkTxt): "No ride on Sat 26 Dec" when staff called
 *  one off, else "Every Saturday, 6 AM". The hour is left out when the last date was on the other side of Ramadan: that
 *  month's hours are its own. */
export function weeklyLine(w: XpWeekly, locale: string, today: string, season: Season | null): string {
  const m = xpHomeMoreWords(locale);
  if (w.off) return fill(rentsBikes(w.kind) || w.kind === "fri" ? m.noRide : m.noSess, xpShortDay(w.off, locale, today));
  const wd = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "long", timeZone: "UTC" }).format(new Date(`${w.date}T12:00:00Z`));
  const at = w.start && inRamadan(season, w.date) === inRamadan(season, today) ? fmtClock(w.start, locale) : "";
  return fill(xpKindWords(locale).every, wd) + (at ? `${isRtl(locale) ? "، " : ", "}${at}` : "");
}
