import StoreHours from "@/components/site/StoreHours";
import { jccNumbers } from "@/lib/jcc-numbers";
import { KTB_PRICE } from "@/lib/ktbus";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import "@/components/experiences/experiences.css";
import "@/components/xp/book-styles";
import "@/components/booking/booking.css";
// The sign-in pop-up inside the booking steps is the account page's own form (SignIn), so its styles come along.
import "@/components/account/account.css";
import bloodPoster from "@/content/blood-info.json";
import { BLOOD_CARD, BLOOD_NAME, BLOOD_PLATE_SIZE, bloodName, bloodPlate, bloodWords } from "@/content/blood-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { fill, fmtNum, fmtSar } from "@/lib/fill";
import { appliedWords } from "@/components/xp/Applied.words";
import { BOOKING_URL, bookingLink, localHref } from "@/lib/links";
import { pageState } from "@/lib/page-state";
import { accountBookings, communityMember, genderViewer, readAccount, rpcServer } from "@/lib/account";
import { storeKey } from "@/lib/badge-cheer";
import { merchHome } from "@/lib/merch-server";
import { surveyHome } from "@/lib/survey-server";
import { t100Home } from "@/lib/t100";
import { t100Mine } from "@/lib/t100-server";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { typeOffered } from "@/lib/bike-kinds";
import { dateText, eventCards, featuredDates, infoArena, infoBreakfast, infoDistance, infoPlace, infoPlaces, infoPrice, infoTimes, infoVl, infoWho, nextOpen, rentsBikes, type DateTexts } from "@/lib/event-info";
import { bizOf, faresOf } from "@/lib/biz";
import { kindNames, oneTime, sessionName, timesText, upcoming, type RideKind, type RideSession } from "@/lib/rides";
import { routeItems, routeNameOf, routeNames } from "@/lib/route-names";
import { notOpenYet, opensAt, opensInWords, opensText, siteBookingWindow } from "@/lib/booking-window";
import ExperienceSteps from "@/components/experiences/ExperienceStepsOnDemand";
import type { StepEvent, StepSession, StepText } from "@/components/experiences/ExperienceSteps";
import LearnTeaser, { learnTeaser } from "@/components/learn/LearnTeaser";
import { riyadhClock } from "@/lib/workshop-days";
import { DEFE_RACE_URL, dayWord, fmtClock, fmtDayNoYear, fmtDayTile, kmText, meetHeld, revealWhen, spotHeld, type TicketRow } from "@/lib/tickets";
import { heldRows, heldState } from "@/lib/held";
import { serverL } from "@/i18n/dicts";
import { fill as fillAt, phrase } from "@/i18n/tx";
import { intlOf } from "@/i18n/locales";
import { bg } from "@/lib/img";
import { vlConfig, vlDivNames, vlKamin, vlPayLine } from "@/lib/vlap";
import { AH_INFO_URL, ahConfig, ahPayLine } from "@/lib/arena";
import { genderBlock, genderChip, genderText } from "@/lib/session-gender";
import { lvlView, type LvlWords } from "@/lib/level";
import { moreView, type MoreWords } from "@/lib/more";
import { yogaKnow, yogaLength } from "@/lib/yoga";
import { paintKnow } from "@/lib/paint";
import { farmForMembers } from "@/lib/farm";
import { BU_RACE_URL } from "@/lib/rm10k";
import { stayText } from "@/lib/alula";
import { stayWords } from "@/content/alula-words";
import { KTRI_REG_URL, KTRI_REPORT, KTRI_RACES, ktriOut, ktriTitle } from "@/lib/ktri";
import { igUrl } from "@/lib/instagram";
import { FARM_NAME, farmWords } from "@/content/farm-words";
import { FRI_NAME, friAbout, friName, friWho } from "@/content/fri-words";
import { T100_NAME, t100Words } from "@/content/t100-words";
import { TYOUTH_NAME, tyouthAbout, tyouthFree, tyouthName, tyouthWho } from "@/content/tyouth-words";
import { ridesForViewer } from "@/lib/rides-viewer";
import { ArrowIcon } from "@/components/site/Icons";
import { kindThemeWords } from "@/components/experiences/KindTheme.words";
import { kindMarks, sunriseHhmm } from "@/lib/kind-theme";
import { mfAt } from "@/lib/members-first";
import { bookStopOn } from "@/lib/book-stop";
import BookStopNote from "@/components/experiences/BookStopNote";
import { FIX_PAGES } from "@/lib/fix-pages";
import { membersFirstWords } from "@/components/experiences/MembersFirst.words";
import { remindable, remindAt, remindWhen } from "@/lib/open-remind";
import { remindWords } from "@/components/site/Remind.words";
import BookingFlow from "@/components/experiences/BookingFlowOnDemand";
import type { FlowEvent } from "@/components/experiences/BookingFlow";
import { priceMap, type BookSession } from "@/lib/booking";
import { bookingAddonItems, typesLeft } from "@/lib/booking-server";
import { EVENT_OF, bookingAt } from "@/lib/event-info";
import { XP_HERE } from "@/lib/sx-B5";
import { fmtDayDate } from "@/lib/tickets";
import { clockSpan, dayText } from "@/lib/clock";
import { loadXp } from "@/lib/xp/load";
import { newRouteWords } from "@/components/experiences/NewRoute.words";
import { newRouteFor } from "@/lib/new-route-server";
import { xpFill } from "@/lib/xp/session";
import { loadAgain } from "@/lib/xp/again-server";
import XpListPage, { xpListMeta } from "@/components/xp/XpListPage";
import RiderScore from "@/components/care/RiderScore";
import { riderScore } from "@/lib/care-server";
import { flowWords } from "@/components/experiences/flow-words";

// micromobility.sa/experiences - booking in steps (ExperienceSteps): the event, a date, then the
// ride with its prices and rules, handed to the booking app on that event and date. The events,
// dates and prices are read live from the booking system. A session for men only or women only (the
// owner, 2026-10-27; lib/session-gender.ts) is listed to every visitor, signed in or not, of either gender,
// as a mixed one is (the owner, 2026-10-28: "make all pool sessions visible to all genders but only male can
// book male sessions and female can book female sessions"); every date of one and every pool date wears its
// chip, and a signed-in account of the other gender is told so in place of the button that hands the booking
// over. Arena Heros (the owner, 2026-10-28; everyone's since 2026-11-02, session open_to_all): its About,
// its dates' Details and its price are members' (community_member), and its last step hands over to the booking
// app (?ev=arena), which has the athlete step. The Blood Donation event (2026-11-03; lib/blood.ts) has a card of its own
// while a session is on the books, and nothing names it before that: its words and its poster are this server's
// (content/blood-words.ts, blood-info.json) and go into the page only with that card; its last step hands over to the
// booking app (?ev=blood), which has the donor step. Yoga (2026-11-12; lib/yoga.ts) is a date inside the community card,
// on its own "Sunset Hatha" card: the mark, its name, when, how long and where, and who leads it; its Details say who
// leads it, how long, the level and what to bring. The Farm House Night (2026-11-13; lib/farm.ts) is a date inside the
// community card too, on its own "Harvest Supper" card: the mark, its name, its arrival and dinner, where, and who it is
// for (members and their families); its Details say who comes, when to arrive and when dinner is, with the farm's map; it
// is booked in the booking app, which takes the member's family by name, and its places are staff's to approve, as on the
// Saturday ride, so its card never says how many are left. It is "not to public" (the user): unlike yoga and the Saturday
// ride it is drawn for a signed-in community member alone, and for anyone else the page holds no word of it (its words
// are the server's, content/farm-words.ts, handed on only with its date). Featured (2026-11-13; lib/rides.ts featuredOf): a date inside
// MicroMobility Experiences that staff feature, or a special event as it is made, leads its event's dates under
// "Featured" and has a card above the event cards (lib/event-info.ts featuredDates), which opens it as its event card
// and then its date would.
// The Experiences card, its list and the Saturday ride (the owner's picks on the booking app's theming page, 2026-11-13;
// lib/kind-theme.ts): the card leads, without the lockup, with a mark for each kind it has dates for; its About says About
// and See dates; its list sits under the card's pattern, offers a switch between its kinds and says Choose a date when it
// mixes rides with sessions without a bike; each named date wears its kind's mark, the Saturday ride's row and Details say
// when the sun rises, and its Details draw the two routes. An Arabic page names a session by its Arabic name (title_ar).
// The Saturday ride's number in its series is the booking app's alone: this page holds the dates from today on, never
// the ones before, so it cannot count them.
// The owner's picks 4 and 7 from the Featured follow-ups (2026-11-13), as the booking app has them: a date the signed-in
// visitor already holds says Booked, On the waitlist or Reserved where its places would be said, on its card in its
// event's list and on its Featured card (lib/held.ts; the account's bookings are one more read, for a signed-in visitor
// alone); and a date card says its day without the year while that is this year's (lib/tickets.ts fmtDayNoYear).
// Full, no waitlist (the user, 2026-11-13; lib/rides.ts fbkOf, the booking app's _sessFb): a date staff closed as fully
// booked is listed among its event's dates, said Fully booked, with See you next Saturday on the Saturday ride and See you
// at the next session on any other, and nothing books it; it never brings back a card that shows only while it has dates,
// nor stands as an event's next date.
// Remind me when booking opens (the booking app's customer features round, 2026-11-19, item 2; lib/open-remind.ts): a date
// this visitor could book once it opens, held only by the booking window or by members book first, carries a bell
// (ExperienceSteps, components/site/RemindBell.tsx): its calendar file comes from /api/booking-opens and, for a signed-in
// visitor (the account's cookie), "Tell me in Updates" from /api/account/remind. Whether they may be reminded of it is
// the database's _open_remind_ok as the page knows the visitor: a members' date for a member (a Petromin night for its
// tag's holders, Victory Lap for those who may book it), never a Saturday ride taken by code alone, nor a date they hold.
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const N = (v: unknown) => (typeof v === "number" ? v : 0);
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);

// The booking app's bike types, in the order a rider meets them there.
const TYPE_ORDER = ["Road", "Hybrid", "Mountain", "Road Carbon", "Kids", "Gravel"];
const TYPE_NAME: Record<string, { en: string; ar: string }> = {
  Road: phrase("Road", "طريق"), Hybrid: phrase("Hybrid", "هجين"), Mountain: phrase("Mountain", "جبلي"), "Road Carbon": phrase("Road Carbon", "طريق (كربون)"),
  Kids: phrase("Kids", "أطفال"), Gravel: phrase("Gravel", "حصى"), Any: phrase("No preference", "بلا تفضيل"),
};

// Is the visitor a community member (lib/account.ts communityMember)? The members-only cards and dates show their About
// and Details links to members alone (the owner, 2026-10-05), and a Farm House Night shows to them alone (2026-11-13).

// Does the visitor hold the Petromin tag? Petromin Days, the Petromin nights' own card, shows to
// holders alone (the owner, 2026-10-12: "a new event card that has the name Petromin Days that only
// is visible for petromin tag holders"). The booking app's own answer (petromin_member, a bare
// boolean like community_member's, which checks the token); any failure reads as no, a database
// without the function too.
async function petrominMember(): Promise<boolean> {
  const s = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  if (!s) return false;
  // rpcServer never throws: a refusal, a missing function or no answer comes back without data
  const r = await rpcServer<boolean>("petromin_member", { p_id: s.id, p_token: s.token });
  return r.data === true;
}

// May the visitor book Victory Lap (a Community member or a Victory Lap tag holder)? Only they are told
// its price (the owner, 2026-10-17); its card and Details are everyone's. The booking app's own answer
// (vlap_member, a bare boolean like community_member's, which checks the token; rentals 20261017210000);
// any failure reads as no, a database without the function too.
async function vlapMember(): Promise<boolean> {
  const s = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  if (!s) return false;
  const r = await rpcServer<boolean>("vlap_member", { p_id: s.id, p_token: s.token });
  return r.data === true;
}

// What the visitor already holds (the owner's pick 4, 2026-11-13; lib/held.ts): the account's live bookings by session,
// from its own my_bookings (which checks the token), the read My Account's tickets are made from. Asked only when the
// request carries the account's cookie; bookings that could not be read, or a token the booking app no longer accepts,
// read as holding nothing, and the page is drawn as for a visitor who is not signed in.
async function heldDates(): Promise<Map<string, TicketRow[]>> {
  const s = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  if (!s) return new Map();
  return heldRows(await accountBookings(s));
}

// Are Saturday rides booked at micromobility.sa/saturday, with a ride code (the owner, 2026-11-08)? Staff switch it on in
// the booking app (saturday_link_only, rentals 20261108120000); then a Saturday date's button goes to that page, for
// anyone with a code, member or not. Any failure, or a database without the function, reads as no: the booking app.
async function saturdayLinkOnly(): Promise<boolean> {
  const r = await rpcServer<boolean>("saturday_link_only", {});
  return r.data === true;
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const { locale } = await params;
  // the rebuilt Experiences name their own title, description and canonical address (the list, or its calendar view)
  const xp = await loadXp(locale);
  if (xp) return xpListMeta(xp, (await searchParams) ?? {});
  const { content, closed } = await pageState("experiences");
  const c = resolvePage(experiencesSchema, content, asLocale(locale));
  return pageMeta({ path: "/experiences", locale, title: `${serverL(locale)("Experiences", "التجارب")} · ${SITE_NAME}`, description: S(c.hero.text), closed });
}

// The kinds booked on this site (the user, 2026-11-19: "make sure all customers can do everything they want in the booking
// app to do it on the main website"): their last step opens the booking steps here (?ev=&session=, BookingFlow). Every
// other kind keeps its hand-over to the booking app, which has its own steps: a run's runner details, a race's athlete
// step (Victory Lap, Arena Heros), the Blood Donation event's donor step, and the Petromin nights (micromobility.sa/petromin
// and the booking app's Petromin Days). The Wednesday Community Ride (2026-11-25; lib/wed.ts) is booked here as a Saturday ride
// is, with no ride groups: each member picks a bike type at its standard fare, paid at the desk, or their own bike, free.
const HERE: ReadonlySet<string> = XP_HERE; // one list with a session's own page (lib/sx-B5.ts)
const ID = (v: string | string[] | undefined) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null);

export default async function ExperiencesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale } = await params;
  const q = (await searchParams) ?? {};
  // The rebuilt Experiences (the owner's picks of 2026-12-01; lib/xp/switch.ts): while their switch is on for this
  // request, the list of sessions stands in place of everything below. Off (null), the page is as it was.
  // Care (2026-12-03, W04): last month's share of 9s and 10s, read at most once an hour (lib/care-server.ts); hidden when null
  const [xp, score] = await Promise.all([loadXp(locale), riderScore()]);
  if (xp) {
    // Drawn as the booking app's Home (components/xp/XpAppHome.tsx; the owner, 2026-12-20): what it adds to the list's
    // reads, each the one Home already makes (app/[locale]/page.tsx): the account's first name for the greeting (one
    // read, only with the account's cookie), the T100 countdown, the collection's card and pop-up, the featured survey.
    const acct = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
    const [account, mLook, survey] = await Promise.all([acct ? readAccount() : null, merchHome(), surveyHome(acct)]);
    const app = {
      // a session the booking app no longer takes (Log out of all devices, 2026-12-25) is no greeting: the page is a visitor's
      firstName: account === null ? null : account === "unread" ? "" : String(account.name ?? "").trim().split(/\s+/)[0] ?? "",
      t100: t100Home(xp.content, xp.nowMs),
      t100Mine: await t100Mine(xp, locale),
      t100Href: xp.hidden.includes("experiences") ? null : "/experiences/saudi-arabia-t100",
      merch: mLook && (mLook.show.home_card || mLook.show.popup) ? { who: acct ? storeKey(acct.id) : null, look: mLook } : null,
      survey,
      again: account && account !== "unread" ? await loadAgain(xp, String(account.name ?? "")) : null, // Ride again (2026-12-25)
    };
    return <XpListPage xp={xp} query={q} score={score} app={app} />;
  }
  const L = asLocale(locale);
  const tx = serverL(locale);
  const [{ content, previewing, hidden }, rides, member, petromin, gv, mine] = await Promise.all([pageState("experiences"), ridesForViewer(), communityMember(), petrominMember(), genderViewer(), heldDates()]);
  // a signed-in visitor (the account's cookie): a date's Remind me offers "Tell me in Updates" too
  const signedIn = !!decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  // asked only while a Victory Lap date is on the books: its price is said to those who may book it
  const vlBook = (rides?.sessions ?? []).some((s) => s.kind === "vlap") ? await vlapMember() : false;
  // and while a Saturday date is: whether it is booked at micromobility.sa/saturday with a code
  const satLink = (rides?.sessions ?? []).some((s) => s.kind === "saturday") ? await saturdayLinkOnly() : false;
  const site = resolvePage(siteSchema, content, L);
  const kw = kindThemeWords(locale); // the card, its list and the Saturday ride (components/experiences/KindTheme.words.ts)
  const c = resolvePage(experiencesSchema, content, L);
  const d = c.dates, e = c.events, st = c.steps;
  const book = bookingLink(S(c.hero.bookHref), locale);

  // "No preference" (Any) is staff's to give, never a rider's choice (the owner, 2026-10-09), so it is
  // not priced here; the booking app does not offer it either.
  const prices = (rides?.prices ?? []).filter((p) => p.type !== "Any").sort((a, b) => {
    const i = (t: string) => (TYPE_ORDER.indexOf(t) + 1 || 99);
    return i(a.type) - i(b.type) || a.type.localeCompare(b.type);
  });
  const sar = (n: number) => fmtSar(n, locale);
  // A type's highest fare (ride_prices max_price, the booking app's priceDisplay): "SAR 75 – SAR 90"
  // when an admin set one above the fare, else the fare alone.
  const fares = faresOf(rides?.prices);
  const sarRange = (type: string, lo: number) => {
    const hi = Math.max(lo, fares.max[type] ?? lo);
    return hi > lo ? `\u2066${sar(lo)} – ${sar(hi)}\u2069` : sar(lo);
  };
  // The caps an admin sets in the booking app (Settings > Business, site_content biz.public), which
  // the database's _group_ride_cap enforces: the cards' rules (jccNote, evNote) say them through
  // {riders} and {seats}. The About texts are the booking app's too (it reads them for its own sheet
  // and fills only the date's times), so they carry no such placeholder.
  const biz = bizOf(content);
  const caps = { riders: fmtNum(biz.jccAccountCap, locale), seats: fmtNum(biz.eventSeatMax, locale) };

  // a Petromin night without a title of its own is "Petromin", as the other pages name one
  // (the Farm House Night's words are the server's, content/farm-words.ts: they reach the page only with a farm date it
  // shows a member)
  const fw = farmWords(tx);
  // the Friday Ride's words with a date of it, which every visitor sees since 2026-12-10 (lib/fri.ts)
  const fri = (rides?.sessions ?? []).some((s) => s.kind === "fri");
  // the Saudi Arabia T100 race's words only with a date of it, which the sessions read gives only while staff have it
  // switched on (lib/t100.ts)
  const t1w = (rides?.sessions ?? []).some((s) => s.kind === "t100r") ? t100Words(tx) : null;
  // the Triathlon Youth Session's words only to a visitor listed a date of it: its tag's holders (lib/tyouth.ts, lib/rides-viewer.ts)
  const ty = (rides?.sessions ?? []).some((s) => s.kind === "tyouth");
  const kindName = { ...kindNames(d), petromin: tx("Petromin", "بترومين"), blood: bloodName(tx), farm: fw.name, fri: fri ? friName(tx) : "", t100r: t1w?.name ?? "", tyouth: ty ? tyouthName(tx) : "" };
  const enName = L !== "en" ? { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), petromin: "Petromin", blood: BLOOD_NAME, farm: FARM_NAME, fri: fri ? FRI_NAME : "", t100r: t1w ? T100_NAME : "", tyouth: ty ? TYOUTH_NAME : "" } : kindName;
  const routes = routeNames(content, L); // a ride that follows a route on the Routes page is named after it
  const routeKm = routeItems(content, L);
  // What a ride costs before anything is picked (_sessFromPrice): the cheapest bike it offers.
  const fromPrice = (s: RideSession) => {
    const ps = prices.filter((p) => p.type !== "Any" && p.type !== "Own" && typeOffered(s, p.type)).map((p) => p.price);
    return ps.length ? fillAt(tx("from {0}", "يبدأ من {0}"), sar(Math.min(...ps))) : null;
  };
  // A route's distance on the booking summary (the booking app's reg-side row): the route's own,
  // or a lap of the circuit on a circuit night without one.
  const kmWord = tx("{0} km", "{0} كم");
  const kmOf = (s: RideSession) => {
    const km = s.routeSlug ? routeKm.get(s.routeSlug)?.km ?? 0 : s.kind === "jcc" ? 6.174 : 0;
    return km > 0 ? fillAt(s.routeSlug ? kmWord : tx("{0} km a lap", "{0} كم للفة"), kmText(km)) : null;
  };
  const drawn = new Date();
  const now = riyadhClock(drawn);
  // every date ahead, men-only and women-only ones too, to every visitor (the owner, 2026-10-28); a Farm House Night to a
  // signed-in community member alone (the user, 2026-11-13: "not to public")
  const all = farmForMembers(upcoming(rides?.sessions ?? [], now), member);
  const sgWords = genderText(tx);
  // The booking window (site_content booking.window): a date not open yet is shown greyed, never hidden.
  const window = siteBookingWindow(content);
  const directions = S(site.contact.jccHref);
  const waitWord = tx("Waitlist", "قائمة الانتظار"), left1 = tx("{0} spot left", "بقي {0} مكان"), leftN = tx("{0} spots left", "بقيت {0} أماكن");
  // Full, no waitlist (lib/rides.ts fbkOf): the booking app's sessFbk, sessFbkSat and sessFbkNext
  const fbkWord = tx("Fully booked", "محجوز بالكامل");
  // Few spots left where staff say so (lib/rides.ts fewOf, 2026-11-15): the booking app's fewSpots
  const fewWord = tx("Few spots left", "بقيت أماكن قليلة");
  // Members book first (lib/members-first.ts, 2026-11-18): the booking app's mfMark, mfStatus and mfEveryone
  const mfW = membersFirstWords(locale);
  const fbkLine = (s: RideSession) => (s.kind === "saturday" ? tx("See you next Saturday", "نراك السبت القادم") : tx("See you at the next session", "نراك في الجلسة القادمة"));
  // "About this event" and "Details" (the owner, 2026-10-05; lib/event-info.ts): what each date is
  // and its facts, in the booking app's words - Experiences' own texts, which the booking app reads too.
  const dateTexts: DateTexts = {
    aboutJcc: S(d.aboutJcc), aboutSat: S(d.aboutSat), aboutPetro: S(d.aboutPetro), aboutSwim: S(d.aboutSwim), aboutWs: S(d.aboutWs), aboutRun: S(d.aboutRun), aboutVl: S(d.aboutVl), aboutVl1: S(d.aboutVl1), aboutDefe: S(d.aboutDefe), aboutAr: S(d.aboutAr), aboutYoga: S(d.aboutYoga), aboutFarm: fw.about, aboutKtri: S(d.aboutKtri), aboutPaint: S(d.aboutPaint), aboutWed: S(d.aboutWed), aboutKtbus: S(d.aboutKtbus), aboutFri: fri ? friAbout(tx) : "", aboutT100: t1w?.about ?? "", aboutTyouth: ty ? tyouthAbout(tx) : "", aboutBu: S(d.aboutBu), aboutAl: S(d.aboutAl),
    sndAbout: S(e.sndAbout), evAbout: S(e.evAbout),
  };
  const whoWords = {
    all: tx("Everyone", "الجميع"), members: tx("Community members", "أعضاء المجتمع"), members18: tx("Community members, 18 and over", "أعضاء المجتمع ممن أتموا 18 عامًا"),
    members17: tx("Community members, 17 and over", "أعضاء المجتمع ممن أتموا 17 عامًا"), // the Riyadh Marathon Build Up Race (the booking app's infoWhoMembers17, 2026-12-24)
    petromin: tx("Community members and Petromin's team", "أعضاء المجتمع وفريق بترومين"), // a Petromin night (the booking app's infoWhoPetromin, 2026-10-12)
    vlap: tx("Community members and Victory Lap athletes, 16 and over", "أعضاء المجتمع ورياضيو فيكتوري لاب، من 16 عامًا فأكثر"), // the booking app's infoWhoVlap (2026-10-17)
    arena: tx("Community members, in teams of two", "أعضاء المجتمع، في فرق من شخصين"), // the booking app's infoWhoArena (2026-10-28)
    arenaAll: tx("Everyone, in teams of two. You must have a partner.", "الجميع، في فرق من شخصين. لا بد من شريك."), // infoWhoArenaAll (2026-11-02)
    farm: fw.who, // the Farm House Night (the booking app's fhWho, 2026-11-13)
    ktri: tx("Community members book a place in our group. Anyone can enter the race on the KAUST Triathlon website.", "يحجز أعضاء المجتمع مكانهم في مجموعتنا، ويمكن لأي شخص التسجيل في السباق عبر موقع ترايثلون كاوست."), // the KAUST Triathlon (the booking app's ktWho, 2026-11-22)
    t100r: t1w?.whoLong, // the Saudi Arabia T100 race, open to everyone since 2026-12-10 (the booking app's t1Who)
    tyouth: ty ? tyouthWho(tx) : undefined, // the Triathlon Youth Session: the national team, its tag's holders (2026-12-14)
    fri: fri ? friWho(tx) : undefined, // the Friday Ride: its tag's holders book it (the booking app's friWho, 2026-12-10)
  };
  // Victory Lap's races and divisions, in the booking app's words (vlRace_*, vlDiv_*)
  const vlWords = {
    races: { ws: tx("Women’s Singles", "فردي السيدات"), ms: tx("Men’s Singles", "فردي الرجال"), wd: tx("Women’s Doubles", "زوجي السيدات"), md: tx("Men’s Doubles", "زوجي الرجال"), xd: tx("Mixed Doubles", "زوجي مختلط") },
    divs: vlDivNames(locale), // Kamin Sports' names, in English but in Arabic, as the booking app keeps them
    km: kmWord, locale, // the 2nd edition's own names are read by the date (lib/event-info.ts infoVl)
  };
  // Victory Lap's price per athlete, to those who may book it alone (vlBook; the owner, 2026-10-17); Arena Heros', to
  // a community member alone, who may book it (2026-10-28)
  // the AlUla Trail Race Trip's stay, said in place of a time of day (lib/alula.ts, 2026-12-28)
  const staySaid = (st: NonNullable<RideSession["stay"]>) => stayText(st, stayWords(tx), (iso) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`)));
  const athletePrice = (s: RideSession) => (vlKamin(s) ? null : s.kind === "vlap" && vlBook && s.price != null ? `${sar(s.price)} · ${tx("per athlete, VAT included", "لكل رياضي، شاملًا ضريبة القيمة المضافة")}`
    : s.kind === "arena" && (member || !s.members) && s.price != null ? `${sar(s.price)} · ${tx("per athlete, medals included", "لكل رياضي، شاملًا الميدالية")}`
    // the Tee Painting Workshop's per person (2026-11-23): the price alone, never how to pay (announced later)
    : (s.kind === "paint" || s.kind === "alula") && s.price != null ? `${sar(s.price)} · ${tx("per person", "للشخص")}` // and the AlUla Trail Race Trip's place in a villa (2026-12-28)
    // KAUST Triathlon Transport's from its lowest option (2026-12-02; lib/ktbus.ts KTB_PRICE): the van, 50 SAR
    : s.kind === "ktbus" ? fillAt(tx("from {0}", "يبدأ من {0}"), sar(Math.min(...Object.values(KTB_PRICE)))) : null);
  // Arena Heros' facts (lib/arena.ts), in the booking app's words (arFormatTxt, arLvl_*, arGuide_*, arRulesLink): its
  // two races in Victory Lap's words, the organisers' two divisions (their names kept as the booking app keeps
  // Victory Lap's), each with its level and what it asks, the race's format, the prayer break under its window,
  // and the organisers' race details
  const ahWords = {
    races: { wd: vlWords.races.wd, md: vlWords.races.md }, divs: { op: vlWords.divs.op, el: vlWords.divs.el },
    guide: {
      op: { level: tx("Intermediate", "متوسط"), text: tx("Reduced loads, distances or volume. For athletes with a solid base in functional fitness who are not yet ready for Elite loads or volume: the same competitive spirit, with more accessible distances, repetitions and loads.", "أوزان أو مسافات أو أحجام تمرين مخففة. للرياضيين الذين يملكون أساسًا جيدًا في اللياقة الوظيفية ولم يصلوا بعد إلى أوزان النخبة أو حجمها: الروح التنافسية نفسها، بمسافات وتكرارات وأوزان أيسر.") },
      el: { level: tx("Advanced", "متقدم"), text: tx("Full prescribed loads, distances and volume. For highly trained athletes who regularly do high-intensity functional and hybrid training, with strong movement quality under fatigue and a competitive pace, with little or no scaling.", "الأوزان والمسافات وأحجام التمرين المقررة كاملة. للرياضيين المتمرسين الذين يمارسون التدريب الوظيفي والهجين عالي الشدة بانتظام، مع جودة حركة عالية تحت الإجهاد وإيقاع تنافسي، بلا تخفيف أو بقليل منه.") },
    },
  };
  const ahFormat = tx("Teams of two (two men or two women) · 7 stations · medals included", "فرق من شخصين (رجلان أو امرأتان) · 7 محطات · الميداليات مشمولة");
  const ahWhen = tx("With a break for prayer", "مع استراحة للصلاة");
  const venueWords = { meetingPoint: tx("Meeting point", "نقطة التجمع"), venueCircuit: tx("Jeddah Corniche Circuit", "حلبة كورنيش جدة"), venueJyc: tx("Jeddah Yacht Club", "نادي جدة لليخوت"), venueGymnation: tx("Gymnation, Tahlia Street", "Gymnation، شارع التحلية"), venueProm: tx("Jeddah Promenade", "بروميناد جدة"),
    venueJed: tx("Jeddah", "جدة"), venueAlu: tx("AlUla", "العلا"), venueKub: tx("KAUST Urban Beach", "الشاطئ الحضري في كاوست") };
  const clock = (hhmm: string) => fmtClock(hhmm, locale);
  // The Saturday ride's breakfast spot (and Run for Her's, 2026-10-14), told at a time staff choose (the owner,
  // 2026-10-06; lib/tickets.ts spotHeld): until then its card and Details say when; its meeting point shows (never
  // the circuit, meetHeld; Run for Her the Jeddah Yacht Club).
  const nearWords = { today: tx("Today", "اليوم"), tomorrow: tx("Tomorrow", "غدًا") };
  const heldWhen = (s: RideSession) => (spotHeld(s) ? revealWhen(s.revealAt, locale, now.slice(0, 10), nearWords) : null);
  // The DEFE 5KM Run (2026-10-18), in the booking app's words (defeCause, defeKitLabel, defeKitTxt,
  // defeRegLabel, defeRegLinkShort, defeLogoAlt): its date card's cause line, and its Details' kit
  // collection and the way to register for the race itself (Defe's registration page).
  const defeWords = {
    cause: tx("Breast cancer awareness run", "جري للتوعية بسرطان الثدي"),
    kitLabel: tx("Kit collection", "استلام عُدّة السباق"), kit: tx("Jeddah Park · Wed 21 Oct · 4–10 PM", "جدة بارك · الأربعاء 21 أكتوبر · 4\u00a0م - 10\u00a0م"),
    regLabel: tx("Race registration", "التسجيل في السباق"), regLink: tx("Defe registration", "تسجيل دفء"),
  };
  // The Riyadh Marathon Build Up Race (2026-12-24; lib/rm10k.ts), in the booking app's words (buKitLabel, buKitTxt, buRaceTxt,
  // defeRaceLabel, buRegLinkShort): its Details' bib and kit collection, race and the way to the race's official page
  const buWords = {
    kitLabel: tx("Bib and kit collection", "استلام رقم السباق والعُدّة"),
    kit: tx("Race Village, Jeddah Promenade · Fri 25 Dec · 2–10 PM", "قرية السباق، بروميناد جدة · الجمعة 25 ديسمبر · 2\u00a0م - 10\u00a0م"),
    raceLabel: tx("Race", "السباق"), race: tx("Jeddah Promenade · Sat 26 Dec · waves from 6:00 to 6:40 AM", "بروميناد جدة · السبت 26 ديسمبر · الانطلاق على دفعات، 6\u00a0ص - 6:40\u00a0ص"),
    regLink: tx("Official registration page", "صفحة التسجيل الرسمية"),
  };
  // Yoga (2026-11-12), in the booking app's words (ygWith, ygMin, ygLeadK, ygLeadV, ygDurK, ygLevelK, ygLevelV, ygBringK,
  // ygBringV): its date card's foot line and length, and its Details' rows
  const ygWords = {
    with: tx("with Jassim Alsaady", "مع جاسم الساعدي"), min: tx("{0} min", "{0} دقيقة"),
    leadK: tx("Led by", "يقدّمها"), leadV: tx("Jassim Alsaady", "جاسم الساعدي"), durK: tx("Length", "المدة"),
    levelK: tx("Level", "المستوى"), levelV: tx("All levels, no yoga experience needed", "جميع المستويات، ولا تلزم خبرة سابقة في اليوغا"),
    bringK: tx("Bring", "ما يلزم إحضاره"), bringV: tx("Your yoga mat, and wear comfortable clothing", "سجادة اليوغا، مع ارتداء ملابس مريحة"),
  };
  // The KAUST Triathlon (2026-11-22; lib/ktri.ts), in the booking app's words (ktSwimBikeRun, ktReportK, ktCardMem, ktCardReg,
  // ktOutMsg, ktOutBtn, ktStepMsg, ktWho, ktRacesK, ktRacesV, ktFeesK, ktFeesV, ktClosesK, ktClosesV, ktGateK, ktGateV,
  // ktRegLinkShort): its card's line and foot, the last step for a member and for anyone else, and its Details' rows
  const ktWords = {
    sbr: tx("Swim · Bike · Run", "سباحة · دراجة · جري"), report: tx("Report", "الحضور"),
    cardMem: tx("Book your place in our group", "حجز مكان في مجموعتنا"), cardReg: tx("Register on the race website", "التسجيل عبر موقع السباق"),
    outMsg: tx("Registration for the race is on the KAUST Triathlon website. Booking a place in the MicroMobility group is for our community members.", "التسجيل في السباق يكون عبر موقع ترايثلون كاوست، أما حجز مكان في مجموعة مايكروموبيليتي فهو لأعضاء مجتمعنا."), outBtn: tx("Go to registration", "الذهاب إلى التسجيل"), step: tx("Which race are you doing? Pick one. You enter and pay for the race itself on the KAUST Triathlon website, as the last step.", "في أي سباق المشاركة؟ يُختار سباق واحد. التسجيل في السباق نفسه ودفع رسومه يكون عبر موقع ترايثلون كاوست، وهي الخطوة الأخيرة."),
    racesK: tx("Races", "السباقات"), racesV: tx("Olympic {0} · Sprint {1} · Future Champs {2}", "الأولمبي {0} · السريع {1} · أبطال المستقبل {2}"), feesK: tx("Race entry", "رسوم السباق"), feesV: tx("Individual {0} · Relay team {1} · Future Champs {2}", "فردي {0} · فريق تتابع {1} · أبطال المستقبل {2}"),
    closesK: tx("Registration closes", "يغلق التسجيل"), closesV: tx("Wed 2 Dec · 11:50 PM", "الأربعاء 2 ديسمبر · 11:50\u00a0م"), gateK: tx("Gate pass", "تصريح الدخول"), gateV: tx("Not living at KAUST? After you register, apply for your gate pass with the link the organisers send you. Without it you cannot enter KAUST.", "للقادمين من خارج كاوست: بعد التسجيل، يُطلب تصريح الدخول عبر الرابط الذي يرسله المنظمون. لا يمكن دخول كاوست دونه."),
    regLink: tx("Registration website", "موقع التسجيل"),
    // where the bikes are collected, and when (the booking app's ktBikeK, ktBikeV; the user, 2026-11-22: "mention that bikes
    // are gonna be collected from sharafeyah branch on thursday working hours")
    bikeK: tx("Bike collection", "استلام الدراجة"), bikeV: tx("Sharafeyah branch · Thursday 3 Dec, during working hours", "فرع الشرفية · الخميس 3 ديسمبر، خلال ساعات العمل"),
  };
  const ktReport = `${ktWords.report} ${clock(KTRI_REPORT)}`;
  // The Tee Painting Workshop (2026-11-23; lib/paint.ts): what it is, a row of its Details
  const tpWords = { whatK: tx("What", "ماذا"), whatV: tx("Paint and colour your own MicroMobility T-shirt", "الرسم والتلوين على تيشيرت مايكروموبيليتي الخاص بك") };
  // The Saturday ride's sunrise over the Corniche that day, in the page's clock (lib/kind-theme.ts), and its two routes'
  // words; null on any other kind.
  const sunrise = (s: RideSession) => (s.kind === "saturday" ? ((v) => (v ? clock(v) : null))(sunriseHhmm(s.date)) : null);
  const routeOf = (s: RideSession) => (s.kind === "saturday" && !s.newRoute // a date on a new route names no usual turn (lib/new-route.ts)
    ? { beg: fillAt(kmWord, kmText(s.groupKm?.beg ?? 20)), int: fillAt(kmWord, kmText(s.groupKm?.int ?? 40)), start: venueWords.meetingPoint, begPlace: venueWords.venueJyc, intPlace: kw.intPlace }
    : null);
  // the booking steps on a date (BookingFlow): this page again, on that event's card and that date
  const flowHref = (s: RideSession) => localHref(`/experiences?ev=${EVENT_OF[s.kind]}&session=${encodeURIComponent(s.id)}`, locale);
  // Who a ride suits (the booking app's _lvl*, 2026-12-21): its words, said on a date's card and in its Details
  const lvlW: LvlWords = {
    tiers: { first: tx("First-timers", "أول مشاركة"), beg: tx("Beginners", "المبتدئين"), int: tx("Intermediates", "المتوسطين"), adv: tx("Advanced", "المتقدمين"), exp: tx("Experts", "أصحاب الخبرة") },
    diff: ["", tx("Easy", "سهلة"), tx("Moderate", "متوسطة"), tx("Challenging", "فيها تحدٍّ"), tx("Hard", "صعبة"), tx("Very hard", "صعبة جدًا")],
    range: tx("{0} to {1}", "من {0} إلى {1}"), pace: tx("About {0} km/h", "نحو {0} كم/س"),
    suits: tx("Suitable for", "مناسبة لـ"), difficulty: tx("Difficulty", "الصعوبة"), paceK: tx("Pace", "السرعة"), note: tx("Good to know", "معلومة مهمة"),
    intl: locale === "en" ? "en-GB" : intlOf(locale), ar: locale === "ar",
  };
  // More about a ride (the booking app's _more, 2026-12-21): its distance with the elevation gain, the ride time, what to
  // bring, the meeting point's note and what is important, in its Details alone (never a line on its card)
  const moreW: MoreWords = {
    km: kmWord, elevGain: tx("{0} m elevation gain", "ارتفاع تراكمي {0} م"), elevK: tx("Elevation gain", "الارتفاع التراكمي"), metres: tx("{0} m", "{0} م"),
    timeK: tx("Ride time", "مدة الجولة"), hour1: tx("About 1 hour", "ساعة واحدة تقريبًا"), hours: tx("About {0} hours", "{0} ساعة تقريبًا"),
    // Arabic's own forms for two hours and a whole 3 to 10
    ...(locale === "ar" ? { hour2: "ساعتان تقريبًا", hoursFew: "{0} ساعات تقريبًا" } : {}),
    bring: tx("What to bring", "ماذا تحضر"), important: tx("Important", "مهم"), ar: locale === "ar",
  };
  const lvlGroupNames = { beg: tx("Beginners’ group", "مجموعة المبتدئين"), int: tx("Intermediates’ group", "مجموعة المتوسطين"), f60: tx("Avg 28 km/h", "متوسط 28 كم/س"), f80: tx("Avg 32 km/h", "متوسط 32 كم/س") };
  const toStep = (s: RideSession): StepSession => {
    const seatPrice = s.kind === "event" && s.price != null ? sar(s.price) : null;
    const sr = sunrise(s), route = routeOf(s);
    // when bikes go out and the price from, under the time, as the booking app's session card says them
    const collect = s.collect ? fillAt(tx("Collect bikes from {0}", "استلام الدراجات من {0}"), clock(s.collect)) : null;
    const from = !s.free && rentsBikes(s.kind) ? fromPrice(s) : null;
    // a breakfast spot for community members only (bike_slots._bfm; the booking app's _bfOff, 2026-11-13) is told to a
    // member alone: no stop and no "announced at" line for anyone else; the meeting point shows as it did
    // A Saturday ride's is for the riders who rode (2026-12-11): told on the ticket after the check-in, never here.
    const bfOff = (!!s.bfMembers && !member) || s.kind === "saturday";
    const held = bfOff ? null : heldWhen(s);
    const place = meetHeld(s) ? { name: venueWords.meetingPoint, map: null } : infoPlace(s, venueWords, directions);
    // what the visitor already holds on it (lib/held.ts): Booked, On the waitlist or Reserved, null when nothing
    const own = heldState(mine.get(s.id) ?? [], s);
    // members book first while it lasts (2026-11-18): when everyone may, as the booking app's _mfWhen says it
    const mfMs = s.fbk ? 0 : mfAt(s, drawn.getTime());
    const mfLine = mfMs ? fillAt(mfW.everyone, revealWhen(s.publicAt, locale, now.slice(0, 10), nearWords)) : "";
    // the booking window's opening while it is ahead, and Remind me when booking opens for this visitor (2026-11-19)
    const winMs = !s.fbk && window && notOpenYet(s.date, window, now, s.kind) ? opensAt(s.date, window) : null;
    const ormMs = remindable({ ...s, held: own }, { member, petromin, vlap: vlBook, satLink }) ? remindAt({ opensAt: winMs, mf: mfMs ? { at: mfMs, held: !member } : null }, drawn.getTime()) : 0;
    return {
      // the booking app's session card: "Sunday · 26 Sept", the year said only when it is not this one (the owner's
      // pick 7, 2026-11-13: every date listed is still ahead), and its times in the rider's clock
      id: s.id, kind: s.kind, day: fmtDayNoYear(s.date, locale, now.slice(0, 10)),
      // its day as stored (YYYY-MM-DD), which the date step's calendar puts it on (lib/reserve-calendar.ts)
      date: s.date,
      // today or tomorrow said in words, as the booking app's session card does (_dayWord)
      near: ((w) => (w === "today" ? tx("Today", "اليوم") : w === "tomorrow" ? tx("Tomorrow", "غدًا") : null))(dayWord(s.date, now.slice(0, 10))),
      name: sessionName(s, kindName, enName, L !== "en", L === "ar"),
      // a session with a start time alone (the DEFE 5KM Run) says it once: b is ""
      // (the AlUla Trail Race Trip says its stay in place of a time of day: "Check-in 21 Jan · Check-out 23 Jan", 2026-12-28)
      when: s.stay ? { gather: false, a: staySaid(s.stay), b: "" } : s.times ? { gather: s.gather && !oneTime(s.times), a: clock(s.times[0]), b: oneTime(s.times) ? "" : clock(s.times[1]) } : null,
      // a run and Victory Lap have no bikes, so never the bike prices
      // (nor the pool, the workshop or an event: "Per bike" prices only where bikes are rented, 2026-10-18)
      // (the Blood Donation event, free as it is, never says so: no price and no free word, as the booking app)
      members: s.members, free: s.free && s.kind !== "blood" && s.kind !== "t100r" && s.kind !== "fri", full: s.full || !!s.wait, paid: !s.free && rentsBikes(s.kind), noCarbon: s.noCarbon, closedTypes: s.closedTypes ?? [],
      // a Saturday ride booked with a ride code: anyone with a code, member or not, books it on its own page
      ...(satLink && s.kind === "saturday" ? { members: false, satLink: `/saturday?lang=${locale}` } : {}),
      // a kind booked on this site: its booking steps on this date (BookingFlow), in place of the booking app
      ...(HERE.has(s.kind) && !(satLink && s.kind === "saturday") ? { here: flowHref(s) } : {}),
      // the DEFE 5KM Run's own card (the booking app's _defeSessCard): the logo, its name, when, how far and
      // where, and the cause along the foot
      ...(s.kind === "defe5k" ? { defe: { meta: [s.times ? clock(s.times[0]) : "", fillAt(kmWord, 5), place.name].filter(Boolean), cause: defeWords.cause } } : {}),
      // yoga's own card (the booking app's _ygSessCard, 2026-11-12): its start and end, how long, where, and who leads it
      ...(s.kind === "yoga" ? { yoga: { meta: [s.times ? (oneTime(s.times) ? clock(s.times[0]) : clockSpan(clock(s.times[0]), clock(s.times[1]))) : "", yogaLength(s.times, ygWords.min), place.name].filter(Boolean), with: ygWords.with } } : {}),
      // the Farm House Night's own card (the booking app's _fhSessCard, 2026-11-13): arrival and dinner, where, and who it is
      // for along the foot; and the words its two times are said with wherever its time shows
      ...(s.kind === "farm" ? { farm: { meta: [timesText(s.times, true, clock, { gather: fw.arrive, start: fw.dinner }), place.name].filter(Boolean), line: fw.line, arrive: fw.arrive, dinner: fw.dinner } } : {}),
      // the KAUST Triathlon's own card (the booking app's _ktSessCard, 2026-11-22): its name as the poster sets it, SWIM · BIKE ·
      // RUN, when to report and where, and what a tap does along the foot; anyone but a member is sent to the race's
      // registration website on the last step, in place of the hand-over (the booking app's _ktGate)
      ...(s.kind === "ktri" ? { ktri: { title: ktriTitle(sessionName(s, kindName, enName, L !== "en", L === "ar")), sbr: ktWords.sbr, meta: [ktReport, place.name].filter(Boolean), bike: { k: ktWords.bikeK, v: ktWords.bikeV }, foot: ktriOut(s, member) ? ktWords.cardReg : ktWords.cardMem, step: ktWords.step,
        out: ktriOut(s, member) ? { url: KTRI_REG_URL, msg: ktWords.outMsg, btn: ktWords.outBtn } : null } } : {}),
      // the Tee Painting Workshop's own card (2026-11-23): its start and end and where, and its price along the foot
      ...(s.kind === "paint" ? { paint: { meta: [s.times ? (oneTime(s.times) ? clock(s.times[0]) : clockSpan(clock(s.times[0]), clock(s.times[1]))) : "", place.name].filter(Boolean), price: athletePrice(s) } } : {}),
      // a featured date (the booking app's _featCardHtml, 2026-11-13): its day as its Featured card's tile, and how long
      // yoga runs, which that card says after its time
      ...(s.featured ? { feat: { ...fmtDayTile(s.date, locale), len: s.kind === "yoga" ? yogaLength(s.times, ygWords.min) || null : null } } : {}),
      // the visitor's own place on the date, said where its places would be; absent when they hold none
      ...(own ? { held: own } : {}),
      // closed as Full, no waitlist: where to go next, under its time; absent on a date that may be booked
      ...(s.fbk ? { fbk: fbkLine(s) } : {}),
      // staff say few spots are left: said where its places would be, on its card and its Featured card
      ...(s.few ? { few: true } : {}),
      // members book first: a member's mark, or the date held from anyone else, until everyone may book it
      ...(mfMs ? { mf: { at: mfMs, held: !member, everyone: mfLine } } : {}),
      // a copy kept at the edge from before these fields existed reads as an event without them
      event: s.kind === "event", description: s.kind === "event" ? s.description ?? null : null,
      seatPrice, seats: s.kind === "event" && s.seats != null ? fmtNum(s.seats, locale) : null,
      // Victory Lap's payment, as the booking app's review step says it under the price (2026-10-23); Arena Heros':
      // announced later (the owner, 2026-10-28), unless staff wrote how (sessions.vl.pay)
      // (none on the Tee Painting Workshop, whose payment is announced later: its price alone, 2026-11-23)
      // a Victory Lap date paid on the organiser's website (lib/vlap.ts vlKamin, 2026-12-28) says no price: to those who may
      // book it, that registration and payment are completed there, as the last step (the booking app's vkPay)
      ...(vlKamin(s) ? (vlBook ? { payNote: vlPayLine(vlConfig(s.vl), locale, tx("Registration and payment are completed on Kamin Sports’ website, as the last step.", "التسجيل والدفع يتمّان في موقع كامن سبورتس، كخطوة أخيرة.")) } : {})
      : athletePrice(s) && s.kind !== "paint" && s.kind !== "alula" ? { payNote: s.kind === "arena" || s.kind === "ktbus"
        ? s.kind === "ktbus" ? tx("Pay by bank transfer after booking and upload the receipt. Your QR code and number appear once your payment is confirmed.", "الدفع بتحويل بنكي بعد الحجز مع رفع الإيصال. يظهر رمز QR ورقمك بعد تأكيد الدفع.")
        : ahPayLine(ahConfig(s.vl), locale, tx("Pay by bank transfer after booking and upload the receipt. Your QR code and number appear once your payment is confirmed.", "الدفع بتحويل بنكي بعد الحجز مع رفع الإيصال. يظهر رمز QR ورقمك بعد تأكيد الدفع."))
        : vlPayLine(vlConfig(s.vl), locale, tx("Once booked, tell us whether you already have a ticket or buy one by bank transfer.", "بعد الحجز نسأل عن التذكرة: إن لم تكن لديك واحدة، يمكنك شراؤها بتحويل بنكي.")) } : {}),
      route: routeNameOf(routes, s.routeSlug),
      routeKm: kmOf(s),
      // men only, women only or mixed (the owner, 2026-10-27): its chip, and the refusal a signed-in account of the
      // other gender (or with none on file) reads in place of the button; a visitor who is not signed in keeps the
      // button, and the booking app signs them in and judges the booking (the owner, 2026-10-28)
      sg: genderChip(s, sgWords),
      refusal: genderBlock(s, gv, sgWords),
      // the Saturday ride's (and Run for Her's) breakfast stop, by its Arabic name on the Arabic page when it has one
      breakfast: bfOff ? null : infoBreakfast(s, locale),
      reveal: held ? fillAt(tx("Breakfast spot: announced {0}", "موقع الإفطار: يُعلَن عنه {0}"), held) : null,
      left: s.left ?? null,
      meta: [s.newRoute ? newRouteWords(locale).mark : null, collect, from, sr && fillAt(kw.sunriseAt, sr)].filter((x): x is string => !!x),
      // within a day of opening, a countdown to the real window that the browser keeps up to date each minute (opensAt);
      // never on a date closed as fully booked, which no window opens
      opens: !s.fbk && window && notOpenYet(s.date, window, now, s.kind) ? opensText(s.date, window, locale, tx, drawn.getTime()) : null,
      opensAt: winMs,
      // Remind me when booking opens: when it opens for this visitor and the pop-up's words for it
      ...(ormMs ? { orm: { at: ormMs, when: remindWhen(ormMs, locale) } } : {}),
      // its Details: staff's own line for the date shows under the text, except on an event, whose
      // description is the text
      ...((v) => (v ? { level: v } : {}))(s.lvl ? lvlView(s.kind, s.lvl, lvlW, lvlGroupNames) : null),
      info: {
        text: s.newRoute ? xpFill(newRouteWords(locale).body, { start: s.times?.[1] ?? null, end: null, gather: s.times?.[0] }, locale) : dateText(s, dateTexts, infoTimes(s, clock)), extra: s.kind === "event" ? null : s.description ?? null,
        // a session for one gender open to everyone: its chip says who, never "Everyone" beside it
        who: s.gender && !s.members ? "" : infoWho(s, whoWords), price: s.kind === "t100r" || s.kind === "fri" ? null : infoPrice(s, { free: S(d.free), seat: seatPrice && fill(S(d.perSeat), { price: seatPrice }), from, athlete: athletePrice(s) }),
        collect, place: place.name, map: place.map,
        ...((n) => (n.length ? { jcc: n } : {}))(jccNumbers(s, locale)), // the circuit's Lost and Found and Ambulance (2026-12-31)
        // the Saturday ride: when the sun rises, after when it is, and its two routes drawn above the facts
        ...(sr ? { sunrise: sr } : {}), ...(route ? { route } : {}),
        ...((m) => ({ distance: m.distance, ...(m.meet ? { meetNote: m.meet } : {}), ...(m.facts.length ? { trip: m.facts } : {}), ...(m.after.length ? { after: m.after } : {}) }))(
          moreView(s.more ?? null, { groups: s.kind === "saturday" || (s.kind === "fri" && !s.one), km: s.kmAll ?? null, distance: infoDistance(s.kind, kmWord, s.friGroupKm) }, moreW)),
        places: infoPlaces(s, { waitlist: waitWord, left1, leftN, fbk: fbkWord, few: fewWord }),
        ...((v) => (v ? { races: v.races, divs: v.divs } : {}))(infoVl(s, vlWords)),
        ...((v) => (v ? { races: v.races, divs: v.divs, guide: v.guide, format: ahFormat, whenNote: ahWhen, link: { label: tx("Race details", "تفاصيل السباق"), text: tx("The workout and standards, from the organisers", "التمارين والمعايير من المنظمين"), url: AH_INFO_URL } } : {}))(infoArena(s, ahWords)),
        // the DEFE 5KM Run: when the kits go out, and where the race itself is entered (the booking app's _infoFacts)
        ...(s.kind === "defe5k" ? { kit: { label: defeWords.kitLabel, text: defeWords.kit }, race: { label: defeWords.regLabel, link: defeWords.regLink, url: DEFE_RACE_URL } } : {}),
        // the Riyadh Marathon Build Up Race: its distance (above), the bib and the kit, the race and where the race itself is
        // entered, in that order (the booking app's _infoFacts, 2026-12-24)
        ...(s.kind === "rm10k" ? { more: [{ k: buWords.kitLabel, v: buWords.kit }, { k: buWords.raceLabel, v: buWords.race }], race: { label: defeWords.regLabel, link: buWords.regLink, url: BU_RACE_URL } } : {}),
        // yoga: who leads it, how long, the level and what to bring, after where (the booking app's _infoFacts)
        ...(s.kind === "yoga" ? { more: yogaKnow(ygWords, yogaLength(s.times, ygWords.min)).filter(([k]) => !(s.lvl && k === ygWords.levelK)).map(([k, v]) => ({ k, v })) } : {}), // staff's own level replaces yoga's fixed one (2026-12-21)
        // the Tee Painting Workshop: what it is, after where (2026-11-23)
        ...(s.kind === "paint" ? { more: paintKnow(tpWords).map(([k, v]) => ({ k, v })) } : {}),
        // the KAUST Triathlon: when to report, the races and their starts, the entry fees, when entries close, the race's
        // registration website and the gate pass (the booking app's _infoFacts, 2026-11-22)
        ...(s.kind === "ktri" ? {
          more: [
            { k: ktWords.report, v: clock(KTRI_REPORT) },
            { k: ktWords.bikeK, v: ktWords.bikeV },
            { k: ktWords.racesK, v: fillAt(ktWords.racesV, clock(KTRI_RACES[0].start), clock(KTRI_RACES[1].start), clock(KTRI_RACES[4].start)) },
            { k: ktWords.feesK, v: fillAt(ktWords.feesV, sar(KTRI_RACES[0].fee), sar(KTRI_RACES[2].fee), sar(KTRI_RACES[4].fee)) },
            { k: ktWords.closesK, v: ktWords.closesV },
            { k: ktWords.gateK, v: ktWords.gateV },
          ],
          race: { label: defeWords.regLabel, link: ktWords.regLink, url: KTRI_REG_URL },
        } : {}),
        // the venue's Instagram, a row after where it is (the booking app's _infoFacts, 2026-11-13): the Farm House Night's
        // @thefarmhouse.jed, whose Details a member alone reads
        ...(s.ig ? { ig: { label: tx("Instagram", "إنستغرام"), handle: s.ig, url: igUrl(s.ig) } } : {}),
        // members book first, and when everyone may: a row after the places, for every visitor (the booking app's _infoFacts)
        ...(mfMs ? { mf: { label: mfW.status, text: mfLine } } : {}),
      },
    };
  };
  // The booking app's events (lib/event-info.ts eventCards): the circuit and the community rides
  // always, the others while they have dates - Petromin Days (the owner, 2026-10-12) first, and only
  // to a Petromin tag holder, then Run for Her, as on the booking app's landing.
  // Victory Lap's card (the owner picked D for the booking app, 2026-10-17): under its line, its soonest
  // date ("26 Oct"), when the doors open and JCC, as the booking app's _vlCardHtml says them.
  const vlLine = (s: RideSession | undefined): string[] => {
    if (!s) return [];
    let day = s.date;
    try { day = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${s.date}T12:00:00Z`)); } catch { /* the date as stored */ }
    return [day, s.times ? clock(s.times[0]) : "", tx("JCC", "حلبة الكورنيش")].filter(Boolean);
  };
  // Arena Heros' card (2026-10-28; the organisers' poster on it since 2026-10-29, as the booking app's): its name
  // under the logo, then its soonest date, its hours and where, then its line - never the price.
  const ahLine = (s: RideSession | undefined): string[] => {
    if (!s) return [];
    const [day] = vlLine(s);
    const place = infoPlace(s, venueWords, directions).name;
    return [day, s.times ? (oneTime(s.times) ? clock(s.times[0]) : clockSpan(clock(s.times[0]), clock(s.times[1]))) : "", place].filter(Boolean);
  };
  // The Blood Donation event's card (2026-11-03, the booking app's _bldCardWrap, _bldWhenTxt): the hosts' plate, its name, its
  // day, hours and venue, its tagline and the four short rules, and what its About opens, the hospital's poster in Arabic
  // and English with the PDF the booking app holds. Asked for only when it has a date, so a page without one holds none of it.
  const bloodCard = (s: RideSession | undefined): Partial<StepEvent> => {
    const b = bloodWords(tx);
    let day = s?.date ?? "";
    try { day = dayText(new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${s?.date}T12:00:00Z`)), locale); } catch { /* the date as stored */ }
    return {
      title: b.name,
      line: s ? [day, s.times ? (oneTime(s.times) ? clock(s.times[0]) : clockSpan(clock(s.times[0]), clock(s.times[1]))) : "", infoPlace(s, venueWords, directions).name].filter(Boolean) : [],
      blood: {
        plate: { src: bloodPlate(locale), alt: b.plateAlt, ...BLOOD_PLATE_SIZE }, picture: BLOOD_CARD, types: b.types, line: b.typesLine, cause: b.cause, rules: b.rules,
        info: { title: b.infoTitle, language: b.language, pdf: { label: b.infoPdf, url: `${new URL(BOOKING_URL).origin}/assets/blood-donation-poster.pdf` }, poster: bloodPoster },
      },
    };
  };
  const ev: Sec = e; // the cards' texts by prefix: the Blood Donation event has no fields here, and its card brings its own
  // each card with the dates it lists (Experiences > Dates: how many per event)
  // (and every date on its books, onBooks, for the Experiences card's marks)
  // (a featured date past that many stays: it leads its event's dates and has its card above, however far ahead)
  const kept = Math.max(1, N(d.count));
  const cards = eventCards(all, { member, petromin }).map(({ card, sessions }) => ({ card, sessions: [...sessions.slice(0, kept), ...sessions.slice(kept).filter((s) => s.featured)], onBooks: sessions }));
  const events: StepEvent[] = cards.map(({ card: { key, p }, sessions, onBooks }) => ({
    key, title: S(ev[`${p}Title`]), meta: S(ev[`${p}Meta`]), logo: S(ev[`${p}Logo`]), note: fill(S(ev[`${p}Note`]), caps), about: S(ev[`${p}About`]),
    sessions: sessions.map(toStep),
    // the Experiences card: a mark for each kind it has a date for (every one on its books, not only those it lists),
    // named for a screen reader by the kinds' names
    ...(key === "community" ? ((m) => (m.length ? { marks: { kinds: m, label: m.map((k) => kindName[k as RideKind]).join(" · ") } } : {}))(kindMarks(onBooks)) : {}),
    // (their soonest date that may be booked: never one closed as fully booked, the booking app's _vlSoon and _bldSess)
    ...(key === "vlap" ? { line: vlLine(nextOpen(onBooks)) } : key === "arena" ? { line: ahLine(nextOpen(onBooks)), name: kindName.arena, must: tx("You must have a partner to take part. There are no individual entries.", "لا بد من شريك للمشاركة. لا يوجد تسجيل فردي.") } : key === "blood" ? bloodCard(nextOpen(onBooks)) : {}),
  }));
  const text: StepText = {
    steps: [S(st.stepEvent), S(st.stepDate), S(st.stepBook)], eventTitle: S(st.eventTitle), dateTitle: S(st.dateTitle), bookTitle: S(st.bookTitle),
    cont: S(st.continue), waitlist: S(d.waitlist), back: S(st.back), noDates: S(st.noDates), handoff: S(st.handoff),
    members: S(d.members), free: S(d.free), full: S(d.full), gather: S(d.gather), start: S(d.start), membersNote: S(d.membersNote), clubLink: S(d.clubLink),
    // a date without a bike says booking, participants and sessions (2026-10-18)
    bookTitleNb: tx("Your booking", "حجزك"),
    handoffNb: S(st.handoff) ? tx("The booking app opens on this date: sign in, add the participants and confirm.", "يفتح تطبيق الحجز على هذا الموعد: تسجيل الدخول ثم إضافة المشاركين ثم التأكيد.") : "",
    membersNoteNb: tx("Sessions marked Members are for Club members.", "الفعاليات المعلَّمة «للأعضاء» مخصصة لأعضاء النادي."),
    available: tx("Available", "متاح"), waitlisted: waitWord, left1, leftN,
    // the booking app's featTitle and featRest (2026-11-13)
    featured: tx("Featured", "مميّزة"), upcoming: tx("Upcoming", "المواعيد القادمة"),
    // a date the visitor holds: the booking app's tkStBooked, wlOnList and statusReserved (KindTheme.words.ts)
    held: kw.held,
    fbk: fbkWord, few: fewWord, mf: { mark: mfW.mark, status: mfW.status },
    pricesTitle: S(c.prices.title), pricesText: S(c.prices.text), codeNote: S(c.prices.codeNote),
    everyone: S(d.everyone), perSeat: S(d.perSeat), seats: S(d.seats), route: tx("Route", "المسار"),
    breakfastAt: tx("Breakfast at {0}", "الإفطار في {0}"),
    opensIn: opensInWords(tx),
    info: {
      about: tx("About this event", "عن هذه الفعالية"), details: tx("Details", "التفاصيل"),
      bookEvent: tx("Book this event", "حجز هذه الفعالية"), chooseDate: tx("Choose this date", "اختيار هذا الموعد"),
      who: tx("Who", "لمن"), price: tx("Price", "السعر"), when: tx("When", "الموعد"), next: tx("Next date", "الموعد القادم"),
      where: tx("Where", "المكان"), map: tx("Map", "الخريطة"), distance: tx("Distance", "المسافة"), places: tx("Places", "الأماكن"),
      races: tx("Races", "السباقات"), divs: tx("Divisions", "الفئات"), format: tx("Format", "النظام"),
      after: tx("After", "بعدها"), whoMembers: whoWords.members, close: tx("Close", "إغلاق"),
      aboutShort: kw.about, seeDates: kw.seeDates, sunrise: kw.sunrise,
    },
    // the kind switch over a list of two kinds or more: its name, All, and each kind by its short name, else its own
    // (the kinds on the page's dates alone: the Blood Donation event's name never reaches the browser without its date)
    kinds: { show: kw.show, all: kw.all, names: Object.fromEntries([...new Set(all.map((s) => s.kind))].map((k) => [k, (kw.kinds as Record<string, string>)[k] ?? kindName[k]])) },
    chooseDate: kw.chooseDate,
    // the date step's List / Calendar switch and the month's arrows: the booking app's shGrpView, calViewList, calViewCal,
    // calPrev and calNext (KindTheme.words.ts)
    cal: kw.cal,
    // Remind me when booking opens (2026-11-19): the bell's and its pop-up's words, the booking app's own
    remind: remindWords(locale),
  };

  // ── The booking steps (BookingFlow), when the address names an event card and a date booked on this site ──
  // (?ev=&session=; Experiences' last step and the sign-in come back here). The card's dates as the steps read them: each
  // one that is booked here, or still handed to the booking app on its card and date.
  const flowEv = ID(q.ev), flowSess = ID(q.session);
  const flowCard = flowEv ? cards.find((x) => x.card.key === flowEv) : undefined;
  const toBook = (s: RideSession): BookSession => {
    const step = toStep(s);
    const community = s.kind !== "jcc" && s.kind !== "snd96";
    const places = (s.approval ? s.spots || s.capacity : s.capacity) || 12;
    const mfMs = s.fbk ? 0 : mfAt(s, drawn.getTime());
    return {
      id: s.id, date: s.date, kind: s.kind, name: s.kind === "jcc" ? "" : step.name, full: s.full, community, members: s.members, free: s.free, approval: !!s.approval,
      // the Tee Painting Workshop's place is priced as a seat (2026-11-23): its own price, one per account
      seat: s.kind === "event" || s.kind === "paint" ? s.price ?? 0 : null, capacity: places, left: s.left ?? null, wlCap: s.wlCap ?? null,
      // the Saturday ride's groups' distances, and the Friday Ride's two options' (2026-12-20); a one-ride Friday date has none (2026-12-21)
      km: { ...(s.groupKm ?? { beg: 20, int: 40 }), ...s.friGroupKm }, ...(s.lvl ? { lvl: s.lvl } : {}), ...(s.one ? { one: true as const } : {}), addons: s.addons ?? [], meetUrl: s.meetUrl ?? null, location: s.location ?? null, routeSlug: s.routeSlug,
      day: fmtDayDate(s.date, locale), near: step.near,
      time: s.stay ? staySaid(s.stay) : s.times ? timesText(s.times, s.gather, clock, s.kind === "farm" ? { gather: fw.arrive, start: fw.dinner } : { gather: S(d.gather), start: S(d.start) }) : "",
      collect: s.collect ? fillAt(tx("Collect bikes from {0}", "استلام الدراجات من {0}"), clock(s.collect)) : null,
      ...(step.satLink ? { members: false, satLink: step.satLink } : {}),
      opens: step.opens ?? (mfMs && !member ? step.mf?.everyone ?? null : null),
      ...(mfMs ? { mf: { held: !member && !step.opens, label: member ? mfW.mark : mfW.status, everyone: step.mf?.everyone ?? "" } } : {}),
      ...(s.few ? { few: true as const } : {}),
      description: s.kind === "event" ? s.description ?? null : null,
      ...(s.wait ? { wait: true as const } : {}),
      gender: s.gender ?? null, closedTypes: s.closedTypes ?? [], fbk: !!s.fbk,
      ...(s.askShirt ? { askShirt: true as const } : {}),
      ...(s.newRoute ? { newRoute: newRouteFor(s, content, locale) ?? true } : {}),
      ...(HERE.has(s.kind) ? {} : { handoff: bookingAt(book, EVENT_OF[s.kind], s.id) }),
      // the Triathlon Youth Session's fares said crossed out, free (lib/tyouth.ts)
      ...(s.kind === "tyouth" ? { struckFree: tyouthFree(tx) } : {}),
    };
  };
  // a card kept with no dates (jcc, community: `always`) shows the page itself, never steps with no date to sign up for
  const flowEvents: FlowEvent[] = flowCard && flowCard.onBooks.length > 0 && (!flowSess || flowCard.onBooks.some((x) => x.id === flowSess)) ? [{
    key: flowCard.card.key, title: S(ev[`${flowCard.card.p}Title`]) || (flowCard.card.key === "blood" ? bloodName(tx) : ""), meta: S(ev[`${flowCard.card.p}Meta`]),
    logo: S(ev[`${flowCard.card.p}Logo`]), note: fill(S(ev[`${flowCard.card.p}Note`]), caps), sessions: flowCard.onBooks.map(toBook),
  }] : [];
  const flowOn = flowEvents.length > 0;
  const flowItems = flowOn ? await bookingAddonItems(flowCard!.onBooks.filter((x) => !x.free && HERE.has(x.kind)).flatMap((x) => x.addons ?? [])) : [];
  // the places left of each bike type, on the date asked for and the next few that cap types: a full one says Waitlist
  // and its rider waits for it (the booking app, 2026-12-15); the database decides the rest
  if (flowOn) {
    const capped = flowCard!.onBooks.filter((x) => x.typePlaces && HERE.has(x.kind));
    const ask = [...capped.filter((x) => x.id === flowSess), ...capped.filter((x) => x.id !== flowSess)].slice(0, 4);
    const left = await Promise.all(ask.map((x) => typesLeft(x)));
    const byId = new Map(ask.map((x, i) => [x.id, left[i]]));
    flowEvents[0].sessions = flowEvents[0].sessions.map((x) => (Object.keys(byId.get(x.id) ?? {}).length ? { ...x, typeLeft: byId.get(x.id) } : x));
  }

  const good = list(c.good.items).filter((g) => S(g.title));
  const learn = learnTeaser(c.learn); // Learn to ride: the lessons sign-up, while staff offer lessons
  const whatsapp = S(site.social.whatsapp);

  return (
    <PageShell locale={locale} site={site} hours={<StoreHours site={site} />} preview={previewing} hidden={hidden} plain>
      <div className="xp">
        {bookStopOn(biz.bookStop, drawn.getTime()) && <BookStopNote stop={biz.bookStop} locale={locale} />}
        {flowOn ? (
          // the booking steps on the date picked (BookingFlow), in place of the hero and the steps
          <div className="xp-wrap xq-flow">
            <section className="xp-sec" id="book">
              <BookingFlow locale={locale} words={flowWords(locale)} events={flowEvents} prices={priceMap(rides?.prices ?? [])} maxPrices={fares.max} jccCap={biz.jccAccountCap} seatMax={biz.eventSeatMax}
                items={flowItems} start={{ ev: flowEv, session: flowSess }}
                text={{ eventTitle: S(st.eventTitle), dateTitle: S(st.dateTitle), noDates: S(st.noDates), membersNote: S(d.membersNote), clubLink: S(d.clubLink), gather: S(d.gather), start: S(d.start) }}
                links={{
                  apply: localHref("/community/registration", locale), applied: appliedWords(locale), account: localHref("/bookings", locale), club: hidden.includes("club") ? "" : localHref("/club", locale),
                  signup: localHref(`/signup?next=${encodeURIComponent(flowHref(flowCard!.onBooks.find((x) => x.id === flowSess) ?? flowCard!.onBooks[0]))}`, locale),
                  place: directions || null, fix: FIX_PAGES,
                }}
                today={now.slice(0, 10)} now={drawn.getTime()}
                typeNames={Object.fromEntries(Object.entries(TYPE_NAME).map(([k, v]) => [k, tx(v.en, v.ar)]))}
                routes={{}} exit={localHref("/experiences", locale)} />
            </section>
          </div>
        ) : (<>
        <section className="xp-hero" style={{ backgroundImage: `linear-gradient(to top,rgba(0,0,0,.82),rgba(0,0,0,.25) 46%,rgba(0,0,0,.12) 70%),url('${bg(S(c.hero.image))}')` }}>
          <p className="xp-eyebrow">{S(c.hero.eyebrow)}</p>
          <h1>{S(c.hero.title)}</h1>
          <p className="xp-hero-text">{S(c.hero.text)}</p>
          <RiderScore score={score} locale={locale} className="xp-score-hero" />
          <div className="xp-btns">
            <a className="xp-btn" href="#book">{S(c.hero.bookBtn)} <ArrowIcon size={15} /></a>
          </div>
        </section>

        <div className="xp-wrap">
          <section className="xp-sec" id="book">
            <ExperienceSteps locale={locale} events={events} featured={featuredDates(cards)} bookHref={book} clubHref={hidden.includes("club") ? "" : localHref("/club", locale)} member={member} petromin={petromin} signedIn={signedIn} text={text}
              prices={prices.map((p) => ({ type: p.type, label: TYPE_NAME[p.type] ? tx(TYPE_NAME[p.type].en, TYPE_NAME[p.type].ar) : p.type, price: p.price > 0 ? sarRange(p.type, p.price) : S(d.free) }))} />
          </section>
        </div>
        </>)}

        <div className="xp-wrap">
          {learn && <LearnTeaser locale={locale} t={learn} place="experiences" />}

          {good.length > 0 && (
            <section className="xp-sec" aria-labelledby="xp-good-h">
              <h2 id="xp-good-h">{S(c.good.title)}</h2>
              <div className="xp-good">
                {good.map((g, i) => <div key={i}><strong>{S(g.title)}</strong>{S(g.text) && <p>{S(g.text)}</p>}</div>)}
              </div>
            </section>
          )}

          <div className="xp-btns xp-end">
            {directions && S(c.good.directions) && <a className="xp-btn line" href={directions} target="_blank" rel="noopener">{S(c.good.directions)}</a>}
            {whatsapp && <a className="xp-btn line" href={whatsapp} target="_blank" rel="noopener">{tx("WhatsApp", "واتساب")}</a>}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
