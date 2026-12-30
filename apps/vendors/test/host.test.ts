import { describe, expect, it } from "vitest";
import { cameCount, insights, monthCounts, type CalDay } from "../src/client/model";

const day = (over: Partial<CalDay> = {}, count?: Record<string, unknown>): CalDay => ({
  day: "2026-12-26", state: "open", reason: "", taken: false, riders: 80,
  mine: { id: 1, status: "confirmed", kind: "single", series_id: null, note: "", staff_note: "",
    ...(count ? { more: { count: { counted: null, venue_n: null, reason: "", agreed: null, agreed_at: null, open: true, ...count } } } : {}) },
  ...over,
});

describe("the riders who came", () => {
  it("is the number agreed, else MicroMobility's count, else those checked in", () => {
    expect(cameCount(day({ started: 84 }))).toBe(84);
    expect(cameCount(day({ started: 84 }, { counted: 85 }))).toBe(85);
    expect(cameCount(day({ started: 84 }, { counted: 85, agreed: 86 }))).toBe(86);
    expect(cameCount(day())).toBeNull();
  });
  it("Insights read the places booked, no-shows included, and the number agreed", () => {
    expect(insights([day({ booked: 120 }, { agreed: 84 })], [], "2026-12-30").recent[0]).toEqual({ day: "2026-12-26", riders: 120, turnout: 84 });
    expect(insights([day()], [], "2026-12-30").recent[0]).toEqual({ day: "2026-12-26", riders: 80, turnout: null });
  });
});

describe("the month's agreed numbers", () => {
  it("adds up what is agreed, and only that month's breakfasts", () => {
    const days = [day({}, { agreed: 84 }), day({ day: "2026-12-19" }, { counted: 70 }), day({ day: "2026-11-28" }, { agreed: 50 })];
    expect(monthCounts(days, "2026-12")).toEqual({ rows: [{ day: "2026-12-26", agreed: 84 }, { day: "2026-12-19", agreed: null }], total: 84 });
  });
});
