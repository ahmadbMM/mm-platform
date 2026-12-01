// The kinds of session whose booking asks its own questions before the review (the owner's pick XB02-A, 2026-12-01:
// "every kind books on the website"), as the booking app asks them on its second step: a run's runner details
// (_runPanelHtml, _runNext: the DEFE 5KM Run and Run for Her). The plain rules, shared by the steps
// (components/xp/XpRunner.tsx) and the booking route (lib/booking-server.ts), so both answer every question the same
// way and so they can be tested. The database stays the authority (_defe_run_guard, _run_entry_guard): nothing here
// lets a booking through that it would refuse.
import { dobError, emailOk, joinName3, nameClean, nameError, type DobError, type NameError } from "./account-profile";
import { isRun, type BookSession, type Refusal } from "./booking";
import type { EmFields } from "./emergency";

/** Which questions a kind's own step asks, or null for a kind with none (its riders, its seats, or nothing). */
export type KindStep = "runner";
export const kindStep = (s: Pick<BookSession, "kind">): KindStep | null => (isRun(s) ? "runner" : null);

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
export type RunnerChanges = { name?: string; email?: string; birth_date?: string };

/** Continue on the runner step, in the booking app's order (_runNext): the distance, then each box the step showed,
 *  then 18 or over on Run for Her. The first problem, or what to save. The emergency contact is checked by its own
 *  rules (lib/emergency.ts emRead), where its boxes are. */
export function runnerCheck(s: Pick<BookSession, "kind" | "date">, a: RunnerAccount, f: RunnerForm, today: string): { problem: RunnerProblem } | { km: RunKm; changes: RunnerChanges } {
  const km: RunKm | null = isDefe(s) ? 5 : f.km;
  if (!runKmOk(km)) return { problem: { field: "km", error: "run_km" } };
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
    if (age != null && age < RUN_MIN_AGE) return { problem: { field: "dob", error: "run_age" } };
  }
  return { km, changes };
}

// ── What a kind's step sends with the booking, and the server's own check of it ──────────────────
/** A kind's answers as the booking carries them. A run: the distance (Run for Her's; the DEFE run's is always 5) and
 *  the runner's agreement that their details go to the race's hosts (Run for Her alone). */
export type KindInput = { runKm: RunKm | null; share: boolean };
export const NO_KIND: KindInput = { runKm: null, share: false };
/** The request's `kind`, cleaned: anything malformed reads as not answered. */
export function readKind(v: unknown): KindInput {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return { runKm: runKmOk(o.runKm) ? o.runKm : null, share: o.share === true };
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
    em: c && c.name && c.phone && c.rel ? c : null,
  };
}
