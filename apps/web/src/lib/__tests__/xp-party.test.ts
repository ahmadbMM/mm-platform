import { describe, expect, it } from "vitest";
import type { BookSession } from "../booking";
import type { SavedRider } from "../booking-xp";
import { alsoOf, alsoTypes, bikesFor, isMe, pastRiders, riderOfPick, riderPicks, usualAsks, usualFill, usualParty } from "../xp/party";

// Who is coming, from the account's own bookings (lib/xp/party.ts; the owner's picks of 2026-12-25).
const jcc = { community: false, kind: "jcc", closedTypes: [], approval: false } as unknown as BookSession;
const sat = { ...jcc, kind: "saturday", community: true, approval: true } as BookSession;
const ME = "Sara Khalid", TODAY = "2026-12-25";
const row = (sid: string, date: string, name: string, height: number | null, type: string, x: object = {}) => ({ session_id: sid, session_date: date, name, height, type_preference: type, status: "done", queue_num: 1, ...x });
const rows = [
  row("n1", "2026-12-01", ME, 168, "Hybrid", { queue_num: 12 }),
  row("n1", "2026-12-01", "Omar  Khalid", 180, "Mountain", { queue_num: 11 }),
  row("n1", "2026-12-01", "Lina Khalid", 130, "Kids", { queue_num: 13 }),
  row("n1", "2026-12-01", "Gone Rider", 170, "Road", { status: "cancelled" }),
  row("y1", "2026-12-10", ME, null, "Own", {}),
  row("n0", "2026-01-05", "Adam Khalid", 120, "Kids"),
  row("n0", "2026-01-05", "omar khalid", 179, "Road"),
];
const circuit = (id: string) => id.startsWith("n");
const acct = { name: ME, height: 169, last: "Hybrid" };

describe("the last circuit booking (usualParty, usualFill)", () => {
  it("is the newest circuit night's riders, the holder first, and never another kind of date", () => {
    expect(usualParty(rows, ME, circuit)).toEqual([
      { name: ME, height: "168", type: "Hybrid", you: true },
      { name: "Omar  Khalid", height: "180", type: "Mountain" },
      { name: "Lina Khalid", height: "130", type: "Kids" },
    ]);
    expect(usualParty(rows, ME, () => false)).toEqual([]);
    expect(usualAsks(rows)).toEqual(["y1", "n1", "n0"]);
  });
  it("opens a lone holder on the last step, and only where nothing is left to ask", () => {
    const one = [{ name: ME, height: "168", type: "Hybrid" as const, you: true as const }];
    expect(usualFill(jcc, [], one, acct, 10)).toEqual({ riders: [{ name: "", height: "169", type: "Hybrid", you: true }], done: true });
    expect(usualFill({ ...jcc, typeLeft: { Hybrid: 0 } } as BookSession, [], one, acct, 10)).toMatchObject({ riders: [{ type: "" }], done: false }); // full: they choose
    expect(usualFill({ ...jcc, closedTypes: ["Hybrid"] } as BookSession, [], one, acct, 10)).toMatchObject({ done: false });
    expect(usualFill(jcc, [], [{ ...one[0], type: "" }], acct, 10)).toMatchObject({ done: false });
    expect(usualFill(sat, [], one, acct, 1)).toBeNull();
    expect(usualFill(jcc, [], [], acct, 10)).toBeNull();
    expect(usualFill(jcc, [], [{ name: "Omar Khalid", height: "180", type: "Road" }], acct, 10)).toBeNull(); // somebody else's place is not the holder's
  });
  it("fills a party's rows, never past what one booking takes, and stays on the riders", () => {
    const f = usualFill(jcc, [], usualParty(rows, ME, circuit), acct, 2)!;
    expect(f.riders.map((r) => [r.name, r.type])).toEqual([[ME, "Hybrid"], ["Omar  Khalid", "Mountain"]]);
    expect(f.done).toBe(false);
  });
});

describe("the names to tap (pastRiders, riderPicks)", () => {
  const past = pastRiders(rows, ME, TODAY);
  it("are the account's own past people once each, newest first, a child's old height asked again", () => {
    expect(past).toEqual([
      { name: "Omar Khalid", height: "180", type: "Mountain" },
      { name: "Lina Khalid", height: "130", type: "Kids" },
      { name: "Adam Khalid", height: "", type: "Kids" },
    ]);
  });
  it("leave out who already rides, offer the holder first, and stop at six", () => {
    expect(riderPicks([{ name: "Omar Khalid" }, { name: "" }], 1, acct, past).map((p) => p.name)).toEqual([ME, "Lina Khalid", "Adam Khalid"]);
    expect(riderPicks([{ name: "" }, { name: "" }], 1, acct, past).map((p) => p.name)).toEqual(["Omar Khalid", "Lina Khalid", "Adam Khalid"]); // no name on row 1 is the holder
    const many = Array.from({ length: 9 }, (_, i) => ({ name: `Rider ${i}`, height: "", type: "" as const }));
    expect(riderPicks([{ name: "Omar Khalid" }, { name: "" }], 1, acct, many)).toHaveLength(6);
    const saved: SavedRider[] = [{ id: "s1", name: "Lina Khalid", heightCm: 131, bikeType: "Kids" }];
    expect(riderPicks([{ name: "" }, { name: "" }], 1, acct, past, saved).map((p) => [p.name, p.sid])).toEqual([["Lina Khalid", "s1"], ["Omar Khalid", undefined], ["Adam Khalid", undefined]]);
  });
  it("fill the name, the height and a bike this date offers and has", () => {
    const omar = past[0], two = [{ name: "", height: "", type: "" as const }, { name: "", height: "", type: "" as const }];
    expect(riderOfPick(omar, jcc, [], two, 1)).toEqual({ name: "Omar Khalid", height: "180", type: "Mountain" });
    expect(riderOfPick(omar, { ...jcc, closedTypes: ["Mountain"] } as BookSession, [], two, 1)).toMatchObject({ type: "" });
  });
  it("know the holder by name, however it is typed", () => {
    expect([isMe("", ME), isMe(" sara  khalid", ME), isMe("Omar", ME)]).toEqual([true, true, false]);
  });
});

describe("the bikes' order (bikesFor)", () => {
  it("is one everywhere, the rider's own last first, with no Kids bike for a tall rider and never Any", () => {
    expect(bikesFor(jcc, [], "")).toEqual(["Hybrid", "Road", "Mountain", "Kids", "Road Carbon"]);
    expect(bikesFor(jcc, [], "168", "Road")).toEqual(["Road", "Hybrid", "Mountain", "Road Carbon"]);
    expect(bikesFor(jcc, [], "130", "Any")).toContain("Kids");
    expect(bikesFor(sat, [], "")).not.toContain("Any");
  });
});

describe("the other bikes a waiting rider would take (alsoTypes, alsoOf)", () => {
  const full = { ...jcc, typeLeft: { Road: 0, Hybrid: 0, Mountain: 3, Kids: 0, "Road Carbon": 0 } } as BookSession;
  it("are the other full main types, for a rider who waits alone", () => {
    expect(alsoTypes(full, [], [{ type: "Road", height: "168" }], 0)).toEqual(["Hybrid"]);
    expect(alsoTypes(full, [], [{ type: "Mountain", height: "168" }], 0)).toEqual([]); // has a place
    expect(alsoTypes(full, [], [{ type: "Kids", height: "130" }], 0)).toEqual([]);
    expect(alsoTypes({ ...full, approval: true }, [], [{ type: "Road", height: "168" }], 0)).toEqual([]);
    expect(alsoTypes({ ...full, kind: "petromin" } as BookSession, [], [{ type: "Road", height: "168" }], 0)).toEqual([]);
  });
  it("come out of a request cleaned, a list for each rider, or nothing", () => {
    expect(alsoOf([["Hybrid", "Hybrid", "Kids", 4], "x"], 3)).toEqual([["Hybrid"], [], []]);
    expect(alsoOf([["Any"]], 1)).toBeNull();
    expect(alsoOf("Hybrid", 1)).toBeNull();
  });
});
