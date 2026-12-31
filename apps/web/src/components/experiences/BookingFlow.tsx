"use client";

import { authGen } from "@/components/account/quiet";
import "./flow-styles";
import { lvlView } from "@/lib/level";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useLocalize } from "@/i18n/TxProvider";
import { fill } from "@/i18n/tx";
import { intlOf, isRtl } from "@/i18n/locales";
import { dayClock } from "@/lib/clock";
import type SignInForm from "@/components/account/SignIn";
import type Ticket from "@/components/booking/TicketCard";
import { T as TICKET } from "@/components/booking/tickets.text";
import {
  EVENT_SEAT_MAX, JCC_ACCOUNT_CAP, MDT_STOPS, addonCap, addonCatRank, addonsCost, asciiDigits, codeOne, eventSteps, fromPrice, genderRefused, hasDetailsStep, hasFriGroupStep, hasRideGroups, holderIndex, kidsHeight, maxRiders, mdtDue, ownerOpen, needsBike, needsWaiver, nextStep, partyOf, partyRide, pgDue, prevStep, promoDiscount, topPrices,
  ownQ, OWN_Q_TYPES, refCodeKind, refCodeSessOk, freeCodeSessOk, workCodeSessOk, regSteps, rentalTotal, riderDone, riderPrices, rideGroupsOf, rgOk, groupKmOf, sessionAddons, setParty, typeOptions, unnamedPlace, validateRiders, waiverKind, datesLive,
  type AddonItem, type AddonPick, type BikeType, type BookAccount, type BookSession, type PgField, type PriceLine, type Prices, type Promo, type Refusal, type Rider, type RiderError, type RideGroup, type Step, typeTaken, typeWaits, waitPlan,
} from "@/lib/booking";
import { funnel, funnelDone, visitIn } from "@/lib/funnel";
import { radioKey, tabStop } from "@/lib/radio-keys";
import { riyalNum } from "@/components/booking/Sar";
import { natOptions, type NatOption } from "@/lib/nationality";
import { dobError } from "@/lib/account-profile";
import DobBoxes, { isDob } from "@/components/DobBoxes";
import { rpcResult } from "@/lib/rpc-client";
import { genderChip } from "@/lib/session-gender";
import { ticketCue, type AddonItem as TicketAddonItem, type TicketRoute, type TicketRow, type TicketSession } from "@/lib/tickets";
import { Ic, KindIc } from "./BookIcons";
import { CalendarIcon } from "@/components/site/Icons";
import EmptyState from "@/components/site/EmptyState";
import BookShape from "@/components/xp/BookShape";
import { T, type BookingText } from "./Booking.text";
import { ComeSection } from "@/components/booking/ComeTimes";
import { comeTimes } from "@/lib/still-coming";
import "@/components/booking/ticket-styles";
import type { BookMoreWords } from "./BookMore.words";
import PartyStepper from "./PartyStepper";
import { Unfetched, Waiting } from "./Unfetched";
import type Lockers from "@/components/booking/LockerPick";
import type { LockerState } from "@/components/booking/LockerPick";
import type * as LockerFileNs from "@/components/booking/LockerPick";
import { barFixed, orderRiders, payDue, riderOfSaved, ridersToSave, ticksRiders, xpSteps, NOTE_MAX, PAY_SAID, type SavedRider, type XpPartyRider, type XpStep } from "@/lib/booking-xp";
import { friendRide } from "@/lib/friends";
import { BOOTH_APPLE, BOOTH_DIR, codeKindOf, codeReady, fmtClock, icsFor, icsPin, icsPlace, meetHeld, meetsAt, placeLink, wlCollectTime } from "@/lib/tickets";
import XpStepHead from "@/components/xp/XpStepHead";
import XpStrip, { XpStepsSaid, hasStrip } from "@/components/xp/XpStrip";
import { BikeCompare, BikeTiles, bikeSrc, type BikeOption } from "@/components/xp/XpBikes";
import { nextForTypes, type TypeNight } from "@/lib/xp/next-type";
import { BIKE_ORDER, bikesFor, isMe, nameKey, riderOfPick, riderPicks, usualFill, type RiderPick } from "@/lib/xp/party";
import type Face from "@/components/xp/XpBookedFace";
import { LK_TIMES } from "@/lib/locker-times";
import XpBookBar from "@/components/xp/XpBookBar";
import XpBooked, { type XpBookedRow } from "@/components/xp/XpBooked";
import type { XpDetailsProps } from "@/components/xp/XpDetails";
import XpRiders from "@/components/xp/XpRiders";
import type { FlowWords } from "./flow-words";
import { KindFacts } from "@/components/xp/XpKindParts";
import { useXpKind } from "@/components/xp/useXpKind";
import { isRaceRegKind } from "@/lib/tickets";
import type { TriTeam } from "@/lib/ktri";
import { noteDrawn } from "@/components/account/quiet";
import Ltr from "@/components/site/Ltr";
import ShirtSizes from "@/components/account/ShirtSizes";
import { shirtClean, type ShirtSize } from "@/lib/shirt";
import { glide } from "@/lib/motion";
import { useTabLoop } from "@/components/site/use-dialog-focus";
import NewRoute from "./NewRoute";
import { heightOk } from "@/lib/booking";
import type { XpAgainRider } from "@/lib/xp/again";
import { atOfState, cameFrom, draftKey, draftWorth, forgetDrafts, mdtHref, parseDraft, popMove, prevOfState, stepOfState, type BookDraft } from "@/lib/booking-draft";
import { kindStep } from "@/lib/booking-kinds";
import { netSay } from "@/lib/net-words";

// Booking on micromobility.sa itself (the owner, 2026-10-03: "full booking on the website"; the user, 2026-11-19: "make
// sure all customers can do everything they want in the booking app to do it on the main website"), as the booking app's
// own wizard books one (renderRegister): the date, the details (the riders where there is a bike, an event's seats, the
// Farm House Night's family), and Review & confirm with the waiver ticked right above the button, then one ticket per
// place. Staging's flow (its BookingFlow.tsx), less its online payment (paid rides are paid at the desk, as in the booking
// app, until Moyasar can run on live), its packs, gifts and early bird, and its bar fixed to the bottom of a phone's screen
// (the owner: no bottom bars). Experiences' last step opens it on the date picked there (?ev=&session=); Back from its
// first step goes back to Experiences.
// Every gate the app has stands in front of the same step: sign in (or Create account, on this site), a member's ride, a
// ride the rider was turned down for, the details staff asked for (each one opens its own page of My Account), the profile
// page (the nationality from the first booking, the birth date from the fourth), a session for the other gender. The
// account is read when the steps open (/api/booking/account), never drawn into the page. The booking itself is the
// server's (app/api/booking): every price is the database's, never this page's, and its refusals are said in the app's
// words.
//
// What a rider may never reach, or reaches only later, is fetched then (2026-12-25): these pieces and their words were
// two thirds of what opening the steps cost. Your details, for a visitor who is not signed in (fetched beside the account's
// read when the page was drawn for one: v2.out); the lockers while the riders are filled in; the tickets while the review is read, so the
// booked screen has them at once; and the sign-in pop-up, the race's question, the transport's card and the survey when
// they are due. The words come from the server in the page's language alone (flow-words.ts). A piece that cannot be fetched
// is asked for twice; the steps then say so where they cannot go on without it (Unfetched), and leave it out where they
// can: the booked screen still says everything, and My Bookings has the ticket.
const none = { default: () => null };
const XpDetails = dynamic<XpDetailsProps>(() => import("@/components/xp/XpDetails").catch(() => import("@/components/xp/XpDetails")).catch(() => ({ default: Unfetched })), { ssr: false, loading: Waiting });
const SignIn = dynamic<Parameters<typeof SignInForm>[0]>(() => import("@/components/account/SignIn").catch(() => import("@/components/account/SignIn")).catch(() => ({ default: Unfetched })), { ssr: false, loading: Waiting });
const LockerPick = dynamic<Parameters<typeof Lockers>[0]>(() => import("@/components/booking/LockerPick").catch(() => import("@/components/booking/LockerPick")).catch(() => none), { ssr: false });
const TicketCard = dynamic<Parameters<typeof Ticket>[0]>(() => import("@/components/booking/TicketCard").catch(() => import("@/components/booking/TicketCard")).catch(() => none), { ssr: false, loading: Waiting });
const XpBookedFace = dynamic<Parameters<typeof Face>[0]>(() => import("@/components/xp/XpBookedFace").catch(() => import("@/components/xp/XpBookedFace")).catch(() => none), { ssr: false, loading: Waiting });
const XpRaceAsk = dynamic<{ locale: string; ids: string[] }>(() => import("@/components/xp/XpRaceAsk").catch(() => import("@/components/xp/XpRaceAsk")).catch(() => none), { ssr: false });
const KtbusOffer = dynamic<{ locale: string; href: string }>(() => import("@/components/xp/KtbusOffer").catch(() => import("@/components/xp/KtbusOffer")).catch(() => none), { ssr: false });
const SurveyBooked = dynamic<{ locale: string }>(() => import("@/components/survey/SurveyBooked").catch(() => none), { ssr: false });

export type FlowEvent = { key: string; title: string; meta: string; logo: string; note: string; sessions: BookSession[] };
export type FlowText = { eventTitle: string; noDates: string; membersNote: string; clubLink: string; gather: string; start: string;
  /** The dates' title (Experiences > Steps: "Pick a date"). */
  dateTitle?: string };
export type FlowLinks = {
  /** The community application (Apply for membership), and the words for a rider whose application waits (card 11). */
  apply: string;
  applied?: { waits: string; see: string };
  /** My Bookings on this site (/bookings). */
  account: string;
  /** Create account on this site (/signup), with the way back to this ride. */
  signup: string;
  /** Each detail staff may ask for, by the page of My Account that holds it (customer_fix_fields' names). */
  fix: Record<string, string>;
  /** The Club page, "" while staff have it switched off. */
  club: string;
  /** Directions to the circuit. */
  place: string | null;
};
type Props = {
  locale: string;
  /** The steps' words in the page's language alone, read on the server (flow-words.ts): imported here, every language of
   *  their tables rode in the steps' script (full review 2026-12-24). */
  words: FlowWords;
  events: FlowEvent[];
  prices: Prices;
  /** Each type's highest fare (ride_prices max_price, lib/biz.ts faresOf); a type quoted above its fare reads as a range. */
  maxPrices?: Prices;
  /** Riders per account on a circuit night: the booking app's Settings > Business (jcc_account_cap). */
  jccCap?: number;
  /** Seats per account on a ticketed event: Settings > Business (event_seat_max). */
  seatMax?: number;
  /** Riders per account on a Petromin night: Settings > Business (group_ride_max). */
  groupMax?: number;
  items: AddonItem[];
  start: { ev: string | null; session: string | null };
  text: FlowText;
  links: FlowLinks;
  today: string;
  now: number;
  typeNames: Record<string, string>;
  routes: Record<string, TicketRoute | null>;
  /** Experiences itself: Back from the first step and Book another go there. */
  exit: string;
  /** The steps at /experiences/<kind>/<date>/book (the owner's picks of 2026-12-01); absent, the steps are exactly
   *  the ones /experiences?ev=&session= has always drawn. */
  v2?: FlowV2;
};
/** What the rebuilt steps add (XK01-B, XK02-B, XK03-B, XK04-B, XB04-C, XA01-B): the date is the address', so `events`
 *  holds that one date and there is no date step; a visitor who is not signed in meets "Your details" in place of the
 *  sign-in pop-up; a circuit night's riders are ticked from the account's saved ones; the review says where it is paid
 *  and how it is cancelled; the bar is fixed to a phone's bottom only while there is something to continue; and the
 *  booked screen says what happens next. */
export type FlowV2 = {
  /** The head line: the session's name, its day without the year, and its time. */
  name: string; day: string; time: string;
  /** "Change": the kind's own page, with its dates. `exit` is the date's page; this is Experiences' list (Book another). */
  kindHref: string; listHref: string;
  /** The review's two fact rows (Website > Pages > xp: staff's words); "" leaves the row out. */
  payRow: string; cancelRow: string;
  /** The booked screen's rows: when bikes go out, when it gathers (each in the page's clock, null for none), and where
   *  it is with its map link. */
  collect: string | null; gather: string | null; place: { name: string; map: string | null } | null;
  /** The word for when it gathers where the kind has its own (the Farm House Night's "Arrival"); else "Gathering". */
  gatherWord?: string;
  /** The Privacy Notice's dialog on the page, by its id (the sign-up's link opens it). */
  notice: string;
  /** The page was drawn for a visitor who is not signed in: Your details is their first step. */
  out?: boolean;
  /** The visitor holds the tag of the date's kind (petromin_member, vlap_member): a Petromin night or a Victory Lap date is
   *  theirs to book as it is a Community member's (the database's _community_booking_gate). */
  tagged?: boolean;
  /** A Petromin night's invitation into the circuit (lib/rides.ts inviteOf): shown once before the night is booked, as
   *  the booking app shows it (showPmInvite), and on the booked screen. */
  invite?: string | null;
  /** The KAUST Triathlon's booked screen: where KAUST Triathlon Transport is booked (2026-12-02, "Need a ride to KAUST?"),
   *  while a transport date is open to a member; absent otherwise. */
  ktbus?: string;
  /** Several dates booked in one go (the booking app's _mdt, circuit nights only): the other dates ticked with the
   *  address' own, the switch's words, and each date's booking address by its id. */
  several?: { dates: BookSession[]; label: string; hrefs: Record<string, string> };
  /** Ride again (lib/xp/again.ts, 2026-12-25): the riders the steps open with, each answer theirs to change. */
  again?: readonly XpAgainRider[];
  /** The kind's next date with places: where the riders go, with what they answered, when the last place here is gone. */
  next?: { id: string; href: string; label: string };
  /** The kind's coming dates with places, read when a bike type is short here: the first that still has the types picked
   *  is offered under the bikes of a rider whose type says Waitlist (lib/xp/next-type.ts, the pick 34 of 2026-12-30). */
  nights?: readonly TypeNight[];
  /** Since 2026-12-25 (the owner's picks 23 and 26): "When will you come?" on a circuit night's booked screen, with the last time
   *  staff take, and what the calendar file says: its reminder, the booking app's My Bookings, and the place's pin. */
  after?: { come: string; failed: string; last: number; alarm: string; bookings: string | null; place: { name: string; pin: string; url: string | null; label: string } | null };
};

/** The review's locker picker, fetched with the review: its file, and what a locker asked for comes back as. */
type LockerFile = typeof LockerFileNs;
type LockerAnswer = Awaited<ReturnType<LockerFile["reserveLockers"]>>;
type Modal =
  | { kind: "signin" } | { kind: "members" } | { kind: "rejected"; s: BookSession } | { kind: "fix" }
  /** The Friday Ride to an account without its tag (2026-12-10; the booking app's _friLockModal): only holders register. */
  | { kind: "fri"; s: BookSession }
  | { kind: "gone" }
  | { kind: "gender"; s: BookSession; refusal: Refusal }
  /** `send`: a detail several dates make due before the last of them, asked before any is sent; saved, they are sent. */
  | { kind: "profile"; community: boolean; ask: PgField[]; next: string | null; send?: true }
  | { kind: "bike"; slot: number } | { kind: "group"; g: RideGroup } | { kind: "waiver" }
  /** v2: a saved rider is taken off the account, once the rider says so. */
  | { kind: "rmrider"; rider: SavedRider }
  /** v2: several dates and none could be booked: each with its reason (the booking app's _mdtFails). */
  | { kind: "failed"; list: Failed[] }
  /** v2: a Petromin night's invitation, before the booking is sent (`wl`: the booking joins the waitlist). */
  | { kind: "invite"; wl: boolean }
  /** staging: the locker picked on the review could not be held on a booking that goes on to its payment page: said
   *  before the rider leaves for it (`url`: /pay/<id>). */
  | { kind: "lkpay"; line: string; url: string } | null;
/** `booked`: the rows the database stored (the route's), so a ticket my_bookings did not return in time is still counted. */
type Done = { tickets: TicketRow[]; booked: { id: string; status: string; sessionId?: string; friend?: true }[]; session: TicketSession | null; addonsSaved: boolean; route: TicketRoute | null;
  /** The locker picked on the review, once reserved: said when the database held another door, or could not hold one. */
  locker?: string;
  /** v2: what is paid at the booth (lib/booking-xp.ts payDue), null when there is nothing to say; the note that did not save. */
  due?: number | null; noteLost?: boolean;
  /** v2, a KAUST Triathlon relay: the team started or joined with the booking, or why it was not (lib/booking-server.ts). */
  tri?: { op: "new" | "join"; team?: string; error?: string }; triTeams?: Map<string, TriTeam>;
  /** v2, a Victory Lap Doubles team joined: the partner's first name, by booking. */
  vlPartners?: Map<string, string>;
  /** Several dates: each ticket's session, and the dates that were not booked with the refusal of each. */
  sessions?: Record<string, TicketSession>; failed?: Failed[] };
type Failed = { id: string; error: string; detail?: string; typeFull?: boolean };
/** Dates a rider can book again as they are, once the detail owed is given or the connection is back. */
const againOf = (failed?: Failed[]): string[] => (failed ?? []).filter((x) => x.error === "fix_first" || x.error === "generic").map((x) => x.id);

/** An amount as the booking app writes it (_sar): the riyal sign left of the number, isolated left to right, two decimals
 *  only when it has a fraction (57.50); a range "lo – hi" when a type's fare may rise. The sign is drawn for the eye alone
 *  and a screen reader reads `word` ("SAR", "ريال"; components/booking/Sar.tsx). */
function Money({ n, hi, word }: { n: number; hi?: number; word: string }) {
  const one = (v: number) => <><span aria-hidden="true">{"⃁"}</span><span className="mm-sr">{word}</span> {riyalNum(v)}</>;
  return <bdi className="tk-amt" dir="ltr">{one(n)}{hi != null && hi !== n && <> – {one(hi)}</>}</bdi>;
}
/** A sentence with an amount (or any piece) where its {0} is. */
const fillNode = (tpl: string, node: React.ReactNode) => {
  const [a, b = ""] = tpl.split("{0}");
  return <>{a}{node}{b}</>;
};
// the Saturday groups' turning points; the Friday Ride's two options have no picture, nor an "i" (2026-12-20)
const GROUP_IMG: Partial<Record<RideGroup, string>> = { beg: "group-jyc", int: "group-msr" };

/** The kinds whose ticket is its number and its code: the others keep their whole ticket on the booked screen, for what it
 *  asks (a race's registration, a team, a bank transfer, the donation's own number). */
const FACE_KINDS: readonly string[] = ["jcc", "petromin", "wed", "saturday", "fri", "tyouth", "swim", "yoga", "workshop", "event", "farm"];

type AcctState = "loading" | "ready" | "error";

export default function BookingFlow({ locale, words, events: eventsIn, prices, maxPrices, jccCap = JCC_ACCOUNT_CAP, seatMax = EVENT_SEAT_MAX, groupMax, items: itemsIn, start, text, links, today, now, typeNames, routes, exit, v2 }: Props) {
  const t = useLocalize(T);
  const xw = words.book;
  const kw = words.kinds;
  const tk = useLocalize(TICKET);
  const m = words.more;
  const rtl = isRtl(locale);
  const top = useRef<HTMLDivElement>(null);
  const [acctNow, setAcctNow] = useState<BookAccount | null>(null);
  // an owner's account (the BBG tag): every date open with a place, and the add-ons free (lib/booking.ts ownerOpen)
  const bbg = !!acctNow?.bbg;
  const events = useMemo(() => (bbg ? eventsIn.map((e) => ({ ...e, sessions: e.sessions.map(ownerOpen) })) : eventsIn), [bbg, eventsIn]);
  const items = useMemo(() => (bbg ? itemsIn.map((x) => ({ ...x, price: 0 })) : itemsIn), [bbg, itemsIn]);
  const ev = events.find((e) => e.key === start.ev) ?? events[0] ?? null;
  const evKey = ev?.key ?? null;
  const all = useMemo(() => events.flatMap((e) => e.sessions), [events]);
  // The add-ons the tickets list on the confirmation, by name and price (TicketCard addonItems).
  const ticketItems = useMemo(() => new Map<string, TicketAddonItem>(items.map((x) => [x.id, { name: x.name, price: x.price }])), [items]);
  const [acctState, setAcctState] = useState<AcctState>("loading");
  const [selId, setSelId] = useState<string | null>(null);
  const sel = all.find((s) => s.id === selId) ?? null;
  const [step, setStep] = useState<Step>(1);
  const steps = sel ? regSteps(sel) : (ev && eventSteps(ev.sessions)) || ([1, 2, 3] as Step[]);
  const [riders, setRiders] = useState<XpPartyRider[]>([{ name: "", height: "", type: "", ...(v2 ? { you: true as const } : {}) }]);
  // v2: the riders the account keeps (undefined: not read yet; null: this database keeps none, and the riders are typed
  // as they always were), the note for the booth, and whether this visit began signed out (its steps keep Your details)
  const [saved, setSaved] = useState<SavedRider[] | null | undefined>(undefined);
  // Seat 1's name reads the account's while it is empty; while it is being typed in it may be empty (emptied to write a
  // guest's name, the account's name came back on the last character).
  const [seat1Edit, setSeat1Edit] = useState(false);
  // the account a booking was being made for when the server said its sign-in had ended, until someone signs in on this
  // page again (loadAcct: another account loads the page again)
  const madeFor = useRef<string | null>(null);
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [sawDetails, setSawDetails] = useState(false);
  const [rmBusy, setRmBusy] = useState(false);
  const [rmErr, setRmErr] = useState(false);
  // the connected friends on this ride (lib/friends.ts): names to tap beside the saved riders, each booked on their own account
  const pals = useMemo<SavedRider[]>(() => (v2 && friendRide(sel) ? acctNow?.pals ?? [] : []), [v2, sel, acctNow]);
  const palOf = (r: { sid?: string } | undefined) => (r?.sid && pals.some((f) => f.id === r.sid) ? r.sid : undefined);
  const mine = riders.some((r) => !palOf(r)); // a place of the account's own: what the note, the add-ons and the locker go on
  // v2: the riders are ticked from the account's saved ones, on a ride that takes several, once those are read
  const ticks = !!v2 && !!sel && ticksRiders(sel, jccCap, seatMax) && Array.isArray(saved);
  const [openRider, setOpenRider] = useState(0);
  const [hEdit, setHEdit] = useState(false);
  const [addonsOpen, setAddonsOpen] = useState(false);
  const [lkOpen, setLkOpen] = useState(false);
  // opened straight on the review, one rider filled in from the last circuit booking: Back leaves for the dates
  const [direct, setDirect] = useState(false);
  const [group, setGroup] = useState<RideGroup | null>(null);
  const [waiverOk, setWaiverOk] = useState<string | null>(null); // the session the tick was given for
  const [addons, setAddons] = useState<AddonPick[]>([]);
  const [promo, setPromo] = useState<Promo | null>(null);
  const [promoIn, setPromoIn] = useState("");
  const [promoMsg, setPromoMsg] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  // A locker for the evening, picked on the review where the session offers lockers (the booking app's _lkReviewHtml,
  // components/booking/LockerPick.tsx), reserved once the booking is made (_lkAfterBook)
  const NO_LOCKER: LockerState = { period: "", codes: [], fee: 0, ready: true, offered: false };
  const [lk, setLk] = useState<LockerState>(NO_LOCKER);
  // A ride that asks each rider's T-shirt size (sessions.ask_shirt; the user, 2026-12-18: "force them to add the size it's
  // not optional"): picked on the review, required, the account's own size picked already (/api/account/shirt), and saved
  // to the account by /api/booking before the booking is made. `shirtErr`: the card says it is still to pick.
  const [shirt, setShirt] = useState<ShirtSize | null>(null);
  const [shirtAcct, setShirtAcct] = useState<ShirtSize | null>(null); // the size the account itself holds
  const [shirtErr, setShirtErr] = useState(false);
  // Several dates: the ones booked with the picked one, less any this account holds by now or was turned down for
  const stands = (x: BookSession, a: BookAccount) => !(a.live[x.id] > 0) && !a.rejected.includes(x.id) && !genderRefused(x, a.gender);
  const others = sel && acctNow && sel.kind === "jcc" ? (v2?.several?.dates ?? []).map((x) => (bbg ? ownerOpen(x) : x)).filter((x) => stands(x, acctNow)) : [];
  const many = others.length > 0;
  const dates = sel ? [sel, ...others].sort((a, b) => a.date.localeCompare(b.date)) : [];
  const askShirt = dates.some((x) => x.askShirt);
  const shirtAsk = askShirt && !!acctNow;
  useEffect(() => {
    if (!shirtAsk) return;
    let live = true;
    fetch("/api/account/shirt", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { size?: unknown } | null) => { const s = shirtClean(b?.size); if (!live) return; setShirtAcct(s); if (s) setShirt((v) => v ?? s); })
      .catch(() => { /* picked by hand */ });
    return () => { live = false; };
  }, [shirtAsk]);
  const [fieldErr, setFieldErr] = useState<{ key: string; msg: string } | null>(null);
  const [err, setErr] = useState("");
  // The booking app's one notice (_errNote, UX round 2026-12-08): the step's problem stays above its buttons until the rider
  // acts again, with Retry only when trying again can help (no connection, or the server gave no answer): the waitlist
  // choice of the try that failed, null when Retry is not offered.
  const [retryWl, setRetryWl] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [already, setAlready] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [done, setDone] = useState<Done | null>(null);
  // v2: the holder of the date's own tag, and the night whose invitation was shown (once before it is booked)
  const holder = !!v2?.tagged;
  const invSeen = useRef<string | null>(null);
  // A "Change" on the review: the step it opened goes straight back to the review once all is still in order.
  const [ret, setRet] = useState(false);
  // Sessions whose last place went to another device while this rider was booking (PLACE_GONE): read as full from then on.
  const [gone, setGone] = useState<string[]>([]);
  const isFull = (s: BookSession) => s.full || gone.includes(s.id);
  // The places of each type as the server last said them, when one filled while this rider was booking (2026-12-15).
  const [leftNow, setLeftNow] = useState<Record<string, Record<string, number>>>({});
  const withLeft = (s: BookSession): BookSession => (leftNow[s.id] && !bbg ? { ...s, typeLeft: leftNow[s.id] } : s);
  // v2: a kind with questions of its own (a run's runner details) asks them as its second step (XB02-A)
  const kind = useXpKind({
    on: !!v2 && !!acctNow && acctState === "ready", sel: v2 ? sel : null, locale, today,
    sess: { name: v2?.name ?? "", day: v2?.day ?? "", time: v2?.time ?? "", place: v2?.place?.name ?? "" },
    onName: (name) => setAcctNow((a) => (a ? { ...a, name } : a)),
    member: !!acctNow?.member, height: acctNow?.height ?? null, prices, words,
  });
  const fk = () => evKey ?? sel?.kind ?? "";

  const focusTop = useCallback(() => {
    requestAnimationFrame(() => {
      top.current?.scrollIntoView({ behavior: glide(), block: "start" });
      const h = top.current?.querySelector<HTMLElement>("[data-step-title]");
      try { h?.focus({ preventScroll: true }); } catch { /* old browsers */ }
    });
  }, []);
  // Each step is an entry of the browser's history (history.state.bkStep), so the phone's Back goes to the step before
  // and Forward comes back (MDN, Working with the History API); `push` false: the step came from that history itself.
  // An open pop-up has an entry of its own over its step's (`pop`), so Back closes it and nothing else; one closed by its
  // own button leaves the entry, which Back then passes (popMove) and the next pop-up takes. The entry's own state (the
  // router's) is kept beside it.
  const here = useRef(0); // how many entries the steps have pushed to stand here (lib/booking-draft.ts atOfState)
  const mark = (n: Step, how: "push" | "replace" | "pop") => {
    try {
      const h = window.history, was = (h.state as Record<string, unknown> | null) ?? {}, on = stepOfState(was);
      if (how === "pop" && was.bkPop) return;
      if (how === "replace") { h.replaceState({ ...was, bkStep: n, ...(on === n ? {} : { bkPop: undefined }) }, "", window.location.href); return; }
      if (!on) h.replaceState({ ...was, bkStep: step }, "", window.location.href); // the date step names itself first
      here.current = atOfState(was) + 1;
      h.pushState({ ...was, bkStep: n, bkAt: here.current, ...(how === "pop" ? { bkPop: true } : { bkPrev: step, bkPop: undefined }) }, "", window.location.href);
    } catch { /* the steps go on without it */ }
  };
  const go = (n: Step, push = true) => {
    if (push && n !== step) mark(n, "push");
    setStep(n); setErr(""); setRetryWl(null); setFieldErr(null); if (n === 3) setRet(false);
    // the first rider with an answer missing opens; a list of ticked riders with none missing stays folded (v2)
    if (n === 2) { const i = riders.findIndex((r) => !riderDone(r, ticks ? !r.you : riders.length > 1, !sel || needsBike(sel))); setOpenRider(ticks ? i : Math.max(0, i)); }
    focusTop();
  };

  // Sign in first, then back to this very ride: the address carries it across the reload (SignIn reloads the page).
  const keepRide = (s: BookSession | null) => {
    if (!s) return;
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("ev", evKey ?? ""); u.searchParams.set("session", s.id);
      window.history.replaceState(window.history.state, "", u.toString());
    } catch { /* the ride is picked again by hand */ }
  };

  // ── Picking a date, behind the app's gates (selectSessCard) ───────────────────────────────
  // `advance`: on to the date's next step at once (the date was chosen on Experiences, or Continue was pressed).
  const pick = (s: BookSession, a: BookAccount | null = acctNow, advance = false, party: XpPartyRider[] = riders, same = selId === s.id) => {
    if (s.opens || s.satLink || s.handoff || s.fbk) return;
    if (!a) {
      setSelId(s.id);
      if (v2) return; // Your details stands in the page: no pop-up, and the address already names the date
      keepRide(s);
      setModal({ kind: "signin" });
      return;
    }
    const gate = gateFor(s, a, holder);
    if (gate) { setModal(gate); return; }
    if (selId !== s.id) { setAddons([]); setPromo(null); setPromoIn(""); setPromoMsg(""); setAlready(false); setErr(""); setRetryWl(null); setLk(NO_LOCKER); }
    setSelId(s.id);
    visitIn("here"); // nothing when this visit has already said how it signed in
    funnel("pick", evKey ?? s.kind);
    // a party carried over from another night may be past this night's allowance
    const cap = maxRiders(s, a.live[s.id] ?? 0, jccCap, seatMax, groupMax);
    const rs = (party.length > cap ? party.slice(0, cap) : party).map((r, i) => ({
      ...r,
      // "my own bike" and carbon are not on every ride; a pick carried over is made again
      // the Saturday ride's "Do you own a bike?" starts unanswered: no type carried from another ride answers it (ownQ)
      type: ownQ(s) ? (same && (r.type === "Own" || r.type === "Any") ? r.type : ("" as const))
        : r.type && typeOptions(s, a.hidden).includes(r.type as BikeType) && !typeTaken(withLeft(s), [], 0, r.type) ? r.type : ("" as const),
      height: r.height || ((v2 && ticksRiders(s, jccCap, seatMax) ? r.you : i === 0) && a.height ? String(a.height) : ""),
    }));
    setRiders(rs);
    // the step the date opens on stands in for the entry the page was opened with: Back from it leaves the steps
    if (advance) { const n0 = nextStep(s, 1); mark(n0, "replace"); setStep(n0); setOpenRider(0); focusTop(); }
  };

  // The account, read as the steps open (and again after a sign-in reloads the page): then the date Experiences sent, through
  // the same gates as a tap on its card.
  // null: signed out; undefined: the read failed, or the page is loading again.
  const genRead = useRef(""); // the sign-in mark (quiet.ts) the account was read under: another tab may have changed it since
  const loadAcct = async (): Promise<BookAccount | null | undefined> => {
    setAcctState("loading");
    const gen = authGen();
    try {
      const r = await fetch("/api/booking/account", { cache: "no-store" });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; signedIn?: boolean; acct?: BookAccount; who?: string } | null;
      if (!b?.ok) { setAcctState("error"); return undefined; }
      const a = b.signedIn && b.acct ? b.acct : null;
      // a draft another account (or a signed-out visit) left on this tab is forgotten: only this account's are kept
      who.current = a && typeof b.who === "string" ? b.who : null;
      try { forgetDrafts(window.sessionStorage, who.current ?? undefined); } catch { /* storage off */ }
      if (a) {
        // Another account than the one this booking was being made for (its sign-in ended on a shared phone): nothing the
        // earlier rider typed, picked or agreed to is carried over, so the page loads again, on the date its address names.
        if (madeFor.current !== null && madeFor.current !== (who.current ?? "")) { window.location.reload(); return undefined; }
        madeFor.current = null;
      }
      genRead.current = gen;
      setAcctNow(a); setAcctState("ready");
      return a;
    } catch {
      setAcctState("error");
      return undefined;
    }
  };
  // Several dates, and this account cannot book the one the address names (it holds it by now, or was turned down for it):
  // on to the next of them that still stands, with the rest; "already booked" is said only when none is left.
  const onward = (s: BookSession, a: BookAccount): boolean => {
    const rest = stands(s, a) ? [] : (v2?.several?.dates ?? []).filter((x) => stands(x, a)).map((x) => x.id);
    const href = rest.length ? v2?.several?.hrefs[rest[0]] : undefined;
    if (!href) return false;
    setAcctState("loading");
    window.location.replace(mdtHref(href, rest.slice(1)));
    return true;
  };
  // v2: signed in, or an account made, inside the steps (XpDetails): the booking goes on where it stands, through the
  // date's gates. The emergency contact is owed before a first booking (the owner, 2026-10-07), and the site's own
  // check-up asks for it as a page loads (EmergencyGateLoader): so an account still without one - an older account, or
  // a new one whose contact did not save - loads this page again, signed in, where that check-up asks before anything
  // else; the address names the date, so the steps reopen on it, as they always did after a sign-in.
  const signedInHere = async () => {
    try {
      const r = await fetch("/api/account/emergency", { cache: "no-store", credentials: "same-origin" });
      const b = (r.ok ? await r.json().catch(() => null) : null) as { signedIn?: boolean; need?: boolean } | null;
      if (b?.signedIn && b.need) { window.location.reload(); return; }
    } catch { /* not answered: the booking's own gates and the database still stand */ }
    // who holds Victory Lap's tag is read as the page is drawn: a signed-in page is drawn again
    if (all.find((x) => x.id === start.session)?.kind === "vlap") { window.location.reload(); return; }
    noteDrawn(); // the steps are this account's from here: Back to them, once the booking is made, does not start them again
    const a = await loadAcct();
    const s = start.session ? all.find((x) => x.id === start.session) : undefined;
    if (a && s && onward(s, a)) return;
    if (a && s) openAtDate(s, a);
    kept.current = true;
  };
  // ── The draft (lib/booking-draft.ts): this tab keeps what was answered on this date, for this account, until it is
  // booked, the rider signs out or another account signs in (WCAG 2.2 SC 3.3.7) ──────────────────────────────────
  const who = useRef<string | null>(null);
  const kept = useRef(false); // nothing is written before the draft of the date opened on was read back
  const promoAgain = useRef<string | null>(null);
  const readDraft = (sid: string): BookDraft | null => {
    if (!who.current) return null;
    try { return parseDraft(window.sessionStorage.getItem(draftKey(who.current, sid))); } catch { return null; }
  };
  useEffect(() => {
    const w = who.current;
    if (!kept.current || !w || !selId) return;
    // several dates: under each of them, for whichever the steps open on next (the first booked or gone since). Once
    // booked, only the dates that can be booked again keep it: their button opens the steps with these riders.
    const again = againOf(done?.failed), keys = [selId, ...(v2?.several?.dates ?? []).map((x) => x.id)].filter((id) => !again.includes(id)).map((id) => draftKey(w, id));
    try {
      const store = window.sessionStorage;
      if (done || !acctNow) { for (const k of keys) store.removeItem(k); return; }
      // the account's own height and T-shirt size are not kept: read from it again, so one changed in My Account is the one booked
      const mine = (r: XpPartyRider, i: number) => (v2 && sel && ticksRiders(sel, jccCap, seatMax) ? !!r.you : i === 0) && r.height === String(acctNow.height ?? "");
      const d: BookDraft = {
        riders: riders.map((r, i) => (mine(r, i) ? { ...r, height: "" } : r)), group, addons, promo: promo?.code ?? promoIn.trim(), promoOn: !!promo, note, shirt: shirt === shirtAcct ? null : shirt,
      };
      const text = draftWorth(d) ? JSON.stringify(d) : null;
      for (const k of keys) if (text) store.setItem(k, text); else store.removeItem(k);
    } catch { /* storage off or full: nothing kept */ }
  }, [riders, group, addons, promo, promoIn, note, shirt, shirtAcct, selId, sel, v2, jccCap, seatMax, acctNow, done]);
  // The phone's Back and Forward between the steps (lib/booking-draft.ts popMove): the step the entry names. Once booked,
  // Back never returns to a review that was sent: it leaves for the date's page, back to it where the steps were opened
  // from it, else in place of their first entry.
  const popUp = !done && (!!modal || !!kind?.pop);
  useEffect(() => { if (popUp) mark(step, "pop"); }, [popUp]); // eslint-disable-line react-hooks/exhaustive-deps -- once, as a pop-up opens
  const onPop = useRef<(st: unknown) => void>(() => {});
  useEffect(() => {
    onPop.current = (st) => {
      const at = here.current;
      if (stepOfState(st)) here.current = atOfState(st);
      const to = popMove(st, { at, step, pop: popUp, done: !!done, steps: !sel || !acctNow || (v2 && gateFor(sel, acctNow, holder)) ? [] : v2 ? steps.filter((n) => n !== 1) : steps });
      if (to === null) return;
      if (to === "leave") { if (cameFrom(document.referrer, exit, window.location.href)) window.history.back(); else window.location.replace(exit); return; }
      if (typeof to === "object") { window.history.go(to.by); return; }
      setModal(null); kind?.shut?.();
      if (to !== "shut") go(to, false);
    };
  });
  useEffect(() => {
    const h = (e: PopStateEvent) => onPop.current(e.state);
    window.addEventListener("popstate", h);
    return () => window.removeEventListener("popstate", h);
  }, []);

  // The date the address names, opened for this account with what was answered on it before a reload; the waiver's tick is
  // never kept. Reloaded on the review: the review again (its own checks still stand before anything is sent), but where
  // the kind asks questions of its own, which the draft does not hold.
  const openAtDate = (s: BookSession, a: BookAccount) => {
    const d = readDraft(s.id), at = stepOfState(window.history.state), again = d ? undefined : v2?.again;
    // a circuit night with nothing kept and nobody named: the riders of the account's last circuit booking (the owner's
    // pick 15, 2026-12-25; the booking app's _nightFill), every answer theirs to change
    const cap0 = maxRiders(s, a.live[s.id] ?? 0, jccCap, seatMax, groupMax);
    const usual = v2 && !d && !again && !(a.live[s.id] > 0) ? usualFill(withLeft(s), a.hidden, a.usual ?? [], a, cap0) : null;
    const party = (d?.riders ?? usual?.riders ?? again?.map((r) => ({ name: r.you ? "" : r.name, height: r.height, type: r.type, ...(r.you ? { you: true as const } : {}) }))) as XpPartyRider[] | undefined;
    if (party) setRiders(party); // kept also where a gate stands in front of the date
    pick(s, a, true, party ?? riders, true);
    if (usual && !gateFor(s, a, holder)) {
      // one rider with nothing left to ask goes on to the review, never into a waitlist nor for several dates at once
      if (usual.done && !s.full && !v2?.several) { mark(3, "replace"); setStep(3); setDirect(true); }
      else setOpenRider(usual.riders.findIndex((r) => !riderDone(r, !r.you)));
    }
    if (again?.length === 1 && again[0].you && !gateFor(s, a, holder)) { // one rider, all answered and the bike still offered: on to the review
      const r = again[0];
      if (heightOk(r.height || String(a.height ?? "")) && typeOptions(s, a.hidden).includes(r.type as BikeType) && !typeTaken(withLeft(s), [], 0, r.type)) { mark(3, "replace"); setStep(3); }
    }
    if (!d) return;
    setGroup(d.group as RideGroup | null); setNote(d.note); setNoteOpen(!!d.note);
    const sz = shirtClean(d.shirt);
    if (sz) setShirt(sz);
    if (!v2?.several) { // several dates sell no add-ons and take no code
      setAddons(d.addons);
      if (d.promo) { setPromoIn(d.promo); setPromoOpen(true); if (d.promoOn) promoAgain.current = d.promo; }
    }
    if (at === 3 && nextStep(s, 1) !== 3 && !kindStep(s) && !gateFor(s, a, holder)) { mark(3, "replace"); setStep(3); }
  };
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    here.current = atOfState(window.history.state);
    void loadAcct().then((a) => {
      const s = start.session ? all.find((x) => x.id === start.session) : undefined;
      if (a && s && onward(s, a)) return;
      if (a !== undefined) kept.current = true; // a read that failed keeps the draft for Try again
      if (!s || s.opens || s.satLink || s.handoff || s.fbk) return;
      // signed in, on through the date's gates; signed out, the sign-in pop-up asks first and the page comes back to this
      // date; a read that failed leaves the date picked with Try again
      setSelId(s.id);
      if (a) openAtDate(s, a);
      // v2: no sign-in pop-up (Your details is the first step); a members' date says so at once, before it (XG19)
      else if (a === null && v2) { setSawDetails(true); if (s.members && s.kind !== "fri") setModal({ kind: "members" }); }
      else if (a === null) setModal({ kind: "signin" });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the steps open once, on the date the address names

  // fetched ahead of the screen that draws them: Your details with the account's read, the lockers while the riders are
  // filled in (the review then has them at once: come later, they pushed it down under the thumb, or were booked past), the
  // tickets while the review is read
  const out = !!v2?.out;
  useEffect(() => { if (out) void import("@/components/xp/XpDetails").catch(() => { /* asked for again when it is drawn */ }); }, [out]);
  useEffect(() => { if (step >= 2) void import("@/components/booking/LockerPick").catch(() => { /* asked for again when it is drawn */ }); }, [step]);
  useEffect(() => { if (step === 3) void import("@/components/booking/TicketCard").catch(() => { /* asked for again when it is drawn */ }); if (step === 3 && sel?.date === today) void import("@/components/xp/XpBookedFace").catch(() => { /* asked for again when it is drawn */ }); }, [step, sel?.date, today]);

  const rebuilt = !!v2;
  // The funnel's steps (lib/funnel.ts): the dates of an event shown, the details step, the review.
  useEffect(() => {
    if (done || !evKey) return;
    if (step === 1) { if (!rebuilt) funnel("list", evKey); } // the rebuilt steps have no list of dates
    else if (step === 2) funnel("step2", evKey);
    else if (step === 3) funnel("step3", evKey);
  }, [done, evKey, step, rebuilt]);
  // The bikes as the review shows them: a first booking or not, how many riders, and whether a type said Waitlist.
  const bikesSaid = !done && step === 3 && acctNow && sel && needsBike(sel)
    ? `${acctNow.count === 0 ? "first" : acctNow.usual?.length ? "back" : "unk"} ${Math.min(99, riders.length)} ${isFull(sel) || waitPlan(withLeft(sel), riders).tw.some(Boolean) ? "wl" : "ok"}` : "";
  useEffect(() => { if (bikesSaid && evKey) funnel("bikes", evKey, bikesSaid); }, [bikesSaid, evKey]);

  // Escape closes a pop-up.
  useEffect(() => {
    if (!modal) return;
    const k = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (modal.kind === "lkpay") window.location.assign(modal.url); else setModal(null); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [modal]);

  // the Friday Ride's second step is its Ride group (2026-12-20)
  const stepLabel = (v: Step) => (v === 1 ? t.stepRide : v === 2 ? (sel && hasFriGroupStep(sel) ? t.groupLabel : sel && !needsBike(sel) ? t.participants : t.stepRiders) : t.stepConfirm);
  // ── v2: which screen stands (one set of steps, XK01-B) ─────────────────────────────────────
  // The gate in front of the date for the signed-in account, as long as it stands: its pop-up opens at once (pick), and
  // the page under it says the same in place of the step, so closing the pop-up never leaves a step that cannot go on.
  const gateNow = v2 && sel && acctNow ? gateFor(sel, acctNow, holder) : null;
  const view: XpStep | "booked" | "blocked" | "wait" | null = !v2 ? null
    : done ? "booked"
    : !sel || acctState !== "ready" ? "wait"
    : !acctNow ? "details"
    : gateNow ? "blocked"
    : step === 1 ? "wait"
    : step === 2 && hasDetailsStep(sel) ? (ticksRiders(sel, jccCap, seatMax) && saved === undefined ? "wait" : "riders")
    : "review";
  const ridersWord = (s: BookSession) => (hasFriGroupStep(s) ? t.groupLabel : s.kind === "farm" ? m.people : needsBike(s) ? t.stepRiders : t.participants);
  const xpName = (x: XpStep) => (x === "details" ? xw.details : x === "riders" ? (kind?.name ?? (sel ? ridersWord(sel) : t.stepRiders)) : xw.review);
  const vw = sel?.kind === "vlap" ? words.vlap : undefined; // who a Victory Lap date is for, in its own words
  const gateTitle = (g: NonNullable<Modal>) => (g.kind === "members" ? vw?.noTitle ?? t.membersTitle : g.kind === "gender" ? t.err[g.refusal as "men_only" | "women_only"] : g.kind === "rejected" ? t.rejTitle
    : g.kind === "fix" ? t.fixTitle : g.kind === "fri" ? t.err.fri_tag : g.kind === "profile" ? (g.community && g.ask.length !== 1 ? t.pgCommTitle : g.ask.length === 1 ? t.pgTitleOne : t.pgTitle) : "");
  const doneRows: { status: string }[] = done ? (done.tickets.length ? done.tickets : done.booked) : [];
  const doneWl = doneRows.length > 0 && doneRows.every((r) => r.status === "waitlist");
  const doneAppr = !!done?.session?.approval || !!sel?.approval;
  const doneTitle = doneWl ? t.doneWl : doneAppr ? t.doneReserved : t.doneBooked;
  const stepName = v2
    ? (view === "booked" ? doneTitle : view === "blocked" && gateNow ? gateTitle(gateNow) : view === "details" || view === "riders" || view === "review" ? xpName(view) : "")
    : done ? "" : ev ? `${stepLabel(step)} · ${fill(t.stepOf, Math.max(0, steps.indexOf(step)) + 1, steps.length)}` : "";
  // v2: the account's saved riders, read once the account is in and the date is one whose riders are ticked. Any answer
  // but the list (a database without the function, a refusal, no connection) leaves the riders typed as they always were.
  const wantSaved = !!v2 && !!sel && !!acctNow && saved === undefined && ticksRiders(sel, jccCap, seatMax);
  useEffect(() => {
    if (!wantSaved) return;
    let live = true;
    fetch("/api/booking/riders", { cache: "no-store" })
      .then((r) => r.json())
      .then((b: { ok?: boolean; riders?: SavedRider[] }) => { if (!live) return;
        const list = b?.ok && Array.isArray(b.riders) ? b.riders : null;
        setSaved(list);
        // a rider the draft kept and the account no longer does
        const known = [...pals, ...(list ?? [])];
        if (list) setRiders((rs) => (rs.some((r) => r.sid && !known.some((x) => x.id === r.sid)) ? rs.filter((r) => !r.sid || known.some((x) => x.id === r.sid)) : rs));
        // Ride again's riders, or the last booking's: the account's own saved one of that name, else one added here, so each has a row of the list
        if (list) setRiders((rs) => rs.map((r) => {
          if (r.you || r.sid || r.fresh) return r;
          const k = list.find((x) => x.name.trim().toLowerCase() === r.name.trim().toLowerCase());
          return k ? { ...r, sid: k.id } : { ...r, fresh: true as const };
        }));
      })
      .catch(() => { if (live) setSaved(null); });
    return () => { live = false; };
  }, [wantSaved, pals]);
  useEffect(() => {
    if (!stepName) return;
    const base = document.title;
    document.title = `${stepName} · ${base}`;
    return () => { document.title = base; };
  }, [stepName]);
  // a Victory Lap date booked here is paid on its organiser's website: no price, no total and nothing to add here
  const free = !!sel?.free || sel?.kind === "vlap";
  // the Tee Painting Workshop (2026-11-23): its price alone, how to pay announced later, so no code and no locker
  // KAUST Triathlon Transport (2026-12-02): priced by its option on its own step, paid by bank transfer on the ticket - no
  // code, no locker, no Wallet, and its own step's row says the amount
  const priceOnly = sel?.kind === "paint" || sel?.kind === "ktbus";
  const booked = sel && acctNow ? acctNow.live[sel.id] ?? 0 : 0;
  const cap = sel ? maxRiders(sel, booked, jccCap, seatMax, groupMax) : jccCap;
  const qty = riders.length;
  const typeName = (ty: string) => typeNames[ty] ?? ty;
  const pillName = (ty: string) => t.types[ty] ?? ty;
  // men only, women only or mixed: the booking app's .sg-chip (components/site/site.css)
  const chip = (s: BookSession) => {
    const c = genderChip(s, { male: t.sgMale, female: t.sgFemale, mixed: t.sgMixed });
    return c ? <span className={`sg-chip sg-${c.cls}`}>{c.label}</span> : null;
  };

  // ── Riders ───────────────────────────────────────────────────────────────────────────────
  // A party that names each place (an event's seats, the Farm House Night's family): its count, the first place the
  // account holder's
  const setQty = (d: number) => {
    if (!sel || !partyRide(sel)) return;
    const n = Math.max(1, Math.min(cap, qty + d));
    setRiders((rs) => (n > rs.length ? [...rs.map((r, i) => (i === 0 && !r.name && acctNow ? { ...r, name: acctNow.name } : r)), ...Array.from({ length: n - rs.length }, () => ({ name: "", height: "", type: "" as const }))] : rs.slice(0, n)));
    setFieldErr(null);
  };
  const kidsOn = (s: BookSession) => typeOptions(s, acctNow?.hidden ?? []).includes("Kids");
  // v2, a ride whose riders are named one by one (a circuit night): the row marked `you` is the account's own; any other
  // needs a name, also when it is the only one (the owner's pick 56, 2026-12-25)
  const pty0 = partyOf(riders);
  const byYou = !!v2 && !!sel && ticksRiders(sel, jccCap, seatMax);
  const setPartyN = (a: number, k: number) => {
    const kt = sel && kidsOn(sel) ? "Kids" : null;
    setRiders((rs) => (setParty(rs, a, k, cap, kt) as XpPartyRider[]).map((r, i) => (i === 0 && !r.name && acctNow && a + k > 1 && (!byYou || r.you) ? { ...r, name: acctNow.name } : r)));
    setFieldErr(null);
    // a rider just added opens; the ones already answered stay one line
    if (byYou && a + k > riders.length) {
      // the one added opens, unless somebody before them still has an answer missing: theirs stays open first
      const at = k > pty0.kids ? a + k - 1 : a - 1, miss = riders.findIndex((r) => !riderDone(r, !r.you, !sel || needsBike(sel)));
      setOpenRider(miss < 0 ? at : miss >= at ? miss + 1 : miss);
    }
    else if (openRider >= a + k) setOpenRider(-1);
  };
  const setRider = (i: number, p: Partial<XpPartyRider>) => {
    setRiders((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
    if (fieldErr?.key.endsWith(`-${i}`)) setFieldErr(null);
  };
  const setType = (i: number, ty: Rider["type"]) => setRider(i, { type: ty });
  // The height as typed, its Arabic-Indic digits read as ASCII; a height of 144 cm or under picks the Kids bike where the
  // ride offers it (the owner, 2026-11-10), and one over it lets a Kids bike go, which they are not offered (2026-12-25).
  const setHeight = (i: number, raw: string) => {
    const v = asciiDigits(raw).replace(/\D/g, "").slice(0, 3);
    const kids = !!sel && !ownQ(sel) && kidsHeight(v) && typeOptions(sel, acctNow?.hidden ?? []).includes("Kids") && !typeTaken(withLeft(sel), riders, i, "Kids");
    const tall = heightOk(v) && !kidsHeight(v) && riders[i]?.type === "Kids";
    setRider(i, kids ? { height: v, type: "Kids" } : tall ? { height: v, type: "" } : { height: v });
  };
  // "Another rider" beside the account's own name: that place is for somebody else, whose name, height and bike are asked
  const forOther = (i: number) => {
    setRiders((rs) => rs.map((r, j) => (j === i ? { name: "", height: "", type: "", ...(r.child ? { child: true } : {}) } : r)));
    setFieldErr(null); setHEdit(false); setOpenRider(i);
    requestAnimationFrame(() => document.getElementById(`bk-name-in-${i}`)?.focus());
  };
  // the account's own name typed on another's row makes that row the account's, with its height
  const ownName = (i: number) => {
    const r = riders[i];
    if (!byYou || !r || r.you || !acctNow || !nameKey(r.name) || nameKey(r.name) !== nameKey(acctNow.name) || riders.some((x) => x.you)) return;
    setRider(i, { you: true, ...(!r.height && acctNow.height ? { height: String(acctNow.height) } : {}) });
  };
  const usualOwn = acctNow?.usual?.find((u) => u.you)?.type ?? "";
  // the names to tap over an empty name box: the account's own people, from its own bookings
  const picksFor = (i: number): RiderPick[] => (v2 && acctNow && !riders[i]?.name.trim() && !riders[i]?.you
    ? riderPicks(riders.map((r, j) => (j === 0 && byYou && !r.you && !r.name.trim() ? { ...r, name: "\u0000" } : r)), i, { name: acctNow.name, height: acctNow.height, last: usualOwn }, acctNow.past ?? [], pals) : []);
  const pickRider = (i: number, p: RiderPick) => {
    if (!sel) return;
    const next = riderOfPick(p, withLeft(sel), acctNow?.hidden ?? [], riders, i);
    setRiders((rs) => rs.map((r, j) => (j === i ? { ...next, ...(r.child ? { child: true } : {}), ...(p.me ? { you: true as const } : {}) } : r)));
    setFieldErr(null);
    // nothing left to ask: their row is one line; else what is missing takes the focus, never a box already filled, which
    // would bring a phone's keyboard up
    const bike = needsBike(sel);
    if (byYou && riders.length > 1 && riderDone(next, !p.me, bike)) setOpenRider(-1);
    requestAnimationFrame(() => (document.getElementById(bike && !next.height ? `bk-h-${i}` : `bk-rc-${i}`) ?? document.querySelector<HTMLElement>(`#bk-type-${i} .bk-pill`) ?? document.getElementById(`bk-name-in-${i}`))?.focus());
  };
  const dropOne = (i: number) => {
    const left = riders.filter((_, j) => j !== i);
    // one place at least is a grown-up's
    setRiders(left.every((r) => r.child) ? left.map((r, j) => (j ? r : { ...r, child: undefined })) : left);
    setFieldErr(null); setOpenRider(openRider === i ? -1 : openRider > i ? openRider - 1 : openRider);
  };
  // ── v2: the riders ticked from the ones the account keeps (XK03-B) ────────────────────────
  const listOf = (rs: XpPartyRider[]) => orderRiders(rs, [...pals, ...(saved ?? [])]);
  // a rider just ticked opens when an answer is still missing (the account holder's bike type, a saved rider's height)
  const openAt = (rs: XpPartyRider[], who: XpPartyRider | undefined) => { const i = who ? rs.indexOf(who) : -1; setOpenRider(i >= 0 && !riderDone(rs[i], !rs[i].you, !sel || needsBike(sel)) ? i : -1); };
  const tickYou = (on: boolean) => {
    const me: XpPartyRider = { name: "", height: acctNow?.height ? String(acctNow.height) : "", type: "", you: true };
    const next = on ? (riders.length >= cap || riders.some((r) => r.you) ? riders : listOf([me, ...riders])) : riders.filter((r) => !r.you);
    setRiders(next); setFieldErr(null); setHEdit(false); openAt(next, on ? next.find((r) => r.you) : undefined);
  };
  const tickSaved = (sr: SavedRider, on: boolean) => {
    if (!sel) return;
    const next = on ? (riders.length >= cap || riders.some((r) => r.sid === sr.id) ? riders : listOf([...riders, riderOfSaved(sr, sel, acctNow?.hidden ?? [])])) : riders.filter((r) => r.sid !== sr.id);
    setRiders(next); setFieldErr(null); openAt(next, on ? next.find((r) => r.sid === sr.id) : undefined);
  };
  const addRider = () => {
    if (riders.length >= cap) return;
    const next: XpPartyRider[] = [...riders, { name: "", height: "", type: "", fresh: true }];
    setRiders(next); setFieldErr(null); setOpenRider(next.length - 1);
    requestAnimationFrame(() => document.getElementById(`bk-name-in-${next.length - 1}`)?.focus());
  };
  const dropRider = (i: number) => { setRiders(riders.filter((_, j) => j !== i)); setFieldErr(null); setOpenRider(-1); };
  // a saved rider leaves the account (customer_rider_remove), once the rider confirmed it in the pop-up
  const removeSaved = async (sr: SavedRider) => {
    if (rmBusy) return;
    setRmBusy(true); setRmErr(false);
    let ok = false;
    try {
      const r = await fetch("/api/booking/riders", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: sr.id }) });
      ok = ((await r.json().catch(() => null)) as { ok?: boolean } | null)?.ok === true;
    } catch { /* said in the pop-up */ }
    setRmBusy(false);
    if (!ok) { setRmErr(true); return; }
    setSaved((list) => (list ? list.filter((x) => x.id !== sr.id) : list));
    setRiders((rs) => rs.filter((r) => r.sid !== sr.id)); setOpenRider(-1); setFieldErr(null); setModal(null);
  };
  // One message per mistake: at its field, nowhere else, and the field brought into view.
  const showRiderErr = (e: RiderError) => {
    const key = e.field === "group" ? "group" : e.field === "kids" ? `type-${e.i}` : `${e.field}-${e.i}`;
    const msg = e.field === "group" ? t.err.group : e.field === "height" ? t.err.height : e.field === "type" ? t.err.pick_type : e.field === "kids" ? t.err.kids : t.err.name;
    setFieldErr({ key, msg });
    setOpenRider(e.field === "group" ? 0 : e.i);
    if (e.i === 0 && e.field === "height") setHEdit(true);
    requestAnimationFrame(() => document.getElementById(`bk-${key}`)?.scrollIntoView({ behavior: glide(), block: "center" }));
  };
  const riderErr = (): RiderError | null => {
    if (!sel) return null;
    // a ride with groups takes one of its own first (the Friday Ride's two options, which has no bike: 2026-12-20)
    if (hasRideGroups(sel) && !rgOk(group, sel)) return { i: -1, field: "group" };
    if (needsBike(sel)) {
      const e = validateRiders(sel, riders, group, acctNow?.name ?? "");
      if (e || !(ticks || byYou)) return e;
      // a ticked rider who is not the account holder is booked under their own name, also when they come alone
      const lone = riders.findIndex((r) => !r.you && r.name.trim().length < 2);
      return lone >= 0 ? { i: lone, field: "name" } : null;
    }
    const i = unnamedPlace(riders, acctNow?.name ?? "");
    return i >= 0 ? { i, field: "name" } : null;
  };
  const ridersOk = () => {
    if (!sel) return false;
    const e = riderErr();
    if (e) showRiderErr(e);
    return !e;
  };
  const changeTo = (rider: number | null) => {
    setRet(true); setDirect(false);
    if (rider === null) { if (v2) window.location.assign(v2.kindHref); else go(1); return; }
    go(2); setOpenRider(rider); if (rider === 0) setHEdit(true);
    requestAnimationFrame(() => { const el = document.getElementById(`bk-h-${rider}`) ?? document.getElementById(`bk-name-in-${rider}`); el?.scrollIntoView({ behavior: glide(), block: "center" }); el?.focus({ preventScroll: true }); });
  };
  const reviewReady = () => !riderErr();

  // ── Promo (applyPromoCode) ───────────────────────────────────────────────────────────────
  const applyPromo = async (codeIn?: string) => {
    if (codeIn != null) setPromoIn(codeIn);
    const v = asciiDigits((codeIn ?? promoIn).trim());
    if (!v) { setPromo(null); setPromoMsg(""); return; }
    setPromoBusy(true);
    let d: Record<string, unknown> | null = null;
    // Any code the browser asks about itself (metered per visitor); one that belongs to an account is asked again by the
    // server with the rider's own token.
    const r = await rpcResult<Record<string, unknown>>("promo_lookup", { p_code: v, p_id: null, p_token: null });
    if ("data" in r && r.data && typeof r.data === "object" && !Array.isArray(r.data)) d = r.data;
    if (d && d.ok !== true && d.reason === "not_yours" && acctNow) {
      let mine: Record<string, unknown> | null = null;
      try {
        const res = await fetch("/api/booking/promo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: v }) });
        const b = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (b && typeof b === "object" && (b.ok === true || (res.status < 500 && typeof b.reason === "string" && b.reason !== "generic"))) mine = b;
      } catch { /* lost on the way */ }
      d = mine;
    }
    setPromoBusy(false);
    // A lookup lost on the way is no verdict on the code: what was applied stays.
    if (!d) { setPromoMsg(t.promoMsg.lost); return; }
    if (d.ok !== true) { setPromo(null); setPromoMsg(t.promoMsg[String(d.reason)] ?? t.promoMsg.invalid); return; }
    const refuse = (msg: string) => { setPromo(null); setPromoMsg(msg); };
    // a code for one session or one kind of ride (promo_codes.session_id, ride_kind; the app's n6rPcNotThis)
    const sid = typeof d.session_id === "string" ? d.session_id : "", rk = typeof d.ride_kind === "string" ? d.ride_kind : "";
    if (sel && ((sid && sid !== sel.id) || (rk && rk !== sel.kind))) { refuse(t.promoMsg.not_this); return; }
    const appliesTo = typeof d.applies_to === "string" && d.applies_to ? d.applies_to : null;
    if (appliesTo && !riders.some((x) => x.type === appliesTo)) { refuse(fill(t.promoTypeOnly, typeName(appliesTo))); return; }
    const code = String(d.code ?? v);
    // A personal one-use code pays for rider 1's own bike, never Carbon; a referral code only on a circuit ride or a
    // Petromin night (_ref_code_guard, _blood_code_guard).
    if (refCodeKind(code) && sel && !refCodeSessOk(sel)) { refuse(t.err.ref_code_session); return; }
    // the app's two other rules, which this page left to Confirm (work points, a donor's or a volunteer's free ride; 2026-12-30)
    const ck = codeKindOf(code);
    if ((ck === "bd" || ck === "vl") && sel && !freeCodeSessOk(sel)) { refuse(t.err.blood_code_session); return; }
    if (ck === "wp" && sel && !workCodeSessOk(sel)) { refuse(t.err.work_code_bike); return; }
    if (codeOne(code) && /carbon/i.test(riders[0]?.type ?? "")) { refuse(refCodeKind(code) ? t.err.ref_code_carbon : code.toUpperCase().startsWith("WP-") ? t.err.work_code_bike : t.err.blood_code_carbon); return; }
    setPromo({ code, kind: String(d.kind ?? "pct"), value: Number(d.value) || 0, appliesTo, one: codeOne(code) });
    setPromoMsg("");
  };
  // a code kept in the draft is asked about again once the riders are back (a code for one bike type reads them)
  useEffect(() => {
    const c = promoAgain.current;
    if (!c || !sel || !acctNow) return;
    promoAgain.current = null;
    void applyPromo(c);
  }, [sel, acctNow, riders]); // eslint-disable-line react-hooks/exhaustive-deps -- once, after the draft came back
  const removePromo = () => { setPromo(null); setPromoOpen(false); setPromoIn(""); setPromoMsg(""); };

  // ── Add-ons (_setRegAddonQty) ───────────────────────────────────────────────────────────
  const sellable = sel && !many && mine ? sessionAddons(sel, items) : []; // several dates sell none, as in the booking app
  const addonQty = (id: string) => addons.find((a) => a.id === id)?.qty ?? 0;
  const setAddon = (id: string, delta: number) => {
    const it = items.find((x) => x.id === id);
    const max = addonCap(it);
    setAddons((as) => {
      const a = as.find((x) => x.id === id);
      if (!a) return delta > 0 ? [...as, { id, qty: 1 }] : as;
      const q = Math.min(max, Math.max(0, a.qty + delta));
      return q <= 0 ? as.filter((x) => x.id !== id) : as.map((x) => (x.id === id ? { ...x, qty: q } : x));
    });
  };

  // ── Totals ───────────────────────────────────────────────────────────────────────────────
  const acctLite = acctNow ? { name: acctNow.name, house: acctNow.house, bbg: acctNow.bbg } : null;
  // a first place given to somebody whose name is not in yet is not the account's: never priced as on the house
  const payers = byYou && riders[0] && !riders[0].you && !riders[0].name.trim() ? riders.map((r, i) => (i ? r : { ...r, name: "\u0000" })) : riders;
  const [lo1, hi1] = sel ? rentalTotal(sel, payers, prices, acctLite, maxPrices) : [0, 0]; // one date's
  const lo = lo1 * Math.max(1, dates.length), hi = hi1 * Math.max(1, dates.length);
  const disc = sel && !many ? promoDiscount(promo, sel, payers, prices, acctLite) : 0;
  // a quoted range keeps its upper end with a code on: the code taken off each type's highest fare
  const discHi = sel && disc > 0 && hi > lo ? promoDiscount(promo, sel, payers, topPrices(prices, maxPrices), acctLite) : disc;
  const loNet = Math.max(0, lo - disc), hiNet = Math.max(loNet, hi - discHi);
  // the locker's fee rides with the add-ons, as on the booking app's review
  const addonOnly = free || many ? 0 : addonsCost(addons, items);
  const lkFee = !free && !many && !bbg && lk.period ? lk.fee : 0;
  const addonTotal = addonOnly + lkFee;
  const word = t.sarWord;
  const freeAmt = <bdi className="tk-amt">{t.free}</bdi>;
  const grand = free ? freeAmt : disc > 0 ? <Money n={loNet + addonTotal} hi={hiNet + addonTotal} word={word} /> : <Money n={lo + addonTotal} hi={hi + addonTotal} word={word} />;
  // beside the Total of the review and of a computer's side card (2026-12-30): our prices hold the tax; Arena Heros' is its organiser's
  const vat = !free && hiNet + addonTotal > 0 && sel?.kind !== "arena" && <>{" "}<small className="bk-vat">{t.vat}</small></>;
  const rental = free ? freeAmt : disc > 0 ? <Money n={loNet} hi={hiNet} word={word} /> : <Money n={lo} hi={hi} word={word} />;

  // ── Confirm (submitReg) ──────────────────────────────────────────────────────────────────
  // A refusal in the booking app's words: its own (Booking.text.ts) and the ones it has added since (BookMore.words.ts).
  const errText = (e: Refusal | string, detail?: string): string => (e === "shirt_size" ? words.shirt.bookErr : errWords(e, detail, t, m, locale, cap));
  const refused = (e: Refusal | string, detail?: string, typeLeft?: Record<string, number>) => {
    funnel(e === "place_gone" ? "place_gone" : "refused", fk(), e === "place_gone" ? undefined : e);
    // the type filled, not the ride: said on the review, where that rider now reads Waitlist, and the button books it so
    if (e === "place_gone" && sel && typeLeft && typeof typeLeft === "object") { setLeftNow((m0) => ({ ...m0, [sel.id]: typeLeft })); setErr(errText("type_full")); return; }
    if (e === "place_gone" && sel) { setGone((g) => (g.includes(sel.id) ? g : [...g, sel.id])); setModal({ kind: "gone" }); return; }
    // v2: Your details stands in the page again; whoever signs in next has their own saved riders
    if (e === "signin") { if (v2 && acctNow) madeFor.current = who.current ?? ""; setAcctNow(null); if (v2) { setSaved(undefined); focusTop(); return; } keepRide(sel); setModal({ kind: "signin" }); return; }
    if (e === "members") { setModal({ kind: "members" }); return; }
    if (e === "fri_tag" && sel) { setModal({ kind: "fri", s: sel }); return; }
    if (e === "rejected" && sel) { setModal({ kind: "rejected", s: sel }); return; }
    if (e === "fix_first") { void loadAcct().then(() => setModal({ kind: "fix" })); return; }
    // the ride's T-shirt size: its card on the review says it is still to pick
    if (e === "shirt_size" && sel) { setShirtErr(true); if (step !== 3) go(3); requestAnimationFrame(() => document.getElementById("bk-shirt")?.scrollIntoView({ behavior: glide(), block: "center" })); return; }
    if (e === "already" || e === "one_per_session") { setAlready(true); return; }
    // a type closed or full since this page was read, or none picked: back to the riders, that rider's type to choose again
    // a kind's own step words what it asked for, or puts it right
    if (kind?.refused(e, () => go(2))) return;
    if ((e === "pick_type" || e === "type_closed" || e === "type_full" || e === "member_bikes_full") && sel && needsBike(sel)) {
      // the rider whose type it is: none picked, else one on the type the refusal names (`detail`; the last of them when it
      // is full: there may be a place for those before), else the first on a bike
      const ty = e === "type_closed" || e === "type_full" ? detail : undefined;
      const on = riders.map((r) => !!ty && r.type === ty), n = on.filter(Boolean).length;
      let i = e === "pick_type" ? riders.findIndex((r) => !r.type) : e === "type_full" ? on.lastIndexOf(true) : on.indexOf(true);
      if (i < 0) i = Math.max(0, riders.findIndex((r) => !!r.type && r.type !== "Own"));
      // a type nobody can wait for has places for fewer than asked for it: its pill says Full from here on
      if (e === "type_full" && ty && n && !typeWaits(sel)) setLeftNow((m0) => ({ ...m0, [sel.id]: { ...(m0[sel.id] ?? sel.typeLeft), [ty]: n - 1 } }));
      go(2); setOpenRider(i); setFieldErr({ key: `type-${i}`, msg: errText(e) });
      requestAnimationFrame(() => document.getElementById(`bk-type-${i}`)?.scrollIntoView({ behavior: glide(), block: "center" }));
      return;
    }
    // the waiver is ticked on the review: its row is brought into view, the tick cleared
    if (e === "waiver" && sel) { setWaiverOk(null); if (step !== 3) go(3); requestAnimationFrame(() => document.getElementById("bk-waiver")?.scrollIntoView({ behavior: glide(), block: "center" })); return; }
    // a page older than the waiver in force: said, then the page reloads into the current one (the booking app's own way)
    if (e === "waiver_outdated") { setErr(errText(e)); window.setTimeout(() => { try { window.location.reload(); } catch { /* stays */ } }, 2500); return; }
    // new bookings stopped by staff: the words in every language are fetched only then
    if (e === "book_stopped") { void import("./BookStop.words").then((x) => setErr(x.bookStopRefused(detail, locale)), () => setErr(t.err.offline)); return; }
    setErr(errText(e, detail));
  };
  // Several dates: a date that was not booked, by its day and time, and the reason in words
  // what the rider is told of the locker picked, once asked for: another door held, or why none is; nothing when all is as picked
  const lockerLineOf = (lockers: LockerFile | null, got: LockerAnswer | null): string | undefined =>
    got?.ok ? (got.swap ? fill(words.locker.lkGotOther, got.lockers.map((x) => x.code).filter(Boolean).join(", ")) : undefined)
      : !lockers || !got ? words.locker.lkErrOffline : lockers.lockerSay(words.locker, got, true);
  const dateOf = (id: string) => dates.find((y) => y.id === id) ?? v2?.several?.dates.find((y) => y.id === id);
  const failWhen = (x: Failed) => { const d = dateOf(x.id); return d ? <>{d.day} · <Ltr>{d.time}</Ltr></> : null; };
  const failWhy = (x: Failed) => (x.typeFull ? errText("type_full") : x.error === "place_gone" ? t.goneTitle : x.error === "fix_first" ? t.fixTitle : errText(x.error, x.detail));
  // `waitlist`: the rider chose the waitlist (a full session, or the place-gone pop-up's Join waitlist); otherwise a place is
  // asked for, and one another device took first is refused rather than turned into a waitlist place. `a`: the account as a
  // pop-up just completed it, before the page is drawn with it.
  const submit = async (waitlist = false, a = acctNow) => {
    if (!sel || busy || !riders.length) return;
    if (!a) { if (v2) return; keepRide(sel); setModal({ kind: "signin" }); return; }
    const re = riderErr();
    if (re) { if (hasDetailsStep(sel)) go(2); showRiderErr(re); return; }
    if (kind && !kind.ready) { go(2); return; }
    // a kind's last question, on the review (KAUST Triathlon Transport's gate access): answered before anything is sent
    if (kind?.lastReady === false) { document.getElementById("xpb-last")?.scrollIntoView({ behavior: glide(), block: "center" }); return; }
    if (askShirt && !shirt) { setShirtErr(true); document.getElementById("bk-shirt")?.scrollIntoView({ behavior: glide(), block: "center" }); return; }
    if (needsWaiver(sel) && waiverOk !== sel.id) { document.getElementById("bk-waiver")?.scrollIntoView({ behavior: glide(), block: "center" }); return; }
    // a session for the other gender is refused here, before anything is sent (the server and the database refuse it too)
    const sg = genderRefused(sel, a.gender);
    if (sg) { setErr(t.err[sg]); setRetryWl(null); return; }
    // several dates count as bookings one after another: a detail due before the last of them is asked for before any is sent
    const owed = many ? mdtDue(a, riders.length, dates.length) : [];
    if (owed.length) { setModal({ kind: "profile", community: false, ask: owed, next: null, send: true }); return; }
    // a Petromin night's invitation into the circuit, once before the night is booked: either of its buttons books
    if (v2?.invite && sel.kind === "petromin" && invSeen.current !== sel.id) { setModal({ kind: "invite", wl: waitlist }); return; }
    funnel("confirm", fk());
    setBusy(true); setErr(""); setRetryWl(null);
    // somebody signed in or out in another tab since the account was read: read again first, so this booking is never made
    // on another account (that one loads the page again, loadAcct); the same account goes on with everything typed
    if (authGen() !== genRead.current) {
      madeFor.current = who.current ?? "";
      const a = await loadAcct();
      if (!a) { if (a === null) setSaved(undefined); setBusy(false); return; }
    }
    const { tw } = !many && needsBike(sel) && !isFull(sel) ? waitPlan(withLeft(sel), riders) : { tw: [] };
    try {
      const res = await fetch("/api/booking", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: sel.id,
          riders: riders.map((r, i) => ({ name: r.name.trim(), height: needsBike(sel) ? r.height : "", type: needsBike(sel) ? r.type : "", ...(tw[i] ? { wait: true } : {}), ...(palOf(r) ? { friendId: palOf(r) } : {}) })),
          group: hasRideGroups(sel) ? group : null,
          addons: free || many || !mine ? [] : addons,
          promo: promo && !many ? { code: promo.code, appliesTo: promo.appliesTo } : null,
          waiver: needsWaiver(sel) ? waiverOk === sel.id : false,
          seatOnly: !waitlist && !isFull(sel),
          lang: locale,
          // v2: the note for the booth, and the riders added in place, kept on the account once the booking stands
          ...(v2 ? { note: mine ? note.trim() : "", saveRiders: ticks ? ridersToSave(riders) : [] } : {}),
          ...(kind ? { kind: kind.payload } : {}),
          ...(many ? { more: others.map((x) => x.id) } : {}),
          ...(askShirt && shirt ? { shirt } : {}),
          // the locker picked: where the ride is paid online the server reserves it before the payment is priced
          ...(lk.period && !free && !many ? { locker: { period: lk.period, codes: lk.codes } } : {}),
        }),
      });
      const b = (await res.json().catch(() => ({}))) as {
        ok?: boolean; error?: string; detail?: string; tickets?: TicketRow[]; booked?: { id: string; status: string; price?: number | null; sessionId?: string; friend?: true }[]; sessions?: Record<string, TicketSession>; failed?: Failed[]; ask?: PgField[]; session?: TicketSession | null; addonsSaved?: boolean; route?: TicketRoute | null;
        typeLeft?: Record<string, number>;
        noteSaved?: boolean; tri?: { op: "new" | "join"; team?: string; error?: string }; triTeams?: ({ entryId: string } & TriTeam)[]; vlTeams?: [string, string][];
        pay?: { id: string; url: string }; walletPaid?: boolean; lockerRes?: LockerAnswer;
      };
      // paying online where staff made it required (staging): the places are booked and held while the rider pays on
      // /pay/<id> (bug hunt 2026-12-09: this answer has no tickets and was read as a refusal)
      if (b.ok && typeof b.pay?.url === "string" && b.pay.url.startsWith("/pay/")) {
        funnel("booked", fk()); funnelDone();
        // The locker picked on the review was reserved by the server before it priced the payment (lockerRes), never here:
        // a fee added now would not be in the amount the card pays, and the whole payment would be refunded (review of
        // 2026-12-25). A locker refused or swapped is said in a pop-up before the payment page, where the booking stands
        // as it is, and what else did not save (the add-ons, the note, a relay team) is kept for the payment page to
        // say (components/pay/PayScreen.tsx), which the rider used never to be told (full review 2026-12-24).
        let lockerSaid = "";
        if (lk.period && !free) {
          const lockers = await import("@/components/booking/LockerPick").catch(() => null);
          lockerSaid = lockerLineOf(lockers, b.lockerRes ?? { ok: false, error: "network" }) ?? "";
        }
        const te = b.tri?.error;
        const said = [b.addonsSaved === false ? t.addonsNotSaved : "", v2 && b.noteSaved === false ? xw.noteNotSaved : "",
          te ? (te === "noTeam" ? tk.ktErrNoTeam : te === "full" ? tk.ktErrFull : te === "legTaken" ? tk.ktErrLeg : te === "busy" ? tk.ktErrBusy : tk.ktTeamNone) : ""].filter(Boolean);
        if (said.length && typeof b.pay.id === "string") { try { window.sessionStorage.setItem(`${PAY_SAID}${b.pay.id}`, JSON.stringify(said)); } catch { /* private mode: nothing kept */ } }
        if (lockerSaid) { setModal({ kind: "lkpay", line: lockerSaid, url: b.pay.url }); return; }
        window.location.assign(b.pay.url);
        return;
      }
      if (b.ok && Array.isArray(b.tickets)) {
        const bookedRows = Array.isArray(b.booked) ? b.booked.filter((x) => x && typeof x.id === "string") : [];
        const ownRows = bookedRows.filter((x) => !x.friend), n = bookedRows.length ? ownRows.length : b.tickets.length;
        const rowsNow: { status: string }[] = b.tickets.length ? b.tickets : bookedRows;
        funnel(rowsNow.length > 0 && rowsNow.every((r) => r.status === "waitlist") ? "waitlisted" : "booked", fk()); funnelDone();
        // the locker picked on the review, on the rows just booked (a paid row cannot hold one; the database says why)
        let lockerLine: string | undefined;
        let lockerPaid = 0;
        if (lk.period && !free && !many && mine) {
          const ids = (bookedRows.length ? bookedRows.filter((x) => !x.friend) : b.tickets).filter((x) => x.status !== "active").map((x) => x.id);
          // asked for once: by the server where the ride is paid online (lockerRes), else here with the picker's own file, here
          // since it was drawn (a time is picked in it); the booking stands whatever comes of it
          const lockers = await import("@/components/booking/LockerPick").catch(() => null);
          const got = b.lockerRes ?? (lockers ? await lockers.reserveLockers(ids, lk) : null);
          lockerLine = lockerLineOf(lockers, got);
          if (got?.ok) lockerPaid = lkFee;
        }
        // the review's entry now names the booked screen: Back from it never shows the review that was sent
        try { window.history.replaceState({ ...((window.history.state as Record<string, unknown> | null) ?? {}), bkStep: undefined, bkDone: true }, "", window.location.href); } catch { /* stays */ }
        setDone({
          tickets: b.tickets, booked: bookedRows, session: b.session ?? null, addonsSaved: b.addonsSaved !== false, route: b.route ?? null, locker: lockerLine,
          ...(v2 ? { due: b.walletPaid ? null : payDue({ free, booked: bookedRows.map((x) => ({ status: x.status, price: x.price ?? null })), addons: b.addonsSaved !== false ? addonOnly : 0, locker: lockerPaid }), noteLost: b.noteSaved === false, ...(b.tri ? { tri: b.tri } : {}), ...(b.sessions ? { sessions: b.sessions } : {}), ...(b.failed?.length ? { failed: b.failed } : {}),
            ...(Array.isArray(b.triTeams) ? { triTeams: new Map(b.triTeams.map((x) => [x.entryId, { team: x.team, legs: x.legs, mates: x.mates }])) } : {}), ...(b.vlTeams ? { vlPartners: new Map(b.vlTeams) } : {}) } : {}),
        });
        const heldNow: Record<string, number> = {};
        for (const x of ownRows) { const id = x.sessionId ?? sel.id; heldNow[id] = (heldNow[id] ?? 0) + 1; }
        if (!bookedRows.length) heldNow[sel.id] = n;
        setAcctNow((a) => {
          if (!a) return a;
          // the next booking asks what this one made due (_pgDue counts the rows)
          const count = a.count + n, due = a.profileGate === "community" ? a.pgAsk : pgDue(a, count);
          return {
            ...a, live: { ...a.live, ...Object.fromEntries(Object.entries(heldNow).map(([id, k]) => [id, (a.live[id] ?? 0) + k])) }, height: a.height ?? ((i) => (i >= 0 ? Number(riders[i]?.height) || null : null))(holderIndex(a.name, riders)),
            count, pgAsk: due, profileGate: a.profileGate === "community" ? a.profileGate : due.length ? "profile" : "none",
          };
        });
        focusTop();
      } else {
        // several dates and none booked: a refusal that is the account's or the database's own is said once, as a single
        // booking says it, and so are dates that are all booked already (a try whose answer was lost); else each date with
        // its reason, in a pop-up of its own
        const stop = b.failed?.find((x) => MDT_STOPS.includes(x.error)) ?? (b.failed?.every((x) => x.error === "already") ? b.failed[0] : undefined), e = stop?.error ?? b.error;
        if (b.failed?.length && !stop) { funnel("refused", fk(), b.failed[0].error); setModal({ kind: "failed", list: b.failed }); }
        else if (e === "fix_first" && b.ask?.length) { funnel("refused", fk(), e); setModal({ kind: "profile", community: false, ask: b.ask, next: null, send: true }); }
        else {
          refused(e ?? "generic", stop ? stop.detail : b.detail, b.typeLeft);
          // a server that failed (no answer it could read, or a 5xx) or that was asked too often is worth a second try; a
          // refusal is not
          if (!e || e === "generic" || e === "busy" || res.status >= 500) setRetryWl(waitlist);
        }
      }
    } catch (e) {
      funnel("refused", fk(), "offline");
      setErr(netSay(t.err.generic, e));
      setRetryWl(waitlist);
    }
    setBusy(false);
  };

  // ── Pieces ───────────────────────────────────────────────────────────────────────────────
  const stepper = () => {
    const ci = Math.max(0, steps.indexOf(step)), n = steps.length;
    return (
      <div className="bk-stepper" role="group" aria-label={fill(t.stepOf, ci + 1, n)}>
        {steps.map((v, i) => {
          const isDone = i < ci, on = i === ci;
          return (
            <div key={v} className="bk-step-wrap">
              <span className="bk-step">
                <span className={`bk-step-c${isDone || on ? " on" : ""}`} aria-current={on ? "step" : undefined}>{isDone ? <Ic name="tick" size={14} /> : i + 1}</span>
                {on && <span className="bk-step-lbl">{stepLabel(v)}</span>}
              </span>
              {i < n - 1 && <span aria-hidden="true" className={`bk-step-ln${isDone ? " on" : ""}`} />}
            </div>
          );
        })}
      </div>
    );
  };
  // v2 (XK01-B, XG18; the owner's pick S-A, 2026-12-20): the booking app's progress over the step - its short name and
  // "Step 2 of 3" over the green bar, counted on from the date picked on the event page (step one, XpKindView.tsx) - then
  // the step's own heading, large, then the line that names the session with Change back to the kind's page
  const xpList = v2 && sel ? xpSteps(sel, sawDetails) : [];
  const xpShort = (x: XpStep) => (x === "details" ? xw.details : x === "riders" ? (kind?.name ?? (sel ? ridersWord(sel) : t.stepRiders)) : t.stepConfirm);
  const xpAt = view === "details" || view === "riders" || view === "review" ? xpList.indexOf(view) : -1;
  const headN = acctNow ? dates.length : 1 + (v2?.several?.dates.length ?? 0); // before the sign-in, every date ticked
  const stripOn = !!v2 && !!sel && hasStrip(sel.kind);
  const strip = (counted: boolean) => v2 && sel && (
    <XpStrip kind={sel.kind} name={v2.name} at={counted ? xpAt + 1 : -1} n={xpList.length + 1} of={xw.ofN} change={{ href: v2.kindHref, label: t.change }}
      when={<><span>{headN > 1 ? <>{v2.several?.label} · <bdi>{headN}</bdi></> : <>{v2.day}{v2.time && <> · <Ltr>{v2.time}</Ltr></>}</>}</span>{chip(sel)}{(isFull(sel) || sel.wait) && <span className="bk-wl-chip">{t.waitlist}</span>}</>} />
  );
  const head = (title: string, id: string) => (v2 && stripOn ? (
    // the owner's pick 35 (2026-12-25): the ride's strip stands for the step's name, the bar and the large title, which a
    // screen reader still reads
    <div className="bk-head xpb-head">
      {xpAt >= 0 && <XpStepsSaid names={[sel && needsBike(sel) ? t.stepRide : xw.session, ...xpList.map(xpShort)]} at={xpAt + 1} of={t.stepOf} />}
      <h1 id={id} className="mm-sr" tabIndex={-1} data-step-title>{title}</h1>
      {strip(xpAt >= 0)}
    </div>
  ) : v2 ? (
    <div className="bk-head xpb-head">
      {xpAt >= 0 && <XpStepHead names={[sel && needsBike(sel) ? t.stepRide : xw.session, ...xpList.map(xpShort)]} at={xpAt + 1} of={t.stepOf} />}
      <h1 id={id} className="bk-title xa-h1" tabIndex={-1} data-step-title>{title}</h1>
      <p className="xpb-sess">
        <span className="xpb-sess-t"><strong>{v2.name}</strong><span className="xpb-sess-w">{headN > 1 ? <>{v2.several?.label} · <bdi>{headN}</bdi></> : <>{v2.day}{v2.time && <> · <Ltr>{v2.time}</Ltr></>}</>}</span>{sel && chip(sel)}{sel && (isFull(sel) || sel.wait) && <span className="bk-wl-chip">{t.waitlist}</span>}</span>
        <a className="xpb-change" href={v2.kindHref}>{t.change}</a>
      </p>
    </div>
  ) : (
    <div className="bk-head">
      {stepper()}
      <h2 id={id} className="bk-title" tabIndex={-1} data-step-title>{title}</h2>
    </div>
  ));
  const fromLine = (s: BookSession): React.ReactNode => {
    const p = fromPrice(s, prices);
    // the Tee Painting Workshop's place: its price alone, never "per seat" (2026-11-23)
    return !p ? null : p.kind === "free" ? t.free : p.kind === "seat" && s.kind === "paint" ? <Money n={p.n} word={word} /> : fillNode(p.kind === "seat" ? t.perSeat : t.from, <Money n={p.n} word={word} />);
  };
  const cardStop = (list: BookSession[]) => tabStop(list, (x) => x.id === selId, (x) => !x.opens && !x.satLink && !x.handoff && !x.fbk);
  const cardKeys = (e: React.KeyboardEvent<HTMLElement>, list: BookSession[]) => {
    const id = radioKey(e, rtl)?.dataset.id;
    const s = id ? list.find((x) => x.id === id) : undefined;
    if (s && acctNow && !gateFor(s, acctNow, holder)) pick(s);
  };
  // a card's "Collect bikes from X · from <price>" line, as a key: when every card that has one would say the same, it is
  // said once above the cards instead (the booking app, 2026-11-30)
  const metaKey = (s: BookSession) => {
    const p = s.handoff ? null : fromPrice(s, prices);
    return [s.collect ?? "", !p ? "" : p.kind === "free" ? "free" : `${p.kind}:${p.n}:${s.kind === "paint" ? 1 : 0}`].join("|");
  };
  const card = (s: BookSession, stop: boolean, oneMeta = false) => {
    const named = s.kind !== "jcc";
    const sg = chip(s);
    const kicker = named || sg ? (
      <span className="sc-kicker">
        {named && <span className="sc-chip has-ic"><KindIc kind={s.kind} />{s.name}</span>}
        {sg}
        {s.kind === "workshop" && <span className="sc-partner">{t.partner}</span>}
      </span>
    ) : null;
    // Full, no waitlist: listed at full strength, Fully booked where its places would be said, where to go next under its
    // time, and no radio, so nothing chooses it.
    if (s.fbk) {
      return (
        <div key={s.id} className={`sc-card fbk ev-${s.kind}`}>
          {kicker}
          <span className="sc-head"><span className="sc-dot" aria-hidden="true" /><span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span><span className="sc-spots full">{t.fbk}</span></span>
          <span className="sc-time"><Ltr>{s.time}</Ltr></span>
          <span className="sc-meta sc-fbk-l"><CalendarIcon size={13} /><bdi>{s.kind === "saturday" ? t.fbkSat : t.fbkNext}</bdi></span>
        </div>
      );
    }
    if (s.opens) {
      // members book first: held from a visitor who is not a member, behind a lock, and when everyone may under its time
      const mfHold = !!s.mf?.held;
      return (
        <div key={s.id} className={`sc-card ev-${s.kind} closed`} role="radio" aria-checked={false} aria-disabled="true">
          {kicker}
          <span className="sc-head"><span className="sc-dot" aria-hidden="true" /><span className="sc-date">{s.day}</span><span className={`sc-spots closed${mfHold ? " mf" : ""}`}><Ic name={mfHold ? "lock" : "clock"} size={13} />{mfHold ? s.mf?.label : s.opens}</span></span>
          <span className="sc-time"><Ltr>{s.time}</Ltr></span>
          {mfHold && <span className="sc-meta sc-mf-l"><Ic name="clock" size={13} /><bdi>{s.opens}</bdi></span>}
        </div>
      );
    }
    const on = selId === s.id;
    const rej = !!acctNow?.rejected.includes(s.id);
    const full = isFull(s) || !!s.wait; // every main bike type full says Waitlist too, and is booked as an open date
    const low = !full && !s.approval && s.left != null && s.left > 0 && s.left <= 3;
    const fewOn = !rej && !full && !low && !!s.few;
    const mfMark = !rej && !full && !low && !fewOn && !!s.mf;
    const meta = [s.collect, s.handoff ? null : fromLine(s)].filter((x) => !!x);
    const out = s.satLink || s.handoff; // a card that goes elsewhere wears an arrow, never a radio dot
    const body = (
      <>
        {kicker}
        <span className="sc-head">
          {!out && <span className={`sc-dot${on ? " on" : ""}`} aria-hidden="true" />}
          <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
          <span className={`sc-spots${rej ? " rej" : full ? " full" : low || fewOn ? " low" : mfMark ? " mf" : ""}`}>{rej ? t.rejCard : full ? t.waitlist : low ? fill(s.left === 1 ? t.left1 : t.leftN, s.left!) : fewOn ? t.few : mfMark ? <><Ic name="people" size={13} />{s.mf?.label}</> : t.available}</span>
        </span>
        <span className="sc-time"><Ltr>{s.time}</Ltr></span>
        {!oneMeta && meta.length > 0 && <span className="sc-meta">{meta.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</span>}
        {s.kind === "event" && s.description && <span className="sc-desc">{s.description}</span>}
      </>
    );
    if (out) return <a key={s.id} href={out} className={`sc-card ev-${s.kind}${rej ? " rej" : ""}`}>{body}<Ic name="go" size={16} flip className="sc-go" /></a>;
    return (
      <button key={s.id} type="button" className={`sc-card ev-${s.kind}${on ? " sel" : ""}${rej ? " rej" : ""}`} role="radio" aria-checked={on} tabIndex={stop ? 0 : -1} data-id={s.id} onClick={() => pick(s)}>
        {body}
      </button>
    );
  };
  // a field's problem under it, tied to it by aria-invalid and aria-describedby (the booking app's _fieldErr)
  const fErr = (key: string) => (fieldErr?.key === key ? <p className="bk-ferr" role="alert" id={`bk-fe-${key}`}>{fieldErr.msg}</p> : null);
  const fDesc = (key: string, own?: string) => [own, fieldErr?.key === key ? `bk-fe-${key}` : ""].filter(Boolean).join(" ") || undefined;
  // The promo code behind a link that opens it under the review's card, open while a code is typed or answered; one applied is
  // a line of the card (the owner's pick 14, 2026-12-25). None on a free
  // ride (no pay controls on a free ride, the owner, 2026-10-06).
  const canCode = !free && !priceOnly && !many;
  const promoShown = promoOpen || !!promoIn || !!promoMsg;
  const promoBox = () => (
    <div className="bk-promo">
      <label htmlFor="bk-promo-in">{t.promo}</label>
      <div className="bk-promo-row">
        <input id="bk-promo-in" type="text" value={promoIn} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={40} dir="ltr"
          onChange={(e) => setPromoIn(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyPromo(); } }} />
        <button type="button" className="bk-btn2" onClick={() => void applyPromo()} disabled={promoBusy}>{t.promoApply}</button>
      </div>
      {promoMsg && <p className="bk-ferr" role="alert">{promoMsg}</p>}
    </div>
  );
  const selName = (s: BookSession) => (v2 ? v2.name : s.kind === "jcc" ? ev?.title || s.name : s.name);
  // the dates of a booking of several, on the review each with its price (the booking app's _mdtRvHtml)
  const datesList = (priced: boolean) => (
    <ul className="xpb-dates">
      {dates.map((d) => <li key={d.id}><span>{d.day}<br /><Ltr>{d.time}</Ltr></span>{priced && !free && <Money n={lo1} hi={hi1} word={word} />}</li>)}
    </ul>
  );
  const side = () => sel && (
    <aside className="bk-side" aria-label={t.summary}>
      {stripOn && strip(xpAt >= 0)}
      <p className="bk-side-h">{t.summary}</p>
      {!stripOn && <p className="bk-side-k">{selName(sel)}</p>}
      {!stripOn && chip(sel) && <p className="bk-side-sg">{chip(sel)}</p>}
      {stripOn && v2?.place?.name && <p className="bk-side-when">{v2.place.name}</p>}
      {many ? datesList(false) : stripOn ? null : <>
      <p className="bk-side-when">{sel.near && <><strong>{sel.near}</strong> · </>}{sel.day}</p>
      <p className="bk-side-time"><Ltr>{sel.time}</Ltr></p></>}
      {needsBike(sel) && <p className="bk-side-row"><span>{t.numBikes}</span><span>{qty}</span></p>}
      {!needsBike(sel) && qty > 1 && <p className="bk-side-row"><span>{t.participants}</span><span>{qty}</span></p>}
      {!free && <p className="bk-side-total"><span>{t.total}{vat}</span>{grand}</p>}
    </aside>
  );

  // ── The steps ────────────────────────────────────────────────────────────────────────────
  // A ride's groups as pills (the Saturday ride's two groups, each with its "i"; the Friday Ride's two options, name and
  // distance, with none: 2026-12-20); a group picked on another date reads as none here.
  const groupField = (s: BookSession) => {
    const gs = rideGroupsOf(s), on = rgOk(group, s) ? group : null;
    // each group's difficulty after its distance, where staff set one (lib/level.ts; the booking app's _lvlPillTxt, 2026-12-21)
    const lvlPill = s.lvl ? lvlView(s.kind, s.lvl, { ...t.lvl, diff: ["", ...t.lvl.diff], intl: intlOf(locale), ar: locale === "ar" })?.pills ?? {} : {};
    const pickG = (g: RideGroup) => { setGroup(g); if (fieldErr?.key === "group") setFieldErr(null); };
    return (
      <div className="bk-field" id="bk-group">
        <span className="bk-label" id="bk-group-l">{t.groupLabel}</span>
        <div className="bk-types one" role="radiogroup" aria-labelledby="bk-group-l" aria-describedby={fDesc("group")} aria-invalid={fieldErr?.key === "group" || undefined}
          onKeyDown={(e) => { const g = radioKey(e, rtl)?.dataset.g; if (rgOk(g, s)) pickG(g); }}>
          {gs.map((g, n) => {
            const pill = (
              <button type="button" className={`bk-pill${on === g ? " on" : ""}`} role="radio" aria-checked={on === g} tabIndex={(on ? on === g : n === 0) ? 0 : -1} data-g={g}
                onClick={() => pickG(g)}>
                <span className="bk-pill-n">{t.groups[g]}</span><span className="bk-pill-p">{[fill(t.km, groupKmOf(s.km, g)), lvlPill[g]].filter(Boolean).join(" · ")}</span>
              </button>
            );
            return GROUP_IMG[g] && !s.newRoute ? (
              <span key={g} className={`bk-pick${on === g ? " on" : ""}`}>{pill}
                <button type="button" className="bk-info" aria-haspopup="dialog" aria-label={fill(t.groupAria, t.groups[g])} onClick={() => setModal({ kind: "group", g })}><Ic name="info" size={15} /></button>
              </span>
            ) : <span key={g} className={`bk-pick solo${on === g ? " on" : ""}`}>{pill}</span>;
          })}
        </div>
        {s.newRoute && s.newRoute !== true && <NewRoute v={s.newRoute} />}
        {fErr("group")}
      </div>
    );
  };
  // while the account is read: the steps' own shape, the one the page showed while the server read the date (rebuilt steps)
  const shape = <><p className="mm-sr" role="status">{m.loading}</p><BookShape /></>;
  const lineOf = (l: PriceLine): React.ReactNode => (l.kind === "free" ? t.free : l.kind === "house" ? t.onTheHouse : l.kind === "sar" ? <Money n={l.n} word={word} /> : <Money n={l.lo} hi={l.hi} word={word} />);
  // a rider's bikes, as the tiles and the pop-up that compares them show them. A type whose own places are taken says
  // Waitlist where its price would be and can be picked: that rider waits for it while the other types book as usual (the
  // user, 2026-12-15). On a Petromin night, or for several dates at once, it cannot be waited for: it says Full, and is
  // not picked (the booking app's typeFullPill)
  const bikeOpts = (r: XpPartyRider, i: number): BikeOption[] => (!sel ? [] : bikesFor(sel, acctNow?.hidden ?? [], r.height, r.you && sel.kind === "jcc" ? usualOwn : null).map((ty) => bikeOpt(sel, i, ty)));
  const bikeOpt = (sel: BookSession, i: number, ty: BikeType): BikeOption => {
    const waits = typeWaits(sel) && !many, own = ty === "Own";
    const taken = !own && !isFull(sel) && typeTaken(withLeft(sel), riders, i, ty), shut = taken && !waits;
    // the Triathlon Youth Session (lib/tyouth.ts): the type's fare crossed out, then "Free · 100% discount"
    const price = shut ? m.typeFullPill : !own && waits && (taken || isFull(sel)) ? t.waitlist
      : sel.struckFree && !own ? <span className="bk-pill-struck"><s><Money n={prices[ty] ?? 0} word={word} /></s> <span>{sel.struckFree}</span></span>
      : !free && sel.seat == null && !own ? <Money n={prices[ty] ?? 0} word={word} /> : undefined;
    return { type: ty, name: pillName(ty), price, shut };
  };
  // Compare the bikes lists the Kids bike for a rider past its height too, where the ride rents it (the owner's pick 37,
  // 2026-12-30): the type for a child on the booking, with nothing to choose, since it is not this rider's
  const cmpOpts = (r: XpPartyRider, i: number): BikeOption[] => {
    const l = bikeOpts(r, i);
    if (!sel || !kidsOn(sel) || l.some((o) => o.type === "Kids")) return l;
    const at = l.findIndex((o, k) => k > 0 && BIKE_ORDER.indexOf(o.type) > BIKE_ORDER.indexOf("Kids")), n = at < 0 ? l.length : at;
    return [...l.slice(0, n), { ...bikeOpt(sel, i, "Kids"), look: true }, ...l.slice(n)];
  };
  // The type this rider picked says Waitlist, and a coming night still has it: that night, one tap away
  const nextNight = (r: XpPartyRider, i: number): TypeNight | null => (v2?.nights?.length && sel && acctNow && !many && r.type && r.type !== "Own" && typeWaits(sel) && (isFull(sel) || typeTaken(withLeft(sel), riders, i, r.type))
    ? nextForTypes(v2.nights, riders, acctNow) : null);
  // on to another date with what was answered here: the draft of this date, under that one's key
  const carryTo = (to: { id: string; href: string }) => {
    const w = who.current;
    try { const d = w && sel ? window.sessionStorage.getItem(draftKey(w, sel.id)) : null; if (w && d) window.sessionStorage.setItem(draftKey(w, to.id), d); } catch { /* storage off: the steps start empty */ }
    window.location.assign(to.href);
  };
  // the names to tap over an empty name box (the owner's pick 49, 2026-12-25)
  const namePicks = (i: number) => { const l = picksFor(i); return l.length > 0 && (
    <div className="xpb-names">{l.map((p) => <button key={`${p.me ? "me" : ""}${p.name}`} type="button" aria-label={palOf(p) ? `${p.name} · ${m.friend}` : undefined} onClick={() => pickRider(i, p)}>{palOf(p) && <Ic name="people" size={16} />}<bdi translate="no">{p.name}</bdi></button>)}</div>
  ); };
  let body: React.ReactNode = null;
  // Back on every step goes to the step before it; from the first step (or a step the date opened on), to Experiences.
  const back = (from: Step) => {
    // v2 has no date step: Back from a date's first step is the date's own page
    if (from === 1 || (from === 3 && direct) || (v2 && sel && prevStep(sel, from) === 1)) { window.location.assign(exit); return; }
    if (!sel) return;
    // the step before is the entry before: the browser's own Back, so the phone's Back never walks the steps twice
    const to = prevStep(sel, from);
    if (prevOfState(window.history.state) === to) window.history.back(); else go(to);
  };
  // The bar under each step: Back and the step's button, in the page (never fixed to the bottom of the screen). v2
  // (XB04-C): the same row inside the booking's one bar, fixed to a phone's bottom only while the step has something to
  // continue - every rider answered, or the Review - with `top` (the waiver's tick) right above the buttons.
  const ridersReady = kind ? kind.ready : !!sel && riders.length > 0 && !riderErr();
  const bar = (from: Step, children: React.ReactNode, top?: React.ReactNode) => {
    const row = (
      <div className="bk-foot">
        <button type="button" className="bk-btn2" disabled={busy} onClick={() => back(from)}><Ic name="back" flip /> {t.back}</button>
        {children}
      </div>
    );
    return v2 ? <XpBookBar fix={barFixed(from === 3 ? "review" : "riders", ridersReady)}>{top}{row}</XpBookBar> : row;
  };
  const wlChip = <span className="bk-wl-chip">{t.waitlist}</span>;
  if (done && v2) {
    // XA01-B: what happens next as rows, then the ticket's own Calendar, Directions and Wallet once each, then the
    // ticket(s) with the number, then My Bookings and Book another
    const ds = done.session;
    const on = [...new Set(done.booked.map((x) => x.sessionId ?? sel?.id))];
    const multi = on.length > 1; // several dates: each ticket says its own times and price, and keeps its own Calendar and Wallet
    // the page's own times are its address' date's: one of several booked in its place says its own
    const own = on.every((id) => id === sel?.id), collect = own ? v2.collect : !multi && ds?.collect ? fmtClock(ds.collect, locale) : null;
    const first = done.tickets[0]?.id ?? done.booked[0]?.id ?? "";
    const rows: XpBookedRow[] = [];
    if (done.due != null && !multi) rows.push({ key: "pay", label: xw.pay, value: fillNode(xw.payAt, <Money n={done.due} word={word} />) });
    if (collect && !doneWl) rows.push({ key: "collect", label: xw.collect, value: <bdi>{collect}</bdi> });
    if (v2.gather && own) rows.push({ key: "gather", label: v2.gatherWord || xw.gather, value: <bdi>{v2.gather}</bdi> });
    // KAUST Triathlon Transport: when the bus leaves, its time and day, or "To be announced" while staff hold it back
    if (ds?.kind === "ktbus" && words.ktbus) rows.push({ key: "leaves", label: words.ktbus.leavesK, value: v2.time ? <bdi>{`${v2.time} · ${v2.day}`}</bdi> : words.ktbus.tba });
    // a relay team started or joined with the booking: its code, to share (the ticket's own box changes it)
    if (done.tri?.team) rows.push({ key: "team", label: tk.ktTeamK, value: <bdi dir="ltr">{done.tri.team}</bdi> });
    // a Petromin night's invitation, to show at the gate
    if (v2.invite && ds?.kind === "petromin") rows.push({ key: "invite", label: kw.pmInvTitle, value: <a className="xpb-map" href={v2.invite} target="_blank" rel="noopener noreferrer">{kw.pmInvOpen}</a> });
    if (v2.place?.name) rows.push({ key: "where", label: xw.where, value: <>{v2.place.name}{v2.place.map && <> <a className="xpb-map" href={v2.place.map} target="_blank" rel="noopener">{xw.map}</a></>}</> });
    // a ride booked for today: the number and the code first (the owner's pick 17, 2026-12-25), the whole ticket in My
    // Bookings; never before a code is out, nor for a kind whose ticket asks something (FACE_KINDS)
    const face = !multi && !!ds && ds.date === today && !doneAppr && done.tickets.length > 0 && FACE_KINDS.includes(ds.kind) && codeReady(done.tickets, ds);
    const wlAt = face && doneWl ? wlCollectTime(ds) : null;
    if (wlAt) rows.unshift({ key: "collect", label: xw.collect, value: <bdi>{fmtClock(wlAt, locale)}</bdi> });
    let ics = "";
    // a calendar only for a place held: not while staff have still to say yes (2026-12-25)
    const held = !!ds && (done.tickets.length ? codeReady(done.tickets, ds) : !doneAppr), after = v2.after;
    if (ds && !doneWl && !multi && held) {
      let weekday = "";
      try { weekday = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "long", timeZone: "UTC" }).format(new Date(`${ds.date}T12:00:00Z`)); } catch { /* the name alone */ }
      const pin = icsPin(ds, now, after?.place?.pin);
      ics = icsFor(ds, weekday ? `${v2.name} - ${weekday}` : v2.name, pin && after?.place ? after.place.name : icsPlace(ds), new Date(), {
        id: first, pin, url: after?.bookings && first ? `${after.bookings}?tk=${encodeURIComponent(first)}` : null,
        more: after?.place?.url && !meetHeld(ds, now) ? [`${after.place.label}: ${after.place.url}`] : [],
        ...(after ? { alarm: after.alarm.replace("{0}", [v2.name, v2.day, ds.times ? fmtClock(ds.times[0], locale) : "", meetHeld(ds, now) ? "" : v2.place?.name ?? ""].filter(Boolean).join(" · ")) } : {}),
      }, { ...tk, locale });
    }
    // "When will you come?", one tap on a circuit night with a place; nothing on a database without the time (2026-12-25)
    const seat = !multi && ds?.kind === "jcc" ? done.tickets.find((r) => r.status === "waiting" && r.comeTime !== undefined) : undefined;
    const comes = seat && ds && after ? comeTimes(ds, now, after.last) : [];
    const dir = ds && !multi && !meetHeld(ds, now) ? placeLink(ds, BOOTH_DIR) : null;
    const dirLabel = meetsAt(ds ?? undefined) ? tk.meetingPoint : tk.directions;
    // a pass in the phone's wallet reads as a place held: none on a waitlist or before the code is out, as the ticket's own
    const pass = !multi && !doneWl && done.tickets.length > 0 && codeReady(done.tickets, ds ?? undefined) && !["rm10k", "arena", "paint", "ktbus", "alula", "t100r", "vlap"].includes(ds?.kind ?? "");
    const triErr = done.tri?.error;
    // the T100's ticket: its race, the code, and its bike with the account's own height and types
    const t1w = words.t100?.ticket, t1Ticket = t1w?.bike ? { ...t1w, bike: { ...t1w.bike, height: acctNow?.height ?? null, types: t1w.bike.types.filter((x) => !acctNow?.hidden.includes(x.type)) } } : null;
    const again = againOf(done.failed), againHref = again.length ? v2.several?.hrefs[again[0]] : undefined;
    const warns: React.ReactNode[] = [!done.addonsSaved ? t.addonsNotSaved : "", done.locker ?? "", done.noteLost ? xw.noteNotSaved : "",
      triErr ? (triErr === "noTeam" ? tk.ktErrNoTeam : triErr === "full" ? tk.ktErrFull : triErr === "legTaken" ? tk.ktErrLeg : triErr === "busy" ? tk.ktErrBusy : tk.ktTeamNone) : "",
      ...(done.failed ?? []).map((x) => <>{failWhen(x)}: {failWhy(x)}</>)].filter(Boolean);
    body = (
      <XpBooked each={multi} title={doneTitle} tick={!doneWl && !doneAppr} warns={warns}
        again={againHref ? { href: mdtHref(againHref, again.slice(1)), label: t.book, aria: `${t.book} · ${again.map((id) => dateOf(id)).map((d) => (d ? `${d.day} ${d.time}` : "")).filter(Boolean).join(", ")}` } : null}
        sub={done.tickets.length < done.booked.filter((x) => !x.friend).length ? t.doneInAccount : null} rows={rows}
        calendar={ics ? { href: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`, file: `micromobility-${(ds?.date ?? "").replace(/-/g, "")}.ics`, label: tk.calendar } : null}
        directions={dir ? { href: dir, apple: dir === BOOTH_DIR ? BOOTH_APPLE : null, label: dirLabel, words: { title: dirLabel, apple: tk.mapsApple, google: tk.mapsGoogle, close: tk.vtClose } } : null}
        wallet={pass ? { bookingId: done.tickets[0].id, groupIds: done.tickets.map((r) => r.id) } : null}
        face={face && ds ? <XpBookedFace rows={done.tickets} session={ds} now={now} bikes={needsBike({ kind: ds.kind })} t={tk} /> : undefined}
        come={seat && after && comes.length > 0 ? <ComeSection id={seat.id} times={comes.map((x) => ({ v: x, label: fmtClock(x, locale) }))} at={seat.comeTime ?? null} title={after.come} failed={after.failed} /> : null}
        bookings={{ href: links.account, label: t.myBookings }} another={{ href: v2.listHref, label: xw.another }}>
        {!face && done.tickets.map((r) => (
          <TicketCard key={r.id} locale={locale} today={today} rows={[r]} session={done.sessions?.[r.sessionId] ?? ds ?? undefined} name={v2.name}
            cue={ticketCue([r], done.sessions?.[r.sessionId] ?? ds ?? undefined, null)} t={tk} gather={text.gather} start={text.start} typeName={typeName}
            links={{ edit: null, manage: links.account, place: null }}
            route={done.route ?? routes[r.sessionId] ?? null} now={now} wallet={multi ? { bookingId: r.id, groupIds: done.tickets.filter((x) => x.sessionId === r.sessionId).map((x) => x.id) } : null} addonItems={ticketItems} typePrices={prices} ktTeams={done.triTeams ?? null} t100={t1Ticket} vlPartners={done.vlPartners ?? null} fresh />
        ))}
        {/* a race entered on its organiser's own site: asked the moment the place is booked, as the booking app asks */}
        {ds && isRaceRegKind(ds) && <XpRaceAsk locale={locale} ids={done.tickets.map((r) => r.id)} />}
        {/* the KAUST Triathlon: "Need a ride to KAUST?", a card in the page, never a pop-up (2026-12-02) */}
        {ds?.kind === "ktri" && v2.ktbus && <KtbusOffer locale={locale} href={v2.ktbus} />}
      </XpBooked>
    );
  } else if (done) {
    const rows: { status: string }[] = done.tickets.length ? done.tickets : done.booked;
    const allWl = rows.length > 0 && rows.every((r) => r.status === "waitlist");
    const missing = done.tickets.length < done.booked.filter((x) => !x.friend).length;
    const appr = !!done.session?.approval || !!sel?.approval;
    const name = sel ? selName(sel) : t.ride;
    const ds = done.session;
    const isBooked = !allWl && !appr;
    body = (
      <section aria-labelledby="bk-done-h">
        <div className="bk-head">
          <h2 id="bk-done-h" className="bk-title sx6-done-h" tabIndex={-1} data-step-title>{isBooked && <span className="sx6-done-tick" aria-hidden="true"><Ic name="tick" size={18} /></span>}{allWl ? t.doneWl : appr ? t.doneReserved : t.doneBooked}</h2>
          {missing && <p className="bk-sub">{t.doneInAccount}</p>}
        </div>
        {!done.addonsSaved && <p className="bk-warn" role="status">{t.addonsNotSaved}</p>}
        {done.locker && <p className="bk-warn" role="status">{done.locker}</p>}
        <div className="tk-grid bk-tickets">
          {done.tickets.map((r) => (
            <TicketCard key={r.id} locale={locale} today={today} rows={[r]} session={ds ?? undefined} name={name}
              cue={ticketCue([r], ds ?? undefined, null)} t={tk} gather={text.gather} start={text.start} typeName={typeName}
              links={{ edit: null, manage: links.account, place: ds?.approval ? ds.meetUrl : links.place }}
              route={done.route ?? routes[r.sessionId] ?? null} now={now} wallet={{ bookingId: r.id, groupIds: [r.id] }} addonItems={ticketItems} />
          ))}
        </div>
        <div className="bk-foot">
          <a className="bk-btn2" href={links.account}>{t.myBookings}</a>
          <a className="bk-btn" href={exit}>{t.another}</a>
        </div>
      </section>
    );
  } else if (!ev) {
    body = (
      <section aria-labelledby="xs-h1">
        <h2 id="xs-h1" className="xs-title" tabIndex={-1} data-step-title>{text.eventTitle}</h2>
        <EmptyState>{text.noDates || t.noRides}</EmptyState>
        <div className="bk-foot"><a className="bk-btn2" href={exit}><Ic name="back" flip /> {t.back}</a></div>
      </section>
    );
  } else if (acctState !== "ready" && !modal) {
    // the account is being read (or could not be): the steps wait for it, with Try again when it failed
    body = (
      <section aria-labelledby="bk-wait-h">
        {v2 ? <h1 id="bk-wait-h" className="mm-sr">{v2.name}</h1> : <h2 id="bk-wait-h" className="mm-sr">{ev.title}</h2>}
        {acctState === "loading"
          ? (v2 ? shape : <p className="bk-wait" role="status"><span className="mm-ring" aria-hidden="true" /> {m.loading}</p>)
          : <div className="bk-wait"><p className="bk-err" role="alert">{netSay(t.err.generic)}</p><button type="button" className="bk-btn" onClick={() => void loadAcct().then((a) => { if (a && sel && onward(sel, a)) return; if (a !== undefined) kept.current = true; if (a && sel) openAtDate(sel, a); })}>{m.retry}</button></div>}
      </section>
    );
  } else if (v2 && view === "wait") {
    // between two screens (the account just read, the saved riders on their way): never the old date step
    body = (
      <section aria-labelledby="bk-wait-h">
        <h1 id="bk-wait-h" className="mm-sr">{v2.name}</h1>
        {shape}
      </section>
    );
  } else if (v2 && view === "details") {
    // XK02-B: the sign-up is a step of the booking, with the sign-in folded at its top; either way the booking goes on
    // here, through the same gates as a signed-in visitor's first step
    body = (
      <section aria-labelledby="bk-details-h" className="xpb-narrow">
        {head(xw.details, "bk-details-h")}
        <div className="bk-card">
          <XpDetails locale={locale} notice={v2.notice} go={t.cont} onDone={() => void signedInHere()} />
        </div>
        <div className="bk-foot"><a className="bk-btn2" href={exit}><Ic name="back" flip /> {t.back}</a></div>
      </section>
    );
  } else if (v2 && view === "blocked" && gateNow) {
    // a gate stands in front of the date: its pop-up said so, and the page keeps saying it with the one way on
    const g = gateNow;
    body = (
      <section aria-labelledby="bk-gate-h" className="xpb-narrow" data-gate={g.kind}>
        {head(gateTitle(g), "bk-gate-h")}
        {g.kind === "members" && (acctNow?.applied && links.applied ? <p className="bk-pop-msg">{links.applied.waits}</p> : vw && <p className="bk-pop-msg">{vw.noMsg}</p>)}
        <div className="bk-foot">
          <a className="bk-btn2" href={exit}><Ic name="back" flip /> {t.back}</a>
          {g.kind === "members" && <a className="bk-btn grow" href={acctNow?.applied ?? links.apply}>{acctNow?.applied && links.applied ? links.applied.see : t.membersApply}</a>}
          {g.kind === "fix" && <a className="bk-btn grow" href={links.fix[acctNow?.asks[0] ?? ""] ?? links.fix.name ?? links.account}>{t.fixGo}</a>}
          {g.kind === "profile" && <button type="button" className="bk-btn grow" onClick={() => setModal(g)}>{t.cont}</button>}
        </div>
      </section>
    );
  } else if (step === 1 || !sel) {
    const stop = cardStop(ev.sessions);
    const live1 = datesLive(ev.sessions);
    const metaRows = ev.sessions.filter((s) => !s.fbk && !s.opens && (s.collect || (!s.handoff && fromPrice(s, prices))));
    const oneMeta = metaRows.length > 1 && metaRows.length === ev.sessions.filter((s) => !s.fbk && !s.opens).length && metaRows.every((s) => metaKey(s) === metaKey(metaRows[0]));
    const shared = oneMeta ? [metaRows[0].collect, metaRows[0].handoff ? null : fromLine(metaRows[0])].filter((x) => !!x) : [];
    body = (
      <section aria-labelledby="bk-ride-h">
        {head(text.dateTitle || t.rideTitle, "bk-ride-h")}
        <p className="xs-picked">{ev.title}</p>
        {ev.note && <p className="bk-evnote">{ev.note}</p>}
        {ev.sessions.length === 0 ? (
          <EmptyState>{text.noDates || t.noRides}</EmptyState>
        ) : (
          <>
            {oneMeta && <p className="sc-common">{shared.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</p>}
            <div className="sc-list" role="radiogroup" aria-labelledby="bk-ride-h" onKeyDown={(e) => cardKeys(e, ev.sessions)}>
              {ev.sessions.map((s, n) => card(s, n === stop, oneMeta))}
            </div>
          </>
        )}
        {sel?.community && isFull(sel) && <p className="bk-note bk-full"><span className="bk-full-dot" aria-hidden="true" />{t.fullNote}</p>}
        {ev.sessions.some((s) => s.members) && text.membersNote && <p className="xs-note">{text.membersNote}{links.club && <> <a href={links.club}>{text.clubLink}</a></>}</p>}
        {bar(1, (
          <>
            {sel && (
              <span className="bk-foot-sum">
                <span className="bk-foot-k">{sel.near ?? sel.day}</span>
                <span className="bk-foot-v"><Ltr>{sel.time}</Ltr>{(isFull(sel) || sel.wait) && wlChip}</span>
              </span>
            )}
            {live1 && <button type="button" className="bk-btn grow" disabled={!sel} onClick={() => { if (sel) { if (!acctNow || gateFor(sel, acctNow, holder)) { pick(sel); return; } go(ret && reviewReady() ? 3 : nextStep(sel, 1)); } }}>{t.cont}</button>}
          </>
        ))}
      </section>
    );
  } else if (step === 2 && kind) {
    // a kind's own questions (XB02-A): one group, in the booking's card, with the steps' own bar
    body = (
      <section aria-labelledby="bk-kind-h">
        {head(kind.name, "bk-kind-h")}
        <div className="bk-card">{kind.panel}</div>
        {bar(2, <button type="button" className="bk-btn grow" disabled={kind.busy} aria-busy={kind.busy || undefined} onClick={() => kind.next(() => go(3))}>{t.toReview}</button>)}
      </section>
    );
  } else if (step === 2 && hasFriGroupStep(sel)) {
    // the Friday Ride's Ride group (the user, 2026-12-20: "add 2 options 60km avg of 28km/h and 80km avg of 32km/h"): its
    // one question, on a step of its own; ridden on the rider's own bike, so nothing else is asked
    body = (
      <section aria-labelledby="bk-group-h">
        {head(t.groupLabel, "bk-group-h")}
        <div className="bk-card">{groupField(sel)}</div>
        {bar(2, <button type="button" className="bk-btn grow" onClick={() => { if (ridersOk()) go(3); }}>{t.toReview}</button>)}
      </section>
    );
  } else if (step === 2 && !needsBike(sel)) {
    // the places a party books where there is no bike (the booking app's riders step for an event and the Farm House
    // Night): how many, and each one's name, the first the account holder's
    const farm = sel.kind === "farm";
    body = (
      <section aria-labelledby="bk-riders-h">
        {head(farm ? m.people : t.participants, "bk-riders-h")}
        <div className="bk-card">
          <div className="bk-qty-row">
            <span className="bk-qty-k" id="bk-seats-k">{farm ? m.people : t.numSeats}</span>
            <div className="bk-qty" role="group" aria-labelledby="bk-seats-k">
              <button type="button" onClick={() => setQty(-1)} disabled={qty <= 1} aria-label={t.fewer}><Ic name="minus" size={18} /></button>
              <span aria-live="polite">{qty}</span>
              <button type="button" onClick={() => setQty(1)} disabled={qty >= cap} aria-label={t.more}><Ic name="plus" size={18} /></button>
            </div>
          </div>
          {riders.map((r, i) => (
            <div key={i} className="bk-field" id={`bk-name-${i}`}>
              <label htmlFor={`bk-name-in-${i}`}>{farm ? (i === 0 ? m.you : `${m.fam} ${i}`) : `${t.fullName} ${i + 1}`}</label>
              {i > 0 && namePicks(i)}
              <input id={`bk-name-in-${i}`} type="text" autoComplete={i === 0 ? "name" : "off"} dir="auto" placeholder=" " autoCapitalize="words" maxLength={60}
                value={i === 0 && !r.name && acctNow && !seat1Edit ? acctNow.name : r.name} readOnly={farm && i === 0}
                onBlur={i === 0 ? () => setSeat1Edit(false) : undefined}
                onChange={(e) => { if (i === 0) setSeat1Edit(true); setRider(i, { name: e.target.value.replace(/[-‐-―]/g, " ") }); }} aria-invalid={fieldErr?.key === `name-${i}` || undefined} aria-describedby={fDesc(`name-${i}`)} />
              {fErr(`name-${i}`)}
            </div>
          ))}
        </div>
        {bar(2, <button type="button" className="bk-btn grow" onClick={() => { if (ridersOk()) go(3); }}>{t.toReview}</button>)}
      </section>
    );
  } else if (step === 2) {
    const typed = riders.length > 0 && riders.every((r) => !!r.type);
    const pty = partyOf(riders);
    // A rider's answers, each a field of its own: the same boxes whether the riders are typed one after another or
    // ticked from the account's saved ones (v2, XpRiders).
    const nameField = (r: XpPartyRider, i: number) => (
      <div className="bk-field" id={`bk-name-${i}`}>
        <label htmlFor={`bk-name-in-${i}`}>{t.riderName}</label>
        {!ticks && namePicks(i)}
        <input id={`bk-name-in-${i}`} type="text" autoComplete={i === 0 && !ticks && !byYou ? "name" : "off"} dir="auto" autoCapitalize="words" maxLength={60} placeholder={t.riderNamePh}
          value={r.name} onBlur={() => ownName(i)} onChange={(e) => setRider(i, { name: e.target.value.replace(/[-‐-―]/g, " "), ...(palOf(r) ? { sid: undefined } : {}) })} aria-invalid={fieldErr?.key === `name-${i}` || undefined} aria-describedby={fDesc(`name-${i}`)} />
        {fErr(`name-${i}`)}
      </div>
    );
    const heightField = (r: XpPartyRider, i: number) => {
      // the account holder's height from the account, as a fact with Change
      const hRow = (ticks || byYou ? !!r.you : i === 0) && !hEdit && !!acctNow?.height && r.height === String(acctNow.height) && fieldErr?.key !== `height-${i}`;
      return (
        <div className="bk-field" id={`bk-height-${i}`}>
          {hRow ? (
            <p className="sx6-fact"><span className="sx6-fact-k">{t.height}</span><bdi className="sx6-fact-v">{r.height} {t.cm}</bdi>
              <button type="button" className="bk-change" aria-label={`${t.change} · ${t.height}`} onClick={() => { setHEdit(true); requestAnimationFrame(() => document.getElementById(`bk-h-${i}`)?.focus()); }}>{t.change}</button></p>
          ) : (
            <>
              <label htmlFor={`bk-h-${i}`}>{t.height}</label>
              <div className="bk-unit-wrap">
                <input id={`bk-h-${i}`} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={3} placeholder={t.heightPh} value={r.height}
                  onChange={(e) => setHeight(i, e.target.value)} aria-describedby={fDesc(`height-${i}`, `bk-h-u-${i}`)} aria-invalid={fieldErr?.key === `height-${i}` || undefined} />
                <span className="bk-unit" id={`bk-h-u-${i}`}>{t.cm}</span>
              </div>
            </>
          )}
          {fErr(`height-${i}`)}
        </div>
      );
    };
    // the Saturday ride: "Do you own a bike?" Yes (Own) or No (Any), and No says to come early (ownQ, 2026-12-11)
    const ownField = (r: XpPartyRider, i: number) => (
      <div className="bk-field" id={`bk-type-${i}`}>
        <span className="bk-label" id={`bk-type-l-${i}`}>{m.ownQ}</span>
        <div className="bk-types two" role="radiogroup" aria-labelledby={`bk-type-l-${i}`} aria-describedby={fDesc(`type-${i}`, r.type === "Any" ? `bk-own-n-${i}` : undefined)} aria-invalid={fieldErr?.key === `type-${i}` || undefined}
          onKeyDown={(e) => { const ty = radioKey(e, rtl)?.dataset.ty; if (ty === "Own" || ty === "Any") setType(i, ty); }}>
          {OWN_Q_TYPES.map((ty, n) => {
            const on = r.type === ty;
            return (
              <span key={ty} className={`bk-pick solo${on ? " on" : ""}`}>
                <button type="button" className={`bk-pill${on ? " on" : ""}`} role="radio" aria-checked={on} tabIndex={(r.type === "Own" || r.type === "Any" ? on : n === 0) ? 0 : -1} data-ty={ty} onClick={() => setType(i, ty)}>
                  <span className="bk-pill-n">{ty === "Own" ? m.ownYes : m.ownNo}</span>
                </button>
              </span>
            );
          })}
        </div>
        {r.type === "Any" && <p className="bk-note" id={`bk-own-n-${i}`} role="status">{m.ownNoMsg}</p>}
        {fErr(`type-${i}`)}
      </div>
    );
    const typeField = (r: XpPartyRider, i: number) => {
      if (ownQ(sel)) return ownField(r, i);
      const opts = bikeOpts(r, i), label = `bk-type-l-${i}`, nx = ticks || qty > 1 ? null : nextNight(r, i);
      return (
        <div className="bk-field" id={`bk-type-${i}`}>
          <div className="xpb-tl"><span className="bk-label" id={label}>{t.typePref}</span>
            <button type="button" className="xpb-tl-i" aria-haspopup="dialog" aria-label={xw.compare} onClick={() => setModal({ kind: "bike", slot: i })}><Ic name="info" size={20} /></button></div>
          <BikeTiles options={opts} value={r.type} labelledBy={label} describedBy={fDesc(`type-${i}`)} invalid={fieldErr?.key === `type-${i}`} rtl={rtl} onPick={(ty) => setType(i, ty)} />
          {nx && <button type="button" className="bk-btn2 wide xpb-nx" onClick={() => carryTo(nx)}><CalendarIcon size={18} /><span>{nx.label}</span></button>}
          {fErr(`type-${i}`)}
        </div>
      );
    };
    const lines2 = !free ? riderPrices(sel, payers, prices, acctLite, maxPrices) : [];
    // a party: one button under all its rows, so that it stays when the rider who waits folds to a line
    const nxAll = (ticks || qty > 1) && !ownQ(sel) ? riders.map((r, i) => nextNight(r, i)).find((x) => x) ?? null : null;
    body = (
      <section aria-labelledby="bk-riders-h">
        {head(t.ridersTitle, "bk-riders-h")}
        <div className="bk-card">
          {ticks ? (
            // XK03-B: the account holder, the riders the account keeps and the ones added here, ticked to bring them
            <XpRiders riders={riders} saved={saved ?? []} friends={pals} cap={cap} height={acctNow?.height ?? null} open={openRider} onOpen={setOpenRider}
              words={{ you: m.you, rider: t.rider, add: xw.addRider, remove: t.promoRemove, change: t.change, cm: t.cm }} typeName={pillName}
              friend={m.friend} price={free ? undefined : (i) => { const l = lines2[i]; return !l || !riders[i]?.type ? null : lineOf(l); }}
              fields={(i) => { const r = riders[i]; return r ? <>{!r.you && !r.sid && nameField(r, i)}{heightField(r, i)}{typeField(r, i)}</> : null; }}
              onYou={tickYou} onSaved={tickSaved} onAdd={addRider} onDrop={dropRider} onRemove={(sr) => { setRmErr(false); setModal({ kind: "rmrider", rider: sr }); }} />
          ) : (<>
          {/* the party: adults and children 5+, at the account's allowance the + rests; one place on a community ride */}
          {(!sel.community || partyRide(sel)) && cap > 1 && <PartyStepper adults={pty.adults} kids={pty.kids} cap={cap} kidsOk={kidsOn(sel)} onChange={setPartyN} />}
          {riders.map((r, i) => {
            const open = qty === 1 || openRider === i, me = byYou && !!r.you;
            const who = (r.name.trim() || (i === 0 && (!byYou || me) ? acctNow?.name : "")) || `${t.rider} ${i + 1}`;
            const l = !free && r.type ? lines2[i] : null;
            const changeName = <button type="button" className="bk-change" aria-label={`${xw.other} · ${who}`} onClick={() => forOther(i)}>{xw.other}</button>;
            if (!open) return (
              <div key={i} className="xpb-rl" data-rider={i}>
                <span className="bk-num">{i + 1}</span>
                <span className="xpb-rl-b"><span className="xpb-rl-n">{who}</span>
                  <span className="xpb-rl-m">{r.type && <span>{pillName(r.type)}</span>}{r.height && <span><bdi>{r.height} {t.cm}</bdi></span>}{l && <span>{lineOf(l)}</span>}</span></span>
                <button type="button" className="bk-change" id={`bk-rc-${i}`} aria-label={`${t.change} · ${who}`} onClick={() => { setOpenRider(i); requestAnimationFrame(() => document.getElementById(`bk-rh-${i}`)?.focus()); }}>{t.change}</button>
                {byYou && <button type="button" className="xpb-rl-x" aria-label={`${t.promoRemove} · ${who}`} onClick={() => dropOne(i)}><Ic name="close" size={18} /></button>}
              </div>
            );
            return (
              <div key={i} className={qty > 1 ? "xpb-rb" : "bk-rider"} data-rider={i} id={`bk-rb-${i}`}>
                {/* one bike on a circuit night: whose it is, the account's own until "Another rider" says otherwise (the pick 56) */}
                {qty > 1 ? (
                  <div className="xpb-rl">
                    <span className="bk-num">{i + 1}</span>
                    <span className="xpb-rl-b"><span className="xpb-rl-n" id={`bk-rh-${i}`} tabIndex={-1}>{me ? who : `${t.rider} ${i + 1}`}</span>{r.child && <span className="xpb-rl-m">{t.child}</span>}</span>
                    {me && changeName}
                    {byYou && <button type="button" className="xpb-rl-x" aria-label={`${t.promoRemove} · ${who}`} onClick={() => dropOne(i)}><Ic name="close" size={18} /></button>}
                  </div>
                ) : me && sel.kind === "jcc" ? <div className="xpb-rl xpb-solo"><span className="xpb-rl-b"><span className="xpb-rl-n">{who}</span></span>{changeName}</div> : null}
                {(qty > 1 ? !me : byYou && !me) && nameField(r, i)}
                {heightField(r, i)}
                {typeField(r, i)}
                {i === 0 && hasRideGroups(sel) && groupField(sel)}
              </div>
            );
          })}
          </>)}
          {nxAll && <button type="button" className="bk-btn2 wide xpb-nx" onClick={() => carryTo(nxAll)}><CalendarIcon size={18} /><span>{nxAll.label}</span></button>}
        </div>
        {bar(2, (
          <>
            {typed && !free && <span className="bk-foot-sum tot"><span className="bk-foot-k">{t.total}</span><span className="bk-foot-v">{grand}</span></span>}
            <button type="button" className="bk-btn grow" disabled={riders.length === 0} onClick={() => { if (ridersOk()) go(nextStep(sel, 2)); }}>{t.toReview}</button>
          </>
        ))}
      </section>
    );
  } else {
    const lines = riderPrices(sel, payers, prices, acctLite, maxPrices);
    const picked = addons.map((a) => ({ a, it: items.find((x) => x.id === a.id) })).filter((x) => !!x.it);
    const cats = [...new Set(sellable.map((x) => x.category || "Other"))].sort((a, b) => addonCatRank(a, items) - addonCatRank(b, items) || (t.cats[a] ?? a).localeCompare(t.cats[b] ?? b));
    const row = (it: AddonItem) => {
      const q = addonQty(it.id), on = q > 0, c = addonCap(it);
      return (
        <div key={it.id} className={`bk-addon${on ? " on" : ""}`} onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) setAddon(it.id, on ? -q : 1); }}>
          <button type="button" className={`bk-check${on ? " on" : ""}`} role="checkbox" aria-checked={on} aria-label={it.name} onClick={() => setAddon(it.id, on ? -q : 1)}>{on && <Ic name="tick" size={14} />}</button>
          {it.photo && <img className="bk-addon-img" src={it.photo} alt="" loading="lazy" decoding="async" />}
          <div className="bk-addon-txt"><span className="bk-addon-n">{it.name}</span>{it.brand && <span className="bk-addon-b"> · {it.brand}</span>}</div>
          {on && c > 1 && (
            <span className="bk-addon-q">
              <button type="button" onClick={() => setAddon(it.id, -1)} aria-label={`${t.qtyDec}: ${it.name}`}><Ic name="minus" size={14} /></button>
              <span aria-live="polite">{q}</span>
              <button type="button" onClick={() => setAddon(it.id, 1)} disabled={q >= c} aria-label={`${t.qtyInc}: ${it.name}`}><Ic name="plus" size={14} /></button>
            </span>
          )}
          <span className="bk-addon-p">{it.price > 0 ? <Money n={it.price} word={word} /> : t.free}</span>
        </div>
      );
    };
    const isAlready = already || booked > 0;
    const soldOut = isFull(sel);
    // of a party, the riders who wait for a full type; when nobody who needs a place gets one, the booking is the waitlist's
    const plan = !soldOut && !many && needsBike(sel) ? waitPlan(withLeft(sel), riders) : { tw: [], all: false };
    const full = soldOut || plan.all;
    const wvAsk = needsWaiver(sel) && !isAlready;
    const wvOk = waiverOk === sel.id;
    const w = waiverWords(sel, t, m);
    const canLocker = mine && !free && !priceOnly && !isAlready && !many;
    const lkShow = lkOpen || !lk.ready; // a picked time still missing its door is never out of sight: Book waits for it
    const link = (id: string, label: string, on: boolean, tap: () => void) => (
      <button key={id} type="button" data-more={id} aria-expanded={on} aria-controls={on ? `xpb-p-${id}` : undefined} onClick={tap}><Ic name="plus" size={15} />{label}</button>
    );
    const change = (label: string, rider: number | null) => (v2 && rider === null
      // v2: another date is chosen on the kind's own page
      ? <a className="bk-change" href={v2.kindHref} aria-label={`${t.change} · ${label}`}>{t.change}</a>
      : <button type="button" className="bk-change" aria-label={`${t.change} · ${label}`} onClick={() => changeTo(rider)}>{t.change}</button>
    );
    // XK04-B: where it is paid, on a date with something to pay (never a free one, nor the Tee Painting Workshop, whose
    // payment is announced later), and how it is cancelled: two labelled rows of the card, in staff's words
    const payRow = !!v2 && !free && !priceOnly && hi + addonTotal > 0 && !!v2.payRow;
    // the waiver's tick, right above the button (v2: inside the bar, so on a phone neither is ever out of sight)
    const wvRow = (
      <div className={`bk-agree sx6-agree xpb-wv${wvOk ? " on" : ""}`} id="bk-waiver">
        <input type="checkbox" id="bk-wv-cb" checked={wvOk} aria-labelledby="bk-wv-l" onChange={(e) => { setWaiverOk(e.target.checked ? sel.id : null); if (e.target.checked) funnel("waiver", fk()); }} />
        <button type="button" id="bk-wv-l" className="sx6-agree-l" aria-haspopup="dialog" onClick={() => setModal({ kind: "waiver" })}>{w.agree}</button>
      </div>
    );
    body = (
      <section aria-labelledby="bk-review-h">
        {head(t.reviewTitle, "bk-review-h")}
        <div className="bk-card">
          {!stripOn && <div className="bk-rv-head">
            <div>
              <p className="bk-k">{needsBike(sel) ? t.rideLabel : v2 ? xw.session : t.ride}</p>
              <p className="bk-rv-date">{selName(sel)}{!many && <><br />{sel.day}</>}</p>
              {!many && <p className="bk-rv-time"><Ltr>{sel.time}</Ltr>{full && wlChip}</p>}
              {chip(sel) && <p className="bk-rv-sg">{chip(sel)}</p>}
            </div>
            <div className="bk-rv-side">
              {change(many && v2?.several ? v2.several.label : sel.day, null)}
            </div>
          </div>}
          {many && datesList(true)}
          {/* whose account it is, only where the first rider is somebody else */}
          {acctNow && !riders[0]?.you && !isMe(riders[0]?.name ?? "", acctNow.name) && <div className="bk-rv-by xpb-by"><p className="bk-k">{t.bookedBy}</p><p className="bk-rv-name">{acctNow.name}</p></div>}
          <p className="bk-k bk-sec">{needsBike(sel) ? t.riders : t.participants} ({qty})</p>
          {riders.map((r, i) => {
            const l = lines[i];
            const who = (r.name.trim() || (i === 0 ? acctNow?.name : "")) || `${t.rider} ${i + 1}`;
            return (
              <div key={i} className="bk-rv-rider">
                <span className="bk-num">{i + 1}</span>
                <div className="bk-rv-mid">
                  <p className="bk-rv-name">{who}</p>
                  {(needsBike(sel) || hasRideGroups(sel)) && (
                    <p className="bk-rv-meta">
                      {r.type && r.type !== "Any" && <span className={`tk-type t-${r.type.toLowerCase().replace(/\s+/g, "")}`}>{typeName(r.type)}</span>}
                      {r.height && <bdi>{r.height} {t.cm}</bdi>}
                      {i === 0 && hasRideGroups(sel) && rgOk(group, sel) && <span>{t.groups[group]} · <bdi>{fill(t.km, groupKmOf(sel.km, group))}</bdi></span>}
                      {(!plan.all || stripOn) && plan.tw[i] && wlChip}
                    </p>
                  )}
                </div>
                {/* a free ride shows no pay controls and no price per place: its total says Free (the owner, 2026-10-06) */}
                {!free && <span className="bk-rv-price">{lineOf(l)}</span>}
                {hasDetailsStep(sel) && change(who, i)}
              </div>
            );
          })}
          {picked.length > 0 && (
            <>
              <p className="bk-k bk-sec">{t.addons} ({picked.reduce((s2, x) => s2 + x.a.qty, 0)})</p>
              {picked.map(({ a, it }) => (
                <div key={a.id} className="bk-rv-rider">
                  {it!.photo ? <img className="bk-addon-img sm" src={it!.photo} alt="" loading="lazy" decoding="async" /> : <span className="bk-num"><Ic name="plus" size={12} /></span>}
                  <div className="bk-rv-mid"><p className="bk-rv-name">{it!.name}{a.qty > 1 && <span className="bk-rv-q"> ×{a.qty}</span>}</p>{it!.brand && <p className="bk-rv-meta">{it!.brand}</p>}</div>
                  <span className="bk-rv-price"><Money n={(it!.price || 0) * a.qty} word={word} /></span>
                </div>
              ))}
            </>
          )}
          {lk.period && canLocker && (
            <div className="bk-rv-rider">
              <span className="bk-num"><Ic name="lock" size={12} /></span>
              <div className="bk-rv-mid"><p className="bk-rv-name">{words.locker.lkTitle}{lk.codes.length > 0 && <> <bdi dir="ltr">{lk.codes.join(", ")}</bdi></>}</p><p className="bk-rv-meta"><bdi>{LK_TIMES[lk.period].map((x) => fmtClock(x, locale)).join(" - ")}</bdi></p></div>
              {lkFee > 0 && <span className="bk-rv-price"><Money n={lkFee} word={word} /></span>}
            </div>
          )}
          {/* the code applied, with what it takes off and the way to take it off */}
          {promo && canCode && (
            <div className="bk-rv-rider xpb-code">
              <div className="bk-rv-mid"><p className="bk-rv-name">{t.discount} <bdi dir="ltr">{promo.code}</bdi></p></div>
              {disc > 0 && <span className="bk-rv-price"><bdi dir="ltr">− <Money n={disc} word={word} /></bdi></span>}
              <button type="button" className="bk-change" aria-label={`${t.promoRemove} · ${promo.code}`} onClick={removePromo}>{t.promoRemove}</button>
            </div>
          )}
          {/* the total at the foot of the booking's own card, not a card of its own (the booking app, 2026-11-30) */}
          {/* the KAUST Triathlon, the T100 and Victory Lap say no price: the race entry is the organiser's */}
          {sel.kind !== "ktri" && sel.kind !== "ktbus" && sel.kind !== "t100r" && sel.kind !== "vlap" && <div className="bk-rv-sum">
          {addonTotal > 0 && (
            <>
              <p className="bk-sum-row"><span>{t.rental}</span>{rental}</p>
              {addonOnly > 0 && <p className="bk-sum-row"><span>{t.addons}</span><Money n={addonOnly} word={word} /></p>}
              {lkFee > 0 && <p className="bk-sum-row"><span>{words.locker.lkTitle}</span><Money n={lkFee} word={word} /></p>}
            </>
          )}
          <p className={`bk-sum-tot${addonTotal > 0 ? " sep" : ""}`}><span>{t.total}{vat}</span>{grand}</p>
          </div>}
          {/* a kind's own answers, as labelled rows */}
          {kind && <KindFacts rows={kind.rows} />}
          {v2 && (payRow || !!v2.cancelRow) && (
            <dl className="xpb-facts">
              {payRow && <div data-row="pay"><dt>{xw.pay}</dt><dd>{v2.payRow}</dd></div>}
              {v2.cancelRow && <div data-row="cancel"><dt>{xw.cancel}</dt><dd>{v2.cancelRow}</dd></div>}
            </dl>
          )}
        </div>
        {/* what may be added to the booking, as links under its total; each opens under them (the owner's pick 14, 2026-12-25) */}
        {!isAlready && (
          <div className="xpb-more">
            {canLocker && lk.offered && link("lk", words.locker.lkTitle, lkShow, () => setLkOpen(!lkShow))}
            {sellable.length > 0 && link("ad", t.addons, addonsOpen, () => setAddonsOpen((o) => !o))}
            {canCode && !promo && !promoShown && link("pc", t.promo, false, () => { setPromoOpen(true); requestAnimationFrame(() => document.getElementById("bk-promo-in")?.focus()); })}
            {v2 && mine && !noteOpen && !note && link("nt", xw.note, false, () => { setNoteOpen(true); requestAnimationFrame(() => document.getElementById("bk-note-in")?.focus()); })}
          </div>
        )}
        {/* a locker for the evening, where the session offers lockers (none on a free ride): read as the review opens, drawn
            once its link is tapped, or when a door picked is gone and another is to pick */}
        {canLocker && (
          <div className="bk-card bk-lk xpb-panel" id="xpb-p-lk" hidden={!lkShow || !lk.offered}>
            <LockerPick sessionId={sel.id} day={sel.date} locale={locale} max={riders.length} value={lk} onChange={(v) => { if (lk.period && !v.period && !lkShow) setLkOpen(true); setLk(v); }} words={words.locker} sarWord={word} />
          </div>
        )}
        {addonsOpen && sellable.length > 0 && !isAlready && (
          <div className="bk-card xpb-panel" id="xpb-p-ad">
            <h3 className="bk-h3">{t.addonsTitle}</h3>
            {cats.length > 1 ? cats.map((c) => (
              <div key={c} className="bk-addon-cat"><p className="bk-cat">{t.cats[c] ?? c}</p>{sellable.filter((x) => (x.category || "Other") === c).map(row)}</div>
            )) : sellable.map(row)}
          </div>
        )}
        {canCode && !promo && promoShown && !isAlready && <div className="bk-card xpb-panel" id="xpb-p-pc">{promoBox()}</div>}
        {/* a note for the booth (booking_note_set saves it with the booking) */}
        {v2 && mine && !isAlready && (noteOpen || !!note) && (
          <div className="bk-card xpb-panel" id="xpb-p-nt"><div className="bk-promo xpb-note">
            <label htmlFor="bk-note-in">{xw.note}</label>
            <textarea id="bk-note-in" className="sx6-ta" rows={2} maxLength={NOTE_MAX} dir="auto" placeholder=" " value={note} onChange={(e) => setNote(e.target.value)} />
          </div></div>
        )}
        {kind?.last && <div className="bk-card xpb-last" id="xpb-last">{kind.last}</div>}
        {askShirt && !isAlready && (() => {
          const sw = words.shirt;
          return (
            <div className="bk-card xpb-shirt" id="bk-shirt">
              <h3 className="bk-h3" id="bk-shirt-h">{sw.title}</h3>
              <p className="sh-why">{sw.why}</p>
              <ShirtSizes value={shirt} labelledBy="bk-shirt-h" disabled={busy} bad={shirtErr && !shirt} onPick={(s) => { setShirt(s); setShirtErr(false); }} />
              {shirtErr && !shirt && <p className="sh-err" role="alert">{sw.bookErr}</p>}
            </div>
          );
        })()}
        {wvAsk && !v2 && (
          <div className="bk-card sx6-wv" id="bk-waiver">
            <h3 className="bk-h3 sx6-fold-h">
              <button type="button" className="sx6-fold-tog" aria-haspopup="dialog" onClick={() => setModal({ kind: "waiver" })}><span>{w.title}</span><Ic name="go" size={18} flip /></button>
            </h3>
            <div className={`bk-agree sx6-agree${wvOk ? " on" : ""}`}>
              <input type="checkbox" id="bk-wv-cb" checked={wvOk} aria-labelledby="bk-wv-l" onChange={(e) => { setWaiverOk(e.target.checked ? sel.id : null); if (e.target.checked) funnel("waiver", fk()); }} />
              <button type="button" id="bk-wv-l" className="sx6-agree-l" aria-haspopup="dialog" onClick={() => setModal({ kind: "waiver" })}>{w.agree}</button>
            </div>
          </div>
        )}
        {isAlready && <div className="bk-already" role="status"><p className="bk-already-t">{t.already}</p></div>}
        {bar(3, isAlready ? (
          <a className="bk-btn grow" href={links.account}>{t.myBookings}</a>
        ) : (
          <>
            {err && (
              <div className={`bk-err${retryWl !== null ? " bk-err-retry" : ""}`} role="alert">
                <span>{err}</span>
                {retryWl !== null && <button type="button" className="bk-btn2 bk-err-btn" disabled={busy} onClick={() => void submit(retryWl)}>{m.retry}</button>}
              </div>
            )}
            {/* the button says the outcome: Join waitlist on a full session, else Book; it rests until the waiver is ticked */}
            {v2 && !free && <span className="bk-foot-sum tot xpb-tot"><span className="bk-foot-k">{t.total}</span><span className="bk-foot-v">{grand}</span></span>}
            <button type="button" className="bk-btn grow" disabled={busy || (wvAsk && !wvOk) || !lk.ready || kind?.lastReady === false} aria-busy={busy || undefined} onClick={() => void submit(soldOut)}>
              {full ? t.joinWl : t.book}
            </button>
          </>
        ), v2 && wvAsk ? wvRow : null)}
      </section>
    );
  }

  const wide = !done && !!ev && !!sel && step !== 1 && acctState === "ready" && (!v2 || view === "riders" || view === "review");
  return (
    <div className={`xs bk${rtl ? " rtl" : ""}${v2 ? " xpb" : ""}`} ref={top} data-view={view ?? undefined}>
      {wide ? <div className="bk-layout"><div className="bk-main">{body}</div>{side()}</div> : body}
      {/* a survey whose pop-up waits for a booking (staff's pop_when after_booking, 2026-12-07): once, on the booked screen */}
      {done && <SurveyBooked locale={locale} />}
      {modal && <Pop modal={modal} close={() => { if (modal.kind === "lkpay") window.location.assign(modal.url); else setModal(null); }} t={t} m={m} have={`${words.have} ${words.signIn}`} links={links} locale={locale} sel={sel} acct={acctNow} vl={vw}
        next={v2?.next && !v2.several ? { label: v2.next.label, go: () => carryTo(v2.next!) } : undefined}
        onGone={(wl) => {
          setModal(null);
          if (wl) void submit(true);
          else if (v2) window.location.assign(v2.kindHref); // v2 has no date step: the kind's own page lists its dates
          else { setRet(true); go(1); }
        }}
        onPickBike={(slot, ty) => { setType(slot, ty); setModal(null); }}
        onPickGroup={(g) => { setGroup(g); if (fieldErr?.key === "group") setFieldErr(null); setModal(null); }}
        onSignin={() => { setModal(null); refused("signin"); }}
        onProfileSaved={(next, v) => {
          const a = acctNow ? { ...acctNow, profileGate: "none" as const, pgAsk: [], birth: v.birth || acctNow.birth, nationality: v.nationality || acctNow.nationality } : null;
          setAcctNow(a); setModal(null);
          const s = next ? all.find((x) => x.id === next) : null;
          if (s && a) pick(s, a, step === 1);
          if (a && modal.kind === "profile" && modal.send) void submit(false, a);
        }} bikes={modal.kind === "bike" && riders[modal.slot] ? cmpOpts(riders[modal.slot], modal.slot) : []} compare={xw.compare}
        onAgree={sel ? () => { setWaiverOk(sel.id); funnel("waiver", fk()); setModal(null); } : undefined}
        fails={modal.kind === "failed" ? { title: xw.notBooked, rows: modal.list.map((x) => ({ id: x.id, when: failWhen(x), why: failWhy(x) })) } : undefined}
        rm={v2 ? { ask: xw.removeAsk, keep: xw.keep, busy: rmBusy, failed: rmErr, go: (r) => void removeSaved(r) } : undefined}
        inv={v2?.invite && modal.kind === "invite" ? { src: v2.invite, title: kw.pmInvTitle, sub: kw.pmInvSub, save: kw.pmInvSave, skip: kw.pmInvSkip, go: kw.pmInvGo,
          onGo: () => { const wl = modal.wl; invSeen.current = sel?.id ?? null; setModal(null); void submit(wl); } } : undefined} />}
      {!modal && kind?.pop}
    </div>
  );
}

/** The waiver a session is agreed under, in the booking app's words: the ride's, the swim's, the activity's (Booking.text.ts),
 *  or the Farm House Night's own (BookMore.words.ts). */
function waiverWords(s: Pick<BookSession, "kind">, t: BookingText, m: BookMoreWords): { title: string; body: string; agree: string } {
  const k = waiverKind(s);
  if (k === "farm") return { title: m.farmWaiverTitle, body: m.farmWaiverBody, agree: m.farmWaiverAgree };
  return t.waiver[k === "blood" ? "activity" : k];
}

/** A refusal in the booking app's words. `detail`: MEMBERS_FIRST's moment everyone may book, GROUP_CAP's number. */
function errWords(e: string, detail: string | undefined, t: BookingText, m: BookMoreWords, locale: string, cap: number): string {
  if (e === "busy") return t.promoMsg.busy; // too many requests in a minute (lib/rate-limit.ts)
  if (e === "type_closed") return m.typeClosed;
  if (e === "type_full") return m.typeFull;
  if (e === "friend_gone") return m.friendGone;
  if (e === "friend_ride") return m.friendRide;
  if (e === "member_bikes_full") return m.mbFull;
  if (e === "waiver_outdated") return m.waiverOutdated;
  if (e === "members_first") {
    const when = dayClock(detail, locale, { weekday: "short", day: "numeric", month: "short" });
    return when ? fill(m.mfRefused, when) : t.err.not_open;
  }
  if (e === "cap") return fill(t.err.cap, String(cap));
  if (e === "group_cap") return fill(t.err.group_cap, (/\d+/.exec(detail ?? "") ?? [String(cap)])[0]);
  const errs = t.err as Record<string, string>;
  return errs[e] ?? t.err.generic;
}

/** The gate in front of a date for a signed-in rider (selectSessCard): the details staff asked for, the profile page, a
 *  session for the other gender, a ride they were turned down for, a members' ride. Null: book on. */
function gateFor(s: BookSession, a: BookAccount, holder = false): Modal {
  if (a.asks.length) return { kind: "fix" };
  if (a.profileGate !== "none") return { kind: "profile", community: a.profileGate === "community", ask: a.pgAsk.length ? a.pgAsk : ["birth", "nat"], next: s.id };
  const sg = genderRefused(s, a.gender);
  if (sg) return { kind: "gender", s, refusal: sg };
  if (a.rejected.includes(s.id)) return { kind: "rejected", s };
  // the Friday Ride (lib/fri.ts): a holder of its tag books it, member or not; anyone else who is not a member gets the
  // members pop-up with the community application, a member without the tag the tag's lock (2026-12-13, the user: "allow
  // the friday tag even if no community tag to enter the friday ride and book it")
  if (s.kind === "fri") return a.fri ? null : !a.member ? { kind: "members" } : { kind: "fri", s };
  // a Petromin night is its tag holders' as it is a Community member's, and so is a Victory Lap date
  if (s.members && !a.member && !((s.kind === "petromin" || s.kind === "vlap") && holder)) return { kind: "members" };
  return null;
}

// ── The pop-ups: centred on every screen (never a bottom sheet) ─────────────────────────────────
type PopProps = {
  modal: NonNullable<Modal>; close: () => void; t: BookingText; m: BookMoreWords; links: FlowLinks;
  /** "Already have an account? Sign in", as Your details says it. */
  have: string; locale: string; sel: BookSession | null; acct: BookAccount | null;
  /** A Victory Lap date's own words for who may book it. */
  vl?: { noTitle: string; noMsg: string };
  onGone: (waitlist: boolean) => void;
  onPickBike: (slot: number, ty: BikeType) => void; onPickGroup: (g: RideGroup) => void;
  onProfileSaved: (next: string | null, v: { birth: string; nationality: string }) => void;
  /** The bikes that rider is offered, side by side in one pop-up, and its title. */
  bikes: BikeOption[]; compare: string;
  /** The sign-in turned out to have ended as the details were saved: the steps' own sign-in takes over. */
  onSignin: () => void;
  /** The waiver's words in the pop-up its row opens, and its I agree, which ticks it. */
  onAgree?: () => void;
  /** v2: the confirm before a saved rider leaves the account - its question ({0} the rider's name), its "no", and the removal. */
  rm?: { ask: string; keep: string; busy: boolean; failed: boolean; go: (r: SavedRider) => void };
  /** v2: the kind's next date with places, offered when the last place here is gone. */
  next?: { label: string; go: () => void };
  /** v2: several dates and none booked: each date and why. */
  fails?: { title: string; rows: { id: string; when: React.ReactNode; why: string }[] };
  /** v2: a Petromin night's invitation, shown before the booking is sent; Skip and Continue both send it. */
  inv?: { src: string; title: string; sub: string; save: string; skip: string; go: string; onGo: () => void };
};
function Pop({ modal, close, t, m, have, links, locale, sel, acct, vl, onGone, onPickBike, onPickGroup, onProfileSaved, onSignin, bikes, compare, onAgree, rm, fails, inv, next }: PopProps) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    return () => { try { from?.focus(); } catch { /* gone */ } };
  }, []);
  useEffect(() => {
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("button, input, select, a[href]")?.focus());
  }, [modal.kind]);
  useTabLoop(box);
  const x = <button type="button" className="bk-x" onClick={close} aria-label={t.close}><Ic name="close" size={18} /></button>;
  let inner: React.ReactNode = null;
  let label = "bk-pop-t";
  if (modal.kind === "signin") {
    // sign in here (SignIn reloads the page, which comes back to this ride), or make an account on this site
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{t.signTitle}</h2>{x}</div>
        <SignIn locale={locale} />
      </div>
    );
  } else if (modal.kind === "lkpay") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{modal.line}</h2></div>
        <div className="bk-pop-foot">
          <a className="bk-btn" href={modal.url}>{t.cont}</a>
        </div>
      </div>
    );
  } else if (modal.kind === "gone") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{t.goneTitle}</h2>{x}</div>
        <div className="bk-pop-foot">
          {next ? <button type="button" className="bk-btn2" onClick={next.go}>{next.label}</button>
            : <button type="button" className="bk-btn2" onClick={() => onGone(false)}>{sel && !needsBike(sel) ? t.goneOtherNb : t.goneOther}</button>}
          <button type="button" className="bk-btn" onClick={() => onGone(true)}>{t.joinWl}</button>
        </div>
      </div>
    );
  } else if (modal.kind === "rmrider" && rm) {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{fill(rm.ask, modal.rider.name)}</h2>{x}</div>
        {rm.failed && <p className="bk-err bk-pop-msg" role="alert">{netSay(t.err.generic)}</p>}
        <div className="bk-pop-foot">
          <button type="button" className="bk-btn2" onClick={close}>{rm.keep}</button>
          <button type="button" className="bk-btn" disabled={rm.busy} aria-busy={rm.busy || undefined} onClick={() => rm.go(modal.rider)}>{t.promoRemove}</button>
        </div>
      </div>
    );
  } else if (modal.kind === "failed" && fails) {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{fails.title}</h2>{x}</div>
        <ul id="bk-pop-d" className="xpb-fails">{fails.rows.map((r) => <li key={r.id}><strong>{r.when}</strong>{r.why}</li>)}</ul>
        <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={close}>{t.close}</button></div>
      </div>
    );
  } else if (modal.kind === "invite" && inv) {
    inner = (
      <div className="bk-pop-body xpb-inv">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{inv.title}</h2>{x}</div>
        <p className="bk-pop-msg">{inv.sub}</p>
        <img className="xpb-inv-img" src={inv.src} alt={inv.title} decoding="async" />
        <a className="bk-btn2 wide xpb-inv-save" href={inv.src} download="petromin-invitation" target="_blank" rel="noopener noreferrer">{inv.save}</a>
        <div className="bk-pop-foot">
          <button type="button" className="bk-btn2" onClick={inv.onGo}>{inv.skip}</button>
          <button type="button" className="bk-btn" onClick={inv.onGo}>{inv.go}</button>
        </div>
      </div>
    );
  } else if (modal.kind === "waiver") {
    const w = sel ? waiverWords(sel, t, m) : t.waiver.bike;
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{w.title}</h2>{x}</div>
        <div className="bk-waiver sx6-wv-body" tabIndex={0} role="region" aria-label={w.title}>{w.body}</div>
        <div className="bk-pop-foot">
          <button type="button" className="bk-btn2" onClick={close}>{t.close}</button>
          {onAgree && <button type="button" className="bk-btn" onClick={onAgree}>{t.agree}</button>}
        </div>
      </div>
    );
  } else if (modal.kind === "members") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><span className="bk-lock"><Ic name="lock" size={16} /></span><h2 id={label} className="bk-pop-title">{vl?.noTitle ?? t.membersTitle}</h2>{x}</div>
        <p className="bk-pop-msg">{acct?.applied && links.applied ? links.applied.waits : vl?.noMsg ?? t.membersMsg}</p>
        <a className="bk-btn wide" href={acct?.applied ?? links.apply}>{acct?.applied && links.applied ? links.applied.see : t.membersApply}</a>
        {/* a member who is not signed in yet: the sign-in is the first line of Your details, behind this pop-up */}
        {!acct && <button type="button" className="bk-btn2 wide xpb-pop-signin" onClick={close}>{have}</button>}
      </div>
    );
  } else if (modal.kind === "fri") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><span className="bk-lock"><Ic name="lock" size={16} /></span><div><h2 id={label} className="bk-pop-title">{modal.s.name}</h2></div>{x}</div>
        <p className="bk-pop-msg">{t.err.fri_tag}</p>
        <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={close}>{t.rejOk}</button></div>
      </div>
    );
  } else if (modal.kind === "rejected") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><div><h2 id={label} className="bk-pop-title">{t.rejTitle}</h2>{modal.s.kind !== "jcc" && <p className={`bk-pop-kind ev-${modal.s.kind}`}>{modal.s.name}</p>}</div>{x}</div>
        <p className="bk-pop-msg">{t.rejMsg}</p>
        <p className="bk-pop-msg">{t.rejNext}</p>
        <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={close}>{t.rejOk}</button></div>
      </div>
    );
  } else if (modal.kind === "gender") {
    const c = genderChip(modal.s, { male: t.sgMale, female: t.sgFemale, mixed: t.sgMixed });
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><div><h2 id={label} className="bk-pop-title">{t.err[modal.refusal as "men_only" | "women_only"]}</h2>{modal.s.kind !== "jcc" && <p className={`bk-pop-kind ev-${modal.s.kind}`}>{modal.s.name}</p>}</div>{x}</div>
        {c && <p className="bk-pop-msg"><span className={`sg-chip sg-${c.cls}`}>{c.label}</span></p>}
        <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={close}>{t.rejOk}</button></div>
      </div>
    );
  } else if (modal.kind === "fix") {
    // the details staff asked for (customer_fix_fields, the database's FIX_FIRST): each one a way to its own page of My
    // Account on this site, where it is put right; the booking goes on once none is owed
    const asks = acct?.asks ?? [];
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{t.fixTitle}</h2>{x}</div>
        {asks.length > 0 && <ul className="bk-fixlist">{asks.map((k) => <li key={k}>{links.fix[k] ? <a href={links.fix[k]}>{t.fixFields[k] ?? k}</a> : (t.fixFields[k] ?? k)}</li>)}</ul>}
        <a className="bk-btn wide" href={links.fix[asks[0] ?? ""] ?? links.fix.name ?? links.account}>{t.fixGo}</a>
      </div>
    );
  } else if (modal.kind === "profile") {
    inner = <ProfileForm t={t} locale={locale} acct={acct} community={modal.community} ask={modal.ask} onSaved={(v) => onProfileSaved(modal.next, v)} onSignin={onSignin} close={close} />;
    label = "bk-pg-t";
  } else if (modal.kind === "bike") {
    // every bike side by side, each with its own Choose (the owner's pick 16, 2026-12-25)
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{compare}</h2>{x}</div>
        <BikeCompare options={bikes} info={t.bikeInfo} bestFor={t.bestFor} choose={t.chooseBike} onPick={(ty) => onPickBike(modal.slot, ty)} />
      </div>
    );
  } else if (modal.kind === "group") {
    const g = modal.g;
    inner = (
      <>
        {GROUP_IMG[g] && <div className="bk-sheet-media"><img src={bikeSrc(GROUP_IMG[g])} alt={t.groupPlace[g]} decoding="async" /></div>}
        <div className="bk-pop-body">
          <div className="bk-pop-head"><div><p className="bk-kick">{t.turnPoint} · {t.groupPlace[g]}</p><h2 id={label} className="bk-pop-title">{t.groups[g]}</h2></div>{x}</div>
          <span className={`bk-level${g === "beg" ? " easy" : ""}`}>{fill(t.km, groupKmOf(sel?.km, g))}</span>
          <p className="bk-pop-msg">{t.groupBrief[g]}</p>
          <div className="bk-pop-foot">
            <button type="button" className="bk-btn2" onClick={close}>{t.close}</button>
            <button type="button" className="bk-btn" onClick={() => onPickGroup(g)}>{t.chooseGroup}</button>
          </div>
        </div>
      </>
    );
  }
  return (
    <div className="bk-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={box} className={`bk-pop${modal.kind === "bike" ? " cmp" : modal.kind === "group" ? " sheet" : ""}`} role={modal.kind === "gone" || modal.kind === "failed" ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby={label} aria-describedby={modal.kind === "failed" ? "bk-pop-d" : undefined}>{inner}</div>
    </div>
  );
}

// The profile page (_profileGate): the birth date as three typed boxes (DobBoxes) and the nationality, saved before the booking goes on;
// only what is asked (the nationality from the first booking, the birth date from the fourth). A community member's go
// where the server asked for them.
function ProfileForm({ t, locale, acct, community, ask, onSaved, onSignin, close }: {
  t: BookingText; locale: string; acct: BookAccount | null; community: boolean; ask: PgField[];
  onSaved: (v: { birth: string; nationality: string }) => void; onSignin: () => void; close: () => void;
}) {
  const [birth, setBirth] = useState(isDob(acct?.birth ?? "") ? acct!.birth : "");
  const [nat, setNat] = useState(acct?.nationality ?? "");
  const [nats, setNats] = useState<NatOption[]>([]);
  const [errs, setErrs] = useState<{ b?: string; n?: string; net?: string }>({});
  const [saving, setSaving] = useState(false);
  // the names come from the browser's Intl (lib/nationality.ts: Saudi Arabia first and in its place), drawn once the pop-up is up
  useEffect(() => { requestAnimationFrame(() => { setNats(natOptions(locale)); }); }, [locale]);
  const birthSays = (v: string) => { const e = v && dobError(v); return e ? (e === "birth_young" ? t.pgErrDobYoung : t.pgErrDob) : undefined; };
  const hb = ask.includes("birth"), hn = ask.includes("nat"), one = ask.length === 1;
  const filled = (!hb || !!birth) && (!hn || !!nat);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = { b: !hb ? undefined : birth ? birthSays(birth) : t.pgErrBirth, n: !hn || nat ? undefined : t.pgErrNat };
    setErrs(n);
    if (n.b || n.n) return;
    setSaving(true);
    try {
      const r = await fetch("/api/booking/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ birth: hb ? birth : "", nationality: hn ? nat : "", community, ask }) });
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (b.ok) { onSaved({ birth: hb ? birth : "", nationality: hn ? nat : "" }); return; }
      if (b.error === "signin") { onSignin(); return; }
      setErrs(b.error === "birth" ? { b: t.pgErrDob } : b.error === "nationality" ? { n: t.pgErrNat } : { net: b.error === "busy" ? t.promoMsg.busy : netSay(t.pgErrNet) });
    } catch (e) { setErrs({ net: netSay(t.pgErrNet, e) }); }
    setSaving(false);
  };
  return (
    <form className="bk-pop-body" onSubmit={save} noValidate>
      <div className="bk-pop-head"><div><p className="bk-kick">{community ? t.pgCommKicker : t.pgKicker}</p><h2 id="bk-pg-t" className="bk-pop-title">{community && !one ? t.pgCommTitle : one ? t.pgTitleOne : t.pgTitle}</h2></div>
        <button type="button" className="bk-x" onClick={close} aria-label={t.close}><Ic name="close" size={18} /></button></div>
      {hb && <div className="bk-field">
        <span className="bk-label" id="bk-pg-b">{t.birth}</span>
        <DobBoxes className="bk-dob" idBase="bk-pg-birth" labelId="bk-pg-b" value={birth} words={{ day: t.day, month: t.month, year: t.year }} disabled={saving} invalid={!!errs.b}
          onChange={(v) => { setBirth(v); setErrs((c) => ({ ...c, b: undefined })); }} onLeave={(v) => setErrs((c) => ({ ...c, b: birthSays(v) }))} />
        {errs.b && <p className="bk-ferr" role="alert">{errs.b}</p>}
      </div>}
      {hn && <div className="bk-field">
        <label htmlFor="bk-pg-nat">{t.nationality}</label>
        <select id="bk-pg-nat" value={nat} disabled={saving} onChange={(e) => setNat(e.target.value)}>
          <option value="">{t.chooseCountry}</option>
          {nat && !nats.some((o) => o.value === nat) && <option value={nat}>{nat}</option>}
          {nats.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {errs.n && <p className="bk-ferr" role="alert">{errs.n}</p>}
      </div>}
      {errs.net && <p className="bk-err" role="alert">{errs.net}</p>}
      <button type="submit" className="bk-btn wide" disabled={saving || !filled} aria-busy={saving || undefined}>{t.pgSave}</button>
    </form>
  );
}
