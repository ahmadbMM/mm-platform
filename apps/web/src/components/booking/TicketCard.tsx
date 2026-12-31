import { KindIcon } from "@/components/experiences/KindArt";
import { hasKindArt } from "@/lib/kind-theme";
import Qr from "./Qr";
import LiveQr from "./LiveQr";
import BfArrival from "./BfArrival";
import { careWords } from "@/components/care/Care.words";
import type { CareMine } from "@/lib/care";
import Countdown from "./Countdown";
import RaceRegQuestion from "./RaceRegQuestion";
import { xpKindsWords } from "@/components/xp/XpKinds.words";
import KtriKnow from "./KtriKnow";
import type { KtriTeamText } from "./KtriTeam";
import WalletPay from "./WalletPay";
import { TicketPayCancel, TicketPayNow } from "@/components/pay/TicketPay";
import { NOT_PAID_ONLINE, refundable } from "@/lib/pay/settings";
import { walletWords } from "@/components/account/Wallet.words";
import { walletDue } from "@/lib/wallet";
import VlTicket from "./VlTicket";
import WalletBadges from "@/components/experiences/WalletBadges";
import KtbusKnow from "./KtbusKnow";
import KtbusGate from "./KtbusGate";
import KtbusDocs from "./KtbusDocs";
import KtbusOffer from "@/components/xp/KtbusOffer";
import { ktbusWords } from "@/components/xp/Ktbus.words";
import { KTB_BANK, ktbDocsShown, ktbGateAsk, ktbHold, ktbRef } from "@/lib/ktbus";
import type { T } from "./tickets.text";
import { codeWords } from "./Code.words";
import { BLOOD_PLATE_SIZE, bloodPlate } from "@/content/blood-plate";
import type { BloodWords } from "@/content/blood-words";
import { intlOf } from "@/i18n/locales";
import { dayClock, dayText } from "@/lib/clock";
import { spanText } from "@/lib/span-text";
import { vlDivKm, vlDivName, vlEdOf, vlIsDbl } from "@/lib/vlap";
import { ahDivName, ahHold } from "@/lib/arena";
import { isBloodId, type BloodReward } from "@/lib/blood";
import { AH_BANK, vlBankWords, vlKaminCase, vlKaminView, vlTicketAmount, vlTicketView, type VlCode } from "@/lib/vl-ticket";
import { timesText, type RideKind } from "@/lib/rides";
import { heightToSize } from "@/lib/booking";
import { isNonBike } from "@/lib/bike-kinds";
import { yogaKnow } from "@/lib/yoga";
import { paintKnow } from "@/lib/paint";
import { alHold } from "@/lib/alula";
import { FARM_MARK } from "@/lib/farm";
import { T100_CODE, T100_REG_URL, isT100Relay, t100RaceText } from "@/lib/t100";
import T100Team from "./T100Team";
import T100Bike from "./T100Bike";
import type { T100Words } from "@/content/t100-words";
import { KTRI_MARK, KTRI_REG_URL, KTRI_REPORT, ktriBike, ktriBikeText, ktriRaceOpts, type TriTeam } from "@/lib/ktri";
import { igUrl } from "@/lib/instagram";
import { genderChip } from "@/lib/session-gender";
import BuBib from "@/components/rm10k/BuBib";
import { BU_MAP_URL, BU_RACE_URL, buRegText, isBu } from "@/lib/rm10k";
import { DEFE_RACE_URL, raceRegAsked, rowCodes, type CodeKind, addonLines, addonsCost, lockerText, type TicketLocker, type OwnLocker, bookingRef, ticketTypeShown, bfIn, breakfastFor, cdLine, codeReady, qrTone, countdownMoments, dayWord, fmtClock, icsFor, icsPin, icsPlace, kmText, meetsAt, partnerPlace, meetHeld, moreLikely, queueNumbers, revealWhen, spotHeld, ticketLook, wlCollectTime, ticketStages, venueOf, venueText, type AddonItem, type Cue, type TicketRoute, type TicketRow, type TicketSession, satNumOk, BOOTH_APPLE, BOOTH_DIR, todayCode, lockerChip } from "@/lib/tickets";
import { TickIcon } from "@/components/site/Icons";
import { Sar, sarText } from "./Sar";
import { TicketClock, TicketDir, TicketMore, TicketVenue } from "./TicketParts";
import { helpAboutHref } from "@/lib/help-about";
import TicketComing from "./TicketComing";
import TicketBikeReport from "./TicketBikeReport";
import TicketHelp from "./TicketHelp";
import { comingWords } from "./Coming.words";
import { deskNoteWord } from "./DeskNote.words";
import { bikeReportWords } from "./BikeReport.words";
import { rideHelpWords } from "./RideHelp.words";
import RidePhotos from "./RidePhotos";
import { safetyWords } from "./SafetyFeedback.words";
import { comingCancelLink, stillComing } from "@/lib/still-coming";
import { bikeReport, bikeSwap } from "@/lib/bike-report";
import { alsoTypes, appleDir, bringList, gatherAt, groupFacts, hereView, mapsDir, rideSaid, sendRows, setAside, splitable, typesOut, wlNone } from "@/lib/ticket-plus";
import { RH_BIZ } from "@/lib/ride-help";
import { jccNumbers } from "@/lib/jcc-numbers";
import PlacePop from "@/components/place/PlacePop";
import "@/components/booking/ticket-styles";
import "@/components/place/place.css";
import { KeepTicket } from "./KeepTicket";
import { keptUntil, type KeptTicket } from "@/lib/offline";
import TicketAgain from "./TicketAgain";
import TicketSend from "./TicketSend";
import TicketWait from "./TicketWait";
import { bringTicks, placeView, placeWords, privacyTicks, whoWords, type TicketPlus } from "./TicketPlusParts";
import { rideHelp } from "@/lib/ride-help";
import TicketRoutePage from "./TicketRoutePage";
import TicketManage from "./TicketManage";
import TicketTypeOut from "./TicketTypeOut";
import TicketLockers from "./TicketLockers";
import { manageWords } from "./Manage.words";
import { routePageWords } from "./RoutePage.words";
import "@/components/experiences/new-route.css";
import NewRoute from "@/components/experiences/NewRoute";
import { newRouteWords } from "@/components/experiences/NewRoute.words";
import type { NewRouteView } from "@/lib/new-route";
import { gpxFileName, type RoutePage } from "@/lib/route-track";
import TicketRecap, { type Recap } from "./TicketRecap";
import Ltr from "@/components/site/Ltr";
import RainWarning from "@/components/site/RainWarning";
import { rainOn } from "@/lib/rain-warning";
import TicketSelfCheckIn from "./TicketSelfCheckIn";
import { satRideWords } from "./SatRide.words";
import { satTkChip, satTkRoute } from "@/lib/sat-selfci";

// The booking app's ticket (renderBookingTicket), for My Account: the same card, the same rules.
// Its actions are the booking app's own, made here on the website since 2026-11-19 (the user: "make sure all customers
// can do everything they want in the booking app to do it on the main website"; TicketManage.tsx): Edit, Move to another date,
// Add-ons, Add a locker and Cancel (Leave waitlist) open centred dialogs in the app's words, and a locker on the booking
// has Change and Remove on its line (TicketLockers.tsx), each through the booking app's token-checked functions. A Run for Her ticket (2026-10-05) says "Runner number",
// lists each runner's distance where a ride lists the bike type, and is never changed, only
// cancelled ("A run booking is never modified"). A Victory Lap ticket (2026-10-17) says "Athlete number",
// the race and division where a ride shows the bike type, the team's code and the partner (Doubles), the
// T-shirt and 5 km time, and "Do you already have a ticket, or would you like to buy one?" (VlTicket), on its own look (white, the race's logo, a
// checkered strip down the end edge: the booking app's th-vlap); its details change in the booking app.
// A DEFE 5KM Run ticket (2026-10-18) is a run's too - "Runner number", 5 km, cancel only - on Defe's own
// look (white with Defe's blush, its logo: the booking app's th-defe5k), with when the kits go out and the
// race starts, and "Have you registered for the race?" (RaceRegQuestion) while the place is still to run.
// A session for men only or women only, and a pool session open to both, says so on a chip under its time and
// place (the owner, 2026-10-27; lib/session-gender.ts).
// An Arena Heros ticket (2026-10-28; lib/arena.ts) says "Athlete number", the race (a team of 2 women or 2 men)
// and the division where a ride shows the bike type, the team's code and the partner, when the organiser's heat
// times come, and that how to pay will be announced; black with red where the night ticket is neon, the hall's lamps
// across its top and the organisers' logo, cut from their poster (2026-10-29, as the booking app's ticket). No wallet
// pass, no ticket question, never the booth; its details change in the booking
// app (Change details) and it is never edited or rescheduled here.
// A Blood Donation ticket (2026-11-03; lib/blood.ts) says "Donor number" under the hosts' plate, on its own look (white
// and crimson: the booking app's th-blood), with the short rules, what confirmed donors get, and their free ride's code
// once staff have confirmed the donation. Never a price, a total or a pay line, no wallet pass, no Edit or Reschedule;
// Cancel stays. Its words come from the page (`blood`), not from T: that dictionary goes to every page's browser.
// After the booking app's Bookings page research (2026-11-10): the date on one start-aligned line under the number and
// the place on one more; on the ride's day the code drawn large under the number (todayCode); the route and the
// add-ons behind one Details row (TicketMore); Calendar and Directions side by side with a square Share at the end of
// their row, the Live map on a row of its own; the circuit's Directions at the booth, with Apple Maps offered on an
// iPhone (TicketDir); a waitlist's cancel says Leave waitlist.
// A yoga ticket (2026-11-12; lib/yoga.ts) wears the booking app's "Sunset Hatha" look (its th-yoga): cream in every state
// with the low sun's glow along its foot, the mark as its logo, its number in Marcellus, clay where the night ticket is
// neon; who leads it, the level and what to bring while it is ahead; a free place says Free for its total, never a price of
// 0 for each participant. Its wallet pass is offered as the pool's is (the booking app's passes know yoga).
// A Farm House Night ticket (2026-11-13; lib/farm.ts) wears the booking app's "Harvest Supper" look (its th-farm): cream in
// every state with the feathers' glow along its foot, the mark as its logo, its name in Rubik 800 rust where the night
// ticket is neon; its two times are Arrival and Dinner, never Gathering and Start, and no "Gathering at" line under the
// place; it lists the member and their family by name under Participants and says Free for its total, as any ride staff
// approve. Unlike the Saturday ride it keeps Edit (and Reschedule), as the booking app's ticket does, so the member adds
// or drops family members there. Its wallet pass is offered as the pool's is (the booking app's passes know the farm).
// A session that carries its venue's Instagram (bike_slots._ig, 2026-11-13; lib/instagram.ts), the Farm House Night's
// @thefarmhouse.jed first, links it under the place while the night is ahead, in a new tab.
// A KAUST Triathlon ticket (2026-11-22; lib/ktri.ts) wears the booking app's "Red Sea Dawn" look (its th-ktri): the sky going
// pale to white with the sea along its foot, the sun-over-the-water mark as its logo, blue where the night ticket is neon;
// while it is ahead it says when to report and where (6 AM at KAUST Urban Beach), the member's race with its start and
// distances and Change, or "Pick your race" with the five (KtriKnow, through customer_set_tri_race), the gate pass for
// anyone not living at KAUST, then "Have you registered through the KAUST Triathlon registration website?" as the DEFE
// run's ticket keeps it (No shows the race's registration website, no code). Free, no price of 0 for the participant;
// cancel only, as one place per account with no bike; its wallet pass is offered as yoga's is. A visitor's ticket (2026-12-01,
// tri_race 'visitor') says when to report, "Coming as: Coming to watch and cheer" and the gate pass, no race, no bike and no
// race question; a relay racer's adds the team box (KtriTeam: the code, who does which leg, start, join, change, leave).
// A Tee Painting Workshop ticket (2026-11-23; lib/paint.ts) wears its "Paint Splash" look: a white canvas in every state with
// drops of the palette along its foot, the mark as its logo, the palette's indigo where the night ticket is neon; it says
// what it is while it is ahead, Red Mug Caffe with its own map for Directions and in its calendar entry, and its price for
// the participant and the total (130 SAR), "Pending" (never "Pay at the booth") until the bank transfer the ticket asks for
// since 2026-12-30 is confirmed, no Wallet switch, no add-ons; cancel only, as one place per account with no bike. Its wallet pass is offered, as
// the booking app's (2026-12-20).
// "Need help?" (2026-11-16; lib/ride-help.ts, TicketHelp) stands above "Report a bike problem" on a booking that holds a
// place, from an hour before the session until 3 hours after it, never on the Blood Donation event: WhatsApp us with what
// is wrong, the rider, the session and their location; Call us; the ambulance.
// After the booking app's Bookings research (bk9, 2026-12-09; its report "Bookings tickets and Wallet pass", items 1-9 and 11-13,
// the owner's answers Q2, Q4, Q6; the site keeps its own event colours, no new themes): the number said once (no "Riders · #n"
// line, no #n chip on a one-rider ticket, a party's run "#53–55"); one Total with its locker and add-ons and how it is paid
// (Pay at the booth, Paid, On the house) beside it, a party's rows saying their amounts only when they differ; the locker as
// one chip; Directions, the Live map, the Wallet and More on the face, Calendar, Share, the changes and Cancel in More's
// centred pop-up (TicketManage); a waitlist ticket leads with "On the waitlist", no number and no amount, its QR kept; one
// numeral style on every look; the KAUST race picked in a pop-up and the blood drive's rules under Details; each fact once
// (no "Gathering at" under the place where the times say it); "Awaiting approval" where a code waits on staff, a long title
// clamped to two lines and said whole under Details; the booking's reference printed under its code; a ticking Riyadh clock
// under the ride day's large code; a QR named for what it is ("Check-in code to scan at the booth") and the ticket's small links 44px tall.
// The booking app's ticket as it is drawn today (the owner, 2026-12-20: "make sure even booking cards and apple pass booking cards
// look exactly the same"; booking.css "THE BOOKING APP'S TICKET, AS IT IS DRAWN TODAY"): every ticket in its event's colours in every
// state, the event's mark at its head (TK_MARK) and on the white tickets the kind's drawn mark (KMARK), the site's own faces throughout, the code
// drawn as the booking app draws it (rounded eyes in a quiet zone, Qr look="ticket"), the status word in the code's corner (On
// bike, Complete), a circuit rider's type, height and size on one line, the confirmed box with its line, the Total with how it
// stands beside the word and the amount at the end, the Live map first on its own row, the buttons' marks over their words on a
// phone, and the Wallet's Add to Apple Wallet (or Google Wallet) as the booking app's own button. Today and Tomorrow before the
// date, nothing further off.
// Since 2026-12-30 (the owner's picks 53, 54 and 56): the place's name is the way there, as the Directions button is; before
// the ride's day an Apple device's Add to Apple Wallet leads the buttons, on the day Directions does; More holds Help.
export type TicketText = (typeof T)["en"];
type Props = {
  locale: string;
  /** Today in Riyadh (YYYY-MM-DD): the ride's day leads with Today, Tomorrow and the neon line. */
  today: string;
  rows: TicketRow[];
  session: TicketSession | undefined;
  /** The ride's name as the site says it: a ride that shows no number shows this instead. */
  name: string;
  cue: Cue;
  t: TicketText;
  /** The Experiences dates' own words for a ride that gathers: "Gathering", "Start". */
  gather: string;
  start: string;
  typeName: (type: string) => string;
  /** live: the live ride map (/live?session=), on the day of the ride only. share: what Share sends as its link
   *  (lib/tickets.ts shareLink), none for no Share. bookings: the booking app's My Bookings, the calendar entry's URL. */
  links: { edit: string | null; manage: string; place: string | null; live?: string | null; share?: string | null; bookings?: string | null;
    /** "Safety feedback" (lib/safety-feedback.ts): the booking app's form for this booking, while it ended under 7 days
     *  ago; null or absent for none. */
    safety?: string | null;
    /** Help in More (lib/help-about.ts): the Help page's address and its name; null or absent while the page is off. */
    help?: { href: string; label: string } | null;
    /** "Photos" (lib/ride-photos.ts): the pictures of a session the rider rode, on a past card; null or absent for none. */
    photos?: string | null };
  /** The route the ride follows (ticketRoute): a Routes page item, or the circuit drawn; null for none. */
  route?: TicketRoute | null;
  /** The bike handed over tonight, by name, when the public key can see it. */
  bikeName?: string | null;
  /** A ride tonight that is over: the booking app's past card (no code, calendar, directions,
   *  Wallet or changes), with the night's steps and how long they rode. */
  past?: boolean;
  /** The server's clock when it drew the page (the countdown's first line). */
  now: number;
  /** The booking (and the party's rows) a wallet pass is made for (WalletButton: Apple's or Google's); null for none.
   *  `apple`: the page was asked for by an Apple device, whose button is drawn with the page. */
  wallet?: { bookingId: string; groupIds: string[]; apple?: boolean } | null;
  /** Paying online (2026-11-10): open on this site, the refund rule, and today in Riyadh. Absent: no Pay now, and Cancel goes to the booking app. */
  online?: { open: boolean; refundDays: number; today: string } | null;
  /** The calendar entry's reminders, minutes before the start (the website's confirmation: 12 h and 1 h, EF15); absent: 2 h. */
  alarms?: number[];
  /** Edit, Reschedule and Cancel under the card (My Account); false on the booking's own
   *  confirmation on Experiences, which is the booking app's renderOneTicket (none there). */
  manage?: boolean;
  /** The add-ons' items by id, their names and today's prices (lib/ticket-addons.ts); null when the
   *  inventory could not be read. */
  addonItems?: Map<string, AddonItem> | null;
  /** the account's lockers by booking (customer_lockers): a locker line says its period and number */
  lockers?: Map<string, TicketLocker> | null;
  /** the rider's own lockers that evening with no booking behind them (ownLockersOf): named on the ticket too */
  ownLockers?: OwnLocker[] | null;
  /** Victory Lap (and Arena Heros): each team booking's partner by first name, by booking id (customer_vl_teams);
   *  a booking without one has no partner named. */
  vlPartners?: Map<string, string> | null;
  /** The members' discount code of a Victory Lap date paid on the organiser's website, when the caller already holds the
   *  database's answer for this account (null: none); left out, the ticket asks for it itself (VlTicket). */
  vlCode?: VlCode | null;
  /** Drawn right after its booking: Victory Lap's last step opens by itself (VlTicket.tsx). */
  fresh?: boolean;
  /** The KAUST Triathlon's relay teams (customer_tri_teams, 2026-12-01): each booking's team code, the rider's legs and each
   *  teammate's first name and legs, by booking id; a booking not in it shows its own code and legs, no teammates yet. */
  ktTeams?: Map<string, TriTeam> | null;
  /** The Saudi Arabia T100 race's words (2026-12-09; content/t100-words.ts, the server's: the page hands them on with a
   *  booking on one, and never to the booking steps' browser). */
  t100?: T100Words | null;
  /** The rider's wallet balance when it was read, else null: no wallet line on the ticket (2026-11-02). */
  balance?: number | null;
  /** The Blood Donation event: its words (content/blood-words.ts), and each booking's free ride by booking id
   *  (customer_blood_rewards), null or missing where there is none. */
  blood?: { words: BloodWords; rewards: Map<string, BloodReward> | null } | null;
  /** "Report a bike problem" (2026-11-13): the bikes' names by id, read only when a booking holds more than one (its
   *  pop-up asks which); a name not read is said as "Bike 1", "Bike 2". */
  bikeNames?: Map<string, string | null> | null;
  /** The route's own page (2026-11-13, lib/route-track.ts routePageOf): its stored line and turn points, opened from
   *  the route's block by Route details; null when nothing is stored for the route. */
  routePage?: RoutePage | null;
  /** A Saturday date's new route (lib/new-route-server.ts, 2026-12-25): each group's distance and turn, once it may be told. */
  newRoute?: NewRouteView | null;
  /** The signed-in account's name, which "Need help?"'s WhatsApp message gives first (the booking app's _rhOpen: the
   *  account's, else the booking's); the first rider's when not given. */
  account?: string | null;
  /** The site's ride price for each bike type (ride_prices), which a KAUST Triathlon member's rented bike is paid at the
   *  Sharafeyah branch; absent or missing a type: its price is not said. */
  typePrices?: Record<string, number> | null;
  /** My Bookings under the rebuilt Experiences (the owner's picks of 2026-12-01; absent, the ticket is exactly as it was):
   *  `soon` is what stands before a date further off than tomorrow ("In 3 days", XF15); `note` the label over the rider's
   *  own note ("Note for the booth", XQ03); `recap` a finished session's place in the rider's own count and the button
   *  to the kind's next date (XF09, on a past card). */
  xp?: { soon?: string; note?: string; recap?: Recap | null } | null;
  /** A KAUST Triathlon ticket: where KAUST Triathlon Transport is booked ("Need a ride to KAUST?", 2026-12-02), while the
   *  account holds no live transport booking and a transport date is open to it (lib/ktbus.ts ktbOffer); none otherwise. */
  ktbusHref?: string | null;
  /** The AlUla Trail Race Trip's stay, said in the page's language in place of a time of day ("Check-in 21 Jan · Check-out
   *  23 Jan"; lib/alula.ts stayText, 2026-12-28): the server's words, so the page hands it in. None on any other kind. */
  stay?: string | null;
  /** Care (2026-12-03, lib/care.ts careMineOf): on the rider's next ticket, what the team promised after a low rating
   *  ("Hold a Road M") and a code they gave that is not used yet, from customer_care_mine; none, no line. */
  care?: CareMine | null;
  /** The rider's own ride codes' tag pictures (codeTagsOf): drawn beside the code. */
  codeTags?: Record<string, string> | null;
  /** Self check-in on a Saturday ride (2026-12-13, lib/sat-selfci.ts): the booking it checks in and the window on the
   *  ride's day (ms), given by the page only to a Community member with an approved place today while sat_selfci_window
   *  is on; none, no button. */
  selfci?: { booking: string; from: number; to: number; pt?: boolean } | null;
  /** Whether the rider is a Community member, asked by the page only when a Saturday ride's ticket is on it: that
   *  ticket's code is the member's green or the usual ink (lib/tickets.ts qrTone). */
  member?: boolean | null;
  /** The enhancements of 2026-12-25 (TicketPlusParts.tsx): a ticket ahead on My Bookings; none, the ticket as it was. */
  plus?: TicketPlus | null;
};

/** The team's promise and code on the rider's next ticket (Care): "From our team: Hold a Road M · Code CR7K2M9Q: half price". */
function CareLine({ care, locale }: { care: CareMine; locale: string }) {
  const w = careWords(locale);
  const code = care.code ? (care.remedy === "free" ? w.codeFree : w.codeHalf).split("{0}") : null;
  return (
    <p className="tk-line tk-care">
      <span className="tk-care-k">{w.fromTeam}</span>
      {care.promise && <bdi className="tk-care-v">{care.promise}</bdi>}
      {code && <span className="tk-care-v">{code[0]}<bdi className="tk-care-code" dir="ltr">{care.code}</bdi>{code[1] ?? ""}</span>}
    </p>
  );
}

// the booking app's _cuIc pin and _TK_LIVE_IC, outlined at 1.75 as its buttons draw them
const Pin = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21.2s-6.6-5.7-6.6-11.1a6.6 6.6 0 0 1 13.2 0c0 5.4-6.6 11.1-6.6 11.1z" /><circle cx="12" cy="10.1" r="2.3" />
  </svg>
);
const Live = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="10" r="2.4" /><path d="M7.2 14.8a6.8 6.8 0 1 1 9.6 0" /><path d="M4.4 17.6a10.8 10.8 0 1 1 15.2 0" />
  </svg>
);
// An amount as riders read it in the booking app (_sar), as text inside a sentence; on its own it is <Sar> (./Sar.tsx),
// whose sign a screen reader reads as a word.
const sar = sarText;

/** The relay team box's words (KtriTeam) from the ticket's (the booking app's ktTeam*, ktLeg*, ktErr*, ktYou, ktMate). */
const ktTeamText = (t: TicketText): KtriTeamText => ({
  teamK: t.ktTeamK, share: t.ktTeamShare, copy: t.ktTeamCopy, copied: t.ktTeamCopied, you: t.ktYou, mate: t.ktMate, need: t.ktTeamNeed, allDone: t.ktTeamDone,
  legsEdit: t.ktTeamLegsEdit, leave: t.ktTeamLeave, left: t.ktTeamLeft, saved: t.ktTeamSaved, made: t.ktTeamMade, joined: t.ktTeamJoined, none: t.ktTeamNone, set: t.ktTeamSet, cancel: t.vtBack,
  q: t.ktTeamQ, newT: t.ktTeamNew, newD: t.ktTeamNewD, joinT: t.ktTeamJoin, joinD: t.ktTeamJoinD, codeL: t.ktTeamCodeL, legsQ: t.ktLegsQ, legsNote: t.ktLegsNote,
  swim: t.ktLegSwim, bike: t.ktLegBike, run: t.ktLegRun, raceSet: t.ktTeamRaceSet,
  errTeam: t.ktErrTeam, errCode: t.ktErrCode, errLegs: t.ktErrLegs, errLegs2: t.ktErrLegs2, errNoTeam: t.ktErrNoTeam, errFull: t.ktErrFull, errLeg: t.ktErrLeg, errBusy: t.ktErrBusy, failed: t.rrFailed,
});

// The Jeddah Corniche Circuit, drawn from OpenStreetMap (© OpenStreetMap contributors, ODbL): the
// Formula 1 ways chained into one loop, simplified, north up, the start marked (the booking app's JCC_TRACK).
const JCC_TRACK = "M12.9 71.4 11 69.3 10.4 66.7 10.7 64.5 12.7 60.9 12.9 58.7 11.7 54.8 8.5 51.6 8.4 45.7 9.8 43.1 12.8 41.8 14 40.4 16.6 30.6 16.8 24.8 15.8 6.2 14.7 4.7 13.1 4 10.8 4.7 9.7 6.1 9.4 9.9 13.1 17.2 13.5 23.5 10.6 31 9.8 36.1 5.4 38.7 4.3 41.1 4.3 48 8.3 59.2 9.2 70.6 13.7 79.4 15 84.7 15.1 90.6 14.1 96.6 15 98.4 17.9 101.4 19.2 106.6 18.7 108.9 14.4 117.5 13.4 121.9 13.7 127.1 16.5 136.6 21.3 144.7 25.9 148.9 33.2 153.9 35 153.7 36.1 151.9 31.3 130.1 20.3 97.5 19.3 96.6 17.3 97.2 16.2 96.1 17.7 90 17.8 87.5 15.5 72.6Z";
const Tick = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

// The mark of each kind of code a booking used (the booking app's _CODE_IC, 2026-11-08): the friend's invite, the free ride
// (a gift), the bonus (a star), the blood donation (a drop), a volunteer's free ride (a raised hand, as on the Volunteer
// badge, 2026-11-09), a promo code (a tag), a Saturday ride code (a ticket).
const CODE_MARK: Record<CodeKind, React.ReactNode> = {
  rw: <><circle cx="9.4" cy="8.2" r="3.4" /><path d="M3.4 19.8c.6-3.4 3-5.4 6-5.4s5.4 2 6 5.4M18.6 7.4v6.2M15.5 10.5h6.2" /></>,
  rf: <><rect x="3.6" y="8.4" width="16.8" height="4.2" rx="1" /><path d="M5.2 12.6v6.6a1.2 1.2 0 0 0 1.2 1.2h11.2a1.2 1.2 0 0 0 1.2-1.2v-6.6M12 8.4v12M12 8.4C10.9 5.6 8.4 4 7 5.1c-1.3 1-.1 3.3 5 3.3zM12 8.4c1.1-2.8 3.6-4.4 5-3.3 1.3 1 .1 3.3-5 3.3z" /></>,
  rb: <><circle cx="12" cy="12" r="8.6" /><path d="M12 7.2l1.44 2.92 3.22.47-2.33 2.27.55 3.2L12 14.56l-2.88 1.5.55-3.2-2.33-2.27 3.22-.47z" /></>,
  bd: <path d="M12 3.4s-6.2 6.5-6.2 10.8a6.2 6.2 0 0 0 12.4 0C18.2 9.9 12 3.4 12 3.4z" />,
  vl: <path d="M8.6 12.4V6.2a1.5 1.5 0 0 1 3 0v5M11.6 11V4.6a1.5 1.5 0 0 1 3 0V11M14.6 11.2V6.4a1.5 1.5 0 0 1 3 0v7.8c0 3.9-2.5 6.6-6 6.6-2.5 0-4.1-1.2-5.3-3.2l-2.2-3.8a1.5 1.5 0 0 1 2.5-1.7l1.4 1.9" />,
  wp: <><circle cx="12" cy="12" r="8.6" /><path d="M12 7v5l3.4 2" /></>,
  promo: <><path d="M3.5 12.3V5a1.5 1.5 0 0 1 1.5-1.5h7.3l8.2 8.2a1.5 1.5 0 0 1 0 2.1l-7.3 7.3a1.5 1.5 0 0 1-2.1 0z" /><circle cx="8.3" cy="8.3" r="1.5" /></>,
  sat: <><path d="M3.6 7.6A1.6 1.6 0 0 1 5.2 6h13.6a1.6 1.6 0 0 1 1.6 1.6V10a2 2 0 0 0 0 4v2.4a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6V14a2 2 0 0 0 0-4z" /><path d="M14.4 6.6v1.6M14.4 11.2v1.6M14.4 15.8v1.6" /></>,
};
const CodeMark = ({ k }: { k: CodeKind }) => (
  <svg className="tk-code-ic" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{CODE_MARK[k]}</svg>
);

// the route's flag (the booking app's _cuIc flag on its ticket's route line)
const Flag = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" />
  </svg>
);
const Cup = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8z" /><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" /><path d="M8 2v3M12 2v3" />
  </svg>
);
const Clock = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6" /><path d="M12 7.4V12l3.2 2" /></svg>
);

// the booking app's shield (_CU shield, its Safety feedback button), outlined as the card's other icons
const Shield = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3 19.5 6v5.6c0 4.6-3.2 8.2-7.5 9.9-4.3-1.7-7.5-5.3-7.5-9.9V6z" /><path d="m9 12 2.2 2.2L15.2 10" />
  </svg>
);


// The event's mark at the head of the ticket, as the booking app's TK_MARK has it (2026-12-20): the circuit's white
// lettering on its navy, each later event's own mark, MicroMobility's dark lettering on every white ticket.
const MM_DARK = { src: "/site/logo-dark.webp", cls: "mm" };
const TK_MARK: Partial<Record<RideKind, { src: string; cls: string }>> = {
  jcc: { src: "/site/tk/jcc-white.webp", cls: "jcc" }, runher: { src: "/site/runher-partners.webp", cls: "runher" }, defe5k: { src: "/site/defe-logo.svg", cls: "defe" },
  ktri: { src: KTRI_MARK, cls: "ktri" }, ktbus: { src: KTRI_MARK, cls: "ktri" }, t100r: { src: "/site/tk/t100-mark.svg", cls: "t100" }, vlap: { src: "/site/victory-lap-dark.webp", cls: "vlap" },
  arena: { src: "/site/arena-heros-logo.webp", cls: "arena" }, petromin: { src: "/site/petromin-logo.png", cls: "petromin" }, yoga: { src: "/site/tk/yoga-mark.svg", cls: "yoga" },
  farm: { src: FARM_MARK, cls: "farm" }, paint: { src: "/site/tk/paint-mark.svg", cls: "paint" },
};
// The booking app's bike for a type chip (its _ART bike): the wheels in a lighter tone under the frame
const ArtBike = () => (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true" focusable="false">
    <circle opacity=".35" cx="5.5" cy="16.5" r="4" /><circle opacity=".35" cx="18.5" cy="16.5" r="4" /><path d="M9.8 7h4.6v1.6h-1.5l3.2 5.4a2.5 2.5 0 1 1-1.4.8l-1.1-1.9-3.2 3.9a2.5 2.5 0 1 1-1.2-1l3.6-4.4-1.5-2.5-1.5.1V7Z" />
  </svg>
);

/** The kinds whose Edit changes the party though they have no bike to size: an event's seats, the workshop's places, a
 *  Petromin night's guest (the booking app's _partyRide and the workshop's three per account). */
const PARTY_KINDS = ["event", "workshop", "petromin"];
/** The bike types a rider picks from (lib/booking.ts RIDER_TYPES), named in the page's language for the edit's pills. */
const RIDER_TYPES = ["Road", "Hybrid", "Mountain", "Kids", "Road Carbon", "Own"];

export default function TicketCard({ locale, today, rows, session: s, name, cue, t, gather, start, typeName, links, route = null, wallet = null, bikeName = null, past = false, now, manage = true, alarms, addonItems = null, lockers = null, ownLockers = null, vlPartners = null, vlCode, fresh = false, ktTeams = null, t100 = null, balance = null, blood = null, online = null, bikeNames = null, newRoute, routePage = null, account = null, typePrices = null, xp = null, ktbusHref = null, stay = null, care = null, codeTags = null, selfci = null, member = null, plus = null }: Props) {
  const primary = rows[0];
  const noNum = !s || s.approval; // a ride staff approve never shows its order (nor prices, nor edit)
  // ...except a Saturday ride's booking number once its list is out, to a rider on it (satNumOk, 2026-10-25)
  const satNum = satNumOk(rows, s);
  const ahHeld = s?.kind === "arena" && ahHold(rows); // Arena Heros: no number and no code until the place is paid (2026-11-02)
  // KAUST Triathlon Transport (2026-12-02): no number and no code until staff confirm the transfer, as Arena Heros
  const ktbHeld = s?.kind === "ktbus" && ktbHold(rows);
  // The AlUla Trail Race Trip (2026-12-28; lib/alula.ts): its "Sandstone" look, its stay where a time of day would be, and
  // no code until staff confirm the bank transfer that follows the approval; the transfer itself is made in the booking app
  const al = s?.kind === "alula";
  const alHeld = !past && alHold(rows, s);
  const hideNum = (noNum && !satNum) || ahHeld || ktbHeld;
  const allWl = rows.every((r) => r.status === "waitlist");
  // a rider waiting holds no number to show: one could read as a place in line
  const num = hideNum ? name : queueNumbers(rows.filter((r) => r.status !== "waitlist"));
  const look = past ? "past" : ticketLook(rows, s); // dark when a place is held, paper otherwise (the booking app's tk-live)
  const onDay = primary.date === today;
  const dw = past ? null : dayWord(primary.date, today);
  // how far off the day is, in the place Today and Tomorrow are said (XF15): further days only where the page gives them
  // Today or Tomorrow before the date, nothing further off (the booking app's _dayWord)
  const near = dw ? (dw === "today" ? t.today : t.tomorrow) : "";
  // a Saturday ride or Run for Her whose breakfast spot is told later says when (spotHeld); held without its
  // meeting point's link, it still meets at a point, never the circuit (meetHeld); Run for Her at the Jeddah Yacht Club
  const held = !past && spotHeld(s, now);
  // A Saturday ride's breakfast is for the riders who rode (the owner, 2026-12-11; lib/tickets.ts bfIn, bfFor): a rider
  // who is in holds the pass; one with a place on a published ride reads that the spot shows after the check-in.
  const bfPass = s?.kind === "saturday" && !s.bfOff && rows.some(bfIn);
  // the pass names the riders who hold it, not the booking's first rider
  const bfNames = [...new Set(rows.filter(bfIn).map((r) => r.name).filter(Boolean))].join(locale === "ar" || locale === "ur" ? "، " : ", ");
  const bfWait = s?.kind === "saturday" && !!s.bfLater && !past && s.published && primary.date >= today && !rows.some(bfIn) && rows.some((r) => r.status === "waiting");
  const venue = held && meetHeld(s, now) ? ({ kind: "meet" } as const) : venueOf(s);
  // The Saturday ride, round three (2026-12-13; the booking app's _sr3wTk, _sr3wTkRoute): the ride called off or moved, on
  // a chip beside its place, and its route once the breakfast spot is told while the ride is on
  const srw = s?.kind === "saturday" ? satRideWords(locale) : null;
  const srChip = past ? null : satTkChip(s);
  const srRoute = past ? null : satTkRoute(s, held, locale);
  // n3: a one- or two-digit number ("#7", "#45"), which the circuit's ticket draws larger still (the booking app's cu-num-3,
  // 2026-11-15; components/booking/booking.css)
  // nw and nw3..10: how wide the number is, so it is drawn on one line no larger than the room beside its code (the booking
  // app's cu-nw, 2026-12-15: "on small screens the booking number overlaps"); a longer list has none and wraps.
  const big = (num.length <= 4 ? (num.length <= 3 ? "big n3" : "big") : num.length <= 9 ? "mid" : "small") + (!hideNum && num.length <= 10 ? ` nw nw${Math.max(3, num.length)}` : "");
  // a session that did not load reads by its id: a kind without a bike never shows bike words (2026-10-18)
  const bikes = s ? s.bikes : !isNonBike(null, primary.sessionId);
  const bu = s?.kind === "rm10k"; // the Riyadh Marathon Build Up Race: a run's ticket in the race's orange, the bib and kit collection and the race question (2026-12-24)
  const run = s?.kind === "runher" || s?.kind === "defe5k" || bu; // Run for Her, the DEFE 5KM Run: a runner's number, a distance, cancel only
  const defe = s?.kind === "defe5k";
  const vlap = s?.kind === "vlap"; // Victory Lap: an athlete's number, the race and team, how to pay
  // paid on the organiser's website (lib/vlap.ts vlKamin, 2026-12-28): its link is the ticket's last step, and no price,
  // total, "Free" or way to pay of ours is said
  const kaminUrl = vlap ? s?.vl?.payUrl ?? "" : "", kamin = !!kaminUrl;
  const vlEd = vlEdOf(s?.vl, primary.sessionId); // its edition names the divisions and their distances (the 2nd: Sprint, 6 km)
  const arena = s?.kind === "arena"; // Arena Heros: an athlete's number, the race, division and team, payment announced later
  const yoga = s?.kind === "yoga"; // yoga: its mark, who leads it, the level and what to bring (2026-11-12)
  // the Saudi Arabia T100 race: its navy, the race with its distances, the discount code and the way to T100's registration (2026-12-09)
  const t1 = s?.kind === "t100r" ? t100 : null;
  const t1Race = t1 ? t100RaceText(primary.t1Race, t1) : null;
  const ktri = s?.kind === "ktri"; // the KAUST Triathlon: its mark, when to report, the race, the gate pass (2026-11-22)
  // a free yoga place says Free, never a price of 0 (the booking app's _ygFree); so does a KAUST Triathlon place
  const ygFree = (yoga || ktri) && !!s?.free;
  const ktbus = s?.kind === "ktbus"; // KAUST Triathlon Transport: the KAUST Triathlon's look, the option, the trip, the transfer (2026-12-02)
  const paint = s?.kind === "paint"; // the Tee Painting Workshop: its mark, what it is, its price and how it is paid (2026-11-23, 2026-12-30)
  const kbw = ktbus || paint || (ktri && !!ktbusHref) ? ktbusWords(locale) : null;
  const farm = s?.kind === "farm"; // the Farm House Night: its mark, Arrival and Dinner, Edit for the family (2026-11-13)
  const logo = (s && TK_MARK[s.kind]) || MM_DARK;
  // The Blood Donation event, by its id on a session that did not load: a donor's number, no price anywhere (2026-11-03)
  const donor = s ? s.kind === "blood" : isBloodId(primary.sessionId);
  const bw = donor ? blood?.words ?? null : null;
  const vis = !!primary.bloodVisitor; // a visitor, not a donor (rentals 20261105140000)
  const numLabel = bw ? (vis ? bw.visitorNumLabel : bw.numLabel) : run ? t.runnerNumber : vlap || arena ? t.athleteNumber : satNum ? t.bookingNumber : t.queueNumber;
  // The add-ons bought with the booking, each rider's under their name, and in the total, as the
  // booking app lists them (none on a ride staff approve). A line whose price is not known (the
  // inventory could not be read) is listed without it, and the total is left out: never a wrong one.
  const extras = s?.approval || donor ? [] : addonLines(rows, addonItems);
  const extrasCost = addonsCost(extras);
  // a rider still on the waitlist owes nothing until they have a place: in a party partly seated, their fare and
  // add-ons stay out of the total (the booking app's _due, bug hunt 2026-10-28); a party all on the waitlist shows its whole
  const dueRows = allWl ? rows : rows.filter((r) => r.status !== "waitlist");
  const total = dueRows.reduce((sum, r) => sum + r.price, 0) + (addonsCost(extras.filter((x) => dueRows.some((r) => r.id === x.rowId))) ?? 0);
  const free = (!!s?.free || (noNum && total === 0)) && extras.length === 0;
  // how the money stands, said once beside the Total (bk9 item 2): paid, on the house, or paid at the booth; never on a
  // waitlist (nothing is owed), a ride staff approve, the blood drive or a free place, nor where a transfer is the way to pay
  // (the AlUla trip, though staff approve it, is paid: its ticket says its price and how the transfer stands)
  const payable = !allWl && (!noNum || al) && !donor && !ygFree && !free && !kamin;
  // where it is paid: at the booth, or "Pending" where the ticket tells the way to pay (a race, the workshop, the transport)
  // and on a past card (the booking app's _payWord)
  const payWord = past || vlap || arena || paint || ktbus || al ? t.payPending : t.payDue;
  const payTag = !payable || !dueRows.length ? null
    : dueRows.every((r) => r.paid) ? (total === 0 ? t.onTheHouse : t.paid)
    : dueRows.some((r) => !r.paid && r.price > 0) ? payWord : null;
  // "VAT included" beside a total that is an amount of ours (the owner's option 40, 2026-12-30); Arena Heros' is paid to its organiser
  const vat = !free && total > 0 && !arena;
  const payPaid = payTag === t.paid || payTag === t.onTheHouse;
  // a party's rows say their own amounts only when they differ (or no Total can be said)
  const rowMoney = payable && (extrasCost === null || (rows.length > 1 && rows.some((r) => r.price !== rows[0].price || r.paid !== rows[0].paid)));

  const ready = codeReady(rows, s);
  // the Wallet switch (the booking app's _cwPaySlot, 2026-11-03): only with a balance read; each row's own add-ons, so a
  // row that costs nothing is left out of what it pays
  const extrasBy = extrasCost === null ? null : extras.reduce((m, x) => m.set(x.rowId, (m.get(x.rowId) ?? 0) + (x.amount ?? 0)), new Map<string, number>());
  const due = !past && !allWl && !paint && !ktbus && !al && balance !== null ? walletDue(rows, s?.kind, !!s?.approval, extrasBy) : null;
  const wWords = walletWords(locale);
  // Paying online (2026-11-10): Pay now for places still unpaid on a ride paid online; Cancel with the refund's
  // choice for a booking paid online (never a race, a Petromin night, the blood drive, or a ride staff approve).
  // The kinds are the booking flow's own (NOT_PAID_ONLINE, lib/pay/settings.ts), with the blood drive.
  const payKind = !free && !s?.approval && s?.kind !== "blood" && !NOT_PAID_ONLINE.includes(s?.kind ?? "");
  // only a row that still owes something, as the database's _pay_due counts it (its price and add-ons less what the wallet
  // paid): a row that costs nothing would only be answered "paid" and the page reloaded to the same button (bug hunt 2026-11-11)
  const owes = (r: (typeof rows)[number]) => (extrasBy
    ? Math.round((r.price + (extrasBy.get(r.id) ?? 0) - (r.walletPaid ?? 0)) * 100) / 100 > 0
    : r.price > (r.walletPaid ?? 0) || extras.some((x) => x.rowId === r.id));
  const unpaid = online?.open && payKind && !past ? rows.filter((r) => (r.status === "waiting" || r.status === "active") && !r.paid && owes(r)).map((r) => r.id) : [];
  const heldTill = rows.map((r) => r.payHold).find((h) => !!h && Date.parse(h) > now) ?? null;
  const paidOnline = rows.some((r) => r.payMethod === "online");
  const onlineBack = rows.filter((r) => r.payMethod === "online" && (r.status === "waiting" || r.status === "waitlist")).reduce((n, r) => n + (r.cardAmount ?? 0), 0);
  const cw = codeWords(locale); // the kinds of code a row used
  const canEdit = !past && rows.some((r) => r.status === "waiting" || r.status === "waitlist");
  const active = rows.some((r) => r.status === "active");
  const allDone = rows.length > 0 && rows.every((r) => r.status === "done");
  const handed = rows.some((r) => !!r.bikeId);
  // the status word in the code's corner (the booking app's stForBadge): none while booked or on the waitlist, nor on a ride
  // staff approve before its list is out
  const badge: "active" | "done" | null = active ? "active" : allDone ? "done" : null;
  // On the ride's day a held ticket (or tonight's finished ride) shows where the rider is.
  const night = onDay && (look === "live" || (past && allDone)) ? ticketStages(rows, bikes, bikeName, locale) : null;
  // "Still coming?" from 24 hours before the time to turn up until the start, with "Running late" from two hours before the
  // time to turn up until an hour after the start where there is one (2026-11-19), and "Report a bike problem" once checked
  // in with a bike (the booking app's _stcHtml, _rlWin and _brpHtml; lib/still-coming.ts, lib/bike-report.ts)
  // Neither on the booking's own confirmation (manage false), which is the booking app's renderOneTicket and draws neither:
  // a ride booked for tomorrow is not asked "Still coming?" the moment it is booked.
  const P = past ? null : plus, pw = P?.w;
  const stc = manage ? stillComing(rows, s, now, past, P?.set) : null;
  const swap = manage ? bikeSwap(rows, s, now) : null; // the same button asks for another bike where the booking carries the request (2026-12-25)
  const brp = manage ? swap ?? bikeReport(rows, s, now) : null;
  const brpW = brp ? bikeReportWords(locale) : null;
  // "Need help?" (the booking app's _rhHtml, 2026-11-16; lib/ride-help.ts): drawn for a window open now or opening within
  // the day, shown by the browser while it is open
  const rh = rideHelp(rows, s, now);
  // "Route details" in the route's block, when something is stored for the route (the booking app's _rtBtn, 2026-11-13)
  const rp = route && !route.track ? routePage : null;
  const rpW = rp ? routePageWords(locale) : null;
  const stLabel = { booked: t.stBooked, in: t.stIn, bike: t.stBike, done: t.stDone };
  // Before the start on the ride's day: the countdown to bike collection (or the gathering), then the start.
  const cdT = { collect: t.cdCollect, gather: farm ? t.fhCdArrive : t.cdGather, start: farm ? t.fhCdDinner : t.cdStart, h: t.cdH, hm: t.cdHM, m: t.cdM };
  const moments = look === "live" && onDay && !active ? countdownMoments(s, primary.date) : [];
  const dur = (min: number) => spanText(Math.floor(min / 60), min % 60, { h: t.durH, hm: t.durHM, m: t.durM });
  const minutes = rows.reduce((m, r) => Math.max(m, r.rideDuration ?? 0), 0);
  // Checked in is not yet on a bike: the hand-over gives it out after the check-in.
  const ar = locale === "ar", inAt = pw ? gatherAt(rows, s, now, ar, "active") : [];
  const activeText = inAt.length && pw ? pw.tkInGather.replace("{0}", inAt.map((x) => x.text).join(" · ")) : !bikes ? t.stIn : bikeName ? t.cueBike(bikeName) : handed ? t.stBike : t.cueNoBike;
  const d = new Date(`${primary.date}T00:00:00Z`);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { ...o, timeZone: "UTC" }).format(d);
  const fmtShort = (iso: string) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const clock = (x: string) => fmtClock(x, locale);
  // a session with a start time alone (the DEFE 5KM Run's 7 PM) says it once
  // (the AlUla Trail Race Trip says its stay, check-in and check-out, in place of a time of day)
  const when = stay || timesText(s?.times, !!s?.gathers, clock, farm ? { gather: t.fhArrive, start: t.fhDinner } : { gather, start });
  // on the ticket's face a range as the booking app writes it there, "9 PM - 11 PM" (its sessionTime)
  // a 24-hour clock keeps its minutes on both sides: "21:00 - 23:00", never "21 - 23:00"
  const h24 = locale !== "en" && intlOf(locale).includes("hc-h23");
  const whenFace = h24 ? when.replace(" – ", " - ") : when.replace(" – ", " - ").replace(/(\d{1,2}):00(?=\s)/g, "$1"); // "9 م - 11 م", as its fmt12h writes the hour
  // the waitlist collects later (wlCollectTime: the session's own time, or a circuit night's 15 minutes after the
  // start): said under the band, or on the rider's row in a mixed party
  const wlc = wlCollectTime(s);
  const wlLine = wlc && !past ? t.wlCollectFrom(clock(wlc)) : "";
  // the Farm House Night's arrival is in its times already: no "Gathering at" line (the booking app's ticket, 2026-11-13)
  // a ride that gathers says its gathering time in its times already: said once (bk9 item 9)
  const green = s?.times && s.gathers ? "" : allWl && wlLine ? "" : s?.collect && bikes ? t.collectFrom(clock(s.collect)) : "";
  const pin = s && !past ? icsPin(s, now, P?.place?.pin) : null;
  const group1 = P ? groupFacts(s, primary.rideGroup, P.groups, P.usualKm) : [];
  const ics = s ? icsFor(s, `${name} - ${f({ weekday: "long" })}`, pin ? P?.place?.name || venueText(venue, t) : icsPlace(s), undefined, {
    id: primary.id, url: links.bookings ? `${links.bookings}?tk=${encodeURIComponent(primary.id)}` : null, pin, alarms,
    more: P && pw ? [group1.join(" · "), P.place?.pin && !meetHeld(s, now) && P.place.url ? `${pw.meetPointLbl}: ${P.place.url}` : ""] : [],
    ...(pw ? { alarm: pw.icsAlarm.replace("{0}", [name, dayText(f({ weekday: "short", day: "numeric", month: "short" }), locale), s.times ? clock(s.times[0]) : "", meetHeld(s, now) ? "" : venueText(venue, t)].filter(Boolean).join(" · ")) } : {}),
  }, { ...t, locale }) : "";
  // men only, women only or mixed (the booking app's _sgChip): none on a session that did not load
  const sg = s ? genderChip(s, { male: t.sgMale, female: t.sgFemale, mixed: t.sgMixed }) : null;
  const reward = donor ? blood?.rewards?.get(primary.id) ?? null : null;
  // The code, named with what it says (MMC-12-ab12cd), so a screen reader gives the rider the words to read to the desk,
  // which can type them into Scan (the booking app's _qrBox, 2026-11-10); on the ride's day drawn large (todayCode).
  const ref = bookingRef(primary, s);
  // the reference printed under the code: a waitlist's has no number in it, which could read as a place in line
  const refShown = allWl ? bookingRef({ id: primary.id, queueNum: null }, s) : ref;
  const qrName = `${t.qrLabel} ${refShown}`;
  const largeQr = todayCode(rows, s, today, past);
  // green once paid, orange once checked in and owing (2026-11-12); a Saturday ride's never says the money: the member's green, else dark
  const tone = qrTone(rows, !!s?.free || donor, s?.kind === "saturday" ? { member: member === true } : null);
  const day = `${f({ weekday: "long" })} ${f({ day: "numeric", month: "short", year: "numeric" })}`;
  const placeLabel = meetsAt(s) && !al ? t.meetingPoint : t.directions; // the AlUla trip is at a place, never a meeting point
  const venueSaid = past ? "" : venueText(venue, t);
  // a long title stops at two lines on the face and is said whole at the top of Details (bk9 item 11)
  const longTitle = hideNum && num.length > 28;
  const hold = !past && !largeQr && !ready && !!s?.approval && !ahHeld && !ktbHeld && !alHeld; // a code that waits on staff's approval
  // Share's words: what, when and where; never a name (the booking app's _tkShareText). A held ride's point is not told.
  const shareText = [name, day, when, held && meetHeld(s, now) ? "" : venueText(venue, t)].filter(Boolean).join(" · ");
  // ── the enhancements of 2026-12-25 ──
  const said = pw && !srChip ? rideSaid(s, today, now, pw) : "";
  const none = !!P && wlNone(rows, s, now, rows.some((r) => P.offers.has(r.id)));
  const waiting = P && !none ? rows.filter((r) => r.status === "waitlist") : [];
  const spot = P ? hereView(rows, s, now) : null;
  const gatherSaid = P ? gatherAt(rows, s, now, ar, "waiting") : [];
  const bring = P && s ? bringList({ ...s, bikes }, P.set.bringUsual, rows) : { all: [], own: [] };
  const ownBring = !!s?.bring || (!!s && !!P && Object.hasOwn(P.set.bringUsual, s.kind)); // a list is set: the kind's own line gives way
  const two = (en?: string, a?: string) => (ar ? a || en : en || a) || "";
  const bringNote = P ? two(s?.notes?.be, s?.notes?.ba) : "", impNote = P ? two(s?.notes?.ie, s?.notes?.ia) : "", meetNote = P && !(s && meetHeld(s, now)) ? two(s?.notes?.me, s?.notes?.ma) : "";
  const privacy = pw ? privacyTicks(s?.privacy, s?.gender, pw) : null;
  const spotView = P && pw && !(s && meetHeld(s, now)) ? placeView(P.place, pw, ar) : null;
  // the way there, the Directions button's and the place's name's alike; none to a held ride whose meeting point is still to
  // be told (the booking app's _meetHeld)
  const way = past ? null : spotView ? spotView.map : links.place && !(held && meetHeld(s, now)) ? (P?.place?.pin ? mapsDir(P.place.pin) : links.place) : null;
  const toSend = P?.origin ? sendRows(rows, s, account ?? "") : [];
  const party = rows.filter((r) => r.status === "waiting" || r.status === "waitlist"), split = !!pw && splitable(party, s);
  // the plan one of a party sends the others: when, when to be there, where, the bikes, and that it is paid at the booth; no name
  const plan = pw && rows.length > 1 && rows.every((r) => r.status === "waiting") ? (() => {
    const by = new Map<string, number>();
    if (bikes) for (const r of rows) if (r.type && r.type !== "Own" && r.type !== "None") by.set(r.type, (by.get(r.type) ?? 0) + 1);
    const n = [...by.values()].reduce((a, b) => a + b, 0), types = [...by].map(([k, v]) => `${typeName(k)} ${v}`).join(" · ");
    return [[name, day, when].filter(Boolean).join(" · "), s?.collect && bikes && !s.gathers ? pw.mtBeThere.replace("{0}", clock(s.collect)) : "",
      s && meetHeld(s, now) ? "" : venueText(venue, t), s && meetHeld(s, now) ? "" : P?.place?.url || links.place || "",
      n ? `${n === 2 ? t.bikes2 : n > 2 ? t.bikesN(String(n)) : ""}${n > 1 ? ": " : ""}${types}` : "", rows.some((r) => !r.paid && r.price > 0) && !s?.free && !kamin ? pw.payDueLabel : ""].filter(Boolean).join("\n");
  })() : "";
  // each rider's add-ons under their name: the ones looked up behind Details, a locker in view (its period and number)
  const looked = extras.filter((x) => !x.locker), lockerLines = extras.filter((x) => x.locker);
  // the rider's note for the desk (the booking app's _dntTkHtml, 2026-11-19): the booking's, read-only, behind Details
  const deskNote = rows.map((r) => r.riderNote).find(Boolean) ?? null;
  const mw = manageWords(locale); // the change dialogs' words (Manage.words.ts)
  // the booking as the change dialogs name it, and the bike types' names on their pills
  const mTitle = [name, `${day}${when ? ` · ${when}` : ""}`].join(" · "), mWho = rows.length > 1 ? rows.map((r) => r.name).join(", ") : "";
  const typeNames = Object.fromEntries(RIDER_TYPES.map((x) => [x, typeName(x)]));
  const out = P ? typesOut(rows, s, today, now) : []; // a booked bike type staff closed tonight (2026-12-30)
  const addonRows = (list: typeof extras, head: string) => list.length > 0 && rows.map((r) => {
    const mine = list.filter((x) => x.rowId === r.id);
    return mine.length > 0 && (
      <div key={`ad-${r.id}`} className="tk-addons">
        <p className="tk-addons-h">{rows.length > 1 && <><bdi>{r.name}</bdi> · </>}{head}</p>
        {mine.map((x, i) => (
          <div key={i} className="tk-ad">
            <span className="tk-ad-n"><bdi>{x.locker ? lockerText("", lockers?.get(x.rowId), locale) || t.locker : x.name}</bdi>{x.qty > 1 && <> <bdi className="tk-ad-q" dir="ltr">×{x.qty}</bdi></>}</span>
            {x.amount !== null && <Sar n={x.amount} word={t.sarWord} />}
          </div>
        ))}
      </div>
    );
  });

  // the circuit's fit line (the booking app's _osdFitTxt): on a circuit night only, never for a rider's own bike or none; the
  // size the owner's chart gives for the height (Kids at 144 cm and under), else the size the booking was saved with
  const fitOf = (r: TicketRow) => {
    if (!s || s.kind !== "jcc" || !r.type || ["Own", "None", "Any"].includes(r.type)) return null;
    const h = r.height ?? 0;
    return { h: h > 0 ? h : null, z: h > 0 ? (h <= 144 ? typeName("Kids") : heightToSize(h, r.type)) : r.size ?? "" };
  };
  // this ticket as the phone keeps it for a gate with no signal (lib/offline.ts, 2026-12-30): what the desk and the rider need
  // there, in the words drawn here; no money, nothing to press
  const kept: KeptTicket | null = P && !none ? {
    id: primary.id, on: `${primary.date} ${s?.times?.[0] ?? ""}`, u: keptUntil(s?.stay?.out || primary.date), name, day, time: stay || whenFace, place: venueSaid,
    ...(!hideNum && !allWl ? { num: [rows.length === 2 ? (bikes ? t.bikes2 : t.party2) : rows.length > 2 ? (bikes ? t.bikesN : t.partyN)(String(rows.length)) : numLabel, num] } : {}),
    ...(srChip && srw && "cancelled" in srChip ? { st: srw.cancelled } : active ? { st: t.stIn, go: true } : allWl ? { st: t.wlOnList }
      : !ready ? { st: hold ? t.awaitAppr : ahHeld ? t.ahHoldNote : ktbHeld && kbw ? kbw.holdNote : t.qrHold } : {}),
    ...(allWl ? (wlLine ? { line: wlLine } : {}) : green ? { line: green } : {}),
    ...(ready ? { code: { ref, ...(primary.ticketKey ? { key: primary.ticketKey } : {}), label: qrName, shown: refShown } } : {}),
    // in a party partly on the waitlist, who waits, and when they collect, as on their row below
    who: rows.map((r) => [r.name, bikes && ticketTypeShown(s?.kind, r.type) ? typeName(r.type) : "",
      r.status === "waitlist" && !allWl ? [hideNum ? "" : t.waitlist, wlLine].filter(Boolean).join("\n") : undefined]),
  } : null;
  // A pass in the phone's wallet reads as a place held: none on a waitlist or before the code is out, and none on
  // the Arena Heros race, the Build Up Race, KAUST Triathlon Transport or the T100 race, which have no pass (the booking
  // app's _walletOk; Victory Lap, the DEFE run and the blood drive have theirs since 2026-12-25); Apple's on an Apple device,
  // Google's elsewhere (staging: the official badges, WalletBadges). Apple's leads the buttons until the ride's day (the owner's pick 54, 2026-12-30); one
  // the page could not draw itself comes a moment later, so it stays last, where it moves nothing.
  const passFirst = primary.date > today && !!wallet?.apple;
  const pass = wallet && !past && !allWl && ready && !bu && !arena && !ktbus && !al && s?.kind !== "t100r"
    ? <div className={`tk-actions tk-wal${passFirst ? " tk-wal-1st" : ""}`}><WalletBadges bookingId={wallet.bookingId} groupIds={wallet.groupIds} locale={locale} apple={wallet.apple} /></div> : null;
  return (
    <article className={`tk-card ev-${donor ? "blood" : ktbus ? "ktri ev-ktbus" : s?.kind ?? "jcc"}${look ? ` tk-${look}` : ""}${look === "live" && onDay ? " tk-today" : ""}`} data-session={primary.sessionId}>
      {/* the session's drawing across the top (the booking app's _tkArt, 2026-12-30) */}
      {s && hasKindArt(s.kind) && (look === "live" || look === "past" || s.kind === "snd96") && <span className="k-art tk-art" aria-hidden="true" />}
      {/* The hosts' marks on their white plate, across the top of the ticket (the booking app's _bldPlateHtml). */}
      {bw && <div className="bld-plate tk-bld-plate"><img src={bloodPlate(locale)} alt={bw.plateAlt} width={BLOOD_PLATE_SIZE.width} height={BLOOD_PLATE_SIZE.height} decoding="async" /></div>}
      {/* A visitor's stripe, in the booking app's words and colours (_bldTkType, the owner, 2026-11-05). */}
      {bw && vis && <div className="tk-bld-vis">{bw.visitor.toUpperCase()}</div>}
      <div className="tk-head">
        <div className="tk-num-block">
          {/* The event's mark heads the number's column (the booking app's _tkLogo and TK_MARK): the circuit's lettering, each
              event's own mark, MicroMobility's dark lettering on the white tickets; beside it on the Saturday, Wednesday and Friday
              rides, an event, a workshop and Def'e 5K, the kind's drawn mark in its band's colour (_tkKindMark, bk9 #7). */}
          {donor ? null : <span className="tk-logo" aria-hidden="true"><img className={`tk-logo-${logo.cls}`} src={logo.src} alt="" decoding="async" /></span>}
          {s && <span className="tk-kmark" aria-hidden="true"><KindIcon kind={s.kind} size={18} /></span>}
          {ahHeld && !allWl && <p className="tk-label">{t.ahHoldTitle}</p>}
          {ktbHeld && !allWl && kbw && <p className="tk-label">{kbw.holdTitle}</p>}
          {alHeld && !allWl && <p className="tk-label">{t.ahHoldTitle}</p>}
          {/* a waitlist leads with "On the waitlist" and no number, which could read as a place in line (the owner, 2026-11-10;
              bk9 item 5): the collection time is its one line */}
          {!hideNum && (allWl
            ? <><p className={`tk-label wl${wlc ? " solid" : ""} tk-wl-lead`}>{none && pw ? pw.wtNone : t.wlOnList}</p>{wlLine && !none && <p className="tk-wl-collect">{wlLine}</p>}</>
            : <p className="tk-label">{rows.length > 1 ? (rows.length === 2 ? (bikes ? t.bikes2 : t.party2) : (bikes ? t.bikesN : t.partyN)(String(rows.length))) : numLabel}</p>)}
          {/* a number reads left to right in every language: "#7–8" is never "#8–7" */}
          {(hideNum || !allWl) && <p className={`tk-num ${big}${hideNum ? " tk-title" : ""}`}>{hideNum ? num : <bdi dir="ltr">{num}</bdi>}</p>}
        </div>
        {(badge || (!past && !largeQr)) && (
          <div className="tk-right">
            {/* how the place stands once it is no longer only booked: On bike (Checked in where there is no bike), Complete,
                (the booking app's statusBadge; a no-show is not on the page, a dot and a word in the accent) */}
            {badge && <span className={`tk-status st-${badge}`} aria-hidden={active || (past && allDone && onDay) ? true : undefined}>{badge === "active" ? (bikes ? t.stOnBike : t.stIn) : t.stComplete}</span>}
            {!past && !largeQr && (ready
              ? <>{primary.ticketKey ? <LiveQr ticketRef={ref} bookingId={primary.id} secret={primary.ticketKey} at={now} label={qrName} tone={tone} look="ticket" /> : <Qr payload={ref} label={qrName} tone={tone} look="ticket" />}<p className="tk-ref"><bdi dir="ltr">{refShown}</bdi></p></>
              : hold ? <div className="tk-qr-hold tk-appr"><Clock /><span>{t.awaitAppr}</span></div>
              : <div className="tk-qr-hold"><span>{ahHeld ? t.ahHoldNote : ktbHeld && kbw ? kbw.holdNote : t.qrHold}</span></div>)}
          </div>
        )}
      </div>
      {/* today's code: 224px, centred under the number (Qr's size is the code inside its 6px white tile) */}
      {largeQr && (
        <div className="tk-qr-big">
          {primary.ticketKey ? <LiveQr ticketRef={ref} bookingId={primary.id} secret={primary.ticketKey} at={now} size={212} label={qrName} tone={tone} look="ticket" /> : <Qr payload={ref} size={212} label={qrName} tone={tone} look="ticket" />}
          <p className="tk-ref"><bdi dir="ltr">{refShown}</bdi></p>
          {/* a live mark: a screenshot's clock stands still (the owner's Q6) */}
          <TicketClock />
        </div>
      )}
      {/* the date on one line ([Today ·] weekday date · time) and the place on one more (venue · collect time · chip);
          they were six right-aligned lines beside the code. A segment breaks only at its dot. */}
      <div className="tk-when">
        <p className="tk-when-d">
          {near && <><strong className="tk-dw">{near}</strong><span className="tk-sep" aria-hidden="true">·</span></>}
          <bdi className="tk-seg">{day}</bdi>
          {when && <span className="tk-cw"><span className="tk-sep" aria-hidden="true">·</span>{stay ? <bdi className="tk-seg">{stay}</bdi> : <Ltr>{whenFace}</Ltr>}</span>}
        </p>
        {s?.newRoute && <p className="tk-nr"><span className="nr-mark">{newRouteWords(locale).mark}</span></p>}
        {/* tonight's past card keeps only the chip (2026-10-27) */}
        {(!past || sg) && (
          <p className="tk-when-p">
            {!past && (way && venueSaid ? <TicketVenue href={way} label={placeLabel === venueSaid ? venueSaid : `${placeLabel}: ${venueSaid}`}>{venueSaid}</TicketVenue> : <span className="tk-venue">{venueSaid}</span>)}
            {!past && green && <span className="tk-cw"><span className="tk-sep" aria-hidden="true">·</span><span className="go tk-seg">{green}</span></span>}
            {sg && <span className={`sg-chip sg-${sg.cls}`}>{sg.label}</span>}
            {said && <span className="tk-rs tk-said">{said}</span>}
            {srChip && srw && <span className={`tk-rs${"cancelled" in srChip ? " tk-rs-cx" : ""}`}><bdi>{"cancelled" in srChip ? srw.cancelled : srw.moved.replace("{0}", fmtShort(srChip.moved))}</bdi></span>}
          </p>
        )}
        {/* a Petromin night's invitation into the circuit, to show at the gate (the booking app's _pmInvTkHtml, 2026-10-23) */}
        {!past && s?.invite && s.kind === "petromin" && (
          <p className="tk-ig-row tk-pminv" data-pminv>
            <span className="tk-pminv-t">{xpKindsWords(locale).pmInvTitle}</span>
            <a className="tk-ig" href={s.invite} target="_blank" rel="noopener noreferrer">{xpKindsWords(locale).pmInvOpen}</a>
          </p>
        )}
        {/* the venue's Instagram under its place, while the night is ahead (the booking app's tk-ig, 2026-11-13) */}
        {!past && s?.ig && (
          <p className="tk-ig-row">
            <a className="tk-ig" href={igUrl(s.ig)} target="_blank" rel="noopener noreferrer" aria-label={`${t.instagram} @${s.ig}`}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="4.5" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
              <bdi dir="ltr">@{s.ig}</bdi>
            </a>
          </p>
        )}
        {/* the Saturday ride's route: distance · note · Route map (https only) */}
        {srRoute && srw && (
          <p className="tk-srt">
            <Flag />
            <span>
              {srRoute.km > 0 && <bdi>{t.rtKm(kmText(srRoute.km))}</bdi>}
              {srRoute.km > 0 && srRoute.note && " · "}
              {srRoute.note && <bdi>{srRoute.note}</bdi>}
            </span>
            {srRoute.url && <a className="tk-srt-a" href={srRoute.url} target="_blank" rel="noopener noreferrer">{srw.routeMap}</a>}
          </p>
        )}
      </div>

      <div className="tk-body">
        {/* the rain warning staff set on this session (the owner, 2026-12-27 and 28; lib/rain-warning.ts), on a booking still ahead, from its start until its end */}
        {!past && s?.rain && now < s.rain.u && <RainWarning card windows={[s.rain]} drawn={rainOn(s.rain, now)} />}
        {moments.length > 0 && cdLine(moments, now, cdT) && <Countdown moments={moments} now={now} t={cdT} />}
        {active ? (
          <div className="tk-note go"><span className="dot" aria-hidden="true" /><span>{activeText}</span></div>
        ) : past && allDone && onDay ? (
          <div className="tk-note go"><span className="dot" aria-hidden="true" /><span>{minutes >= 1 ? (bikes ? t.cueDone : t.cueDoneNb)(dur(minutes)) : bikes ? t.cueDoneNoDur : t.cueDoneNoDurNb}</span></div>
        ) : cue === "confirmed" ? (
          <div className="tk-ok" role="status"><span className="tk-ok-tick" aria-hidden="true"><TickIcon size={14} /></span><span className="tk-ok-txt"><strong>{t.confirmed}</strong><small>{t.confirmedSub}</small></span></div>
        ) : cue && !(none && cue === "waitlist") ? (
          <div className={`tk-note ${cue === "next" || cue === "onBike" ? "go" : cue === "inQueue" ? "" : "warn"}`}>
            {cue !== "next" && cue !== "inQueue" && <span className="dot" aria-hidden="true" />}
            <span>{{ underReview: bikes ? t.underReview : t.underReviewNb, pending: t.pending, waitlist: t.waitlistCue, onBike: t.onBike, next: t.next, inQueue: t.inQueue }[cue]}</span>
          </div>
        ) : null}
        {stc && <TicketComing sessionId={stc.sessionId} ask={stc.ask} ok={stc.ok} late={stc.late} lateOn={stc.lateOn} cancel={comingCancelLink(links.bookings, stc.bookingId, locale) ?? links.manage} words={comingWords(locale)} failed={t.rrFailed} bookingId={stc.bookingId}
          come={pw && stc.times ? { times: stc.times.map((v) => ({ v, label: clock(v) })), at: stc.at ? { v: stc.at, label: clock(stc.at) } : null, ask: pw.comeAsk, said: pw.comeAt } : pw && stc.at ? { times: [], at: { v: stc.at, label: clock(stc.at) }, ask: pw.comeAsk, said: pw.comeAt } : null}
          // staging: a place paid online is cancelled only where its refund is asked about (TicketPayCancel), so Can't come
          // goes to the booking app's My Bookings for it, as it did
          cant={P && pw && !paidOnline ? { w: mw, t: { ...whoWords(pw), title: pw.stcNoAsk, body: pw.stcNoBody }, rows: party.map((r) => ({ id: r.id, name: r.name })), split, move: s?.kind === "jcc" && P.moves, noBike: !bikes, locale } : null} />}
        {out.length > 0 && pw && (
          <TicketTypeOut sessionId={primary.sessionId} day={primary.date} ids={rows.map((r) => r.id)} locale={locale} lines={out.map((x) => pw.tkTypeOut.replace("{0}", typeName(x)))}
            pick={P?.otherType ? pw.tkTypePick : ""} move={!!P?.moves} title={mTitle} who={mWho} w={mw} typeNames={typeNames} sarWord={t.sarWord} />
        )}
        {selfci && srw && !past && <TicketSelfCheckIn booking={selfci.booking} from={selfci.from} to={selfci.to} point={selfci.pt !== false} now={now} locale={locale} words={srw} />}
        {partnerPlace(rows) === "defe" && !past && <p className="tk-line tk-partner">{t.withDefe}</p>}
        {care && !past && <CareLine care={care} locale={locale} />}
        {night && (
          <ol className="tk-stages">
            {night.stages.map((x, i) => (
              <li key={x.key} className={`${x.on ? "on" : ""}${i === night.cur ? " cur" : ""}`} aria-current={i === night.cur ? "step" : undefined}>
                <span className="tk-st-dot" aria-hidden="true" /><span className="tk-st-l">{stLabel[x.key]}</span>{x.sub && <bdi className="tk-st-s">{x.sub}</bdi>}
              </li>
            ))}
          </ol>
        )}
        {rh && (
          <TicketHelp from={rh.from} until={rh.until} now={now} kinds={rh.kinds} locale={locale} words={rideHelpWords(locale)}
            who={(account || primary.name).trim()} line={[name, fmtShort(primary.date), when].filter(Boolean).join(" · ")} />
        )}
        {brp && brpW && (
          <TicketBikeReport now={now} reported={brp.reported} words={brpW}
            swap={swap ? { until: swap.until, tel: `tel:+${RH_BIZ}`, asks: swap.asks.map((x) => ({ ...x, typeName: x.type ? typeName(x.type) : "" })) } : null}
            options={brp.options.map((o, i) => ({ ...o, area: rows.find((r) => r.id === o.booking)?.area, name: bikeNames?.get(o.bike) || (swap && "type" in o && o.type ? typeName(o.type) : `${brpW.bike} ${i + 1}`) }))} />
        )}
        {bfWait && (
          // a Saturday ride's breakfast is for the riders who rode (2026-12-11; the booking app's bfp-wait): a held place on
          // a published ride reads one line where the stop will be, nothing of the stop itself
          <p className="tk-reveal tk-bfp-wait"><Cup /><bdi>{t.bfAfterCi}</bdi></p>
        )}
        {held && !s?.bfOff && (
          // the breakfast spot is told at staff's time: when, in its place (_revealNoteHtml); never to a rider who will not
          // be told, when it is for members only (bfFor, 2026-11-13)
          <p className="tk-reveal"><Clock /><bdi>{t.revealSpotsAt(revealWhen(s?.revealAt, locale, today, { today: t.today, tomorrow: t.tomorrow }))}</bdi></p>
        )}
        {(() => {
          // The Saturday ride's (and Run for Her's) breakfast stop, as the booking app's card shows it (_commInfoHtml).
          // On a Saturday ride it is the rider's pass at the restaurant's door (2026-12-11; the booking app's bfp): framed,
          // headed "Breakfast pass" with the rider's name, and kept on the day's card after the bike is back. The Build Up
          // Race's is told at 8 AM, when its runners are checked in and so done: it is on the day's card too (2026-12-25).
          const bf = past && !((bfPass || isBu(s)) && primary.date === today) ? null : breakfastFor(s, locale);
          return bf && (
            <div className={`tk-rt tk-bf${bfPass ? " tk-bfp" : ""}`}>
              {bfPass && <p className="tk-bfp-h"><Cup /><span>{t.bfPass}</span>{bfNames && <bdi className="tk-bfp-nm">{bfNames}</bdi>}</p>}
              <div className="tk-rt-txt">
                <p className="tk-rt-k">{t.breakfastSpot}</p>
                <p className="tk-rt-n"><bdi>{bf.name}</bdi></p>
                {bf.offer && <p className="tk-rt-m"><bdi>{(bikes ? t.riderOffer : t.participantOffer)(bf.offer)}</bdi></p>}
                {bf.url && <a className="tk-rt-a" href={bf.url} target="_blank" rel="noopener">{t.rtMapLink}</a>}
              </div>
              {bfPass && s && primary.date === today && <BfArrival session={s.id} locale={locale} />}
            </div>
          );
        })()}
        {/* the number is said once, at the top: a party keeps its heading, a ticket for one has none (bk9 items 1, 9) */}
        {rows.length > 1 && <p className="tk-riders-h">{bw ? (vis ? bw.visitor : bw.donor) : bikes ? t.riders : t.participants}</p>}
        {rows.map((r) => (
          <div key={r.id} className="tk-rider">
            <div className="tk-rider-top">
              {!hideNum && !allWl && (r.status === "waitlist"
                ? <span className="tk-w"><span className="dot" aria-hidden="true" />{t.waitlist}</span>
                : rows.length > 1 && r.queueNum != null && <span className="tk-q" dir="ltr">#{r.queueNum}</span>)}
              <span className="tk-name">{r.name}</span>
              {bikes && ticketTypeShown(s?.kind, r.type) && !fitOf(r) && <span className={`tk-type t-${r.type.toLowerCase().replace(/\s+/g, "")}`}><ArtBike /> {typeName(r.type)}</span>}
              {/* a runner's distance, where a ride shows the bike type (the booking app's run-km-chip) */}
              {r.runKm != null && <span className="tk-type tk-km">{t.rtKm(String(r.runKm))}</span>}
              {/* an athlete's race and division (the booking app's vl-chip) */}
              {vlap && r.vl?.race && <span className="tk-type tk-vl">{t.vlRaces[r.vl.race]}{r.vl.div && <> · {vlDivName(r.vl.div, locale, vlEd)}</>}</span>}
              {/* Arena Heros: the team's race (2 women or 2 men) and the division */}
              {arena && r.ah && (r.ah.race || r.ah.div) && <span className="tk-type tk-ah">{[r.ah.race ? t.vlRaces[r.ah.race] : "", r.ah.div ? ahDivName(r.ah.div, locale) : ""].filter(Boolean).join(" · ")}</span>}
            </div>
            {/* the circuit's rider: the bike type, the height and the size that suits it on one line under the name, where the
                other tickets show the type's chip (the booking app's _osdFitTxt, cu-tr-fit) */}
            {(() => { const f = fitOf(r); return f && <p className="tk-fit">{[<span key="t">{typeName(r.type)}</span>, f.h ? <bdi key="h">{f.h} {t.cm}</bdi> : null, f.z ? <span key="z">{t.sizeWord} <bdi>{f.z}</bdi></span> : null].filter(Boolean).flatMap((x, i) => (i ? [" · ", x] : [x]))}</p>; })()}
            {/* the code the row was booked with, its kind and its mark (the booking app's _codeRowHtml, 2026-11-08) */}
            {rowCodes(r).length > 0 && (
              <p className="tk-code">
                {rowCodes(r).map(([k, c]) => (
                  <span key={k} className={`tk-code-tag ck-${k}`} title={`${cw[k]}: ${c}`}><CodeMark k={k} /><span className="tk-code-kn">{cw[k]}</span>{k === "sat" && codeTags?.[c] && <img className="tk-code-logo" src={codeTags[c]} alt="" aria-hidden="true" decoding="async" />}<bdi dir="ltr" className="tk-code-c">{c}</bdi></span>
                ))}
              </p>
            )}
            {/* the rider's group in one line, a bike set aside for them, and their own ticket to send them (2026-12-25) */}
            {P && (() => { const g = groupFacts(s, r.rideGroup, P.groups, P.usualKm); return g.length > 0 && <p className="tk-line tk-grp">{g.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</p>; })()}
            {pw && (() => { const x = setAside(r, s, bikeNames?.get(r.bikeId ?? "") ?? null, pw); return x && <p className="tk-line tk-aside"><Tick /><bdi>{x}</bdi></p>; })()}
            {P?.origin && pw && toSend.includes(r.id) && (
              <TicketSend id={r.id} name={r.name} origin={P.origin} when={[name, `${dayText(f({ weekday: "short", day: "numeric", month: "short" }), locale)}${when ? ` · ${when}` : ""}`].join("\n")} w={{ close: mw.close }}
                t={{ send: pw.mtSend, fresh: pw.mtNew, end: pw.mtEnd, out: pw.mtOut, ended: pw.mtEnded, no: pw.mtNo, busy: pw.mtBusy, failed: pw.errConnection, copied: pw.vtCopied, msg: pw.mtMsg }} />
            )}
            {r.status === "waitlist" && !allWl && wlLine && <p className="tk-wl-collect row">{wlLine}</p>}
            {rowMoney && (
              <div className="tk-rider-pay">
                <Sar n={r.price} word={t.sarWord} className={`tk-amt${r.paid ? " paid" : ""}`} />
                {/* Unpaid says where it is paid; a waitlisted rider owes nothing until they have a place. */}
                {r.paid
                  ? <span className="tk-pay paid"><span className="dot" aria-hidden="true" />{r.price === 0 ? t.onTheHouse : t.paid}</span>
                  : r.status !== "waitlist" && r.price > 0 && <span className="tk-pay due"><span className="dot" aria-hidden="true" />{payWord}</span>}
              </div>
            )}
          </div>
        ))}
        {P && pw && (none || waiting.length > 0 || spot) && (
          // the waitlist's answers: a place on offer, "I'm here", the other bikes they would take; none opened, the next date
          <TicketWait key={waiting.map((r) => `${r.id}${Object.keys(r.wlAlso ?? {}).join("")}${r.type}`).join()} next={none ? P.next : null} named={rows.length > 1} here={spot} when={[day, when].filter(Boolean).join(" · ")} pin={pin ?? null}
            offers={waiting.flatMap((r) => { const href = P.offers.get(r.id); return href ? [{ id: r.id, href, name: r.name }] : []; })}
            rows={waiting.filter((r) => r.wlAlso !== undefined).map((r) => ({ id: r.id, name: r.name, also: Object.keys(r.wlAlso ?? {}),
              types: alsoTypes(r.type, P.types, r.paid ? { price: r.price } : null).map((x) => ({ type: x.type, label: typeName(x.type), size: r.height ? heightToSize(r.height, x.type) : "", price: x.price > 0 && !s?.free ? sar(x.price) : "", free: x.free })) }))}
            watch={none ? [] : rows.filter((r) => r.status === "waitlist" || r.status === "waiting").map((r) => ({ id: r.id, status: r.status }))} fast={onDay}
            w={{ title: pw.wlcTitle, also: pw.wtAlso, take: pw.wtTake, size: pw.wtSize, takeT: pw.wtTakeT, takeGo: pw.wtTakeGo, here: pw.wtHere, hereOk: pw.wtHereOk, goDesk: pw.wtGoDesk,
              alsoErr: pw.wtAlsoErr, full: pw.errTypeFull, paid: pw.errPaidTypeDesk, failed: pw.errConnection, close: mw.close }} />
        )}
        {pw && (gatherSaid.length > 0 || meetNote || bring.all.length > 0 || bring.own.length > 0 || bringNote || impNote || privacy) && (
          <dl className="tk-know">
            {gatherSaid.map((x) => <div key={x.group}><dt>{pw.tkGatherK}{gatherSaid.length > 1 && P && <> · {P.groups.names[x.group]}</>}</dt><dd><bdi>{x.text}</bdi></dd></div>)}
            {meetNote && <div><dt>{pw.meetPointLbl}</dt><dd dir="auto">{meetNote}</dd></div>}
            {(bring.all.length > 0 || bringNote) && <div><dt>{pw.mrBringK}</dt><dd>{bringTicks(bring.all, pw)}{bringNote && <span dir="auto">{bringNote}</span>}</dd></div>}
            {bring.own.length > 0 && <div><dt>{pw.brOwnK}</dt><dd>{bringTicks(bring.own, pw)}</dd></div>}
            {privacy && <div><dt>{pw.ptLbl}</dt><dd>{privacy}</dd></div>}
            {impNote && <div className="imp"><dt>{pw.mrImpK}</dt><dd dir="auto">{impNote}</dd></div>}
          </dl>
        )}
        {/* the circuit's Lost and Found and Ambulance, on a booking held there (the booking app's _jccTkHtml, 2026-12-31) */}
        {(!past || primary.date === today) && jccNumbers(s, locale).length > 0 && (
          <dl className="tk-jcc">{jccNumbers(s, locale).map((n) => <div key={n.key}><dt>{n.label}</dt><dd><a href={n.tel}><bdi dir="ltr">{n.text}</bdi></a></dd></div>)}</dl>
        )}
        {/* the route, the note for the desk and the add-ons: things a rider looks up, behind one Details row, closed until
            opened (the booking app's _tkMore, 2026-11-10); the total stays in view */}
        {(route || deskNote || looked.length > 0 || longTitle || (bw && !past)) && (
          <TicketMore label={t.details}>
            {longTitle && <p className="tk-full-title"><bdi>{num}</bdi></p>}
            {/* the blood drive's rules and what donors get: read here, the club and the free ride stay in view (bk9 item 8) */}
            {bw && !past && (
              <div className="tk-bld">
                <ul className="bld-sum">{(vis ? [bw.rules[0]] : bw.rules).map((x, i) => <li key={i}><Tick /><span>{x}</span></li>)}</ul>
                <p className="tk-bld-note">{vis ? bw.visitorNote : bw.rewardNote}</p>
              </div>
            )}
            {route && (
              <div className={`tk-rt${route.track ? " has-map" : ""}`}>
                <div className="tk-rt-txt">
                  <p className="tk-rt-k">{t.route}</p>
                  <p className="tk-rt-n">{route.name ?? t.venueCircuit}</p>
                  {(route.km > 0 || route.track || route.note) && (
                    <p className="tk-rt-m">
                      {route.km > 0 && (route.lap ? t.rtLap(kmText(route.km)) : t.rtKm(kmText(route.km)))}
                      {route.km > 0 && (route.track || route.note) && " · "}
                      {route.track ? t.rtCircuitNote : route.note}
                    </p>
                  )}
                  {newRoute && <NewRoute v={{ ...newRoute, draw: null }} />}
                  {past && <p className="tk-rt-done"><Tick /><span>{t.rtRidden}</span></p>}
                  {route.href && <a className="tk-rt-a" href={route.href} target="_blank" rel="noopener">{t.rtMapLink}</a>}
                  {/* the route's own page: its line, the facts, the turn points and a GPX file (the booking app's _rtBtn) */}
                  {rp && rpW && (
                    <TicketRoutePage words={{ open: rpW.open, title: t.route, turns: rpW.turns, gpx: rpW.gpx, lineAlt: rpW.lineAlt, map: t.rtMapLink, close: t.vtClose }}
                      page={{
                        name: rp.name, file: gpxFileName(rp.slug), href: rp.href, pts: rp.pts,
                        turns: rp.turns.map((x) => ({ km: x.km, kmText: t.rtKm(kmText(x.km)), name: x.name })),
                        facts: ([[rpW.dist, rp.km > 0 ? t.rtKm(kmText(rp.km)) : "", true], [rpW.surface, rp.surface, false], [rpW.level, rp.level, false]] as [string, string, boolean][]).filter((x) => x[1]),
                      }} />
                  )}
                  {route.track && <p className="tk-rt-osm">{t.rtOsm}</p>}
                </div>
                {route.track && <svg className="tk-rt-map" viewBox="0 0 40 158" aria-hidden="true" focusable="false"><path d={JCC_TRACK} /><circle cx="12.9" cy="71.4" r="3.2" /></svg>}
              </div>
            )}
            {/* what the rider wrote for our team with the booking (2026-11-19): read here, changed in the booking app's Edit */}
            {deskNote && <div className="tk-dnt"><p className="tk-rt-k">{xp?.note ?? deskNoteWord(locale)}</p><p className="tk-dnt-n"><bdi>{deskNote}</bdi></p></div>}
            {addonRows(looked, t.addons)}
          </TicketMore>
        )}
        {/* a locker on the booking stays in view: its number is what the rider gives at the desk (the booking app's _lkTkHtml);
            ahead of the ride, Change and Remove on its line */}
        {past || lockerLines.length === 0 ? addonRows(lockerLines, t.locker) : (
          <TicketLockers sessionId={primary.sessionId} day={primary.date} ids={rows.map((r) => r.id)} locale={locale} w={mw} sarWord={t.sarWord}
            lines={lockerLines.map((x) => ({ rowId: x.rowId, who: rows.length > 1 ? x.rider : null, text: lockerChip(t.locker, lockers?.get(x.rowId), locale), amount: x.amount }))} />
        )}
        {!!ownLockers?.length && (
          <div className="tk-addons tk-lk-line">
            {ownLockers.map((l) => (
              <div key={l.id} className="tk-ad">
                <span className="tk-ad-n"><span className="tk-lk-chip"><bdi>{lockerChip(t.locker, { period: l.period, code: l.code }, locale)}</bdi></span></span>
                {l.paid && <span className="tk-amt">{t.lockerPaid}</span>}
              </div>
            ))}
          </div>
        )}
        {vlap && (() => {
          // The athlete's place (the booking app's _vlTkHtml): the team's code and the partner on a Doubles
          // race (or that our team is finding one), the division with its distance, the T-shirt, the 5 km
          // time; the ticket question follows (VlTicket).
          const v = primary.vl;
          if (!v) return null;
          const partner = vlPartners?.get(primary.id) ?? "";
          const meta = [
            v.div ? `${vlDivName(v.div, locale, vlEd)} · ${t.rtKm(String(vlDivKm(v.div, vlEd)))}` : "",
            v.shirt ? `${t.vlShirt}: ${v.shirt}` : "",
            v.t5k ? `${t.vlT5Short}: ${t.vlT5[v.t5k]}` : "",
          ].filter(Boolean);
          return (
            <div className="tk-vl">
              {vlIsDbl(v.race) && v.team && (
                <div className="tk-vl-team">
                  <p className="tk-vl-code"><span>{t.vlTeamCode}</span><strong dir="ltr">{v.team}</strong></p>
                  <p className="tk-vl-p">{partner ? t.vlWithPartner(partner) : past ? t.vlNoPartner : t.vlWaitPartner}</p>
                </div>
              )}
              {vlIsDbl(v.race) && !v.team && v.pair && <div className="tk-vl-team"><p className="tk-vl-p">{t.vlPairWait}</p></div>}
              {meta.length > 0 && <p className="tk-vl-meta">{meta.map((x, i) => <span key={i}>{x}</span>)}</p>}
            </div>
          );
        })()}
        {(vlap || arena) && (kamin ? vlKaminView(primary, past) : vlTicketView(primary, past, arena)) !== "none" && (() => {
          // "Do you already have a ticket, or would you like to buy one?" (the owner, 2026-10-23; the booking
          // app's _vtTkHtml): nothing on a past, done or waitlisted place, nor on one staff marked paid with no answer
          const bank = arena ? vlBankWords(locale, AH_BANK) : vlBankWords(locale);
          return (
            <VlTicket arena={arena} entryId={primary.id} answer={primary.vlTicket ?? null} receipt={!!primary.vlReceiptAt} paid={primary.paid}
              name={name} when={`${f({ weekday: "long" })} · ${f({ day: "numeric", month: "short", year: "numeric" })}`}
              amount={kamin ? "" : sar(vlTicketAmount(s?.price, primary.price)).replace(/[\u2066\u2069]/g, "")} bankName={bank.name} bankBank={bank.bank}
              {...(kamin ? { kamin: { url: kaminUrl, sessionId: primary.sessionId, which: vlKaminCase(primary.vl), ...(fresh ? { fresh } : {}), ...(vlCode !== undefined ? { code: vlCode } : {}), t: { title: t.vkTitle, sub: t.vkSub, go: t.vkGo, code: t.vkCode, done: t.vkDone, later: t.vkLater, doneNote: t.vkDoneNote, need: t.vkNeed, subDbl: t.vkSubDbl, doneDbl: t.vkDoneDbl, doneNoteDbl: t.vkDoneNoteDbl, needDbl: t.vkNeedDbl, pairFirst: t.vkPairFirst } } } : {})}
              t={{
                title: t.vtTitle, q: t.vtQ, have: t.vtHave, buy: t.vtBuy, buyTitle: arena ? t.ahBuyTitle : t.vtBuyTitle, buySub: arena ? t.ahBuySub : t.vtBuySub, amount: t.vtAmount, benef: t.vtBenef,
                bank: t.vtBank, iban: t.vtIban, acct: t.vtAcct, copy: t.vtCopy, copied: t.vtCopied, letter: t.vtLetter, rcptLabel: t.vtRcptLabel,
                rcptPick: t.vtRcptPick, rcptChange: t.vtRcptChange, rcptBad: t.vtRcptBad, send: t.vtSend, later: t.vtLater, back: t.vtBack,
                haveNote: t.vtHaveNote, paidNote: t.vtPaidNote, sentNote: t.vtSentNote, needRcpt: arena ? t.ahNeedPay : t.vtNeedRcpt, upload: t.vtUpload, change: t.change, saving: t.vtSaving,
                close: t.vtClose, failed: t.rrFailed,
              }} />
          );
        })()}
        {arena && (() => {
          // The athlete's place: the team's code and the partner once named (or that our team is finding one),
          // and when the heat times come; how to pay is the transfer's line above (2026-11-02)
          const v = primary.ah;
          const partner = vlPartners?.get(primary.id) ?? "";
          return (
            <div className="tk-ah">
              {v?.team && (
                <div className="tk-vl-team tk-ah-team">
                  <p className="tk-vl-code"><span>{t.vlTeamCode}</span><strong dir="ltr">{v.team}</strong></p>
                  <p className="tk-vl-p">{partner ? t.vlWithPartner(partner) : past ? t.ahTeamCode : t.ahWait}</p>
                </div>
              )}
              {v && !v.team && v.pair && <div className="tk-vl-team tk-ah-team"><p className="tk-vl-p">{t.vlPairWait}</p></div>}
              {!past && <p className="tk-ah-heat">{t.ahHeat}</p>}
            </div>
          );
        })()}
        {defe && !past && (
          // when the kits go out and the race starts, then the race question (the booking app's _defeKitHtml, _defeRegHtml)
          <>
            <div className="tk-defe-when">
              <p><span className="tk-defe-k">{t.defeKitLabel}</span><span className="tk-defe-v">{t.defeKitTxt}</span></p>
              <p><span className="tk-defe-k">{t.defeRaceLabel}</span><span className="tk-defe-v">{t.defeRaceTxt}</span></p>
            </div>
            {raceRegAsked(primary, s, today) && (
              <RaceRegQuestion entryId={primary.id} initial={primary.raceReg ?? null} url={DEFE_RACE_URL}
                t={{ q: t.defeRegQ, sub: t.defeRegSub, noNote: t.defeRegNoNote, code: t.defeRegCode, link: t.defeRegLink, yesNote: t.defeRegYesNote, yes: t.yes, no: t.no, change: t.change, failed: t.rrFailed }} />
            )}
          </>
        )}
        {bu && !past && (
          // where and when the race bib and the kit are collected, with its map, and when the race starts, then the race
          // question in the race's words, with no discount code (the booking app's _buKitHtml, _defeRegHtml)
          <>
            <div className="tk-defe-when tk-bu-when">
              <div className="bu-bib">
                <BuBib label={t.buKitLabel} txt={t.buKitTxt} today={today} day={{ today: t.today, tomorrow: t.tomorrow }} />
                <a className="bu-bib-map" href={BU_MAP_URL} target="_blank" rel="noopener">{t.mapWord}</a>
              </div>
              <p><span className="tk-defe-k">{t.defeRaceLabel}</span><span className="tk-defe-v">{t.buRaceTxt}</span></p>
            </div>
            {raceRegAsked(primary, s, today) && (
              <RaceRegQuestion entryId={primary.id} initial={primary.raceReg ?? null} url={BU_RACE_URL}
                t={{ ...buRegText(t), yes: t.yes, no: t.no, change: t.change, failed: t.rrFailed }} />
            )}
          </>
        )}
        {ktri && !past && (
          // when to report, the race (picked or changed here) and the gate pass, then the race question (the booking app's
          // _ktKnowHtml, _ktRegNoHtml)
          <>
            <KtriKnow entryId={primary.id} race={primary.triVisitor ? null : primary.triRace} done={primary.status === "done"} visitor={!!primary.triVisitor}
              races={ktriRaceOpts(t, clock, sar)} rent={!primary.triVisitor && ktriBike(primary.type) === "rent"}
              yours={primary.triVisitor ? "" : ktriBikeText(primary.type, primary.size, { typeName, pay: t.ktBikePay, own: t.ktOwnBike, price: typePrices?.[primary.type] != null ? sar(typePrices[primary.type]) : null })}
              team={ktTeams?.get(primary.id) ?? (primary.triTeam ? { team: primary.triTeam, legs: primary.triLegs ?? [], mates: [] } : null)}
              t={{ reportK: t.ktReportK, report: `${clock(KTRI_REPORT)} · ${t.ktReportV}`, bikeK: t.ktBikeK, bike: t.ktBikeV, yourK: t.ktBikeYourK, raceK: t.ktRaceK, gateK: t.ktGateK, gateV: t.ktGateV, pick: t.ktPick, saved: t.ktRaceSaved, change: t.change, failed: t.rrFailed,
                comeK: t.ktComeK, visV: t.ktVisV, team: ktTeamText(t), close: t.vtClose }} />
            {raceRegAsked(primary, s, today) && (
              <RaceRegQuestion entryId={primary.id} initial={primary.raceReg ?? null} url={KTRI_REG_URL}
                t={{ q: t.ktRegQ, sub: t.ktRegSub, noNote: t.ktRegNoNote, code: "", must: t.ktRegMust, link: t.ktRegLink, yesNote: t.ktRegYesNote, yes: t.yes, no: t.no, change: t.change, failed: t.rrFailed }} />
            )}
          </>
        )}
        {t1 && !past && (
          // the race and its distances, the discount code with its note and the way to T100's registration, then the race
          // question (the booking app's _t1KnowHtml, _t1RegBox); a relay racer's adds the team box. No visitor, no wallet pass.
          <>
            <div className="tk-t1-know">
              <img className="tk-t1-logo" src="/site/t100-logo.svg" alt="" aria-hidden="true" width={200} height={61} decoding="async" />
              {t1Race && <p><span className="tk-t1-k">{t.ktRaceK}</span><span className="tk-t1-v">{t1Race.name}</span><span className="tk-t1-d">{t1Race.dist}</span></p>}
              {t1.bike && <T100Bike key={`${primary.type}-${primary.size ?? ""}`} row={primary} b={t1.bike} t={{ change: t.change, close: t.vtClose }} />}
              <p><span className="tk-t1-k">{t1.codeK}</span><strong className="tk-t1-code" dir="ltr">{T100_CODE}</strong></p>
              <p className="tk-t1-note">{t1.codeNote}</p>
              <a className="tk-t1-go" href={T100_REG_URL} target="_blank" rel="noopener">{t1.regGo}</a>
            </div>
            {isT100Relay(primary.t1Race) && (
              <T100Team entryId={primary.id} done={primary.status === "done"} t={ktTeamText(t)}
                initial={ktTeams?.get(primary.id) ?? (primary.triTeam ? { team: primary.triTeam, legs: primary.triLegs ?? [], mates: [] } : null)} />
            )}
            {raceRegAsked(primary, s, today) && (
              <RaceRegQuestion entryId={primary.id} initial={primary.raceReg ?? null} url={T100_REG_URL}
                t={{ q: t1.regQ, sub: t1.regSub, noNote: t1.regNo, code: "", link: t1.regGo, yesNote: t1.regYes, yes: t.yes, no: t.no, change: t.change, failed: t.rrFailed }} />
            )}
          </>
        )}
        {ktbus && !past && kbw && (
          // the option and its price (changed by cancelling and booking again, 2026-12-02 evening), the meeting point, the gathering time or "To be announced", the
          // round trip (2026-12-02)
          <KtbusKnow opt={primary.ktTrans ?? null} bike={primary.ktBike ?? null} open={canEdit && !active} meetMap={s?.meetUrl ?? null}
            gather={s?.times ? `${clock(s.times[0])} · ${f({ weekday: "long" })} ${f({ day: "numeric", month: "short" })}` : ""} w={kbw} t={{ map: t.directions }} />
        )}
        {/* KAUST gate access, while answered No or not at all (2026-12-02): where to book it, and "I have it now" */}
        {/* the bus's riders: KAUST gate pass through the hotel, with the driver's and the bus's documents (2026-12-02 night) */}
        {ktbus && !past && kbw && primary.status !== "waitlist" && ktbDocsShown(primary, s) && <KtbusDocs w={kbw} failed={t.rrFailed} />}
        {ktbus && !past && kbw && ktbGateAsk(primary.ktGate) && <KtbusGate entryId={primary.id} w={kbw} failed={t.rrFailed} />}
        {ktbus && kbw && primary.ktTrans && vlTicketView(primary, past, true) !== "none" && (
          // the transfer to MicroMobility's own account, with the booking's reference, and the receipt's picture staff confirm
          // (customer_vl_ticket, as Arena Heros': no question, no "I have a ticket")
          <VlTicket arena bank={KTB_BANK} refNo={ktbRef(primary.id)} entryId={primary.id} answer={primary.vlTicket ?? null} receipt={!!primary.vlReceiptAt} paid={primary.paid}
            name={name} when={`${f({ weekday: "long" })} · ${f({ day: "numeric", month: "short", year: "numeric" })}`}
            amount={sar(primary.price).replace(/[\u2066\u2069]/g, "")} bankName={vlBankWords(locale, KTB_BANK).name} bankBank={vlBankWords(locale, KTB_BANK).bank}
            t={{
              title: t.vtTitle, q: t.vtQ, have: t.vtHave, buy: t.vtBuy, buyTitle: kbw.buyTitle, buySub: kbw.buySub, amount: t.vtAmount, benef: t.vtBenef,
              bank: t.vtBank, iban: t.vtIban, acct: t.vtAcct, copy: t.vtCopy, copied: t.vtCopied, letter: t.vtLetter, rcptLabel: t.vtRcptLabel,
              rcptPick: t.vtRcptPick, rcptChange: t.vtRcptChange, rcptBad: t.vtRcptBad, send: t.vtSend, later: t.vtLater, back: t.vtBack,
              haveNote: t.vtHaveNote, paidNote: t.vtPaidNote, sentNote: t.vtSentNote, needRcpt: kbw.needPay, upload: t.vtUpload, change: t.change, saving: t.vtSaving,
              close: t.vtClose, failed: t.rrFailed, ref: kbw.refK,
            }} />
        )}
        {ktri && !past && ktbusHref && <KtbusOffer locale={locale} href={ktbusHref} className="tk-ktb-offer" />}
        {yoga && !past && (
          // what to know before arriving (the booking app's _ygKnowHtml): who leads it, the level, what to bring
          <div className="tk-yg-know">
            {yogaKnow({ leadK: t.ygLeadK, leadV: t.ygLeadV, durK: "", levelK: t.ygLevelK, levelV: t.ygLevelV, bringK: t.ygBringK, bringV: ownBring && bring.all.some((k) => k !== "pay") ? "" : t.ygBringV }).filter(([, v]) => v).map(([k, v]) => (
              <p key={k}><span className="tk-yg-k">{k}</span><span className="tk-yg-v">{v}</span></p>
            ))}
          </div>
        )}
        {/* the AlUla Trail Race Trip, approved: the bank transfer is made in the booking app, on this booking's ticket there */}
        {alHeld && !allWl && links.manage && <a className="tk-al-pay" href={links.manage}>{t.ahBuyTitle}</a>}
        {/* how the Tee Painting Workshop is paid (the owner's option 48, 2026-12-30): the race's block (customer_vl_ticket), a transfer
            to MicroMobility's own account under the booking's reference and the receipt staff confirm; nothing on a free or paid place */}
        {paint && !past && kbw && rows.filter((r) => r.price > 0 && vlTicketView(r, past, true) !== "none").map((r) => (
          <VlTicket key={r.id} arena bank={KTB_BANK} refNo={ktbRef(r.id)} entryId={r.id} answer={r.vlTicket ?? null} receipt={!!r.vlReceiptAt} paid={r.paid}
            name={name} when={`${f({ weekday: "long" })} · ${f({ day: "numeric", month: "short", year: "numeric" })}`}
            amount={sar(r.price).replace(/[\u2066\u2069]/g, "")} bankName={vlBankWords(locale, KTB_BANK).name} bankBank={vlBankWords(locale, KTB_BANK).bank}
            t={{
              title: t.vtTitle, q: t.vtQ, have: t.vtHave, buy: t.vtBuy, buyTitle: t.ahBuyTitle, buySub: t.tpBuySub, amount: t.vtAmount, benef: t.vtBenef,
              bank: t.vtBank, iban: t.vtIban, acct: t.vtAcct, copy: t.vtCopy, copied: t.vtCopied, letter: t.vtLetter, rcptLabel: t.vtRcptLabel,
              rcptPick: t.vtRcptPick, rcptChange: t.vtRcptChange, rcptBad: t.vtRcptBad, send: t.vtSend, later: t.vtLater, back: t.vtBack,
              haveNote: t.vtHaveNote, paidNote: t.vtPaidNote, sentNote: t.vtSentNote, needRcpt: rows.length > 1 ? `${r.name}: ${t.tpNeedPay}` : t.tpNeedPay, upload: t.vtUpload, change: t.change, saving: t.vtSaving,
              close: t.vtClose, failed: t.rrFailed, ref: kbw.refK,
            }} />
        ))}
        {paint && !past && (
          // what it is (2026-11-23)
          <div className="tk-tp-know">
            {paintKnow({ whatK: t.tpWhatK, whatV: t.tpWhatV }).map(([k, v]) => (
              <p key={k}><span className="tk-tp-k">{k}</span><span className="tk-tp-v">{v}</span></p>
            ))}
          </div>
        )}
        {bw && (
          // the short rules, what confirmed donors get, and the free ride once staff confirmed the donation (the booking
          // app's _bldTkHtml, _bldRwHtml); a code that has been used says so, as there
          <div className="tk-bld">
            {primary.bloodClub && <p className="tk-bld-club">{bw.clubLabel}: <b><bdi>{primary.bloodClub}</bdi></b></p>}
            {past && !vis && <p className="tk-bld-note">{bw.rewardNote}</p>}
            {reward && (
              <div className="tk-bld-rw">
                <p className="tk-bld-rw-t">{bw.rewardTitle}</p>
                {reward.used
                  ? <p>{vis ? bw.rewardUsedVis : bw.rewardUsed}</p>
                  : <><p className="tk-bld-rw-c" dir="ltr">{reward.code}</p>{reward.expiresAt && <p>{(vis ? bw.rewardTxtVis : bw.rewardTxt).replace("{0}", fmtShort(reward.expiresAt))}</p>}</>}
              </div>
            )}
          </div>
        )}
        {!donor && !allWl && !kamin && (free || extrasCost !== null) && (
          <div className="tk-total">
            <span className="tk-total-k">{t.total}</span>
            {vat && <small className="tk-vat">{t.vat}</small>}
            <strong>{free ? t.free : <Sar n={total} word={t.sarWord} />}</strong>
            {payTag && <span className={`tk-pay ${payPaid ? "paid" : "due"}`}>{payPaid ? <Tick /> : <span className="dot" aria-hidden="true" />}{payTag}</span>}
          </div>
        )}
        {due && (due.used > 0 || (due.left > 0 && (balance ?? 0) > 0)) && (
          <WalletPay ids={due.ids} on={due.used > 0} title={wWords.title} failed={wWords.failed}
            sub={due.used <= 0 ? wWords.have.replace("{0}", sar(balance ?? 0))
              : due.left > 0 ? wWords.usingLeft.replace("{0}", sar(due.used)).replace("{1}", sar(due.left))
              : wWords.usingAll.replace("{0}", sar(due.used))} />
        )}
        {paidOnline && <p className="tk-line tk-online">{t.paidOnline}</p>}
        {unpaid.length > 0 && <TicketPayNow ids={unpaid} held={heldTill} locale={locale} />}
        {!allWl && !past && bikes && <p className="tk-line">{s?.approval ? t.helmetFree : t.helmetLine}</p>}
      </div>

      {/* a finished session: its place in the rider's own count, and the kind's next date (XF09) */}
      {past && <TicketRecap recap={xp?.recap} />}
      {passFirst && pass}
      {/* Directions and More side by side (More: Calendar, Share, the changes, Help, Cancel), the Live map on its own row (bk9) */}
      {!past && <div className="tk-actions tk-go">
        {spotView && pw ? <PlacePop p={spotView} w={placeWords(pw, mw.close)} className="tk-btn tk-dir"><Pin />{placeLabel}</PlacePop> : way && (
          <TicketDir href={way} apple={P?.place?.pin ? appleDir(P.place.pin) : links.place === BOOTH_DIR ? BOOTH_APPLE : null} words={{ title: placeLabel, apple: t.mapsApple, google: t.mapsGoogle, close: t.vtClose }}>
            <Pin />{placeLabel}
          </TicketDir>
        )}
        {/* More (bk9): a run booking is never changed, only cancelled, as in the booking app; a ride staff approve neither, but
            for the Farm House Night, whose Edit takes family members off by name (2026-11-13, _fhDropOpen); Victory Lap's and
            Arena Heros' details change in the booking app (Change details, _vlEditOpen); nothing is held on a waitlist: the
            rider leaves it (leaveWlBtn) */}
          <TicketManage sessionId={primary.sessionId} day={primary.date} ids={rows.map((r) => r.id)} locale={locale} allWl={allWl} noBike={!bikes}
            change={canEdit && manage} title={mTitle} who={mWho}
            cal={ics && !allWl ? { href: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`, download: `micromobility-${primary.date.replace(/-/g, "")}.ics` } : null}
            share={links.share ? { text: shareText, url: links.share } : null}
            split={split && pw ? whoWords(pw) : null} moveFirst={!!P?.moves && s?.kind === "jcc"} plan={plan && pw ? { text: plan, label: pw.mtPlan } : null}
            help={links.help ? { href: helpAboutHref(links.help.href, `${name} · ${day}`), label: links.help.label } : null}
            can={{
              edit: !noNum && !run && !vlap && !arena && !donor && (bikes || PARTY_KINDS.includes(s?.kind ?? "")),
              farm: farm && rows.length > 1,
              // moved only to another circuit night (_rsTarget), so a booking with a bike that staff do not approve, never the
              // National Day ride: a session without a bike or one staff approve would be offered nothing (the database refuses
              // a move off a ride staff approve)
              move: !noNum && !run && !vlap && !arena && !donor && bikes && s?.kind !== "snd96",
              extras: !noNum && !run && !vlap && !arena && !paint && !ktbus && !donor && !s?.free,
            }} likely={moreLikely(rows, s)}
            vlEdit={(vlap && rows.length === 1 && primary.vl) || (arena && rows.length === 1 && primary.ah) ? links.manage : null}
            t={{ edit: t.edit, cancel: t.cancel, leaveWl: t.leaveWl, vlEdit: t.vlEdit, cancelled: t.cancelled, sarWord: t.sarWord,
              more: t.more, calendar: t.calendar, share: t.share, copied: t.vtCopied, close: t.vtClose }}
            w={mw} typeNames={typeNames}
            // staging: a place paid online is cancelled with where its money goes back (components/pay/TicketPay.tsx), in place of the plain Cancel
            cancel={paidOnline && online ? <TicketPayCancel ids={rows.filter((r) => r.status === "waiting" || r.status === "waitlist").map((r) => r.id)} amount={onlineBack}
              refundable={refundable(primary.date, online.today, online.refundDays)} refundDays={online.refundDays} amountText={sar(onlineBack)} locale={locale} label={allWl ? t.leaveWl : undefined} /> : null} />
        {links.live && <a className="tk-btn tk-map" href={links.live}><Live />{t.liveMap}</a>}
      </div>}
      {/* "Safety feedback" once the session is over, for 7 days (the booking app's _sfyBtn): its form is the app's */}
      {((past && links.photos) || links.safety) && <div className="tk-actions tk-sfy">
        {past && <RidePhotos href={links.photos} locale={locale} className="tk-btn" icon />}
        {links.safety && <a className="tk-btn" href={links.safety}><Shield />{safetyWords(locale).btn}</a>}
      </div>}
      {!passFirst && pass}
      {kept && <KeepTicket ticket={kept} />}
    </article>
  );
}

/** A cancelled booking, one quiet row under the tickets until its day has gone (the booking app's _mrCxRow, 2026-11-10):
 *  what it was, when, and who cancelled it. With no email or SMS the page is the rider's only record of it. It holds no
 *  code and no money: the place is gone, and where any money went is the desk's to say. A whole ride called off keeps why
 *  (`why`, when staff said) and the pop-up's button to the next date (the owner's option 45, 2026-12-30). */
export function TicketCancelled({ locale, date, session: s, name, by, at, t, gather, start, again = null, none = "", next = null, why = "" }: {
  locale: string; date: string; session: TicketSession | undefined; name: string; by: "staff" | "customer" | ""; at?: string; t: TicketText; gather: string; start: string;
  /** Book again on the rider's own cancel (TicketAgain); `none`, a waitlist no place opened from ("No place opened"), said in
   *  the chip's place; `next`, the next date the rider can book (2026-12-25). */
  again?: { ids: string[]; session: string; label: string; no: string; failed: string } | null; none?: string; next?: { href: string; label: string } | null; why?: string;
}) {
  const d = new Date(`${date}T00:00:00Z`);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { ...o, timeZone: "UTC" }).format(d);
  const when = timesText(s?.times, !!s?.gathers, (x) => fmtClock(x, locale), s?.kind === "farm" ? { gather: t.fhArrive, start: t.fhDinner } : { gather, start });
  // when it was cancelled, in Riyadh time, as the booking app's In / Out lines say theirs ("Cancelled: 20 Nov 2026, 2:32 PM";
  // the user, 2026-11-20: "whenever anyone cancels their booking show the time of cancellation too")
  const stamp = dayClock(at, locale, { day: "2-digit", month: "short", year: "numeric" });
  return (
    <div className="tk-cx">
      <p className="tk-cx-top"><span className="tk-cx-n">{name}</span><span className={`tk-cx-chip${by === "staff" ? " us" : " you"}`}>{none ? none : by === "staff" ? t.cxByUs : by === "customer" ? t.cxByYou : t.cancelled}</span></p>
      <p className="tk-cx-w"><bdi>{f({ weekday: "long" })} {f({ day: "numeric", month: "short", year: "numeric" })}</bdi>{when && <> · <bdi>{when}</bdi></>}</p>
      {why && <p className="tk-cx-w">{why}</p>}
      {stamp && <p className="tk-cx-at">{t.cancelled}: <bdi>{stamp}</bdi></p>}
      {again && <TicketAgain {...again} name={name} />}
      {next && <a className="tk-btn tk-cx-again" href={next.href} aria-label={`${next.label} · ${name}`}>{next.label}</a>}
    </div>
  );
}
