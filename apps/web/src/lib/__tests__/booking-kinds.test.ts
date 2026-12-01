import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { XP_KINDS_WORDS } from "@/components/xp/XpKinds.words";
import { NO_KIND, kindStep, readKind, runAgeOn, runEntry, runNameParts, runNeeds, runRefusal, runShows, runnerAccountOf, runnerCheck, type RunnerAccount, type RunnerForm } from "../booking-kinds";
import { bookingEntries, readInput, type LiveSession } from "../booking-server";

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
    for (const kind of ["jcc", "saturday", "swim", "yoga", "event", "farm", "paint"] as const) expect(kindStep({ kind })).toBeNull();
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
