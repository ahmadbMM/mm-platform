import { RIDER_TITLE_WORDS } from "@/components/club/RiderTitles.words";
import type { MemberCardWords } from "@/components/account/MemberCard.words";
import { intlOf, type Locale } from "@/i18n/locales";
import { fmtClock } from "./clock";
import { riderTitle } from "./rider-titles";
import { fmtDayShort, ticketSession } from "./tickets";

// The member card (the user, 2027-01-01; rentals 20270101150000, customer_member_card): every active
// Community member has one code, the same on the booking app, here and in Wallet, which the staff scanner reads. Any other
// account is answered {ok, member: false} with no code, and has no card (the user, the same day: Community members only).
export type MemberCard = {
  code: string; name: string; rides: number;
  title: { en: string; ar: string } | null;
  /** The month they joined, YYYY-MM. */
  since: string | null;
  /** The next ride they hold: its day, and when to be there (HH:MM). */
  next: { date: string; time: string | null } | null;
};
const S = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** customer_member_card's answer; null for anything else: no member, a refusal, and a database from before it gave a code. */
export function memberCardOf(d: unknown): MemberCard | null {
  const o = d && typeof d === "object" ? (d as Record<string, unknown>) : null;
  if (!o || o.ok !== true || !/^MMM-[0-9a-f]{16}$/.test(S(o.code)) || o.member !== true || o.card !== "member") return null;
  const t = o.title && typeof o.title === "object" ? (o.title as Record<string, unknown>) : null;
  const s = o.next && typeof o.next === "object" ? ticketSession(o.next as Record<string, unknown>) : null;
  return {
    code: S(o.code), name: S(o.name), rides: Math.max(0, Number(o.rides) || 0),
    title: t && (S(t.en) || S(t.ar)) ? { en: S(t.en) || S(t.ar), ar: S(t.ar) || S(t.en) } : null,
    since: /^\d{4}-(0[1-9]|1[0-2])$/.test(S(o.since)) ? S(o.since) : null,
    next: s && /^\d{4}-\d{2}-\d{2}/.test(s.date) ? { date: s.date.slice(0, 10), time: s.times?.[0] ?? null } : null,
  };
}

/** What the card says under the name, in the page's language: [what, value]. The next ride is always there, last. */
export function cardFacts(c: MemberCard, w: MemberCardWords, locale: string): [string, string][] {
  const names = (RIDER_TITLE_WORDS[locale as Locale] ?? RIDER_TITLE_WORDS.en).names;
  const month = (m: string) => new Intl.DateTimeFormat(intlOf(locale), { month: "short", year: "numeric", timeZone: "UTC", numberingSystem: "latn" }).format(new Date(`${m}-01T00:00:00Z`));
  return [
    [w.level, names[riderTitle(c.rides).key]],
    ...(c.title ? [[w.tag, locale === "ar" ? c.title.ar : c.title.en] as [string, string]] : []),
    ...(c.since ? [[w.since, month(c.since)] as [string, string]] : []),
    [w.next, c.next ? [fmtDayShort(c.next.date, locale), c.next.time ? fmtClock(c.next.time, locale) : ""].filter(Boolean).join(" · ") : w.none],
  ];
}
