// The booking app's ticket, as the website shows it on My Account: the same card, the same rules
// (renderBookingTicket, bookingRef, downloadBookingICS in the rentals app), read from the rows the
// account's own my_bookings returns. Plain logic here, so it can be tested; the card is
// components/booking/TicketCard.tsx.
import { ticketKeyOf } from "./ticket-code";
import { intlOf } from "@/i18n/locales";
import { fill as fillAt } from "@/i18n/tx";
import { spanText } from "./span-text";
import { BFR_DEF, bfRateOf } from "./rating";
import { addonIds, bfMembersOf, collectTime, inviteOf, oneTime, rideKind, routeSlugOf, slotTimes, wlCollectSlot, type RideKind } from "./rides";
import { riyadhClock } from "./workshop-days";
import { ciwOf } from "./sat-selfci";
import { vlCat, vlConfig, vlEntry, type VlConfig, type VlEntry } from "./vlap";
import { AH_VENUE, ahConfig, ahEntry, ahHold, isArenaId, type AhConfig, type AhEntry } from "./arena";
import { isBloodId } from "./blood";
import { igOf } from "./instagram";
import { ktbBikeOf, ktbGateOf, ktbHold, type KtbBike, ktbOptOf, ktbPairHidden, ktbTimes, ktbVehOf, type KtbOpt, type KtbVeh } from "./ktbus";
import { T100_REG_URL, T100_VENUE, t100RaceOf, type T100Race } from "./t100";
import { BU_KM, BU_RACE_URL, BU_VENUE } from "./rm10k";
import { AL_NIGHTS, AL_VENUE, alHold, stayOf, type Stay } from "./alula";
import { KTRI_REG_URL, KTRI_VENUE, triLegsOf, triRaceOf, triTeamOf, type TriLeg, type TriRace } from "./ktri";
import { PAINT_VENUE } from "./paint";
import { wedMeetUrl } from "./wed";
import { sessionGender, type SessionGender } from "./session-gender";
import { satRouteOf } from "./sat-selfci";
import { newRouteOf } from "./new-route";
import { rideGroupKm } from "./kind-theme";
import { rowPlus, sessPlus, type RowPlus, type SessPlus } from "./ticket-plus-read";
import { rainOf, type RainWindow } from "./rain-warning";
import { clockAt, clockSpan, dayText, fmtClock } from "./clock";

export type TicketStatus = "waiting" | "waitlist" | "active" | "done";
/** An add-on line on a booking (the booking app's entryAddons): the inventory item, how many, and
 *  `p`, the price each was sold at when the database stamped it (rentals 20261004120000), else null. */
export type TicketAddon = { id: string; qty: number; p: number | null };
export type TicketRow = {
  id: string; sessionId: string; date: string; day: string; queueNum: number | null; status: TicketStatus;
  /** The Blood Donation event: a visitor, and their club or community (lib/blood.ts). */
  bloodVisitor?: boolean; bloodClub?: string;
  /** When staff marked the rider as the ride's lead (queue_entries.led_at, rentals 20261106130000), else none. */
  ledAt?: string;
  waitlistNum: number | null; approval: string | null; price: number; paid: boolean; name: string; type: string;
  /** The bike size staff or the rider set (queue_entries.size), when the read carries one: a KAUST Triathlon rental says it. */
  size?: string;
  /** The rider's height in cm (queue_entries.height), when the read carries one: the circuit's ticket says it with the bike
   *  type and the size that suits it, as the booking app's _osdFitTxt (2026-12-20). */
  height?: number;
  /** How the desk or the wallet took it, and how much of it the wallet holds (rentals 20261103140000). */
  payMethod?: string | null; walletPaid?: number;
  /** Paid online (2026-11-10, rentals 20261110150000): how much the card paid, and until when the place is held
   *  while the rider pays (ISO; null when not held). */
  cardAmount?: number | null; payHold?: string | null;
  /** The desk's check-in and return (ISO), the minutes it timed on the bike, and the bike handed over. */
  checkedInAt: string | null; checkedOutAt: string | null; rideDuration: number | null; bikeId: string | null;
  /** When staff let the rider in to the Saturday ride's breakfast without a check-in (queue_entries.bf_pass_at, rentals
   *  20261211210000; bfIn), else none. */
  bfPassAt?: string;
  /** The add-ons bought with the booking. */
  addonLines: TicketAddon[];
  /** The distance a Run for Her runner picked (queue_entries.run_km: 3 or 5 km), else null. Never
   *  a bike type: `type` stays the row's own ('None' on a run). */
  runKm: number | null;
  /** The ride's group (queue_entries.ride_group): the Saturday ride's 'beg' or 'int', the Friday Ride's 'f60' or 'f80'
   *  (2026-12-20), else none. */
  rideGroup?: "beg" | "int" | "f60" | "f80" | null;
  /** A partner's place on the ride (queue_entries.partner, rentals 20261017120000: 'defe'), else none.
   *  partner_book makes it approved at once: a confirmed place, its code out, whatever the list says. */
  partner?: string | null;
  /** A Victory Lap athlete's place (queue_entries.vl, rentals 20261017210000; lib/vlap.ts): the race,
   *  division, T-shirt, 5 km time and team; null on every other booking (Arena Heros' too). */
  vl?: VlEntry | null;
  /** An Arena Heros athlete's place (queue_entries.vl on a session '<date>-ah', rentals 20261028200000;
   *  lib/arena.ts): the race, the division and the team's code (AH-XXXX); absent on every other booking. */
  ah?: AhEntry | null;
  /** The DEFE 5KM Run (2026-10-18): whether the runner told us they registered for the race on Defe's registration page
   *  (queue_entries.race_reg, rentals 20261018150000): 'yes', 'no', or null before they answer (and on
   *  every other booking, and on a database without the column). */
  raceReg?: "yes" | "no" | null;
  /** The KAUST Triathlon (2026-11-22, rentals 20261122150000; lib/ktri.ts): which race the member is doing
   *  (queue_entries.tri_race), null before they pick one; absent from a read without the column. */
  triRace?: TriRace | null;
  /** The Saudi Arabia T100 race (2026-12-09; lib/t100.ts): which of its six races, on the same column (tri_race). */
  t1Race?: T100Race;
  /** A KAUST Triathlon visitor (tri_race 'visitor', rentals 20261201170000): a member coming to watch and cheer, with no race
   *  and no bike; never asked whether the race was entered. Absent on every other booking. */
  triVisitor?: boolean;
  /** A relay racer's team code (queue_entries.tri_team, 'KT-XXXX') and the legs they do (tri_legs), null and none while not in
   *  a team; absent from a read without the columns. */
  triTeam?: string | null;
  triLegs?: TriLeg[];
  /** Victory Lap (2026-10-23, rentals 20261023160000; lib/vl-ticket.ts): whether the athlete already has a
   *  ticket ('have') or buys one by bank transfer ('buy'), null before they answer; undefined when the
   *  database has no such column yet (the question then steps aside). */
  vlTicket?: "have" | "buy" | null;
  /** When the transfer receipt came in (queue_entries.vl_receipt_at, ISO), else null. */
  vlReceiptAt?: string | null;
  /** KAUST Triathlon Transport (2026-12-02, rentals 20261202160000; lib/ktbus.ts): the option booked (queue_entries.kt_trans:
   *  'bus', 'van' or 'both'), null before one is set; absent from a read without the column. */
  ktTrans?: KtbOpt | null;
  /** KAUST Triathlon Transport's gate question (queue_entries.kt_gate, 2026-12-02): whether the rider has KAUST gate access,
   *  null before an answer; absent from a read without the column. */
  ktGate?: boolean | null;
  /** The other row of a 'both' transport booking (queue_entries.kt_pair, 2026-12-02 evening), else null; absent without the column. */
  ktPair?: string | null;
  /** Whose bike goes on the van (queue_entries.kt_bike: 'own' | 'rented'), null when not said; absent without the column. */
  ktBike?: KtbBike | null;
  /** The promo code the row was booked with (queue_entries.promo_code) and the Saturday ride code (ride_code, rentals
   *  20261108120000), else null: the ticket names each with its kind (codeKindOf; the booking app's _codeRowHtml, 2026-11-08). */
  promoCode?: string | null; rideCode?: string | null;
  /** "Still coming?" (rentals 20261114080200; lib/still-coming.ts): when the rider said they are coming, null before; absent
   *  when the read has no such column (nothing is asked). */
  comingAt?: string | null;
  /** "Running late" (rentals 20261119600100; lib/still-coming.ts): the minutes the rider said they will be late (10, 20 or
   *  30) and when they said it, null before; absent when the read has no such columns (nothing is offered). */
  lateMin?: number | null; lateAt?: string | null;
  /** "Note for the desk" (rentals 20261119600300, the customer features round of 2026-11-19, item 9): what the rider wrote
   *  for our team with the booking (queue_entries.rider_note, 200 characters at most, on the booking's first row), null
   *  without one; absent when the read has no such column. Shown read-only in the ticket's Details; it is changed in the
   *  booking app (its review step and the ticket's Edit). */
  riderNote?: string | null;
  /** "Report a bike problem" (rentals 20261114081500; lib/bike-report.ts): the rider's last report on the booking, null
   *  before; absent when the read has no such column (no button). */
  bikeReportAt?: string | null;
  /** Every bike on the row when it holds more than one (assigned_bike_id as a JSON list); bikeId is the first. */
  bikeIds?: string[];
  /** The live ticket code's secret (queue_entries.ticket_key, rentals 20261222232000), only from my_bookings' own rows;
   *  the code then turns every 30 s (lib/ticket-code.ts). */
  ticketKey?: string;
} & RowPlus;
/** The kinds of code a booking used (the booking app's _codeKindOf): the friend's referral discount (RW-), the referrer's
 *  free ride (RF-) and bonus (RB-), the blood donation free ride (BD-), a volunteer's free ride for an event worked (VL-,
 *  rentals 20261109120000, on the blood donors' rules), work points redeemed (WP-, rentals 20261229230000), a code staff made, and a Saturday ride code. */
export type CodeKind = "promo" | "rw" | "rf" | "rb" | "bd" | "vl" | "wp" | "sat";
export function codeKindOf(code: string): Exclude<CodeKind, "sat"> {
  const p = code.slice(0, 3).toUpperCase();
  return p === "RW-" ? "rw" : p === "RF-" ? "rf" : p === "RB-" ? "rb" : p === "BD-" ? "bd" : p === "VL-" ? "vl" : p === "WP-" ? "wp" : "promo";
}
/** A row's codes, as the ticket shows them: [kind, code]. */
export function rowCodes(r: Pick<TicketRow, "promoCode" | "rideCode">): [CodeKind, string][] {
  const out: [CodeKind, string][] = [];
  if (r.promoCode) out.push([codeKindOf(r.promoCode), r.promoCode]);
  if (r.rideCode) out.push(["sat", r.rideCode]);
  return out;
}
/** The tag pictures of the rider's own ride codes (my_ride_code_tags, rentals 20261207160000; the user, 2026-12-07:
 *  "show the tag on the rider's ticket too"): code -> data: URL, only well-formed PNG, JPEG or WebP ones. */
export function codeTagsOf(d: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(d)) return out;
  for (const x of d) {
    const c = x && typeof x === "object" ? (x as { code?: unknown; logo?: unknown }) : null;
    if (c && typeof c.code === "string" && typeof c.logo === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(c.logo) && c.logo.length <= 60000) out[c.code] = c.logo;
  }
  return out;
}
/** The distances a Run for Her runner picks from (the booking app's RUN_KMS). */
export const RUN_KMS: readonly number[] = [3, 5];
export type TicketSession = {
  /** KAUST Triathlon Transport's vehicle (bike_slots._veh): set on a ktbus session alone. */
  veh?: KtbVeh;
  id: string; date: string; kind: RideKind; title: string | null;
  /** The session's Arabic name (title_ar), only when the read asked for it (lib/tickets-data.ts). */
  titleAr?: string | null;
  /** A ride staff approve (community, needs_approval not false): no queue number, and no code until the list is out. */
  approval: boolean;
  /** Its rider list is published (hide_queue false). */
  published: boolean;
  times: [string, string] | null;
  /** The AlUla Trail Race Trip's stay (lib/alula.ts): its check-in and its check-out, said where a time of day would be.
   *  On that kind alone, whose `times` are always null. */
  stay?: Stay;
  /** The two times are "gathering - start" (the rides that gather: Saturday, National Day, and Run
   *  for Her), not a window; the pool and the workshop are a plain start - end, as in the booking app. */
  gathers: boolean;
  /** Bikes are handed out from this time (the circuit's _collect). */
  collect: string | null;
  /** The waitlist's own collection time staff set (rides.ts wlCollectSlot): "HH:MM", "" for none, absent when unset. */
  wlCollect?: string;
  meetUrl: string | null;
  free: boolean;
  /** Nothing to pay, as the booking app's _isFreeRide counts it for a ride ridden: any community
   *  ride not marked paid, National Day among them. */
  freeRide: boolean;
  /** The ride has bikes to hand out (not the pool, not the workshop, not a ticketed event, not Run
   *  for Her: the booking app's KIND_TRAITS). */
  bikes: boolean;
  /** The route the ride follows (an item's slug on the Routes page), or null. */
  routeSlug: string | null;
  /** A Saturday ride on a new route (lib/new-route.ts, 2026-12-25), with its two groups' distances. Set only when it is. */
  newRoute?: true;
  groupKm?: { beg: number; int: number };
  /** Where staff said the ride is (sessions.location): "JCC", "JYC" (the Jeddah Yacht Club, where
   *  Run for Her meets), a place's name, or null (the circuit). */
  location: string | null;
  /** The Saturday ride's breakfast stop (sessions.breakfast_*): its name, in Arabic too when the venue
   *  booked it on the vendor portal, its map link, and the venue's offer for riders in English and
   *  Arabic (rentals migration 20261004130000). Null when the ride has none. */
  breakfast: { name: string; nameAr: string | null; url: string | null; offerEn: string | null; offerAr: string | null } | null;
  /** When riders are told where the ride meets and has breakfast (sessions.reveal_at, ISO), or null
   *  (spotHeld). */
  revealAt: string | null;
  /** The breakfast spot is for community members only (bike_slots._bfm, 2026-11-13; rides.ts bfMembersOf). Set only when it is. */
  bfMembers?: boolean;
  /** When its riders are asked about the restaurant, "HH:MM" (bike_slots._bfr, 2026-12-15; rating.ts bfRateOf). Set only
   *  when staff changed it from 10:30. */
  bfRate?: string;
  /** Its own self check-in window, two "HH:MM" (bike_slots._ciw, 2026-12-25; sat-selfci.ts ciwOf). Set only when staff
   *  gave the ride one. */
  ciw?: [string, string];
  /** This visitor is not told the breakfast spot (bfFor): no stop (breakfastFor) and no "announced at" line. */
  bfOff?: boolean;
  /** A Saturday ride's breakfast spot this visitor is told once checked in at the ride (bfFor, 2026-12-11). */
  bfLater?: boolean;
  /** The venue's Instagram handle (bike_slots._ig, the booking app's _sessIg, 2026-11-13; lib/instagram.ts igOf): a row on
   *  its Details and a link on its ticket. Set only when the session carries one Instagram allows. */
  ig?: string;
  /** A Petromin night's invitation picture (bike_slots._inv; lib/rides.ts inviteOf): on its ticket, to show at the gate. */
  invite?: string;
  /** Victory Lap's settings (sessions.vl, lib/vlap.ts: the races open, how to pay, what goes to Kamin
   *  Sports); null on every other kind. A read without the column has every race open and no words of
   *  staff's own. */
  vl?: VlConfig | null;
  /** Arena Heros' settings (sessions.vl, lib/arena.ts: the races and divisions open, staff's words for how to
   *  pay and for what goes to the organisers); null on every other kind. */
  ah?: AhConfig | null;
  /** The session's own price in SAR (sessions.price: Victory Lap's per athlete, the amount its ticket
   *  asks to transfer), else null. */
  price?: number | null;
  /** Men only, women only or mixed (null): sessions.gender_only (the owner, 2026-10-27; lib/session-gender.ts),
   *  which the ticket's chip names. A read without the column reads as mixed. */
  gender?: SessionGender | null;
  /** Called off (sessions.cancelled_at, or the staff status ride_status 'cancelled' of rentals 20261114000100): "Still
   *  coming?" asks nothing (the booking app's _stcHtml). Absent when the read had neither column. */
  calledOff?: boolean;
  /** The Saturday ride called off by its admins (sessions.cancelled_at alone; the booking app's _sr3wTk): its ticket's
   *  "Ride cancelled" chip, no route and no self check-in. Absent when the read had no such column. */
  rideCancelled?: boolean;
  /** The date a Saturday ride was moved from (sessions.moved_from, the Saturday ride's round three, 2026-12-13): "Ride
   *  moved to {date}" when it differs from its own date. Absent when unset or not read. */
  movedFrom?: string;
  /** The Saturday ride's route as its admins set it (sessions.route_url, route_km, route_note, route_note_ar;
   *  lib/sat-selfci.ts satRouteOf): the map's link (https only), the distance and a short note in English and Arabic.
   *  Absent when the read had none of the columns. */
  satRoute?: { url: string | null; km: number | null; note: string | null; noteAr: string | null };
  /** Whether it sells add-ons (sessions.addons) and rents lockers (sessions.lockers), for the ticket's More (moreLikely).
   *  Absent when the read had no such column. */
  sells?: boolean; lockers?: boolean;
  /** The rain warning staff set on it (bike_slots._rain; lib/rain-warning.ts rainOf): the moment it starts and the moment
   *  it ends, for the box on its ticket. Set only when it carries one, and never on a session deleted or called off. */
  rain?: RainWindow;
} & SessPlus;

type Row = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const N = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
/** The minutes a rider said they will be late, as the database allows them (queue_entries_late_min_chk), else null. */
const lateMinOf = (v: unknown): number | null => { const n = N(v); return n === 10 || n === 20 || n === 30 ? n : null; };

/** A my_bookings row as the ticket reads it, or null for a status it never shows. */
export function ticketRow(r: Row): TicketRow | null {
  const status = r.status === "waiting" || r.status === "waitlist" || r.status === "active" || r.status === "done" ? r.status : null;
  const date = S(r.session_date);
  if (!status || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  // assigned_bike_id holds one id, or a JSON list of them for a rider handed more than one
  let bike = S(r.assigned_bike_id).trim(), bikes: string[] = [];
  if (bike.startsWith("[")) { try { const a = JSON.parse(bike) as unknown; bikes = Array.isArray(a) ? a.filter((x): x is string => typeof x === "string" && !!x) : []; bike = Array.isArray(a) && typeof a[0] === "string" ? a[0] : ""; } catch { bike = ""; } }
  const km = N(r.run_km); // a distance the booking app would take (_runKmOk), else none
  // an Arena Heros place keeps its race, division and team in the same column as Victory Lap's: told apart by
  // its session's id ('<date>-ah'), as my_bookings gives the row without its session's kind
  const ah = isArenaId(S(r.session_id)) ? ahEntry(r.vl) : undefined;
  return {
    id: S(r.id), sessionId: S(r.session_id) || date, date, day: S(r.session_day), queueNum: N(r.queue_num), status,
    waitlistNum: N(r.waitlist_num), approval: S(r.approval) || null, price: N(r.price) ?? 0, paid: r.paid === true, payMethod: S(r.pay_method) || null, walletPaid: N(r.wallet_paid) ?? 0,
    cardAmount: N(r.card_amount), payHold: S(r.pay_hold_until) || null,
    name: S(r.name), type: S(r.type_preference),
    ...(/^[A-Za-z0-9 .-]{1,12}$/.test(S(r.size).trim()) ? { size: S(r.size).trim() } : {}),
    ...((N(r.height) ?? 0) >= 50 && (N(r.height) ?? 0) <= 250 ? { height: N(r.height) as number } : {}),
    // the Blood Donation event: a visitor, and the club or community they gave (rentals 20261105140000, 20261105150000)
    ...(r.blood_role === "visitor" ? { bloodVisitor: true } : {}), ...(S(r.blood_club) ? { bloodClub: S(r.blood_club) } : {}),
    ...(S(r.led_at) ? { ledAt: S(r.led_at) } : {}), // the ride's lead, as staff marked it on Bookings (2026-11-06)
    checkedInAt: S(r.checked_in_at) || null, checkedOutAt: S(r.checked_out_at) || null, rideDuration: N(r.ride_duration), bikeId: bike || null,
    ...(S(r.bf_pass_at) ? { bfPassAt: S(r.bf_pass_at) } : {}),
    addonLines: entryAddons(r.addons),
    runKm: km !== null && (RUN_KMS.includes(km) || km === BU_KM) ? km : null, // 10: the Riyadh Marathon Build Up Race's one distance (2026-12-24)
    rideGroup: r.ride_group === "beg" || r.ride_group === "int" || r.ride_group === "f60" || r.ride_group === "f80" ? r.ride_group : null,
    partner: typeof r.partner === "string" && /^[a-z0-9]{2,20}$/.test(r.partner) ? r.partner : null,
    vl: ah === undefined ? vlEntry(r.vl) : null,
    ...(ah !== undefined ? { ah } : {}),
    raceReg: r.race_reg === "yes" || r.race_reg === "no" ? r.race_reg : null,
    // the KAUST Triathlon's race (2026-11-22), only from a read that carries the column
    ...("tri_race" in r ? { triRace: triRaceOf(r.tri_race), ...(r.tri_race === "visitor" ? { triVisitor: true } : {}) } : {}),
    ...(t100RaceOf(r.tri_race) ? { t1Race: t100RaceOf(r.tri_race) as T100Race } : {}),
    // a relay racer's team and legs (2026-12-01), only from a read that carries the columns
    ...("tri_team" in r ? { triTeam: triTeamOf(r.tri_team), triLegs: triLegsOf(r.tri_legs) } : {}),
    // KAUST Triathlon Transport's option (2026-12-02), only from a read that carries the column
    ...("kt_trans" in r ? { ktTrans: ktbOptOf(r.kt_trans) } : {}),
    ...("kt_gate" in r ? { ktGate: ktbGateOf(r.kt_gate) } : {}),
    ...("kt_pair" in r ? { ktPair: S(r.kt_pair) || null } : {}),
    ...("kt_bike" in r ? { ktBike: ktbBikeOf(r.kt_bike) } : {}),
    ...("vl_ticket" in r ? { vlTicket: r.vl_ticket === "have" || r.vl_ticket === "buy" ? r.vl_ticket : null, vlReceiptAt: S(r.vl_receipt_at) || null } : {}),
    // the codes it was booked with (2026-11-08): letters, digits and dashes as the database keeps them, else none
    promoCode: /^[A-Za-z0-9_-]{1,40}$/.test(S(r.promo_code)) ? S(r.promo_code) : null,
    rideCode: /^[A-Za-z0-9_-]{1,40}$/.test(S(r.ride_code)) ? S(r.ride_code) : null,
    // "Still coming?" and "Report a bike problem" (2026-11-13): only a read that carries the columns has them
    ...("coming_at" in r ? { comingAt: S(r.coming_at) || null } : {}),
    // "Running late" (2026-11-19): 10, 20 or 30 minutes and when, only from a read that carries the columns
    ...("late_min" in r ? { lateMin: lateMinOf(r.late_min), lateAt: S(r.late_at) || null } : {}),
    // the rider's note for the desk (2026-11-19), only from a read that carries the column
    ...("rider_note" in r ? { riderNote: S(r.rider_note).trim().slice(0, 200) || null } : {}),
    ...("bike_report_at" in r ? { bikeReportAt: S(r.bike_report_at) || null } : {}),
    ...(bikes.length > 1 && bikes[0] === bike ? { bikeIds: bikes } : {}),
    ...rowPlus(r), // the waitlist, the bike set aside, a request for another (2026-12-25; lib/ticket-plus-read.ts)
    // the live ticket code's secret (2026-12-22), only from a read that carries it
    ...(ticketKeyOf(r.ticket_key) ? { ticketKey: ticketKeyOf(r.ticket_key) as string } : {}),
  };
}

/** A booking's add-ons, as the booking app reads them (entryAddons): a JSON list, or its text, of
 *  {id, qty, p?} - or of bare ids, the old way - each line at least one; lines of the same item
 *  sold at the same price are one line. */
export function entryAddons(v: unknown): TicketAddon[] {
  let raw: unknown = v;
  if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch { raw = null; } }
  const out: TicketAddon[] = [];
  for (const a of Array.isArray(raw) ? raw : []) {
    const o = a && typeof a === "object" ? (a as Record<string, unknown>) : null;
    const id = o ? S(o.id) : S(a);
    if (!id) continue;
    const qty = o ? Math.max(1, Number(o.qty) || 1) : 1;
    const p = o && typeof o.p === "number" && Number.isFinite(o.p) ? o.p : null;
    const same = out.find((x) => x.id === id && x.p === p);
    if (same) same.qty += qty;
    else out.push({ id, qty, p });
  }
  return out;
}

/** An inventory item as the ticket names an add-on: its name, and today's price (null when the
 *  item could not be read). */
export type AddonItem = { name: string; price: number | null };
/** One add-on as the ticket lists it (the booking app's addonLineItems): whose it is, its name, how
 *  many, and the line's amount - the price it was sold at, else the item's price today; null when
 *  neither is known (the inventory could not be read), and then the ticket shows no total. */
export type AddonLine = { rowId: string; rider: string; name: string; qty: number; amount: number | null; locker: boolean };
const r2 = (n: number) => Math.round(n * 100) / 100;
export function addonLines(rows: Pick<TicketRow, "id" | "name" | "addonLines">[], items: Map<string, AddonItem> | null): AddonLine[] {
  return rows.flatMap((r) => r.addonLines.map((a) => {
    const it = items?.get(a.id);
    const each = a.p ?? it?.price ?? null;
    const locker = a.id === LOCKER_LINE; // the card names it (lockerText): it is no inventory item
    return { rowId: r.id, rider: r.name, name: locker ? "" : it?.name || a.id, qty: a.qty, amount: each === null ? null : r2(each * a.qty), locker };
  }));
}

// A locker (the booking app's lockers, rentals 20261109120000): the database writes its fee on the booking as an
// add-on line {"id":"locker"}, so the total already counts it; customer_lockers says the period and, once staff gave
// one at the desk, the locker's number. The periods: 18-20 and 21-23 (or both) on a JCC night, 19-21 on a Petromin night.
export const LOCKER_LINE = "locker";
export type TicketLocker = { period: string; code: string | null; status: string };
const LOCKER_TIMES: Record<string, [string, string]> = { early: ["18:00", "20:00"], late: ["21:00", "23:00"], both: ["18:00", "23:00"], pm: ["19:00", "21:00"] }; // both: one span, 6 PM - 11 PM (the owner, 2026-11-09)
/** What the ticket expects its More to offer once the booking is read (components/booking/TicketManage.tsx): Add-ons where
 *  the session sells some or a rider holds one, and Add a locker on an evening that rents them (a circuit night, a paid
 *  Petromin night) while a rider who has not paid holds none. What the session's read did not say counts as yes. */
export function moreLikely(rows: Pick<TicketRow, "paid" | "addonLines">[], s: Pick<TicketSession, "kind" | "free" | "sells" | "lockers"> | undefined): { addons: boolean; locker: boolean } {
  const has = (r: Pick<TicketRow, "addonLines">, locker: boolean) => r.addonLines.some((a) => (a.id === LOCKER_LINE) === locker);
  return {
    addons: s?.sells !== false || rows.some((r) => has(r, false)),
    locker: (s?.kind === "jcc" || s?.kind === "petromin") && !s.free && s.lockers !== false && rows.some((r) => !r.paid && !has(r, true)),
  };
}
/** When a locker period starts ("18:00"), for Bookings' soonest-first order; "" for a period it does not know. */
export const lockerStart = (period: string): string => LOCKER_TIMES[period]?.[0] ?? "";
/** customer_lockers' rows by booking, the ones not cancelled; an empty map when the answer is not a list. */
export function lockersOf(data: unknown): Map<string, TicketLocker> {
  const out = new Map<string, TicketLocker>();
  if (!Array.isArray(data)) return out;
  for (const x of data) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    if (typeof o.booking_id !== "string" || typeof o.period !== "string" || o.status === "cancelled") continue;
    out.set(o.booking_id, { period: o.period, code: typeof o.code === "string" && o.code ? o.code : null, status: String(o.status ?? "") });
  }
  return out;
}
/** The rider's own lockers with no booking behind them (customer_lockers; the lockers page, or staff renting one to the
 *  account), today on, reserved or in use, soonest first: on that evening's ride ticket and in My Account's Your lockers,
 *  as the booking app's My bookings (_lkOwnHtml) and ticket (_lkTkHtml) show them (2026-11-09). */
export type OwnLocker = { id: string; day: string; period: string; code: string | null; name: string; status: string; pay: string | null; paid: boolean };
export function ownLockersOf(data: unknown, today: string): OwnLocker[] {
  if (!Array.isArray(data)) return [];
  const out: OwnLocker[] = [];
  for (const x of data) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    if (o.booking_id != null || typeof o.id !== "string" || typeof o.period !== "string") continue;
    const day = String(o.day ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || (o.status !== "reserved" && o.status !== "in_use")) continue;
    out.push({ id: o.id, day, period: o.period, code: typeof o.code === "string" && o.code ? o.code : null, name: typeof o.name === "string" ? o.name : "",
      status: String(o.status), pay: typeof o.pay === "string" ? o.pay : null, paid: o.paid === true });
  }
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}
/** "Locker · 9 PM - 11 PM · P7", as the booking app's ticket says it: the word, the period once known, the number once given. */
export function lockerText(word: string, lk: TicketLocker | undefined, locale: string): string {
  if (!lk) return word;
  const span = (p: string) => (LOCKER_TIMES[p] ? `${fmtClock(LOCKER_TIMES[p][0], locale)} - ${fmtClock(LOCKER_TIMES[p][1], locale)}` : "");
  return [word, span(lk.period), lk.code].filter(Boolean).join(" · ");
}

/** A locker as one chip on the ticket (the booking app's _lkChip, bk9 2026-12-09): "Locker 7 · 6 PM - 8 PM", the word alone
 *  before staff give a number. */
export function lockerChip(word: string, lk: Pick<TicketLocker, "period" | "code"> | undefined, locale: string): string {
  if (!lk) return word;
  const p = LOCKER_TIMES[lk.period];
  return [lk.code ? `${word} ${lk.code}` : word, p ? `${fmtClock(p[0], locale)} - ${fmtClock(p[1], locale)}` : ""].filter(Boolean).join(" · ");
}

/** The heading a booking ahead sits under (the booking app's mr-day, bk9 2026-12-09): today, tomorrow, within six days, later. */
export function dayHeading(date: string, today: string): "today" | "tomorrow" | "week" | "later" {
  if (date <= today) return "today";
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  return days === 1 ? "tomorrow" : days <= 6 ? "week" : "later";
}
/** The heading over each booking ahead, in the order they are listed: its day's, on the first one under it, else null. One
 *  that stands `first` whatever its day (a bike already handed in to the workshop, booked for a day gone by) has none. */
export function dayHeads(items: readonly { date: string; first?: boolean }[], today: string): (ReturnType<typeof dayHeading> | null)[] {
  let under: ReturnType<typeof dayHeading> | null = null;
  return items.map((x) => {
    const hd = x.first ? null : dayHeading(x.date, today);
    if (!hd || hd === under) return null;
    under = hd;
    return hd;
  });
}

/** What the add-ons come to, or null when a line's amount is not known: the total then cannot be said. */
export function addonsCost(lines: AddonLine[]): number | null {
  let sum = 0;
  for (const l of lines) {
    if (l.amount === null) return null;
    sum += l.amount;
  }
  return r2(sum);
}

/** One ticket: a session's rows, or on Victory Lap one of the account's two places there - its Singles
 *  and its Doubles are two tickets (the booking app's key, sessionId|s or sessionId|d). `key` tells them apart. */
type Group = { key: string; sessionId: string; date: string; rows: TicketRow[] };
const groupKey = (r: Pick<TicketRow, "sessionId" | "vl">) => (r.vl ? `${r.sessionId}|${vlCat(r.vl)}` : r.sessionId);
const grouped = (list: TicketRow[]): Group[] => {
  const by = new Map<string, Group>();
  // a 'both' transport booking is one ticket, its bus row's: the paired van row is none of its own (lib/ktbus.ts)
  for (const r of list.filter((x) => !ktbPairHidden(x))) {
    const key = groupKey(r);
    const g = by.get(key) ?? { key, sessionId: r.sessionId, date: r.date, rows: [] };
    g.rows.push(r);
    by.set(key, g);
  }
  for (const g of by.values()) g.rows.sort((a, b) => (a.queueNum ?? 0) - (b.queueNum ?? 0));
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
};

/** The account's live bookings still ahead (today, Riyadh, and later), one list per session,
 *  soonest first - the booking app's Current & upcoming (_bookingAhead): a rider still on the bike
 *  from yesterday's night (a ride past midnight, a bike not yet returned) keeps the ticket too. */
export function ticketGroups(rows: Row[], today: string): Group[] {
  const t = new Date(`${today}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  const yesterday = Number.isNaN(t.getTime()) ? today : t.toISOString().slice(0, 10);
  // an AlUla Trail Race Trip place stays ahead through its stay (the booking app's _bookingAhead): by its id, as the rows
  // carry no session, so over the usual nights (lib/alula.ts AL_NIGHTS)
  const from = (r: TicketRow) => (kindById(r.sessionId) === "alula" ? stayFrom(today) : r.status === "active" ? yesterday : today);
  return grouped(rows.map(ticketRow).filter((r): r is TicketRow => !!r && r.status !== "done" && r.date >= from(r)));
}
/** The earliest check-in whose stay of the usual nights has not ended on `today`. */
function stayFrom(today: string): string {
  const ms = Date.parse(`${today}T12:00:00Z`);
  return Number.isFinite(ms) ? new Date(ms - AL_NIGHTS * 864e5).toISOString().slice(0, 10) : today;
}

/** The account's finished bookings on the Blood Donation event from before today, one list per session (a session's
 *  id says it, lib/blood.ts). The website lists no past bookings, but a donor's free ride stays good for a month after
 *  the event and its code is on the ticket: My Account keeps such a ticket as a past card while the code is good. */
export function bloodDone(rows: Row[], today: string): Group[] {
  return grouped(rows.map(ticketRow).filter((r): r is TicketRow => !!r && r.status === "done" && r.date < today && isBloodId(r.sessionId)));
}

/** Tonight's rides already over (every row of the night done, nothing still ahead on it): the
 *  booking app keeps them on the page as a past card that says the ride is done, with the night's
 *  steps, until the day ends, marked paid or not (2026-11-10: a done ride not yet paid used to vanish until the desk
 *  marked it paid; its rows say what is still to pay). */
export function doneToday(rows: Row[], today: string): Group[] {
  const all = rows.map(ticketRow).filter((r): r is TicketRow => !!r && r.date === today);
  const live = new Set(all.filter((r) => r.status !== "done").map(groupKey));
  return grouped(all.filter((r) => r.status === "done" && !live.has(groupKey(r))));
}

/** A cancelled booking, as My Account lists it under the tickets (the booking app's _mrCxRow): its session, its day,
 *  who cancelled it (queue_entries.cancelled_by: 'staff', 'customer', or '' when nobody knows), and when (the server's
 *  own stamp, queue_entries.cancelled_at, the latest of the ticket's rows; '' for a row cancelled before the column, 2026-11-20). */
export type CancelledGroup = { key: string; sessionId: string; date: string; by: "staff" | "customer" | ""; at: string;
  /** The rows Book again brings back: the rider's own, cancelled within ten minutes of the last, every one cancelled by them
   *  and none with money on it (the booking app's _cxCan); none when it cannot be. */
  back?: string[];
  /** Staff called the whole ride off (staff_cancel_session's own reason on the row), not this booking alone (2026-12-30). */
  off?: true };
/** The account's cancelled bookings whose day has not gone, one per ticket, soonest first (the booking app's _mrCancelled,
 *  2026-11-10): with no email or SMS the page is the rider's only record, and a booking cancelled by the rider, or by
 *  staff (a whole session cancelled with its refunds among them), used to vanish without a word. A ticket that still
 *  has a live row (a party with one rider cancelled) is a ticket, not this. A rider turned down for a ride staff
 *  approve (approval 'rejected') is never told by this row. */
export function cancelledGroups(rows: Row[], today: string): CancelledGroup[] {
  const live = new Set(rows.map(ticketRow).filter((r): r is TicketRow => !!r).map(groupKey));
  const by = new Map<string, Omit<CancelledGroup, "off"> & { off: boolean; who: Set<string>; rows: { id: string; at: number; money: boolean }[] }>();
  for (const r of rows) {
    const date = S(r.session_date);
    if (r.status !== "cancelled" || r.approval === "rejected" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today) continue;
    if (ktbPairHidden({ ktTrans: ktbOptOf(r.kt_trans), ktPair: S(r.kt_pair) || null, sessionId: S(r.session_id), price: Number(r.price) || 0 })) continue;
    const sessionId = S(r.session_id) || date;
    // Victory Lap's Singles and Doubles are two tickets (groupKey); an Arena Heros place reads its own column
    const key = groupKey({ sessionId, vl: isArenaId(sessionId) ? null : vlEntry(r.vl) });
    if (live.has(key)) continue;
    const g = by.get(key) ?? { key, sessionId, date, by: "" as const, at: "", off: false, who: new Set<string>(), rows: [] };
    g.who.add(S(r.cancelled_by));
    if (r.cancelled_by === "staff" && r.cancel_reason === "session_cancelled") g.off = true;
    g.rows.push({ id: S(r.id), at: Date.parse(S(r.cancelled_at)) || 0, money: (N(r.wallet_paid) ?? 0) > 0 || (r.paid === true && (N(r.price) ?? 0) > 0) });
    const at = S(r.cancelled_at);
    if (at && (Date.parse(at) || 0) > (Date.parse(g.at) || 0)) g.at = at;
    by.set(key, g);
  }
  return [...by.values()]
    .map(({ who, rows: cx, off, ...g }) => {
      const last = Date.parse(g.at) || 0, back = last && who.size === 1 && who.has("customer") && !cx.some((r) => r.money) ? cx.filter((r) => r.at >= last - 10 * 6e4).map((r) => r.id) : [];
      return { ...g, ...(back.length ? { back } : {}), ...(off ? { off: true as const } : {}), by: who.has("staff") ? "staff" as const : who.has("customer") ? "customer" as const : "" as const };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

/** A ride that counts as ridden (_rideCompleted): done, and paid, on a free community ride, or on
 *  the rider's own bike, which is never paid for (the booking app, 2026-10-05). */
export function rideCompleted(r: Pick<TicketRow, "status" | "paid"> & { type?: string }, free: boolean): boolean {
  return r.status === "done" && (r.paid || free || r.type === "Own");
}

/** A ride that counts towards a badge (the booking app's _bdgRode): completed, an own bike checked in, or - a night never closed
 *  out leaves its riders "on the bike" for good - checked in, paid or free, and the day over (_bdgOver, the user 2026-12-30:
 *  "make sure all badges that can be given automatically are being given automatically"). */
export function badgeRode(r: Pick<TicketRow, "status" | "paid" | "date"> & { type?: string }, free: boolean, today: string): boolean {
  const d = String(r.date).slice(0, 10);
  return rideCompleted(r, free) || (r.type === "Own" && (r.status === "done" || r.status === "active"))
    || (r.status === "active" && (r.paid || free) && /^\d{4}-\d\d-\d\d$/.test(d) && d < today);
}

/** A sessions row as the ticket reads it. */
export function ticketSession(r: Row): TicketSession | null {
  if (typeof r.id !== "string" || typeof r.session_date !== "string") return null;
  const kind = rideKind(r);
  const community = r.event_kind === "community";
  // the session's own time, or 45 minutes before the start (sessionCollectTime)
  const collect = collectTime(r.bike_slots);
  const wlCollect = wlCollectSlot(r.bike_slots);
  const meet = S(r.meet_url);
  return {
    id: r.id, date: r.session_date, kind, title: S(r.title).trim() || null,
    ...("title_ar" in r ? { titleAr: S(r.title_ar).trim() || null } : {}),
    approval: community && r.needs_approval !== false,
    published: community && r.hide_queue === false,
    // KAUST Triathlon Transport's: none while to be announced; the AlUla Trail Race Trip's: never, it is a stay (2026-12-28)
    times: kind === "alula" ? null : ktbTimes(kind, r.bike_slots, slotTimes(r.bike_slots)),
    ...stayOf(kind, r.session_date, r.bike_slots),
    // the Farm House Night gathers too (2026-11-13): its arrival, then dinner; and the Wednesday Community Ride (2026-11-25)
    gathers: kind === "saturday" || kind === "snd96" || kind === "runher" || kind === "vlap" || kind === "farm" || kind === "wed" || kind === "fri" || kind === "rm10k",
    collect,
    ...(wlCollect !== undefined ? { wlCollect } : {}),
    // the Wednesday Community Ride meets at the Saturday ride's start point when its row names no map (lib/wed.ts)
    meetUrl: wedMeetUrl(kind, /^https:\/\//i.test(meet) ? meet : null),
    free: community && kind !== "snd96" && r.paid_ride !== true,
    freeRide: community && r.paid_ride !== true,
    // no bike is handed out on the Friday Ride: riders bring their own (2026-12-10)
    bikes: kind !== "fri" && kind !== "swim" && kind !== "workshop" && kind !== "event" && kind !== "runher" && kind !== "vlap" && kind !== "defe5k" && kind !== "rm10k" && kind !== "arena" && kind !== "blood" && kind !== "yoga" && kind !== "farm" && kind !== "ktri" && kind !== "paint" && kind !== "ktbus" && kind !== "t100r" && kind !== "alula",
    routeSlug: routeSlugOf(r.route_slug),
    ...(newRouteOf(kind, r.bike_slots) ? { newRoute: true as const, groupKm: rideGroupKm(r.bike_slots) } : {}),
    location: S(r.location).trim() || null,
    breakfast: S(r.breakfast_name).trim()
      ? {
        name: S(r.breakfast_name).trim(),
        nameAr: S(r.breakfast_name_ar).trim() || null,
        url: /^https:\/\//i.test(S(r.breakfast_url)) ? S(r.breakfast_url) : null,
        offerEn: S(r.breakfast_offer_en).trim() || null,
        offerAr: S(r.breakfast_offer_ar).trim() || null,
      }
      : null,
    // a value that is no time ('infinity': held until staff show it, 2026-12-24) reads as none: nothing is said of when
    revealAt: Number.isFinite(Date.parse(S(r.reveal_at))) ? S(r.reveal_at) : null,
    ...(bfMembersOf(r.bike_slots) ? { bfMembers: true } : {}),
    ...(bfRateOf(r.bike_slots) !== BFR_DEF ? { bfRate: bfRateOf(r.bike_slots) } : {}),
    ...((w) => (w ? { ciw: w } : {}))(ciwOf(r.bike_slots)),
    ...((h) => (h ? { ig: h } : {}))(igOf(r.bike_slots)),
    ...((u) => (u && rideKind(r) === "petromin" ? { invite: u } : {}))(inviteOf(r.bike_slots)),
    vl: kind === "vlap" ? vlConfig(r.vl, r.id) : null, // with its edition (sessions.vl.ed, else the date's id)
    ah: kind === "arena" ? ahConfig(r.vl) : null,
    price: N(r.price),
    gender: sessionGender(r.gender_only),
    ...(kind === "ktbus" ? { veh: ktbVehOf(r.bike_slots) } : {}),
    ...("cancelled_at" in r || "ride_status" in r ? { calledOff: r.cancelled_at != null || r.ride_status === "cancelled" } : {}),
    ...("cancelled_at" in r ? { rideCancelled: r.cancelled_at != null && r.cancelled_at !== "" } : {}),
    ...(/^\d{4}-\d{2}-\d{2}/.test(S(r.moved_from)) ? { movedFrom: S(r.moved_from).slice(0, 10) } : {}),
    ...((x) => (x ? { satRoute: x } : {}))(satRouteOf(r)),
    ...("addons" in r ? { sells: addonIds(r.addons).length > 0 } : {}),
    ...("lockers" in r ? { lockers: r.lockers === true } : {}),
    ...((w) => (w ? { rain: w } : {}))(rainOf(r)),
    ...sessPlus(r, kind, !!sessionGender(r.gender_only)), // (2026-12-25; lib/ticket-plus-read.ts)
  };
}

/** The Saturday ride's breakfast spot, and Run for Her's (the owner, 2026-10-14), told at a time staff choose (the owner, 2026-10-06, then "show the
 *  meeting point immediately only hide the breakfast spot and location"; the booking app's _spotHeld): until
 *  sessions.reveal_at, list_sessions gives the session with its breakfast stop, place and route blank and its
 *  meeting point as it is (rentals 20261006150000, 170000), so the site says when the breakfast spot is told. A
 *  session that came with it has been told. One read before the time and drawn after it (a copy kept for a minute)
 *  still says when, for REVEAL_GRACE_MS at most. A stop held until staff show it (reveal_at 'infinity', the booking app's
 *  _revealManual, 2026-12-24) is no moment: the readers give it as no time, and one that reaches here unparsed is not
 *  held either, so no page says "announced at" and the stop simply is not there until staff show it. */
export const REVEAL_GRACE_MS = 6 * 3600e3;
export function spotHeld(s: { revealAt?: string | null; location?: string | null; breakfast?: unknown } | undefined, now: number = Date.now()): boolean {
  const r = s?.revealAt ? Date.parse(s.revealAt) : NaN;
  if (!s || !Number.isFinite(r)) return false;
  if (s.location || s.breakfast) return false;
  return r > now || now - r < REVEAL_GRACE_MS;
}
/** Held, and the session came without its meeting point (a database before rentals 20261006170000, or none set
 *  yet; the booking app's _meetHeld): it meets at a point, unnamed, never the circuit. Not Run for Her, which
 *  always meets at the Jeddah Yacht Club (venueOf). */
export const meetHeld = (s: { kind?: string; revealAt?: string | null; meetUrl?: string | null; location?: string | null; breakfast?: unknown } | undefined, now: number = Date.now()): boolean =>
  spotHeld(s, now) && !s?.meetUrl && s?.kind !== "runher";

/** When they are told, in Riyadh time (the booking app's _revealWhen): "Tomorrow · 8 PM", "Friday · 9 Oct
 *  2026 · 8:30 PM", with the page's own words for today and tomorrow. "" without a time. */
export function revealWhen(iso: string | null | undefined, locale: string, today: string, words: { today: string; tomorrow: string }): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ms)) return "";
  const k = riyadhClock(new Date(ms)), date = k.slice(0, 10), w = dayWord(date, today);
  return `${w === "today" ? words.today : w === "tomorrow" ? words.tomorrow : fmtDayDate(date, locale)} · ${fmtClock(k.slice(11, 16), locale)}`;
}

/** A booking that is in on the Saturday ride's breakfast (the booking app's _bfIn; the owner, 2026-12-11: the breakfast is
 *  only for the riders who rode): checked in at the ride and riding or done, or let in by staff (bf_pass_at) while the
 *  booking stands. A cancelled or removed booking never is: ticketRow keeps none, and a raw status is refused here too. */
export function bfIn(r: Pick<TicketRow, "checkedInAt" | "bfPassAt"> & { status: string } | null | undefined): boolean {
  if (!r) return false;
  return ((r.status === "active" || r.status === "done") && !!r.checkedInAt) || (!!r.bfPassAt && r.status !== "cancelled" && r.status !== "removed");
}

/** The session as this visitor reads it (the booking app's _bfOff): bfOff, no breakfast stop and no "announced at" line,
 *  when its breakfast spot is for community members only (bfMembers, 2026-11-13) and the visitor is not one, and on a
 *  Saturday ride unless the visitor holds a booking on it that is in (`inn`: bfIn of one of the account's rows on this
 *  session; 2026-12-11, list_sessions gives nobody else the stop). Run for Her is as it was. The row's own fields stay, so
 *  the meeting point and the route read as they did (spotHeld). */
export function bfFor<T extends { bfMembers?: boolean; kind?: string | null }>(s: T, member: boolean, inn = false): T & { bfOff?: boolean; bfLater?: boolean } {
  if (s.bfMembers && !member) return { ...s, bfOff: true };
  // bfLater: the one thing between this visitor and the stop is the check-in at the ride (the ticket's line says so)
  return s.kind === "saturday" && !inn ? { ...s, bfOff: true, bfLater: true } : s;
}
/** bfFor for the account's own rows: in when one of them on this session is (bfIn). */
export const bfForRows = <T extends { id: string; bfMembers?: boolean; kind?: string | null }>(s: T, member: boolean, rows: readonly (TicketRow | null)[]): T & { bfOff?: boolean; bfLater?: boolean } =>
  bfFor(s, member, rows.some((r) => !!r && r.sessionId === s.id && bfIn(r)));

/** The rides with a breakfast stop: the Saturday ride, Run for Her (the owner, 2026-10-14) and the Riyadh Marathon Build Up
 *  Race (2026-12-24). */
/** Whether a ticket's rider shows a bike-type chip: never for no bike, and never the word "Any" on a Saturday ride, where
 *  it is the rider's "No" to "Do you own a bike?" (the owner, 2026-12-11; lib/booking.ts ownQ), nor on the T100 race, whose
 *  ticket says "type not chosen" (components/booking/T100Bike.tsx). */
export const ticketTypeShown = (kind: string | null | undefined, type: string | null | undefined): boolean =>
  !!type && type !== "None" && !(type === "Any" && (kind === "saturday" || kind === "t100r"));
export const hasBreakfast = (kind: string | null | undefined): boolean => kind === "saturday" || kind === "runher" || kind === "rm10k";

/** The breakfast stop as a rider reads it: the Arabic name on the Arabic page, and the offer in
 *  Arabic there and in English in every other language (the booking app's _commInfoHtml). */
export function breakfastFor(s: TicketSession | undefined, locale: string): { name: string; url: string | null; offer: string | null } | null {
  const b = s?.breakfast;
  if (!b || !hasBreakfast(s?.kind) || s?.bfOff) return null; // for members only, and this visitor is not one (bfFor)
  const ar = locale === "ar";
  return { name: (ar && b.nameAr) || b.name, url: b.url, offer: (ar ? b.offerAr || b.offerEn : b.offerEn || b.offerAr) || null };
}

/** What the ticket's code says: "MMC-<queue number>-<id>", or "MMC-<id>" on a ride staff approve
 *  (or one this site cannot see), which never shows a queue number. The staff scanner reads both. */
export function bookingRef(r: Pick<TicketRow, "id" | "queueNum">, s: TicketSession | undefined): string {
  const ref = r.id.slice(0, 6).replace(/[^\w-]/g, "");
  if (!s || s.approval) return ["MMC", ref].filter(Boolean).join("-");
  return ["MMC", r.queueNum != null ? String(r.queueNum) : "", ref].filter(Boolean).join("-");
}

/** The Saturday Social Ride's booking number (the owner, 2026-10-25; the booking app's _satNumOk): once
 *  staff publish the list, riders on it (approved, not waitlisted, not a partner's place) see the number
 *  staff see at the desk. Before Publish, to anyone not on the list, and on every other ride staff
 *  approve, it stays hidden. The code keeps carrying the ref alone (bookingRef). */
export function satNumOk(rows: TicketRow[], s: TicketSession | undefined): boolean {
  return !!s && s.kind === "saturday" && s.approval && s.published && rows.length > 0
    && rows.every((r) => r.approval === "approved" && !r.partner && r.status !== "waitlist");
}

/** The code's colour says where the money stands (the booking app's _qrTone; the owner, 2026-11-12: "change the qr code
 *  of the booking card to orange when its checked in but not paid and green when its paid"): "paid" once every rider
 *  with a place has paid (an on-the-house place is marked paid; a waitlisted seat owes nothing yet), "due" once a rider
 *  is checked in (or done) with a fare still owed, null - the usual dark ink - otherwise: booked and unpaid, and a ride
 *  that charges nothing (free: a free community ride, a blood drive). */
export function qrTone(rows: Pick<TicketRow, "status" | "paid" | "price">[], free: boolean, sat?: { member: boolean } | null): "paid" | "due" | null {
  const due = rows.filter((r) => r.status !== "waitlist");
  if (!due.length) return null; // no place held yet, a member's on a Saturday ride included (the app's _qrTone asks this first)
  // A Saturday ride's code never says paid or owed (the booking app's _qrTone returns before the money rules there): the
  // member's green for a community member, the usual dark ink for anyone else. The site coloured it by the money, so a
  // paid or on-the-house place of a non-member drew green here and dark in the app (full review 2026-12-24).
  if (sat) return sat.member ? "paid" : null;
  if (due.every((r) => r.paid)) return "paid";
  return !free && due.some((r) => (r.status === "active" || r.status === "done") && !r.paid && r.price > 0) ? "due" : null;
}

/** A ride staff approve hands out no code until the rider is through: the list published, every
 *  rider on it approved. Every other ride's code is its ticket from the moment it is booked, and so
 *  is a partner's place (Defe, 2026-10-17): confirmed when booked, before the list is out. */
export function codeReady(rows: TicketRow[], s: TicketSession | undefined): boolean {
  if (s?.kind === "arena" && ahHold(rows)) return false; // no code until the place is paid (2026-11-02)
  if (s?.kind === "ktbus" && ktbHold(rows)) return false; // KAUST Triathlon Transport: none until staff confirm the transfer (2026-12-02)
  if (alHold(rows, s)) return false; // the AlUla Trail Race Trip: approved, and none until staff confirm the transfer (2026-12-28)
  // A session that did not load (a failed sessions read): the rows alone decide, and a place still waiting for staff's
  // answer (or refused) shows no code - it used to read as ready, a pending Saturday applicant drawn as a live ticket.
  if (!s) return rows.every((r) => !r.approval || r.approval === "approved");
  if (!s.approval) return true;
  if (partnerPlace(rows)) return true;
  return s.published && rows.every((r) => r.approval === "approved");
}

/** The partner every row of a booking was booked with (partner_book: 'defe'), else null. */
export function partnerPlace(rows: Pick<TicketRow, "partner" | "status">[]): string | null {
  const p = rows[0]?.partner;
  return p && rows.every((r) => r.partner === p && r.status !== "waitlist") ? p : null;
}

/** The line under the ticket's header, as the booking app words it. `ahead` is whether anyone
 *  still waiting on the night holds a lower number (null when unknown: the line is left out). */
export type Cue = "confirmed" | "underReview" | "pending" | "waitlist" | "onBike" | "next" | "inQueue" | null;
export function ticketCue(rows: TicketRow[], s: TicketSession | undefined, ahead: boolean | null): Cue {
  const st = rows.some((r) => r.status === "active") ? "active" : rows[0]?.status;
  if (s?.approval && (st === "waiting" || st === "waitlist")) {
    if (st === "waiting" && partnerPlace(rows)) return "confirmed"; // a partner's place: confirmed at once
    if (!s.published) return "underReview";
    if (st === "waitlist") return "waitlist";
    // the AlUla Trail Race Trip: approved is not yet confirmed, the transfer is still to come (lib/alula.ts alHold)
    if (alHold(rows, s)) return null;
    return rows.every((r) => r.approval === "approved") ? "confirmed" : "pending";
  }
  // checked in on a ride without bikes (the pool, the workshop, an event, Run for Her): never "On the
  // bike now" (the booking app says tkStIn there)
  if (st === "active") return s && !s.bikes ? null : "onBike";
  if (st === "waiting" && s && !s.approval && ahead !== null) return ahead ? "inQueue" : "next";
  return null;
}

/** A waitlisted rider's collection time, after the riders holding a place (the booking app's _wlCollectTime): the
 *  time staff set on the session (the owner, 2026-11-10), else on a circuit night a quarter of an hour after the start
 *  (the owner, 2026-11-03). Null on every other ride, and on a circuit night whose box staff emptied. */
export function wlCollectTime(s: TicketSession | undefined): string | null {
  if (s?.kind !== "jcc" && s?.kind !== "petromin") return null; // the rides with a bike collection time
  if (s.wlCollect !== undefined) return s.wlCollect || null;
  if (s.kind !== "jcc" || !s.times) return null;
  const m = Number(s.times[0].slice(0, 2)) * 60 + Number(s.times[0].slice(3)) + 15;
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** How the card is drawn (the booking app's tk-live / tk-wl): a place held - booked or checked in,
 *  its code out - is the night ticket, dark with neon; a waitlist place stays paper with a dashed
 *  edge; a reservation staff have not confirmed stays paper. The National Day card keeps its own. */
export function ticketLook(rows: TicketRow[], s: TicketSession | undefined): "live" | "wl" | "" {
  if (s?.kind === "snd96") return "";
  if (rows.length && rows.every((r) => r.status === "waitlist")) return "wl";
  const st = rows.some((r) => r.status === "active") ? "active" : rows[0]?.status;
  return codeReady(rows, s) && (st === "waiting" || st === "active") ? "live" : "";
}

/** "today" or "tomorrow" for a ride day (both Riyadh dates, YYYY-MM-DD), else null: _dayWord. */
export function dayWord(date: string, today: string): "today" | "tomorrow" | null {
  if (date === today) return "today";
  const t = new Date(`${today}T12:00:00Z`);
  if (Number.isNaN(t.getTime())) return null;
  t.setUTCDate(t.getUTCDate() + 1);
  return date === t.toISOString().slice(0, 10) ? "tomorrow" : null;
}

/** Where the ride is, by name (_venueName): a ride staff approve that meets at a map link is its
 *  meeting point; a night on the circuit (no place, or "JCC") the Jeddah Corniche Circuit; "JYC" the
 *  Jeddah Yacht Club, where Run for Her meets (VENUE_KEY) - Run for Her always, its place held back or
 *  not (the owner, 2026-10-14), never the circuit; any other place as staff wrote it. Arena Heros is at
 *  its venue (Gymnation, Tahlia Street) when staff named no place, never the circuit (2026-10-28), and the Blood
 *  Donation event at the circuit (the booking app's _sessLoc, 2026-11-03). A yoga date (2026-11-12) is at the place staff
 *  named (SILKDEER); one with a map link and no place's name is at its meeting point, never the circuit (the booking
 *  app's _venueName). The Farm House Night (2026-11-13), a ride staff approve with its map link, is named by the place
 *  staff wrote (Little Farmhouse, Dhahban, which the booking app names by sessions.meet_name), never "Meeting point";
 *  one with no place written is at its meeting point. The Wednesday Community Ride (2026-11-25), which nobody approves, meets
 *  at the Saturday ride's start point as that ride does: its meeting point, unless staff named a place. The Riyadh Marathon
 *  Build Up Race (2026-12-24) is at Jeddah Promenade, named or not (its row comes without its place while its breakfast
 *  stop is held), in the page's words (VENUE_KEY venueProm), never the circuit. */
export type Venue = { kind: "meet" } | { kind: "circuit" } | { kind: "jyc" } | { kind: "gym" } | { kind: "prom" } | { kind: "text"; text: string };
export function venueOf(s: (Pick<TicketSession, "approval" | "meetUrl" | "location"> & { kind?: string }) | undefined): Venue {
  if (s?.approval && s.meetUrl && !((s.kind === "farm" || s.kind === "alula") && s.location)) return { kind: "meet" }; // the AlUla trip is at AlUla, the place staff wrote (2026-12-28)
  if ((s?.kind === "wed" || s?.kind === "ktbus" || s?.kind === "fri" || s?.kind === "tyouth") && !s.location && s.meetUrl) return { kind: "meet" };
  if (s?.kind === "yoga" && !s.location && s.meetUrl) return { kind: "meet" };
  const loc = s?.location || (s?.kind === "runher" ? "JYC" : s?.kind === "arena" ? AH_VENUE : s?.kind === "blood" ? "JCC" : s?.kind === "ktri" ? KTRI_VENUE : s?.kind === "t100r" ? T100_VENUE : s?.kind === "paint" ? PAINT_VENUE : s?.kind === "rm10k" ? BU_VENUE : s?.kind === "alula" ? AL_VENUE : "");
  return !loc || loc === "JCC" ? { kind: "circuit" } : loc === "JYC" ? { kind: "jyc" } : loc === AH_VENUE ? { kind: "gym" } : loc === BU_VENUE ? { kind: "prom" } : { kind: "text", text: loc };
}

/** The words a page has for the venues; one it has none for is said as staff wrote it. */
export type VenueWords = { meetingPoint: string; venueCircuit: string; venueJyc: string; venueGymnation?: string; venueProm?: string; venueJed?: string; venueAlu?: string; venueKub?: string };
/** The places staff write in English that a page says in its reader's language (the booking app's VENUE_WORD, 2026-12-30):
 *  the T100 race's Jeddah, the trail race trip's AlUla, the KAUST Triathlon's beach. A map search still goes by the place as
 *  written (ticketLinks). */
const PLACE_WORDS = new Map<string, "venueJed" | "venueAlu" | "venueKub">([["Jeddah", "venueJed"], ["AlUla", "venueAlu"], ["KAUST Urban Beach", "venueKub"]]);

/** The venue in the page's words (the ticket's meetingPoint, venueCircuit, venueJyc and venueGymnation; Gymnation,
 *  Tahlia Street as staff wrote it when the page has no words for it). */
export function venueText(v: Venue, t: VenueWords): string {
  if (v.kind === "text") {
    const word = PLACE_WORDS.get(v.text);
    return (word && t[word]) || v.text;
  }
  return v.kind === "meet" ? t.meetingPoint : v.kind === "circuit" ? t.venueCircuit : v.kind === "jyc" ? t.venueJyc : v.kind === "gym" ? t.venueGymnation || AH_VENUE : t.venueProm || BU_VENUE;
}

/** A ride that meets at a point staff set (sessions.meet_url) rather than at the circuit (_meetsAt):
 *  the rides staff approve, the runs (Run for Her, the DEFE 5KM Run, the Riyadh Marathon Build Up Race: the booking app's _isRun) and the Wednesday Community
 *  Ride, at the Saturday ride's start point (2026-11-25). The
 *  ticket's place button opens that point and says so ("Meeting point"), and the calendar file puts it
 *  as the place. */
export const meetsAt = (s: Pick<TicketSession, "approval" | "kind"> | undefined): boolean => !!s && (s.approval || s.kind === "runher" || s.kind === "defe5k" || s.kind === "rm10k" || s.kind === "wed" || s.kind === "ktbus" || s.kind === "fri" || s.kind === "tyouth");

/** The map a ticket's place button opens (My Account): a ride that meets at a point (meetsAt) opens that point;
 *  Arena Heros (2026-10-28), at a venue of its own, opens the venue's map staff set (sessions.meet_url), or none
 *  without one, never the circuit; every other ride, and a session that did not load, the circuit's directions
 *  (`circuit`). On Arena Heros the button says "Get directions": it is the venue, not a meeting point. The Blood
 *  Donation event (2026-11-03) opens the map on its row (sessions.meet_url), else the circuit's directions: it is at
 *  the circuit whichever, so never "Meeting point". A yoga date (2026-11-12) opens its place's own map (sessions.meet_url,
 *  SILKDEER's pin) when it has one, as Arena Heros does, else its place searched by name, as any other place. */
export function placeLink(s: (Pick<TicketSession, "approval" | "kind" | "meetUrl"> & { location?: string | null }) | undefined, circuit: string | null): string | null {
  // a meeting point without its link falls through as in the booking app's _dirBtnHtml: Run for Her to the Jeddah Yacht
  // Club, a ride with a place to that place, the DEFE 5K and a ride with none to the booth (bug hunt 2026-11-11: no button)
  if (s && meetsAt(s) && s.meetUrl) return s.meetUrl;
  if (s?.kind === "arena") return s.meetUrl;
  if ((s?.kind === "yoga" || s?.kind === "ktri" || s?.kind === "paint") && s.meetUrl) return s.meetUrl; // the KAUST Triathlon's beach pin too (2026-11-22), Red Mug Caffe's (2026-11-23)
  if (s?.kind === "blood") return s.meetUrl ?? circuit;
  // Any other named place is searched by its name (the booking app's _dirBtnHtml, 2026-11-10): every booking away from
  // the circuit used to open the circuit's directions.
  const loc = s?.location?.trim() || (s?.kind === "runher" ? "JYC" : s?.kind === "ktri" ? KTRI_VENUE : s?.kind === "t100r" ? T100_VENUE : s?.kind === "paint" ? PAINT_VENUE : s?.kind === "rm10k" ? BU_VENUE : s?.kind === "alula" ? AL_VENUE : "");
  if (loc && loc !== "JCC") return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ICS_PLACES.get(loc) ?? loc)}`;
  return circuit;
}

/** The booth at the circuit, where riders collect their bikes (the booking app's _BOOTH_PINS.JCC): a ticket's Directions
 *  opens it as a Google Maps directions link, which the phone hands to its Maps app; on an iPhone or iPad the rider is
 *  offered Apple Maps beside it (TicketDir, 2026-11-10). It was the circuit's own map link, which led to the gate. */
export const BOOTH_PIN = "21.624565,39.106812";
export const BOOTH_DIR = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(BOOTH_PIN)}`;
export const BOOTH_APPLE = `https://maps.apple.com/?daddr=${encodeURIComponent(BOOTH_PIN)}&dirflg=d`;

/** Today's code drawn large under the number (the booking app's _bigQr, 2026-11-10): on the ride's day the code is what
 *  the desk needs, so a held place, a rider checked in and a waitlisted one (who brings the same code when a place opens)
 *  show it at 224px; before the day the corner size is enough, the scanner refuses any other day. The page keeps the
 *  phone awake while one is on it (TicketWake). */
export function todayCode(rows: TicketRow[], s: TicketSession | undefined, today: string, past = false): boolean {
  const st = rows.some((r) => r.status === "active") ? "active" : rows[0]?.status;
  return !past && rows[0]?.date === today && codeReady(rows, s) && (st === "waiting" || st === "active" || st === "waitlist");
}

/** What a ticket's Share sends as its link (the booking app's _tkShareUrl): the booking app's page for the same date
 *  (/reserve?ev=&session=), or its front page for a ride that is not booked from a list everyone sees (a members' ride,
 *  a Petromin night, the donation event: `ev` 'community', 'petromin', 'blood' or none). Of the community card's rides
 *  the Saturday one, yoga, the DEFE run and the triathlon have a page anyone may open (the app's mmRide). Null when the
 *  app's address cannot be read. */
const OPEN_RIDE = /^\d{4}-\d\d-\d\d(?:-(?:yg|df|kt))?(?:-\d{1,2})?$/;
export function shareLink(app: string, ev: string | undefined, sessionId: string): string | null {
  try {
    if (!ev || (ev === "community" && !OPEN_RIDE.test(sessionId)) || ev === "petromin" || ev === "blood") return new URL("/", app).toString();
    const u = new URL("/reserve", app);
    u.searchParams.set("ev", ev);
    u.searchParams.set("session", sessionId);
    return u.toString();
  } catch { return null; }
}

// ── The DEFE 5KM Run (the owner, 2026-10-18; the booking app's _defeRegHtml) ─────────────────────
/** Where the race itself is entered: Defe's own registration page (the booking app's DEFE_RACE_URL, word for word;
 *  the owner, 2026-10-18). */
export const DEFE_RACE_URL = "https://in.njuko.com/defe5k?utm_id=97760_v0_s00_e0_tv5";
/** The discount code members use there: 50% off, for the first 50 members (the booking app's DEFE_RACE_CODE). */
export const DEFE_RACE_CODE = "MICRO50";
/** The DEFE 5KM Run, by the session's kind. */
export const isDefe = (s: Pick<TicketSession, "kind"> | undefined): boolean => s?.kind === "defe5k";
/** The races whose places are asked whether the race itself was entered on the organiser's site (the booking app's
 *  _isRaceRegSess): the DEFE 5KM Run, the KAUST Triathlon since 2026-11-22, and the Riyadh Marathon Build Up Race since
 *  2026-12-24 (customer_set_race_reg takes each). */
export const isRaceRegKind = (s: Pick<TicketSession, "kind"> | undefined): boolean => s?.kind === "defe5k" || s?.kind === "ktri" || s?.kind === "t100r" || s?.kind === "rm10k";
/** Where the race itself is entered, by the session's kind: T100's registration, the KAUST Triathlon's registration website,
 *  the Riyadh Marathon Build Up Race's official page, else Defe's page. */
export const raceRegUrl = (kind: string | null | undefined): string =>
  kind === "t100r" ? T100_REG_URL : kind === "ktri" ? KTRI_REG_URL : kind === "rm10k" ? BU_RACE_URL : DEFE_RACE_URL;
/** The address the race pop-up links: only one of the organisers' pages the site knows, as the server named it, else
 *  Defe's (components/account/RaceGate.tsx). */
export const raceRegLink = (url: string | null | undefined): string =>
  url === KTRI_REG_URL || url === T100_REG_URL || url === BU_RACE_URL ? url : DEFE_RACE_URL;
/** Whether a booked Defe (or KAUST Triathlon) place still asks "Have you registered for the race?": a live row (waiting,
 *  on the waitlist or checked in, never done; cancelled and no-show rows are never on a ticket) whose day has not passed
 *  (Riyadh). The place is booked whatever the answer. */
export const raceRegAsked = (r: Pick<TicketRow, "status" | "date" | "triVisitor"> | undefined, s: Pick<TicketSession, "kind"> | undefined, today: string): boolean =>
  !!r && !r.triVisitor && isRaceRegKind(s) && r.status !== "done" && r.date >= today; // a KAUST Triathlon visitor enters no race (2026-12-01)

// ── The ride night on the ticket (the booking app's 2026-10-01 round, 91816da) ─────────────

/** A moment of the ride's day in Riyadh, as epoch milliseconds (_ksaAt). */
export function ksaAt(date: string, hhmm: string | null): number {
  const m = hhmm ? /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim()) : null;
  return m ? Date.parse(`${date}T00:00:00+03:00`) + (Number(m[1]) * 60 + Number(m[2])) * 6e4 : NaN;
}

/** What today's ticket counts down to (_cdAttr): the gathering then the start on a ride that
 *  gathers; else bike collection (a ride with bikes) then the start. */
export type CdKey = "collect" | "gather" | "start";
export function countdownMoments(s: TicketSession | undefined, date: string): [number, CdKey][] {
  if (!s?.times) return [];
  // a date that gathers but holds one time alone (Victory Lap 2nd Edition's "16:00") has a start, no gathering
  const out: [number, CdKey][] = s.gathers && !oneTime(s.times)
    ? [[ksaAt(date, s.times[0]), "gather"], [ksaAt(date, s.times[1]), "start"]]
    : [...(s.bikes ? [[ksaAt(date, s.collect), "collect"] as [number, CdKey]] : []), [ksaAt(date, s.times[0]), "start"]];
  return out.filter((x) => Number.isFinite(x[0]));
}

/** The countdown's line at `now`: the first moment still ahead and the minutes to it (at least
 *  1), or null once the start has passed (_cdLine). */
export function countdownAt(moments: [number, CdKey][], now: number): { key: CdKey; min: number } | null {
  for (const [at, key] of moments) if (at > now) return { key, min: Math.max(1, Math.ceil((at - now) / 6e4)) };
  return null;
}

/** The countdown's words: "Starts in {0}" and the like, and the hours and minutes ("{h} h {m} min"). */
export type CountdownText = { collect: string; gather: string; start: string; h: string; hm: string; m: string };

/** The countdown's line at `now` in the page's words, or "" once the start has passed. Plain logic:
 *  the ticket (a server component) asks it whether to draw the countdown, the countdown (in the
 *  browser) redraws it - so it lives here, not in the client component, which the server cannot call. */
export function cdLine(moments: [number, CdKey][], now: number, t: CountdownText): string {
  const c = countdownAt(moments, now);
  if (!c) return "";
  return fillAt(t[c.key], spanText(Math.floor(c.min / 60), c.min % 60, t));
}

/** Where the rider is on the ride's day (_tkStages): Booked, Checked in, On the bike (only where
 *  there are bikes), Done, read off the rows as the desk wrote them. `sub` is the check-in time,
 *  the bike's name while out, or the return time (Riyadh clock). */
export type Stage = { key: "booked" | "in" | "bike" | "done"; on: boolean; sub: string };
export function ticketStages(rows: TicketRow[], bikes: boolean, bikeName: string | null, locale: string): { stages: Stage[]; cur: number } {
  const inn = rows.some((r) => r.status === "active" || r.status === "done");
  const done = rows.length > 0 && rows.every((r) => r.status === "done");
  const ins = rows.map((r) => r.checkedInAt).filter((x): x is string => !!x).sort();
  const outs = rows.map((r) => r.checkedOutAt).filter((x): x is string => !!x).sort();
  const hm = (iso: string | undefined) => clockAt(iso, locale); // as the booking app writes it: 6:23 PM
  const handed = rows.some((r) => !!r.bikeId); // a bike the public key cannot name still counts
  const stages: Stage[] = [
    { key: "booked", on: true, sub: "" },
    { key: "in", on: inn, sub: hm(ins[0]) },
    ...(bikes ? [{ key: "bike" as const, on: done || (inn && handed), sub: bikeName && !done ? bikeName : "" }] : []),
    { key: "done", on: done, sub: done ? hm(outs[outs.length - 1]) : "" },
  ];
  return { stages, cur: stages.reduce((c, x, i) => (x.on ? i : c), 0) };
}

/** The route a ride follows, for its ticket (_rideRoute): a route on the Routes page by its slug,
 *  or, for a bike ride on the circuit with none of its own, the Jeddah Corniche Circuit itself
 *  (6.174 km a lap, drawn on the ticket). Nothing for a ride without bikes, or one that meets at
 *  a map link without a route. */
export type RouteItem = { name: string; km: number; level: string; surface: string; href: string };
export type TicketRoute = { name: string | null; km: number; lap: boolean; note: string | null; href: string | null; track: boolean };
export function ticketRoute(s: TicketSession | undefined, routes: Map<string, RouteItem>, now: number = Date.now()): TicketRoute | null {
  if (!s || !s.bikes || spotHeld(s, now)) return null; // where it goes is told with the breakfast spot
  if (s.routeSlug) {
    const r = routes.get(s.routeSlug);
    if (!r) return null;
    return { name: r.name, km: r.km > 0 ? r.km : 0, lap: false, note: [r.level, r.surface].filter(Boolean).join(" · ") || null, href: /^https:\/\//i.test(r.href) ? r.href : null, track: false };
  }
  if (s.approval && s.meetUrl) return null;
  if (s.location && s.location !== "JCC") return null;
  return { name: null, km: 6.174, lap: true, note: null, href: null, track: true };
}

/** "6.17" - a distance as the ticket writes it (_kmTxt). */
export const kmText = (km: number) => String(Math.round(km * 100) / 100);

/** "#4", "#4 – #5" or "#4, #7". */
export function queueNumbers(rows: TicketRow[]): string {
  const nums = rows.map((r) => r.queueNum).filter((n): n is number => n != null);
  if (!nums.length) return "";
  if (nums.length === 1) return `#${nums[0]}`;
  const consecutive = nums.every((q, i) => i === 0 || q === nums[i - 1] + 1);
  // a party's run of numbers on one short line, "#53–55" (the booking app's ticket after its Bookings research, bk9 2026-12-09)
  return consecutive ? `#${nums[0]}–${nums[nums.length - 1]}` : nums.map((q) => `#${q}`).join(", ");
}

export { fmtClock };

/** A day and its date, with the year or without it. */
function dayDate(iso: string, locale: string, year: boolean): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { ...o, timeZone: "UTC" }).format(d);
  return `${f({ weekday: "long" })} · ${f({ day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) })}`;
}

/** "Sunday · 26 Sept 2026", the booking app's day and date. */
export function fmtDayDate(iso: string, locale: string): string {
  return dayDate(iso, locale, true);
}

/** "Saturday · 14 Nov": the day and date of a date still ahead, as Experiences' date cards say it (the owner's pick 7,
 *  2026-11-13; the booking app's _dayNoYear). The year is left out when it is `today`'s (Riyadh, YYYY-MM-DD) and kept
 *  when it is another: a January date seen in December says its year. A ticket and every other record keep the year
 *  (fmtDayDate). */
export function fmtDayNoYear(iso: string, locale: string, today: string): string {
  return dayDate(iso, locale, iso.slice(0, 4) !== today.slice(0, 4));
}

/** A day as a tile, "Sat" over "21" over "Nov": its short weekday, its day number and its short month in the page's
 *  language (the booking app's Featured card, _featCardHtml). A date that cannot be read gives its day as stored. */
export function fmtDayTile(iso: string, locale: string): { wd: string; dn: string; mo: string } {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return { wd: "", dn: /^\d{4}-\d{2}-(\d{2})$/.exec(iso)?.[1] ?? "", mo: "" };
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { ...o, timeZone: "UTC" }).format(d);
  return { wd: f({ weekday: "short" }), dn: f({ day: "numeric" }), mo: f({ month: "short" }) };
}

/** Where the calendar file says the ride is (downloadBookingICS's LOCATION): a ride that meets at a
 *  map link (meetsAt: one staff approve, or Run for Her), that link; else the place staff wrote, with
 *  the three the booking app spells out for a calendar ("JCC", "Sharafeyah Branch", "JYC"); "" for
 *  none, which icsFor writes as the circuit; Run for Her without its place (held back) the Jeddah Yacht Club. */
const ICS_PLACES = new Map([["JCC", "Jeddah Corniche Circuit"], ["Sharafeyah Branch", "Sharafeyah, Jeddah"], ["JYC", "Jeddah Yacht Club"]]);
export function icsPlace(s: TicketSession): string {
  if (meetsAt(s) && s.meetUrl) return s.meetUrl;
  if (s.kind === "yoga" && !s.location && s.meetUrl) return s.meetUrl; // a yoga date at its map, without a place's name: never the circuit
  const loc = s.location || (s.kind === "runher" ? "JYC" : s.kind === "arena" ? AH_VENUE : s.kind === "blood" ? "JCC" : s.kind === "ktri" ? KTRI_VENUE : s.kind === "t100r" ? T100_VENUE : s.kind === "paint" ? PAINT_VENUE : s.kind === "rm10k" ? BU_VENUE : s.kind === "alula" ? AL_VENUE : "");
  return loc ? ICS_PLACES.get(loc) ?? loc : "";
}

/** The ride's start and end, in minutes from the start of its day (Riyadh), as the booking app's
 *  calendar file has them: its window, or on a ride that gathers, from the gathering to two hours
 *  after the start; an end past midnight is on the next day (over 1440). A session with a start time
 *  alone (the DEFE 5KM Run) runs two hours from it. Null without times. */
function rideWindow(s: Pick<TicketSession, "times" | "gathers">): [number, number] | null {
  if (!s.times) return null;
  const [a, b] = s.times.map((t) => t.split(":").map(Number));
  const sMin = a[0] * 60 + a[1];
  let eMin = (b[0] + (s.gathers || oneTime(s.times) ? 2 : 0)) * 60 + b[1];
  if (eMin <= sMin) eMin += 1440;
  return [sMin, eMin];
}

/** When the ride is over (epoch milliseconds): its end as the calendar file has it, or the end of
 *  its day when it has no times. The live map stops asking a while after it. */
export function rideEndsAt(s: Pick<TicketSession, "date" | "times" | "gathers" | "stay">): number {
  if (s.stay) return Date.parse(`${s.stay.out}T00:00:00+03:00`) + 1440 * 6e4; // a stay is over at the end of its check-out day (lib/alula.ts)
  const w = rideWindow(s);
  return Date.parse(`${s.date}T00:00:00+03:00`) + (w ? w[1] : 1440) * 6e4;
}

/** What the calendar file says the booking is: a bike rental only where bikes are handed out (the
 *  booking app's icsDesc*, 2026-10-05: every entry said "bike rental", the swim and the workshop
 *  included). Whatever gathers, with a bike (the Saturday ride, the Wednesday Community Ride, National Day) or
 *  without (Run for Her), is met at its meeting point and never sent to the booth, as the app asks first
 *  (_gathersTime); the pool, the workshop and an event are a booking to turn up for. */
function icsWords(s: Pick<TicketSession, "bikes" | "gathers">, w: IcsSay): { desc: string; alarm: string } {
  const alarm = s.bikes ? w.icsAlarmRide : w.icsAlarmBooking;
  return { desc: s.gathers ? w.icsMeet : s.bikes ? w.icsBike : w.icsVisit, alarm };
}

/** The calendar file's words in the rider's language (components/booking/tickets.text.ts has them under the same names;
 *  the booking app's icsDesc* / icsAlarm): the file was English whatever the page's language (full review 2026-12-24).
 *  `locale` is for the day and hour the breakfast spot is told at. */
export type IcsSay = {
  icsBike: string; icsMeet: string; icsVisit: string; icsAlarmRide: string; icsAlarmBooking: string;
  revealSpotsAt: (when: string) => string; today: string; tomorrow: string; venueCircuit: string; locale: string;
};
const ICS_EN: IcsSay = {
  icsBike: "Your MicroMobility bike rental booking. Arrive 10 minutes early and show your ticket at the booth.",
  icsMeet: "Your MicroMobility booking. Be at the meeting point by the gathering time and show your ticket there.",
  icsVisit: "Your MicroMobility booking. Arrive 10 minutes early and show your ticket when you arrive.",
  icsAlarmRide: "MicroMobility ride reminder", icsAlarmBooking: "MicroMobility booking reminder",
  revealSpotsAt: (n) => `Breakfast spot: announced ${n}`, today: "Today", tomorrow: "Tomorrow", venueCircuit: "Jeddah Corniche Circuit", locale: "en",
};

/** When a calendar reminds (the owner's pick 26, 2026-12-25; the booking app's _icsAlarms): two hours before a session from ten
 *  in the morning on; before an earlier one at eight the evening before, while that is still ahead, and an hour before. */
export function icsAlarms(day: string, sMin: number, now: number): string[] {
  if (sMin >= 600) return ["-PT2H"];
  const m = sMin + 240;
  return [...(now < Date.parse(`${day}T00:00:00+03:00`) - 4 * 3600e3 ? [`-PT${Math.floor(m / 60)}H${m % 60 ? `${m % 60}M` : ""}`] : []), "-PT1H"];
}
/** A line of a calendar file, folded at 75 bytes as the format asks (a longer one broke in some calendars). */
export function icsFold(line: string): string {
  let out = "", n = 0;
  for (const ch of line) {
    const c = ch.codePointAt(0) ?? 0, b = c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
    if (n + b > 75) { out += "\r\n "; n = 1; }
    out += ch; n += b;
  }
  return out;
}
/** The point a calendar's map draws: the place's own as staff wrote it, the booth at the circuit, else none; never one that is
 *  still held back. */
export const icsPin = (s: TicketSession, now: number, own?: string | null): string | null =>
  meetHeld(s, now) ? null : own || (venueOf(s).kind === "circuit" && !s.meetUrl ? BOOTH_PIN : null);

/** The calendar file the booking app's Add to Calendar gives (downloadBookingICS): a window, or
 *  on a ride that gathers, from the gathering to two hours after the start; a window that runs
 *  past midnight ends on the next day. One event per booking that stays one event (the booking app's _icsBody,
 *  2026-11-10): its UID is the booking's (it was the session's and the moment, so every tap added another copy and no
 *  change could find the first), SEQUENCE grows with every file, so a calendar that knows the event keeps the newer one,
 *  and URL leads back to the booking app's My Bookings (`booking.url`). A session with no times yet (KAUST Triathlon
 *  Transport while its hour is to be announced) is an all-day entry with no alarm: it used to say 09:00-11:00, a time
 *  nobody set (full review 2026-12-24; rideEndsAt reads "no times" as the whole day too). `pin` is where it is on the map (the
 *  place then goes by its name), `more` the lines under its description, `alarm` what a reminder says (2026-12-25). */
export function icsFor(s: TicketSession, summary: string, place: string, now: Date = new Date(), booking: { id?: string; url?: string | null; alarms?: number[]; pin?: string | null; more?: readonly string[]; alarm?: string } = {}, say: IcsSay = ICS_EN): string {
  const date = s.date.replace(/-/g, "");
  const win = rideWindow(s);
  const [sMin, eMin] = win ?? [0, 1440];
  // the AlUla Trail Race Trip is its whole stay, to the evening of its check-out (it was its first day alone; the booking
  // app's downloadBookingICS, 2026-12-30), and its reminder comes the evening before, at eight
  const last = (s.stay?.out ?? s.date).replace(/-/g, "");
  const dayAfter = new Date(Date.UTC(+last.slice(0, 4), +last.slice(4, 6) - 1, +last.slice(6, 8) + 1)).toISOString().slice(0, 10).replace(/-/g, "");
  // The ride's hour is Jeddah's: written without a zone, a calendar read it in the phone's own (a
  // phone set to London put a 21:00 ride at 21:00 London). So the times go out in UTC, as the booking
  // app's do since 2026-10-04 (KSA is UTC+3 all year); minutes past 1440 land on the next day.
  const utc = (min: number) => new Date(Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8), 0, min - 180)).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const esc = (v: string) => v.replace(/[\\,;]/g, (x) => `\\${x}`).replace(/\n/g, "\\n");
  const stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const words = icsWords(s, say);
  // the breakfast spot told later: the entry says when; a held ride without its meeting point has no place rather than the circuit
  const told = spotHeld(s, now.getTime()) && !s.bfOff ? `\n\n${say.revealSpotsAt(revealWhen(s.revealAt, say.locale, riyadhClock(now).slice(0, 10), { today: say.today, tomorrow: say.tomorrow }))}` : "";
  const noPlace = meetHeld(s, now.getTime());
  const pin = !noPlace && booking.pin && /^-?[\d.]+,-?[\d.]+$/.test(booking.pin) ? booking.pin : null, where = place || say.venueCircuit;
  const bid = (booking.id ?? "").replace(/[^\w-]/g, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MicroMobility//Bookings//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${bid ? `booking-${bid}` : `session-${s.id.replace(/[^\w-]/g, "")}`}@micromobility.sa`, `SEQUENCE:${Math.floor(now.getTime() / 1000)}`, `DTSTAMP:${stamp}`,
    ...(win ? [`DTSTART:${utc(sMin)}`, `DTEND:${utc(eMin)}`] : [`DTSTART;VALUE=DATE:${date}`, `DTEND;VALUE=DATE:${dayAfter}`]),
    `SUMMARY:${esc(summary)}`, ...(noPlace ? [] : [`LOCATION:${esc(where)}`]),
    ...(pin ? [`GEO:${pin.replace(",", ";")}`, `X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-APPLE-RADIUS=100;X-TITLE="${where.replace(/["\r\n]/g, " ")}":geo:${pin}`] : []),
    `DESCRIPTION:${esc([words.desc, ...(booking.more ?? [])].filter(Boolean).join("\n") + told)}`,
    ...(booking.url && /^https:\/\//i.test(booking.url) ? [`URL:${booking.url}`] : []),
    // `alarms`: the caller's own reminders, minutes before the start (EF15, 2026-11-18); absent, the owner's pick 26 (icsAlarms)
    ...(!win ? (s.stay ? ["-PT4H"] : []) : booking.alarms?.length
      ? booking.alarms.filter((m) => Number.isInteger(m) && m > 0 && m <= 10080).slice(0, 3).map((m) => `-PT${m % 60 ? `${m}M` : `${m / 60}H`}`)
      : icsAlarms(s.date, sMin, now.getTime()))
      .flatMap((x) => ["BEGIN:VALARM", `TRIGGER:${x}`, "ACTION:DISPLAY", `DESCRIPTION:${esc(booking.alarm || words.alarm)}`, "END:VALARM"]),
    "END:VEVENT", "END:VCALENDAR",
  ].map(icsFold).join("\r\n");
}

// ── My Bookings under the rebuilt Experiences (the owner's picks of 2026-12-01: XA02-B, XF15, XF09) ──
// Plain rules, drawn only while the switch is on (lib/xp/switch.ts); the page and the card are
// app/[locale]/bookings/page.tsx, components/booking/TicketCard.tsx and TicketFold.tsx.

/** Whole days from `today` to `date`, both Riyadh days (YYYY-MM-DD): 0 today, 1 tomorrow, below 0 for a day gone; null
 *  when either cannot be read. */
export function daysUntil(date: string, today: string): number | null {
  const ok = /^\d{4}-\d{2}-\d{2}$/;
  if (!ok.test(date) || !ok.test(today)) return null;
  const d = Date.parse(`${date}T00:00:00Z`), t = Date.parse(`${today}T00:00:00Z`);
  return Number.isFinite(d) && Number.isFinite(t) ? Math.round((d - t) / 86400e3) : null;
}

/** What is said beside an upcoming booking's date (XF15): Today, Tomorrow, or in how many days from two on. Null for a
 *  day gone (a rider still on the bike from last night) or a date that cannot be read. */
export type Soon = { key: "today" } | { key: "tomorrow" } | { key: "days"; n: number };
export function soonOf(date: string, today: string): Soon | null {
  const n = daysUntil(date, today);
  if (n === null || n < 0) return null;
  return n === 0 ? { key: "today" } : n === 1 ? { key: "tomorrow" } : { key: "days", n };
}

/** A short day for a button, "Sat 12 Dec": weekday, day and month in the page's language (en-GB for English, never
 *  a month-first form), Latin digits. A date that cannot be read is given as stored. */
export function fmtDayShort(iso: string, locale: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { ...o, timeZone: "UTC" }).format(d);
  return locale === "en" ? `${f({ weekday: "short" })} ${f({ day: "numeric", month: "short" })}` : dayText(f({ weekday: "short", day: "numeric", month: "short" }), locale);
}

/** Which of the tickets ahead are drawn whole (XA02-B): the soonest one, and every one for today (or still running from
 *  last night); each later one is a row that opens its ticket. `ahead` is the tickets soonest first, as the page orders
 *  them (day, then time). */
export function wholeTickets(ahead: readonly { key: string; date: string }[], today: string): Set<string> {
  return new Set(ahead.filter((x, i) => i === 0 || x.date <= today).map((x) => x.key));
}

/** The time a row says for a booking ahead (XA02-B): when to be there on a ride that gathers, a lone time once, else the
 *  start and the end; "" when the session has none. */
export function rowTime(s: Pick<TicketSession, "times" | "gathers"> | undefined, clock: (hhmm: string) => string): string {
  if (!s?.times) return "";
  return s.gathers || oneTime(s.times) ? clock(s.times[0]) : clockSpan(clock(s.times[0]), clock(s.times[1]));
}

/** The kind a session's id carries (the booking app's _sessIdSuffix: '<date>-kt' the KAUST Triathlon, '-pw' a Petromin
 *  night, '-tw' the workshop, '-nd' the National Day ride, '-ev' an event, '-rh' Run for Her, '-vl' Victory Lap, '-ah'
 *  Arena Heros, '-df' the DEFE 5KM Run, '-bd' the Blood Donation event, '-yg' yoga, '-fh' the Farm House Night, '-tp' the
 *  Tee Painting Workshop, '-wc' the Wednesday Community Ride, '-fr' the Friday Ride, '-ty' the Triathlon Youth Session, '-rm' the Riyadh Marathon Build Up Race, '-tr' a test ride, '-al' the AlUla Trail Race Trip), or null: a circuit night, a Saturday ride and a pool
 *  session carry none, and only the session itself tells them apart. */
const ID_KIND: Record<string, RideKind> = { kt: "ktri", pw: "petromin", tw: "workshop", nd: "snd96", ev: "event", rh: "runher", vl: "vlap", ah: "arena", df: "defe5k", rm: "rm10k", bd: "blood", yg: "yoga", fh: "farm", tp: "paint", wc: "wed", fr: "fri", ty: "tyouth", t1: "t100r", kb: "ktbus", kv: "ktbus", tr: "testride", al: "alula" };
const ID_MARK = /^\d{4}-\d\d-\d\d-([a-z][a-z0-9])(?:-|$)/; // a letter then a letter or a digit: '-t1' the Saudi Arabia T100 race
export function kindById(sessionId: string | null | undefined): RideKind | null {
  return ID_KIND[ID_MARK.exec(sessionId ?? "")?.[1] ?? ""] ?? null;
}
/** The kinds whose ids carry no mark of their own. */
const UNMARKED: ReadonlySet<RideKind> = new Set<RideKind>(["jcc", "saturday", "swim"]);

/** The account's own running count on a kind (XF09): `n` is which of its finished sessions of that kind this one was
 *  (1 the first), counted from the account's own rows alone, a night with several riders once. Null when the count
 *  cannot be told for sure: an earlier finished session's kind is not known (it was not read, and its id carries no
 *  mark), so it may or may not be of this kind; nothing is said then rather than a number too low. */
export type OwnCount = { kind: RideKind; date: string; n: number | null };
/** For the latest finished session of each kind, its place in the account's own count (by session id). `rows` are
 *  my_bookings' rows; a finished session is one with a row done on a day up to `today` (Riyadh). `kindOf` tells a
 *  session's kind when the page has read it; an id's own mark (kindById) answers for the rest. */
export function ownCounts(rows: Row[], today: string, kindOf: (sessionId: string) => RideKind | null | undefined): Map<string, OwnCount> {
  const done = new Map<string, string>();
  for (const r of rows.map(ticketRow)) if (r && r.status === "done" && r.date <= today && !done.has(r.sessionId)) done.set(r.sessionId, r.date);
  const order = [...done].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
  const seen = new Map<RideKind, number>();
  const latest = new Map<RideKind, { id: string; date: string; n: number | null }>();
  let unknown = false; // a finished session so far whose kind nobody can tell: it may be any of the unmarked kinds
  for (const [id, date] of order) {
    const kind = kindOf(id) ?? kindById(id);
    if (!kind) { if (!ID_MARK.test(id)) unknown = true; continue; }
    const n = (seen.get(kind) ?? 0) + 1;
    seen.set(kind, n);
    latest.set(kind, { id, date, n: unknown && UNMARKED.has(kind) ? null : n });
  }
  return new Map([...latest].map(([kind, x]) => [x.id, { kind, date: x.date, n: x.n }]));
}

/** What a finished session is called in its count (XF09): the Saturday ride, the Wednesday ride and the circuit's
 *  evening by name, any other ride on a bike a ride, and every kind without a bike a session (never a cycling word
 *  there: the owner, 2026-10-18). */
export type CountNoun = "sat" | "wed" | "jcc" | "ride" | "session";
export function countNoun(kind: RideKind): CountNoun {
  return kind === "saturday" ? "sat" : kind === "wed" ? "wed" : kind === "jcc" ? "jcc" : kind === "petromin" || kind === "snd96" || kind === "fri" || kind === "tyouth" || kind === "testride" ? "ride" : "session";
}
