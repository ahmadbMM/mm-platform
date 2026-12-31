import { Fragment } from "react";
import { ktbOfferDate } from "@/lib/ktbus";
import { kindById, codeTagsOf } from "@/lib/tickets";
import { stayText, type Stay } from "@/lib/alula";
import { stayDay } from "@/lib/xp/session";
import { stayWords } from "@/content/alula-words";
import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { navFrom } from "@/components/site/PageShell";
import { cookies, headers } from "next/headers";
// the pop-up a paid ticket's Cancel opens (components/pay/TicketPay.tsx) is drawn by Experiences' rules (.bk-pop, .bk-btn):
// first, so the ones below keep the last word wherever they share a class (staging)
import "@/components/experiences/experiences.css";
import "@/components/xp/book-styles";
import "@/components/account/account.css";
import "@/components/account/account-menu.css";
import "@/components/booking/booking.css";
import "../account/handoff.css";
import "@/components/xp/xp.css";
import "@/components/booking/TicketXp.css";
import BookingNews from "@/components/booking/BookingNews";
import { T as BOOKING } from "@/components/experiences/Booking.text";
import { ticketPlusWords } from "@/components/booking/TicketPlus.words";
import type { TicketPlus } from "@/components/booking/TicketPlusParts";
import { xpHomeMoreWords } from "@/components/xp/XpHomeMore.words";
import TicketCard, { TicketCancelled } from "@/components/booking/TicketCard";
import TicketFold from "@/components/booking/TicketFold";
import KeepTickets from "@/components/booking/KeepTicket";
import TicketRecap, { type Recap } from "@/components/booking/TicketRecap";
import { bookDay, countLine, inDays, soonText, soonWords } from "@/components/booking/Soon.words";
import { xpWords } from "@/components/xp/xp.words";
import { TicketWake } from "@/components/booking/TicketParts";
import RateRide from "@/components/account/RateRideOnDemand";
import Qr from "@/components/booking/Qr";
import { Appointment } from "@/components/account/AccLists";
import { wsStatus } from "@/components/account/AccLists";
import { accWords } from "@/components/account/AccountMenu.words";
import { volunteerWords } from "@/components/account/Volunteer.words";
import { T as TICKET } from "@/components/booking/tickets.text";
import { T as WS_TRACK } from "@/components/workshop/WorkshopTrack.text";
import { handoffNotice, signedOutView, unreadView } from "@/components/account/gate";
import { accountSchema } from "@/content/pages/account";
import { bloodName, bloodWords, BLOOD_NAME } from "@/content/blood-words";
import { FARM_NAME, farmName } from "@/content/farm-words";
import { FRI_NAME, friName } from "@/content/fri-words";
import { TESTRIDE_NAME, testrideName } from "@/content/testride-words";
import { TYOUTH_NAME, tyouthName } from "@/content/tyouth-words";
import { T100_NAME, t100Name } from "@/content/t100-words";
import { t100TicketWords } from "@/content/t100-ticket";
import { isT100Id, isT100Relay, t100BikesOut, t100On } from "@/lib/t100";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteSchema } from "@/content/pages/site";
import LessonLinks from "@/components/learn/LessonLinks";
import { readAccount, readBookings, rpcServer } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { bloodRewards, isBloodId, rewardGood } from "@/lib/blood";
import { asLocale, resolvePage } from "@/lib/content";
import { bookingLink, localHref } from "@/lib/links";
import { isApple } from "@/lib/apple";
import { pageState } from "@/lib/page-state";
import { payReady } from "@/lib/pay/config";
import { paySettings } from "@/lib/pay/settings";
import { passkeysShown } from "@/lib/sx-B7-passkey-server";
import { kindNames, loadRides, sessionName, UNLISTED_KINDS } from "@/lib/rides";
import { isTriRelay, ktriBike, triTeamsOf } from "@/lib/ktri";
import { routeItems } from "@/lib/route-names";
import { routePageOf } from "@/lib/route-track";
import { newRouteFor } from "@/lib/new-route-server";
import { RATE_FROM, formOf, pendingRating, ratingNoBike, rideWord, unratedRides } from "@/lib/rating";
import { tmAboutOfKind } from "@/lib/testimonials";
import { isNonBike } from "@/lib/bike-kinds";
import { loadAddonItems } from "@/lib/ticket-addons";
import { BOOTH_DIR, bfForRows, bloodDone, breakfastFor, cancelledGroups, countNoun, doneToday, fmtClock, fmtDayDate, fmtDayShort, fmtDayTile, lockersOf, lockerStart, lockerText, ownCounts, ownLockersOf, placeLink, rowTime,
  bookingRef, shareLink, soonOf, dayHeads, ticketRow, type TicketRow, type TicketSession, ticketCue, ticketGroups, ticketRoute, todayCode, wholeTickets } from "@/lib/tickets";
import { heldState } from "@/lib/held";
import { stillComing } from "@/lib/still-coming";
import { mfAt, mfHeld } from "@/lib/members-first";
import { mayReturn, typeOpen, typesOut, wlNone } from "@/lib/ticket-plus";
import { typeOptions } from "@/lib/booking";
import { loadOffers, loadPlaces, waitTypes } from "@/lib/ticket-plus-server";
import { ridesForViewer } from "@/lib/rides-viewer";
import { notOpenYet, siteBookingWindow } from "@/lib/booking-window";
import { FRI_GROUP_KM } from "@/lib/fri";
import { RIDE_GROUP_KM } from "@/lib/kind-theme";
import { xpNextAfter, xpOnAgain } from "@/lib/xp/home";
import { xpShortDay } from "@/lib/xp/kind-view";
import { fill } from "@/i18n/tx";
import { xpSlug } from "@/lib/xp/kinds";
import { loadXp } from "@/lib/xp/load";
import { xpNext, type XpHeld } from "@/lib/xp/session";
import { xpOn } from "@/lib/xp/switch-server";
import { anyoneAhead, loadTicketSessions } from "@/lib/tickets-data";
import { bikeReport, bikeSwap } from "@/lib/bike-report";
import { loadBikeNames } from "@/lib/ride-record-data";
import { walletOf } from "@/lib/wallet";
import { dayClock } from "@/lib/clock";
import { riyadhClock } from "@/lib/workshop-days";
import { riyadhParts, upcomingJobs, workshopJobsOf, wsIn } from "@/lib/workshop-mine";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { phrase } from "@/i18n/tx";
import { bizOf } from "@/lib/biz";
import { asksGotBooked, careMineOf } from "@/lib/care";
import { selfCiEntry, selfCiWindow } from "@/lib/sat-selfci";
import { soonPage } from "@/lib/soon";
import EmptyState from "@/components/site/EmptyState";
import { BookingsSkeleton } from "@/components/site/Skeleton";
import AccIcon from "@/components/account/AccIcon";
import { albumsOf } from "@/lib/ride-photos";
import { safetyEntry, safetyHref } from "@/lib/safety-feedback";
import RidePhotos from "@/components/booking/RidePhotos";
import { safetyWords } from "@/components/booking/SafetyFeedback.words";
import type { VolunteerMe } from "@/components/account/VolunteerCard";
import { OURS } from "@/lib/net-words";

// micromobility.sa/bookings - every booking the rider has, in one place (the user, 2026-11-19: "make sure to have a page
// or dedicated space for purchases and workshop appointments and unified place to have all upcoming appointments for
// everything"; the booking app's Bookings tab, reached from the ticket in the header as there): what is ahead, soonest
// first - the ride and session tickets as the booking app draws them (the QR, the countdown, Still coming?, a bike
// problem, help on the ride, the wallet; changing one opens the booking app), the workshop appointments, the lockers
// taken without a booking, the volunteer shifts and the learn-to-ride lessons - then the cancelled ones, the rides to
// rate, and the rides done. Moved here from My Account (/account), which is the booking app's profile menu now.
// Under the rebuilt Experiences (the owner's picks of 2026-12-01; lib/xp/switch.ts, and exactly as before while the
// switch is off): the soonest ticket and today's stay whole and every later one is a row that opens its ticket in place
// (XA02-B, TicketFold); "In 3 days" stands beside each of those dates (XF15); the latest finished session of each kind,
// once rated, says which of the rider's own it was and offers the kind's next date (XF09, TicketRecap); and the desk is
// "the booth" (XQ03).
// Since 2026-12-25 (the owner's picks 18 to 60; TicketPlusParts.tsx) each ticket ahead also gets its `plus`: the place staff
// wrote up, the bike types a waiting rider may take, a place on offer, the next date; a cancelled booking may be brought back,
// a waitlist no place opened from stays a week, and what happened since the last look is told (BookingNews.tsx).
const S = (v: unknown) => (typeof v === "string" ? v : "");
const TYPE_NAME: Record<string, { en: string; ar: string }> = {
  Road: phrase("Road", "طريق"), Hybrid: phrase("Hybrid", "هجين"), Mountain: phrase("Mountain", "جبلي"), "Road Carbon": phrase("Road Carbon", "طريق (كربون)"),
  Kids: phrase("Kids", "أطفال"), Gravel: phrase("Gravel", "حصى"), Any: phrase("Any bike", "أي دراجة"), Own: phrase("Own bike", "دراجتي الخاصة"),
};
/** One booking among those ahead, for the soonest-first order: its day and time (HH:MM, "" when not known). */
type Ahead = { key: string; date: string; time: string; node: React.ReactNode;
  /** A bike already handed in to the workshop: before every day, under no heading (the day it was booked for has gone by). */
  first?: boolean;
  /** A ride or session ticket, as its row says it when it is not the one drawn whole (XA02-B). */
  row?: { sessionId: string; name: string; time: string; held: XpHeld; soon: string; open: boolean } };
const HELD: Record<"ok" | "wl" | "rsv", XpHeld> = { ok: "booked", wl: "waitlist", rsv: "reserved" };
const UNDATED = "9999-12-31"; // sorts after every dated one
const byWhen = (a: Ahead, b: Ahead) => Number(!!b.first) - Number(!!a.first) || a.date.localeCompare(b.date) || (a.time || "99").localeCompare(b.time || "99") || a.key.localeCompare(b.key);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMeta({ path: "/bookings", locale, title: `${accWords(locale).bookings} · ${SITE_NAME}`, noindex: true });
}

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** The page as soon as it is read, or its shape within a moment with the bookings to follow (lib/soon.ts). A browser with no
 *  account in it has nothing to wait for: its sign-in goes out whole. */
export default async function BookingsPage(props: Props) {
  const { locale } = await props.params;
  const drawn = drawBookings(props); // begun before the line below waits for anything
  drawn.catch(() => {}); // whoever waits for it answers for it
  if (!decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value)) await drawn;
  return soonPage(drawn, <BookingsSkeleton label={serverL(locale)("Loading…", "جارٍ التحميل…")} />);
}

async function drawBookings({ params, searchParams }: Props) {
  const { locale } = await params;
  const handoffState = (await searchParams).handoff;
  const tkAsked = S((await searchParams).tk); // the booking whose row opens (BookingNews' Show my ticket)
  const L = asLocale(locale);
  const tx = serverL(locale);
  const w = accWords(locale);
  const [{ content, hidden }, read] = await Promise.all([pageState("account"), readAccount()]);
  const acct = read === "unread" ? null : read;
  const site = resolvePage(siteSchema, content, L);
  const c = resolvePage(accountSchema, content, L);
  const v2 = await xpOn(content); // the rebuilt Experiences, for this request
  const app = navFrom(site).booking; // the booking app as staff set it
  const book = bookingLink(app, locale);
  const again = localHref("/bookings", locale);
  // (the header and the footer round every view are the layout's: layout.tsx)
  if (read === "unread") return unreadView(tx, again, locale);
  if (!acct) return signedOutView({ tx, locale, expired: handoffState === "expired", signin: c.signin, passkeys: passkeysShown(content),
    opens: tx("Sign in to see your bookings and tickets.", "يُرجى تسجيل الدخول لعرض الحجوزات والتذاكر.") });

  const notice = await handoffNotice({ tx, acct, state: handoffState });
  const a = { p_id: acct.id, p_token: acct.token };
  // the bookings; when they could not be read, the page says so rather than that there are none
  const booked = await readBookings(acct);
  const unread = booked === null;
  // never a booking on the Saudi Arabia T100 race while staff have it switched off (lib/t100.ts): its session is not
  // read then either (lib/rides.ts sessionRows), so nothing of it is on the page
  const t1On = t100On(content), t1Out = t100BikesOut(content);
  const rows = (booked ?? []).filter((r) => t1On || !isT100Id((r as { session_id?: unknown }).session_id));
  const tryAgain = tx("Try again", "إعادة المحاولة");
  const now = riyadhClock(new Date());
  const today = now.slice(0, 10);
  // paying online (staging, 2026-11-10): Pay now and Cancel with a refund on the tickets, where payments are open here
  const payCfg = paySettings(content);
  const payOnline = payCfg.enabled && payReady();
  const d = resolvePage(experiencesSchema, content, L).dates;
  // (the Farm House Night's name is the server's, content/farm-words.ts: on a member's own ticket)
  // the AlUla Trail Race Trip's stay, said on its ticket and its row in place of a time of day (lib/alula.ts, 2026-12-28)
  const staySaid = (s: { stay?: Stay } | undefined): string | null => (s?.stay ? stayText(s.stay, stayWords(tx), (iso) => stayDay(iso, locale)) : null);
  const names = { ...kindNames(d), petromin: tx("Petromin", "بترومين"), blood: bloodName(tx), farm: farmName(tx), fri: friName(tx), tyouth: tyouthName(tx), testride: testrideName(tx), t100r: t100Name(tx) };
  const enNames = { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), blood: BLOOD_NAME, farm: FARM_NAME, fri: FRI_NAME, tyouth: TYOUTH_NAME, testride: TESTRIDE_NAME, t100r: T100_NAME };
  const ticketText = serverLocalize(TICKET, locale);
  const typeName = (ty: string) => (TYPE_NAME[ty] ? tx(TYPE_NAME[ty].en, TYPE_NAME[ty].ar) : ty);
  const groups = ticketGroups(rows, today);
  const doneTonight = doneToday(rows, today);
  const cancelled = cancelledGroups(rows, today); // kept, said as such, until their day has gone (2026-11-10)
  // a waitlist whose night went by, for a week: said "No place opened" where the database closed it that way (_wtWeek)
  const weekAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * 864e5).toISOString().slice(0, 10);
  const waited = ticketGroups(rows.filter((r) => S((r as { session_date?: unknown }).session_date) < today), weekAgo).filter((g) => g.rows.every((r) => r.status === "waitlist" && r.wlToldAt !== undefined))
    .filter((g) => !groups.some((x) => x.key === g.key)); // an AlUla trip under way is among the tickets already (its stay, lib/tickets.ts ticketGroups)
  const donorEarlier = bloodDone(rows, today); // the Blood Donation event, over: kept while its free ride is good
  // Finished rides not rated yet, one per night: the booking app's post-ride rating. The oldest from the day it went live
  // on is the pop-up the rider cannot skip (RatingGateLoader, on every page); only rides from before that day are cards.
  const gate = pendingRating(rows, today);
  const toRate = unratedRides(rows, today).filter((r) => r.date < RATE_FROM && r.entryId !== gate?.entryId).reverse().slice(0, 5);
  // The rides done before today, newest first (the booking app's Past rides): one line each, the latest twenty.
  const doneBefore = (() => {
    const seen = new Map<string, { sessionId: string; date: string; entryId: string }>();
    for (const r of rows.map(ticketRow)) if (r && r.status === "done" && r.date < today && !seen.has(r.sessionId)) seen.set(r.sessionId, { sessionId: r.sessionId, date: r.date, entryId: r.id });
    return [...seen.values()].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 20);
  })();
  // XF09: the rider's own count needs each finished session's kind, which only the session tells for a circuit night, a
  // Saturday ride and the pool. Their ids ride along on the one sessions read below, newest first, as far as it takes
  // them: no read of its own. A finished session that is not rated yet says nothing (the rating comes first).
  const unrated = new Set(v2 ? unratedRides(rows, today).map((r) => r.sessionId) : []);
  const doneIds = v2 ? [...new Map(rows.map(ticketRow).filter((r): r is TicketRow => !!r && r.status === "done" && r.date <= today).map((r) => [r.sessionId, r.date])).entries()]
    .sort((x, y) => y[1].localeCompare(x[1])).map((x) => x[0]) : [];
  const recapMay = v2 && [...doneTonight.map((g) => g.sessionId), ...doneBefore.map((x) => x.sessionId)].some((id) => !unrated.has(id));
  // every booked session, whatever its state now (a Petromin night, one staff closed since), read with the account's token
  // so a private ride (one its tag holders alone may see) keeps its name
  const [sessions, walletRead, lockR, wsR, volR, learnR, xpRead, careMine, codeTags, rideData, albums] = await Promise.all([
    loadTicketSessions([...groups.map((g) => g.sessionId), ...doneTonight.map((g) => g.sessionId), ...donorEarlier.map((g) => g.sessionId), ...toRate.map((r) => r.sessionId),
      ...(gate ? [gate.sessionId] : []), ...cancelled.map((g) => g.sessionId), ...waited.map((g) => g.sessionId), ...doneBefore.map((x) => x.sessionId), ...doneIds], acct),
    // the wallet (rentals 20261102210000): no pay button while the database has none or cannot be read
    rpcServer<unknown>("customer_wallet", a).then((r) => (r.status === 200 ? walletOf(r.data) : null)),
    // the lockers (rentals 20261109120000): the period and number on a ticket's locker line, and the ones taken alone
    rpcServer<unknown>("customer_lockers", a),
    // the workshop appointments (customer_workshop_jobs, rentals 20261119500000): none until the function is there
    rpcServer<unknown>("customer_workshop_jobs", a),
    // the volunteer shifts (volunteer_me, rentals 20261105120000): none on a database without it
    rpcServer<VolunteerMe & { mine?: unknown[] }>("volunteer_me", a),
    // the learn-to-ride lessons (learn_ladder, rentals 20261114082100): an account whose sign-up has a lesson
    rpcServer<{ ok?: boolean; learners?: unknown[] }>("learn_ladder", a),
    // XF09's button: the dates this visitor is listed, as the rebuilt Experiences read them (lib/xp/load.ts), asked only
    // when a finished session may show its recap; and when a KAUST Triathlon is ahead, for the transport's date ("Need a ride
    // to KAUST?", 2026-12-02)
    recapMay || groups.some((g) => /^\d{4}-\d\d-\d\d-kt(?:-|$)/.test(g.sessionId)) ? loadXp(locale) : null,
    // Care (2026-12-03, rentals 20261203160000): what the team promised after a low rating, or a code it gave, for the
    // next ticket (lib/care.ts careMineOf); asked only while a booking is ahead, nothing on a database without it
    groups.length ? rpcServer<unknown>("customer_care_mine", a).then((r) => (r.status === 200 ? careMineOf(r.data) : null)) : null,
    // a ride code's tag picture beside the code (rentals 20261207160000, 2026-12-07): asked only when a booking has a ride
    // code; nothing on a database without the function
    rows.some((r) => !!(r as { ride_code?: unknown }).ride_code) ? rpcServer<unknown>("my_ride_code_tags", a).then((r) => (r.status === 200 ? codeTagsOf(r.data) : null)) : null,
    // the dates open now, kept a minute for everyone: whether another night stands to move to, a waiting rider's bike types,
    // and whether a cancelled booking may be brought back
    groups.length || cancelled.some((g) => g.back) ? ridesForViewer() : null,
    // the pictures of the sessions the account rode (rentals 20261228110000, lib/ride-photos.ts), asked only with one of them
    // on the page; nothing on a database without the function
    doneBefore.length || doneTonight.length || donorEarlier.length ? rpcServer<unknown>("customer_ride_albums", a).then((r) => (r.status === 200 ? albumsOf(r.data) : null)) : null,
  ]);
  // the next date is offered where nobody else gets a place, so the visitor's own list is read there too
  const xp = xpRead ?? (waited.length || cancelled.some((g) => g.off) || groups.some((g) => g.rows.every((r) => r.status === "waitlist")) ? await loadXp(locale) : null);
  // the ticket that says it: the soonest booking ahead that holds a place (never a waitlist)
  const careKey = careMine ? [...groups].sort((x, y) => x.date.localeCompare(y.date)).find((g) => g.rows.some((r) => r.status === "waiting" || r.status === "active"))?.key ?? null : null;
  // Self check-in on a Saturday ride (2026-12-13; lib/sat-selfci.ts, the booking app's _sr3mTkHtml): an approved place on
  // today's ride, for a Community member, while the window admins set is on (sat_selfci_window); asked only when such a
  // place is on the page, and nothing on a database without the functions
  const sciWant = groups.map((g) => [g.key, selfCiEntry(g.rows, sessions.get(g.sessionId), today)] as const).filter((x): x is readonly [string, string] => !!x[1]);
  // The Blood Donation event (2026-11-03): a donor's free ride, asked only when a ticket is on the event. The event over,
  // its ticket stays as a past card while the code on it is still good.
  const isDonation = (id: string) => sessions.get(id)?.kind === "blood" || isBloodId(id);
  // every ticket the page may draw: the ones ahead, tonight's finished, and the donation's (kept or not is known once its
  // rewards are read, below)
  const drawnGroups = [...groups, ...doneTonight, ...donorEarlier];
  const onApple = isApple((await headers()).get("user-agent") ?? ""); // its Wallet button is drawn with the ticket
  const drawn = new Date().getTime(); // the countdown's first line, before the browser takes over
  const firstBike = (g: (typeof drawnGroups)[number]) => g.rows.find((r) => r.bikeId)?.bikeId ?? null;
  // "Report a bike problem" (2026-11-13): a booking holding more than one bike asks which one, by the bikes' names
  const brpBikes = [...new Set(drawnGroups.flatMap((g) => {
    const s = sessions.get(g.sessionId), o = (bikeSwap(g.rows, s, drawn) ?? bikeReport(g.rows, s, drawn))?.options ?? [];
    return o.length > 1 ? o.map((x) => x.bike).filter(Boolean) : [];
  }))].slice(0, 12);
  // a bike set aside before the ride is named on its rider's line (2026-12-25)
  const asideBikes = groups.flatMap((g) => g.rows.flatMap((r) => (r.reserved && r.status === "waiting" && r.bikeId ? [r.bikeId] : []))).slice(0, 12);
  const waiting = groups.flatMap((g) => g.rows.filter((r) => r.status === "waitlist"));
  const hiddenTypes = S((acct as { hidden_types?: unknown }).hidden_types).split(",").map((x) => x.trim()).filter(Boolean);
  const rideOf = (id: string) => rideData?.sessions.find((x) => x.id === id);
  // What the tickets say beyond their rows, asked together: none of these reads waits on another.
  const [memR, winR, donorRewards, bikeNames, addonItems, vlPartners, ktTeams, typePrices, ahead, places, offers, typesOf] = await Promise.all([
    // A ride whose breakfast spot is for community members only (bike_slots._bfm) tells it to a member alone, and self
    // check-in is a member's; a circuit night members book first is another date for a member alone: whether the account is
    // one is asked once for all three.
    [...sessions.values()].some((x) => x.bfMembers || x.kind === "saturday") || sciWant.length || (rideData?.sessions.some((x) => x.kind === "jcc" && mfAt(x, drawn)) && groups.some((g) => sessions.get(g.sessionId)?.kind === "jcc")) ? rpcServer<boolean>("community_member", a) : null,
    sciWant.length ? rpcServer<unknown>("sat_selfci_window", {}) : null,
    drawnGroups.some((g) => isDonation(g.sessionId)) ? rpcServer<unknown>("customer_blood_rewards", a).then((r) => bloodRewards(r.data)) : null,
    // the bikes' names in one read: today's tickets' own (the first bike of each) and the bike-problem picker's
    loadBikeNames([...drawnGroups.filter((g) => g.date === today).map(firstBike), ...brpBikes, ...asideBikes]),
    loadAddonItems(drawnGroups.flatMap((g) => g.rows.flatMap((r) => r.addonLines.map((x) => x.id)))),
    // Victory Lap and Arena Heros: each Doubles booking's partner by first name (customer_vl_teams), asked only when a ticket
    // holds a team; a database without the function, or a failed read, names nobody.
    drawnGroups.some((g) => g.rows.some((r) => r.vl?.team || r.ah?.team))
      ? rpcServer<unknown>("customer_vl_teams", a).then((r) => new Map(
        (Array.isArray(r.data) ? (r.data as Record<string, unknown>[]) : [])
          .filter((x) => x && typeof x.entry_id === "string" && typeof x.partner === "string" && x.partner.trim())
          .map((x) => [x.entry_id as string, (x.partner as string).trim()] as const)))
      : null,
    // The KAUST Triathlon's relay teams (2026-12-01): each team booking's code, legs and teammates by first name and legs
    // (customer_tri_teams), asked only when a ticket ahead is a relay race; a database without the function names nobody.
    groups.some((g) => (sessions.get(g.sessionId)?.kind === "ktri" && g.rows.some((r) => isTriRelay(r.triRace)))
      || g.rows.some((r) => isT100Relay(r.t1Race))) // the T100 race's two relays group the same way (2026-12-10)
      ? rpcServer<unknown>("customer_tri_teams", a).then((r) => (r.status === 200 ? triTeamsOf(r.data) : null))
      : null,
    // A KAUST Triathlon member's rented bike is paid at the Sharafeyah branch at the type's usual fare (2026-11-22): the site's
    // ride prices, read only while such a ticket is ahead
    groups.some((g) => (sessions.get(g.sessionId)?.kind === "ktri" && ktriBike(g.rows[0]?.type) === "rent") || (t1Out && isT100Id(g.sessionId)))
      ? loadRides().then((x) => Object.fromEntries((x?.prices ?? []).map((p) => [p.type, p.price] as const)))
      : null,
    // "You're next" on a numbered night: said on the ride's day only, as the booking app does.
    Promise.all(groups.map((g) => {
      const s = sessions.get(g.sessionId), first = g.rows.find((r) => r.status === "waiting" && r.queueNum != null);
      return s && !s.approval && first && g.date === today ? anyoneAhead(g.sessionId, first.queueNum as number) : Promise.resolve(null);
    })),
    // since 2026-12-25, each asked only where a booking could show it and nothing on a database without the function: the places
    // staff wrote up, a place on offer to a rider waiting, and the types such a rider may take
    groups.some((g) => sessions.get(g.sessionId)?.place) ? loadPlaces(acct.id, acct.token) : null,
    loadOffers(acct, waiting.filter((r) => r.wlAlso !== undefined || r.hereAt !== undefined).map((r) => r.id)),
    Promise.all(groups.map(async (g) => [g.key, g.rows.some((r) => r.status === "waitlist" && r.wlAlso !== undefined) || typesOut(g.rows, sessions.get(g.sessionId), today, drawn).length ? await waitTypes(rideOf(g.sessionId), rideData?.prices ?? [], hiddenTypes) : []] as const)).then((x) => new Map(x)),
  ]);
  // the T100 race's bike is chosen on its ticket once its prices are out (card 61): the account's height leads the field, and
  // a type staff hid from the account is not offered
  const t1Hid = S(acct.profile?.hidden_types).split(",").map((x) => x.trim());
  const t1Words = (g: { rows: TicketRow[] }) => t100TicketWords({
    locale, tx, content, fares: typePrices ?? {}, typeName, height: Number(acct.profile?.height) || null,
    hidden: (ty) => t1Hid.includes(ty) && !g.rows.some((r) => r.type === ty),
  });
  // A Saturday ride tells its breakfast only to a rider checked in on it, or one staff let in (2026-12-11; lib/tickets.ts bfIn).
  {
    const mem = memR?.data === true;
    const mine = rows.map(ticketRow);
    for (const [k, v] of sessions) sessions.set(k, bfForRows(v, mem, mine));
  }
  const selfciOf = new Map<string, { booking: string; from: number; to: number; pt: boolean }>();
  {
    // each ride's own window first (bike_slots._ciw, 2026-12-25), the setting's for a ride with none
    if (memR?.data === true && winR?.status === 200) for (const [k, booking] of sciWant) {
      const win = selfCiWindow(winR.data, today, sessions.get(groups.find((g) => g.key === k)?.sessionId ?? "")?.ciw);
      if (win) selfciOf.set(k, { booking, from: win.from, to: win.to, pt: win.pt });
    }
  }
  // a Saturday ride's code is the member's green or the usual ink, never the money's (lib/tickets.ts qrTone)
  const satMember = [...sessions.values()].some((x) => x.kind === "saturday") ? memR?.data === true : null;
  const lockersRaw = lockR.status === 200 ? lockR.data : null;
  // a read that did not answer (timed out, or the database failed) is said with Try again, never "nothing booked" (as My Account's)
  const down = (r: { status: number } | null | undefined) => !!r && (r.status === 0 || r.status >= 500);
  const lockers = lockersRaw == null ? null : lockersOf(lockersRaw);
  const own = ownLockersOf(lockersRaw, today);
  const past = [...doneTonight, ...donorEarlier.filter((g) => g.rows.some((r) => rewardGood(donorRewards?.get(r.id), today)))];
  const donor = donorRewards ? { words: bloodWords(tx), rewards: donorRewards } : null;
  const routes = routeItems(content, L);
  const bikeOf = new Map([...groups, ...past].filter((g) => g.date === today).map((g) => [g.sessionId, bikeNames.get(firstBike(g) ?? "") ?? null] as const));
  // a session that did not load is named by what it is: never "Ride" on one without a bike (2026-10-18)
  const rideName = (s: TicketSession | undefined, sessionId: string) =>
    (s ? sessionName(s, names, enNames, L !== "en", L === "ar") : isNonBike(null, sessionId) ? tx("Session", "الفعالية") : tx("Ride", "جولة"));
  // "Safety feedback" (2026-11-21, lib/safety-feedback.ts): the booking app's form, for 7 days after the session ends
  const sfyLink = (rs: Pick<TicketRow, "id" | "status">[], s: TicketSession | undefined) => {
    const id = safetyEntry(rs, s, drawn);
    return id ? safetyHref(id, app, locale) : null;
  };
  // Changing a booking happens in the booking app: Edit reopens its date there, as the app's own Edit does; a move and
  // Cancel open its My Bookings. (Victory Lap's and Arena Heros' details change in My Bookings there.)
  const EV: Record<string, string> = { jcc: "jcc", saturday: "community", swim: "community", workshop: "workshop", snd96: "snd96", event: "event", runher: "runher", vlap: "vlap", defe5k: "community", rm10k: "community", arena: "arena", blood: "blood", yoga: "community", farm: "community", ktri: "community", paint: "community", wed: "community", ktbus: "community", fri: "community", t100r: "community", testride: "testride", alula: "community" };
  const appLink = (params: Record<string, string>) => {
    try { const u = new URL(app); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v); return bookingLink(u.toString(), locale); }
    catch { return book; }
  };
  const manage = appLink({ tab: "bookings" });
  const myBookings = (() => { try { return new URL("/my-bookings", app).toString(); } catch { return null; } })();
  // ── The rebuilt Experiences' words and each finished session's recap (XF09) ──
  const sw = soonWords(locale), xw = xpWords(locale);
  // the latest finished session of each kind, where the page shows it and its rating is in: which of the rider's own it
  // was, and the kind's next date with places that they do not hold already. Never the Blood Donation event, whose
  // people are donors (content/blood-words.ts).
  const bookable = xp && !hidden.includes("experiences") ? xp.sessions.filter((x) => !x.held) : [];
  // "Need a ride to KAUST?" on a KAUST Triathlon ticket (2026-12-02; lib/ktbus.ts ktbOffer): a member's next open KAUST
  // Triathlon Transport date that the account does not hold already (bookable leaves out the dates it holds), its own steps
  // on the rebuilt Experiences, else the booking app on its card and date
  const ktbusLive = rows.some((r) => { const t = ticketRow(r); return !!t && t.status !== "done" && (sessions.get(t.sessionId)?.kind ?? kindById(t.sessionId)) === "ktbus"; });
  const ktbusNext = xp ? ktbOfferDate(xp.sessions, { member: xp.viewer.member, holds: ktbusLive }, drawn) : null;
  const ktbusHref = ktbusNext ? (v2 ? localHref(ktbusNext.bookHref, locale) : appLink({ ev: "community", session: ktbusNext.id })) : null;
  const onPage = new Set([...doneTonight.map((g) => g.sessionId), ...doneBefore.map((x) => x.sessionId)]);
  const recaps = new Map<string, Recap>(!v2 ? [] : [...ownCounts(rows, today, (id) => sessions.get(id)?.kind)]
    .filter(([id, n]) => n.kind !== "blood" && onPage.has(id) && !unrated.has(id))
    .map(([id, n]) => {
      const next = UNLISTED_KINDS.includes(n.kind) ? null : xpNext(bookable, xpSlug(n.kind)); // a test ride has no next date to offer, never the Saturday ride's (2026-12-25)
      return [id, { line: n.n ? countLine(locale, countNoun(n.kind), n.n) : null, book: next ? { href: localHref(next.href, locale), label: bookDay(locale, fmtDayShort(next.date, locale)) } : null }] as const;
    }));

  // ── What the tickets gained on 2026-12-25 (TicketPlusParts.tsx) ──
  const biz = bizOf(content), pw = ticketPlusWords(locale), bw = serverLocalize(BOOKING, locale);
  const bwin = siteBookingWindow(content), hmw = xpHomeMoreWords(locale);
  // `back`: a ride called off; opened again since, that very date comes first
  const nextOf = (s: TicketSession | undefined, back = false) => {
    const n = s && xp && !hidden.includes("experiences") ? (back && !s.calledOff ? xpOnAgain(xp.sessions, s.id) : null) ?? xpNextAfter(xp.sessions, { id: s.id, kind: s.kind, date: s.date, start: s.times?.[0], members: !s.open, gender: s.gender }, today) : null;
    return n ? { href: localHref(n.bookHref, locale), label: fill(hmw.bookOn, xpShortDay(n.date, locale, today)) } : null;
  };
  const bookableRide = (id: string) => { const r = rideOf(id); return r && !r.fbk && !notOpenYet(r.date, bwin, now, r.kind) ? r : null; };
  const origin = (() => { try { return new URL(app).origin; } catch { return null; } })();
  const plusOf = (g: (typeof groups)[number], s: TicketSession | undefined): TicketPlus => ({
    w: pw, set: biz, place: (s?.place && places?.get(s.place)) || null,
    next: wlNone(g.rows, s, drawn, g.rows.some((r) => offers.has(r.id))) ? nextOf(s) : null,
    types: typesOf.get(g.key) ?? [],
    offers: new Map(g.rows.flatMap((r) => { const o = offers.get(r.id); return o ? [[r.id, localHref(`/?claim=${o}`, locale)] as const] : []; })),
    groups: { names: bw.groups, pace: bw.lvl.pace, km: ticketText.rtKm }, usualKm: { ...RIDE_GROUP_KM, ...FRI_GROUP_KM }, origin,
    // another circuit night to move to: open or full with its waitlist open (the rider is asked first), not this one, not one the
    // account is on, nor one members still book first
    moves: s?.kind === "jcc" && !!rideData?.sessions.some((x) => x.kind === "jcc" && x.id !== s.id && !mfHeld(x, memR?.data === true, drawn) && !groups.some((o) => o.sessionId === x.id) && !!bookableRide(x.id)),
    otherType: typeOpen(typeOptions({ community: false, kind: "jcc", closedTypes: [] }, hiddenTypes), [...(s?.closedTypes ?? []), ...Object.entries(rideOf(g.sessionId)?.typePlaces ?? {}).filter(([, n]) => n === 0).map(([k]) => k)], typesOf.get(g.key) ?? []),
  });
  // a ride staff called off, on its cancelled row: why, when they said, and the next date as the pop-up offers it (BookingNews)
  const whyOff = { wind: pw.offWind, dust: pw.offDust, rain: pw.offRain, heat: pw.offHeat, venue: pw.offVenue };

  // ── What is ahead, soonest first ──
  const items: Ahead[] = groups.map((g, i) => {
    const s = sessions.get(g.sessionId);
    const ev = s ? EV[s.kind] : undefined;
    // a ride staff approve and Run for Her meet at the point staff set, Arena Heros and the Blood Donation event are at
    // their venue's map, a ride at another named place is searched by its name, the rest at the booth (BOOTH_DIR)
    const place = placeLink(s, BOOTH_DIR);
    const soon = soonOf(g.date, today);
    const name = rideName(s, g.sessionId);
    const asks = stillComing(g.rows, s, drawn, false, biz);
    return { key: `t-${g.key}`, date: g.date, time: s?.times?.[0] ?? "",
      // its row (XA02-B): how the booking stands is the ticket's own rule (lib/held.ts); drawn open while it asks "Still coming?" and has no answer
      row: { sessionId: g.sessionId, name, time: staySaid(s) ?? rowTime(s, (x) => fmtClock(x, locale)), held: HELD[heldState(g.rows, s ?? {}) ?? "ok"],
        soon: v2 ? soonText(locale, soon, ticketText) : "", open: (!!asks && asks.ask && !asks.ok) || g.rows.some((r) => r.id === tkAsked) },
      node: (
      <TicketCard key={g.key} locale={locale} today={today} rows={g.rows} session={s} member={satMember} plus={plusOf(g, s)} stay={staySaid(s)}
        name={name} xp={v2 ? { soon: soon?.key === "days" ? inDays(locale, soon.n) : undefined, note: sw.noteBooth } : null}
        cue={ticketCue(g.rows, s, ahead[i])} t={ticketText} gather={S(d.gather)} start={S(d.start)} typeName={typeName}
        links={{ edit: ev ? appLink({ ev, session: g.sessionId }) : null, manage, place,
          // the live map follows the ride leader: a bike session's only (2026-10-18)
          live: g.date === today && (s ? s.bikes : !isNonBike(null, g.sessionId)) ? localHref(`/live?session=${encodeURIComponent(g.sessionId)}`, locale) : null,
          share: shareLink(app, ev, g.sessionId), bookings: myBookings, safety: sfyLink(g.rows, s),
          help: hidden.includes("help") ? null : { href: localHref("/help", locale), label: w.help } }}
        route={ticketRoute(s, routes)} routePage={routePageOf(s, routes, content, L)} newRoute={newRouteFor(s, content, locale)} bikeName={bikeOf.get(g.sessionId) ?? null} now={drawn}
        wallet={{ bookingId: g.rows[0].id, groupIds: g.rows.map((r) => r.id), apple: onApple }} addonItems={addonItems} lockers={lockers} ownLockers={own.filter((l) => l.day === g.date)} vlPartners={vlPartners} ktTeams={ktTeams} t100={s?.kind === "t100r" ? t1Words(g) : null} balance={walletRead?.balance ?? null} blood={donor} bikeNames={bikeNames}
        online={payOnline ? { open: payCfg.bookings !== "off", refundDays: payCfg.refundDays, today } : null} account={acct.name} typePrices={typePrices}
        ktbusHref={s?.kind === "ktri" ? ktbusHref : null} care={g.key === careKey ? careMine : null} codeTags={codeTags} selfci={selfciOf.get(g.key) ?? null} />
    ) };
  });
  // the lockers taken without a booking, each evening with the QR the desk scans to hand the keys (2026-11-09); an
  // evening with a ride ticket shows them on the ticket too
  for (const day of [...new Set(own.map((l) => l.day))]) {
    const ls = own.filter((l) => l.day === day), due = ls.find((l) => l.status === "reserved");
    items.push({ key: `l-${day}`, date: day, time: lockerStart(ls[0]?.period ?? ""), node: (
      <Appointment key={`l-${day}`} kind={tx("Your lockers", "خزائنك")} icon="key" title={ls.map((l) => l.code ?? "").filter(Boolean).join(" · ") || tx("Locker", "خزانة")}
        when={fmtDayDate(day, locale)} href={`/api/account/lockers-link?lang=${L}`} hrefLabel={tx("Manage", "إدارة")}>
        <ul className="bk-appt-lines">
          {ls.map((l) => (
            <li key={l.id}>
              {[lockerText("", { period: l.period, code: null, status: l.status }, locale), l.name && l.name.trim() !== acct.name.trim() ? l.name : "",
                l.paid ? tx("Paid from your wallet", "مدفوعة من محفظتك") : l.pay === "desk" ? (v2 ? sw.payBooth : tx("Pay at the desk", "الدفع عند الكشك")) : ""]
                .filter(Boolean).map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}
            </li>
          ))}
        </ul>
        {due && <div className="bk-appt-qr"><Qr payload={`https://micromobility.sa/lockers/r/${due.id}`} label={v2 ? sw.showBooth : tx("Show this at the desk", "يُرجى إظهار هذا عند الكشك")} /></div>}
      </Appointment>
    ) });
  }
  // the workshop appointments still ahead (customer_workshop_jobs): the service, the day, how it stands
  // (a request staff have not given a day yet comes last, under Later: never under Today)
  const wsT = serverLocalize(WS_TRACK, locale);
  const wsText = { stages: wsT.stages, scheduled: wsT.scheduled, price: wsT.price, cancelled: wsT.cancelled, reference: tx("Reference", "رقم الطلب") };
  for (const j of upcomingJobs(wsR.status === 200 ? workshopJobsOf(wsR.data) : [], today)) {
    items.push({ key: `w-${j.id}`, date: j.date ?? UNDATED, time: j.time ?? "", first: wsIn(j), node: (
      <Appointment key={`w-${j.id}`} kind={tx("Workshop", "الورشة")} icon="wrench" title={j.service || j.ref}
        when={[j.date ? fmtDayDate(j.date, locale) : "", j.time ? fmtClock(j.time, locale) : "", j.ref].filter(Boolean).join(" · ")}
        status={wsStatus(j, wsText)} href={localHref("/account/workshop", locale)} hrefLabel={w.workshop} />
    ) });
  }
  // the volunteer shifts ahead (volunteer_me's mine): an event the rider asked to help at, or was accepted for
  const vw = volunteerWords(locale);
  for (const x of Array.isArray(volR.data?.mine) ? volR.data.mine : []) {
    const o = (x ?? {}) as Record<string, unknown>;
    const day = S(o.date).slice(0, 10), st = S(o.status);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || o.cancelled === true || (st !== "accepted" && st !== "interested")) continue;
    const time = /^\d{2}:\d{2}/.test(S(o.time)) ? S(o.time).slice(0, 5) : "";
    items.push({ key: `v-${S(o.id)}-${day}`, date: day, time, node: (
      <Appointment key={`v-${S(o.id)}-${day}`} kind={vw.title} icon="clock" title={S(o.title) || vw.title}
        when={[fmtDayDate(day, locale), time ? fmtClock(time, locale) : ""].filter(Boolean).join(" · ")}
        status={st === "accepted" ? wsT.stages.confirmed : wsT.stages.new} href="/api/account/volunteer-portal" hrefLabel={vw.open} />
    ) });
  }
  // the learn-to-ride lessons ahead (learn_ladder's learners: each one's latest lesson)
  const learners = learnR.data && learnR.data.ok === true && Array.isArray(learnR.data.learners) ? learnR.data.learners : [];
  const lessonFacts = resolvePage(experiencesSchema, content, L).learn;
  for (const [i, x] of learners.entries()) {
    const o = (x ?? {}) as Record<string, unknown>;
    const at = S(o.lesson_at) ? riyadhParts(S(o.lesson_at)) : null;
    if (!at || at.date < today) continue;
    items.push({ key: `ll-${i}-${at.date}`, date: at.date, time: at.time, node: (
      <Appointment key={`ll-${i}-${at.date}`} kind={tx("Learn to ride", "تعلّم ركوب الدراجة")} icon="bike" title={S(o.name) || acct.name}
        when={[fmtDayDate(at.date, locale), fmtClock(at.time, locale), S(o.lesson_place)].filter(Boolean).join(" · ")}>
        <LessonLinks of={{ at: S(o.lesson_at) }} place={S(o.lesson_place)} locale={locale} btn="acm-btn acm-btn-line acm-btn-sm"
          facts={{ bring: S(lessonFacts.bring), dayPhone: S(lessonFacts.dayPhone), circuit: S(site.contact.jccHref) }} />
      </Appointment>
    ) });
  }
  items.sort(byWhen);
  const noPlace = waited.filter((g) => wlNone(g.rows, sessions.get(g.sessionId), drawn));
  // XA02-B: the soonest ticket and today's whole, each later one a row (on whatever the switch says since the booking app's
  // Bookings research, bk9 2026-12-09: the owner's Q1, "next whole, later as rows", for the app and the website)
  const whole = wholeTickets(items.filter((x) => x.row), today);
  // the bookings ahead under Today / Tomorrow / This week / Later (bk9 item 16), with two or more ahead; each keeps its date
  const dayWords = { today: ticketText.today, tomorrow: ticketText.tomorrow, week: ticketText.hdWeek, later: ticketText.hdLater };
  const heads = items.length >= 2 ? dayHeads(items, today) : [];
  const shown = new Set<string>(); // a session with two tickets tonight (Victory Lap's Singles and Doubles) recaps once
  const failed = (
    <EmptyState role="alert" next={{ href: again, label: tryAgain }}>{OURS[locale] ?? OURS.en}</EmptyState>
  );

  return (
    <div className={`ac ac-in acm bk${v2 ? " xpt-on" : ""}`}>
      {notice}
      <header className="bk-head">
        <h1>{w.bookings}</h1>
        <div className="bk-head-links">
          {!hidden.includes("experiences") && <a className="acm-btn" href={localHref("/experiences", locale)}><AccIcon name="bike" size={18} />{tx("Book a ride", "حجز جولة")}</a>}
          {!hidden.includes("workshop") && <a className="acm-btn acm-btn-line" href={localHref("/workshop", locale)}><AccIcon name="wrench" size={18} />{tx("Request a service", "طلب صيانة")}</a>}
        </div>
      </header>

      <section className="ac-sec bk-sec" aria-labelledby="bk-up-h">
        <div className="ac-sec-head"><h2 id="bk-up-h">{w.upcoming}</h2></div>
        {/* today's code large on the page: the phone stays awake while it shows (the booking app's _wakeWant, 2026-11-10) */}
        {groups.some((g) => todayCode(g.rows, sessions.get(g.sessionId), today)) && <TicketWake />}
        {/* bookings that could not be read are said so, whatever else is ahead (a locker, a workshop appointment ...) */}
        {unread || [lockR, wsR, volR, learnR].some(down) ? failed : items.length === 0 && past.length === 0 ? (
          <EmptyState next={hidden.includes("experiences") ? null : { href: localHref("/experiences", locale), label: tx("See the dates", "المواعيد") }}>{S(c.home.noRides)}</EmptyState>
        ) : null}
        {(items.length > 0 || past.length > 0 || cancelled.length > 0 || noPlace.length > 0) && (
          <div className="tk-grid bk-grid">
            {items.map((x, i) => {
              const hd = heads[i];
              return (
                <Fragment key={x.key}>
                  {hd && <h3 className="bk-day">{dayWords[hd]}</h3>}
                  {!x.row || whole.has(x.key) ? x.node : (
                    <TicketFold sessionId={x.row.sessionId} date={x.date} tile={fmtDayTile(x.date, locale)} name={x.row.name} time={x.row.time} held={x.row.held} soon={x.row.soon} words={xw} open={x.row.open}>
                      {x.node}
                    </TicketFold>
                  )}
                </Fragment>
              );
            })}
            {/* the bookings cancelled, after the bookings ahead: one quiet row each, until their day has gone */}
            {(cancelled.length > 0 || noPlace.length > 0) && (
              <ul className="tk-cx-list">
                {/* a waitlist no place opened from, for a week after its night, with the next date to book (2026-12-25) */}
                {noPlace.map((g) => {
                  const s = sessions.get(g.sessionId);
                  return <li key={g.key}><TicketCancelled locale={locale} date={g.date} session={s} name={rideName(s, g.sessionId)} by="" none={pw.wtNone} next={nextOf(s)} t={ticketText} gather={S(d.gather)} start={S(d.start)} /></li>;
                })}
                {cancelled.map((g) => {
                  const s = sessions.get(g.sessionId), r = g.back && bookableRide(g.sessionId);
                  const again = g.back && r && mayReturn(s, drawn, true) ? { ids: g.back, session: g.sessionId, label: r.full || r.wait || r.left === 0 ? pw.regJoinWlBtn : pw.cxBackBtn, no: pw.cxBackNo, failed: pw.errConnection } : null;
                  return <li key={g.key}><TicketCancelled locale={locale} date={g.date} session={s} name={rideName(s, g.sessionId)} by={g.by} at={g.at} again={again} next={g.off ? nextOf(s, true) : null} why={g.off && s?.calledOff && s.offReason ? whyOff[s.offReason] : ""} t={ticketText} gather={S(d.gather)} start={S(d.start)} /></li>;
                })}
              </ul>
            )}
            {past.map((g) => {
              const s = sessions.get(g.sessionId);
              const recap = shown.has(g.sessionId) ? null : recaps.get(g.sessionId) ?? null;
              shown.add(g.sessionId);
              return (
                <TicketCard key={g.key} past locale={locale} today={today} rows={g.rows} session={s} member={satMember} stay={staySaid(s)}
                  name={rideName(s, g.sessionId)} xp={v2 ? { note: sw.noteBooth, recap } : null}
                  cue={null} t={ticketText} gather={S(d.gather)} start={S(d.start)} typeName={typeName}
                  links={{ edit: null, manage, place: null, safety: sfyLink(g.rows, s), photos: albums?.get(g.sessionId) ?? null }} route={ticketRoute(s, routes)} routePage={routePageOf(s, routes, content, L)} newRoute={newRouteFor(s, content, locale)} bikeName={bikeOf.get(g.sessionId) ?? null} now={drawn} addonItems={addonItems} lockers={lockers} vlPartners={vlPartners} blood={donor} bikeNames={bikeNames} account={acct.name} codeTags={codeTags} />
              );
            })}
          </div>
        )}
      </section>

      {toRate.length > 0 && (
        <section className="ac-sec" aria-labelledby="ac-rate-h">
          <h2 id="ac-rate-h">{toRate.some((r) => rideWord(sessions.get(r.sessionId)?.kind, r.sessionId) !== "ride") ? tx("Rate your sessions", "قيّم فعالياتك") : tx("Rate your rides", "قيّم جولاتك")}</h2>
          <div className="rr-grid">
            {toRate.map((r) => {
              const s = sessions.get(r.sessionId);
              // a Saturday ride's form names the restaurant its breakfast was at, as the pop-up's does
              const word = rideWord(s?.kind, r.sessionId);
              return <RateRide key={r.entryId} entryId={r.entryId} name={rideName(s, r.sessionId)} when={fmtDayDate(r.date, locale)} form={formOf(s?.kind)} noBike={ratingNoBike(r.ownBike, s, r.sessionId)} run={word === "run"} session={word === "session"} restaurant={breakfastFor(s, locale)?.name ?? null} rgLow={bizOf(content).rgLow} about={tmAboutOfKind(s?.kind)}
                careLow={bizOf(content).careLow} askBooked={asksGotBooked(s?.kind, ratingNoBike(r.ownBike, s, r.sessionId))} googleReviewUrl={bizOf(content).googleReviewUrl} bookingNo={rows.map(ticketRow).flatMap((x) => (x && x.id === r.entryId ? [bookingRef(x, s)] : []))[0]} />;
            })}
          </div>
        </section>
      )}

      {doneBefore.length > 0 && (
        <section className="ac-sec bk-sec" aria-labelledby="bk-past-h">
          <h2 id="bk-past-h">{w.pastRides}</h2>
          <ul className="acm-card acm-card-list acm-lines bk-past">
            {doneBefore.map((x) => {
              const s = sessions.get(x.sessionId);
              const sfy = sfyLink([{ id: x.entryId, status: "done" }], s);
              const recap = recaps.get(x.sessionId);
              return (
                <li key={x.sessionId} className={recap ? "xpt-past" : undefined} data-session={recap ? x.sessionId : undefined}>
                  <span className="acm-line-main"><b><bdi>{rideName(s, x.sessionId)}</bdi></b><small><bdi>{fmtDayDate(x.date, locale)}</bdi></small></span>
                  <RidePhotos href={albums?.get(x.sessionId)} locale={locale} className="bk-sfy" />
                  {sfy && <a className="bk-sfy" href={sfy}>{safetyWords(locale).btn}</a>}
                  <span className="acm-line-end"><AccIcon name="tick" size={18} className="bk-done" /></span>
                  <TicketRecap recap={recap} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {!unread && <BookingNews locale={locale} />}
      {/* the tickets ahead, kept on the phone as they were read now, for a gate with no signal (lib/offline.ts) */}
      {!unread && <KeepTickets locale={locale} heading={w.bookings} read={drawn} at={dayClock(drawn, locale, { weekday: "short", day: "numeric", month: "short" })} />}
    </div>
  );
}
