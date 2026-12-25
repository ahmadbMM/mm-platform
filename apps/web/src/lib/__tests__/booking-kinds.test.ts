import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { XP_KINDS_WORDS } from "@/components/xp/XpKinds.words";
import { NO_KIND, TRI_EMPTY, kindStep, readKind, readTri, runAgeOn, runEntry, runNameParts, runNeeds, runRefusal, runShows, runnerAccountOf, runnerCheck, triAfter, triBikeAsk, triBikeOf, triCheck, triCodeOk, triCodeTyped, triEntry, triRefusal,
  type RunnerAccount, type RunnerForm, type TriForm } from "../booking-kinds";
import { hasDetailsStep, needsBike, noCarbon, waiverKind } from "../booking";
import { bookingEntries, checkBooking, liveSession, readInput, type LiveSession } from "../booking-server";
import { inviteOf } from "../rides";
import { maxRiders, partyRide, typeOptions } from "../booking";

// The kinds with questions of their own (the owner's pick XB02-A, 2026-12-01): the rules their steps and the booking
// route share, against the booking app's own (_runNeeds, _runNext) and the database's guards (_defe_run_guard,
// _run_entry_guard).
const SARA: RunnerAccount = { name: "Sara Khalid", email: "sara@example.com", birth: "1994-03-02", phone: "+966500000001", em: { name: "Ali Saleh", phone: "+966500000002", rel: "sibling" } };
const DEFE = { kind: "defe5k" as const, date: "2026-12-12" };
const RUNHER = { kind: "runher" as const, date: "2026-12-12" };
const form = (p: Partial<RunnerForm> = {}): RunnerForm => ({ km: null, first: "Sara", last: "Khalid", email: "sara@example.com", dob: "1994-03-02", em: null, ...p });
const TODAY = "2026-12-01";

describe("which kinds ask their own questions", () => {
  it("a run has a runner step; a ride, the pool and yoga have none", () => {
    expect(kindStep({ kind: "defe5k" })).toBe("runner");
    expect(kindStep({ kind: "runher" })).toBe("runner");
    expect(kindStep({ kind: "ktri" })).toBe("tri");
    for (const kind of ["jcc", "saturday", "swim", "yoga", "event", "farm", "paint"] as const) expect(kindStep({ kind })).toBeNull();
  });
  it("the KAUST Triathlon is a place without a bike of its own, under the activity waiver, with a step, and rents Road Carbon", () => {
    expect(needsBike({ kind: "ktri" })).toBe(false);
    expect(waiverKind({ kind: "ktri" })).toBe("activity");
    expect(hasDetailsStep({ kind: "ktri" })).toBe(true);
    expect(noCarbon({ community: true, kind: "ktri" })).toBe(false);
    expect(noCarbon({ community: true, kind: "saturday" })).toBe(true);
  });
});

describe("the runner step", () => {
  it("knows what the account lacks for race day", () => {
    expect(runNeeds(SARA)).toEqual({ name: false, email: false, dob: false, em: false });
    expect(runNeeds({ ...SARA, name: "Sara", email: " ", birth: "", em: null })).toEqual({ name: true, email: true, dob: true, em: true });
  });
  it("shows every detail on the DEFE run, and only what is missing on Run for Her", () => {
    expect(runShows(DEFE, SARA)).toEqual({ name: true, email: true, dob: true, em: false });
    expect(runShows(RUNHER, SARA)).toEqual({ name: false, email: false, dob: false, em: false });
    expect(runShows(RUNHER, { ...SARA, email: "" })).toMatchObject({ email: true, name: false });
  });
  it("splits a stored name into its two boxes", () => {
    expect(runNameParts("Sara Khalid Omar")).toEqual({ first: "Sara", last: "Khalid Omar" });
    expect(runNameParts("Sara")).toEqual({ first: "Sara", last: "" });
    expect(runNameParts("")).toEqual({ first: "", last: "" });
  });
  it("counts the runner's age on the day of the run", () => {
    expect(runAgeOn("2008-12-12", "2026-12-12")).toBe(18);
    expect(runAgeOn("2008-12-13", "2026-12-12")).toBe(17);
    expect(runAgeOn("", "2026-12-12")).toBeNull();
  });
  it("the DEFE run is 5 km and saves only what changed", () => {
    expect(runnerCheck(DEFE, SARA, form(), TODAY)).toEqual({ km: 5, changes: {} });
    expect(runnerCheck(DEFE, SARA, form({ last: "khalid omar", email: "S.K@Example.com " }), TODAY)).toEqual({ km: 5, changes: { name: "Sara Khalid Omar", email: "s.k@example.com" } });
    expect(runnerCheck(DEFE, SARA, form({ dob: "1995-01-05" }), TODAY)).toEqual({ km: 5, changes: { birth_date: "1995-01-05" } });
  });
  it("says the first problem, in the booking app's order", () => {
    expect(runnerCheck(RUNHER, SARA, form(), TODAY)).toEqual({ problem: { field: "km", error: "run_km" } });
    expect(runnerCheck(DEFE, SARA, form({ first: " " }), TODAY)).toEqual({ problem: { field: "first", error: "name_missing" } });
    expect(runnerCheck(DEFE, SARA, form({ last: "" }), TODAY)).toEqual({ problem: { field: "last", error: "name_missing" } });
    expect(runnerCheck(DEFE, SARA, form({ last: "K" }), TODAY)).toEqual({ problem: { field: "first", error: "name_short" } });
    expect(runnerCheck(DEFE, SARA, form({ email: "sara@" }), TODAY)).toEqual({ problem: { field: "email", error: "email" } });
    expect(runnerCheck(DEFE, SARA, form({ dob: "" }), TODAY)).toEqual({ problem: { field: "dob", error: "birth_missing" } });
    expect(runnerCheck(DEFE, SARA, form({ dob: "2024-01-01" }), TODAY)).toEqual({ problem: { field: "dob", error: "birth_young" } });
  });
  it("Run for Her is for runners of 18 and over on the day; the DEFE run has no age rule", () => {
    const young = { ...SARA, birth: "2010-05-01" };
    expect(runnerCheck(RUNHER, young, form({ km: 3 }), TODAY)).toEqual({ problem: { field: "dob", error: "run_age" } });
    expect(runnerCheck(DEFE, young, form({ dob: "2010-05-01" }), TODAY)).toEqual({ km: 5, changes: {} });
    expect(runnerCheck(RUNHER, SARA, form({ km: 3 }), TODAY)).toEqual({ km: 3, changes: {} });
    // a birth date the account lacked is the one typed
    expect(runnerCheck(RUNHER, { ...SARA, birth: "" }, form({ km: 5, dob: "2010-05-01" }), TODAY)).toEqual({ problem: { field: "dob", error: "run_age" } });
  });
});

describe("the server's own check of a run", () => {
  it("reads the request's kind safely", () => {
    expect(readKind(null)).toEqual(NO_KIND);
    expect(readKind({ runKm: 4, share: "yes" })).toEqual({ runKm: null, share: false });
    expect(readKind({ runKm: 3, share: true })).toEqual({ runKm: 3, share: true });
    expect(readInput({ sessionId: "t-df", riders: [{ name: "", height: "", type: "" }], kind: { runKm: 5 } })?.kind).toEqual({ runKm: 5, share: false });
  });
  it("refuses a DEFE run without a full name, an email or the emergency contact, whatever the browser sent", () => {
    expect(runRefusal(DEFE, SARA, NO_KIND)).toBeNull();
    expect(runRefusal(DEFE, { ...SARA, email: "" }, NO_KIND)).toBe("run_details");
    expect(runRefusal(DEFE, { ...SARA, name: "Sara" }, NO_KIND)).toBe("run_details");
    expect(runRefusal(DEFE, { ...SARA, em: null }, NO_KIND)).toBe("run_details");
    expect(runRefusal(DEFE, { ...SARA, birth: "" }, NO_KIND)).toBeNull(); // the DEFE guard asks no birth date
  });
  it("refuses Run for Her without a distance, under 18, without the details or without the agreement", () => {
    expect(runRefusal(RUNHER, SARA, { runKm: null, share: true })).toBe("run_km");
    expect(runRefusal(RUNHER, { ...SARA, birth: "2010-05-01" }, { runKm: 3, share: true })).toBe("run_age");
    expect(runRefusal(RUNHER, { ...SARA, birth: "" }, { runKm: 3, share: true })).toBe("run_details");
    expect(runRefusal(RUNHER, { ...SARA, email: "" }, { runKm: 3, share: true })).toBe("run_details");
    expect(runRefusal(RUNHER, SARA, { runKm: 3, share: false })).toBe("share");
    expect(runRefusal(RUNHER, SARA, { runKm: 5, share: true })).toBeNull();
    expect(runRefusal({ kind: "yoga", date: "2026-12-12" }, { ...SARA, email: "" }, NO_KIND)).toBeNull();
  });
  it("writes the run's own columns on its row", () => {
    expect(runEntry(DEFE, { runKm: 3, share: true })).toEqual({ run_km: 5 });
    expect(runEntry(RUNHER, { runKm: 3, share: true })).toEqual({ run_km: 3, share_ok: true });
    expect(runEntry({ kind: "yoga" }, { runKm: 3, share: true })).toEqual({});
    const s: LiveSession = { id: "t-df", date: "2026-12-12", kind: "defe5k", community: true, members: true, free: true, approval: false, seat: null, capacity: 100, wlCap: null, addons: [], full: false, open: true, day: "Saturday", gender: null, closedTypes: [] };
    const input = readInput({ sessionId: "t-df", riders: [{ name: "", height: "", type: "" }], waiver: true, seatOnly: true })!;
    const rows = bookingEntries(input, input.riders, s, { name: "Sara Khalid", house: null }, "activity-2026-11-v4");
    expect(rows[0]).toMatchObject({ name: "Sara Khalid", type_preference: "None", size: "", height: null, run_km: 5, status: "waiting", seat_only: true, waiver_version: "activity-2026-11-v4" });
    expect(rows[0]).not.toHaveProperty("share_ok");
  });
  it("reads the account from the database's rows", () => {
    expect(runnerAccountOf({ name: "Sara Khalid", email: "s@x.sa", birth_date: "1994-03-02", phone: "+9665" }, { emergency_name: "Ali", emergency_phone: "+9665", emergency_relation: "sibling" }))
      .toEqual({ name: "Sara Khalid", email: "s@x.sa", birth: "1994-03-02", phone: "+9665", em: { name: "Ali", phone: "+9665", rel: "sibling" } });
    expect(runnerAccountOf({ name: null, birth_date: "soon" }, { emergency_name: "Ali", emergency_phone: "", emergency_relation: null })).toEqual({ name: "", email: "", birth: "", phone: "", em: null });
  });
});

describe("the KAUST Triathlon's race step", () => {
  const tri = (p: Partial<TriForm>): TriForm => ({ ...TRI_EMPTY, ...p });
  it("asks in the booking app's order: the race, the team, the legs, the bike, the promise", () => {
    expect(triCheck(tri({}), true)).toEqual({ at: "race", error: "race" });
    expect(triCheck(tri({ race: "visitor" }), false)).toEqual({ at: "race", error: "race" });
    expect(triCheck(tri({ race: "visitor" }), true)).toBeNull(); // no bike, no promise
    expect(triCheck(tri({ race: "oly_team" }), true)).toEqual({ at: "team", error: "team" });
    expect(triCheck(tri({ race: "oly_team", team: "join", code: "K" }), true)).toEqual({ at: "team", error: "code" });
    expect(triCheck(tri({ race: "oly_team", team: "join", code: "KT-7QX4" }), true)).toEqual({ at: "legs", error: "legs" });
    expect(triCheck(tri({ race: "oly_team", team: "new", legs: ["swim", "bike", "run"] }), true)).toEqual({ at: "legs", error: "legs" });
    expect(triCheck(tri({ race: "oly_team", team: "new", legs: ["run"] }), true)).toEqual({ at: "must", error: "must" }); // no bike leg, no bike asked
    expect(triCheck(tri({ race: "oly_team", team: "new", legs: ["bike"] }), true)).toEqual({ at: "bike", error: "bike" });
    expect(triCheck(tri({ race: "spr" }), true)).toEqual({ at: "bike", error: "bike" });
    expect(triCheck(tri({ race: "spr", bike: "rent" }), true)).toEqual({ at: "bike", error: "bike" });
    expect(triCheck(tri({ race: "spr", bike: "rent", type: "Road", height: "79" }), true)).toEqual({ at: "bike", error: "height" });
    expect(triCheck(tri({ race: "spr", bike: "rent", type: "Road", height: "168" }), true)).toEqual({ at: "must", error: "must" });
    expect(triCheck(tri({ race: "spr", bike: "own", must: true }), true)).toBeNull();
    expect(triCheck(tri({ race: "champs", must: true }), false)).toBeNull(); // a run: no bike
  });
  it("asks about a bike only where the member rides one", () => {
    expect(triBikeAsk({ race: "oly", legs: [] })).toBe(true);
    expect(triBikeAsk({ race: "champs", legs: [] })).toBe(false);
    expect(triBikeAsk({ race: "visitor", legs: [] })).toBe(false);
    expect(triBikeAsk({ race: "spr_team", legs: ["swim"] })).toBe(false);
    expect(triBikeAsk({ race: "spr_team", legs: ["bike", "run"] })).toBe(true);
    expect(triBikeAsk({ race: null, legs: [] })).toBe(false);
  });
  it("writes the bike as the booking app does: a rental's type, height and size; Own; None; a visitor Own", () => {
    expect(triBikeOf(tri({ race: "spr", bike: "rent", type: "Road", height: "168" }))).toEqual({ type: "Road", height: 168, size: "S" });
    expect(triBikeOf(tri({ race: "spr", bike: "rent", type: "Road Carbon", height: "181" }))).toEqual({ type: "Road Carbon", height: 181, size: "L" });
    expect(triBikeOf(tri({ race: "spr", bike: "own" }))).toEqual({ type: "Own", height: null, size: "" });
    expect(triBikeOf(tri({ race: "champs" }))).toEqual({ type: "None", height: null, size: "" });
    expect(triBikeOf(tri({ race: "oly_team", legs: ["run"], bike: "rent", type: "Road", height: "168" }))).toEqual({ type: "None", height: null, size: "" });
    expect(triBikeOf(tri({ race: "visitor", bike: "rent", type: "Road", height: "168" }))).toEqual({ type: "Own", height: null, size: "" });
  });
  it("reads a team's code as it is typed", () => {
    expect(triCodeTyped("kt-7qx4 !")).toBe("KT-7QX4");
    for (const c of ["kt-٧qx٤", "kt-७qx४", "kt-৭qx৪"]) expect(triCodeTyped(c), c).toBe("KT-7QX4");
    expect(triCodeOk("KT-7QX4")).toBe(true);
    expect(triCodeOk("7QX4")).toBe(true);
    expect(triCodeOk("K")).toBe(false);
    expect(triCodeOk("")).toBe(false);
  });
  it("cleans the request and refuses what the step would", () => {
    expect(readTri(null)).toBeNull();
    expect(readTri({ race: "marathon", team: "mine", code: 7, legs: ["swim", "fly"], bike: "borrow", type: "Own", height: "1688", must: "yes" }))
      .toEqual({ race: null, team: null, code: "", legs: [], bike: null, type: "", height: "168", must: false });
    expect(readTri({ race: "spr_team", team: "join", code: "kt-ab12", legs: ["run", "bike"], bike: "own", must: true }))
      .toEqual({ race: "spr_team", team: "join", code: "KT-AB12", legs: ["bike", "run"], bike: "own", type: "", height: "", must: true });
    const KT = { kind: "ktri" as const };
    expect(triRefusal(KT, NO_KIND, true)).toBe("invalid");
    expect(triRefusal(KT, readKind({ tri: { race: "visitor" } }), false)).toBe("members");
    expect(triRefusal(KT, readKind({ tri: { race: "visitor" } }), true)).toBeNull();
    expect(triRefusal(KT, readKind({ tri: { race: "spr", bike: "own" } }), true)).toBe("invalid"); // no promise
    expect(triRefusal(KT, readKind({ tri: { race: "spr", bike: "own", must: true } }), true)).toBeNull();
    expect(triRefusal({ kind: "yoga" }, NO_KIND, false)).toBeNull();
  });
  it("carries the race and the bike on the row, and the race and the team after it", () => {
    const k = readKind({ tri: { race: "spr_team", team: "join", code: "ab12", legs: ["run", "bike"], bike: "rent", type: "Hybrid", height: "190", must: true } });
    expect(triEntry({ kind: "ktri" }, k)).toEqual({ type_preference: "Hybrid", height: 190, size: "L", tri_race: "spr_team" });
    expect(triAfter(k)).toEqual({ race: "spr_team", team: { op: "join", code: "AB12", legs: "bike,run" } });
    expect(triAfter(readKind({ tri: { race: "oly_team", team: "new", legs: ["swim"], must: true } }))).toEqual({ race: "oly_team", team: { op: "new", code: null, legs: "swim" } });
    expect(triAfter(readKind({ tri: { race: "spr", bike: "own", must: true } }))).toEqual({ race: "spr", team: null });
    const v = readKind({ tri: { race: "visitor" } });
    expect(triEntry({ kind: "ktri" }, v)).toEqual({ type_preference: "Own", height: null, size: "", tri_race: "visitor" });
    expect(triAfter(v)).toEqual({ race: null, team: null }); // a visitor is one from the booking itself
    expect(triEntry({ kind: "yoga" }, k)).toEqual({});
    const s: LiveSession = { id: "t-kt", date: "2026-12-14", kind: "ktri", community: true, members: true, free: true, approval: false, seat: null, capacity: 50, wlCap: null, addons: [], full: false, open: true, day: "Monday", gender: null, closedTypes: [] };
    const input = readInput({ sessionId: "t-kt", riders: [{ name: "", height: "", type: "" }], waiver: true, kind: { tri: { race: "spr", bike: "rent", type: "Road", height: "168", must: true } } })!;
    expect(bookingEntries(input, input.riders, s, { name: "Sara Khalid", house: null }, "activity-2026-11-v4")[0]).toMatchObject({ type_preference: "Road", height: 168, size: "S", tri_race: "spr", waiver_version: "activity-2026-11-v4" });
  });
});

describe("a Petromin night", () => {
  const PM: LiveSession = { id: "t-pm", date: "2026-12-11", kind: "petromin", community: true, members: true, free: false, approval: false, seat: null, capacity: 40, wlCap: null, addons: [], full: false, open: true, day: "Friday", gender: null, closedTypes: [] };
  const acct = { name: "Sara Khalid", live: {}, rejected: [], gender: null };
  const rider = (name: string, type: string, height = "170") => ({ name, height, type });
  const input = (riders: unknown[]) => readInput({ sessionId: "t-pm", riders, waiver: true, seatOnly: true })!;
  it("is open to book on the site, takes the account and one guest, with Road Carbon and the rider's own bike", () => {
    expect(liveSession({ id: "t-pm", session_date: "2026-12-11", day: "Friday", status: "open", event_kind: "community", ride_kind: "petromin", paid_ride: true, open_to_all: false, needs_approval: false }, "2026-12-01"))
      .toMatchObject({ kind: "petromin", open: true, members: true, free: false, approval: false });
    expect(partyRide(PM)).toBe(true);
    expect(maxRiders(PM, 0)).toBe(2);
    expect(maxRiders(PM, 0, 3, 5, 4)).toBe(4); // the riders per account staff set (group_ride_max)
    expect(typeOptions(PM)).toEqual(["Road", "Hybrid", "Mountain", "Kids", "Road Carbon", "Own"]);
  });
  it("books a party of two as it is, and refuses a third in the booking app's words for it", () => {
    const two = checkBooking(input([rider("", "Road Carbon", "168"), rider("Omar Khalid", "Own", "180")]), PM, acct);
    expect(two).toMatchObject({ ok: true });
    if (two.ok) expect(two.riders.map((r) => r.type)).toEqual(["Road Carbon", "Own"]); // carbon is kept on a Petromin night
    expect(checkBooking(input([rider("", "Road"), rider("Omar Khalid", "Road"), rider("Noor Ali", "Hybrid")]), PM, acct)).toEqual({ ok: false, error: "group_cap" });
    expect(checkBooking(input([rider("", "Road"), rider("", "Road")]), PM, acct)).toEqual({ ok: false, error: "invalid" }); // a guest has a name
    expect(checkBooking(input([rider("", "Road")]), PM, { ...acct, live: { "t-pm": 1 } })).toEqual({ ok: false, error: "already" });
    expect(checkBooking({ ...input([rider("", "Road")]), waiver: false }, PM, acct)).toEqual({ ok: false, error: "waiver" });
  });
  it("reads the night's invitation only when it is the booking database's own picture", () => {
    const ok = "https://abcd1234.supabase.co/storage/v1/object/public/photos/p/pminv-2026-12-11.jpg";
    expect(inviteOf(JSON.stringify({ _inv: ok }))).toBe(ok);
    expect(inviteOf({ _inv: ok })).toBe(ok);
    expect(inviteOf({ _inv: "https://evil.example/pminv-x.jpg" })).toBeNull();
    expect(inviteOf({ _inv: "https://abcd1234.supabase.co/storage/v1/object/public/photos/p/other.jpg" })).toBeNull();
    expect(inviteOf({})).toBeNull();
    expect(inviteOf(null)).toBeNull();
  });
});

describe("the kinds' words", () => {
  it("every language has every key, with the same placeholders, and none is empty", () => {
    const keys = Object.keys(XP_KINDS_WORDS.en).sort();
    const holes = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();
    for (const l of LOCALES) {
      const w = XP_KINDS_WORDS[l.code] as Record<string, string>;
      expect(Object.keys(w).sort(), l.code).toEqual(keys);
      for (const k of keys) {
        expect(w[k].trim(), `${l.code}.${k}`).not.toBe("");
        expect(holes(w[k]), `${l.code}.${k}`).toBe(holes((XP_KINDS_WORDS.en as Record<string, string>)[k]));
      }
    }
  });
  it("a run's words never speak of cycling", () => {
    for (const k of ["runStep", "distance", "ageK", "ageV", "errRunKm", "errRunDetails", "runAgeTitle", "runAgeMsg"] as const) expect(XP_KINDS_WORDS.en[k]).not.toMatch(/\b(ride|rider|bike|cycl)/i);
  });
});
