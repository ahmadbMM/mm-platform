import { describe, expect, it } from "vitest";
import { groupEmpty, groupLines, groupOf } from "../group-enquiry";

describe("groupOf", () => {
  const e = { date: "", people: "", city: "" as const, bikes: "" as const };
  it("takes every field empty", () => {
    const r = groupOf(e, "2026-12-25");
    expect(r).toEqual({ ok: true, group: { date: null, people: null, city: null, bikes: null } });
    expect(r.ok && groupEmpty(r.group)).toBe(true);
  });
  it("refuses a past or malformed date and a head count out of 1-1000", () => {
    expect(groupOf({ ...e, date: "2026-12-24" }, "2026-12-25")).toEqual({ ok: false, error: "date" });
    expect(groupOf({ ...e, date: "25/12/2026" }, "2026-12-25")).toEqual({ ok: false, error: "date" });
    expect(groupOf({ ...e, people: "0" }, "2026-12-25")).toEqual({ ok: false, error: "people" });
    expect(groupOf({ ...e, people: "1001" }, "2026-12-25")).toEqual({ ok: false, error: "people" });
    expect(groupOf({ ...e, people: "2.5" }, "2026-12-25")).toEqual({ ok: false, error: "people" });
  });
  it("reads one head count however it is written, and never runs two numbers into one", () => {
    const people = (v: string) => { const r = groupOf({ ...e, people: v }, "2026-12-25"); return r.ok ? r.group.people : r.error; };
    for (const v of ["1000", "1,000", "1.000", "1 000", "1\u202f000", "1\u066c000"]) expect(people(v), v).toBe(1000);
    for (const v of ["40", " 40 ", "40 people", "about 40"]) expect(people(v), v).toBe(40);
    for (const v of ["5-10", "5 to 10", "10000", "10,000", "1,0000", "forty"]) expect(people(v), v).toBe("people");
  });
  it("keeps today and gives staff the details as lines", () => {
    const r = groupOf({ date: "2026-12-25", people: "40", city: "riyadh", bikes: "own" }, "2026-12-25");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.group).toEqual({ date: "2026-12-25", people: 40, city: "riyadh", bikes: "own" });
    expect(groupLines(r.group)).toBe("\n\nWanted date: 2026-12-25\nPeople: 40\nCity: Riyadh\nBikes: they bring their own");
    expect(groupLines({ date: null, people: null, city: null, bikes: null })).toBe("");
  });
});
