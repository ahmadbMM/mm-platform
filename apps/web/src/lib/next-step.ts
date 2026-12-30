import { cache } from "react";
import { nextStepWords } from "@/components/forms/NextStep.words";
import { priceTemplate } from "@/components/xp/Price";
import { xpWords } from "@/components/xp/xp.words";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteBookingWindow } from "./booking-window";
import { asLocale, resolvePage } from "./content";
import { membersOnlyDate, rentsBikes } from "./event-info";
import { fmtSar } from "./fill";
import { localHref } from "./links";
import { pageState } from "./page-state";
import { kindNames, loadRides, sessionName, upcoming, type RideData, type RideSession } from "./rides";
import type { SiteContent } from "./site";
import { riyadhClock } from "./workshop-days";
import { xpKindFor } from "./xp/kinds";
import { xpDateSlugs, xpPrice, xpStatus, xpTimes } from "./xp/session";
import { xpV2 } from "./xp/switch";
import { xpWhen } from "./xp/when";

// What somebody can book right now when the page they are on cannot take them: a full or closed form page, somebody
// with no ride code, an application that was not approved, a lesson that is done. Only what anybody may book: a listed
// kind everyone sees that the website books, open now and with places, with no members, no men-only or women-only date,
// no approval, and never the Saturday ride, whose code is what is missing. Read with no account, so the answer is the
// same for every visitor. Nothing to book, a read that fails, or the site still closed: no button at all.

/** Whoever has no account: no membership, no tag, nothing booked. */
const ANYBODY = { member: false, petromin: false, vlap: false };

/** A date anybody can book now. `night`: a circuit night; else any ride on a bike. */
export function nextOpenIn(rides: RideData | null, content: SiteContent | null, now: Date, night: boolean): RideSession | null {
  const c = { now: riyadhClock(now), nowMs: now.getTime(), window: siteBookingWindow(content), viewer: { ...ANYBODY, held: new Map() } };
  return upcoming(rides?.sessions ?? [], c.now).find((s) => {
    const k = xpKindFor(s.kind);
    if (night ? s.kind !== "jcc" : s.kind === "saturday" || !rentsBikes(s.kind)) return false;
    if (k.kind !== s.kind || !k.public || !k.here || membersOnlyDate(s) || s.members || s.gender || s.approval) return false;
    const { status, bookable } = xpStatus(s, c);
    return bookable && (status === "open" || status === "few");
  }) ?? null;
}

/** One thing to book, as a page says it: its name, when, what it costs ("" when no price is said) and where. */
export type Bookable = { name: string; when: string; price: string; href: string; day: string };

export function bookableOf(s: RideSession, rides: RideData, content: SiteContent | null, locale: string, now: Date): Bookable {
  const L = asLocale(locale), w = xpWords(locale);
  const names = kindNames(resolvePage(experiencesSchema, content, L).dates), en = kindNames(resolvePage(experiencesSchema, content, "en").dates);
  const p = xpPrice(s, rides.prices, ANYBODY);
  const price = p.free ? w.free : p.priceFrom == null ? "" : priceTemplate(p, w.price).replace("{0}", `\u2068${fmtSar(p.priceFrom, locale)}\u2069`);
  const day = xpDateSlugs([...rides.sessions, ...(rides.others ?? [])]).get(s.id) ?? s.date;
  return {
    name: sessionName(s, names, en, L !== "en", L === "ar"),
    when: xpWhen({ date: s.date, ...xpTimes(s, 0) }, locale, riyadhClock(now).slice(0, 10), w.day),
    price,
    day: s.date,
    // the date's own booking page, or the list's address of before the rebuilt Experiences while staff have those off
    href: localHref(xpV2(content, false) ? `/experiences/${xpKindFor(s.kind).slug}/${day}/book` : `/experiences?ev=${xpKindFor(s.kind).card}&session=${encodeURIComponent(s.id)}`, locale),
  };
}

export type NextSteps = {
  /** The next circuit night, and the next ride of any kind, that anybody can book. */
  night: Bookable | null;
  ride: Bookable | null;
  /** The list of dates, and the lessons while sign-ups are taken; null when the page is closed. */
  dates: string | null;
  learn: string | null;
};
const NONE: NextSteps = { night: null, ride: null, dates: null, learn: null };

/** Never stands in a page's way: a read that fails offers nothing. */
export const loadNextSteps = cache(async (locale: string): Promise<NextSteps> => {
  try {
    const [{ content, closed }, rides] = await Promise.all([pageState("experiences"), loadRides()]);
    const learn = resolvePage(experiencesSchema, content, asLocale(locale)).learn;
    const lessons = learn.on && learn.taking ? localHref("/experiences/learn", locale) : null;
    if (closed) return { ...NONE, learn: lessons };
    const now = new Date();
    const of = (night: boolean) => { const s = rides ? nextOpenIn(rides, content, now, night) : null; return s && rides ? bookableOf(s, rides, content, locale, now) : null; };
    return { night: of(true), ride: of(false), dates: localHref("/experiences", locale), learn: lessons };
  } catch { return NONE; }
});

/** One button a form page draws: a line over it, and the words and address of the button. */
export type FormStep = { line: string; go: string; href: string;
  /** Its day, and a line said only when the form knows it holds for that day (the lockers page: a locker can be added). */
  day?: string; note?: string };
const line = (b: Bookable) => [b.name, b.when, b.price].filter(Boolean).join(" · ");

/** What a form's scripts are given (window.MM_SITE_FORM.next), every word already in the page's language. */
export type FormNext = {
  /** Under a full or closed line: one button. */
  full?: FormStep | null;
  /** Under the Saturday page's code box: its title, and three short lines, the last two with a button. */
  noCode?: { title: string; who: string; join: FormStep; ride: FormStep | null };
  /** Under a community application that was not approved: when they may apply again, then what needs no membership. */
  declined?: { again: string; title: string; steps: FormStep[] };
};

export function formNext(form: "saturday" | "lockers" | "farmhouse" | "community", n: NextSteps, own: { satCode: string; applyAgain: string }, locale: string): FormNext {
  const w = nextStepWords(locale);
  const night = n.night ? { line: line(n.night), go: w.night, href: n.night.href } : null;
  if (form === "farmhouse") return { full: n.dates && (n.night || n.ride) ? { line: "", go: w.others, href: n.dates } : null };
  if (form === "lockers") return { full: night && n.night ? { ...night, day: n.night.day, note: w.locker } : null };
  if (form === "community") {
    const steps = [night ? { ...night, line: [w.nights, night.line].join("\n") } : null, n.learn ? { line: "", go: w.learn, href: n.learn } : null].filter((x) => x !== null);
    return { declined: { again: own.applyAgain, title: steps.length ? w.free : "", steps } };
  }
  return {
    full: night,
    noCode: { title: w.noCode, who: own.satCode, join: { line: w.join, go: w.joinGo, href: localHref("/community/registration", locale) },
      ride: n.ride ? { line: [w.anyone, line(n.ride)].join("\n"), go: w.bookGo, href: n.ride.href } : null },
  };
}

/** Everything a form page's script is given about what else can be booked. */
export async function loadFormNext(form: Parameters<typeof formNext>[0], locale: string): Promise<FormNext> {
  const [n, { content }] = await Promise.all([loadNextSteps(locale), pageState()]);
  const own = resolvePage(experiencesSchema, content, asLocale(locale)).forms;
  return formNext(form, n, { satCode: own.satCode.trim(), applyAgain: own.applyAgain.trim() }, locale);
}
