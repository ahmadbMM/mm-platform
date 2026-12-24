import { isNonBike } from "./bike-kinds";
import { BOOKING_URL } from "./links";
import { CARE_LOW, anyLow, cleanCauses, cleanSecs, type CareCause } from "./care";

// The post-ride rating (app/api/account/rate, components/account/RateRide.tsx and RatingGate.tsx)
// and the Google Wallet pass (app/api/google-wallet): the plain logic, so it can be tested.
//
// The rating is the booking app's own (app.src.html, "Post-ride rating: an unskippable page",
// 2026-10-03). What it asks depends on the ride: a circuit or Petromin ride (and any other kind)
// scores service and the bike (the owner, 2026-11-03: the experience question went); a Saturday
// social ride scores the ride, the bike, the breakfast and the whole experience, and a ride or a
// breakfast scored low opens its parts (RG_IF_LOW, 2026-11-18). Every score is 1-10, and one of
// 8 or under carries the rider's reason. It goes to customer_booking_update as the booking app
// sends it: rating_bike and rating_exp (the bike, and the ride's headline score: a Saturday's
// overall, any other ride's service), feedback, and rating_detail
// {form, s: {question: score}, why: {question: reason}, skip_bf?}, which the database cleans the
// same way (migration 20261003150000_rating_detail.sql in the rentals repo).

export const ENTRY_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** A score at or under this asks why: the booking app's RG_LOW, which admins change in its Settings >
 *  Business (rg_low, read from site_content 'biz.public' by lib/biz.ts bizOf); this is its default. */
export const RG_LOW = 8;
/** Every ride but the Saturday ride asks why only for a 6 or under, never above the setting (the booking
 *  app's RG_LOW_SHORT and _rgLow; the owner, 2026-10-11: "make a shorter ratings page but exclude
 *  saturday ride"); the Saturday ride keeps the setting. */
export const RG_LOW_SHORT = 6;
export const rgLowFor = (form: RatingForm, low: number = RG_LOW): number => (form === "social" ? low : Math.min(low, RG_LOW_SHORT));
/** Only rides from the day the forced rating went live are asked about. */
export const RATE_FROM = "2026-10-03";
export const REASON_MAX = 300;
export const NOTE_MAX = 1000;

export type RatingForm = "rental" | "social";
/** [question, sub-questions], in the order the form asks them. */
export const RG_FORMS: Record<RatingForm, ReadonlyArray<readonly [string, readonly string[]]>> = {
  rental: [["service", []], ["bike", []]],
  social: [["ride", ["ride_checkin", "ride_staff", "ride_bike", "ride_route"]], ["breakfast", ["bf_restaurant", "bf_atmosphere", "bf_food", "bf_service"]], ["overall", []]],
};
/** The Saturday ride's parts asked only when their group scores low (the booking app's RG_IF_LOW; the owner,
 *  2026-11-18: "shorten the rating of the saturday social ride as it is too long"): a ride at or under the low
 *  score opens check-in, staff and route, such a breakfast its four. The bike is asked of every rider on one of
 *  ours, as a question of its own. */
export const RG_IF_LOW: ReadonlySet<string> = new Set(["ride_checkin", "ride_staff", "ride_route", "bf_restaurant", "bf_atmosphere", "bf_food", "bf_service"]);
const BIKE_KEYS = new Set(["bike", "ride_bike"]);
const BREAKFAST_KEYS = new Set(["breakfast", "bf_restaurant", "bf_atmosphere", "bf_food", "bf_service"]);
const KEY = /^[a-z_]{1,24}$/;

/** The form a ride asks (_rgForm): the Saturday social ride's (a community ride of no other kind),
 *  else the rental's - Run for Her ('runher') included, which, having no bike (TicketSession.bikes),
 *  is asked it without the bike question, as the pool, the workshop and an event are (noBike). */
export const formOf = (kind: string | null | undefined): RatingForm => (kind === "saturday" ? "social" : "rental");
/** Run for Her is a run, not a ride (the owner, 2026-10-17; the booking app's _rgRun), and so is the DEFE 5KM
 *  Run (2026-10-18, its _isRun) and the Riyadh Marathon Build Up Race (2026-12-24): never the bike question, and the page says run. Its session id ('<date>-rh',
 *  '<date>-df', '<date>-rm') answers when the session itself did not load. */
export const isRun = (kind: string | null | undefined, sessionId?: string | null): boolean =>
  kind === "runher" || kind === "defe5k" || kind === "rm10k" || /^\d{4}-\d\d-\d\d-(rh|df|rm)(-|$)/.test(sessionId ?? "");
/** What the rating calls the night (the owner, 2026-10-18: nothing about cycling on a session without a
 *  bike): a run is a run (isRun), the pool, the workshop, an event and Victory Lap a session (lib/bike-kinds.ts
 *  isNonBike, by the session's kind or else its id), every bike kind a ride. */
export type RideWord = "ride" | "run" | "session";
export const rideWord = (kind: string | null | undefined, sessionId?: string | null): RideWord =>
  isRun(kind, sessionId) ? "run" : isNonBike(kind, sessionId) ? "session" : "ride";
/** The rating asks no bike question: the rider's own bike on every row, a session that hands out none
 *  (TicketSession.bikes), or, when the session did not load, a kind without a bike by its id. */
export const ratingNoBike = (ownBike: boolean, s: { kind?: string; bikes?: boolean } | null | undefined, sessionId: string): boolean =>
  ownBike || (s ? s.bikes === false || isNonBike(s.kind, sessionId) : isNonBike(null, sessionId));

/** The Saturday ride's rating in two (the user, 2026-12-15; the booking app's g.part): until the session's restaurant time
 *  (bike_slots._bfr, 10:30 when staff set none) the ride alone ("ride"); from then on the restaurant alone ("bf") for a
 *  rider who rated the ride, and the whole form (no part) for one who did not. All of it is one rating_detail: one with
 *  neither a breakfast score nor skip_bf is a rating whose restaurant is still to ask. */
export type RatingPart = "ride" | "bf";
export const BFR_DEF = "10:30";
export function bfRateOf(slots: unknown): string {
  let o: unknown = slots;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch { return BFR_DEF; } }
  const v = o && typeof o === "object" ? (o as { _bfr?: unknown })._bfr : null;
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : BFR_DEF;
}
/** The restaurant's time has come: `clock` is riyadhClock's "YYYY-MM-DDTHH:MM". */
export const bfRateDue = (date: string, hm: string | undefined, clock: string): boolean => clock >= `${date}T${hm ?? BFR_DEF}`;
/** The form's groups this part asks. */
export const partGroups = (form: RatingForm, part?: RatingPart | null) => RG_FORMS[form].filter(([k]) => !part || (k === "breakfast") === (part === "bf"));

export type TreeOpts = {
  part?: RatingPart | null;
  noBike?: boolean; skipBf?: boolean;
  /** The scores so far: a group at or under `low` opens its RG_IF_LOW parts. */
  s?: Record<string, unknown>;
  /** The low score (rgLowFor); left out, the form's default. */
  low?: number;
};
/** The questions a ride asks, as [question, parts] in page order: no bike question for a rider on their
 *  own bike or an activity with none, no breakfast once the rider says they did not stay. A part asked of
 *  everyone (the Saturday bike) is a question of its own; a part asked only after a low score sits under
 *  its group once the group is low. */
export function questionTree(form: RatingForm, o: TreeOpts = {}): Array<[string, string[]]> {
  const low = o.low ?? rgLowFor(form);
  const out: Array<[string, string[]]> = [];
  for (const [k, sub] of partGroups(form, o.part)) {
    if ((o.noBike && k === "bike") || (o.skipBf && k === "breakfast")) continue;
    const v = o.s?.[k];
    const isLow = typeof v === "number" && v >= 1 && v <= low;
    out.push([k, sub.filter((x) => RG_IF_LOW.has(x) && isLow)]);
    for (const x of sub) if (!RG_IF_LOW.has(x) && !(o.noBike && x === "ride_bike")) out.push([x, []]);
  }
  return out;
}
export const questionKeys = (form: RatingForm, o: TreeOpts = {}) =>
  questionTree(form, o).flatMap(([k, sub]) => [k, ...sub]);

/** What a rider must fix before the rating can be sent: per question, "pick" (no score) or "why"
 *  (8 or under with no reason). Empty when it is complete. */
export function ratingErrors(keys: string[], s: Record<string, number>, why: Record<string, string>, low: number = RG_LOW): Record<string, "pick" | "why"> {
  const err: Record<string, "pick" | "why"> = {};
  for (const k of keys) {
    const v = s[k];
    if (!(Number.isInteger(v) && v >= 1 && v <= 10)) err[k] = "pick";
    else if (v <= low && !String(why[k] ?? "").trim()) err[k] = "why";
  }
  return err;
}

/** Care (2026-12-03, lib/care.ts; the booking app's A02, A03 and secs, the same keys): `causes`, what went wrong, kept only
 *  when a score is at or under care_low; `got_booked`, "Did you get the bike you booked?" when it was asked and answered;
 *  `secs`, whole seconds from the form opening to send. */
export type RatingDetail = { form: RatingForm; s: Record<string, number>; why: Record<string, string>; skip_bf?: true; causes?: CareCause[]; got_booked?: boolean; secs?: number };
export type RatingPatch = { rating_exp: number; rating_bike: number | null; feedback: string | null; rating_detail?: RatingDetail };

const score = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 10 ? v : null);
const cleanText = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max) : "";
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** What the browser sent, checked: the entry and the patch to write, or null when it is not a
 *  rating. The rating is {entryId, form, s, why, skipBf, note}, as the form sends it: the scores
 *  and reasons are cleaned as the database cleans them (question keys [a-z_]{1,24}, scores 1-10,
 *  reasons trimmed to 300 characters, at most 20 of each), a question the form does not ask is
 *  dropped, every question it asks must be scored (the bike may be left out: only the page knows
 *  the rider's own bike; the breakfast too, once skipped), and a score of 8 or under needs its
 *  reason. A body from before the detailed rating ({entryId, exp, bike?, note?}, a page open
 *  across a deploy) still lands its scores and note; its old quick tags are ignored. A page from
 *  before 2026-11-03 still sends the experience it asked: not a question now, so it is dropped.
 *  Care (2026-12-03): {causes, gotBooked, secs} become rating_detail's causes (known keys, under a score at or under
 *  `careLow` only), got_booked (a true or false) and secs (0 to a day); anything else there is left out. */
export function cleanRating(body: unknown, low: number = RG_LOW, careLow: number = CARE_LOW): { entryId: string; patch: RatingPatch } | null {
  const b = isObj(body) ? body : null;
  if (!b || typeof b.entryId !== "string" || !ENTRY_ID.test(b.entryId)) return null;
  const note = cleanText(b.note, NOTE_MAX) || null;
  if (b.form === undefined) {
    const exp = score(b.exp);
    if (exp === null) return null;
    return { entryId: b.entryId, patch: { rating_exp: exp, rating_bike: score(b.bike), feedback: note } };
  }
  if (b.form !== "rental" && b.form !== "social") return null;
  const form: RatingForm = b.form;
  low = rgLowFor(form, low);
  const part: RatingPart | null = form === "social" && b.part === "ride" ? "ride" : null; // the ride alone (2026-12-15)
  const skipBf = form === "social" && !part && b.skipBf === true;
  const any = new Set(partGroups(form, part).flatMap(([k, sub]) => [k, ...sub]).filter((k) => !(skipBf && BREAKFAST_KEYS.has(k))));
  const sIn = isObj(b.s) ? b.s : {}, whyIn = isObj(b.why) ? b.why : {};
  const s: Record<string, number> = {}, why: Record<string, string> = {};
  for (const [k, v] of Object.entries(sIn).slice(0, 20)) {
    if (!KEY.test(k) || !any.has(k)) continue;
    const n = score(v);
    if (n === null) return null;
    s[k] = n;
  }
  // A part whose group scored high was not asked (RG_IF_LOW, 2026-11-18): a page from before sends it, and it is dropped.
  const asked = new Set(questionKeys(form, { part, skipBf, s, low }));
  for (const k of Object.keys(s)) if (!asked.has(k)) delete s[k];
  for (const [k, v] of Object.entries(whyIn).slice(0, 20)) {
    const w = cleanText(v, REASON_MAX);
    if (KEY.test(k) && s[k] !== undefined && s[k] <= low && w) why[k] = w;
  }
  for (const k of asked) {
    if (s[k] === undefined && !BIKE_KEYS.has(k) && !(skipBf && BREAKFAST_KEYS.has(k))) return null;
    if (s[k] !== undefined && s[k] <= low && !why[k]) return null;
  }
  const exp = s.overall ?? s.service;
  if (exp === undefined) return null;
  const causes = anyLow(s, careLow) ? cleanCauses(b.causes) : [];
  const secs = cleanSecs(b.secs);
  const detail: RatingDetail = {
    form, s, why, ...(skipBf ? { skip_bf: true as const } : {}),
    ...(causes.length ? { causes } : {}), ...(typeof b.gotBooked === "boolean" ? { got_booked: b.gotBooked } : {}), ...(secs !== null ? { secs } : {}),
  };
  return { entryId: b.entryId, patch: { rating_bike: s.bike ?? s.ride_bike ?? null, rating_exp: exp, feedback: note, rating_detail: detail } };
}

/** The restaurant's part as the browser sent it ({entryId, form: "social", part: "bf", s, why, skipBf}), checked as
 *  cleanRating checks the whole; null when it is not one. */
export type BfAnswer = { s: Record<string, number>; why: Record<string, string>; skip_bf?: true };
export function cleanBf(body: unknown, low: number = RG_LOW): { entryId: string; bf: BfAnswer } | null {
  const b = isObj(body) ? body : null;
  if (!b || b.part !== "bf" || b.form !== "social" || typeof b.entryId !== "string" || !ENTRY_ID.test(b.entryId)) return null;
  if (b.skipBf === true) return { entryId: b.entryId, bf: { s: {}, why: {}, skip_bf: true } };
  const sIn = isObj(b.s) ? b.s : {}, whyIn = isObj(b.why) ? b.why : {}, s: Record<string, number> = {}, why: Record<string, string> = {};
  const first = score(sIn.breakfast);
  if (first === null) return null;
  for (const k of questionKeys("social", { part: "bf", s: { breakfast: first }, low })) {
    const n = score(sIn[k]), w = cleanText(whyIn[k], REASON_MAX);
    if (n === null || (n <= low && !w)) return null;
    s[k] = n;
    if (n <= low) why[k] = w;
  }
  return { entryId: b.entryId, bf: { s, why } };
}
/** The stored rating with the restaurant's answers beside the ride's, or null when there is no ride rating still
 *  waiting for them. */
export function withBf(detail: unknown, bf: BfAnswer): RatingDetail | null {
  if (!bfOpen(detail)) return null;
  const d = detail as RatingDetail;
  return { ...d, s: { ...d.s, ...bf.s }, why: { ...(d.why ?? {}), ...bf.why }, ...(bf.skip_bf ? { skip_bf: true as const } : {}) };
}
/** A Saturday ride's rating whose restaurant is still to ask. */
export const bfOpen = (d: unknown): boolean => isObj(d) && d.form === "social" && isObj(d.s) && d.s.breakfast == null && !d.skip_bf;

/** Where the Google Wallet passes are made, the rider's session token going with the request: the
 *  booking app's own origin, fixed in the code (BOOKING_URL). Never the address staff can edit
 *  (Website > Whole site > Other addresses, which the site's links follow): a token must only ever
 *  go where the code says, and the booking app keeps that address whatever domain it adds. */
export const WALLET_ORIGIN = new URL(BOOKING_URL).origin;

/** The booking app's status as the Google Wallet route's own: a status that cannot carry a JSON
 *  body (204, 205, 304) or is not a final answer made `new Response` throw, so it reads as a 502. */
export function relayStatus(s: number): number {
  return Number.isInteger(s) && s >= 200 && s <= 599 && s !== 204 && s !== 205 && s !== 304 ? s : 502;
}

const S = (v: unknown) => (typeof v === "string" ? v : "");
const dayOf = (r: Record<string, unknown>) => (S(r.session_date) || S(r.session_id)).slice(0, 10);

/** A booking rated already, as my_bookings hands the row back. A ride from RATE_FROM on counts only
 *  with the full form (rating_detail): a quick score with tags, from the old form or a phone on an
 *  older build, asks again, as the booking app's _rgRated does (the owner, 2026-10-03). */
export const isRated = (r: Record<string, unknown>) =>
  (r.rating_detail != null && typeof r.rating_detail === "object") || ((r.rating_exp != null || r.rating_bike != null) && dayOf(r) < RATE_FROM);

export type UnratedRide = {
  /** The row the rating is written to: the lowest queue number (a party rates once). */
  entryId: string; sessionId: string; date: string;
  /** Every one of the account's rows that night is on its own bike. */
  ownBike: boolean;
};

/** The account's finished rides with no rating yet, one per night (a night counts as rated once
 *  any of its rows is), oldest first. */
export function unratedRides(rows: Array<Record<string, unknown>>, today: string): UnratedRide[] {
  const by = new Map<string, Array<Record<string, unknown>>>();
  for (const r of rows) {
    const d = dayOf(r);
    if (r.status !== "done" || typeof r.id !== "string" || !ENTRY_ID.test(r.id) || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today) continue;
    const sid = S(r.session_id) || d;
    by.set(sid, [...(by.get(sid) ?? []), r]);
  }
  const out: UnratedRide[] = [];
  for (const [sessionId, list] of by) {
    if (list.some(isRated)) continue;
    const qn = (r: Record<string, unknown>) => (typeof r.queue_num === "number" ? r.queue_num : 0);
    const first = [...list].sort((a, b) => qn(a) - qn(b))[0];
    out.push({ entryId: S(first.id), sessionId, date: dayOf(first), ownBike: list.every((r) => r.type_preference === "Own") });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The ride the rider must rate before anything else (the booking app's _pendingRatingId): the
 *  oldest unrated ride from RATE_FROM to today, or null. */
export const pendingRating = (rows: Array<Record<string, unknown>>, today: string): UnratedRide | null =>
  unratedRides(rows, today).find((r) => r.date >= RATE_FROM) ?? null;

/** The account's rated Saturday rides whose restaurant is still to ask, oldest first, the ride closed by staff or not.
 *  Whether each one's time has come is the session's to say (bfRateDue). */
export const bfWaiting = (rows: Array<Record<string, unknown>>, today: string): UnratedRide[] =>
  rows.filter((r) => (r.status === "done" || r.status === "active") && typeof r.id === "string" && ENTRY_ID.test(r.id) && /^\d{4}-\d{2}-\d{2}$/.test(dayOf(r)) && dayOf(r) <= today && bfOpen(r.rating_detail))
    .map((r) => ({ entryId: S(r.id), sessionId: S(r.session_id) || dayOf(r), date: dayOf(r), ownBike: r.type_preference === "Own" }))
    .sort((a, b) => a.date.localeCompare(b.date));
