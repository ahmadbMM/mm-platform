import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { upcoming } from "../src/client/home";
import { calEventOf, calEventsOf, googleCalUrl, icsText } from "../src/client/ics";
import { guardianName, guardianNameOk, guardianPhone, guardianPhoneOk, openSlots, overlap, placesLeft, PRIVACY_VERSION, slotsOf, teamFull } from "../src/client/opps";
import { parseArrival } from "../src/client/scan";
import { beforeStart, canStart, isAhead, isDone, isToday, needsComing, shiftDay, slotLabel, slotText } from "../src/client/shift";
import { S, type Me, type Mine } from "../src/client/state";
import { knownStatus, RPCS } from "../src/worker/app";

/** The clock at a moment, in UTC (Riyadh is three hours ahead). */
const at = (iso: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };
afterEach(() => { vi.useRealTimers(); S.me = null; });

describe("the arrival code (portals-3)", () => {
  it("reads staff's QR and a typed code, in capitals", () => {
    expect(parseArrival("MMV-ARRIVE-ab12cd")).toBe("AB12CD");
    expect(parseArrival(" ab12 cd ")).toBe("AB12CD");
    expect(parseArrival("MMC-12-abcd")).toBeNull(); // a ticket is not an arrival code
    expect(parseArrival("ab")).toBeNull();
  });
  it("reads a code typed in the digits of another language", () => {
    for (const typed of ["٤٨٢١", "۴۸۲۱", "४८२१", "৪৮২১"]) expect(parseArrival(typed), typed).toBe("4821");
  });
  it("is a refusal the Worker passes on", () => {
    expect(knownStatus("VOL_ARRIVAL_CODE")).toBe(409);
  });
});

describe("the reserve (portals-5)", () => {
  it("is joined once every place is taken, never without a number needed", () => {
    expect(teamFull({ reserve: true, needed: 4, accepted: 4 })).toBe(true);
    expect(teamFull({ reserve: true, needed: 4, accepted: 3 })).toBe(false);
    expect(teamFull({ reserve: true, needed: null, accepted: 9 })).toBe(false);
  });
  it("is offered only where the database keeps one", () => {
    expect(teamFull({ needed: 4, accepted: 4 })).toBe(false);
  });
  it("keeps a place that opens for staff to give while somebody is on it", () => {
    expect(teamFull({ reserve: true, reserve_waiting: true, needed: 10, accepted: 9 })).toBe(true);
    expect(teamFull({ reserve: true, reserve_waiting: false, needed: 10, accepted: 9 })).toBe(false);
  });
  it("with slots, opens when every slot is full", () => {
    const n = (slot: string, filled: number) => ({ name: "Water", needed: 2, filled, slot, from: "2027-04-23T05:00:00Z", to: "2027-04-23T09:00:00Z" });
    expect(teamFull({ reserve: true, needed: 1, accepted: 3, role_needs: [n("a", 2), n("b", 1)] })).toBe(false);
    expect(teamFull({ reserve: true, needed: null, accepted: 4, role_needs: [n("a", 2), n("b", 2)] })).toBe(true);
  });
});

describe("time slots (portals-6)", () => {
  const needs = [
    { name: "Water", needed: 4, filled: 1, slot: "a", from: "2027-04-23T05:00:00Z", to: "2027-04-23T09:00:00Z" },
    { name: "Water", needed: 4, filled: 4, slot: "b", from: "2027-04-24T05:00:00Z", to: "2027-04-24T10:00:00Z" },
    { name: "Finish", needed: 6, filled: 0 },
  ];
  it("are every role once one has times: a role without them lasts the whole event", () => {
    expect(slotsOf({ role_needs: needs }).map((n) => n.slot ?? n.name)).toEqual(["a", "b", "Finish"]);
    expect(slotsOf({ role_needs: [{ name: "Finish", needed: 6, filled: 0 }] })).toEqual([]);
    expect(slotsOf({ role_needs: [{ name: "Water", needed: 4, filled: 0, slot: "a", from: "soon", to: null }] })).toEqual([]);
    expect(slotsOf(null)).toEqual([]);
  });
  it("say the places left themselves, whatever number was needed before", () => {
    expect(placesLeft({ needed: 6, accepted: 6, role_needs: needs })).toBe(9); // three at Friday's Water, six at the Finish
    expect(placesLeft({ needed: 12, accepted: 6, role_needs: needs.map((n) => ({ ...n, filled: n.needed })) })).toBe(0);
    expect(placesLeft({ needed: 6, accepted: 2 })).toBe(4);
    expect(placesLeft({ needed: null, accepted: 2 })).toBeNull();
  });
  it("are left out once they are over, with the places nobody took", () => {
    at("2027-04-24T04:00:00Z"); // Saturday, 07:00
    const water = needs.slice(0, 2);
    expect(openSlots({ role_needs: water }).map((n) => n.slot)).toEqual(["b"]);
    expect(placesLeft({ needed: 8, accepted: 5, role_needs: water })).toBe(0);
    expect(teamFull({ reserve: true, needed: 8, accepted: 5, role_needs: water })).toBe(true);
  });
  it("cannot both be taken when they overlap, and can back to back", () => {
    const n = (from: string, to: string) => ({ name: "Water", needed: 2, filled: 0, slot: from, from: `2027-04-23T${from}:00Z`, to: `2027-04-23T${to}:00Z` });
    expect(overlap(n("05:00", "09:00"), n("07:00", "11:00"))).toBe(true);
    expect(overlap(n("05:00", "09:00"), n("09:00", "11:00"))).toBe(false);
    expect(overlap(n("05:00", "09:00"), { name: "Finish", needed: 6, filled: 0 })).toBe(true); // the whole event
  });
});

describe("a shift with time slots follows the slots taken (portals-6)", () => {
  // one session over Friday 23 and Saturday 24 April 2027, dated on its first day
  const FRI = { slot: "f", name: "Water", from: "2027-04-23T05:00:00Z", to: "2027-04-23T10:00:00Z" }; // 08:00 to 13:00
  const SAT = { slot: "s", name: "Marshal", from: "2027-04-24T05:00:00Z", to: "2027-04-24T10:00:00Z" };
  const shift = (o: Partial<Mine>): Mine => ({
    id: "t100", title: "T100", ride_kind: "event", date: "2027-04-23", time: "06:00 - 22:00", location: "Riyadh", status: "accepted", role: null, clock_in: null, clock_out: null,
    opens_at: null, starts_at: "2027-04-23T03:00:00Z", closes_at: "2027-04-24T19:00:00Z", briefing: null, can_work: true, coming_at: null, ...o,
  } as Mine);
  const now = new Date("2027-01-01T00:00:00Z");

  it("on the second day only: the first day is not theirs, and they can still give the place back", () => {
    const sara = shift({ slots: [SAT] });
    at("2027-04-23T06:00:00Z"); // Friday, 09:00
    expect([isAhead(sara), isToday(sara), canStart(sara), isDone(sara)]).toEqual([true, false, false, false]);
    expect(shiftDay(sara)).toBe("2027-04-24");
    expect([beforeStart(sara), needsComing(sara)]).toEqual([true, true]);
    S.me = { id: "v1", mine: [sara, shift({ id: "friday" })] } as unknown as Me;
    expect(upcoming().map((x) => x.id)).toEqual(["friday", "t100"]);
    at("2027-04-24T04:30:00Z"); // Saturday, 07:30
    expect([isToday(sara), canStart(sara), beforeStart(sara)]).toEqual([true, true, true]);
    at("2027-04-24T05:01:00Z");
    expect(beforeStart(sara)).toBe(false);
  });
  it("on two days: finishing the first keeps the second, finishing the last is the end", () => {
    const omar = shift({ slots: [SAT, FRI], clock_in: "2027-04-23T05:00:00Z", clock_out: "2027-04-23T09:50:00Z" });
    at("2027-04-23T12:00:00Z"); // Friday, 15:00
    expect([isDone(omar), isAhead(omar), isToday(omar), canStart(omar)]).toEqual([false, true, false, false]);
    expect(shiftDay(omar)).toBe("2027-04-24");
    at("2027-04-24T04:30:00Z"); // Saturday, 07:30
    expect([isDone(omar), isToday(omar), canStart(omar)]).toEqual([false, true, true]);
    at("2027-04-24T09:56:00Z");
    const end = { ...omar, clock_out: "2027-04-24T09:55:00Z" };
    expect([isDone(end), isAhead(end)]).toEqual([true, false]);
  });
  it("on one: finished early is finished; of two back to back, a finish just after the first keeps the second", () => {
    at("2027-04-23T08:00:00Z"); // Friday, 11:00, two hours before the slot ends
    expect(isDone(shift({ slots: [FRI], clock_in: FRI.from, clock_out: "2027-04-23T07:55:00Z" }))).toBe(true);
    at("2027-04-23T10:03:00Z"); // 13:03
    const two = shift({ slots: [FRI, { slot: "n", name: "Finish", from: FRI.to, to: "2027-04-23T14:00:00Z" }], clock_in: FRI.from, clock_out: "2027-04-23T10:02:00Z" });
    expect([isDone(two), isToday(two), canStart(two)]).toEqual([false, true, true]);
  });
  it("says a time the database wrote as text like any other, and nothing for one it cannot read", () => {
    expect(slotLabel(SAT)).toContain("8:00");
    expect(slotLabel({ from: "2027-04-24 08:00:00+03", to: "2027-04-24 13:00:00.000000+03" })).toBe(slotLabel(SAT));
    expect(slotLabel({ from: "soon", to: null })).toBe("");
    expect(slotText({ name: "Finish", from: null, to: null })).toBe("Finish");
    expect(shiftDay(shift({ slots: [{ ...SAT, from: "soon" }] }))).toBe("2027-04-23"); // the session's own day
  });
  it("is an entry for each slot in the calendar, with its own times, role and two reminders", () => {
    const evs = calEventsOf(shift({ slots: [SAT, FRI] }), "T100", false);
    const ics = icsText(evs, now);
    expect(ics.match(/^UID:.*$/gm)).toEqual(["UID:t100.f@volunteer.micromobility.sa", "UID:t100.s@volunteer.micromobility.sa"]);
    expect(ics.match(/^DT(START|END):.*$/gm)).toEqual(["DTSTART:20270423T050000Z", "DTEND:20270423T100000Z", "DTSTART:20270424T050000Z", "DTEND:20270424T100000Z"]);
    expect(ics.match(/TRIGGER:-P1D/g)).toHaveLength(2);
    expect(ics.match(/TRIGGER:-PT2H/g)).toHaveLength(2);
    expect(evs.map((e) => e.note)).toEqual(["Water", "Marshal"]);
    expect(evs.map((e) => new URL(googleCalUrl(e)).searchParams.get("dates"))).toEqual(["20270423T050000Z/20270423T100000Z", "20270424T050000Z/20270424T100000Z"]);
  });
  it("has the session's own entry for a role without times, and nothing else changed without slots", () => {
    const evs = calEventsOf(shift({ slots: [FRI, { slot: "z", name: "Finish", from: null, to: null }] }), "T100", false);
    expect(evs.map((e) => [e.slot, e.note])).toEqual([[undefined, "Finish"], ["f", "Water"]]);
    const x = shift({ role: "Guide" });
    expect(icsText(calEventsOf(x, "T100", false), now)).toBe(icsText(calEventOf(x, "T100", false), now));
  });
});

describe("a parent or guardian (portals-7)", () => {
  it("needs a full name and a mobile", () => {
    expect(guardianNameOk("Sara Ahmed")).toBe(true);
    expect(guardianNameOk("Sara")).toBe(false);
    expect(guardianNameOk("Sara 2nd")).toBe(false);
    expect(guardianPhone("0501234567")).toBe("+966501234567");
    expect(guardianPhone("00966 50 123 4567")).toBe("+966501234567");
    expect(guardianPhoneOk("12")).toBe(false);
  });
  it("may have a dash in the name, kept as a space, and a number typed any way people type it", () => {
    expect(guardianNameOk("Ahmed Al-Harbi")).toBe(true);
    expect(guardianName(" Ahmed  Al\u2011Harbi ")).toBe("Ahmed Al Harbi");
    expect(guardianNameOk("أحمد الحربي")).toBe(true);
    for (const typed of ["٠٥٠١٢٣٤٥٦٧", "966501234567", "+966 (0) 50-123-4567", "501234567"]) expect(guardianPhone(typed), typed).toBe("+966501234567");
    expect(guardianPhone("+44 7700 900123")).toBe("+447700900123");
  });
  it("agrees to the Privacy Notice the website shows", () => {
    const src = readFileSync(join(__dirname, "../../web/src/content/privacy-notice.ts"), "utf8");
    expect(src).toContain(`PRIVACY_VERSION = "${PRIVACY_VERSION}"`);
  });
  it("is sent through the Worker, and its refusal said", () => {
    expect(RPCS.has("volunteer_guardian")).toBe(true);
    expect(knownStatus("VOL_GUARDIAN")).toBe(409);
  });
});
