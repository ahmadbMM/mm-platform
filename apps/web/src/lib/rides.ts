import { type BringKey, bringOf, OFF_REASONS, type OffReason, placeIdOf, type Privacy, privacyOf } from "./ticket-plus-read";
import { newRouteOf } from "./new-route";
import { edgeStore, memo, resetMemo } from "./memo";
import { riyadhClock } from "./workshop-days";
import { priceRows, type PriceRow } from "./biz";
import { sessionGender, type SessionGender } from "./session-gender";
import { rideGroupKm } from "./kind-theme";
import { friGroupKm } from "./fri";
import { lvlSlotsOf } from "./level";
import { isOneRide, kmAllOf, moreOf, type More } from "./more";
import { igOf } from "./instagram";
import { wedMeetUrl } from "./wed";
import { stayOf, type Stay } from "./alula";
import { ktbOneEntry, ktbTimes, ktbVehOf, type KtbVeh } from "./ktbus";
import { loadSiteContent } from "./site";
import { isT100Row, t100On, withoutT100, withoutT100Rows } from "./t100";
import type { Rpcs } from "./rpc-names";
import { publicKeyHeaders } from "./public-key";
import { vlKamin } from "./vlap";
import { lastTime, oneTime } from "./last-time";
import { clockSpan } from "./clock";

// The rides a visitor can book, read from the booking system itself: the bike prices
// (ride_prices) and the sessions still ahead (sessions). Both are tables the booking app reads
// with the same public key, and the sessions read sees exactly what list_sessions shows a
// visitor who is not signed in (sessions with no required tag). Only the few columns this site
// shows are asked for - the booking app's full list is ~47 KB, this is ~1.5 KB - and the answer
// is kept for a minute per Worker instance; a failed read keeps the last good copy.
//
// The rules below mirror the booking app (app.src.html) and the database, never guess:
//   kind     _rideKind: snd96 first, anything not 'community' is a circuit night (jcc), then
//            petromin / swim / workshop / event / runher / vlap / defe5k / arena / blood / yoga / farm / ktri / paint / wed, and
//            every other community row is the Saturday ride.
//   members  _community_booking_gate: event_kind 'community' without open_to_all is booked only
//            by members (the Saturday tag, the Club).
//   free     _isFreeRide: a community ride (not snd96) that is not a paid ride.
//   gather   _gathersTime: the Saturday ride, the National Day ride, Run for Her, Victory Lap, the Farm House Night and
//            the Wednesday Community Ride store "gather - start" (the farm night's arrival, then dinner), the others
//            "start - end".
//   event    a ticketed event (ride_kind 'event', 2026-09-28): seats instead of bikes, its own
//            price per seat (sessions.price; _fare_now charges it instead of a bike fare), open to
//            everyone or to members (open_to_all), a description, no approval, no queue numbers.
//   runher   Run for Her (ride_kind 'runher', 2026-10-05): a running event, not a ride - members
//            only, free, no bikes and no breakfast, one place per account, first come first served
//            to its places (80) and then the waitlist; nobody approves it. It meets at the Jeddah
//            Yacht Club (sessions.location 'JYC', the meeting point in meet_url), and each runner
//            picks 3 or 5 km (queue_entries.run_km).
//   vlap     Victory Lap by Fitness Empire (ride_kind 'vlap', 2026-10-17; lib/vlap.ts): a hybrid fitness
//            race at the circuit run by Kamin Sports - booked by Community members and Victory Lap tag
//            holders, its card shown to everyone; no bikes, no breakfast; doors then the first heat
//            ("16:30 - 17:15", read as gathering - start); a paid ride at the session's own price per
//            athlete (sessions.price, 150 SAR VAT included), which only those who may book it are told.
//   defe5k   The DEFE 5KM Run (ride_kind 'defe5k', 2026-10-18): Defe's breast-cancer awareness 5 km race at
//            the circuit, a date inside the community rides (MicroMobility Experiences), not a card of its
//            own - members only, free, no bikes and no breakfast, one place per account, everyone runs
//            5 km (queue_entries.run_km, set by the database); one start time ("19:00"), no gathering.
//   rm10k    The Riyadh Marathon Build Up Race (ride_kind 'rm10k', 2026-12-24; lib/rm10k.ts): the DEFE run's sibling, a
//            10 km race at Jeddah Promenade, a date inside MicroMobility Experiences shown to community members alone -
//            members only, free, no bikes, one place per account, featured as made; it gathers ("05:30 - 06:00") and has
//            a breakfast stop held until staff show it (reveal_at 'infinity', read as no time); booked in the booking app.
//   arena    Arena Heros Hybrid Race (ride_kind 'arena', 2026-10-28; lib/arena.ts): a hybrid fitness race at Gymnation,
//            Tahlia Street, for Community members alone (the members' check, not Victory Lap's); teams of 2 women or
//            2 men, each partner booking their own place; no bikes, no breakfast; a window ("06:00 - 20:00", with a
//            prayer break), never a gathering; a paid ride at the session's own price per athlete (sessions.price,
//            140 SAR, medals included), which only members are told; a card of its own while it has a date.
//   blood    The Blood Donation event (ride_kind 'blood', 2026-11-03; lib/blood.ts): at the circuit, open to everyone,
//            free, no bikes, one place per account, a window, no price anywhere; a card of its own while it has a date,
//            and nothing names it before that (its words are the server's, content/blood-words.ts).
//   yoga     Yoga (ride_kind 'yoga', 2026-11-12; lib/yoga.ts): Hatha Yoga for Cyclists with Jassim Alsaady, a date inside
//            MicroMobility Experiences (the community card), never a card of its own - members only, free, one place per
//            account, first come first served to its places and then the waitlist; no bike, no breakfast, no gathering:
//            a start and an end ("16:00 - 17:30"), like the pool; at the place staff named (sessions.location, SILKDEER)
//            with its map (meet_url).
//   farm     Farm House Night (ride_kind 'farm', 2026-11-13; lib/farm.ts): Nawar Farm House Night at Little Farmhouse,
//            Dhahban, a date inside MicroMobility Experiences (the community card), never a card of its own, and shown to a
//            signed-in community member alone (farmForMembers: "not to public") - members only, free, staff approve every place as on the Saturday ride (needs_approval, hide_queue), and a member
//            books themselves and up to four family members on one booking in the booking app; no bike, no breakfast;
//            it gathers: "16:30 - 20:30" is the arrival, then dinner; at the place staff named (sessions.location) with
//            its map (meet_url).
//   ktri     The KAUST Triathlon (ride_kind 'ktri', 2026-11-22; lib/ktri.ts): Coastline Recreation's race at KAUST Urban
//            Beach, a date inside MicroMobility Experiences (the community card), never a card of its own - featured and
//            shown to every visitor; community members book a free place in the MicroMobility group (one each, no
//            approval) and anyone else is sent to the race's registration website; no bike, no breakfast, no gathering:
//            "06:00 - 11:00", reported for at 6 AM.
//   paint    The Tee Painting Workshop (ride_kind 'paint', 2026-11-23; lib/paint.ts): drawing and colouring on MicroMobility
//            T-shirts at Red Mug Caffe, a date inside MicroMobility Experiences (the community card), never a card of its
//            own - featured as made, members only, one place per account, first come first served to its places and then
//            the waitlist, no approval; no bike, no breakfast, no gathering: a start and an end ("15:00 - 18:00"), like
//            yoga; a paid ride at the session's own price per person (sessions.price, 130 SAR), said with no way to pay.
//   wed      The Wednesday Community Ride (ride_kind 'wed', 2026-11-25; lib/wed.ts): an evening bike ride from the Saturday
//            ride's start point, a date inside MicroMobility Experiences (the community card), never a card of its own and
//            not featured as made; members only and shown to them alone (farmForMembers), first come first served with no
//            approval, one place per member; a paid ride at the standard fare of the bike type picked, paid at the desk,
//            the rider's own bike free; it gathers ("18:30 - 19:00": the meeting, then the start); no ride groups,
//            distance or route, and no places-left count.
//   ktbus    KAUST Triathlon Transport (ride_kind 'ktbus', 2026-12-02; lib/ktbus.ts): the bus and the bike van to the KAUST
//            Triathlon and back, a date inside MicroMobility Experiences (the community card), featured as made, members
//            only and shown to them alone, one place per account, no approval and no place limit said; a gathering time
//            announced later (no _time: "To be announced"), at the Saturday ride's start point; priced by the option
//            booked (bus 100, van 50, both 135 SAR), paid by bank transfer and a picture staff confirm.
//   fri      The Friday Ride (ride_kind 'fri', 2026-12-06; lib/fri.ts): a date inside MicroMobility Experiences, never
//            featured as made; since 2026-12-10 shown to every visitor and booked by the Friday Ride tag's holders alone
//            (member or not; the database's FRI_TAG, fri_holder), on their own bikes, free, over its distance (km).
//   tyouth   The Triathlon Youth Session (ride_kind 'tyouth', 2026-12-14; lib/tyouth.ts): a hidden session for the Saudi
//            Triathlon Federation's national team, saved with required_tag_id 'tag_tri_nt' and open_to_all true. Shown only
//            to a signed-in holder of that tag (member or not): the public read never holds one (list_sessions and the
//            table's RLS give a gated row to holders and staff alone), it comes from the account's own read (taggedRides),
//            and a tyouth row the public read does give is dropped. A bike ride at the JCC fares, all free (100% off).
//   t100r    The Saudi Arabia T100 race registration (ride_kind 't100r', 2026-12-09; lib/t100.ts): the KAUST Triathlon's
//            sibling, a date inside MicroMobility Experiences every visitor sees, registered in the booking app by a
//            community member or a T100 tag holder. Hidden until staff switch it on (site_content 't100.on'): while that
//            is not true every sessions read drops its rows (sessionRows), and loadRides a copy it already keeps.
//   alula    The AlUla Trail Race Trip (ride_kind 'alula', 2026-12-28; lib/alula.ts): two nights in villas at AlUla for the
//            AlUla Trail Race, a date inside MicroMobility Experiences shown to community members alone, featured as made;
//            members only, one place per account, staff approve every place and it is then paid by bank transfer at the
//            session's own price per person; the men's villas and the women's villas are two sessions (gender_only); no
//            bike, no gathering and no time of day: a stay, its check-in (session_date) and its check-out (bike_slots._out,
//            else two nights later); booked in the booking app.
//   testride A test ride of a shop bike (ride_kind 'testride', the booking app's EF23, 2026-11-18; here since 2026-12-25,
//            before which it read as a Saturday ride): anyone's, free, with a bike, no gathering, breakfast or approval. It
//            is listed nowhere (UNLISTED_KINDS) and booked from its own link in the booking app; a rider's ticket names it.
//   featured _featured (2026-11-13): a date inside MicroMobility Experiences (the Saturday ride, a Petromin night, the
//            pool, the DEFE 5KM Run, yoga, the Farm House Night) that staff switched on (bike_slots._feat, beside _time:
//            no column); with no _feat the kind answers (yoga, the DEFE 5KM Run and the Farm House Night are featured as
//            made), and _feat 0 switches one off.
//   fbk      _sessFb (2026-11-13): Full, no waitlist. A session staff closed (status 'closed', which the database refuses
//            to book) with bike_slots._fbk, beside _time: no column. Riders still see it, said Fully booked, so nobody
//            takes it for called off; never a night called off (cancelled_at), a draft, or one waiting on its timer
//            (opens_at). A closed session without the mark stays out of every list, as before.

export type RideKind = "jcc" | "saturday" | "swim" | "workshop" | "petromin" | "snd96" | "event" | "runher" | "vlap" | "defe5k" | "rm10k" | "arena" | "blood" | "yoga" | "farm" | "ktri" | "paint" | "wed" | "ktbus" | "fri" | "t100r" | "tyouth" | "testride" | "alula";
/** A ride_prices row: the fare, and (lib/biz.ts faresOf) the highest fare quoted and the employees' fare when the database has them. */
export type RidePrice = PriceRow;
export type RideSession = {
  id: string;
  date: string; // YYYY-MM-DD, Riyadh
  /** Full with its waitlist open (status 'full'): it is booked onto the waitlist. */
  full: boolean;
  /** Full, no waitlist (the booking app's _sessFb, 2026-11-13; fbkOf): staff closed it as fully booked, and riders still
   *  see it, said Fully booked, with no way to book it or join a waitlist. Never `full` too. toSession always sets it; a
   *  copy kept at the edge from before has none, and held no such session. */
  fbk?: boolean;
  /** Few spots left (the booking app's _sessFew, 2026-11-15; fewOf): staff said so on the session, so its cards and its
   *  Details say "Few spots left", on a ride staff approve too. Set on an open date alone; absent otherwise. Since
   *  2026-11-18 also set by withPlacesLeft once the places left reach `fewAt`. */
  few?: true;
  /** The places left at which Few spots left turns itself on (the booking app's _fewAtOf, bike_slots._fewAt, the staff
   *  Bookings round of 2026-11-18): a whole number 1-999, on an open date whose switch is off; absent otherwise. */
  fewAt?: number;
  /** A ride staff approve: its own places (sessions.spots, the booking app's spotsLeft cap before capacity). Only a read
   *  that asks for it has it (SESSION_COLS_SPOTS). */
  spots?: number | null;
  /** The add-ons the session sells (sessions.addons, inventory ids; the booking wizard's review, lib/booking.ts). Only a read
   *  that asks for it has it (SESSION_COLS_ADDONS). */
  addons?: string[];
  /** The waitlist's cap in riders (bike_slots._wl, the booking app's waitlistCap), null for none. */
  wlCap?: number | null;
  /** Hybrid, Mountain and Road are all full (mainTypesFull): the date says Waitlist, though another type may be free. Set by
   *  withPlacesLeft; absent otherwise. Never `full`: the date is booked as an open one, each full type its own waitlist. */
  wait?: true;
  /** Each bike type's own places where staff cap them (bike_slots by type, the booking app's _n6rTypePlaces; the database's
   *  _type_full_guard), and the bikes of each type out of service (out_bikes by type): the booking steps say a type Full
   *  once its places are taken. Absent where nothing is capped by type. */
  typePlaces?: Record<string, number>;
  outBy?: Record<string, number>;
  /** Members book first (sessions.public_at, rentals 20261118210800; lib/members-first.ts): until this time (ISO) only
   *  Community members may book it. Only a read that asks for it has it (SESSION_COLS_PUBLIC_AT), and only when set; a
   *  copy kept at the edge from before has none, and reads as open to everyone. */
  publicAt?: string;
  title: string | null;
  /** The session's name in Arabic (sessions.title_ar, rentals 20261113170000; the owner's pick on the booking app's
   *  theming page, 2026-11-13): an Arabic page names the session by it (sessionName). Trimmed, at most 60 characters,
   *  null when blank. Only a read that asks for it has it (SESSION_COLS_TITLE_AR); a copy kept at the edge from before
   *  has none, and reads as none. */
  titleAr?: string | null;
  kind: RideKind;
  members: boolean;
  free: boolean;
  /** [first, second] times as written by staff: start-end, or gather-start when `gather`. */
  times: [string, string] | null;
  /** The AlUla Trail Race Trip's stay (lib/alula.ts): its check-in and its check-out, said wherever a time of day would be.
   *  On that kind alone, whose `times` are always null. */
  stay?: Stay;
  gather: boolean;
  /** No Road Carbon bike on this ride: the booking app's _noCarbon, community rides except
   *  Petromin and the KAUST Triathlon (2026-11-25). */
  noCarbon: boolean;
  /** What the session is, as staff described it (an event's blurb); null when none. */
  description: string | null;
  /** An event's price per seat in SAR (and Victory Lap's and Arena Heros' per athlete, said only to those
   *  who may book it), null on a free event and on every other kind. */
  price: number | null;
  /** An event's seats (sessions.capacity); null on every other kind. */
  seats: number | null;
  /** The route the ride follows: an item's slug on the Routes page (sessions.route_slug), or null. */
  routeSlug: string | null;
  /** When bikes go out ("20:15"): the booking app's sessionCollectTime; null on a ride without
   *  bikes or one that gathers (the gathering is the moment to turn up). */
  collect: string | null;
  /** Places left (the booking app's spotsLeft on a ride nobody approves): capacity (12 when
   *  unset) less the bookings holding one; null when not counted (a ride staff approve, a full
   *  one, one further out, or a count that failed). The cards say it at 3 or fewer. */
  left?: number | null;
  /** Bikes out of service on the session (sessions.out_bikes, rentals 20261107111000; the booking app's _n6rOutN): each
   *  takes a place off the capacity, as the database's _out_bikes_guard waitlists a rider past capacity less these.
   *  Only a read that asks for it has it (SESSION_COLS_OUT); a copy kept at the edge from before has none, and reads as 0. */
  out?: number;
  /** A community ride staff approve (needs_approval not false): no places-left count. */
  approval?: boolean;
  /** Its rider list is out (sessions.hide_queue false, the booking app's _commPublished; never the National Day ride):
   *  until then a rider who holds a place on a ride staff approve is told Reserved, never a verdict (lib/held.ts). Only
   *  a read that asks for it has it (SESSION_COLS_PUBLISHED); a copy kept at the edge from before has none, and reads
   *  as not out. */
  published?: boolean;
  capacity?: number | null;
  /** Where the session is (sessions.location): "JCC" or nothing for the circuit, "JYC" for the
   *  Jeddah Yacht Club, else a place as staff wrote it; and its meeting point's map link
   *  (sessions.meet_url, https only). Only a read that asks for them has them (SESSION_COLS_PLACE):
   *  a session read without them has neither, and reads as on the circuit. */
  location?: string | null;
  meetUrl?: string | null;
  /** The breakfast stop staff set on the session, or the venue whose booking was confirmed
   *  (sessions.breakfast_name), and its Arabic name (breakfast_name_ar, which a venue booking through
   *  the vendor portal gives; rentals migration 20261004130000): trimmed, at most 80 characters, null
   *  when blank. Only a read that asks for them has them (SESSION_COLS_BREAKFAST), as with the place;
   *  Experiences names the stop on the Saturday ride and Run for Her alone (lib/event-info.ts infoBreakfast). */
  breakfast?: string | null;
  breakfastAr?: string | null;
  /** When riders are told where the Saturday ride meets and has breakfast (sessions.reveal_at, ISO; the
   *  owner, 2026-10-06; rentals migration 20261006150000): until then list_sessions gives the session
   *  with its place, route and breakfast stop blank (lib/tickets.ts spotHeld). Null when nothing is held
   *  back; only a read that asks for it has it (SESSION_COLS_REVEAL). */
  revealAt?: string | null;
  /** Victory Lap's settings (sessions.vl: the races and divisions open, how to pay; lib/vlap.ts), the
   *  raw value; only a read that asks for it has it (SESSION_COLS_VL), and only on Victory Lap and on Arena
   *  Heros, whose settings have the same shape (lib/arena.ts). */
  vl?: unknown;
  /** Men only ('male'), women only ('female') or mixed (null): sessions.gender_only (the owner, 2026-10-27; rentals
   *  20261027150000; lib/session-gender.ts). toSession always sets it, null when the read did not ask for it
   *  (SESSION_COLS_GENDER); a copy kept at the edge from before has none, and reads as mixed. */
  gender?: SessionGender | null;
  /** The bike types staff closed on this session: sessions.closed_types (the owner, 2026-11-03; rentals 20261103210000).
   *  Riders cannot book them, so they are not priced (bike-kinds.ts typeOffered). toSession always sets it, empty when
   *  the read did not ask for it (SESSION_COLS_CLOSED); a copy kept at the edge from before has none, and reads as open. */
  closedTypes?: string[];
  /** The ride asks each rider's T-shirt size (sessions.ask_shirt, rentals 20261218160000; lib/shirt.ts): its booking asks
   *  it, required. Set only when it does; a read without the column (SESSION_COLS_SHIRT) asks nothing. */
  askShirt?: true;
  /** Featured (the booking app's _featured, 2026-11-13; featuredOf): Experiences lists it first among its event's dates,
   *  under "Featured", and gives it a card above the event cards. toSession always sets it; a copy kept at the edge from
   *  before has none, and reads as not featured. */
  featured?: boolean;
  /** The breakfast spot is for community members only (bike_slots._bfm; the booking app's _bfMem, 2026-11-13; bfMembersOf):
   *  a visitor who is not a member is told nothing of it. Set only when it is. */
  bfMembers?: boolean;
  /** The Saturday ride's two groups' distances in km (bike_slots._km, the usual 20 and 40 when unset; lib/kind-theme.ts
   *  rideGroupKm): its Details draw the two routes with them. Only on the Saturday ride. */
  groupKm?: { beg: number; int: number };
  /** staging: a test ride on a shop bike (sessions.ride_kind 'testride'; the Experiences build of 2026-11-18, EF23), listed by
   *  staging's older Experiences list only while staff switch it on. Set only when it is one. */
  testRide?: true;
  /** A Saturday ride on a new route (bike_slots._nrt, the owner, 2026-12-25; lib/new-route.ts newRouteOf): the date says so,
   *  and nothing on it names the usual turns. Set only when staff ticked it. */
  newRoute?: true;
  /** The Friday Ride's two options' distances in km (bike_slots._km {f60, f80}, 60 and 80 as made; lib/fri.ts friGroupKm,
   *  2026-12-20). Only on the Friday Ride. */
  friGroupKm?: { f60: number; f80: number };
  /** Who it suits (bike_slots._lvl and _lvlh, the booking app's _lvl*, 2026-12-21; lib/level.ts lvlView reads it): the two
   *  keys as stored, set only when the session carries a level. */
  lvl?: { _lvl: unknown; _lvlh?: number; _one?: number };
  /** A Friday Ride date that is one ride, no options to pick (bike_slots._one, lib/more.ts isOneRide, 2026-12-21): booked
   *  with no ride group, over its one distance (kmAll). Only on the Friday Ride. */
  one?: true;
  /** The one distance staff gave the ride in km (bike_slots._km.all, lib/more.ts kmAllOf): said in its Details on a ride
   *  without groups. Set only when given. */
  kmAll?: number;
  /** More about it (bike_slots._more, lib/more.ts, 2026-12-21): the elevation gain, the ride time, what to bring, the
   *  meeting point's note and what is important, cleaned; set only when the session carries any. */
  more?: More;
  /** The venue's Instagram handle (bike_slots._ig, the booking app's _sessIg, 2026-11-13; lib/instagram.ts igOf): a row on
   *  its Details and a link on its ticket. Set only when the session carries one Instagram allows. */
  ig?: string;
  /** Who leads this date (bike_slots._host, beside _feat and _few: no column; the Experiences rebuild's XF11, 2026-12-01;
   *  hostOf): the name as staff wrote it, said "with <name>" on its row and page. Set only when the session carries one;
   *  a kind's usual host is the Website editor's (content/pages/xp.ts). */
  host?: string;
  /** Since 2026-12-25 (the owner's picks 28, 50, 60; lib/ticket-plus-read.ts): the place staff wrote up, by its id
   *  (bike_slots._pl), what they ticked to bring for this date (_more.br; empty: nothing), and what they say of a men's or
   *  women's date (_pt). Each set only when the session carries it. */
  placeId?: string;
  bring?: BringKey[];
  privacy?: Privacy;
  /** A Petromin night's invitation into the circuit, a picture staff upload for the night (bike_slots._inv, the booking
   *  app's _pmInvImg, 2026-10-23; inviteOf): shown before the night is booked and on its ticket, to show at the gate. */
  invite?: string;
  /** KAUST Triathlon Transport's vehicle (bike_slots._veh, 2026-12-02 evening: the bus and the van are two sessions;
   *  lib/ktbus.ts). Set on a ktbus session alone. */
  veh?: KtbVeh;
};
/** A session from today on that no list shows (closed, called off, a draft): only what numbers a day's addresses. */
export type RideOther = Pick<RideSession, "id" | "kind" | "date" | "times"> & {
  /** One staff called off after it was out (cancelled_at; never a draft or one waiting on its timer), as it was: its own
   *  address tells search engines so (lib/xp/kind-meta.ts xpCancelledLd). Never listed, never booked. */
  off?: RideSession;
  /** Why, when staff gave a reason riders are told (sessions.off_reason; "other" says nothing). */
  why?: OffReason;
};
/** `others`: the sessions ahead that are not listed, so a date's address (/experiences/<kind>/<date>-2) keeps its number
 *  when staff close or call off an earlier session of that kind and day (lib/xp/session.ts xpDateSlugs). */
export type RideData = { prices: RidePrice[]; sessions: RideSession[]; others?: RideOther[] };

type Row = {
  id?: unknown; session_date?: unknown; status?: unknown; title?: unknown; title_ar?: unknown; ride_kind?: unknown;
  event_kind?: unknown; bike_slots?: unknown; open_to_all?: unknown; paid_ride?: unknown;
  description?: unknown; price?: unknown; capacity?: unknown; route_slug?: unknown; needs_approval?: unknown;
  spots?: unknown; addons?: unknown; location?: unknown; meet_url?: unknown; breakfast_name?: unknown; breakfast_name_ar?: unknown; reveal_at?: unknown; vl?: unknown;
  gender_only?: unknown; closed_types?: unknown; ask_shirt?: unknown;
  out_bikes?: unknown; svc_out?: unknown; hide_queue?: unknown;
  cancelled_at?: unknown; draft?: unknown; opens_at?: unknown; public_at?: unknown; ride_status?: unknown; off_reason?: unknown;
};

export function rideKind(r: Row): RideKind {
  const k = r.ride_kind;
  if (k === "snd96") return "snd96";
  if (r.event_kind !== "community") return "jcc";
  // a kind this list does not know reads as the Saturday ride, as the booking app's _rideKind does: every kind
  // the booking app makes is named here (Arena Heros since 2026-10-28, which read as a Saturday ride before; yoga since
  // 2026-11-12; the Farm House Night since 2026-11-13; the KAUST Triathlon since 2026-11-22; the Tee Painting Workshop since 2026-11-23;
  // the Wednesday Community Ride since 2026-11-25; a test ride of a shop bike since 2026-12-25, which read as a Saturday ride)
  return k === "petromin" || k === "swim" || k === "workshop" || k === "event" || k === "runher" || k === "vlap" || k === "defe5k" || k === "rm10k" || k === "arena" || k === "blood" || k === "yoga" || k === "farm" || k === "ktri" || k === "paint" || k === "wed" || k === "ktbus" || k === "fri" || k === "t100r" || k === "tyouth" || k === "testride" || k === "alula" ? k : "saturday";
}

/** A route's slug as the Routes page writes one (content/pages/routes.ts): lower-case letters,
 *  digits and single hyphens. Anything else reads as no route. */
export const ROUTE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const routeSlugOf = (v: unknown): string | null => (typeof v === "string" && v.length <= 60 && ROUTE_SLUG.test(v) ? v : null);

const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null;

/** "21:00 - 23:00" from the session's settings (stored as JSON text, or an object). A session with one
 *  time only (the DEFE 5KM Run's "19:00", 2026-10-18: the booking app's sessionTime says "7 PM") gives that
 *  time twice: oneTime tells it apart, and a page says it once. */
export function slotTimes(slots: unknown): [string, string] | null {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { return null; }
  }
  const t = o && typeof o === "object" ? (o as Record<string, unknown>)._time : null;
  const m = typeof t === "string" ? /^\s*(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\s*$/.exec(t) : null;
  if (m) return [m[1].padStart(5, "0"), m[2].padStart(5, "0")];
  const one = typeof t === "string" ? /^\s*(\d{1,2}:\d{2})\s*$/.exec(t) : null;
  return one ? [one[1].padStart(5, "0"), one[1].padStart(5, "0")] : null;
}

/** The kinds of date staff can feature (the booking app's _featOk). Until 2026-12-01 only a date inside MicroMobility
 *  Experiences could be (its _evMatch(s, 'community'): the first nine here; the Wednesday Community Ride, 2026-11-25, on
 *  staff's switch alone). The owner's pick XF12 of that day adds the rest, each on staff's switch alone (bike_slots._feat
 *  1, never as made): a circuit night, and the kinds with a card of their own - the T100 day, a ticketed event, Run for
 *  Her, Victory Lap, Arena Heros, the Blood Donation event, the National Day ride. So every kind can be now. */
export const FEATURE_OK: readonly RideKind[] = ["saturday", "petromin", "swim", "defe5k", "rm10k", "yoga", "farm", "ktri", "paint", "wed", "jcc", "workshop", "event", "runher", "vlap", "arena", "blood", "snd96", "ktbus", "fri", "t100r", "tyouth", "alula"];
/** The special events, featured as they are made (the booking app's FEAT_KINDS; the Farm House Night since 2026-11-13, the
 *  KAUST Triathlon since 2026-11-22, the Tee Painting Workshop since 2026-11-23). Never the Wednesday Community Ride (the user,
 *  2026-11-25: "don't feature it"). */
export const FEATURED_KINDS: readonly RideKind[] = ["yoga", "defe5k", "rm10k", "farm", "ktri", "paint", "alula", "ktbus"];

/** Whether a date is featured (the booking app's _featured, 2026-11-13): one whose settings say so (bike_slots._feat,
 *  stored as JSON text or an object: staff's switch, 1 or 0); with no _feat at all its kind answers, so a special event
 *  (FEATURED_KINDS) is featured until staff switch it off (_feat 0) and any other kind is not until they switch it on. */
export function featuredOf(kind: RideKind, slots: unknown): boolean {
  if (!FEATURE_OK.includes(kind)) return false;
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  const f = o && typeof o === "object" ? (o as Record<string, unknown>)._feat : null;
  return f == null ? FEATURED_KINDS.includes(kind) : !!f;
}

/** Who sees the breakfast spot (the booking app's _bfMem / _bfOff; the owner, 2026-11-13: "add a switch on the breakfast spot
 *  to choose to show it to all booking cards or only members booking cards"): bike_slots._bfm 1, stored as JSON text or an
 *  object, is community members only. A visitor who is not a member reads no name, link or offer, and no "announced at" line;
 *  the meeting point and the route are as they were. It is what the page shows, not a secret: the row still carries it. */
export function bfMembersOf(slots: unknown): boolean {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  return !!o && typeof o === "object" && !!(o as Record<string, unknown>)._bfm;
}

/** Whether a row is Full, no waitlist (the booking app's _sessFb, 2026-11-13): closed, its settings marked (bike_slots._fbk,
 *  stored as JSON text or an object), not called off, not a draft and not waiting on its timer. Those three are told only by
 *  a read that asked for them (SESSION_COLS_FBK): a row without them is not taken for one, so a night called off is
 *  never shown as fully booked by a database that refused the columns. */
export function fbkOf(r: Row): boolean {
  if (r.status !== "closed" || !("cancelled_at" in r) || !("draft" in r) || !("opens_at" in r)) return false;
  if (r.cancelled_at != null || r.draft === true || r.opens_at != null) return false;
  let o: unknown = r.bike_slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  return !!o && typeof o === "object" && !!(o as Record<string, unknown>)._fbk;
}

/** Whether staff say a date has few spots left (the booking app's _sessFew; the user, 2026-11-15: "in the farmhouse session
 *  show everywhere that there are few spots remaining on the event card too"): open, its settings marked (bike_slots._few,
 *  stored as JSON text or an object). A full date says the waitlist instead, and one closed as full says Fully booked. */
export function fewOf(r: Row): boolean {
  if (r.status !== "open") return false;
  let o: unknown = r.bike_slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  return !!o && typeof o === "object" && !!(o as Record<string, unknown>)._few;
}

/** The places left at which staff want Few spots left said by itself (the booking app's _fewAtOf; the user's pick 4 of the
 *  staff Bookings round, 2026-11-18: "Automatic Few spots left. The switch turns itself on once places left drop to a
 *  number staff set"): bike_slots._fewAt, a whole number 1-999, else 0 (off). */
export function fewAtOf(slots: unknown): number {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  const n = o && typeof o === "object" ? Number((o as Record<string, unknown>)._fewAt) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 999 ? n : 0;
}

export { lastTime, oneTime };

/** A session's times as a page writes them: "gathering a · start b" on a ride that gathers, the start
 *  alone on a session with one time, else the window "a – b" ("a - b" in Arabic). `clock` writes a time in the page's clock. */
export function timesText(t: readonly [string, string] | null | undefined, gathers: boolean, clock: (hhmm: string) => string, w: { gather: string; start: string }): string {
  if (!t) return "";
  if (gathers && !oneTime(t)) return `${w.gather} ${clock(t[0])} · ${w.start} ${clock(t[1])}`;
  return oneTime(t) ? clock(t[0]) : clockSpan(clock(t[0]), clock(t[1]));
}

/** When bikes go out, as the booking app's sessionCollectTime: the session's own _collect, or 45
 *  minutes before the start (COLLECT_BEFORE_MIN). "HH:MM", or null without a time to go by. */
export function collectTime(slots: unknown): string | null {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  const c = o && typeof o === "object" ? (o as Record<string, unknown>)._collect : null;
  if (typeof c === "string" && /^\s*\d{1,2}:\d{2}\s*$/.test(c)) return c.trim().padStart(5, "0");
  const t = slotTimes(slots);
  if (!t) return null;
  const m = Math.max(0, Number(t[0].slice(0, 2)) * 60 + Number(t[0].slice(3)) - 45);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** The waitlist's own bike collection time, as staff set it on the session (the booking app's bike_slots._wlCollect,
 *  the owner 2026-11-10): "HH:MM", "" when staff emptied the box (no time of its own), or undefined when the session
 *  has none stored (wlCollectTime then takes a circuit night's default). */
export function wlCollectSlot(slots: unknown): string | undefined {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  if (!o || typeof o !== "object" || !Object.prototype.hasOwnProperty.call(o, "_wlCollect")) return undefined;
  const c = (o as Record<string, unknown>)._wlCollect;
  return typeof c === "string" && /^\s*\d{1,2}:\d{2}\s*$/.test(c) ? c.trim().padStart(5, "0") : "";
}

/** Where a row says the session is, as the ticket reads it (lib/tickets.ts ticketSession): only when
 *  the read asked for the columns (SESSION_COLS_PLACE), so a row without them gives neither field. */
function placeOf(r: Row): Pick<RideSession, "location" | "meetUrl"> {
  if (!("location" in r) && !("meet_url" in r)) return {};
  const meet = typeof r.meet_url === "string" ? r.meet_url.trim() : "";
  // the Wednesday Community Ride meets at the Saturday ride's start point when its row names no map (lib/wed.ts)
  return { location: typeof r.location === "string" && r.location.trim() ? r.location.trim() : null, meetUrl: wedMeetUrl(rideKind(r), /^https:\/\//i.test(meet) ? meet : null) };
}

/** Who leads a date, from its settings (bike_slots._host, stored as JSON text or an object): a name of 1 to 60 characters
 *  as staff wrote it, with no control characters, else null. */
export function hostOf(slots: unknown): string | null {
  const h = slotsOf(slots)._host;
  if (typeof h !== "string") return null;
  const name = h.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).trimEnd();
  return name || null;
}

/** A Petromin night's invitation picture (bike_slots._inv), when it is one the booking app's own rule takes
 *  (_pmInvImg: a public picture in the booking database's storage, named pminv-…), else null. */
export function inviteOf(slots: unknown): string | null {
  const u = slotsOf(slots)._inv;
  return typeof u === "string" && /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/photos\/p\/pminv-[A-Za-z0-9_-]{1,58}\.(jpg|jpeg|png|webp)$/.test(u) ? u : null;
}

const slotsOf = (slots: unknown): Record<string, unknown> => {
  let o: unknown = slots;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch { o = null; } }
  return o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : {};
};

/** The waitlist's cap in riders (the booking app's waitlistCap): the settings' _wl, a count or a
 *  percentage of the places (at least one); null for none. */
export function waitlistCap(slots: unknown, places: number): number | null {
  const w = slotsOf(slots)._wl as { m?: unknown; v?: unknown } | undefined;
  const v = Number(w && typeof w === "object" ? w.v : NaN);
  if (!w || !Number.isFinite(v) || v <= 0) return null;
  return w.m === "pct" ? Math.max(1, Math.round((places || 0) * v / 100)) : Math.floor(v);
}

/** The add-on ids a session sells (sessions.addons: a JSON list, or one already parsed). */
export function addonIds(v: unknown): string[] {
  let a: unknown = v;
  if (typeof a === "string") { try { a = JSON.parse(a); } catch { a = []; } }
  return Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x)))].slice(0, 40) : [];
}

/** The breakfast stop a row names: only when the read asked for the columns (SESSION_COLS_BREAKFAST),
 *  so a row without them gives neither field. */
function breakfastOf(r: Row): Pick<RideSession, "breakfast" | "breakfastAr"> {
  if (!("breakfast_name" in r) && !("breakfast_name_ar" in r)) return {};
  const name = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80).trimEnd() : null);
  return { breakfast: name(r.breakfast_name), breakfastAr: name(r.breakfast_name_ar) };
}

/** The session's Arabic name a row gives (SESSION_COLS_TITLE_AR): only when the read asked for it. */
function titleArOf(r: Row): Pick<RideSession, "titleAr"> {
  if (!("title_ar" in r)) return {};
  return { titleAr: typeof r.title_ar === "string" && r.title_ar.trim() ? r.title_ar.trim().slice(0, 60).trimEnd() : null };
}

/** Until when members alone may book a row (SESSION_COLS_PUBLIC_AT): only when the read asked, and only a time it can read. */
function publicAtOf(r: Row): Pick<RideSession, "publicAt"> {
  return "public_at" in r && typeof r.public_at === "string" && Number.isFinite(Date.parse(r.public_at)) ? { publicAt: r.public_at } : {};
}

/** When a row says riders are told where it meets (SESSION_COLS_REVEAL): only when the read asked. A value that is no
 *  time reads as none: 'infinity', a stop held until staff show it by hand (the booking app's _revealManual, 2026-12-24),
 *  so nothing is said of when; list_sessions keeps the stop itself back. */
function revealOf(r: Row): Pick<RideSession, "revealAt"> {
  if (!("reveal_at" in r)) return {};
  return { revealAt: typeof r.reveal_at === "string" && Number.isFinite(Date.parse(r.reveal_at)) ? r.reveal_at : null };
}

/** The bikes out of service a row says (sessions.out_bikes, {type: count}; the booking app's _n6rOut/_n6rOutN): the
 *  whole positive counts summed, anything else none. Only when the read asked for it (SESSION_COLS_OUT). */
/** Each bike type's own places in a session's settings (the booking app's _n6rTypePlaces): a count, or a count per size
 *  summed. A plain 0 staff typed is 0 places: the type waits (the user, 2026-12-22); sizes adding up to none say nothing.
 *  A fleet picked bike by bike (_bikes) is not counted here (the database still caps it). */
export function typePlacesOf(slots: unknown): Record<string, number> | null {
  const sl = slotsOf(slots);
  if (Array.isArray(sl._bikes)) return null;
  const out: Record<string, number> = {};
  for (const ty of ["Road", "Hybrid", "Mountain", "Kids", "Road Carbon", "Gravel"]) {
    const v = sl[ty];
    const n = typeof v === "number" ? v : v && typeof v === "object" ? Object.values(v as Record<string, unknown>).reduce<number>((a, x) => a + (Number(x) || 0), 0) || null : null;
    if (n != null && Number.isFinite(n)) out[ty] = n;
  }
  return Object.keys(out).length ? out : null;
}
/** The bikes out by type: out of service (out_bikes) and booked for service that day (svc_out, when the read has it), the
 *  larger of the two for each type, whole positive counts only (the booking app's _n6rOut, the server's _out_eff). */
export function outByOf(r: Row): Record<string, number> {
  const out: Record<string, number> = {};
  for (let o of [r.out_bikes, r.svc_out]) {
    if (typeof o === "string") { try { o = JSON.parse(o); } catch { o = null; } }
    if (!o || typeof o !== "object" || Array.isArray(o)) continue;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      const n = Math.floor(Number(v));
      if (n > 0 && n > (out[k] ?? 0)) out[k] = n;
    }
  }
  return out;
}

function outOf(r: Row): Pick<RideSession, "out"> {
  if (!("out_bikes" in r)) return {};
  return { out: Object.values(outByOf(r)).reduce((n, c) => n + c, 0) };
}

/** Whether a row says its rider list is out (SESSION_COLS_PUBLISHED): only when the read asked for it, and only on a
 *  community date (`community`: event_kind 'community', not the National Day ride). */
function publishedOf(r: Row, community: boolean): Pick<RideSession, "published"> {
  if (!("hide_queue" in r)) return {};
  return { published: community && r.hide_queue === false };
}

/** The kinds no list names (2026-12-25; the booking app's _evMatch and _featOk): a test ride of a shop bike is reached by
 *  its own link into the booking app alone, never from the site's dates, its calendar, Home or a day's addresses. */
export const UNLISTED_KINDS: readonly RideKind[] = ["testride"];
const listedKind = (s: { kind: RideKind }): boolean => !UNLISTED_KINDS.includes(s.kind);

/** A session row as this site shows it, or null for one it does not show: an open or full session, and one closed as
 *  Full, no waitlist (fbkOf). Petromin nights are
 *  left out unless `petromin` (or `keepAll`): only Experiences lists them, under Petromin Days to a
 *  Petromin tag holder and among the community rides to a community member (the owner, 2026-10-12);
 *  every other page leaves them out as before. */
export function toSession(r: Row, keepAll = false, petromin = false): RideSession | null {
  if (typeof r.id !== "string" || typeof r.session_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.session_date)) return null;
  const fbk = fbkOf(r);
  if (!keepAll && r.status !== "open" && r.status !== "full" && !fbk) return null;
  const kind = rideKind(r);
  if (!keepAll && !petromin && kind === "petromin") return null;
  const community = r.event_kind === "community";
  // (a Victory Lap date paid on the organiser's website charges nothing here and is not free either: no "Free" is said, lib/vlap.ts vlKamin)
  const free = community && kind !== "snd96" && r.paid_ride !== true && !vlKamin({ kind, vl: r.vl });
  const price = num(r.price), seats = num(r.capacity);
  return {
    id: r.id,
    date: r.session_date,
    full: r.status === "full",
    fbk,
    title: typeof r.title === "string" && r.title.trim() ? r.title.trim() : null,
    kind,
    members: community && r.open_to_all !== true,
    free,
    // KAUST Triathlon Transport's gathering time is held back while it is to be announced (bike_slots._tba, 2026-12-02)
    // the AlUla Trail Race Trip is a stay, never a time of day (2026-12-28; lib/alula.ts): no times, its check-in and check-out
    times: kind === "alula" ? null : ktbTimes(kind, r.bike_slots, slotTimes(r.bike_slots)),
    ...stayOf(kind, r.session_date, r.bike_slots),
    // the Farm House Night gathers too (2026-11-13): its arrival, then dinner; and the Wednesday Community Ride (2026-11-25)
    gather: kind === "saturday" || kind === "snd96" || kind === "runher" || kind === "vlap" || kind === "farm" || kind === "wed" || kind === "fri" || kind === "rm10k", // and the Riyadh Marathon Build Up Race: the meeting, then the first wave (2026-12-24)
    noCarbon: community && kind !== "petromin" && kind !== "ktri", // Road Carbon goes out on a Petromin night, and is rented for the KAUST Triathlon (2026-11-25)
    description: typeof r.description === "string" && r.description.trim() ? r.description.trim().slice(0, 2000) : null,
    // the database charges an event's seat only when the event is a paid ride (_fare_now); Victory Lap's and
    // Arena Heros' price is per athlete; the Tee Painting Workshop's per person (2026-11-23)
    price: (kind === "event" || kind === "vlap" || kind === "arena" || kind === "paint" || kind === "alula") && !free && price !== null && price > 0 ? price : null,
    seats: kind === "event" && seats !== null && Number.isInteger(seats) && seats > 0 ? seats : null,
    routeSlug: routeSlugOf(r.route_slug),
    approval: community && kind !== "snd96" && r.needs_approval !== false, // _isApprovalRide: not the National Day ride
    capacity: seats,
    left: null,
    collect: kind === "swim" || kind === "workshop" || kind === "event" || kind === "saturday" || kind === "snd96" || kind === "runher" || kind === "vlap" || kind === "defe5k" || kind === "rm10k" || kind === "arena" || kind === "blood" || kind === "yoga" || kind === "farm" || kind === "ktri" || kind === "paint" || kind === "wed" || kind === "ktbus" || kind === "fri" || kind === "t100r" || kind === "tyouth" || kind === "alula" ? null : collectTime(r.bike_slots),
    ...titleArOf(r),
    ...(kind === "saturday" ? { groupKm: rideGroupKm(r.bike_slots) } : {}),
    ...(newRouteOf(kind, r.bike_slots) ? { newRoute: true as const } : {}),
    // a one-ride Friday date has no options, so no options' distances (2026-12-21)
    ...(kind === "fri" ? (isOneRide(kind, r.bike_slots) ? { one: true as const } : { friGroupKm: friGroupKm(r.bike_slots) }) : {}),
    ...((k) => (k ? { kmAll: k } : {}))(kmAllOf(r.bike_slots)),
    ...((l) => (l ? { lvl: l } : {}))(lvlSlotsOf(kind, r.bike_slots)),
    ...((m) => (m ? { more: m } : {}))(moreOf(r.bike_slots)),
    ...placeOf(r),
    ...breakfastOf(r),
    ...(bfMembersOf(r.bike_slots) ? { bfMembers: true } : {}),
    ...(fewOf(r) ? { few: true as const } : r.status === "open" && fewAtOf(r.bike_slots) ? { fewAt: fewAtOf(r.bike_slots) } : {}),
    ...("spots" in r ? { spots: num(r.spots) } : {}),
    ...("addons" in r ? { addons: addonIds(r.addons) } : {}),
    // each type's own places, where staff cap them, and its bikes out of service (the booking steps' Full on a type):
    // on the sessions the database caps them on (_type_full_guard: any but one whose needs_approval is true, a community
    // ride or not - the National Day ride is saved so; the booking app's _capLeft); a community row that does not say
    // is read as approved, as `approval` above reads it
    ...((tp) => (tp && (r.needs_approval == null ? !community : r.needs_approval !== true) ? { typePlaces: tp, ...("out_bikes" in r ? { outBy: outByOf(r) } : {}) } : {}))(typePlacesOf(r.bike_slots)),
    // a capped waitlist (bike_slots._wl), counted on the places the database counts it on (_wl_cap_guard, and the booking
    // app's waitlistCap): spots, else capacity, for every session; absent for none
    ...((c) => (c != null ? { wlCap: c } : {}))(waitlistCap(r.bike_slots, num(r.spots) || seats || 0)),
    ...((h) => (h ? { ig: h } : {}))(igOf(r.bike_slots)),
    ...((h) => (h ? { host: h } : {}))(hostOf(r.bike_slots)),
    ...((id) => (id ? { placeId: id } : {}))(placeIdOf(r.bike_slots)),
    ...((b) => (b ? { bring: b } : {}))(bringOf(r.bike_slots)),
    ...((p) => (p ? { privacy: p } : {}))(privacyOf(r.bike_slots, !!sessionGender(r.gender_only))),
    ...((u) => (u && rideKind(r) === "petromin" ? { invite: u } : {}))(inviteOf(r.bike_slots)),
    ...revealOf(r),
    ...publicAtOf(r),
    ...outOf(r),
    ...publishedOf(r, community && kind !== "snd96"),
    ...((kind === "vlap" || kind === "arena") && "vl" in r ? { vl: r.vl ?? null } : {}),
    gender: sessionGender(r.gender_only),
    closedTypes: Array.isArray(r.closed_types) ? r.closed_types.filter((x): x is string => typeof x === "string") : [],
    featured: featuredOf(kind, r.bike_slots),
    ...(r.ride_kind === "testride" ? { testRide: true as const } : {}), // staging
    ...(r.ask_shirt === true ? { askShirt: true as const } : {}),
    ...(kind === "ktbus" ? { veh: ktbVehOf(r.bike_slots) } : {}),
  };
}

/** The sessions still ahead at `now` (Riyadh, "YYYY-MM-DDTHH:MM"), soonest first. Tonight's
 *  session stays until its second time has passed (the end, or the start of a ride that
 *  gathers); one that runs past midnight stays all day. */
export function upcoming(sessions: RideSession[], now: string): RideSession[] {
  const today = now.slice(0, 10), hm = now.slice(11, 16);
  return sessions
    .filter((s) => s.date > today || (s.date === today && (!s.times || s.times[1] < s.times[0] || lastTime(s.kind, s.times) > hm)))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.times?.[0] ?? "").localeCompare(b.times?.[0] ?? ""));
}

/** The sessions without the Petromin nights: every page but Experiences, which shows them only to a
 *  Petromin tag holder or a community member (the owner, 2026-10-12), lists none. */
export const withoutPetromin = (sessions: RideSession[]): RideSession[] => sessions.filter((s) => s.kind !== "petromin" && !s.testRide); // staging: nor the test rides

/** The names a page gives each kind of session (Experiences > Next dates). The Blood Donation event's is no field of
 *  the Website editor, whose schema anyone may read (api/site-schema): a page that may show one adds its name
 *  (content/blood-words.ts bloodName), as it adds Petromin's; nor the Farm House Night's, which is for community members'
 *  eyes alone (content/farm-words.ts farmName, 2026-11-13), nor the Friday Ride's (content/fri-words.ts friName, 2026-12-06); nor a test ride's (content/testride-words.ts, 2026-12-25). */
export function kindNames(d: Record<string, unknown>): Record<RideKind, string> {
  const S = (v: unknown) => (typeof v === "string" ? v : "");
  return { jcc: S(d.jccName), saturday: S(d.satName), swim: S(d.swimName), workshop: S(d.workshopName), snd96: S(d.snd96Name), event: S(d.eventName), runher: S(d.runHerName), vlap: S(d.vlName), defe5k: S(d.defeName), rm10k: S(d.buName), arena: S(d.arName), yoga: S(d.yogaName), ktri: S(d.ktriName), paint: S(d.paintName), alula: S(d.alName), wed: S(d.wedName), ktbus: S(d.ktbusName), petromin: "", blood: "", farm: "", fri: "", t100r: "", tyouth: "", testride: "" };
}

/** What to call a session, as the booking app does: a circuit night by its fixed name, any other
 *  session by what staff called it, else its kind. Staff titles are typed once, in English; in any
 *  other language a title that is just the kind's English name reads as that language's name. An
 *  Arabic page (`arabic`) names it by its Arabic name when staff gave one (sessions.title_ar, the
 *  booking app's _evName since 2026-11-13). */
export function sessionName(s: Pick<RideSession, "kind" | "title"> & { titleAr?: string | null }, names: Record<RideKind, string>, enNames: Record<RideKind, string>, localized: boolean, arabic = false): string {
  if (s.kind === "jcc") return names.jcc;
  if (arabic && s.titleAr) return s.titleAr;
  if (!s.title) return names[s.kind];
  return localized && s.title.toLowerCase() === enNames[s.kind].trim().toLowerCase() ? names[s.kind] : s.title;
}

// The columns a sessions read asks for. Some arrive with later migrations: SESSION_COLS_NEW
// (description, price, route_slug) with the 2026-09-28 ones, and a caller can name groups of its own
// (the breakfast stop's Arabic name and offer, lib/tickets-data.ts). Until the owner applies one,
// PostgREST refuses the whole read (400, 42703 "column sessions.<name> does not exist"), so a read
// refused that way is asked again without the group that holds that column, and that group alone is
// left out for ten minutes before it is tried again. A session read that way simply has none of its
// columns. Any other refusal is passed on and leaves nothing out: any 400 once stripped every price,
// description and route from the whole site for ten minutes.
export const SESSION_COLS = "id,session_date,status,title,ride_kind,event_kind,bike_slots,open_to_all,paid_ride,capacity,needs_approval";
export const SESSION_COLS_NEW = "description,price,route_slug";
// Where a session is and its meeting point (2026-10-05): the Experiences dialogs say where each date
// meets (lib/event-info.ts). A group of its own, so a database without them reads as before.
export const SESSION_COLS_PLACE = "location,meet_url";
// The breakfast stop by name, in Arabic too (the owner, 2026-10-05: "add the restaurant's name in the
// session whenever it's added"): the Saturday ride's card, its Details and the summary on Experiences
// name it. A group of its own as well, so a database without them reads as before.
export const SESSION_COLS_BREAKFAST = "breakfast_name,breakfast_name_ar";
// When riders are told where the Saturday ride meets and has breakfast (the owner, 2026-10-06: rentals
// migration 20261006150000). A group of its own, so a database without it reads as before.
export const SESSION_COLS_REVEAL = "reveal_at";
// Victory Lap's settings (rentals migration 20261017210000): the races and divisions open to book and how
// to pay; Arena Heros' too (20261028200000). A group of its own, so a database without it reads as before
// (every race open, the default line).
export const SESSION_COLS_VL = "vl";
// Men only, women only or mixed (the owner, 2026-10-27; rentals migration 20261027150000; lib/session-gender.ts). A
// group of its own, so a database without it reads as before: every session mixed.
export const SESSION_COLS_GENDER = "gender_only";
// The bike types closed on a session (the owner, 2026-11-03; rentals migration 20261103210000). A group of its own, so
// a database without it reads as before: every type open.
export const SESSION_COLS_CLOSED = "closed_types";
// A session's name in Arabic (the owner's pick on the booking app's theming page, 2026-11-13; rentals migration
// 20261113170000): an Arabic page names the session by it. A group of its own, so a database without it reads as before.
export const SESSION_COLS_TITLE_AR = "title_ar";
// The bikes out of service on a session (2026-11-06, OT01; rentals migration 20261107111000): they take places off its
// capacity, so the places left the cards say count them. A group of its own, so a database without it reads as before.
export const SESSION_COLS_OUT = "out_bikes";
// The bikes booked for service on a session's day (sessions.svc_out, rentals 20261201155000): out as out_bikes are, the
// larger of the two for each type (_out_eff). A group of its own, so a database without it reads as before.
export const SESSION_COLS_SVC = "svc_out";
// Whether a ride's rider list is out (sessions.hide_queue, which a ticket's session read has always asked for,
// lib/tickets-data.ts): Experiences says what a signed-in visitor holds on a date (the owner's pick 4, 2026-11-13;
// lib/held.ts), and on a ride staff approve that is Reserved until the list is out. A group of its own, so a database
// without it reads as before: no list known to be out.
export const SESSION_COLS_PUBLISHED = "hide_queue";
// Whether a closed session may be shown as Full, no waitlist (the booking app's _sessFb, 2026-11-13; fbkOf): never a night
// called off (cancelled_at, rentals 20260928200000), a draft or one waiting on its timer (draft, opens_at, 20261107110000).
// A group of its own, so a database without them reads as before: no closed session shown.
export const SESSION_COLS_FBK = "cancelled_at,draft,opens_at";
// A ride staff approve: its own places (sessions.spots), which the booking app's spotsLeft counts before its capacity, so
// Few spots left turns itself on at the number staff set (fewAt) as it does there. A group of its own, so a database
// without it reads as before: the capacity counts.
export const SESSION_COLS_SPOTS = "spots";
// Members book first (rentals 20261118210800, 2026-11-18; lib/members-first.ts): until sessions.public_at only Community
// members may book the session. Riders may read it with the row; a group of its own, so a database without it reads as
// before: nobody held.
export const SESSION_COLS_PUBLIC_AT = "public_at";
// Whether a ride asks each rider's T-shirt size (the user, 2026-12-18; rentals 20261218160000; lib/shirt.ts). A group of
// its own, so a database without it reads as before: no ride asks it.
export const SESSION_COLS_SHIRT = "ask_shirt";
/** The add-ons a session sells (sessions.addons), for the booking wizard's review. */
export const SESSION_COLS_ADDONS = "addons";
/** The sessions the lists of the sessions ahead show (a PostgREST filter): open and full ones, and the closed ones whose
 *  settings carry the Full, no waitlist mark (bike_slots is text; toSession reads the mark itself and the rest of fbkOf). */
export const SESSION_STATUS_SHOWN = "or=(status.in.(open,full),and(status.eq.closed,bike_slots.like.*_fbk*))";
const RETRY_NEW_MS = 10 * 60_000;
const MISSING: unique symbol = Symbol.for("mm.sessions.missingColumnGroups");
/** Each optional group of columns the database refused, and until when it is left out. */
const missing = (): Record<string, number> => ((globalThis as { [MISSING]?: Record<string, number> })[MISSING] ??= {});

/** A read PostgREST refused. The message is the HTTP status, as it always was; PostgREST's own code
 *  ("42703", "PGRST202") and message ride along when it gave them. */
export class ReadError extends Error {
  constructor(status: number, readonly code: string = "", readonly detail: string = "") {
    super(String(status));
  }
}

/** The column a refusal says the database does not have (400, Postgres 42703: "column
 *  sessions.route_slug does not exist", or another qualifier through list_sessions), or null for any
 *  other refusal. */
export function missingColumn(e: unknown): string | null {
  if (!(e instanceof ReadError) || e.message !== "400" || e.code !== "42703") return null;
  const m = /column\s+(?:"?[\w$]+"?\.)*"?([\w$]+)"?\s+does not exist/i.exec(e.detail);
  return m ? m[1] : null;
}

/** The signed-in account a sessions read is made for: its id and the booking app's session token. */
export type SessionReader = { id: string; token: string };

/** list_sessions is not in this database (PostgREST's 404 / PGRST202, Postgres's 42883). */
const noFunction = (e: unknown) => e instanceof ReadError && (e.message === "404" || e.code === "PGRST202" || e.code === "42883");

/** `sessions` rows for a PostgREST query (select and filters), through list_sessions(p_id, p_token),
 *  as the booking app's customers read them (_sessionsFetch). For an account it is the only read that
 *  returns a tag-gated (private) ride the account may see - the table hides those from the public key -
 *  and, with a token it no longer accepts, the public sessions alone; without one (null, null), the
 *  public sessions. A visitor who is not signed in reads through it too since 2026-10-06: a Saturday
 *  ride whose meeting point is told later (sessions.reveal_at) is hidden from the table's direct read
 *  until then, and the function gives it with its place blank (rentals 20261006150000). Only a database
 *  without the function falls back to the table with the public key. Never keep what is read for an
 *  account where another visitor could see it. */
export async function readSessions(fetchImpl: typeof fetch, url: string, key: string, query: string, account?: SessionReader | null): Promise<unknown> {
  try {
    return await getJson(fetchImpl, `${url}/rest/v1/rpc/list_sessions?${query}`, key, { p_id: account?.id ?? null, p_token: account?.token ?? null } satisfies Rpcs["list_sessions"]);
  } catch (e) {
    if (!noFunction(e)) throw e;
  }
  return getJson(fetchImpl, `${url}/rest/v1/sessions?${query}`, key);
}

/** The rows of a sessions read with the T100 race's left out while staff have not switched it on (lib/t100.ts; site_content
 *  't100.on', read with the site's content and kept a minute, lib/site.ts): every read of the sessions passes here, so
 *  no page, list, feed or pop-up holds one before then, whoever asks. The switch is asked only when a row of the kind
 *  came back; a content that cannot be read says neither, so the rows stay out and `unsure` is told: the list without
 *  them is not the whole one. */
async function t100Gated(rows: unknown, fetchImpl: typeof fetch, now: number, unsure?: () => void): Promise<unknown> {
  if (!Array.isArray(rows) || !rows.some(isT100Row)) return rows;
  const content = await loadSiteContent(fetchImpl, now);
  if (content === null) unsure?.();
  return t100On(content) ? rows : withoutT100Rows(rows);
}

/** Rows of `sessions` matching `filter` (a PostgREST query string), with `cols` and every optional
 *  group of columns (SESSION_COLS_NEW, then `opts.optional`) the database has; for `opts.account`
 *  when one is given (readSessions). Throws when no read answers. */
export async function sessionRows(fetchImpl: typeof fetch, url: string, key: string, filter: string, cols: string = SESSION_COLS, now: number = Date.now(),
  opts: { optional?: string[]; account?: SessionReader | null; unsure?: () => void } = {}): Promise<unknown> {
  const left = missing();
  const groups = [SESSION_COLS_NEW, ...(opts.optional ?? [])].filter((g) => !(now < (left[g] ?? 0)));
  for (let bare = false; ;) {
    try {
      return await t100Gated(await readSessions(fetchImpl, url, key, `select=${[cols, ...(bare ? [] : groups)].join(",")}&${filter}`, opts.account), fetchImpl, now, opts.unsure);
    } catch (e) {
      const col = missingColumn(e);
      const g = col && !bare ? groups.find((x) => x.split(",").includes(col)) : undefined;
      if (g) {
        left[g] = now + RETRY_NEW_MS; // that group alone, for ten minutes
        groups.splice(groups.indexOf(g), 1);
      } else if (!col && !bare && groups.length && e instanceof ReadError && e.code === "42703") {
        bare = true; // a missing column it does not name: once more without the optional groups, leaving none out after
      } else {
        throw e;
      }
    }
  }
}

/** Tests only: try every optional column again at once. */
export function resetSessionColumns(): void {
  delete (globalThis as { [MISSING]?: Record<string, number> })[MISSING];
}

/** Booked sessions by id, whatever their state (a Petromin night, one staff have closed since), as
 *  `account` may see them: read for the signed-in account, a private ride it holds a booking on comes back
 *  too. Each says whether it is for men only or women only (SESSION_COLS_GENDER), which every visitor may
 *  see (the owner, 2026-10-28). Ids are checked before they reach the query string. (My Account's tickets
 *  read through lib/tickets-data.ts loadTicketSessions.) */
export async function loadSessionsById(ids: string[], fetchImpl: typeof fetch = fetch, account: SessionReader | null = null): Promise<RideSession[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const clean = [...new Set(ids)].filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x)).slice(0, 40);
  if (!url || !key || !clean.length) return [];
  try {
    const rows = await sessionRows(fetchImpl, url, key, `id=in.(${clean.join(",")})`, SESSION_COLS, Date.now(), { optional: [SESSION_COLS_GENDER], account });
    return Array.isArray(rows) ? (rows as Row[]).map((r) => toSession(r, true)).filter((x): x is RideSession => x !== null) : [];
  } catch {
    return [];
  }
}

const TTL_MS = 60_000;
/** A list read while the T100 switch could not be asked (t100Gated) is read again after this long. */
const UNSURE_MS = 10_000;
const KEY = "rides";

/** A PostgREST read with the public key: a GET, or a POST of `body` (a function's arguments). A
 *  refusal throws a ReadError. */
export async function getJson(fetchImpl: typeof fetch, url: string, key: string, body?: Record<string, unknown>): Promise<unknown> {
  const headers: Record<string, string> = { ...publicKeyHeaders(key), Accept: "application/json" };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetchImpl(url, {
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(2500),
  });
  if (!res.ok) {
    const b = (await res.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
    throw new ReadError(res.status, typeof b?.code === "string" ? b.code : "", typeof b?.message === "string" ? b.message : "");
  }
  return res.json();
}

/** How many bookings hold a place on a session (_holdsSpot): every row but a cancelled, removed or
 *  no-show one, and not a rider on their own bike, who holds a place only on a Petromin night
 *  (`ownTakesPlace`, the booking app's _ownTakesPlace). Asked as a count, so nothing but the number
 *  comes back. */
export async function placesTaken(fetchImpl: typeof fetch, url: string, key: string, sessionId: string, ownTakesPlace = false, noWaitlist = false): Promise<number | null> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(sessionId)) return null;
  try {
    const own = ownTakesPlace ? "" : "&or=(type_preference.is.null,type_preference.neq.Own)";
    const out = noWaitlist ? "cancelled,removed,noshow,waitlist" : "cancelled,removed,noshow"; // a ride staff approve: a waitlisted request holds none
    const res = await fetchImpl(`${url}/rest/v1/queue_public?select=id&session_id=eq.${sessionId}&status=not.in.(${out})${own}`, {
      method: "HEAD",
      headers: { ...publicKeyHeaders(key), Prefer: "count=exact" },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    const m = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "");
    return res.ok && m ? Number(m[1]) : null;
  } catch {
    return null;
  }
}

// ── Each bike type's own places (the booking app's _capLeft, _wlTyOver and _sessWl; the database's _type_full_guard) ──
// Since 2026-12-15 a full type is its own waitlist (the user: "show on the bike type that it is waitlist and whatever is
// available make it available"; rentals 20261215150000): a new booking of it waits for that type, and those riders take
// nothing from the ride's total, so a Hybrid waitlist never closes Road.
type TypeCaps = { typePlaces?: Record<string, number>; outBy?: Record<string, number> };
/** The bookings holding a place on a session, by bike type: how many (`n`) and how many of them wait (`w`). */
export type TypeCounts = { by: Record<string, { n: number; w: number }>; taken: number };
/** The counts of one session in one read (queue_public: the type and the status alone); null when it could not be read. */
export async function typeCounts(fetchImpl: typeof fetch, url: string, key: string, sessionId: string, ownTakesPlace = false): Promise<TypeCounts | null> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(sessionId)) return null;
  try {
    const res = await fetchImpl(`${url}/rest/v1/queue_public?select=type_preference,status&session_id=eq.${sessionId}&status=not.in.(cancelled,removed,noshow)`, {
      headers: { ...publicKeyHeaders(key), Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(2500),
    });
    const rows: unknown = res.ok ? await res.json() : null;
    if (!Array.isArray(rows)) return null;
    const by: TypeCounts["by"] = {};
    let taken = 0;
    for (const r of rows as { type_preference?: unknown; status?: unknown }[]) {
      const ty = typeof r.type_preference === "string" ? r.type_preference : "";
      if (ty !== "Own" || ownTakesPlace) taken++;
      if (!ty || ty === "Any" || ty === "Own") continue;
      const b = (by[ty] ??= { n: 0, w: 0 });
      b.n++;
      if (r.status === "waitlist") b.w++;
    }
    return { by, taken };
  } catch {
    return null;
  }
}
/** The places left of each type the session counts, never below none. A type given 0 places has none left: it waits
 *  (the user, 2026-12-22; the database's 20261222234000). */
export function typeLeftOf(s: TypeCaps, c: TypeCounts): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [ty, p] of Object.entries(s.typePlaces ?? {})) {
    const o = s.outBy?.[ty] ?? 0;
    out[ty] = Math.max(0, p - o - (c.by[ty]?.n ?? 0));
  }
  return out;
}
/** The waiting riders who wait for a type with no place left, not for a place on the ride (_wl_type_over). */
export function waitingByType(s: TypeCaps, c: TypeCounts): number {
  let sum = 0;
  for (const [ty, p] of Object.entries(s.typePlaces ?? {})) {
    const o = s.outBy?.[ty] ?? 0, b = c.by[ty];
    if (!b?.w) continue;
    sum += Math.min(b.w, Math.max(0, b.n - Math.max(0, p - o)));
  }
  return sum;
}
/** Whether Hybrid, Mountain and Road are all full, the only time a date with places says Waitlist (the user, 2026-12-15);
 *  a type staff closed on it is not asked, one it does not count is never full. */
export function mainTypesFull(left: Record<string, number>, closed: readonly string[] = []): boolean {
  const ask = ["Hybrid", "Mountain", "Road"].filter((t) => !closed.includes(t));
  return ask.length > 0 && ask.every((t) => (left[t] ?? 1) <= 0);
}

/** The places left on the soonest open sessions nobody approves (at most 12 counts a read): the booking app's spotsLeft,
 *  capacity (12 when unset) less the bikes out of service, less the bookings holding a place. Never on one closed as
 *  fully booked, which takes no booking.
 *  Few spots left turns itself on (the booking app's _sessFew, 2026-11-18) once those places reach the number staff set
 *  (fewAt), on a date that counts them (_fewCounts: its capacity set). A ride staff approve says no count, but one with
 *  the number and places of its own (spots, else capacity) is counted for it alone (at most 6 a read): those places less
 *  the requests holding one, a waitlisted request not. `missed` is called when a count did not come back, as its date
 *  then reads as open whatever is booked on it (loadRides keeps such a read to its own instance). */
async function withPlacesLeft(sessions: RideSession[], fetchImpl: typeof fetch, url: string, key: string, missed: () => void): Promise<RideSession[]> {
  // never the Wednesday Community Ride, which has no place limit to say (the user, 2026-11-25)
  const ask = sessions.filter((s) => !s.full && !s.fbk && !s.approval && s.kind !== "wed" && s.kind !== "ktbus" && s.kind !== "fri" && s.kind !== "t100r").slice(0, 12);
  const auto = sessions.filter((s) => s.approval && !s.full && !s.fbk && s.fewAt && (s.spots || s.capacity)).slice(0, 6);
  // a date that counts its bike types is read by type: the riders waiting for a full type take no place (2026-12-15)
  const wait = new Set<string>();
  // the other dates nobody approves that carry staff's number (the Wednesday ride, KAUST transport, a Friday ride, those
  // past the first twelve): counted for Few spots left alone (at most 6 a read), never to say how many places are left
  // (the booking app's _sessFew counts every live session with a capacity; full review 2026-12-24)
  const fewOnly = sessions.filter((s) => !s.full && !s.fbk && !s.approval && !s.few && s.fewAt && s.capacity && !ask.includes(s)).slice(0, 6);
  const taken = async (s: RideSession, mark: boolean) => {
    const own = s.kind === "petromin";
    const c = s.typePlaces ? await typeCounts(fetchImpl, url, key, s.id, own) : null;
    if (s.typePlaces && !c) missed();
    if (!c) return placesTaken(fetchImpl, url, key, s.id, own);
    if (mark && mainTypesFull(typeLeftOf(s, c), s.closedTypes)) wait.add(s.id);
    return c.taken - waitingByType(s, c);
  };
  const [counts, autoCounts, fewCounts] = await Promise.all([
    Promise.all(ask.map((s) => taken(s, true))),
    Promise.all(auto.map((s) => placesTaken(fetchImpl, url, key, s.id, s.kind === "petromin", true))),
    Promise.all(fewOnly.map((s) => taken(s, false))),
  ]);
  if ([...counts, ...autoCounts, ...fewCounts].some((n) => n == null)) missed();
  const fewLeft = new Map(fewOnly.map((s, i) => [s.id, fewCounts[i] == null ? null : Math.max(0, (s.capacity || 12) - (s.out ?? 0) - (fewCounts[i] as number))]));
  const left = new Map(ask.map((s, i) => [s.id, counts[i] == null ? null : Math.max(0, (s.capacity || 12) - (s.out ?? 0) - (counts[i] as number))]));
  const autoLeft = new Map(auto.map((s, i) => [s.id, autoCounts[i] == null ? null : Math.max(0, (s.spots || s.capacity || 12) - (autoCounts[i] as number))]));
  return sessions.map((s) => {
    const n = left.has(s.id) ? left.get(s.id) ?? null : null;
    const now = s.approval ? autoLeft.get(s.id) ?? null : s.capacity ? n ?? fewLeft.get(s.id) ?? null : null;
    const few = !s.few && !!s.fewAt && now != null && now <= s.fewAt;
    return left.has(s.id) || few ? { ...s, ...(left.has(s.id) ? { left: n } : {}), ...(few ? { few: true as const } : {}), ...(wait.has(s.id) ? { wait: true as const } : {}) } : s;
  });
}

/** The optional groups of columns every list of the sessions ahead asks for. */
const SESSION_GROUPS = [SESSION_COLS_PLACE, SESSION_COLS_BREAKFAST, SESSION_COLS_REVEAL, SESSION_COLS_VL, SESSION_COLS_GENDER, SESSION_COLS_CLOSED, SESSION_COLS_TITLE_AR];

/** Each of these sessions' rule, men only, women only or null (mixed; the owner, 2026-10-27), read through
 *  list_sessions for the signed-in account: the Club's members' area lists the next members' rides from
 *  member_area, which does not say it, and names it on each ride's chip. Every ride member_area gives is
 *  listed whatever its rule (the owner, 2026-10-28); one missing here reads as mixed, as every session does
 *  on a database without the column. Null when they could not be read. */
export async function sessionGenders(ids: string[], account: SessionReader, fetchImpl: typeof fetch = fetch, now: number = Date.now()): Promise<Map<string, SessionGender | null> | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const clean = [...new Set(ids)].filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x)).slice(0, 40);
  if (!url || !key) return null;
  if (!clean.length) return new Map();
  try {
    const rows = await sessionRows(fetchImpl, url, key, `id=in.(${clean.join(",")})`, "id", now, { optional: [SESSION_COLS_GENDER], account });
    if (!Array.isArray(rows)) return null;
    return new Map((rows as Row[]).filter((r) => typeof r.id === "string").map((r) => [r.id as string, sessionGender(r.gender_only)]));
  } catch {
    return null;
  }
}

// The sessions from today (Riyadh) on, a page at a time until a page comes back short, as the booking app reads them
// (_pagedAll): a cap of 60 dropped the latest dates unseen once more were scheduled (bug hunt 2026-11-18). A page that
// fails fails the whole read, so a half list never stands for the whole.
const AHEAD_PAGE = 200;
const AHEAD_PAGES = 10;
async function sessionsAhead(fetchImpl: typeof fetch, url: string, key: string, today: string, now: number, unsure: () => void): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < AHEAD_PAGES; i++) {
    // and the bikes out of service, which the places left count (withPlacesLeft), and whether each rider list is out;
    // the closed sessions marked Full, no waitlist too, with what tells one from a night called off (SESSION_COLS_FBK)
    const page = await sessionRows(fetchImpl, url, key, `session_date=gte.${today}&${SESSION_STATUS_SHOWN}&order=session_date.asc,id.asc&limit=${AHEAD_PAGE}&offset=${i * AHEAD_PAGE}`, SESSION_COLS, now,
      { optional: [...SESSION_GROUPS, SESSION_COLS_OUT, SESSION_COLS_SVC, SESSION_COLS_PUBLISHED, SESSION_COLS_FBK, SESSION_COLS_SPOTS, SESSION_COLS_PUBLIC_AT, SESSION_COLS_ADDONS, SESSION_COLS_SHIRT], unsure });
    if (!Array.isArray(page)) throw new Error("sessions");
    out.push(...(page as Row[]));
    if (page.length < AHEAD_PAGE) break;
  }
  return out;
}

// The sessions from today on that the lists do not show (closed, called off, a draft), read only to number a day's
// addresses: without them the day's second session moved from <date>-2 to <date> the moment staff closed the first, and
// the address a rider held or shared named another session or none. Never listed, never booked. One staff deleted (an
// empty one made by mistake: staff_delete_session leaves the row, its status 'deleted') holds no number, so the one made
// in its place has the plain date. KAUST Triathlon Transport's are left out: its bus and van are two sessions of one kind
// and one entry (ktbOneEntry).
const OTHERS_MAX = 200;
const OTHERS_COLS = "id,session_date,ride_kind,event_kind,bike_slots";
const OTHERS_COLS_OFF = "title,title_ar,open_to_all,paid_ride,price,needs_approval,closed_types,location,meet_url,reveal_at,cancelled_at,draft,opens_at,ride_status,off_reason";
/** The rest of SESSION_STATUS_SHOWN but the deleted ones (a PostgREST filter); a session closed as Full, no waitlist comes
 *  in both reads and counts once (buildXpSessions). */
export const SESSION_STATUS_NOT_SHOWN = "status=not.in.(open,full,deleted)";
async function sessionsNotShown(fetchImpl: typeof fetch, url: string, key: string, today: string): Promise<RideOther[]> {
  // only what names a session's kind, day and times; through list_sessions as every read of the sessions
  const ask = (cols: string) => readSessions(fetchImpl, url, key, `select=${cols}&session_date=gte.${today}&${SESSION_STATUS_NOT_SHOWN}&order=session_date.asc,id.asc&limit=${OTHERS_MAX}`);
  // and what says one was called off, with its name, place and price as they were (OTHERS_COLS_OFF): a database without a column of those is
  // asked for the first five alone, so the numbering never depends on them
  const rows = await ask(`${OTHERS_COLS},${OTHERS_COLS_OFF}`).catch((e) => { if (missingColumn(e) || (e instanceof ReadError && e.code === "42703")) return ask(OTHERS_COLS); throw e; });
  if (!Array.isArray(rows)) throw new Error("sessions");
  return (rows as Row[]).flatMap((r) => {
    const s = toSession(r, true, true);
    if (!s || s.kind === "ktbus" || !listedKind(s)) return [];
    const off = (r.cancelled_at != null || r.ride_status === "cancelled") && r.draft !== true && r.opens_at == null;
    return [{ id: s.id, kind: s.kind, date: s.date, times: s.times, ...(off ? { off: s, ...(OFF_REASONS.some((w) => w === r.off_reason) ? { why: r.off_reason as OffReason } : {}) } : {}) }];
  });
}

/** One read of both: the prices and the sessions from today (Riyadh) on. Each keeps the copy it
 *  replaces when its own read fails; null when neither has ever been read. `missed` is called when any part of the read
 *  did not work this time, so what comes back is partly older, or partly nothing. */
async function readRides(prev: RideData | null, fetchImpl: typeof fetch, now: number, missed: () => void, unsure: () => void): Promise<RideData | null> {
  let prices = prev?.prices ?? null;
  let sessions = prev?.sessions ?? null;
  let others = prev?.others ?? null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    const today = riyadhClock(new Date(now)).slice(0, 10);
    let race = true; // whether the T100 switch could be asked (t100Gated)
    const [p, s, o] = await Promise.allSettled([
      getJson(fetchImpl, `${url}/rest/v1/ride_prices?select=*`, key), // every column: max_price and employee_price too (lib/biz.ts)
      sessionsAhead(fetchImpl, url, key, today, now, () => { race = false; }),
      sessionsNotShown(fetchImpl, url, key, today),
    ]);
    if (p.status !== "fulfilled" || !Array.isArray(p.value) || s.status !== "fulfilled" || o.status !== "fulfilled") missed();
    if (o.status === "fulfilled") others = o.value; // a failed read keeps the copy held
    if (p.status === "fulfilled" && Array.isArray(p.value)) prices = priceRows(p.value);
    if (s.status === "fulfilled" && Array.isArray(s.value)) {
      // the Petromin nights too: Experiences shows them to Petromin tag holders, under Petromin Days
      // (2026-10-12), and the other pages leave them out (withoutPetromin)
      // KAUST Triathlon Transport's van is booked from the bus's entry: one entry for riders (lib/ktbus.ts ktbOneEntry)
      // the Friday Ride's dates too, for everyone since 2026-12-10 (lib/fri.ts): its tag's holders alone book one
      // never a Triathlon Youth Session from this read, kept for everyone: it is its tag holders' alone (taggedRides), so
      // a tyouth row the public read does give (one saved without its tag) is shown to nobody rather than to everyone;
      // nor a test ride, which no list names (UNLISTED_KINDS)
      sessions = await withPlacesLeft(ktbOneEntry(withoutTagged((s.value as Row[]).map((r) => toSession(r, false, true)).filter((x): x is RideSession => x !== null && listedKind(x)))), fetchImpl, url, key, missed);
      // The staff's content did not answer, so nothing said whether the race may be told: its dates from the copy held
      // stay (they were read while it was on), the list is no whole one for the edge, and it is asked again soon. Without
      // this one slow read took the race off the site for the next minute: its page answered "not found" (2026-12-30).
      if (!race) {
        const held = (prev?.sessions ?? []).filter((x) => x.kind === "t100r" && x.date >= today);
        if (held.length) sessions = [...sessions, ...held].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
        missed();
        unsure();
      }
    }
  }
  // the sessions never read here (a cold instance whose sessions read failed while the prices answered): nothing to
  // keep, so the edge's last good copy stands in (lib/memo.ts) and is never replaced by a list of no dates, which every
  // page and the edge's page cache then showed as "no sessions" (full review 2026-12-24)
  if (!sessions) return null;
  return { prices: prices ?? [], sessions, ...(others?.length ? { others } : {}) };
}

/**
 * The prices and the sessions from today (Riyadh) on, read once per Worker instance and kept for a
 * minute (lib/memo.ts: everyone asking at once shares the read, a copy past the minute is served
 * while it is refreshed, and the last good copy - this instance's, else the edge's - stands in for
 * a failed read). Null only when nothing has ever been read; the page then shows its own words
 * without prices or dates. `settled`: wait for the refresh of a copy past its minute (the sitemap, lib/memo.ts).
 * Only a whole read goes to the edge: one whose prices, sessions or counts did not all come back serves this instance
 * alone until its next, and the edge keeps the last whole copy with its own date. Written there dated now, it replaced
 * the good copy of every neighbour that came due within the minute (lib/memo.ts run).
 */
export async function loadRides(fetchImpl: typeof fetch = fetch, now: number = Date.now(), settled = false): Promise<RideData | null> {
  let whole = true, soon = false;
  const edge = edgeStore<RideData>("rides");
  const data = await memo<RideData>(KEY, {
    ttl: TTL_MS, now, settled,
    read: (prev) => readRides(prev, fetchImpl, now, () => { whole = false; }, () => { soon = true; }),
    partTtl: () => (soon ? UNSURE_MS : null),
    keep: { ...edge, write: async (v, at) => { if (whole) await edge.write(v, at); } },
  });
  // the T100 race's dates leave a copy read while it was on as soon as staff switch it off (lib/t100.ts): the copy is
  // kept a minute and stands in for a failed read, the switch is asked each time (itself kept a minute, lib/site.ts);
  // a content that cannot be read switches nothing off
  if (!data?.sessions.some((s) => s.kind === "t100r")) return data;
  const content = await loadSiteContent(fetchImpl, now);
  return content === null || t100On(content) ? data : { ...data, sessions: withoutT100(data.sessions) };
}

// ── The Experiences dates of the last seven weeks, for the weekly rides (lib/xp/weekly.ts; the owner, 2026-12-25) ──────────
/** A date that ran: its kind, its day, its first time and whether it was the members'. Nothing else of it is kept. */
export type PastRide = { kind: RideKind; date: string; start: string | null; members: boolean };
export const PAST_DAYS = 49;
const PAST_TTL_MS = 60 * 60_000;
/** The community dates of the last seven weeks that were not called off (never a draft, one deleted, or a kind for a tag's
 *  holders alone), read as anyone may read them and kept an hour: they are over, so they change only when staff correct one.
 *  Empty when they cannot be read. */
export async function loadPastRides(fetchImpl: typeof fetch = fetch, now: number = Date.now()): Promise<PastRide[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  const day = (ms: number) => riyadhClock(new Date(ms)).slice(0, 10), today = day(now);
  const data = await memo<{ rows: PastRide[] }>("rides:past", {
    ttl: PAST_TTL_MS, failTtl: TTL_MS, now, keep: edgeStore<{ rows: PastRide[] }>("rides-past"),
    read: async () => {
      const rows = await sessionRows(fetchImpl, url, key,
        `event_kind=eq.community&session_date=gte.${day(now - PAST_DAYS * 864e5)}&session_date=lt.${today}&status=neq.deleted&order=session_date.desc,id.asc&limit=300`,
        SESSION_COLS, now, { optional: [SESSION_COLS_FBK] });
      if (!Array.isArray(rows)) throw new Error("sessions");
      return { rows: (rows as Row[]).flatMap((r) => {
        const s = r.draft === true || r.cancelled_at != null ? null : toSession(r, true, true);
        return s && listedKind(s) && !TAGGED_KINDS.includes(s.kind) ? [{ kind: s.kind, date: s.date, start: s.times?.[0] ?? null, members: s.members }] : [];
      }) };
    },
  }).catch(() => null);
  return (data?.rows ?? []).filter((r) => r.date < today);
}

/** The kinds whose dates are for the holders of a tag alone (sessions.required_tag_id, read through list_sessions with the
 *  account's token): the Triathlon Youth Session (2026-12-14; lib/tyouth.ts). The site lists such a date only from the
 *  account's own read (taggedRides), never from the public one (loadRides drops them). */
export const TAGGED_KINDS: readonly RideKind[] = ["tyouth"];
export const withoutTagged = <T extends { kind: string }>(sessions: readonly T[]): T[] => sessions.filter((s) => !TAGGED_KINDS.includes(s.kind as RideKind));

/** The tag-gated dates ahead (TAGGED_KINDS) that this signed-in account may see: list_sessions with its token gives a
 *  gated row only to a live holder of its tag (or one holding a booking on it), and a row of such a kind saved without
 *  its tag is not asked for (required_tag_id=not.is.null), so it is shown to nobody. Read for this request alone, never
 *  kept where another visitor could see it; empty with no account, and on any failure. */
export async function taggedRides(account: SessionReader | null, fetchImpl: typeof fetch = fetch, now: number = Date.now()): Promise<RideSession[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !account) return [];
  try {
    const today = riyadhClock(new Date(now)).slice(0, 10);
    const rows = await sessionRows(fetchImpl, url, key,
      `ride_kind=in.(${TAGGED_KINDS.join(",")})&required_tag_id=not.is.null&session_date=gte.${today}&${SESSION_STATUS_SHOWN}&order=session_date.asc,id.asc&limit=50`, SESSION_COLS, now,
      { optional: [...SESSION_GROUPS, SESSION_COLS_OUT, SESSION_COLS_SVC, SESSION_COLS_PUBLISHED, SESSION_COLS_FBK, SESSION_COLS_SPOTS, SESSION_COLS_PUBLIC_AT, SESSION_COLS_ADDONS, SESSION_COLS_SHIRT], account });
    if (!Array.isArray(rows)) return [];
    return (rows as Row[]).map((r) => toSession(r)).filter((x): x is RideSession => x !== null && TAGGED_KINDS.includes(x.kind));
  } catch {
    return [];
  }
}

/** The public rides with this account's tag-gated dates (taggedRides) added, soonest first; the public copy as it is when
 *  there are none. */
export function withTagged(data: RideData | null, tagged: readonly RideSession[]): RideData | null {
  if (!tagged.length) return data;
  const pub = withoutTagged(data?.sessions ?? []);
  const ids = new Set(pub.map((s) => s.id));
  const sessions = [...pub, ...tagged.filter((s) => !ids.has(s.id))]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.times?.[0] ?? "").localeCompare(b.times?.[0] ?? "") || a.id.localeCompare(b.id));
  return { prices: data?.prices ?? [], sessions, ...(data?.others ? { others: data.others } : {}) };
}

/** For tests: forget the cached copy. */
export function resetRides(): void {
  resetMemo(KEY);
  resetSessionColumns();
}
