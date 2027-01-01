import type { Metadata } from "next";
import { payReady } from "@/lib/pay/config";
import { paySettings } from "@/lib/pay/settings";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { navFrom } from "@/components/site/PageShell";
import { WaitBlock } from "@/components/site/PageWait";
// the pop-ups a wallet top-up or a gift card opens (components/pay) are drawn by Experiences' rules (.bk-pop, .bk-btn), as
// on every page that shows one: first, so the two below keep the last word wherever they share a class (staging)
import "@/components/experiences/experiences.css";
import "@/components/xp/book-styles";
import "@/components/account/account.css";
import "@/components/account/account-menu.css";
import "@/components/booking/booking.css";
import RideRecord from "@/components/account/RideRecord";
import RideMore from "@/components/account/RideMore";
import HelperPath, { helperLine } from "@/components/account/HelperPath";
import { Anniversary, TriedKinds } from "@/components/account/Landmarks";
import AccountParts from "@/components/account/AccountParts";
import WalletCard from "@/components/account/WalletCard";
import ReferralCard from "@/components/account/ReferralCard";
import VolunteerCard, { volunteerCardShows, type VolunteerMe } from "@/components/account/VolunteerCard";
import VolunteerMore, { type VolunteerOpening } from "@/components/account/VolunteerMore";
import { hoursText } from "@/components/account/Volunteer.words";
import { walletWords } from "@/components/account/Wallet.words";
import { Sar } from "@/components/booking/Sar";
import { walletOf } from "@/lib/wallet";
import { referralOf, referralRodeOf } from "@/lib/referral";
import { bloodTypeWords } from "@/components/account/BloodType.words";
import SportCard from "@/components/account/SportCard";
import ShirtCard from "@/components/account/ShirtCard";
import { shirtWords } from "@/components/account/Shirt.words";
import CakeCard from "@/components/account/CakeCard";
import { cakeWords } from "@/components/account/Cake.words";
import CalendarFeed from "@/components/account/CalendarFeed";
import { calendarWords } from "@/components/account/Calendar.words";
import { calfHost, calfLang, calfPeekOn } from "@/lib/calendar-feed";
import { T as RECORD } from "@/components/account/RideRecord.text";
import { T as TICKET } from "@/components/booking/tickets.text";
import { T as WS_TRACK } from "@/components/workshop/WorkshopTrack.text";
import "../handoff.css";
import { accountSchema } from "@/content/pages/account";
import { BLOOD_NAME, bloodName, bloodWords } from "@/content/blood-words";
import { FARM_NAME, farmBadge, farmName } from "@/content/farm-words";
import { FRI_NAME, friName } from "@/content/fri-words";
import { TESTRIDE_NAME, testrideName } from "@/content/testride-words";
import { TYOUTH_NAME, tyouthName } from "@/content/tyouth-words";
import { T100_NAME, t100Name } from "@/content/t100-words";
import { paintBadge } from "@/content/paint-words";
import { buBadge } from "@/content/rm10k-words";
import { alulaBadge } from "@/content/alula-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteSchema } from "@/content/pages/site";
import { readAccount, readBookings, rpcServer } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { btOf } from "@/lib/blood-type";
import { spName, spOf, spOptionsOf } from "@/lib/sport";
import { shirtOf } from "@/lib/shirt";
import { cakeOf, cakeShown } from "@/lib/cake";
import { emAbsent, emState } from "@/lib/emergency";
import { asLocale, resolvePage } from "@/lib/content";
import { bookingLink, localHref } from "@/lib/links";
import { MK_INBOX, MK_MINE, MK_MY_SHOP, MK_SHOP_APPLY } from "@/lib/market/core";
import { storeOpen } from "@/lib/store-core";
import { giftCards, loadStore } from "@/lib/store";
import { T as SHOP } from "@/components/site/shop.text";
import { mkShopMine } from "@/lib/market/server";
import { w4State } from "@/lib/market/w4";
import { T as MARKET } from "@/components/market/Market.text";
import { T as MARKET_SHOP } from "@/components/market/w4.text";
import { MkSavedDot } from "@/components/market/saved";
import UnreadBadge from "@/components/market/UnreadBadge";
import { pageState } from "@/lib/page-state";
import { kindNames, type RideKind } from "@/lib/rides";
import { MEMBERS_EYES } from "@/lib/farm";
import { badgeList, ledRides, recordRows, rideMore, rideStats, type BadgeItem } from "@/lib/ride-record";
import { badgeStrip } from "@/lib/badge-strip";
import Medal from "@/components/account/Medal";
import ArriveHelp from "@/components/account/ArriveHelp";
import { shareWords } from "@/components/account/BadgeShare.words";
import { arriveWords } from "@/components/account/ArriveHelp.words";
import { loadBadgeData, loadBikeTypes, loadOpenKinds, loadRecordSessions } from "@/lib/ride-record-data";
import { badgeRaces } from "@/lib/badge-times";
import { myRecords } from "@/lib/my-records";
import MyRecords from "@/components/account/MyRecords";
import GoalCard from "@/components/account/GoalCard";
import { goalWords } from "@/components/account/Goal.words";
import { GOAL_BADGE, goalDown, goalOf } from "@/lib/goal";
import { anniversaryOf, annivLine, triedKinds } from "@/lib/landmarks";
import { helperPathOf } from "@/lib/helper-path";
import { shareDays } from "@/lib/share-days";
import { SOON_MS, STAY_MS, inside, movesInAccount, soon, soonPage } from "@/lib/soon";
import { firstNameOf } from "@/lib/share-picture";
import { riyadhClock } from "@/lib/workshop-days";
import { MERCH_PATH } from "@/lib/merch";
import { merchHomeOn } from "@/lib/merch-server";
import { purchasesOf } from "@/lib/account-profile";
import { pastJobs, upcomingJobs, workshopJobsOf } from "@/lib/workshop-mine";
import { ACC_DEFAULT_PAGE, accHref, accountRoute, detailValues, initialsOf, lcLabel, pageTitle, parentOf, shortDay, type AccPage, type PageTitles, type RowValue } from "@/lib/account-menu";
import { DEVICE_COOKIE, deviceIn, newSignIns, newsOf } from "@/lib/device";
import { isApple } from "@/lib/apple";
import { clockAt, dayClock } from "@/lib/clock";
import { rideNewsOf, unreadCommOf, unreadOf, updLang, updateWhere, updatesOf } from "@/lib/account-notify";
import { ladderOf } from "@/lib/learn-ladder";
import { profilePct } from "@/lib/ride-record";
import { fmtDayDate } from "@/lib/tickets";
import { spanDash } from "@/lib/clock";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { phrase } from "@/i18n/tx";
import { LOCALES, intlOf, localeInfo } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import EmptyState from "@/components/site/EmptyState";
import { AccountSkeleton } from "@/components/site/Skeleton";
import { accWords } from "@/components/account/AccountMenu.words";
import MemberCard from "@/components/account/MemberCard";
import MemberCardGone from "@/components/account/MemberCardGone";
import { memberCardOf } from "@/lib/member-card";
import AccMenu, { type MenuGroup, type MenuRow, type MenuTile } from "@/components/account/AccMenu";
import AccIcon from "@/components/account/AccIcon";
import CityLabel from "@/components/account/CityLabel";
import { AccFocus, AccGuard } from "@/components/account/AccForm";
import { AccAbout, AccContact, AccPersonal, AccResidence, AccRiding, type WaState } from "@/components/account/AccDetails";
import { AccAmbassador, AccCompany, AccDelete, AccEmergency, AccPassword, type AmbMine, type CompanyRow, type EmRow } from "@/components/account/AccPages";
import AccRiders from "@/components/account/AccRiders";
import { ridersWords } from "@/components/account/Riders.words";
import AccFriends from "@/components/account/AccFriends";
import FriendLink from "@/components/account/FriendLink";
import { friendsWords } from "@/components/account/Friends.words";
import { referralWords } from "@/components/account/Referral.words";
import { friendsOf } from "@/lib/friends";
import { loadTicketSessions } from "@/lib/tickets-data";
import { savedRidersOf } from "@/lib/booking-xp";
import { ridersPageOn, savedRidersOn } from "@/lib/xp/riders-on";
import { AccPurchases, AccWorkshop } from "@/components/account/AccLists";
import { AccUpdates, RideNews, UpdatesRow, type UpdView } from "@/components/account/AccNotify";
import UnreadSeen from "@/components/account/UnreadSeen";
import AccLearn from "@/components/account/AccLearn";
import BadgeCelebrate from "@/components/account/BadgeCelebrate";
import CompanyLink from "@/components/account/CompanyLink";
import { notifyWords } from "@/components/account/Notify.words";
import { learnWords } from "@/components/account/LearnLadder.words";
import { bookingsWord } from "@/components/site/Bookings.words";
import { handoffNotice, signedOutView, unreadView } from "@/components/account/gate";
// staging: the online store's orders, paying online (wallet top-up, gift cards), passkeys, push and Add to Home Screen,
// and the season on Stats
import { sxSettings } from "@/lib/sx-b3";
import { PasskeyCard, PasskeyOffer } from "@/components/account/PasskeyParts";
import { passkeysShown } from "@/lib/sx-B7-passkey-server";
import Season from "@/components/account/Season";
import StoreOrders from "@/components/account/StoreOrders";
import { T as STORE } from "@/components/store/Store.text";
import { T as STORE_W5 } from "@/components/store/w5.text";
import { riyadhToday } from "@/lib/store-delivery";
import { orderOf, type Order } from "@/lib/store-order";
import { T as ACCOUNT } from "@/components/account/Account.text";
import PushToggle from "@/components/account/PushToggle";
import HomeScreen from "@/components/store/after/HomeScreen";
import { APP_META } from "@/lib/sx-B4";
import { rideCompleted, ticketGroups } from "@/lib/tickets";
import { isT100Id, t100On } from "@/lib/t100";
import { weekStreak } from "@/lib/ride-record";
import AccResults from "@/components/account/AccResults";
import { rsecWords } from "@/components/results/ResultsSection.words";
import { readBoardPlaces } from "@/lib/distance-board-server";
import { readMyResultsFor } from "@/lib/results-server";
import { OURS } from "@/lib/net-words";

// micromobility.sa/account - sign in with the MicroMobility account riders book with; signed in, the booking app's own
// Account (the user, 2026-11-19: "i want the account page to be very similar on main for it on booking app"): the profile
// card above the Account | Stats | Badges switch, then on Account the Wallet and Invite friends tiles and the menu, whose
// rows open small pages at their own addresses (/account/personal, /account/contact ...; lib/account-menu.ts), each with
// its own Save. A wide screen shows the menu and the open page side by side (Personal details when none is picked); a
// phone the menu, or one page with Back. The bookings are their own page, /bookings (a ticket in the header). Stats at
// /account/stats and Badges at /account/badges are the record, as before (2026-11-09). After the booking app hands a rider
// back (api/account/handoff), the page says whom they are signed in as, or asks which account this browser keeps.
// Mirrored from the booking app on 2026-11-19: Settings > Notifications (Ride news and the way to Updates, the list of every
// message the app sent; lib/account-notify.ts), Activity > Learn to ride for a learner (lib/learn-ladder.ts), the
// new-badge pop-up on every view (BadgeCelebrate, lib/badge-cheer.ts) and a company challenge's join link kept through
// the sign-in (CompanyLink, lib/company-link.ts).
// Activity > My results (2026-12-08, /account/results; components/account/AccResults.tsx): the account owner's own race
// results, personal bests, year and places on the leaderboards; everyone's race posts are in Results (/results).
const S = (v: unknown) => (typeof v === "string" ? v : "");
const TYPE_NAME: Record<string, { en: string; ar: string }> = {
  Road: phrase("Road", "طريق"), Hybrid: phrase("Hybrid", "هجين"), Mountain: phrase("Mountain", "جبلي"), "Road Carbon": phrase("Road Carbon", "طريق (كربون)"),
  Kids: phrase("Kids", "أطفال"), Gravel: phrase("Gravel", "حصى"), Any: phrase("Any bike", "أي دراجة"), Own: phrase("Own bike", "دراجتي الخاصة"),
};
const TECH_WA = "966579543997";
/** The titles of the pages whose words are not the menu's own. */
const titlesOf = (locale: string): PageTitles => {
  const n = notifyWords(locale);
  return { calendar: calendarWords(locale).row, notifications: n.notifications, updates: n.updates, learn: learnWords(locale).title, results: rsecWords(locale).myT, shirt: shirtWords(locale).title, cake: cakeWords(locale).title, riders: ridersWords(locale).title, friends: friendsWords(locale).title };
};
const TECH_SHOWN = "+966 57 954 3997";
// Community and Saturday Social Ride inquiries (the user, 2026-12-25), as the booking app's row.
const COMMUNITY_WA = "966534423513";
const COMMUNITY_SHOWN = "+966 53 442 3513";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; part?: string[] }> }): Promise<Metadata> {
  const { locale, part } = await params;
  const route = accountRoute(part);
  const w = accWords(locale);
  const view = route?.view ?? "account", page = route?.page ?? null;
  const name = page ? pageTitle(page, w, titlesOf(locale)) : view === "account" ? w.account : view === "stats" ? w.stats : w.badges;
  // Add to Home Screen is offered here (staging's N05, builder B4): the page names the site's manifest
  return { ...pageMeta({ path: page ? accHref(page) : accHref(view), locale, title: `${name}${name === w.account ? "" : ` · ${w.account}`} · ${SITE_NAME}`, noindex: true }), ...APP_META };
}

type Props = { params: Promise<{ locale: string; part?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** The page as soon as it is read, or its shape within a moment with the page to follow (lib/soon.ts). An address that is no
 *  page of the account is not found before anything is sent, and a browser with no account in it has nothing to wait for:
 *  its sign-in goes out whole. */
export default async function AccountPage(props: Props) {
  const { locale, part } = await props.params;
  const route = accountRoute(part);
  if (!route) notFound();
  const drawn = drawAccount(props); // begun before the lines below wait for anything
  drawn.catch(() => {}); // whoever waits for it answers for it
  if (!decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value)) await drawn;
  return soonPage(drawn, <AccountSkeleton label={serverL(locale)("Loading…", "جارٍ التحميل…")} at={route.page ? "page" : route.view === "account" ? "menu" : "record"} />,
    movesInAccount(await headers()) ? STAY_MS : SOON_MS); // later still for a move that starts in My Account, whose menu is on the screen
}

async function drawAccount({ params, searchParams }: Props) {
  const began = Date.now();
  const { locale, part: seg } = await params;
  const route = accountRoute(seg);
  if (!route) notFound();
  const { view, page } = route;
  const handoffState = (await searchParams).handoff;
  const L = asLocale(locale);
  const tx = serverL(locale);
  const w = accWords(locale);
  const [{ content, hidden }, read] = await Promise.all([pageState("account"), readAccount()]);
  const acct = read === "unread" ? null : read;
  const site = resolvePage(siteSchema, content, L);
  const c = resolvePage(accountSchema, content, L);
  const app = navFrom(site).booking; // the booking app as staff set it
  const here = page ? accHref(page) : accHref(view);
  const again = localHref(here, locale); // this page once more, when a read failed
  const passkeys = passkeysShown(content); // N06: site_content 'account.passkeys', off by default (staging)

  // (the header and the footer round every view are the layout's: ../layout.tsx)
  if (read === "unread") return unreadView(tx, again, locale);
  // signed out: a company challenge's join link keeps its code on this device for the way back in (CompanyLink)
  if (!acct) return <>{await signedOutView({ tx, locale, expired: handoffState === "expired", signin: c.signin, passkeys })}<CompanyLink signedIn={false} onPage={page === "company"} /><FriendLink signedIn={false} onPage={page === "friends"} /></>;

  const notice = await handoffNotice({ tx, acct, state: handoffState });
  const a = { p_id: acct.id, p_token: acct.token };
  const prof = (acct.profile ?? {}) as Record<string, unknown>;
  const now = riyadhClock(new Date());
  const today = now.slice(0, 10);
  const recordBase = serverLocalize(RECORD, locale);
  const typeName = (ty: string) => (TYPE_NAME[ty] ? tx(TYPE_NAME[ty].en, TYPE_NAME[ty].ar) : ty);
  const tryAgain = tx("Try again", "إعادة المحاولة");
  const sar = tx("SAR", "ريال");
  const failed = (
    <EmptyState role="alert" next={{ href: again, label: tryAgain }}>{OURS[locale] ?? OURS.en}</EmptyState>
  );
  // Invite friends (rentals 20261108160000): the account's code is made the first time it is asked for; no tile while the
  // database has none, referrals are switched off, or it cannot be read. Stats and Badges ask too: the Recruiter badge
  // counts the friends who rode.
  const referralR = rpcServer<unknown>("customer_referral", { ...a, p_make: true });
  const referralP = referralR.then((r) => (r.status === 200 ? r.data : null));
  // a read that did not answer (timed out, or the database failed): its open page says so with Try again, never "nothing here"
  const down = (r: { status: number } | null | undefined) => !!r && (r.status === 0 || r.status >= 500);
  // paying online (staging, 2026-11-10): the wallet's top-up and a gift card into it, where payments are open here
  const payCfg = paySettings(content);
  const payOnline = payCfg.enabled && payReady();

  // ── Account: the menu and the open page ──────────────────────────────────────────────────────────────────────────
  const accountMain = async () => {
    const shown: AccPage = page ?? ACC_DEFAULT_PAGE; // the page drawn beside the menu (on a phone /account shows the menu alone)
    const cal = calendarWords(locale);
    const dev = deviceIn((await cookies()).get(DEVICE_COOKIE)?.value), ua = ((await headers()).get("user-agent") ?? "").slice(0, 600);
    const ridersOn = ridersPageOn(content); // Riders I book for: while the Saved riders switch is on
    if (page === "riders" && !ridersOn) redirect(localHref(accHref("account"), locale)); // no such page then, as the app: the menu
    // Everything the rows say, read at once with the account's own session; each read that fails, or a database without
    // the function, leaves its row out (or says nothing on it), as the booking app hides what the server cannot answer for.
    // The sports riders added (sport_option_list), for the Sport row of a rider who competes and for the Sport page: asked
    // once, as soon as the sport answer is in, beside the other reads.
    const spP = rpcServer<unknown>("customer_sport", a);
    const spListP = spP.then((r) => {
      const x = r.status === 200 && Array.isArray(r.data) ? spOf(r.data[0]) : null;
      return x && (x.competes || shown === "sport") ? rpcServer<unknown>("sport_option_list", {}) : null;
    });
    const [aboutR, emR, spR, shR, ckR, walletR, referralRaw, ambR, volR, purR, wsR, cochR, calR, delR, rnR, unR, llR, updR, devR, refR, merchRow, spListR, waR, btR, resR, rdR, frR, mcR, orders, shopR] = await Promise.all([
      rpcServer<Record<string, unknown>[]>("customer_about", a),
      rpcServer<unknown[]>("customer_emergency", a),
      spP,
      // the T-shirt size (rentals 20261218160000): optional, its row once the database has the function
      rpcServer<unknown>("customer_shirt", a),
      // the birthday cake (rentals 20261218190000): its row for a member who is asked or anyone who has answered
      rpcServer<unknown>("customer_cake", a),
      rpcServer<unknown>("customer_wallet", a),
      referralP,
      rpcServer<Record<string, unknown>>("ambassador_mine", a),
      rpcServer<VolunteerMe>("volunteer_me", a),
      rpcServer<unknown[]>("customer_purchases", a),
      rpcServer<unknown[]>("customer_workshop_jobs", a),
      rpcServer<{ ok?: boolean; rows?: unknown[]; open?: boolean }>("company_challenge_mine", a),
      rpcServer<unknown>("calendar_link", { ...a, p_op: "peek" }),
      rpcServer<{ requested_at?: string | null }>("customer_deletion_request", { ...a, p_request: null }),
      // Notifications (the booking app's, 2026-11-13): ride news as on file (customer_consents, read with nothing to
      // record), how many updates are unread, and on Updates the list itself, in the page's language - reading it marks
      // every row read, so the menu's count then says none
      rpcServer<unknown>("customer_consents", { ...a, p_privacy: null, p_ride_news: null }),
      rpcServer<unknown>("customer_updates_unread", a),
      // the learn-to-ride ladder (learn_ladder): its row only for an account whose sign-up has a lesson
      rpcServer<unknown>("learn_ladder", a),
      page === "updates" ? rpcServer<unknown>("customer_updates", { ...a, p_lang: updLang(locale) }) : Promise.resolve(null),
      // the sign-ins on a new device (lib/device.ts), for a browser whose number is known: how many are unread, or the list
      !dev ? null : page === "updates" ? rpcServer<unknown>("customer_signin_news", { ...a, p_device: dev.id })
        : rpcServer<unknown>("customer_device_seen", { ...a, p_device: dev.id, p_ua: ua, p_ipad: dev.pad }, 1500),
      referralR, // (the one read above: how it answered, for the Invite page)
      merchHomeOn(), // read once a minute (lib/merch-server.ts); closed: no row
      spListP,
      // the open page's own reads, beside the menu's: Contact's WhatsApp number, Riding's blood type, My results
      shown === "contact" ? rpcServer<unknown[]>("customer_whatsapp", a) : null,
      shown === "riding" ? rpcServer<unknown>("customer_blood_type", a) : null,
      // only the owner's own: my_results and my_board_places, read with the account's session
      shown === "results" ? Promise.all([readMyResultsFor(acct), readBoardPlaces(acct)]) : null,
      // the riders the account saved (rentals 20261201230000): their row and their page
      ridersOn ? rpcServer<unknown>("customer_riders_list", a) : null,
      // the friends connected (rentals 20261231180000): their row and their page
      rpcServer<unknown>("customer_friends", a),
      // the member card (rentals 20270101150000) leads Account itself, never a page opened from the menu; a Community
      // member without a code on file is given one here. Anyone else, and a database from before it, gives none: nothing is drawn
      page ? null : rpcServer<unknown>("customer_member_card", a),
      // the online store's orders (staging; rentals 20261110150000): none listed while the database has none or cannot be read
      rpcServer<unknown>("customer_orders", a)
        .then((r) => (r.status === 200 && Array.isArray(r.data) ? r.data.map((x) => orderOf(x)).filter((x): x is Order => !!x && !!x.key) : [])),
      // the Marketplace's "My shop" row (market_shop_mine): only while the Marketplace is on, and only for an account
      // that has applied to open a shop
      !hidden.includes("marketplace") ? mkShopMine({ id: acct.id, token: acct.token }) : Promise.resolve(null),
    ]);
    const card = mcR?.status === 200 ? memberCardOf(mcR.data) : null;
    const noCard = !card && mcR?.status === 200 && (mcR.data as { ok?: unknown } | null)?.ok === true;
    const about = aboutR.status === 200 && Array.isArray(aboutR.data) ? (aboutR.data[0] ?? null) : null;
    const aboutOn = !!about; // gender, profession, company and how they heard: once customer_about answers (the app's 'workplace' in cust)
    // the emergency contacts (customer_emergency): the row and its page, unless the database has no such function
    const emRow = Array.isArray(emR.data) ? (emR.data[0] as Record<string, unknown> | undefined) ?? null : null;
    const emOn = emR.status === 200 && !!emRow;
    const em = emRow ? emState(emRow) : null;
    const emOf = (p: "" | "2"): EmRow | null => (emRow && S(emRow[`emergency${p}_name`]) ? { name: S(emRow[`emergency${p}_name`]), phone: S(emRow[`emergency${p}_phone`]), rel: S(emRow[`emergency${p}_relation`]) } : null);
    const riders = rdR && rdR.status === 200 ? savedRidersOf(rdR.data) : null;
    const pals = frR.status === 200 ? friendsOf(frR.data) : null;
    // the sport question (rentals 20261110233000): its row once answered or asked
    const sp = spR.status === 200 && Array.isArray(spR.data) ? spOf(spR.data[0]) : null;
    const shirtV = shR.status === 200 && Array.isArray(shR.data) ? shirtOf(shR.data[0]) : null;
    const ck0 = ckR.status === 200 && Array.isArray(ckR.data) ? cakeOf(ckR.data[0]) : null;
    const ck = cakeShown(ck0) ? ck0 : null;
    const ckw = cakeWords(locale);
    const wallet = walletR.status === 200 ? walletOf(walletR.data) : null;
    const referral = referralOf(referralRaw, today);
    const ambD = ambR.data;
    const amb: AmbMine | null = ambD && ambD.ok === true && ambD.ambassador === true
      ? { code: S(ambD.code), status: S(ambD.status), earned: Number(ambD.earned) || 0, balance: Number(ambD.balance) || 0, uses: Number(ambD.uses) || 0 } : null;
    const volunteer = volR.status === 200 ? volR.data : null;
    const purch = purR.status === 200 && Array.isArray(purR.data) ? purchasesOf(purR.data) : null;
    const jobs = wsR.status === 200 ? workshopJobsOf(wsR.data) : [];
    const jobsUp = upcomingJobs(jobs, today);
    // the next day booked, for the menu's row: the bikes already handed in are listed first, by a day that may have passed
    const jobNext = jobsUp.flatMap((j) => (j.date && j.date >= today ? [j.date] : [])).sort()[0];
    const coch = cochR.data && cochR.data.ok === true ? cochR.data : null;
    const cochRows: CompanyRow[] = (Array.isArray(coch?.rows) ? coch.rows : []).map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      const n = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
      return { id: Number(o.id) || 0, company: S(o.company), starts: S(o.starts_on), ends: S(o.ends_on), state: o.state === "soon" || o.state === "ended" ? o.state : "on",
        team: n(o.team), sessions: n(o.sessions), mine: n(o.mine) ?? 0, badge: o.badge === true };
    });
    const cochOn = !!coch && (cochRows.length > 0 || coch.open === true);
    const calOn = calfPeekOn(calR);
    const del = delR.data && typeof delR.data === "object" && "requested_at" in delR.data ? { at: delR.data.requested_at ?? null } : null;
    const nw = notifyWords(locale), lw = learnWords(locale);
    const rideNews = rnR.status === 200 ? rideNewsOf(rnR.data) : null;
    const updList = updR && updR.status === 200 ? updatesOf(updR.data) : null;
    const upd = unR.status === 200 ? unreadOf(unR.data) : null, newIns = page !== "updates" && devR?.status === 200 ? newSignIns(devR.data) : 0;
    const unread = updList ? 0 : upd === null ? newIns || null : upd + newIns;
    const ladder = llR.status === 200 ? ladderOf(llR.data) : null;
    const learnOn = !!ladder && ladder.learners.length > 0;

    // ── the menu ──
    const go = (p: AccPage) => localHref(accHref(p), locale);
    const dv = detailValues(prof, about as { profession?: string | null } | null, w, locale, (city) => city);
    const v = (x: RowValue | null | undefined) => (x && x.text ? x : null);
    const spAdded = sp?.competes && spListR?.status === 200 ? spOptionsOf(spListR.data) : [];
    const spValue: RowValue | null = !sp ? null : sp.competes === null ? { text: w.addX.replace("{0}", lcLabel(w.sport, locale)), add: true }
      : sp.competes ? { text: sp.feds.map((k) => (k === "other" && sp.other ? sp.other : spName(k, locale, spAdded))).join(" · "), add: false } : { text: w.no, add: false };
    const titles = titlesOf(locale);
    const row = (p: AccPage, icon: MenuRow["icon"], value?: MenuRow["value"]): MenuRow => ({ id: p, label: pageTitle(p, w, titles), icon, href: go(p), value: value ?? null });
    const cityVal = !dv.residence.add && S(prof.city)
      ? { ...dv.residence, node: <CityLabel city={S(prof.city)} country={S(prof.country)} locale={locale} /> } : dv.residence;
    const market = serverLocalize(MARKET, locale);
    const marketShop = serverLocalize(MARKET_SHOP, locale);
    const myShop = shopR && shopR.ok ? shopR.data.shop ?? null : null;
    const shopOn = storeOpen(content);
    // Gift cards only while the store sells one: /store/gift-card is not found without one (loadStore is kept a minute)
    const giftOn = shopOn && giftCards((await loadStore())?.products ?? []).length > 0;
    const sh = serverLocalize(SHOP, locale);
    const purchRow = row("purchases", "doc", purch?.rows.length ? { text: String(purch.total), add: false, node: <Sar n={purch.total} word={sar} /> } : null);
    const groups: MenuGroup[] = [
      { id: "details", title: w.grpDetails, rows: [
        row("personal", "person", v(dv.personal)), row("contact", "phone", v(dv.contact)), row("residence", "pin", v(cityVal)),
        ...(emOn ? [row("emergency", "people", em?.has ? { text: S(emRow?.emergency_name), add: false } : { text: w.addContact, add: true })] : []),
        row("riding", "bike", v(dv.riding)),
        ...(riders ? [row("riders", "group")] : []),
        ...(pals ? [row("friends", "people")] : []),
        ...(sp ? [row("sport", "run", spValue)] : []),
        // "Add" in amber while the member is asked; else what they chose
        ...(ck ? [row("cake", "cake", ck.choice ? { text: ck.choice === "pic" ? ckw.optPic : ckw.optName, add: false } : { text: w.addX.replace("{0}", lcLabel(ckw.title, locale)), add: true })] : []),
        // optional: "Add" in amber only while a booked ride asks it
        ...(shirtV ? [row("shirt", "shirt", shirtV.size ? { text: shirtV.size, add: false, ltr: true } : shirtV.asked ? { text: w.addX.replace("{0}", lcLabel(shirtWords(locale).title, locale)), add: true } : null)] : []),
        row("about", "info", v(dv.about)),
      ] },
      { id: "activity", title: w.grpActivity, rows: [
        // My results (2026-12-08, the booking app's Activity > My results): the account owner's own results and places
        row("results", "trophy"),
        ...(amb ? [row("ambassador", "flag", { text: amb.code, add: false, ltr: true })] : []),
        ...(volunteerCardShows(volunteer) ? [row("volunteer", "clock", Number(volunteer.hours) > 0 ? { text: hoursText(Math.round(Number(volunteer.hours) * 100) / 100, locale), add: false } : null)] : []),
        // staging: with the site's own store open, Purchases is Orders under Shopping (below)
        ...(!shopOn && (purch || orders.length) ? [purchRow] : []),
        // the Workshop row only while the Workshop page is on, or for a rider who has an appointment (staff switch it off)
        ...(!hidden.includes("workshop") || jobs.length ? [row("workshop", "wrench", jobNext ? { text: shortDay(jobNext, intlOf(locale)), add: false } : null)] : []),
        ...(cochOn ? [row("company", "briefcase", cochRows.length ? { text: cochRows.map((r) => r.company).join(" · "), add: false } : null)] : []),
        ...(!hidden.includes("club") ? [{ id: "club", label: w.clubCard, icon: "card" as const, href: localHref("/club#card", locale), out: true }] : []),
        ...(!hidden.includes("testimonials") ? [{ id: "testimonial", label: w.testimonial, icon: "star" as const, href: localHref("/testimonials/write", locale), out: true }] : []),
        // the Marketplace (2026-11-20), while its launch switch is on: the account's own listings, and its inbox with
        // the unread number (components/market/UnreadBadge.tsx); on staging with the store open, under Selling (below)
        ...(!shopOn && !hidden.includes("marketplace") ? [
          { id: "mk-listings", label: market.myListings, icon: "tag" as const, href: localHref(MK_MINE, locale), out: true },
          { id: "mk-inbox", label: market.inbox, icon: "chat" as const, href: localHref(MK_INBOX, locale), out: true, value: { text: "", add: false, node: <UnreadBadge where="account" /> } },
          // an account with a shop, or an application for one: its page, with the application's state
          ...(myShop && w4State(myShop) !== "none" ? [{ id: "mk-shop", label: marketShop.myShop, icon: "briefcase" as const, href: localHref(MK_MY_SHOP, locale), out: true, value: { text: marketShop.chip[myShop.status] ?? "", add: false } }] : []),
        ] : []),
        ...(learnOn ? [row("learn", "bike")] : []),
        // the MMC x KAUST collection and its My orders (the owner, 2026-12-02; app/[locale]/merch), while orders are open
        ...(merchRow ? [{ id: "merch", label: "MMC x KAUST", icon: "shirt" as const, href: localHref(MERCH_PATH, locale), out: true }] : []),
      ] },
      // staging (B08-A, the owner's pick 2026-12-01): with the site's own store open, two groups of their own. SHOPPING:
      // Orders (the Purchases page: the store's orders with the rest), Saved (the Saved page: the store's hearts, saved
      // Marketplace listings and saved searches) and Gift cards. SELLING, only while the Marketplace's switch is on: My
      // listings, Messages (its inbox, with the unread number) and Shop profile (My shop, else Open a shop).
      ...(shopOn ? [
        { id: "shopping", title: sh.grpShopping, rows: [
          { ...purchRow, label: sh.orders },
          // with the Marketplace on, a dot while any saved search has new listings (K12; MkSavedDot reads the account's searches)
          { id: "saved", label: sh.saved, icon: "heart" as const, href: localHref("/saved", locale), out: true, ...(!hidden.includes("marketplace") ? { value: { text: "", add: false, node: <MkSavedDot /> } } : {}) },
          ...(giftOn ? [{ id: "gift-cards", label: sh.giftCards, icon: "gift" as const, href: localHref("/store/gift-card", locale), out: true }] : []),
        ] },
        ...(!hidden.includes("marketplace") ? [{ id: "selling", title: sh.grpSelling, rows: [
          { id: "mk-listings", label: sh.myListings, icon: "tag" as const, href: localHref(MK_MINE, locale), out: true },
          { id: "mk-inbox", label: sh.messages, icon: "chat" as const, href: localHref(MK_INBOX, locale), out: true, value: { text: "", add: false, node: <UnreadBadge where="account" /> } },
          myShop && w4State(myShop) !== "none"
            ? { id: "mk-shop", label: sh.myShop, icon: "briefcase" as const, href: localHref(MK_MY_SHOP, locale), out: true, value: { text: marketShop.chip[myShop.status] ?? "", add: false } }
            : { id: "mk-shop", label: sh.openShop, icon: "briefcase" as const, href: localHref(MK_SHOP_APPLY, locale), out: true },
        ] }] : []),
      ] : []),
      { id: "settings", title: w.grpSettings, rows: [
        // Notifications: the unread updates' count, else ride news On or Off; shown once either has answered (on staging its
        // page also holds push notifications and Add to Home Screen)
        ...(rideNews !== null || unread !== null
          ? [row("notifications", "bell", unread ? { text: String(unread), add: false } : rideNews !== null ? { text: rideNews ? nw.on : nw.off, add: false } : null)] : []),
        ...(calOn ? [row("calendar", "cal")] : []),
        row("language", "globe", { text: localeInfo(locale).name, add: false }),
        row("password", "lock", { text: w.change, add: false }),
        ...(!hidden.includes("help") ? [{ id: "help", label: w.help, icon: "help" as const, href: localHref("/help", locale), out: true }] : []),
        { id: "support", label: w.support, icon: "chat", href: `https://wa.me/${TECH_WA}`, out: true, value: { text: TECH_SHOWN, add: false, ltr: true } },
        { id: "community", label: w.communityAsk, icon: "chat", href: `https://wa.me/${COMMUNITY_WA}`, out: true, value: { text: COMMUNITY_SHOWN, add: false, ltr: true }, under: true },
      ] },
    ];
    const tiles: MenuTile[] = [
      ...(wallet ? [{ id: "wallet", label: w.wallet, icon: "wallet" as const, href: go("wallet"), value: String(wallet.balance), node: <Sar n={wallet.balance} word={sar} /> }] : []),
      ...(referral ? [{ id: "invite", label: w.invite, icon: "gift" as const, href: go("invite"), value: referral.code, ltr: true }] : []),
    ];
    const delRow: MenuRow | null = del ? { ...row("delete", "trash", del.at ? { text: w.requested, add: true } : null), red: true } : null;

    // ── the open page ──
    const empty = <EmptyState>{walletWords(locale).empty}</EmptyState>;
    // nothing bought yet, nothing in the wallet yet: the way on is the dates (Experiences), while that page is on
    const dates = hidden.includes("experiences") ? null : { href: localHref("/experiences", locale), label: tx("See the dates", "المواعيد") };
    const pane = async (): Promise<React.ReactNode> => {
      switch (shown) {
        case "personal":
          return <AccPersonal key="personal" w={w} locale={locale} initial={{ name: acct.name, birth: S(prof.birth_date), nationality: S(prof.nationality), gender: S(prof.gender), photo: S(prof.photo) || null, aboutOn }} />;
        case "contact": {
          const wr = waR && waR.status === 200 && Array.isArray(waR.data) ? ((waR.data[0] ?? {}) as Record<string, unknown>) : null;
          const wa: WaState = wr ? { phone: S(wr.phone) || acct.phone, same: wr.whatsapp_same === true ? true : wr.whatsapp_same === false ? false : null, wa: S(wr.whatsapp) } : null;
          return <AccContact w={w} initial={{ email: acct.email, phone: acct.phone }} wa={wa} />;
        }
        case "residence":
          return <AccResidence w={w} locale={locale} initial={{ country: S(prof.country), city: S(prof.city) }} />;
        case "emergency":
          return emOn ? <AccEmergency w={w} initial={{ one: emOf(""), two: emOf("2") }} offerTwo={!!em?.two} own={acct.phone} /> : down(emR) ? failed : empty;
        case "riding": {
          const bt = btR;
          const bw = bloodTypeWords(locale);
          const blood = bt && bt.status === 200 && !emAbsent(bt) ? { label: bw.title, pick: bw.pick, unknown: bw.unknown, value: btOf(bt.data) ?? "" } : null;
          const ty = S(prof.type_preference);
          return (
            <>
              <AccRiding w={w} initial={{ type: ty === "Any" ? "" : ty, height: prof.height == null ? "" : String(prof.height) }} blood={blood} />
              {/* help when I arrive (card 64): what is ticked is asked for by the browser, never drawn into the page */}
              <ArriveHelp name={acct.name} w={arriveWords(locale)} t={{ save: w.save, saved: w.saved, remove: w.remove, close: shareWords(locale).close, conn: w.errConn, busy: w.errBusy }} />
            </>
          );
        }
        case "riders":
          // a booking made here keeps its riders only while the website's own switch is on: the empty page says so only then
          return riders ? <AccRiders key="riders" w={w} rw={(await savedRidersOn()) ? ridersWords(locale) : { ...ridersWords(locale), none: walletWords(locale).empty }} initial={riders.map((r) => ({ id: r.id, name: r.name,
            what: [r.bikeType ? typeName(r.bikeType) : "", r.heightCm ? `${r.heightCm} ${w.cm}` : ""].filter(Boolean).join(" · ") }))} /> : down(rdR) ? failed : empty;
        case "friends": {
          if (!pals) return down(frR) ? failed : empty;
          const names = kindNames(resolvePage(experiencesSchema, content, L).dates), wl = tx("Waitlist", "قائمة الانتظار");
          const at = pals.rides.length ? await loadTicketSessions([...new Set(pals.rides.map((r) => r.session))], acct) : null;
          return <AccFriends key="friends" w={w} fw={friendsWords(locale)} removeAsk={ridersWords(locale).ask} ref_={referralWords(locale)} code={pals.code}
            friends={pals.friends.map((r) => ({ id: r.id, name: r.name, what: [r.bikeType ? typeName(r.bikeType) : "", r.heightCm ? `${r.heightCm} ${w.cm}` : ""].filter(Boolean).join(" · ") }))}
            rides={pals.rides.map((r) => {
              const s = at?.get(r.session);
              return { id: r.id, name: r.name, can: r.can, what: [s ? s.title || names[s.kind] : "", shortDay(r.date, intlOf(locale)), r.waitlist ? wl : r.num ? `#${r.num}` : ""].filter(Boolean).join(" · ") };
            })} />;
        }
        case "sport": {
          if (!sp) return down(spR) ? failed : empty;
          // a list that cannot be read just now keeps the rider's own added sports: an empty one would drop them on Save
          const o = spListR;
          const added = o && o.status === 200 ? spOptionsOf(o.data) : sp.feds.filter((k) => k.startsWith("x_")).map((code) => ({ code, en: code, ar: null }));
          return <div className="acm-card acm-host"><SportCard initial={{ competes: sp.competes, feds: sp.feds, other: sp.other }} added={added} /></div>;
        }
        case "cake":
          return ck ? <div className="acm-card acm-host"><CakeCard initial={{ choice: ck.choice, pic: ck.pic }} name={acct.name} /></div> : down(ckR) ? failed : empty;
        case "shirt":
          return shirtV ? <div className="acm-card acm-host"><ShirtCard initial={shirtV.size} asked={shirtV.asked} /></div> : down(shR) ? failed : empty;
        case "about":
          return <AccAbout w={w} aboutOn={aboutOn} initial={{ profession: S(about?.profession), workplace: S(about?.workplace), heard: S(about?.heard_from), socials: prof.socials ?? null }} />;
        case "wallet":
          return wallet ? <div className="acm-card acm-host"><WalletCard wallet={wallet} locale={locale} next={dates} topup={payOnline && payCfg.topup ? { min: payCfg.topupMin, max: payCfg.topupMax } : null}
            giftCard={payOnline && sxSettings(content).giftWallet} /></div> : down(walletR) ? failed : empty;
        case "invite":
          return referral ? <div className="acm-card acm-host"><ReferralCard r={referral} locale={locale} /></div> : down(refR) ? failed : empty;
        case "ambassador":
          return amb ? <AccAmbassador w={w} a={amb} locale={locale} /> : down(ambR) ? failed : empty;
        case "volunteer": {
          // the open opportunities: asked for only here, and only while there is one
          const opR = Number(volunteer?.open_count) > 0 ? await rpcServer<VolunteerOpening[]>("volunteer_opportunities", a) : null;
          const openings = opR?.status === 200 && Array.isArray(opR.data) ? opR.data : null;
          return volunteerCardShows(volunteer) ? <><div className="acm-card acm-host"><VolunteerCard me={volunteer} locale={locale} book={dates?.href ?? null} /></div>
            <VolunteerMore me={volunteer} open={openings} locale={locale} today={today} title={w.volunteer} /></> : down(volR) ? failed : empty;
        }
        case "purchases":
          return (
            <>
              {orders.length > 0 && <div className="acm-card acm-host"><StoreOrders orders={orders} t={serverLocalize(STORE, locale)} w={serverLocalize(STORE_W5, locale)} today={riyadhToday()} locale={locale} /></div>}
              {purch?.rows.length || (!orders.length && !down(purR)) ? <AccPurchases rows={purch?.rows ?? []} total={purch?.total ?? 0} w={w} locale={locale} sarWord={sar} next={dates} /> : down(purR) ? failed : null}
            </>
          );
        case "workshop": {
          if (down(wsR)) return failed;
          const t = serverLocalize(WS_TRACK, locale);
          return <AccWorkshop up={jobsUp} past={pastJobs(jobs, today)} w={w} locale={locale} sarWord={sar} empty={walletWords(locale).empty}
            t={{ stages: t.stages, scheduled: t.scheduled, price: t.price, cancelled: t.cancelled, reference: tx("Reference", "رقم الطلب") }}
            request={hidden.includes("workshop") ? null : { href: localHref("/workshop", locale), label: tx("Request a service", "طلب صيانة") }} />;
        }
        case "company": {
          if (down(cochR)) return failed;
          const when = Object.fromEntries(cochRows.map((r) => [r.id, [r.starts, r.ends].filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d)).map((d) => fmtDayDate(d.slice(0, 10), locale)).join(spanDash(locale))]));
          // with nothing to show the page says so, unless a join link's code is being joined with (AccCompany)
          return <AccCompany w={w} rows={cochOn ? cochRows : []} open={cochOn && coch?.open === true} when={when} empty={walletWords(locale).empty} />;
        }
        case "results": {
          const [items, places] = resR ?? [null, null];
          if (items === null && places === null) return failed;
          return <AccResults locale={locale} items={items} places={places} year={Number(today.slice(0, 4))} failed={failed} />;
        }
        case "learn":
          return ladder && learnOn
            ? <AccLearn ladder={ladder} own={acct.name} w={lw} locale={locale} saturday={bookingLink(`${app.replace(/[?#].*$/, "")}?ev=community`, locale)} />
            : down(llR) ? failed : empty;
        case "notifications":
          // neither read answered: the page says so, never a blank
          if (unread === null && rideNews === null) return failed;
          return (
            <>
              {unread !== null && <UpdatesRow w={nw} unread={unread} />}
              {rideNews !== null && <RideNews w={nw} initial={rideNews} errConn={w.errConn} errBusy={w.errBusy} />}
              {/* staging: push notifications on this device, and Add to Home Screen */}
              <div className="acm-card acm-host"><PushToggle who={acct.id} /></div>
              <HomeScreen className="sxb-acct-home" />
            </>
          );
        case "updates": {
          if (updR && updR.status !== 200 && !emAbsent(updR)) return failed;
          if (updR && updR.status === 200 && !updList) return failed;
          const club = !hidden.includes("club");
          const label = { claim: nw.claim, bookings: bookingsWord(locale), account: w.account, community: nw.toCommunity, reserve: nw.toReserve, vol: w.volunteer };
          const dayOf = (at: string) => { const d = Number.isFinite(Date.parse(at)) ? riyadhClock(new Date(at)).slice(0, 10) : ""; return !d ? "" : d === today ? nw.today : shortDay(d, intlOf(locale)); };
          const rows: UpdView[] = (updList ?? []).map((m) => {
            const to = updateWhere(m.url, { club });
            return { id: m.id, kind: m.kind, title: m.title, body: m.body, unread: m.unread, day: dayOf(m.at),
              to: to ? { href: to.to === "vol" ? to.href : localHref(to.href, locale), label: label[to.to], out: to.to === "vol" } : null };
          });
          const at = new Map((updList ?? []).map((m) => [m.id, Date.parse(m.at) || 0]));
          const list = [
            ...newsOf(devR?.status === 200 ? devR.data : null).map((s) => ({ t: Date.parse(s.at) || 0, i: { s: { id: s.id, title: s.computer ? nw.newPc : nw.newPhone, day: dayOf(s.at), time: clockAt(s.at, locale), unread: s.unread } } })),
            ...rows.map((m) => ({ t: at.get(m.id) ?? 0, i: { m } })),
          ].sort((x, y) => y.t - x.t).map((x) => x.i);
          return <AccUpdates rows={list} w={nw} acts={w} />;
        }
        case "calendar":
          return calOn ? <div className="acm-card acm-host"><CalendarFeed host={calfHost(app)} lang={calfLang(locale)} words={cal} /></div> : down(calR) ? failed : empty;
        case "language":
          return (
            <ul className="acm-card acm-card-list acm-langs">
              {LOCALES.map((l) => (
                <li key={l.code}>
                  <Link href={accHref("language")} locale={l.code} hrefLang={l.html} className="acm-lang" aria-current={l.code === locale ? "true" : undefined}>
                    <bdi lang={l.html}>{l.name}</bdi>{l.code === locale && <AccIcon name="tick" size={18} />}
                  </Link>
                </li>
              ))}
            </ul>
          );
        case "password":
          return passkeys ? <><AccPassword w={w} /><div className="acm-card acm-host"><PasskeyCard /></div></> : <AccPassword w={w} />;
        case "delete":
          return del ? <AccDelete w={w} locale={locale} requestedAt={del.at} /> : down(delR) ? failed : empty;
      }
    };
    const title = pageTitle(shown, w, titles);
    const up = parentOf(shown);
    const H = page ? "h1" : "h2";
    return (
      <div className={`acm-split${page ? " acm-has-pg" : ""}${card ? " acm-has-mc" : ""}`}>
        {card && <MemberCard card={card} locale={locale} w={w} at={dayClock(began, locale, { weekday: "short", day: "numeric", month: "short" })} read={began} apple={isApple(ua, 0)} />}
        {noCard && <MemberCardGone />}
        <AccMenu label={w.account} tiles={tiles} groups={groups} current={page && (parentOf(page) ?? page)} logOut={w.logOut} del={delRow} add={w.add} />
        <section className="acm-pane" aria-labelledby="acm-pg-h">
          {page && <Link href={accHref(up ?? "account")} className={`acm-back${up ? " acm-back-up" : ""}`}><AccIcon name="back" size={18} />{up ? pageTitle(up, w, titles) : w.back}</Link>}
          <H className="acm-pg-h" id="acm-pg-h" tabIndex={-1}>{title}</H>
          <AccFocus key={`focus-${shown}`} target="acm-pg-h" />
          {await pane()}
        </section>
        {/* the header's dot goes by the count read here, as the menu's row does; a count that was not read says nothing */}
        {unread !== null && <UnreadSeen n={unread} comm={unreadCommOf(unR.data)} at={new Date().getTime()} />}
      </div>
    );
  };

  // ── Stats and Badges: the record, read from every night booked ───────────────────────────────────────────────────
  // (the kind of ride, whether it was free, whether staff approve it). Stats: Your rides, then more of it (RideMore) and the
  // badges earned; Badges: the closest badges and every badge. A community member's Helper path (customer_helper_path,
  // rentals 20261114082300; the booking app's F23): the card on Badges, the helper days under Rides led on Stats. Stats'
  // personal landmarks (F16): the first ride's anniversary card leads it for that week, and the kinds tried sit under By
  // event. My records (the booking app's _recHtml, 2026-11-18; lib/my-records.ts) follow Your rides on Stats.
  // My goal (lib/goal.ts, 2026-12-30) comes before Your rides, as in the app: the rider's own, read for Stats alone.
  // The nights booked, their sessions and every badge, read once for the strip on the card above and for these two pages
  let recordP: Promise<Awaited<ReturnType<typeof readRecord>>> | null = null;
  const recordRead = () => (recordP ??= readRecord());
  async function readRecord() {
    const [rows, badges, referralRaw, goalRaw] = await Promise.all([readBookings(acct!), loadBadgeData(acct!), referralP,
      view === "stats" ? rpcServer<unknown>("customer_goal", a) : Promise.resolve(null)]);
    if (rows === null) return null;
    // a goal reached gives its badge as it is read, which the badges asked for at the same moment may not have yet
    const goal = goalOf(goalRaw, today);
    if (goal?.fresh && !badges.mine.some((b) => b.slug === GOAL_BADGE)) badges.mine.push({ slug: GOAL_BADGE, at: today });
    const record = recordRows(rows);
    const recSessions = await loadRecordSessions(record.map((r) => r.sessionId), acct!);
    badges.referralRode = referralRodeOf(referralRaw); // the Recruiter badge counts these friends
    const allBadges = badgeList(record, recSessions, badges, today, acct!.profile ?? null);
    // the Blood Donation Visitor and Farmhouse Night badges are worded by their events' own words (content/blood-words.ts,
    // content/farm-words.ts), handed on only to one who holds them
    const recordText = { ...recordBase, names: { ...recordBase.names,
      ...(allBadges.some((x) => x.slug === "blood_visitor") ? { blood_visitor: bloodWords(tx).visitorBadge } : {}),
      ...(allBadges.some((x) => x.slug === "farmhouse_night" && x.on) ? { farmhouse_night: farmBadge(tx) } : {}),
      // the Tee Painting Workshop's too (content/paint-words.ts, 2026-11-24): for community members' eyes alone
      ...(allBadges.some((x) => x.slug === "tee_painting" && x.on) ? { tee_painting: paintBadge(tx) } : {}),
      // the Riyadh Marathon Build Up Race's too (content/rm10k-words.ts, 2026-12-24)
      ...(allBadges.some((x) => x.slug === "rm_buildup" && x.on) ? { rm_buildup: buBadge(tx) } : {}),
      // the AlUla Trail Race Trip's too (content/alula-words.ts, 2026-12-28): for community members' eyes alone
      ...(allBadges.some((x) => x.slug === "alula_trip" && x.on) ? { alula_trip: alulaBadge(tx) } : {}) } };
    return { rows, record, recSessions, badges, allBadges, recordText, goal, goalLate: goalDown(goalRaw) };
  }
  // The three newest badges and how many are held, along the foot of the profile card (card 65, lib/badge-strip.ts): a tap
  // opens Badges, whose page leaves it out. No badge, or a record that could not be read: the card as it was.
  const strip = async () => {
    const got = await recordRead().catch(() => null);
    const donated = new Map((got?.rows ?? []).flatMap((r) => (typeof r.donated_at === "string" && r.donated_at ? [[String(r.id), r.donated_at] as [string, string]] : [])));
    const b = got && badgeStrip(got.allBadges, got.record, got.recSessions, got.badges, today, acct.profile ?? null, donated);
    if (!b) return null;
    const names = got.recordText.names as Record<string, readonly string[]>;
    const name = (x: BadgeItem) => String((names[x.slug] && (!x.row || x.row.system !== false) ? names[x.slug][0] : (locale === "ar" && x.row?.name_ar) || x.row?.name) || x.slug);
    return (
      <Link href={accHref("badges")} className="acm-bd" aria-label={`${got.recordText.badges} ${b.n}/${b.of}: ${b.items.map(name).join(locale === "ar" || locale === "ur" ? "، " : ", ")}`}>
        {b.items.map((x) => <Medal key={x.slug} icon={x.icon} color={x.color} className="acm-bd-m" />)}
        <bdi className="acm-bd-n" dir="ltr">{b.n}/{b.of}</bdi>
        <AccIcon name="go" size={16} className="acm-row-go" />
      </Link>
    );
  };
  const recordMain = async (p: "stats" | "badges") => {
    const got = await recordRead();
    // no record from bookings that could not be read: every ride badge would read as not earned
    if (got === null) return <section className="ac-sec" aria-label={p === "stats" ? recordBase.stats : recordBase.badges}>{failed}</section>;
    const { rows, record, recSessions, badges, allBadges, recordText, goal, goalLate } = got;
    const d = resolvePage(experiencesSchema, content, L).dates;
    const names = { ...kindNames(d), petromin: tx("Petromin", "بترومين"), blood: bloodName(tx), farm: farmName(tx), fri: friName(tx), tyouth: tyouthName(tx), testride: testrideName(tx), t100r: t100Name(tx) };
    const enNames = { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), blood: BLOOD_NAME, farm: FARM_NAME, fri: FRI_NAME, tyouth: TYOUTH_NAME, testride: TESTRIDE_NAME, t100r: T100_NAME };
    const ticketText = serverLocalize(TICKET, locale);
    const anyBikes = p === "stats" ? record.filter((r) => r.type === "Any" && r.bikeId && (r.status === "done" || r.status === "active")).map((r) => r.bikeId as string) : [];
    // timesRaw: a race badge's time, for the Badges page alone (my_badge_times, rentals 20261230190000; a database without it: none)
    const [helperRaw, openKinds, bikeTypes, timesRaw] = await Promise.all([
      rpcServer<unknown>("customer_helper_path", a), p === "stats" ? loadOpenKinds(today, acct) : Promise.resolve(null),
      anyBikes.length ? loadBikeTypes(anyBikes) : Promise.resolve(new Map<string, string>()),
      p === "badges" ? rpcServer<unknown>("my_badge_times", a) : Promise.resolve(null)]);
    const helper = helperPathOf(helperRaw.data);
    const dur = { h: ticketText.durH, hm: ticketText.durHM, m: ticketText.durM };
    if (p === "badges") return (allBadges.length > 0 || helper) && (
      <section className="ac-sec" aria-label={recordText.badges}>
        <RideRecord part="badges" locale={locale} stats={null} led={0} badges={allBadges} t={recordText} typeName={typeName} dur={dur} reqs={badges.requests ?? null}
          share={{ first: firstNameOf(acct.name), rode: shareDays(record, recSessions, today), races: badgeRaces(timesRaw?.data) }} />
        {helper && <HelperPath locale={locale} path={helper} />}
      </section>
    );
    const stats = rideStats(record, recSessions, today);
    const led = ledRides(record, recSessions);
    const kindName = (k: RideKind) => names[k] || enNames[k] || k;
    const more = rideMore(record, recSessions, today, { type: typeName, kind: kindName, locale: intlOf(locale) });
    const anniv = anniversaryOf(stats?.first, today);
    const recs = myRecords(record, recSessions, (id) => bikeTypes.get(id) ?? null);
    // The season (staging's account parity, the booking app's _seasonDashboard): the rides that count as ridden, the week
    // streak and the next ride (on Bookings)
    const completed = record.filter((r) => rideCompleted(r, !!recSessions.get(r.sessionId)?.freeRide));
    const streak = weekStreak(completed.map((r) => r.date), today);
    // as Bookings lists them: nothing of the T100 race while staff have it switched off, and a place on a waitlist is no ride yet
    const t1On = t100On(content);
    const next = ticketGroups(rows.filter((r) => t1On || !isT100Id((r as { session_id?: unknown }).session_id)), today).find((g) => g.rows.some((r) => r.status !== "waitlist"));
    // a Farm House Night on offer is named to a community member alone (2026-11-13: "not to public")
    // and so is a Tee Painting Workshop (2026-11-23) and a Wednesday Community Ride (2026-11-25): lib/farm.ts MEMBERS_EYES
    if (openKinds && [...MEMBERS_EYES].some((k) => openKinds.has(k as RideKind)) && (await rpcServer<boolean>("community_member", a)).data !== true) for (const k of MEMBERS_EYES) openKinds.delete(k as RideKind);
    const tried = openKinds ? triedKinds(more.byKind.map(([k]) => k), openKinds) : [];
    return (
      <>
      <div className="ac-sec">
        <Season locale={locale} t={serverLocalize(ACCOUNT, locale)} rides={completed.length} streak={streak} pct={profilePct({ ...prof, name: acct.name, email: acct.email, phone: acct.phone })}
          next={next ? { date: next.date, today, href: localHref("/bookings", locale) } : null}
          book={hidden.includes("experiences") ? bookingLink(app, locale) : localHref("/experiences", locale)} />
      </div>
      <section className="ac-sec" aria-label={recordText.stats}>
        {anniv && <Anniversary locale={locale} years={anniv.years} first={anniv.first} firstLabel={recordText.first} line={annivLine(content, locale)} />}
        {!stats && !led && <p className="ac-none">{recordText.none}</p>}
        {(goal || goalLate) && <GoalCard locale={locale} first={goal?.goal ?? null} season={goal?.season ?? ""} failed={goalLate} today={today}
          w={{ ...goalWords(locale), change: w.change, save: w.save, saved: w.saved, cancel: w.cancel, errBusy: w.errBusy, errConn: w.errConn, retry: tryAgain }} />}
        <RideRecord part="stats" locale={locale} stats={stats} led={led} badges={[]} t={recordText} typeName={typeName} dur={dur} helper={helperLine(locale, helper)} />
        {recs && <MyRecords locale={locale} recs={recs} />}
        <RideMore locale={locale} more={more} t={recordText} typeName={typeName} kindName={kindName}
          earned={{ n: allBadges.filter((x) => x.on).length, of: allBadges.length, href: localHref(accHref("badges"), locale) }}
          tried={tried.length > 0 ? <TriedKinds locale={locale} kinds={tried} name={kindName} /> : null} />
      </section>
      </>
    );
  };
  // the record is the slow half (every night booked, then its sessions and badges): late, it follows the card and the switch
  const badgesFoot = view === "badges" ? null : strip().catch(() => null); // begun with the page, never what it waits for
  const main = view === "account" ? await accountMain() : await soon(recordMain(view), <WaitBlock locale={locale} />, inside(began));
  const photo = S(prof.photo);

  return (
    <div className={`ac ac-in acm${page ? " acm-in-pg" : ""}`}>
      <AccGuard w={w} />
      {notice}
      {!page && <h1 className="acm-sr">{view === "account" ? w.account : view === "stats" ? w.stats : w.badges}</h1>}
      {/* the profile card above the switch (the booking app's _accIdHtml): it opens Personal details */}
      <div className="acm-idc">
        <Link href={accHref("personal")} className="acm-id">
          {photo ? <img src={photo} alt="" className="acm-id-ph" width={56} height={56} decoding="async" /> : <span className="acm-id-ph acm-id-in" aria-hidden="true">{initialsOf(acct.name)}</span>}
          <span className="acm-id-txt"><span className="acm-id-n"><bdi>{acct.name}</bdi></span><span className="acm-id-s"><bdi dir="ltr">{acct.email || acct.phone}</bdi></span></span>
          <AccIcon name="go" size={16} className="acm-row-go" />
        </Link>
        {badgesFoot && await soon(badgesFoot, <span className="acm-bd" aria-hidden="true" />, inside(began))}
      </div>
      <AccountParts part={view} locale={locale} t={{ account: w.account, stats: w.stats, badges: w.badges }} />
      {main}
      {/* a badge just given or earned pops up once, as the booking app's account page pops it (BadgeCelebrate) */}
      <BadgeCelebrate locale={locale} short={profilePct({ ...prof, name: acct.name, email: acct.email, phone: acct.phone }) < 100} />
      <CompanyLink signedIn onPage={page === "company"} />
      {passkeys && <PasskeyOffer />}
      <FriendLink signedIn onPage={page === "friends"} />
    </div>
  );
}

