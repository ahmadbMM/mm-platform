// The server's half of booking on the website (lib/booking.ts has the shared rules): the
// signed-in account as the wizard needs it, and the booking itself, made through the booking
// app's own token-checked functions with the id and token from the account cookie only.
import { applicationHref } from "./application";
import type { Session } from "./account-core";
import {
  EVENT_SEAT_MAX, GROUP_RIDE_MAX, MDT_STOPS, RIDER_TYPES, JCC_ACCOUNT_CAP, addonCap, codeOne, genderRefused, hasRideGroups, heightOk, holderIndex, heightToSize, isRiderType, kidsHeight, maxRiders, mdtDue, needsBike, needsWaiver, noCarbon, ownOffered, ownQ,
  partyRide, pgDue, promoRows, refusalOf, rgOk, unnamedPlace, waiverKind, type AddonItem, type BookAccount, type BookSession, type PgField, type Refusal, type Rider, type RideGroup, waitPlan,
} from "./booking";
import { typeOffered } from "./bike-kinds";
import { NO_KIND, kindStep, ktbusRefusal, readKind, runEntry, runRefusal, runnerAccountOf, triAfter, triEntry, triRefusal, type KindInput } from "./booking-kinds";
import { triTeamErr, triTeamOf, type TriTeamErr } from "./ktri";
import { ktbBikeAsk, ktbFullOf, ktbVehOf, type KtbVeh } from "./ktbus";
import { cleanName } from "./rpc-client";
import type { RpcCall } from "./rpc-types";
import { bizOf } from "./biz";
import { loadSiteContent } from "./site";
import {
  addonIds, outByOf, placesTaken, rideKind, SESSION_COLS_CLOSED, SESSION_COLS_GENDER, SESSION_COLS_OUT, SESSION_COLS_SVC, sessionRows, typeCounts, typeLeftOf, typePlacesOf, waitingByType, waitlistCap,
} from "./rides";
import { sessionGender } from "./session-gender";
import { isOneRide } from "./more";
import { loadRecordSessions } from "./ride-record-data";
import { pastRiders, usualAsks, usualParty } from "./xp/party";
import { riyadhClock } from "./workshop-days";

export type RpcAnswer<T> = { status: number; data: T | null; error: { code?: string; message?: string; details?: string } | null };

/** A booking-app function called with the public key, keeping the database's refusal whole
 *  (code, message and detail: the ride rules name themselves in the detail). `more`: the headers that name the visitor
 *  (lib/account.ts visitorHeaders), for a function the database meters per address. */
export async function rpcCall<T>(...[fn, args, fetchImpl = fetch, more = {}]: [...call: RpcCall, fetchImpl?: typeof fetch, more?: Record<string, string>]): Promise<RpcAnswer<T>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { status: 0, data: null, error: { message: "config" } };
  try {
    const res = await fetchImpl(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json", ...more },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) return { status: res.status, data: null, error: { code: String(body?.code ?? ""), message: String(body?.message ?? ""), details: String(body?.details ?? "") } };
    return { status: res.status, data: body as T, error: null };
  } catch {
    return { status: 0, data: null, error: { message: "network" } };
  }
}

type Row = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const LIVE = ["waiting", "active", "waitlist"];

/** The fields the server holds a booking for (customer_fix_fields), and whether they are only a
 *  community member's birth date and nationality not on file (_commAskOnly). */
export function asksOf(fields: unknown, profile: { birth_date?: unknown; nationality?: unknown }): { asks: string[]; communityOnly: boolean } {
  const list = Array.isArray(fields) ? fields.filter((x): x is string => typeof x === "string") : [];
  const comm = list.length > 0 && list.every((k) => (k === "birth_date" || k === "nationality") && !S(profile[k as "birth_date" | "nationality"]).trim());
  return { asks: comm ? [] : list, communityOnly: comm };
}

/** The account as the wizard reads it, from its own rows (my_bookings), its profile
 *  (customer_profile, already read by getAccount), the community tag and the server's asks. */
export function accountFrom(name: string, profile: Row, rows: Row[], member: boolean, fixFields: unknown): BookAccount {
  const live: Record<string, number> = {};
  const rejected = new Set<string>();
  let count = 0;
  for (const r of rows) {
    const sid = S(r.session_id) || S(r.session_date);
    if (LIVE.includes(S(r.status))) live[sid] = (live[sid] ?? 0) + 1;
    if (r.approval === "rejected") rejected.add(sid);
    if (!["cancelled", "removed"].includes(S(r.status))) count++;
  }
  const hidden = S(profile.hidden_types).split(",").map((x) => x.trim()).filter(Boolean);
  const dp = S(profile.default_pay);
  // 'vip' (rentals migration 20261206120000): a VIP rides free only on a bike we rent, so every rider type but their own
  // bike; a session without a bike books no such type and pays. A VVIP's profile says 'house', every session.
  const house: BookAccount["house"] = dp === "house" ? "all" : dp === "vip" ? RIDER_TYPES.filter((x) => x !== "Own")
    : dp.startsWith("house:") ? dp.slice(6).split(",").map((x) => x.trim()).filter(Boolean) : null;
  const birth = S(profile.birth_date), nationality = S(profile.nationality);
  const { asks, communityOnly } = asksOf(fixFields, profile);
  const h = Number(profile.height);
  // The profile page asks what the account's bookings make due and is not on file (_pgDue: the nationality from the
  // first booking, the birth date from the fourth); a community member's page, what the server asked (_pgOpen's ask).
  const pgAsk: PgField[] = communityOnly
    ? (fixFields as string[]).filter((k) => k === "birth_date" || k === "nationality").map((k): PgField => (k === "birth_date" ? "birth" : "nat"))
    : pgDue({ birth, nationality }, count);
  return {
    name, height: Number.isInteger(h) && h >= 100 && h <= 250 ? h : null, hidden, house, member,
    rejected: [...rejected], live, asks,
    profileGate: communityOnly ? "community" : pgAsk.length ? "profile" : "none",
    pgAsk, count,
    birth, nationality,
    gender: sessionGender(profile.gender), // a session for one gender is booked by that gender alone (2026-10-27)
  };
}

/** The signed-in account's booking context: four reads beside the profile getAccount made (fri_holder: whether it may
 *  book the Friday Ride, 2026-12-10; lib/fri.ts). */
export async function bookingAccount(acct: Session & { name: string; profile?: Row }, fetchImpl: typeof fetch = fetch): Promise<BookAccount> {
  const args = { p_id: acct.id, p_token: acct.token };
  // the member read once more when it failed: a failed one read as "not a member" and the steps showed a member the
  // members' gate
  const memberRead = async () => { const m = await rpcCall<boolean>("community_member", args, fetchImpl); return m.error ? rpcCall<boolean>("community_member", args, fetchImpl) : m; };
  const [rows, member, fix, fri] = await Promise.all([
    rpcCall<Row[]>("my_bookings", args, fetchImpl),
    memberRead(),
    rpcCall<string[]>("customer_fix_fields", args, fetchImpl),
    rpcCall<boolean>("fri_holder", args, fetchImpl),
  ]);
  const mine = Array.isArray(rows.data) ? rows.data : [];
  // The riders of its last circuit booking and the people of its past ones (lib/xp/party.ts), each date's kind read as the
  // account may see it; a read that fails leaves them out, and the steps ask everything as they always did.
  const asks = usualAsks(mine);
  const [kinds, wlAlso, applied] = await Promise.all([asks.length ? loadRecordSessions(asks, acct, fetchImpl).catch(() => null) : null, wlAlsoReady(args, mine, fetchImpl),
    member.data === false ? rpcCall<unknown>("customer_community_me", args, fetchImpl).then((r) => applicationHref(r.data), () => null) : null]);
  const past = pastRiders(mine, acct.name, riyadhClock(new Date()).slice(0, 10));
  const usual = kinds ? usualParty(mine, acct.name, (id) => kinds.get(id)?.kind === "jcc") : [];
  return {
    ...accountFrom(acct.name, acct.profile ?? {}, mine, member.data === true, fix.data), fri: fri.data === true, ...(applied ? { applied } : {}),
    ...(past.length ? { past } : {}), ...(usual.length ? { usual } : {}), ...(wlAlso ? { wlAlso: true as const } : {}),
  };
}

// ── The other bikes a waiting rider would take (booking_wl_also, the booking app's 2026-12-27 migration) ─────────
/** Asked once of a database seen without it, again after ten minutes; one that has it is not asked again. */
let alsoSeen: { on: boolean; at: number } | null = null;
/** Whether the database keeps them: an account's rows say so (their wl_also column), else the function itself, asked about
 *  no booking at all. Any doubt reads as no, and the steps then offer nothing they could not save. */
async function wlAlsoReady(args: { p_id: string; p_token: string }, rows: Row[], fetchImpl: typeof fetch): Promise<boolean> {
  if (rows.length) return "wl_also" in rows[0];
  if (alsoSeen && (alsoSeen.on || Date.now() - alsoSeen.at < 6e5)) return alsoSeen.on;
  const r = await rpcCall<unknown>("booking_wl_also", { ...args, p_entry_id: "", p_also: null }, fetchImpl);
  if (r.status === 0 || r.status >= 500) return false;
  alsoSeen = { on: !r.error, at: Date.now() };
  return alsoSeen.on;
}
type AlsoRow = { id: string; status: string; type: string; size: string | null; price: number | null };
/** Saves, for each row just booked that waits, the other bikes its rider named, each with its frame size (`also`: by
 *  rider, in the booking's order). A row the database seats at once comes back in `seated` as it now stands; `lost`: at least
 *  one was not saved, which the booked screen says (never for a row that is gone or no longer waits). */
export async function saveAlso(args: { p_id: string; p_token: string }, booked: readonly Booked[], riders: readonly Pick<Rider, "height" | "type">[], also: readonly (readonly string[])[], fetchImpl: typeof fetch = fetch): Promise<{ lost: boolean; seated: AlsoRow[] }> {
  let lost = false;
  const seated: AlsoRow[] = [];
  for (const [i, b] of booked.entries()) {
    const types = (also[i] ?? []).filter((t) => t !== riders[i]?.type);
    if (b.status !== "waitlist" || !types.length) continue;
    const h = parseInt(riders[i]?.height ?? "", 10);
    const r = await rpcCall<Row>("booking_wl_also", { ...args, p_entry_id: b.id, p_also: Object.fromEntries(types.map((t) => [t, heightToSize(h, t)])) }, fetchImpl);
    if (r.error || r.data?.ok !== true) { if (r.error || S(r.data?.error) !== "gone") lost = true; continue; }
    if (S(r.data.status) === "waiting") {
      const price = Number(r.data.price);
      seated.push({ id: b.id, status: "waiting", type: S(r.data.type_preference), size: S(r.data.size) || null, price: r.data.price != null && Number.isFinite(price) ? price : null });
    }
  }
  return { lost, seated };
}

// ── The booking ──────────────────────────────────────────────────────────────────────────────

/** What the wizard sends: the ride, each rider, the group, the add-ons, the code it applied (and
 *  which type it is for, to know which riders carry it), and the waiver's tick. Never a price. */
export type BookInput = {
  sessionId: string;
  riders: Rider[];
  group: RideGroup | null;
  addons: { id: string; qty: number }[];
  promo: { code: string; appliesTo: string | null } | null;
  waiver: boolean;
  /** Pay online now (the rider's choice where paying now is optional; always, where it is required). */
  payNow: boolean;
  /** Let the account's wallet pay what it can first (the review's Wallet switch). */
  wallet: boolean;
  /** The rider is booking a place, not knowingly joining a full session's waitlist (rentals 20261111030000): a place
   *  another device took first is refused (PLACE_GONE) rather than turned into a waitlist place, and the rider chooses. */
  seatOnly: boolean;
  /** A kind's own answers (lib/booking-kinds.ts: a run's distance and its runner's agreement), all unanswered for a kind
   *  that asks none. */
  kind?: KindInput;
  /** One of several dates booked in one go (POST /api/booking `more`): a circuit night open to everyone, nothing else. */
  several?: true;
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;
/** The request body, cleaned: anything malformed is null. */
export function readInput(b: unknown): BookInput | null {
  if (!b || typeof b !== "object") return null;
  const o = b as Record<string, unknown>;
  const sessionId = S(o.sessionId);
  if (!ID.test(sessionId)) return null;
  if (!Array.isArray(o.riders) || o.riders.length < 1 || o.riders.length > 10) return null;
  const riders: Rider[] = [];
  for (const x of o.riders) {
    if (!x || typeof x !== "object") return null;
    const r = x as Record<string, unknown>;
    const type = S(r.type);
    // "Any" is the Saturday ride's "No" to "Do you own a bike?" (checkBooking refuses it on every other ride)
    if (type && type !== "Any" && !isRiderType(type)) return null;
    riders.push({ name: cleanName(S(r.name)).slice(0, 60), height: String(r.height ?? "").trim().slice(0, 3), type: (type || "") as Rider["type"], ...(r.wait === true ? { wait: true as const } : {}) });
  }
  const group = rgOk(o.group) ? o.group : null;
  const addons: BookInput["addons"] = [];
  if (Array.isArray(o.addons)) {
    for (const a of o.addons.slice(0, 20)) {
      const id = S((a as Record<string, unknown>)?.id), qty = Number((a as Record<string, unknown>)?.qty);
      if (ID.test(id) && Number.isInteger(qty) && qty >= 1 && qty <= 20 && !addons.some((x) => x.id === id)) addons.push({ id, qty });
    }
  }
  let promo: BookInput["promo"] = null;
  if (o.promo && typeof o.promo === "object") {
    const p = o.promo as Record<string, unknown>;
    const code = S(p.code).trim();
    if (/^[A-Za-z0-9_-]{1,40}$/.test(code)) promo = { code, appliesTo: isRiderType(p.appliesTo) ? p.appliesTo : null };
  }
  return { sessionId, riders, group, addons, promo, waiver: o.waiver === true, payNow: o.payNow === true, wallet: o.wallet === true, seatOnly: o.seatOnly === true, ...(o.kind && typeof o.kind === "object" ? { kind: readKind(o.kind) } : {}) };
}

/** The session the booking is for, read fresh (never the page's cached copy). */
export type LiveSession = Pick<BookSession, "id" | "date" | "kind" | "community" | "members" | "free" | "approval" | "seat" | "capacity" | "wlCap" | "addons" | "gender" | "closedTypes" | "one"> & { full: boolean; open: boolean; day: string; typePlaces?: Record<string, number>; outBy?: Record<string, number> };
export function liveSession(r: Row, today: string): LiveSession | null {
  if (!ID.test(S(r.id)) || !/^\d{4}-\d{2}-\d{2}$/.test(S(r.session_date))) return null;
  const kind = rideKind(r);
  // the National Day ride is never a community ride, whatever its row says (the booking app's _isCommunity, lib/rides.ts
  // toSession, lib/booking-xp.ts bookSessionOf): a party of three is booked whole, with no approval and no members' gate
  const community = r.event_kind === "community" && kind !== "snd96";
  const approval = community && r.needs_approval !== false;
  const cap = Number(r.capacity) || 0, spots = Number(r.spots) || 0;
  const places = (approval ? spots || cap : cap) || 12;
  const free = community && r.paid_ride !== true;
  const price = Number(r.price);
  return {
    id: S(r.id), date: S(r.session_date), kind, community, members: community && r.open_to_all !== true, free, approval,
    // an event's seat, and the Tee Painting Workshop's place (2026-11-23), at the session's own price
    seat: kind === "event" || kind === "paint" ? (free ? 0 : Number.isFinite(price) && price > 0 ? price : 0) : null,
    // the waitlist's cap on the database's own base (_wl_cap_guard: spots, else capacity, for every session)
    capacity: places, wlCap: waitlistCap(r.bike_slots, spots || cap), addons: addonIds(r.addons),
    full: r.status === "full", open: (r.status === "open" || r.status === "full") && S(r.session_date) >= today, day: S(r.day),
    gender: sessionGender(r.gender_only), // men only, women only or mixed (null; the owner, 2026-10-27)
    // the bike types staff closed on it (2026-11-03): read fresh, so a type closed since the page was drawn is refused here
    closedTypes: Array.isArray(r.closed_types) ? r.closed_types.filter((x): x is string => typeof x === "string") : [],
    // each type's own places and its bikes out, where the database counts them (_type_full_guard: never on a session
    // whose needs_approval is true, a community ride or not)
    ...((tp) => (tp && !approval && r.needs_approval !== true ? { typePlaces: tp, outBy: outByOf(r) } : {}))(typePlacesOf(r.bike_slots)),
    // a Friday Ride date that is one ride (bike_slots._one, 2026-12-21): no option to pick, booked with no ride group
    ...(isOneRide(kind, r.bike_slots) ? { one: true as const } : {}),
  };
}

/** `detail`: the type a type_closed is about, as the database's own TYPE_CLOSED names it. */
export type Checked = { ok: true; riders: Rider[] } | { ok: false; error: Refusal; detail?: string };
/** The booking app's checks before it books (submitReg), with the account's own rows: the ride
 *  is still on, it is for the account's gender (a session for men only or women only, the owner,
 *  2026-10-27), the party fits, each rider is complete, the waiver is ticked, the account holds
 *  nothing on this ride yet and was not turned down for it. */
export function checkBooking(input: BookInput, s: LiveSession, acct: Pick<BookAccount, "name" | "live" | "rejected" | "gender">, cap: number = JCC_ACCOUNT_CAP, seatMax: number = EVENT_SEAT_MAX, groupMax: number = GROUP_RIDE_MAX): Checked {
  if (!s.open) return { ok: false, error: "closed" };
  const sg = genderRefused(s, acct.gender);
  if (sg) return { ok: false, error: sg };
  if (acct.rejected.includes(s.id)) return { ok: false, error: "rejected" };
  if ((acct.live[s.id] ?? 0) > 0) return { ok: false, error: "already" };
  const booked = acct.live[s.id] ?? 0;
  let riders = input.riders;
  // one place per member: never a party, but for a party ride (_partyRide: a ticketed event's seats, the Farm House Night's
  // family, a Petromin night's guest), up to its cap, as the booking app and the database's _group_ride_cap allow
  if (s.community && !partyRide(s)) riders = riders.slice(0, 1);
  if (riders.length > maxRiders(s, booked, cap, seatMax, groupMax)) return { ok: false, error: s.kind === "petromin" || s.kind === "wed" ? "group_cap" : "cap" };
  // a ride with groups (the Saturday ride's, the Friday Ride's two options since 2026-12-20) takes one of its own: the
  // database refuses a Friday booking without one (BAD_INPUT, ride_group), but on a one-ride Friday date (_one, 2026-12-21)
  if (hasRideGroups(s) && !rgOk(input.group, s)) return { ok: false, error: "invalid" };
  if (needsBike(s)) {
    for (const [i, r] of riders.entries()) {
      if (!heightOk(r.height)) return { ok: false, error: "invalid" };
      if (!r.type) return { ok: false, error: "pick_type" };
      // a Kids bike only up to 144 cm (validateRiders in the browser; the owner, 2026-11-10): the server says it too
      if (r.type === "Kids" && !kidsHeight(r.height)) return { ok: false, error: "invalid" };
      // "Any" is staff's to give, but for the Saturday ride's "No, I do not own a bike" (ownQ), which staff turn into a
      // real bike at check-in: no type of its own to be closed
      if (r.type === "Any" && !ownQ(s)) return { ok: false, error: "pick_type" };
      if (r.type === "Own" && !ownOffered(s)) return { ok: false, error: "pick_type" };
      // a type staff closed on this date (sessions.closed_types), as _type_closed_guard refuses it
      if (r.type !== "Own" && r.type !== "Any" && !typeOffered({ noCarbon: noCarbon(s), closedTypes: s.closedTypes }, r.type) && !(noCarbon(s) && r.type === "Road Carbon")) return { ok: false, error: "type_closed", detail: r.type };
      if (riders.length > 1 && !(r.name || (i === 0 ? acct.name : ""))) return { ok: false, error: "invalid" };
    }
    // carbon is off every community ride but Petromin (the app turns a carried-over pick into Road)
    if (noCarbon(s)) riders = riders.map((r) => (r.type === "Road Carbon" ? { ...r, type: "Road" } : r));
  }
  // a party's other places carry their own names, on a ride or at an event alike
  if (!needsBike(s) && unnamedPlace(riders, acct.name) >= 0) return { ok: false, error: "invalid" };
  if (needsWaiver(s) && !input.waiver) return { ok: false, error: "waiver" };
  return { ok: true, riders };
}

/** The rows customer_create_booking takes (entryToDB): no price - the database sets every one. */
export function bookingEntries(input: BookInput, riders: Rider[], s: LiveSession, acct: Pick<BookAccount, "name" | "house">, waiverVersion: string | null): Row[] {
  // a personal one-use code rides on rider 1's row alone (its kind read off the code here, never the browser's word)
  const tagged = promoRows(input.promo && { ...input.promo, one: codeOne(input.promo.code) }, s, riders, acct);
  const bike = needsBike(s);
  const now = new Date().toISOString();
  return riders.map((r, i) => {
    const h = parseInt(r.height, 10);
    const row: Row = {
      name: r.name || (i === 0 ? acct.name : ""),
      size: bike && heightOk(h) ? heightToSize(h, r.type) : "",
      height: bike && heightOk(h) ? h : null,
      type_preference: bike ? r.type : "None",
      paid: false,
      session_id: s.id,
      session_day: s.day,
      session_date: s.date,
      queue_num: 0,
      status: s.full ? "waitlist" : "waiting",
      registered_at: now,
      walk_in: false,
      promo_code: tagged[i] && input.promo ? input.promo.code : null,
    };
    if (s.approval) row.approval = "pending";
    // a place asked for (seatOnly): a database with 20261111030000 refuses PLACE_GONE instead of seating it on the waitlist;
    // an older one ignores the key
    // never for a rider who chose a full type's waitlist: asked rider by rider (rentals 20261215150000)
    if (input.seatOnly && !s.full && !r.wait) row.seat_only = true;
    if (waiverVersion) row.waiver_version = waiverVersion;
    if (i === 0 && hasRideGroups(s) && rgOk(input.group, s)) row.ride_group = input.group;
    // a kind's own answers on its row (lib/booking-kinds.ts): a run's distance, its runner's agreement
    Object.assign(row, runEntry(s, input.kind ?? NO_KIND), triEntry(s, input.kind ?? NO_KIND));
    return row;
  });
}

/** The waiver text's version (WAIVER_VERSION / SWIM_WAIVER_VERSION / ACTIVITY_WAIVER_VERSION): every rider row carries the
 *  wording it was agreed under. Bump it with the app's whenever the text changes. v4 since the merge of main's c85fe21c (the
 *  booking app's 46689058, 2026-11-13: the sentence a booking for other people needs), whose migration 20261114160000
 *  refuses an older one (WAIVER_OUTDATED); the same words and versions as content/waivers.ts. */
export const WAIVER_VERSION = "2026-11-v4";
export const SWIM_WAIVER_VERSION = "swim-2026-11-v4";
export const ACTIVITY_WAIVER_VERSION = "activity-2026-11-v4";
/** The Farm House Night's own waiver (FARM_WAIVER_VERSION, 2026-11-13) and the Blood Donation event's, a donor's and a
 *  visitor's own wording (BLD_WAIVER_VERSION, BLD_VIS_WAIVER_VERSION, 2026-11-05). */
export const FARM_WAIVER_VERSION = "farm-2026-11-v1";
export const BLD_WAIVER_VERSION = "blood-2026-11-v1";
export const BLD_VIS_WAIVER_VERSION = "blood-2026-11-v2";
const WAIVER_VERSIONS = { bike: WAIVER_VERSION, swim: SWIM_WAIVER_VERSION, activity: ACTIVITY_WAIVER_VERSION, farm: FARM_WAIVER_VERSION, blood: BLD_WAIVER_VERSION } as const;
/** `visitor`: a Blood Donation visitor, who agrees to the visitor's wording. */
export const waiverVersionFor = (s: Pick<BookSession, "kind">, visitor = false): string | null =>
  (!needsWaiver(s) ? null : waiverKind(s) === "blood" && visitor ? BLD_VIS_WAIVER_VERSION : WAIVER_VERSIONS[waiverKind(s)]);

/** How many places the session has left and how many are on its waitlist, by count (queue_public). */
async function counts(sessionId: string, fetchImpl: typeof fetch): Promise<{ taken: number | null; waitlisted: number | null }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { taken: null, waitlisted: null };
  const wl = async () => {
    try {
      const res = await fetchImpl(`${url}/rest/v1/queue_public?select=id&session_id=eq.${sessionId}&status=eq.waitlist`, {
        method: "HEAD", headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: "count=exact" }, cache: "no-store", signal: AbortSignal.timeout(3000),
      });
      const m = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "");
      return res.ok && m ? Number(m[1]) : null;
    } catch { return null; }
  };
  const [taken, waitlisted] = await Promise.all([placesTaken(fetchImpl, url, key, sessionId), wl()]);
  return { taken, waitlisted };
}

/** A capped waitlist that is full refuses rather than seats riders past its cap (waitlistRoom):
 *  a booking that needs a place goes to the waitlist when staff marked the ride full, or (a ride
 *  nobody approves) when the places left cannot seat every rider who needs a bike. Only those
 *  riders go on it: a rider on their own bike takes no place (submitReg's _needSeats; bug hunt
 *  2026-11-10, app12-1: a party with an own bike was refused as "waitlist full"). */
export function waitlistRefused(s: Pick<LiveSession, "full" | "approval" | "capacity" | "wlCap">, need: number, taken: number | null, waitlisted: number | null, waits = 0): boolean {
  if (s.wlCap == null) return false;
  // `waits`: the riders among them who wait for their full type (2026-12-15); only the others ask for a place
  const seats = need - waits;
  const toWaitlist = seats > 0 && (s.full || (!s.approval && taken != null && s.capacity - taken < seats));
  const join = waits + (toWaitlist ? seats : 0);
  return join > 0 && waitlisted != null && s.wlCap - waitlisted < join;
}

export type Booked = { id: string; queue_num: number | null; status: string; waitlist_num: number | null; price: number | null };
/** A relay team started or joined with a KAUST Triathlon booking: its code, or why it could not be. */
export type TriAfterResult = { op: "new" | "join"; team: string } | { op: "new" | "join"; error: TriTeamErr };
export type BookResult =
  | { ok: true; booked: Booked[]; rows: Row[]; addonsSaved: boolean; session: LiveSession; lockerSay?: string; tri?: TriAfterResult }
  /** `detail`: the database's own detail where the words need it (MEMBERS_FIRST's time, GROUP_CAP's number). */
  /** `typeLeft`: a place refused because a bike type filled, not the ride: the places of each type as they are now. */
  | { ok: false; error: Refusal; detail?: string; typeLeft?: Record<string, number> };

/** What a booking is checked against, read fresh: the account's own rows (my_bookings) and the sessions booked. Several
 *  dates share one read (makeSeveral): each booking adds the rows it made to `rows`, so the next one's checks count them,
 *  and `height` says the account's first height is saved already. */
type BookRead = { rows: Row[]; sess: Row[]; height?: true };
async function bookRead(acct: Session, ids: readonly string[], fetchImpl: typeof fetch): Promise<BookRead | { error: Refusal }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { error: "generic" };
  try {
    const [rows, sess] = await Promise.all([
      rpcCall<Row[]>("my_bookings", { p_id: acct.id, p_token: acct.token }, fetchImpl),
      // read for the account (list_sessions with its token): a session for men only or women only is the
      // database's to hand out, to that gender alone or an account holding a booking on it (2026-10-27)
      sessionRows(fetchImpl, url, key, ids.length > 1 ? `id=in.(${ids.join(",")})` : `id=eq.${ids[0]}`, "id,session_date,day,status,title,ride_kind,event_kind,bike_slots,open_to_all,paid_ride,capacity,needs_approval,spots,addons", Date.now(),
        { optional: [SESSION_COLS_GENDER, SESSION_COLS_CLOSED, SESSION_COLS_OUT, SESSION_COLS_SVC], account: acct }),
    ]);
    if (!Array.isArray(rows.data)) {
      // my_bookings answers no rows (never an error) for a token it no longer takes, and the route checked the token
      // with customer_profile: an error here is the database's or the way's, not a sign-in that ended, unless it says so
      const ended = rows.status === 401 || rows.status === 403 || /STALE_SESSION/.test(`${rows.error?.code ?? ""} ${rows.error?.message ?? ""}`);
      return { error: ended ? "signin" : "generic" };
    }
    return { rows: rows.data, sess: Array.isArray(sess) ? (sess as Row[]) : [] };
  } catch {
    return { error: "generic" };
  }
}

/** Books the ride: the checks, the booking (customer_create_booking), then the add-ons on the
 *  account holder's row and their stock (customer_booking_update, customer_addon_stock), the
 *  first height kept on the account (customer_set_height), and the rows as my_bookings has them.
 *  `shared`: one of several dates (makeSeveral), whose reads are made once for them all. */
export async function makeBooking(acct: Session & { name: string; profile?: Row }, input: BookInput, today: string, fetchImpl: typeof fetch = fetch, visitor: Record<string, string> = {}, shared?: BookRead): Promise<BookResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { ok: false, error: "generic" };
  const args = { p_id: acct.id, p_token: acct.token };
  const read = shared ?? (await bookRead(acct, [input.sessionId], fetchImpl));
  if ("error" in read) return { ok: false, error: read.error };
  const rowsNow = read.rows;
  const sessRow = (shared ? read.sess.find((r) => S(r.id) === input.sessionId) : read.sess[0]) ?? null;
  const s = sessRow ? liveSession(sessRow, today) : null;
  if (!s) return { ok: false, error: "closed" };
  if (input.several && (s.kind !== "jcc" || s.gender || s.members || s.approval)) return { ok: false, error: "invalid" };
  const profile = acct.profile ?? {};
  const a = accountFrom(acct.name, profile, rowsNow, false, []);
  // the riders per account admins set in the booking app (Settings > Business), as _group_ride_cap reads it
  const biz = bizOf(await loadSiteContent());
  const checked = checkBooking(input, s, a, biz.jccAccountCap, biz.eventSeatMax, biz.groupRideMax);
  if (!checked.ok) return checked;
  const riders = checked.riders;
  // on a Petromin night a rider on their own bike needs a place like anyone else (the booking app's _ownTakesPlace)
  const need = needsBike(s) && s.kind !== "petromin" ? riders.filter((r) => r.type !== "Own").length : riders.length;
  // a place asked for on a session staff have marked full since the page was read: gone, and the rider chooses. A party
  // all on their own bikes takes no place (the database books it as on a session that is not full; bug hunt 2026-11-18)
  if (input.seatOnly && s.full && need > 0) return { ok: false, error: "place_gone" };
  let member = false;
  if (s.kind === "fri") {
    // the Friday Ride (lib/fri.ts): a holder of its tag books it, member or not; anyone else is told what they lack, a
    // non-member the membership (the community application) and a member the tag (2026-12-13; the database's
    // MEMBERS_ONLY and FRI_TAG, 20261213190000)
    const h = await rpcCall<boolean>("fri_holder", args, fetchImpl);
    if (h.data !== true) {
      if (h.status === 0 || h.error) return { ok: false, error: "generic" };
      const m = await rpcCall<boolean>("community_member", args, fetchImpl);
      if (m.status === 0 || m.error) return { ok: false, error: "generic" };
      return { ok: false, error: m.data === true ? "fri_tag" : "members" };
    }
  } else if (s.members) {
    const m = await rpcCall<boolean>("community_member", args, fetchImpl);
    // a Petromin night is its tag holders' too (petromin_member; the database's _community_booking_gate lets a holder
    // onto a ride whose kind is petromin, and nowhere else members-only)
    const pm = m.data !== true && s.kind === "petromin" ? await rpcCall<boolean>("petromin_member", args, fetchImpl) : null;
    const holder = pm?.data === true;
    // a read that failed (a timeout, the limiter's 429, a 5xx) is "try again", never "members only" to a member
    if (m.data !== true && !holder) return { ok: false, error: m.status === 0 || m.error || pm?.error ? "generic" : "members" };
    member = m.data === true;
  }
  // A kind with questions of its own (lib/booking-kinds.ts) is checked here as the booking app checks its step, against
  // the account as the database holds it now - never against what the browser says it saved.
  if (kindStep(s) === "runner") {
    const em = await rpcCall<Row[]>("customer_emergency", args, fetchImpl);
    if (!Array.isArray(em.data)) return { ok: false, error: "generic" };
    const no = runRefusal(s, runnerAccountOf(profile, em.data[0]), input.kind ?? NO_KIND);
    if (no) return { ok: false, error: no };
  }
  if (kindStep(s) === "tri") {
    const k = input.kind ?? NO_KIND;
    // a visitor's place is a Community member's alone, also on a date open to everyone (_ktri_entry_guard NOT_MEMBER)
    if (!member && k.tri?.race === "visitor") {
      const m = await rpcCall<boolean>("community_member", args, fetchImpl);
      if (m.error) return { ok: false, error: "generic" };
      member = m.data === true;
    }
    const no = triRefusal(s, k, member);
    if (no) return { ok: false, error: no };
  }
  if (kindStep(s) === "ktbus") {
    const no = ktbusRefusal(s, input.kind ?? NO_KIND);
    if (no) return { ok: false, error: no };
  }
  if (s.wlCap != null) {
    const [c, ty] = await Promise.all([counts(s.id, fetchImpl), s.typePlaces ? typeCounts(fetchImpl, url, key, s.id, s.kind === "petromin") : null]);
    const { tw } = ty ? waitPlan({ kind: s.kind, typeLeft: typeLeftOf(s, ty) }, riders) : { tw: [] };
    const taken = ty ? ty.taken - waitingByType(s, ty) : c.taken;
    if (waitlistRefused(s, need, taken, c.waitlisted, s.full ? 0 : tw.filter(Boolean).length)) return { ok: false, error: "waitlist_full" };
  }
  let booked: Booked[];
  // A booking write that gave no answer (the 8 s limit, the network) may still have been made: the database carries on
  // after the caller is gone. The account's rows are read once more, and live rows on the session that were not there
  // before are the booking, so the rider gets the ticket and the add-ons instead of an error for a booking that exists.
  const landed = async (sessions: string[]): Promise<Booked[]> => {
    const had = new Set(rowsNow.map((r) => S(r.id)));
    const again = await rpcCall<Row[]>("my_bookings", args, fetchImpl);
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return (Array.isArray(again.data) ? again.data : [])
      .filter((r) => S(r.id) && !had.has(S(r.id)) && sessions.includes(S(r.session_id) || S(r.session_date)) && LIVE.includes(S(r.status)))
      .map((r) => ({ id: S(r.id), queue_num: num(r.queue_num), status: S(r.status), waitlist_num: num(r.waitlist_num), price: num(r.price) }));
  };
  if (kindStep(s) === "ktbus") {
    // KAUST Triathlon Transport (2026-12-02 evening: the bus and the van are two sessions of 15 each): ONE call books it on
    // the date's pair, the option and the gate answer with it (customer_book_kt_trans): a bus row, a van row, or both linked
    // by kt_pair, each priced by the database; BUS_FULL / VAN_FULL / ONE_PER_SESSION / NOT_MEMBER are its refusals
    const k = input.kind ?? NO_KIND;
    const pair = await ktbPairOf(s, acct, fetchImpl);
    const made = await rpcCall<{ entries?: unknown }>("customer_book_kt_trans", { ...args, p_bus: pair.bus, p_van: pair.van, p_opt: k.ktbus, p_gate: k.ktGate, p_waiver: waiverVersionFor(s), p_bike: ktbBikeAsk(k.ktbus) ? k.ktBike ?? null : null }, fetchImpl);
    if (made.error && made.status === 0) booked = await landed([pair.bus, pair.van]);
    else if (made.error) return { ok: false, error: refusalOf(made.error) };
    else booked = ktbBookedOf(made.data);
  } else {
    const entries = bookingEntries(input, riders, s, a, waiverVersionFor(s));
    const made = await rpcCall<Booked[]>("customer_create_booking", { ...args, p_entries: entries }, fetchImpl);
    if (made.error && made.status !== 0 && refusalOf(made.error) === "place_gone" && s.typePlaces) {
      // The type filled, not the ride (the booking app's submitReg, 2026-12-15): said with the places as they are now, so the
      // review marks who waits and Book books it so.
      const ty = await typeCounts(fetchImpl, url, key, s.id, s.kind === "petromin");
      if (ty) {
        const typeLeft = typeLeftOf(s, ty), { tw } = waitPlan({ kind: s.kind, typeLeft }, riders);
        const seats = riders.filter((r, i) => r.type !== "Own" && !tw[i]).length;
        const out = Object.values(s.outBy ?? {}).reduce((a, n) => a + n, 0);
        if (tw.some((w, i) => w && !riders[i].wait) && s.capacity - out - (ty.taken - waitingByType(s, ty)) >= seats) return { ok: false, error: "place_gone", typeLeft };
      }
    }
    if (made.error && made.status === 0) booked = await landed([s.id]);
    else if (made.error) return { ok: false, error: refusalOf(made.error), ...(made.error.details ? { detail: String(made.error.details).slice(0, 80) } : {}) };
    else booked = Array.isArray(made.data) ? made.data : [];
  }
  if (!booked.length) return { ok: false, error: "generic" };

  // The add-ons ride on the account holder's row; a booking that landed on the waitlist reserves
  // no stock (the app's own rule). A free ride sells none.
  let addonsSaved = true;
  const picks = s.free ? [] : input.addons.filter((x) => s.addons.includes(x.id)).map((x) => ({ id: x.id, qty: Math.min(x.qty, addonCap({ qty: 20 })) }));
  if (picks.length) {
    const w = await rpcCall<boolean>("customer_booking_update", { ...args, p_entry_id: booked[0].id, p_patch: { addons: JSON.stringify(picks) } }, fetchImpl);
    addonsSaved = !w.error && w.data === true;
    if (addonsSaved && booked[0].status !== "waitlist") {
      await rpcCall<boolean>("customer_addon_stock", { ...args, p_items: picks.map((x) => ({ id: x.id, delta: -x.qty })) }, fetchImpl);
    }
  }
  // The first height a rider gives is kept on the account, so the next booking starts from it.
  const self = holderIndex(a.name, riders);
  const h0 = self >= 0 ? parseInt(riders[self]?.height ?? "", 10) : NaN;
  if (needsBike(s) && !a.height && !read.height && heightOk(h0)) {
    await rpcCall<boolean>("customer_set_height", { ...args, p_height: h0 }, fetchImpl);
    read.height = true;
  }
  // The KAUST Triathlon, right after the booking as the booking app does it (_ktSaveRace, _ktTeamAfter): the race on each
  // row, and on a relay the team started or joined. A write that fails undoes nothing: the ticket asks again.
  let tri: TriAfterResult | undefined;
  if (kindStep(s) === "tri") {
    const next = triAfter(input.kind ?? NO_KIND);
    if (next.race) for (const b of booked) await rpcCall<boolean>("customer_set_tri_race", { ...args, p_entry_id: b.id, p_race: next.race }, fetchImpl);
    if (next.team) {
      const r = await rpcCall<{ team?: unknown }>("customer_tri_team", { ...args, p_entry_id: booked[0].id, p_op: next.team.op, p_code: next.team.code, p_legs: next.team.legs }, fetchImpl, visitor);
      const code = r.error ? null : triTeamOf(r.data?.team);
      tri = code ? { op: next.team.op, team: code } : { op: next.team.op, error: r.status === 0 ? "generic" : triTeamErr(`${r.error?.message ?? ""} ${r.error?.details ?? ""}`) };
    }
  }
  if (shared) return { ok: true, booked, rows: [], addonsSaved, session: s }; // makeSeveral reads every date's rows at once
  const rows = await rowsOf(args, new Set(booked.map((b) => b.id)), fetchImpl);
  return { ok: true, booked, rows, addonsSaved, session: s, ...(tri ? { tri } : {}) };
}
/** The rows just booked as my_bookings has them, with one more read when it failed: the confirmation draws a ticket for
 *  every row it returns (bug hunt 2026-11-10). */
async function rowsOf(args: { p_id: string; p_token: string }, ids: ReadonlySet<string>, fetchImpl: typeof fetch): Promise<Row[]> {
  let after = await rpcCall<Row[]>("my_bookings", args, fetchImpl);
  if (!Array.isArray(after.data)) after = await rpcCall<Row[]>("my_bookings", args, fetchImpl);
  return (Array.isArray(after.data) ? after.data : []).filter((r) => ids.has(S(r.id)));
}

export type SeveralFail = { id: string; error: Refusal; detail?: string; typeFull?: true };
/** Several dates in one go, as the booking app's _mdtSubmit: one after another, each its own booking through makeBooking,
 *  asking for a place (a date that filled meanwhile is refused, never waitlisted), with no add-ons and no code. The dates
 *  booked stand; the others come back with their refusal. `ask`: a detail the dates themselves make due before the last of
 *  them (lib/booking.ts mdtDue): the database would refuse from that date on, so none is booked until it is given. */
export async function makeSeveral(acct: Session & { name: string; profile?: Row }, input: BookInput, ids: readonly string[], today: string, fetchImpl: typeof fetch = fetch): Promise<{ made: Extract<BookResult, { ok: true }>[]; failed: SeveralFail[]; ask?: PgField[] }> {
  const made: Extract<BookResult, { ok: true }>[] = [];
  const failed: SeveralFail[] = [];
  const riders = input.riders.map((r): Rider => ({ name: r.name, height: r.height, type: r.type })); // nobody waits for a full type
  const all = (error: Refusal): SeveralFail[] => ids.map((id) => ({ id, error }));
  const read = await bookRead(acct, ids, fetchImpl);
  if ("error" in read) return { made, failed: all(read.error) };
  const ask = mdtDue(accountFrom(acct.name, acct.profile ?? {}, read.rows, false, []), riders.length, ids.length);
  if (ask.length) return { made, failed: all("fix_first"), ask };
  for (const [i, sessionId] of ids.entries()) {
    const r = await makeBooking(acct, { ...input, sessionId, riders, addons: [], promo: null, seatOnly: true, several: true }, today, fetchImpl, {}, read);
    if (r.ok) {
      made.push(r);
      read.rows.push(...r.booked.map((b): Row => ({ id: b.id, session_id: r.session.id, session_date: r.session.date, status: b.status })));
      continue;
    }
    failed.push({ id: sessionId, error: r.error, ...(r.detail ? { detail: r.detail } : {}), ...(r.typeLeft ? { typeFull: true as const } : {}) });
    if (MDT_STOPS.includes(r.error)) { for (const id of ids.slice(i + 1)) failed.push({ id, error: r.error }); break; }
  }
  if (made.length) {
    const rows = await rowsOf({ p_id: acct.id, p_token: acct.token }, new Set(made.flatMap((m) => m.booked.map((b) => b.id))), fetchImpl);
    for (const m of made) m.rows = rows.filter((r) => m.booked.some((b) => b.id === S(r.id)));
  }
  return { made, failed };
}

/** KAUST Triathlon Transport's pair for a date (2026-12-02 evening): its bus session and its van session, both ride_kind
 *  'ktbus' on the same day told apart by bike_slots._veh, read fresh; '<date>-kb' and '<date>-kv' when the read finds none. */
export async function ktbPairOf(s: { id: string; date: string }, acct?: Session, fetchImpl: typeof fetch = fetch): Promise<{ bus: string; van: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let rows: Row[] = [];
  if (url && key && /^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
    try {
      const got = await sessionRows(fetchImpl, url, key, `ride_kind=eq.ktbus&session_date=eq.${s.date}`, "id,session_date,status,ride_kind,event_kind,bike_slots", Date.now(), acct ? { account: acct } : {});
      rows = Array.isArray(got) ? (got as Row[]) : [];
    } catch { rows = []; }
  }
  const of = (v: KtbVeh) => rows.find((r) => ktbVehOf(r.bike_slots) === v && S(r.id))?.id as string | undefined;
  const base = /-kv$/.test(s.id) ? s.id.replace(/-kv$/, "") : /-kb$/.test(s.id) ? s.id.replace(/-kb$/, "") : s.date;
  return { bus: of("bus") ?? `${base}-kb`, van: of("van") ?? `${base}-kv` };
}
/** customer_book_kt_trans's {entries:[{id, session_id, kt_trans, price}]} as the booking route reads its rows. */
export function ktbBookedOf(v: unknown): Booked[] {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const list = Array.isArray(o.entries) ? o.entries : [];
  return list.filter((e): e is Record<string, unknown> => !!e && typeof e === "object" && typeof (e as Record<string, unknown>).id === "string")
    .map((e) => ({ id: String(e.id), queue_num: null, status: "waiting", waitlist_num: null, price: Number.isFinite(Number(e.price)) ? Number(e.price) : null }));
}

/** Which of KAUST Triathlon Transport's vehicles are full (kt_trans_full(p_bus, p_van): {bus, van}, never a count). A read
 *  that fails, or a database without the function, says neither: the booking's own refusal (BUS_FULL, VAN_FULL) still says it. */
export async function ktbFull(pair: { bus: string; van: string }, fetchImpl: typeof fetch = fetch): Promise<{ bus: boolean; van: boolean }> {
  const r = await rpcCall<unknown>("kt_trans_full", { p_bus: pair.bus, p_van: pair.van }, fetchImpl);
  return r.error ? { bus: false, van: false } : ktbFullOf(r.data);
}

/** Whether a booking on this ride is paid online (rentals 20261110150000 pay_booking_start): a paid ride that is
 *  not a race (the organiser's money, by transfer) nor a Petromin night (the company's bill or the desk), nor the Tee
 *  Painting Workshop, whose payment is announced later (2026-11-23), nor the Wednesday Community Ride, paid at the desk as a
 *  Petromin night is (2026-11-25). */
export const payableOnline = (s: Pick<LiveSession, "free" | "kind">) => !s.free && !["vlap", "arena", "petromin", "paint", "wed", "ktbus", "fri", "t100r"].includes(s.kind);

/** The add-on items the listed sessions sell, read with the public key (the columns the booking app's customers read:
 *  never what the shop pays). Staging's page reads them the same way. */
export async function bookingAddonItems(ids: string[], fetchImpl: typeof fetch = fetch): Promise<AddonItem[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const clean = [...new Set(ids)].filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x)).slice(0, 60);
  if (!url || !key || !clean.length) return [];
  try {
    const res = await fetchImpl(`${url}/rest/v1/inventory?select=id,name,brand,photo,price,qty,category,nutrition,flavour,volume_ml&id=in.(${clean.join(",")})`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Row[];
    return rows.filter((r) => typeof r.id === "string").map((r) => ({
      id: r.id as string, name: S(r.name) || (r.id as string), brand: S(r.brand), photo: /^https:\/\//.test(S(r.photo)) ? S(r.photo) : "",
      price: Number(r.price) || 0, qty: Number(r.qty) || 0, category: S(r.category) || "Other", nutrition: !!(r.nutrition || r.flavour || r.volume_ml),
    }));
  } catch {
    return [];
  }
}

/** The places left of each bike type on a session that counts them (the booking app's _capLeft; the database's
 *  _type_full_guard): each type's places, less its bikes out of service, less every booking of it that is not cancelled,
 *  removed or a no-show (the waitlist too). None on a session staff marked full (its waitlist takes any type), nor where the
 *  count could not be read: the database still decides who waits. */
export async function typesLeft(s: { id: string; kind?: string; typePlaces?: Record<string, number>; outBy?: Record<string, number>; full?: boolean; fbk?: boolean }, fetchImpl: typeof fetch = fetch): Promise<Record<string, number>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !s.typePlaces || s.full || s.fbk) return {};
  const c = await typeCounts(fetchImpl, url, key, s.id, s.kind === "petromin");
  return c ? typeLeftOf(s, c) : {};
}
