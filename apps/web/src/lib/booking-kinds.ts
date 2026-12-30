// The kinds of session whose booking asks its own questions before the review (the owner's pick XB02-A, 2026-12-01:
// "every kind books on the website"), as the booking app asks them on its second step: a run's runner details
// (_runPanelHtml, _runNext: the DEFE 5KM Run and Run for Her), the KAUST Triathlon's race (_ktPanelHtml, _ktStepErr,
// _ktBikeOf), the Saudi Arabia T100's (lib/t100.ts) and Victory Lap's athlete step (lib/vl-step.ts). The plain rules, shared by the steps (components/xp/XpRunner.tsx, XpTri.tsx) and the booking route (lib/booking-server.ts), so both answer every question the same
// way and so they can be tested. The database stays the authority (_defe_run_guard, _run_entry_guard): nothing here
// lets a booking through that it would refuse.
import { dobError, emailOk, joinName3, nameClean, nameError, type DobError, type NameError } from "./account-profile";
import { toAsciiDigits } from "./digits";
import { heightOk, heightToSize, isRun, type BikeType, type BookSession, type Refusal } from "./booking";
import { KT_LEGS, isTriRelay, triLegsOf, triRaceOf, type TriLeg, type TriRace } from "./ktri";
import type { EmFields } from "./emergency";
import { ktbBikeAsk, ktbBikeOf, ktbGateOf, ktbOptOf, type KtbBike, type KtbOpt } from "./ktbus";
import { readT100, t100Missing, t100TypeOf, type T100Form } from "./t100";
import { VL_MIN_AGE, readVlSend, type VlGender, type VlSend } from "./vl-step";

/** Which questions a kind's own step asks, or null for a kind with none (its riders, its seats, or nothing). */
export type KindStep = "runner" | "tri" | "ktbus" | "t100" | "vlap";
export const kindStep = (s: Pick<BookSession, "kind">): KindStep | null => (isRun(s) ? "runner" : s.kind === "ktri" ? "tri" : s.kind === "ktbus" ? "ktbus" : s.kind === "t100r" ? "t100" : s.kind === "vlap" ? "vlap" : null);

// ── A run: the DEFE 5KM Run and Run for Her ─────────────────────────────────────────────────────
/** The distances Run for Her offers (the booking app's RUN_KMS); the DEFE run is 5 km for everyone. */
export const RUN_KMS = [3, 5] as const;
export type RunKm = (typeof RUN_KMS)[number];
export const runKmOk = (v: unknown): v is RunKm => v === 3 || v === 5;
/** Everyone runs 5 km on the DEFE run (_isDefe: S.regRunKm = 5; the database sets run_km 5 whoever writes the row). */
export const isDefe = (s: Pick<BookSession, "kind">) => s.kind === "defe5k";

/** What race day needs from the account, as it holds it now (customer_profile, customer_emergency). */
export type RunnerAccount = {
  name: string; email: string; birth: string; phone: string;
  em: { name: string; phone: string; rel: string } | null;
  /** The account's gender, which splits Victory Lap's races; absent when none is on file. */
  gender?: VlGender;
};
/** What the account lacks for race day (_runNeeds): a full name of two words, an email, a birth date, the emergency
 *  contact. */
export type RunNeeds = { name: boolean; email: boolean; dob: boolean; em: boolean };
export function runNeeds(a: RunnerAccount): RunNeeds {
  return {
    name: nameClean(a.name).split(/\s+/).filter(Boolean).length < 2,
    email: !a.email.trim(),
    dob: !/^\d{4}-\d{2}-\d{2}$/.test(a.birth),
    em: !(a.em && a.em.name.trim() && a.em.phone.trim() && a.em.rel.trim()),
  };
}
/** The boxes the step shows (_runNeedsFor): on the DEFE run the name, the email and the birth date always, filled in
 *  from the account for the runner to keep or change; on Run for Her only what the account lacks. The emergency
 *  contact is a fact with Change while the account has one. */
export function runShows(s: Pick<BookSession, "kind">, a: RunnerAccount): RunNeeds {
  const nd = runNeeds(a);
  return isDefe(s) ? { ...nd, name: true, email: true, dob: true } : nd;
}

/** A stored name as the step's two boxes (_splitName3): the first word, and everything after it. */
export function runNameParts(name: string): { first: string; last: string } {
  const w = nameClean(name).split(/\s+/).filter(Boolean);
  return { first: w[0] ?? "", last: w.slice(1).join(" ") };
}

/** The runner's age on the day of the run (_runAgeOn), null when either date is not one. */
export function runAgeOn(dob: string, day: string): number | null {
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob), d = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!b || !d) return null;
  return +d[1] - +b[1] - (d[2] + d[3] < b[2] + b[3] ? 1 : 0);
}
/** Run for Her is for runners of 18 and over on the day of the run (_runUnder18; the database's RUN_AGE). The DEFE run
 *  has no age rule. */
export const RUN_MIN_AGE = 18;

/** What the runner typed on the step. `em` only once Change was pressed, or while the account has no contact. */
export type RunnerForm = { km: RunKm | null; first: string; last: string; email: string; dob: string; em: EmFields | null };
export type RunnerField = "km" | "first" | "last" | "email" | "dob";
export type RunnerProblem =
  | { field: "km"; error: "run_km" }
  | { field: "first" | "last"; error: NameError }
  | { field: "email"; error: "email" }
  | { field: "dob"; error: "birth_missing" | DobError }
  | { field: "dob"; error: "run_age" };
/** What Continue saves on the account before the review: only what changed (customer_update_profile through
 *  /api/account/profile, which writes everything else back as it is on file). */
export type RunnerChanges = { name?: string; email?: string; birth_date?: string; gender?: string };

/** Continue on the runner step, in the booking app's order (_runNext): the distance, then each box the step showed,
 *  then 18 or over on Run for Her. The first problem, or what to save. The emergency contact is checked by its own
 *  rules (lib/emergency.ts emRead), where its boxes are. Victory Lap's athlete has no distance to pick, and is 16. */
export function runnerCheck(s: Pick<BookSession, "kind" | "date">, a: RunnerAccount, f: RunnerForm, today: string): { problem: RunnerProblem } | { km: RunKm | null; changes: RunnerChanges } {
  const vl = s.kind === "vlap";
  const km: RunKm | null = vl ? null : isDefe(s) ? 5 : f.km;
  if (!vl && !runKmOk(km)) return { problem: { field: "km", error: "run_km" } };
  const show = runShows(s, a);
  const changes: RunnerChanges = {};
  if (show.name) {
    if (!nameClean(f.first)) return { problem: { field: "first", error: "name_missing" } };
    if (!nameClean(f.last)) return { problem: { field: "last", error: "name_missing" } };
    const e = nameError(f.first, "", f.last);
    if (e) return { problem: { field: "first", error: e } };
    const name = joinName3(f.first, "", f.last);
    if (name !== nameClean(a.name)) changes.name = name;
  }
  if (show.email) {
    const email = f.email.trim().toLowerCase();
    if (!email || !emailOk(email)) return { problem: { field: "email", error: "email" } };
    if (email !== a.email.trim().toLowerCase()) changes.email = email;
  }
  let birth = a.birth;
  if (show.dob) {
    if (!f.dob) return { problem: { field: "dob", error: "birth_missing" } };
    const e = dobError(f.dob, today);
    if (e) return { problem: { field: "dob", error: e } };
    if (f.dob !== a.birth) changes.birth_date = f.dob;
    birth = f.dob;
  }
  if (!isDefe(s)) {
    const age = runAgeOn(birth, s.date);
    if (age != null && age < (vl ? VL_MIN_AGE : RUN_MIN_AGE)) return { problem: { field: "dob", error: "run_age" } };
  }
  return { km, changes };
}

// ── What a kind's step sends with the booking, and the server's own check of it ──────────────────
/** A kind's answers as the booking carries them. A run: the distance (Run for Her's; the DEFE run's is always 5) and
 *  the runner's agreement that their details go to the race's hosts (Run for Her alone). */
export type KindInput = { runKm: RunKm | null; share: boolean; tri?: TriForm | null; t100?: T100Form | null; vl?: VlSend | null; ktbus?: KtbOpt | null; ktGate?: boolean | null; ktBike?: KtbBike | null };
export const NO_KIND: KindInput = { runKm: null, share: false };
/** The request's `kind`, cleaned: anything malformed reads as not answered. */
export function readKind(v: unknown): KindInput {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return { runKm: runKmOk(o.runKm) ? o.runKm : null, share: o.share === true, ...(o.tri !== undefined ? { tri: readTri(o.tri) } : {}), ...(o.t100 !== undefined ? { t100: readT100(o.t100) } : {}), ...(o.vl !== undefined ? { vl: readVlSend(o.vl) } : {}), ...(o.ktbus !== undefined ? { ktbus: ktbOptOf(o.ktbus) } : {}), ...(o.ktGate !== undefined ? { ktGate: ktbGateOf(o.ktGate) } : {}), ...(o.ktBike !== undefined ? { ktBike: ktbBikeOf(o.ktBike) } : {}) };
}

/** The server's check of a run before it books (the booking app's _runNext, the database's _defe_run_guard and
 *  _run_entry_guard, in their order): the distance, 18 or over on the day (Run for Her), a full name, an email and the
 *  emergency contact on the account, and the agreement to share the details (Run for Her). */
export function runRefusal(s: Pick<BookSession, "kind" | "date">, a: RunnerAccount, k: KindInput): Refusal | null {
  if (!isRun(s)) return null;
  const defe = isDefe(s);
  if (!defe && !runKmOk(k.runKm)) return "run_km";
  const nd = runNeeds(a);
  if (!defe) {
    const age = nd.dob ? null : runAgeOn(a.birth, s.date);
    if (age == null || age < RUN_MIN_AGE) return nd.dob ? "run_details" : "run_age";
  }
  if (nd.name || nd.email || nd.em) return "run_details";
  if (!defe && !k.share) return "share";
  return null;
}
/** What a run's row carries (entryToDB, _createBookings): run_km, and share_ok on Run for Her once agreed. */
export function runEntry(s: Pick<BookSession, "kind">, k: KindInput): Record<string, unknown> {
  if (!isRun(s)) return {};
  return isDefe(s) ? { run_km: 5 } : { run_km: k.runKm, ...(k.share ? { share_ok: true } : {}) };
}

/** customer_profile's row and customer_emergency's as the runner step reads them. */
export function runnerAccountOf(profile: Record<string, unknown> | null | undefined, em: unknown): RunnerAccount {
  const S = (v: unknown) => (typeof v === "string" ? v : "");
  const e = em && typeof em === "object" ? (em as Record<string, unknown>) : null;
  const c = e ? { name: S(e.emergency_name).trim(), phone: S(e.emergency_phone).trim(), rel: S(e.emergency_relation).trim() } : null;
  return {
    name: S(profile?.name), email: S(profile?.email), birth: /^\d{4}-\d{2}-\d{2}$/.test(S(profile?.birth_date)) ? S(profile?.birth_date) : "", phone: S(profile?.phone),
    em: c && c.name && c.phone && c.rel ? c : null, ...(profile?.gender === "male" || profile?.gender === "female" ? { gender: profile.gender } : {}),
  };
}

// ── The KAUST Triathlon: the race, a relay team, the bike, and the promise to enter the race itself ──────────────────
/** What the race step asks (the booking app's S.regTriRace, regKtTeam, regKtCode, regKtLegs, regKtBike, regKtType, regKtH,
 *  regKtMust): the race, or a visitor's place (a member coming to watch); on a relay, a new team or a teammate's code
 *  and one or two legs; for a race with a bike leg, a MicroMobility bike to rent (its type and the height that sizes
 *  it) or the member's own; and the tick that they will register and pay on the race's own website. */
export type TriPick = TriRace | "visitor";
export type TriForm = {
  race: TriPick | null; team: "new" | "join" | null; code: string; legs: TriLeg[];
  bike: "rent" | "own" | null; type: BikeType | ""; height: string; must: boolean;
};
export const TRI_EMPTY: TriForm = { race: null, team: null, code: "", legs: [], bike: null, type: "", height: "", must: false };
/** The bikes a member rents for the race (_ktTypes: the booking app's types but Any and Own, Road Carbon among them). */
export const KT_TYPES: readonly BikeType[] = ["Road", "Hybrid", "Mountain", "Kids", "Road Carbon"];
/** A team's code as a teammate types it ("kt-7qx4", "7QX4"), in capitals and Latin digits (_ktCodeSet). */
export const triCodeTyped = (v: string) => toAsciiDigits(v).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12);
export const triCodeOk = (v: string) => /^(KT-?)?[A-Z0-9]{2,12}$/.test(v);
/** Whether the race has a bike to ask about (_ktBikeAsk): not Future Champs (a run) nor a visitor, and on a relay only
 *  for the teammate who does the bike leg. */
export const triBikeAsk = (f: Pick<TriForm, "race" | "legs">): boolean =>
  !!f.race && f.race !== "champs" && f.race !== "visitor" && (!isTriRelay(f.race) || triLegsOf(f.legs).includes("bike"));

export type TriProblem = { at: "race" | "team" | "legs" | "bike" | "must"; error: "race" | "team" | "code" | "legs" | "bike" | "height" | "must" };
/** Everything the race step asks, in the booking app's order (_ktStepErr): the first thing missing, or null. `member`:
 *  a visitor's place is a Community member's alone. */
export function triCheck(f: TriForm, member: boolean): TriProblem | null {
  if (!f.race || (f.race === "visitor" && !member)) return { at: "race", error: "race" };
  if (f.race === "visitor") return null; // no bike, no race entry to promise
  if (isTriRelay(f.race)) {
    if (f.team !== "new" && f.team !== "join") return { at: "team", error: "team" };
    if (f.team === "join" && !triCodeOk(f.code)) return { at: "team", error: "code" };
    const n = triLegsOf(f.legs).length;
    if (n < 1 || n > 2) return { at: "legs", error: "legs" };
  }
  if (triBikeAsk(f)) {
    if (f.bike !== "rent" && f.bike !== "own") return { at: "bike", error: "bike" };
    if (f.bike === "rent" && !(KT_TYPES as readonly string[]).includes(f.type)) return { at: "bike", error: "bike" };
    if (f.bike === "rent" && !heightOk(f.height)) return { at: "bike", error: "height" };
  }
  if (!f.must) return { at: "must", error: "must" };
  return null;
}
/** What the booking's row carries for the bike (_ktBikeOf): a visitor 'Own' (a place that counts against no racer's,
 *  rentals 20261201170000), no bike leg 'None', a rental its type with the height and the size it makes, else 'Own'. */
export function triBikeOf(f: TriForm): { type: string; height: number | null; size: string } {
  if (f.race === "visitor") return { type: "Own", height: null, size: "" };
  if (!triBikeAsk(f)) return { type: "None", height: null, size: "" };
  if (f.bike === "rent" && (KT_TYPES as readonly string[]).includes(f.type) && heightOk(f.height)) {
    const h = parseInt(f.height, 10);
    return { type: f.type, height: h, size: heightToSize(h, f.type) };
  }
  return { type: "Own", height: null, size: "" };
}
/** The request's `kind.tri`, cleaned: anything malformed reads as not answered, never as an answer. */
export function readTri(v: unknown): TriForm | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const race: TriPick | null = o.race === "visitor" ? "visitor" : triRaceOf(o.race);
  const legsIn = Array.isArray(o.legs) ? o.legs : [];
  const legs = legsIn.length <= 3 && legsIn.every((x) => typeof x === "string" && (KT_LEGS as readonly string[]).includes(x)) ? triLegsOf(legsIn) : [];
  return {
    race, team: o.team === "new" || o.team === "join" ? o.team : null,
    code: typeof o.code === "string" ? triCodeTyped(o.code) : "", legs,
    bike: o.bike === "rent" || o.bike === "own" ? o.bike : null,
    type: typeof o.type === "string" && (KT_TYPES as readonly string[]).includes(o.type) ? (o.type as BikeType) : "",
    height: typeof o.height === "string" || typeof o.height === "number" ? String(o.height).trim().slice(0, 3) : "",
    must: o.must === true,
  };
}
/** The server's check of a KAUST Triathlon booking: the step's own, against what the request carries. */
export function triRefusal(s: Pick<BookSession, "kind">, k: KindInput, member: boolean): Refusal | null {
  if (s.kind !== "ktri") return null;
  if (!k.tri) return "invalid";
  if (k.tri.race === "visitor" && !member) return "members";
  return triCheck(k.tri, member) ? "invalid" : null;
}
/** What a KAUST Triathlon row carries (submitReg, _createBookings): the bike, and the race, stored with the booking. */
export function triEntry(s: Pick<BookSession, "kind">, k: KindInput): Record<string, unknown> {
  if (s.kind !== "ktri" || !k.tri?.race) return {};
  const b = triBikeOf(k.tri);
  return { type_preference: b.type, height: b.height, size: b.size, tri_race: k.tri.race };
}
/** What follows the booking (_ktSaveRace, _ktTeamAfter): the race written on the row (never for a visitor, who is one
 *  from the booking itself), and on a relay the team started or joined, with the legs. */
export function triAfter(k: KindInput): { race: TriRace | null; team: { op: "new" | "join"; code: string | null; legs: string } | null } {
  const f = k.tri;
  if (!f || !f.race || f.race === "visitor") return { race: null, team: null };
  const team = isTriRelay(f.race) && (f.team === "new" || f.team === "join") ? { op: f.team, code: f.team === "join" ? f.code : null, legs: triLegsOf(f.legs).join(",") } : null;
  return { race: f.race, team };
}

// ── The Saudi Arabia T100: the race and whether a bike is needed (lib/t100.ts) ──────────────────────────────────────
/** The server's check of a T100 registration: the step's own, against what the request carries. */
export const t100Refusal = (s: Pick<BookSession, "kind">, k: KindInput): Refusal | null =>
  (s.kind === "t100r" && (!k.t100 || t100Missing(k.t100)) ? "invalid" : null);
/** What a T100 row carries (submitReg): the bike with no type or height yet, and the race, stored with the booking. */
export const t100Entry = (s: Pick<BookSession, "kind">, k: KindInput): Record<string, unknown> =>
  (s.kind === "t100r" && k.t100?.race ? { type_preference: t100TypeOf(k.t100), height: null, size: "", tri_race: k.t100.race } : {});

// ── Victory Lap: the athlete's place (lib/vl-step.ts) ───────────────────────────────────────────────────────────────
/** The server's check of a Victory Lap place (_vlStepNext, _vl_entry_guard, in their order): the race, the division and the
 *  T-shirt, what race day needs from the account with its gender, 16 or over on the day, and the agreement to share. */
export function vlapRefusal(s: Pick<BookSession, "kind" | "date">, a: RunnerAccount, k: KindInput): Refusal | null {
  if (s.kind !== "vlap") return null;
  if (!k.vl) return "vl_race";
  const nd = runNeeds(a), age = runAgeOn(a.birth, s.date);
  if (nd.name || nd.email || nd.em || nd.dob || !a.gender) return "vl_details";
  if (age == null || age < VL_MIN_AGE) return "vl_age";
  return k.share ? null : "share";
}
/** What the row carries (_vlEntryVl): the place, and the agreement. */
export const vlapEntry = (s: Pick<BookSession, "kind">, k: KindInput): Record<string, unknown> =>
  (s.kind === "vlap" && k.vl ? { vl: k.vl, ...(k.share ? { share_ok: true } : {}) } : {});

// ── KAUST Triathlon Transport: the option, set right after the booking (2026-12-02; lib/ktbus.ts) ──────────────────
/** The server's check of a transport booking: one of the three options, picked on the step, and the gate question
 *  answered Yes or No (the booking's last step, 2026-12-02; No still books). */
export function ktbusRefusal(s: Pick<BookSession, "kind">, k: KindInput): Refusal | null {
  if (s.kind !== "ktbus") return null;
  // and on the van or both, whose bike goes on the van (2026-12-02 evening; the database's BIKE_REQUIRED)
  return k.ktbus && typeof k.ktGate === "boolean" && (!ktbBikeAsk(k.ktbus) || !!k.ktBike) ? null : "invalid";
}
