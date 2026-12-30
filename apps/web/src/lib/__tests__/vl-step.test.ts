import { describe, expect, it, vi, afterEach } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { vlapWords } from "@/components/xp/Vlap.words";
import { hasDetailsStep, waiverKind } from "../booking";
import { NO_KIND, kindStep, readKind, runnerAccountOf, runnerCheck, vlapEntry, vlapRefusal, type RunnerAccount } from "../booking-kinds";
import { makeBooking, readInput } from "../booking-server";
import { VL_EMPTY, readVlSend, vlCodeNorm, vlCodeOk, vlMissing, vlRacesFor, vlSend, vlWorkText, type VlForm } from "../vl-step";
import { vlConfig } from "../vlap";

// Victory Lap's athlete step on the website (the owner's pick 36, 2026-12-30), against the booking app's own rules
// (_vlStepNext, _vlEntryVl, _vlWorkTxt) and the database's (_vl_entry_guard).
const SARA: RunnerAccount = { name: "Sara Khalid", email: "sara@example.com", birth: "1994-03-02", phone: "+966500000001", em: { name: "Ali Saleh", phone: "+966500000002", rel: "sibling" }, gender: "female" };
const VL = { kind: "vlap" as const, date: "2027-01-02" };
const f = (p: Partial<VlForm>): VlForm => ({ ...VL_EMPTY, ...p });
const team = { code: "VL-4K7Q", race: "xd" as const, div: "op" as const, partner: "Omar", need: "female" as const };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("the athlete step", () => {
  it("is Victory Lap's own, under the activity waiver", () => {
    expect(kindStep({ kind: "vlap" })).toBe("vlap");
    expect(kindStep({ kind: "arena" })).toBeNull();
    expect(hasDetailsStep({ kind: "vlap" })).toBe(true);
    expect(waiverKind({ kind: "vlap" })).toBe("activity");
  });
  it("offers the date's races of the athlete's gender, and all of them while it is not known", () => {
    const cfg = vlConfig({ ed: 2 });
    expect(vlRacesFor(cfg, "female")).toEqual(["ws", "wd", "xd"]);
    expect(vlRacesFor(cfg, "male")).toEqual(["ms", "md", "xd"]);
    expect(vlRacesFor(cfg, null)).toHaveLength(5);
    expect(vlRacesFor(vlConfig({ races: ["xd"] }), "male")).toEqual(["xd"]);
  });
  it("says the first thing missing, in the booking app's order", () => {
    expect(vlMissing(f({}), null)).toBe("gender");
    expect(vlMissing(f({}), "female")).toBe("race");
    expect(vlMissing(f({ race: "ws" }), "female")).toBe("div");
    expect(vlMissing(f({ race: "ws", div: "op" }), "female")).toBe("shirt");
    expect(vlMissing(f({ race: "ms", div: "op", shirt: "M" }), "female")).toBe("other");
    expect(vlMissing(f({ race: "xd", mode: "join" }), "female")).toBe("join");
    expect(vlMissing(f({ race: "xd", mode: "join", peek: team, shirt: "M" }), "male")).toBe("need");
    expect(vlMissing(f({ race: "xd", mode: "join", peek: team, shirt: "M" }), "female")).toBeNull();
    expect(vlMissing(f({ race: "ws", div: "so", shirt: "S" }), "female")).toBeNull();
  });
  it("reads a team's code however it is typed", () => {
    for (const v of ["vl 4k7q", "4K7Q", "VL-4K7Q", " vl-4k7q "]) expect(vlCodeNorm(v)).toBe("VL-4K7Q");
    expect(vlCodeOk(vlCodeNorm("4k"))).toBe(false);
    expect(vlCodeNorm("--")).toBe("");
  });
  it("sends the place: a team's race and division on a join, a partner to find on a Doubles race alone", () => {
    expect(vlSend(f({ race: "ws", div: "op", shirt: "M", t5k: "u20", mode: "pair" }))).toEqual({ race: "ws", div: "op", shirt: "M", t5k: "u20" });
    expect(vlSend(f({ race: "wd", div: "op", shirt: "M", mode: "pair" }))).toEqual({ race: "wd", div: "op", shirt: "M", pair: true });
    expect(vlSend(f({ race: "xd", div: "so", shirt: "M", mode: "join", peek: team }))).toEqual({ race: "xd", div: "op", shirt: "M", join: "VL-4K7Q" });
    expect(vlSend(f({ race: "xd", mode: "join", shirt: "M", div: "so" }))).toBeNull();
    expect(readVlSend({ race: "xd", div: "op", shirt: "M", join: "4k7q", pair: true, team: "VL-9999", price: 1 })).toEqual({ race: "xd", div: "op", shirt: "M", join: "VL-4K7Q" });
    for (const bad of [null, {}, { race: "zz", div: "op", shirt: "M" }, { race: "ws", div: "op", shirt: "M", join: "4K7Q" }, { race: "wd", div: "op", shirt: "M", join: "4" }]) expect(readVlSend(bad)).toBeNull();
  });
  it("says each division's stations with the athlete's own weights, or both", () => {
    const w = vlapWords("en");
    expect(vlWorkText("so", 2, "female", w)).toBe("SkiErg 500 m · Burpee Broad Jumps 50 m · Wall Balls 50 reps · 4 kg");
    expect(vlWorkText("el", 2, null, w)).toContain("SkiErg 1,000 m · Burpee Broad Jumps 100 m · Ball Carry 200 m (women 18 kg / men 25 kg)");
    expect(vlWorkText("se", 2, "male", w)).toBe(""); // no Sprint Elite in the 2nd edition
  });
  it("asks the account's details with no distance, for athletes of 16 and over", () => {
    const form = { km: null, first: "Sara", last: "Khalid", email: "", dob: "", em: null };
    expect(runnerCheck(VL, SARA, form, "2026-12-30")).toEqual({ km: null, changes: {} });
    expect(runnerCheck(VL, { ...SARA, birth: "2011-01-02" }, form, "2026-12-30")).toEqual({ km: null, changes: {} }); // 16 that day
    expect(runnerCheck(VL, { ...SARA, birth: "2011-01-03" }, form, "2026-12-30")).toEqual({ problem: { field: "dob", error: "run_age" } });
    expect(runnerAccountOf({ gender: "female" }, null).gender).toBe("female");
    expect(runnerAccountOf({ gender: "x" }, null)).not.toHaveProperty("gender");
  });
  it("is checked again before it books", () => {
    const k = readKind({ vl: { race: "ws", div: "op", shirt: "M" }, share: true });
    expect(vlapRefusal(VL, SARA, k)).toBeNull();
    expect(vlapRefusal(VL, SARA, NO_KIND)).toBe("vl_race");
    expect(vlapRefusal(VL, SARA, { ...k, share: false })).toBe("share");
    expect(vlapRefusal(VL, { ...SARA, gender: undefined }, k)).toBe("vl_details");
    expect(vlapRefusal(VL, { ...SARA, em: null }, k)).toBe("vl_details");
    expect(vlapRefusal(VL, { ...SARA, birth: "2012-01-01" }, k)).toBe("vl_age");
    expect(vlapEntry(VL, k)).toEqual({ vl: { race: "ws", div: "op", shirt: "M" }, share_ok: true });
    expect(vlapEntry({ kind: "yoga" }, k)).toEqual({});
  });
  it("books a Victory Lap tag's holder who is no member, and nobody else", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
    const row = { id: "2027-01-02-vl", session_date: "2027-01-02", day: "Saturday", status: "open", event_kind: "community", ride_kind: "vlap", open_to_all: false, paid_ride: false, needs_approval: false, capacity: 100, bike_slots: "{}" };
    let tag = false;
    const made: Record<string, unknown>[] = [];
    const db = vi.fn(async (url: string, init?: RequestInit) => {
      const fn = /\/rpc\/([a-z0-9_]+)/.exec(url)?.[1];
      if (fn === "customer_create_booking") { made.push(...JSON.parse(String(init?.body)).p_entries); return json([{ id: "b1", queue_num: 1, status: "waiting", waitlist_num: null, price: null }]); }
      return json(fn === "list_sessions" ? [row] : fn === "community_member" ? false : fn === "vlap_member" ? tag : fn === "customer_emergency" ? [{ emergency_name: "Ali Saleh", emergency_phone: "+966500000002", emergency_relation: "sibling" }] : []);
    });
    vi.stubGlobal("fetch", db);
    const who = { id: "c1", token: "a1b2c3d4e5f6a7b8c9d0", name: "Sara Khalid", profile: { name: "Sara Khalid", email: "sara@example.com", birth_date: "1994-03-02", gender: "female" } } as Parameters<typeof makeBooking>[0];
    const input = readInput({ sessionId: row.id, riders: [{ name: "", height: "", type: "" }], waiver: true, seatOnly: true, kind: { vl: { race: "wd", div: "op", shirt: "M", pair: true }, share: true } })!;
    expect(await makeBooking(who, input, "2026-12-30", db as unknown as typeof fetch)).toEqual({ ok: false, error: "members" });
    tag = true;
    expect(await makeBooking(who, input, "2026-12-30", db as unknown as typeof fetch)).toMatchObject({ ok: true });
    expect(made).toMatchObject([{ session_id: row.id, type_preference: "None", vl: { race: "wd", div: "op", shirt: "M", pair: true }, share_ok: true, waiver_version: "activity-2026-11-v4" }]);
  });
  it("has every word in every language, in Western digits", () => {
    for (const l of LOCALES) for (const [k, v] of Object.entries(vlapWords(l.code))) {
      expect(v.trim(), `${l.code} ${k}`).not.toBe("");
      expect(v, `${l.code} ${k}`).not.toMatch(/[!٠-٩۰-۹०-९০-৯]|\p{Extended_Pictographic}/u);
    }
  });
});
