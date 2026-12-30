import { asLocale } from "@/lib/content-core";
import { fill } from "@/i18n/tx";
import { KIDS_MAX_CM } from "@/lib/booking-manage";
import { rentsBikes } from "@/lib/event-info";
import { localHref } from "@/lib/links";
import type { RideKind } from "@/lib/rides";
import { XP_ANSWER_WORDS } from "./xp-answers.words";
import { t100BikeWords } from "./t100-bike.words";

// What a newcomer is told on a kind's page while staff have written nothing of their own (the owner, 2026-12-25; the booking
// app's _rdTopHtml and _rdQa, whose words these are): one line about the ride and three answers. Staff's own pitch and
// questions (Experiences: session facts) always win. A figure is never guessed: a group's distance is the date's own, and an
// answer that needs one the date does not give is left out. Plain logic, so it can be tested; the server's alone.
// Since 2026-12-30 (the owner's picks 18-A and 21-C) the Good to know lines are here too, for those who land on a ride's own
// page: the size on every ride that rents bikes, the queue number and coming early on a circuit night; and a circuit night
// answers parents from what the site already says: the age (5), the kids' bikes and the height that sizes them, the lessons.

export const XP_ANSWER_KINDS = ["jcc", "saturday", "wed", "fri", "swim", "t100r"] as const satisfies readonly RideKind[];
type Kind = (typeof XP_ANSWER_KINDS)[number];
const has = (k: string): k is Kind => (XP_ANSWER_KINDS as readonly string[]).includes(k);

/** What the answers take from the kind's date: its distances in words ("20 km"), whether it is free, how many riders one
 *  account may book on a circuit night, whether the T100 race's bike prices are out (lib/t100.ts t100BikesOut). */
export type XpAnswerDate = { km?: readonly string[]; one?: string; free?: boolean; cap?: number; bikesOut?: boolean; /** The lessons' button in staff's words, while they take sign-ups (Learn to ride). */ learn?: string };
export type XpAnswer = { q: string; a: string; link?: { href: string; label: string } };

export function xpAnswers(kind: string, locale: string, d: XpAnswerDate): { pitch: string; faq: XpAnswer[] } | null {
  const w = XP_ANSWER_WORDS[asLocale(locale)];
  const size = { q: w.Qsize, a: w.Asize };
  if (!has(kind)) return rentsBikes(kind as RideKind) ? { pitch: "", faq: [size] } : null;
  const [a, b] = d.km ?? [];
  const qa = (q: string, text: string, ...v: (string | number)[]) => ({ q, a: fill(text, ...v) });
  const list: Record<Kind, () => (false | XpAnswer)[]> = {
    jcc: () => [
      qa(w.Qbike, w.AbikeJcc), qa(w.Qfar, w.AfarJcc), (d.cap ?? 0) > 1 && qa(w.Qmany, w.Amany, d.cap!), size,
      { q: w.Qbooth, a: w.Abooth }, { q: w.Qearly, a: w.Aearly },
      { q: w.Qage, a: w.Aage }, qa(w.Qkids, w.Akids, KIDS_MAX_CM),
      !!d.learn && { q: w.Qlearn, a: w.Alearn, link: { href: localHref("/experiences/learn", locale), label: d.learn } },
    ],
    saturday: () => [!!a && !!b && qa(w.Qfar, w.AfarSat, a, b), qa(w.Qbike, w.AbikeSat), size, qa(w.Qconf, w.Aconf)],
    wed: () => [qa(w.Qfar, w.AfarWed), qa(w.Qbike, w.AbikeWed), size, qa(w.Qwhere, w.AwhereWed)],
    // a date that is one ride says its one distance, and none when staff gave none
    fri: () => [d.one ? { q: w.Qfar, a: d.one } : !!a && !!b && qa(w.Qfar, w.AfarFri, a, b), qa(w.Qbike, w.AbikeFri), qa(w.Qwhere, w.AwhereFri)],
    swim: () => [qa(w.Qswim, w.Aswim), !!d.free && qa(w.Qfree, w.Afree), qa(w.Qconf, w.Aconf)],
    t100r: () => [qa(w.Qraces, w.Araces), qa(w.Qrent, d.bikesOut ? t100BikeWords(locale).rentOut : w.Arent), qa(w.Qenter, w.Aenter)],
  };
  return { pitch: w[`L${kind}`], faq: list[kind]().filter((x) => !!x) };
}
