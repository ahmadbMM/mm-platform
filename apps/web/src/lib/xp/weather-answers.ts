import { XP_ANSWER_WORDS } from "@/content/xp-answers.words";
import type { Locale } from "@/lib/content";
import { rentsBikes } from "@/lib/event-info";
import type { RideKind } from "@/lib/rides";
import type { SiteContent } from "@/lib/site";

// "What if the weather is bad?" and "Is it too hot to ride?" (the owner's pick 16-A, 2026-12-30): two questions at the end of
// every outdoor ride's list and of Help's "Rides & bookings". The answers are staff's alone, one text for every place that
// says it (Website > Experiences: session facts > All sessions; site_content xp.general.weather and xp.general.heat, which
// the booking app reads too): while one is empty its question is shown nowhere. The heat question is said from May to
// October: by the date's own month on a ride's page, by today's in Help. In a language staff have not written, the English
// question stands over their English answer, as in the booking app: a question is never over an answer in another language.
// Server code: it reads the site's dictionaries.

/** The rides held in the open: every kind that rents bikes, and the Friday Ride on one's own. */
export const outdoorRide = (kind: RideKind): boolean => rentsBikes(kind) || kind === "fri";

/** Whether a day (YYYY-MM-DD) is in the hot months, May to October. */
export const hotMonth = (day: string): boolean => { const m = Number(day.slice(5, 7)); return m >= 5 && m <= 10; };

/** The weather questions staff have answered, for a day. */
export function weatherAnswers(content: SiteContent | null, locale: Locale, day: string): { q: string; a: string }[] {
  const pair = (k: "weather" | "heat", q: "Qweather" | "Qheat") => {
    const v = content?.[`xp.general.${k}`] as Record<string, unknown> | null | undefined;
    const said = (l: Locale) => { const t = v?.[l]; return typeof t === "string" ? t.trim() : ""; };
    const l: Locale = said(locale) ? locale : "en";
    return { q: XP_ANSWER_WORDS[l][q], a: said(l) };
  };
  return [pair("weather", "Qweather"), ...(hotMonth(day) ? [pair("heat", "Qheat")] : [])].filter((x) => x.a);
}

/** A list of questions with more after it, one the list already asks left out. */
export function withMore<T extends { q: string }>(list: readonly T[], more: readonly T[]): T[] {
  const key = (s: string) => s.trim().toLowerCase();
  const asked = new Set(list.map((x) => key(x.q)));
  return [...list, ...more.filter((x) => !asked.has(key(x.q)))];
}
