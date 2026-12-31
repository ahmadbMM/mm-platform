import { kindThemeWords } from "@/components/experiences/KindTheme.words";
import { experiencesSchema } from "@/content/pages/experiences";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { fill } from "@/i18n/tx";
import { resolvePage } from "@/lib/content";
import { bookingAt, infoWho } from "@/lib/event-info";
import { RIDE_GROUP_KM } from "@/lib/kind-theme";
import { BOOKING_URL, bookingLink } from "@/lib/links";
import { loadRides, type RideKind } from "@/lib/rides";
import { T as TICKET } from "@/components/booking/tickets.text";
import { fmtSar } from "@/lib/fill";
import { RUN_KMS } from "@/lib/booking-kinds";
import { BU_KM, buKitParts } from "@/lib/rm10k";
import { villaWords } from "@/content/alula-words";
import { KTRI_RACES, KTRI_REPORT } from "@/lib/ktri";
import { T100_RACES, t100BikesOut } from "@/lib/t100";
import { t100Words } from "@/content/t100-words";
import { friWho } from "@/content/fri-words";
import { FRI_GROUP_KM } from "@/lib/fri";
import { KTB_OPTS, KTB_PRICE } from "@/lib/ktbus";
import { ktbusWords } from "./Ktbus.words";
import { fmtClock, kmText } from "@/lib/tickets";
import { xpKindsWords } from "./XpKinds.words";
import type { XpGeneral, XpKindFacts } from "@/lib/xp/facts";
import { xpAnswers } from "@/content/xp-answers";
import { learnTeaser } from "@/components/learn/LearnTeaser";
import { asLocale } from "@/lib/content";
import { outdoorRide, weatherAnswers } from "@/lib/xp/weather-answers";
import { ticketPlusWords } from "@/components/booking/TicketPlus.words";
import { loadPlaces } from "@/lib/ticket-plus-server";
import { bizOf } from "@/lib/biz";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { newRouteFor } from "@/lib/new-route-server";
import { loadRecordSessions } from "@/lib/ride-record-data";
import { ticketRow } from "@/lib/tickets";
import { weeklyLine } from "./weekly-line";
import { cookies } from "next/headers";
import { xpKindRating, xpQuotes } from "@/lib/xp/kind-proof";
import { xpCalItems } from "@/lib/xp/kind-cal";
import { loadXp } from "@/lib/xp/load";
import { severalDates } from "@/lib/pay/several";
import { PART_MS, inTime } from "@/lib/soon";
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
//     (lib/xp/weather.ts: kept an hour). It is asked of a service outside the site, which may take 2.5 s to say nothing:
//     when it is not in within a moment the page goes out without it and the chip follows (lib/soon.ts);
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
  /** The dates the page's address names as ticked (?pick=): "Several dates" opens on with them. */
  pick?: readonly string[];
  /** The date the address names, called off (lib/xp/load.ts XpPage.off). */
  off?: XpSession;
};

/** The kinds whose "Who" is more than members or everyone, in the words today's Details say (lib/event-info.ts infoWho;
 *  every text here is one the site's dictionaries already hold). */
const OWN_WHO: ReadonlySet<RideKind> = new Set(["runher", "rm10k", "petromin", "vlap", "arena", "ktri", "t100r", "fri"]);

/** The shared lines when the request's Experiences cannot be read: nothing is said. */
const NO_GENERAL: XpGeneral = { googleRating: 0, googleCount: 0, googleUrl: "", sinceLine: "", quotesOn: false, ridersOn: false, privateOn: false, privateText: "", payRow: "", cancelRow: "", weatherDays: 0, ratingMin: 20 };

/** Whether the visitor is new to a kind: no finished ride of it on their account (a visitor with no account is). Asked of
 *  the dates they finished alone; one that cannot be read leaves them a newcomer. */
async function newcomer(kind: RideKind, mine: readonly unknown[] | null | undefined): Promise<boolean> {
  const done = [...new Set((mine ?? []).flatMap((r) => { const t = ticketRow(r as Parameters<typeof ticketRow>[0]); return t?.status === "done" ? [t.sessionId] : []; }))];
  if (!done.length) return true;
  const kinds = await loadRecordSessions(done, decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value));
  return ![...kinds.values()].some((s) => s.kind === kind);
}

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
  const whoW = {
    all: tx("Everyone", "الجميع"), members: tx("Community members", "أعضاء المجتمع"), members18: tx("Community members, 18 and over", "أعضاء المجتمع ممن أتموا 18 عامًا"),
    members17: tx("Community members, 17 and over", "أعضاء المجتمع ممن أتموا 17 عامًا"), // the Riyadh Marathon Build Up Race (2026-12-24)
    petromin: tx("Community members and Petromin's team", "أعضاء المجتمع وفريق بترومين"),
    vlap: tx("Community members and Victory Lap athletes, 16 and over", "أعضاء المجتمع ورياضيو فيكتوري لاب، من 16 عامًا فأكثر"),
    arena: tx("Community members, in teams of two", "أعضاء المجتمع، في فرق من شخصين"),
    arenaAll: tx("Everyone, in teams of two. You must have a partner.", "الجميع، في فرق من شخصين. لا بد من شريك."),
    // the KAUST Triathlon (the booking app's ktWho): a members' date is listed to everyone, and says who books what
    ktri: tx("Community members book a place in our group. Anyone can enter the race on the KAUST Triathlon website.", "يحجز أعضاء المجتمع مكانهم في مجموعتنا، ويمكن لأي شخص التسجيل في السباق عبر موقع ترايثلون كاوست."),
    // the Saudi Arabia T100 race (the booking app's t1Who): listed to everyone, registered by anyone (2026-12-10)
    t100r: kind === "t100r" ? t100Words(tx).whoLong : undefined,
    // the Friday Ride (the booking app's friWho): listed to everyone, booked by its tag's holders (2026-12-10)
    fri: kind === "fri" ? friWho(tx) : undefined,
  };
  const own = OWN_WHO.has(kind);
  const who = src && own ? infoWho(src, whoW) : undefined;
  // each date says its own audience in its Details: a members' date and one open to everyone of the same kind differ
  const whoOf = own ? { members: infoWho({ members: true, kind }, whoW), open: infoWho({ members: false, kind }, whoW) } : undefined;
  const forecast = picked && xp ? xpWeather(picked, general.weatherDays, xp.nowMs) : Promise.resolve(null);
  const raw = (kind === "saturday" || kind === "fri") && src ? await loadRides().then((r) => r?.sessions.find((s) => s.id === src.id), () => undefined) : undefined;
  const [rating, quotes, wx, fresh] = await Promise.all([
    xpKindRating(kind, general.ratingMin),
    xpQuotes(xp?.content ?? null, general.quotesOn, kind, locale),
    inTime(forecast, PART_MS),
    newcomer(kind, xp?.mine),
  ]);
  // the Saturday ride's two groups' distances, as staff set them on the date (the sessions are read already); a date on a
  // new route has that route's own drawing, and never the two usual turns' (2026-12-25)
  const satKm = kind === "saturday" && src ? raw?.groupKm ?? RIDE_GROUP_KM : null;
  const km = src?.newRoute ? null : satKm;
  // the Friday Ride's two options' distances, as staff set them on the date (lib/fri.ts friGroupKm; 60 and 80 km as made,
  // 2026-12-20); a date that is one ride (_one, 2026-12-21) its one distance (_km.all), none when staff gave none
  const friKmV = kind === "fri" && src ? ((s): number[] => {
    if (src.one || s?.one) return s?.kmAll ? [s.kmAll] : [];
    const k = s?.friGroupKm ?? FRI_GROUP_KM;
    return [k.f60, k.f80];
  })(raw) : null;
  // what a newcomer is told while staff wrote nothing of their own (content/xp-answers.ts), from the date's own figures
  const kmW = (n: number) => fill(kw.km, kmText(n)), one = kind === "fri" && !!(src?.one || raw?.one);
  const said = xpAnswers(kind, locale, {
    km: satKm ? [kmW(satKm.beg), kmW(satKm.int)] : friKmV && !one ? friKmV.map(kmW) : undefined,
    one: one && friKmV?.length ? kmW(friKmV[0]) : undefined, free: !!src?.free, cap: bizOf(xp?.content ?? null).jccAccountCap,
    bikesOut: t100BikesOut(xp?.content),
    // the lessons are said while they take sign-ups, with the button's own words (Experiences > Learn to ride)
    learn: kind === "jcc" && xp ? learnTeaser(resolvePage(experiencesSchema, xp.content, xp.locale).learn)?.button : undefined,
  });
  // the weather's questions, once staff have answered them (lib/xp/weather-answers.ts)
  const today = xp?.today ?? new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
  const wxFaq = outdoorRide(kind) ? weatherAnswers(xp?.content ?? null, asLocale(locale), src?.date ?? today) : [];
  const wk = at.dates.length ? undefined : xp?.weekly?.find((w) => w.kind === kind);
  // the places staff wrote up, asked only when a date here names one (2026-12-25)
  const acct = at.dates.some((s) => s.placeId) ? decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value) : null;
  const places = at.dates.some((s) => s.placeId) ? await loadPlaces(acct?.id ?? null, acct?.token ?? null) : new Map();
  return {
    general,
    ...(xp && !severalDates(xp.content) ? { oneByOne: true } : {}),
    said,
    wxFaq,
    plus: { w: ticketPlusWords(locale), places, usual: bizOf(xp?.content ?? null).bringUsual },
    newcomer: fresh,
    ...(wk && xp ? { weekly: weeklyLine(wk, locale, xp.today, xp.season) } : {}),
    newRoute: src?.newRoute ? newRouteFor(raw, xp?.content ?? null, locale) : null,
    off: xp?.off?.filter((s) => s.slug === at.kind.slug),
    today,
    viewer: { member: !!xp?.viewer.member, petromin: !!xp?.viewer.petromin, signedIn: !!xp?.viewer.signedIn, ...(xp?.viewer.applied ? { applied: xp.viewer.applied } : {}) },
    handoff: (s) => bookingAt(app, at.kind.card, s.id),
    who,
    whoOf,
    rating,
    quotes,
    ...(wx ? { weather: wx.got } : { weather: null, weatherLate: forecast }),
    satRoute: km ? {
      beg: fill(kw.km, kmText(km.beg)), int: fill(kw.km, kmText(km.int)),
      start: tx("Meeting point", "نقطة التجمع"), begPlace: tx("Jeddah Yacht Club", "نادي جدة لليخوت"), intPlace: kindThemeWords(locale).intPlace,
    } : null,
    // a calendar to follow only for a kind every visitor sees and the public texts name, and only while it has a date in it: it
    // lists the dates open to everyone, so the members' rides' was an empty one (the full hunt of 2026-12-30)
    calHref: at.kind.public && at.kind.nameKey && xpCalItems(at.dates).length > 0 ? `/api/xp/cal/${at.kind.slug}${locale === "en" ? "" : `?lang=${locale}`}` : null,
    own: friKmV?.length ? [{ k: "distance", label: xpKindsWords(locale).distance, value: friKmV.map((n) => serverLocalize(TICKET, locale).rtKm(kmText(n))).join(" · ") }] : ownFacts(kind, locale),
  };
}

/** A kind's own facts, in the words its Details and its ticket already say (the booking app's _infoFacts): the KAUST
 *  Triathlon's report time, bike collection, races with their starts, race entry fees (paid on the organiser's site: the
 *  place in the group never says a price), when entries close and the gate pass; the DEFE run's distance, kit collection
 *  and race; Run for Her's distances. */
function ownFacts(kind: RideKind, locale: string): { k: string; label: string; value: string | readonly string[] }[] {
  const tx = serverL(locale);
  if (kind === "ktri") {
    const clock = (v: string) => fmtClock(v, locale), sar = (n: number) => fmtSar(n, locale);
    return [
      { k: "report", label: tx("Report", "الحضور"), value: clock(KTRI_REPORT) },
      { k: "bikes", label: tx("Bike collection", "استلام الدراجة"), value: tx("Sharafeyah branch · Thursday 3 Dec, during working hours", "فرع الشرفية · الخميس 3 ديسمبر، خلال ساعات العمل") },
      { k: "races", label: tx("Races", "السباقات"), value: fill(tx("Olympic {0} · Sprint {1} · Future Champs {2}", "الأولمبي {0} · السريع {1} · أبطال المستقبل {2}"), clock(KTRI_RACES[0].start), clock(KTRI_RACES[1].start), clock(KTRI_RACES[4].start)) },
      { k: "fees", label: tx("Race entry", "رسوم السباق"), value: fill(tx("Individual {0} · Relay team {1} · Future Champs {2}", "فردي {0} · فريق تتابع {1} · أبطال المستقبل {2}"), sar(KTRI_RACES[0].fee), sar(KTRI_RACES[2].fee), sar(KTRI_RACES[4].fee)) },
      { k: "closes", label: tx("Registration closes", "يغلق التسجيل"), value: tx("Wed 2 Dec · 11:50 PM", "الأربعاء 2 ديسمبر · 11:50\u00a0م") },
      { k: "gate", label: tx("Gate pass", "تصريح الدخول"), value: tx("Not living at KAUST? After you register, apply for your gate pass with the link the organisers send you. Without it you cannot enter KAUST.", "للقادمين من خارج كاوست: بعد التسجيل، يُطلب تصريح الدخول عبر الرابط الذي يرسله المنظمون. لا يمكن دخول كاوست دونه.") },
    ];
  }
  if (kind === "t100r") {
    // the Saudi Arabia T100 race (2026-12-09; lib/t100.ts): the race weekend, where, the six races and the two
    // triathlons' distances. T100 has published no start times or fees, so none is said.
    const w = t100Words(tx);
    return [
      { k: "weekend", label: w.whenK, value: `${w.dates} · ${w.where}` },
      { k: "races", label: w.racesK, value: T100_RACES.map((r) => w.races[r]).join(" · ") },
      { k: "d100", label: w.races.t100, value: w.dist.t100 },
      { k: "dspr", label: w.races.sprint, value: w.dist.sprint },
    ];
  }
  if (kind === "ktbus") {
    // KAUST Triathlon Transport (2026-12-02): the three options with their prices, where it meets, the gathering time
    // announced later, the round trip and how it is paid (its ticket says the time once staff set it)
    const w = ktbusWords(locale), sar = (n: number) => fmtSar(n, locale);
    return [
      { k: "opts", label: w.optK, value: KTB_OPTS.map((o) => `${({ bus: w.bus, van: w.van, both: w.both })[o]} ${sar(KTB_PRICE[o])}`).join(" · ") },
      { k: "meet", label: w.meetK, value: w.meetV },
      { k: "trip", label: w.tripK, value: w.tripV },
      { k: "pay", label: w.payK, value: w.payV },
    ];
  }
  if (kind === "alula") {
    // the AlUla Trail Race Trip (2026-12-28): whose villas its two dates are, the men's and the women's
    const v = villaWords(tx);
    return [{ k: "villa", label: v.k, value: `${v.male} · ${v.female}` }];
  }
  if (kind === "rm10k") {
    // the Riyadh Marathon Build Up Race (2026-12-24): its one distance, the bib and kit collection and the race, as its ticket says them
    const t = serverLocalize(TICKET, locale), w = xpKindsWords(locale), [place, ...when] = buKitParts(t.buKitTxt);
    return [{ k: "distance", label: w.distance, value: t.rtKm(String(BU_KM)) }, { k: "kit", label: t.buKitLabel, value: [place, when.join(" · ")] }, { k: "race", label: t.defeRaceLabel, value: t.buRaceTxt }];
  }
  if (kind === "defe5k" || kind === "runher") {
    const t = serverLocalize(TICKET, locale), w = xpKindsWords(locale);
    return kind === "defe5k"
      ? [{ k: "distance", label: w.distance, value: t.rtKm("5") }, { k: "kit", label: t.defeKitLabel, value: t.defeKitTxt }, { k: "race", label: t.defeRaceLabel, value: t.defeRaceTxt }]
      : [{ k: "distance", label: w.distance, value: RUN_KMS.map((k) => t.rtKm(String(k))).join(" · ") }];
  }
  return [];
}

export default async function XpKind({ at, name, facts, locale, words, inPane = false, pick, off }: XpKindProps) {
  return <XpKindView at={at} name={name} facts={facts} locale={locale} words={words} kw={xpKindWords(locale)} x={{ ...(await extra(at, locale)), ...(off ? { offHere: off } : {}) }} inPane={inPane} pick={pick} />;
}
