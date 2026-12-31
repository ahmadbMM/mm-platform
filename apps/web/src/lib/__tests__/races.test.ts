import { describe, expect, it } from "vitest";
import { raceDay, raceIdOf, raceName, racePath, readRaces } from "../races";

const row = { id: 7, name: "Build Up Race", name_ar: "سباق التحضير", date: "2026-12-26", sport: "running", city: "Jeddah", city_ar: null, distances: [{ en: "10 km", ar: null }, {}], kind: "rm10k", rows: [{ n: "Somebody" }] };

describe("past races", () => {
  it("reads what the database gives and nothing more; a row without a day has no page", () => {
    const [r, ...rest] = readRaces([row, { ...row, id: 8, date: null }, { ...row, id: 0 }, null]);
    expect(rest).toEqual([]);
    expect(r).toEqual({ id: 7, name: "Build Up Race", nameAr: "سباق التحضير", date: "2026-12-26", sport: "running", city: "Jeddah", cityAr: "", distances: [{ en: "10 km", ar: "" }], kind: "rm10k" });
    expect([raceName(r, "ar"), raceName(r, "de")]).toEqual(["سباق التحضير", "Build Up Race"]);
    expect(raceDay(r.date, "en")).toBe("26 December 2026");
    expect(readRaces({ error: "x" })).toEqual([]);
  });
  it("has an address that reads, found by its number", () => {
    expect(racePath(row)).toBe("/races/7-build-up-race");
    expect(racePath({ id: 9, name: "سباق" })).toBe("/races/9");
    expect(["7-build-up-race", "9", "7x", "0-a", "x"].map(raceIdOf)).toEqual([7, 9, null, null, null]);
  });
});
