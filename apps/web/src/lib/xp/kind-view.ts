import { intlOf } from "@/i18n/locales";
import { fill as fillAt } from "@/i18n/tx";
import { dayText } from "@/lib/clock";
import { membersOnlyDate, rentsBikes } from "@/lib/event-info";
import { fmtSar } from "@/lib/fill";
import type { RideKind } from "@/lib/rides";
import { spanText } from "@/lib/span-text";
import { dayWord, fmtDayNoYear } from "@/lib/tickets";
import type { XpKind } from "./kinds";
import { xpTime, type XpSession } from "./session";

// What a kind's page says, worked out from the session records and nothing else (the owner's picks of 2026-12-01:
// XD01-C a page per kind with its dates as rows, XD02-A facts first, XD03-B each date its own action, XG19 a members'
// date answered with "Join the Community" at once, XL06-B never a number of places). Plain logic, so it can be tested;
// the components that draw it are components/xp/XpKind*.tsx, XpDates.tsx and XpFacts.tsx.

/** How many dates the dates card lists before "Show all dates". */
export const XP_DATES_CAP = 5;
/** Where "Join the Community" goes: the membership form the booking steps' "Community members only" pop-up opens. */
export const XP_JOIN_HREF = "/community/registration";

const fmt = (date: string, locale: string, o: Intl.DateTimeFormatOptions): string => {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  try { return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { ...o, timeZone: "UTC" }).format(d); } catch { return date; }
};

/** A day in short, as a row and a title say it: "Sat 5 Dec" (the year only when it is not `today`'s). Western digits
 *  and the Gregorian calendar in every language (i18n/locales.ts). */
export function xpShortDay(date: string, locale: string, today?: string): string {
  const year = !!today && date.slice(0, 4) !== today.slice(0, 4);
  const day = fmt(date, locale, { weekday: "short", day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
  return locale === "en" ? day.replace(",", "") : dayText(day, locale); // "Sat, 2 Jan 2027" reads "Sat 2 Jan 2027", as the short form does
}

/** A day as the booking app heads its dates on "Choose your ride" (its sess-day-h, 2026-12-20): "Today", "Tomorrow" or
 *  nothing (`near`, drawn in green), then the weekday in full and the day: "Sunday · 20 Dec" (the year only when it is
 *  not `today`'s). Western digits and the Gregorian calendar in every language. */
export function xpDayHead(date: string, locale: string, today: string, words: { today: string; tomorrow: string }): { near: string | null; rest: string } {
  const near = dayWord(date, today);
  const year = date.slice(0, 4) !== today.slice(0, 4);
  const wd = fmt(date, locale, { weekday: "long" });
  const dm = fmt(date, locale, { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
  return { near: near ? words[near] : null, rest: wd === date ? date : `${wd} · ${dm}` };
}
/** The date on its tile (a circuit night's row): "Sun", "27", "Dec". */
export const xpDayTile = (date: string, locale: string): { dow: string; n: string; month: string } =>
  ({ dow: fmt(date, locale, { weekday: "short" }), n: String(Number(date.slice(8, 10))), month: fmt(date, locale, { month: "short" }) });
/** A month and its year, as a quote is signed: "November 2026". "" for anything that is not a date. */
export function xpMonthYear(iso: string | null | undefined, locale: string): string {
  const day = /^\d{4}-\d{2}-\d{2}/.exec(iso ?? "")?.[0];
  return day ? fmt(day, locale, { month: "long", year: "numeric" }) : "";
}

type Lengths = { min: string; h: string; hmin: string };
/** How long a session lasts, in words that are right for any number: "45 min", "90 min", "2 h", "2 h 15 min". "" when
 *  no length is said. Up to an hour and a half that is not whole hours is said in minutes, as yoga's always was. */
export function xpDuration(minutes: number | null | undefined, w: Lengths): string {
  if (!minutes || !(minutes > 0)) return "";
  const m = Math.round(minutes);
  const words = { h: w.h.replaceAll("{0}", "{h}"), hm: w.hmin.replace("{0}", "{h}").replace("{1}", "{m}"), m: w.min.replaceAll("{0}", "{m}") };
  return m <= 90 && m % 60 !== 0 ? spanText(0, m, words) : spanText(Math.floor(m / 60), m % 60, words);
}

/** The kind's usual pattern, said only when its listed dates show it: two or more dates, a week apart each, on one
 *  weekday, at one time. Its weekday in the page's language and a date to read the time from; null otherwise (the page
 *  then says the next date). */
export function xpUsual(dates: readonly Pick<XpSession, "date" | "start" | "end">[], locale: string): { weekday: string; of: Pick<XpSession, "date" | "start" | "end"> } | null {
  if (dates.length < 2 || !dates[0].start) return null;
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`);
  for (let i = 1; i < dates.length; i++) {
    if (dates[i].start !== dates[0].start || dates[i].end !== dates[0].end) return null;
    if (day(dates[i].date) - day(dates[i - 1].date) !== 7 * 86_400_000) return null;
  }
  return { weekday: fmt(dates[0].date, locale, { weekday: "long" }), of: dates[0] };
}

/** The When fact. On a date's own address: its day and its time from start to end. On the kind's address: the usual
 *  pattern where the dates show one ("Every Saturday · 6:30 AM – 8:30 AM"), else the next date; "" with no date. `short`
 *  says the day as a title does ("Sun 27 Dec"), where the line has little room (a shared link's card). */
export function xpWhen(o: { picked: XpSession | null; dates: readonly XpSession[]; next: XpSession | null; locale: string; today: string; every: string; short?: boolean }): string {
  const join = (day: string, s: Pick<XpSession, "start" | "end" | "stay">) => [day, xpTime(s, o.locale)].filter(Boolean).join(" · ");
  const day = (date: string) => (o.short ? xpShortDay(date, o.locale, o.today) : fmtDayNoYear(date, o.locale, o.today));
  if (o.picked) return join(day(o.picked.date), o.picked);
  const usual = xpUsual(o.dates, o.locale);
  if (usual) return join(fillAt(o.every, usual.weekday), usual.of);
  const s = o.next ?? o.dates[0];
  return s ? join(day(s.date), s) : "";
}

/** Who a date is for, from the record alone: Community members on a members' date, else everyone; then men only,
 *  women only or mixed where that is said. A one-gender date open to all says the gender alone. */
export function xpWho(s: Pick<XpSession, "kind" | "members" | "gender">, w: { everyone: string; members: string; gender: { male: string; female: string; mixed: string } }): string {
  const members = membersOnlyDate(s);
  const first = members ? w.members : s.gender === "male" || s.gender === "female" ? "" : w.everyone;
  return [first, s.gender ? w.gender[s.gender] : ""].filter(Boolean).join(" · ");
}

/** Whether a kind's people are riders (bikes are handed out) or participants (XF10, XD05-D; never a cycling word on a
 *  session without bikes). */
export const xpRides = (kind: RideKind): boolean => rentsBikes(kind);

/** A price as plain text, where no markup can go (a share preview): "from SAR 57.50 per bike", "SAR 130 per person",
 *  "Free"; "" where nothing is said. The page itself draws a price through components/xp/Price.tsx. */
export function xpPriceText(s: Pick<XpSession, "priceFrom" | "from" | "unit" | "free">, w: { free: string; price: { from: string; bike: string; person: string } }, locale: string): string {
  if (s.free) return w.free;
  if (s.priceFrom == null) return "";
  const unit = s.unit === "bike" ? w.price.bike : s.unit === "person" ? w.price.person : "{0}";
  return (s.from ? unit.replace("{0}", w.price.from) : unit).replace("{0}", fmtSar(s.priceFrom, locale));
}

export type XpDateAct =
  /** Book it: on this site, in the booking app, or (`out`) on the race's own registration site in a new tab. */
  | { k: "book"; href: string; out: boolean }
  | { k: "waitlist"; href: string }
  /** A Community members' date, to anyone who is not one: the Members mark and "Join the Community" (XG19); `waits`, to a
   *  rider whose application is with staff: "See my application" (card 11). */
  | { k: "join"; href: string; waits?: true }
  /** Not open to this visitor yet: its word, and a bell that reminds them at `at` (epoch ms). */
  | { k: "remind"; at: number }
  /** Fully booked, or not open with no opening to be reminded of: its word alone. */
  | { k: "none" };

/** What a date's row offers this visitor. `handoff` is where a kind still handed to the booking app is booked
 *  (XpKind.here false): that address on this date; a kind booked here goes to the date's own booking address. */
export function xpDateAct(s: XpSession, kind: Pick<XpKind, "here">, v: { member: boolean; petromin: boolean; applied?: string }, handoff: (s: XpSession) => string): XpDateAct {
  // a date the visitor already holds a place on (booked or on its waitlist) offers nothing more: its status word says it,
  // as xpHeroOf, xpRowHref and xpNextWith leave it out
  if (s.held || s.status === "off") return { k: "none" };
  if (s.out) return { k: "book", href: s.out, out: true };
  // a members' date, asked by someone who is not one: said on the first tap, before any sign-in (XG19). A Petromin night
  // is its tag holders', who are not Community members.
  if (membersOnlyDate(s) && !v.member && !(s.kind === "petromin" && v.petromin)) return v.applied ? { k: "join", href: v.applied, waits: true } : { k: "join", href: XP_JOIN_HREF };
  if (!s.bookable) {
    const at = s.status === "notOpen" ? s.opensAt ?? 0 : s.status === "membersFirst" ? s.everyoneAt ?? 0 : 0;
    // never a bell on a date the visitor holds a place on, nor on a Saturday ride taken by code (lib/open-remind.ts)
    return at > 0 && !s.held && !s.byCode ? { k: "remind", at } : { k: "none" };
  }
  const href = kind.here || s.byCode ? s.bookHref : handoff(s);
  return s.status === "waitlist" ? { k: "waitlist", href } : { k: "book", href, out: false };
}

/** The dates in the card's order: the picked one first, then the rest as they come (soonest first). */
export function xpDatesOrder(dates: readonly XpSession[], picked?: Pick<XpSession, "id"> | null): XpSession[] {
  const first = picked ? dates.find((s) => s.id === picked.id) : undefined;
  return first ? [first, ...dates.filter((s) => s.id !== first.id)] : [...dates];
}
