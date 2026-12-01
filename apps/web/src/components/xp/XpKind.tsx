import { kindThemeWords } from "@/components/experiences/KindTheme.words";
import { experiencesSchema } from "@/content/pages/experiences";
import { serverL } from "@/i18n/dicts";
import { fill } from "@/i18n/tx";
import { resolvePage } from "@/lib/content";
import { bookingAt, infoWho } from "@/lib/event-info";
import { RIDE_GROUP_KM } from "@/lib/kind-theme";
import { BOOKING_URL, bookingLink } from "@/lib/links";
import { loadRides, type RideKind } from "@/lib/rides";
import { kmText } from "@/lib/tickets";
import type { XpGeneral, XpKindFacts } from "@/lib/xp/facts";
import { xpKindRating, xpQuotes } from "@/lib/xp/kind-proof";
import { loadXp } from "@/lib/xp/load";
import type { XpResolved, XpSession } from "@/lib/xp/session";
import { xpWeather } from "@/lib/xp/weather";
import XpKindView, { type XpKindExtra } from "./XpKindView";
import { xpKindWords } from "./XpKind.words";
import type { XpWords } from "./xp.words";

// A kind's page, and the same page with one date picked (the owner's picks XD01-C and XB03-B, 2026-12-01): the kind
// page's builder owns this file. A server part with no page frame of its own, so a kind's own address draws it full
// width and the list draws it inside its pane on a computer (`inPane`: one column there, with no way-back link).
// This file reads what the page needs beyond its props, each read one the request has made already or a kept copy:
//   - the request's own Experiences (lib/xp/load.ts loadXp, read once a request however many parts ask): who is
//     looking, Riyadh's day, the lines every session shares, the booking app's address;
//   - the kind's average rating (lib/xp/kind-proof.ts: kept ten minutes) and, only while staff have both switches on,
//     riders' published words, unnamed (the Testimonials' own reader, kept a minute);
//   - the forecast at the start, on a date's own page alone, for a date within staff's days at its kind's pin
//     (lib/xp/weather.ts: kept an hour);
//   - the Saturday ride's two distances, from the sessions already read (lib/rides.ts loadRides: kept a minute).
// What is drawn is components/xp/XpKindView.tsx. Any read that fails leaves its part out; the page is never an error.

export type XpKindProps = {
  /** What the address names (lib/xp/session.ts resolveXp). */
  at: XpResolved;
  /** The kind's name in the page's language, for a kind with no date to take it from. */
  name: string;
  facts: XpKindFacts;
  locale: string;
  words: XpWords;
  /** Drawn inside the list's pane beside the sessions (XL10-C): one column, no page parts. */
  inPane?: boolean;
};

/** The kinds whose "Who" is more than members or everyone, in the words today's Details say (lib/event-info.ts infoWho;
 *  every text here is one the site's dictionaries already hold). */
const OWN_WHO: ReadonlySet<RideKind> = new Set(["runher", "petromin", "vlap", "arena"]);

/** The shared lines when the request's Experiences cannot be read: nothing is said. */
const NO_GENERAL: XpGeneral = { googleRating: 0, googleCount: 0, googleUrl: "", sinceLine: "", quotesOn: false, ridersOn: false, privateOn: false, privateText: "", payRow: "", cancelRow: "", weatherDays: 0, ratingMin: 20 };

async function extra(at: XpResolved, locale: string): Promise<XpKindExtra> {
  const xp = await loadXp(locale);
  const kind = at.kind.kind;
  const picked = at.session;
  const src: XpSession | null = picked ?? at.next ?? at.dates[0] ?? null;
  const tx = serverL(locale);
  const kw = xpKindWords(locale);
  const general = xp?.facts.general ?? NO_GENERAL;
  // a kind the booking app still books: its date there, as today's page hands it over
  const app = (() => {
    const set = xp ? resolvePage(experiencesSchema, xp.content, xp.locale).hero.bookHref : "";
    return bookingLink(typeof set === "string" && set.trim() ? set.trim() : BOOKING_URL, locale);
  })();
  const who = src && OWN_WHO.has(kind) ? infoWho(src, {
    all: tx("Everyone", "الجميع"), members: tx("Community members", "أعضاء المجتمع"), members18: tx("Community members, 18 and over", "أعضاء المجتمع ممن أتموا 18 عامًا"),
    petromin: tx("Community members and Petromin's team", "أعضاء المجتمع وفريق بترومين"),
    vlap: tx("Community members and Victory Lap athletes, 16 and over", "أعضاء المجتمع ورياضيو فيكتوري لاب، من 16 عامًا فأكثر"),
    arena: tx("Community members, in teams of two", "أعضاء المجتمع، في فرق من شخصين"),
    arenaAll: tx("Everyone, in teams of two. You must have a partner.", "الجميع، في فرق من شخصين. يجب أن يكون لديك شريك."),
  }) : undefined;
  const [rating, quotes, weather, km] = await Promise.all([
    xpKindRating(kind),
    xpQuotes(xp?.content ?? null, general.quotesOn, kind, locale),
    picked && xp ? xpWeather(picked, general.weatherDays, xp.nowMs) : null,
    // the Saturday ride's two groups' distances, as staff set them on the date (the sessions are read already)
    kind === "saturday" && src ? loadRides().then((r) => r?.sessions.find((s) => s.id === src.id)?.groupKm ?? RIDE_GROUP_KM, () => RIDE_GROUP_KM) : null,
  ]);
  return {
    general,
    today: xp?.today ?? new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10),
    viewer: { member: !!xp?.viewer.member, petromin: !!xp?.viewer.petromin, signedIn: !!xp?.viewer.signedIn },
    handoff: (s) => bookingAt(app, at.kind.card, s.id),
    who,
    rating,
    quotes,
    weather,
    satRoute: km ? {
      beg: fill(kw.km, kmText(km.beg)), int: fill(kw.km, kmText(km.int)),
      start: tx("Meeting point", "نقطة التجمع"), begPlace: tx("Jeddah Yacht Club", "نادي جدة لليخوت"), intPlace: kindThemeWords(locale).intPlace,
    } : null,
    // a calendar to follow only for a kind every visitor sees and the public texts name
    calHref: at.kind.public && at.kind.nameKey ? `/api/xp/cal/${at.kind.slug}${locale === "en" ? "" : `?lang=${locale}`}` : null,
  };
}

export default async function XpKind({ at, name, facts, locale, words, inPane = false }: XpKindProps) {
  return <XpKindView at={at} name={name} facts={facts} locale={locale} words={words} kw={xpKindWords(locale)} x={await extra(at, locale)} inPane={inPane} />;
}
