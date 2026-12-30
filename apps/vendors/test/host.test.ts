import { describe, expect, it } from "vitest";
import { cameCount, insights, monthCounts, movable, moveDates, type CalDay } from "../src/client/model";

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

describe("moving a confirmed date", () => {
  const tier = { id: "t", name_en: "", name_ar: "", modes: ["single" as const], max_per_month: 1, horizon_days: 60, min_lead_days: 2, cancel_cutoff_days: 5, benefits: [] };
  const me = { venue: { status: "active" } as never, tier, today: "2026-12-30" };
  const free = (d: string, over: Partial<CalDay> = {}): CalDay => ({ day: d, state: "open", reason: "", taken: false, riders: null, mine: null, ...over });
  it("offers the free dates, its own month's too though the plan's limit is one", () => {
    const days = [day({ day: "2027-01-09" }), free("2027-01-16"), free("2027-01-23", { taken: true }), free("2027-01-30", { state: "closed" }), free("2026-12-31")];
    expect(moveDates(days, "2027-01-09", me).map((d) => d.day)).toEqual(["2027-01-16"]);
  });
  it("is for a confirmed date ahead, once at a time, and only where the database takes it", () => {
    const m = day().mine!;
    expect(movable("2027-01-09", { ...m, more: {} }, me.today)).toBe(true);
    expect(movable("2027-01-09", { ...m, more: { move_to_day: "2027-01-16" } }, me.today)).toBe(false);
    expect(movable(me.today, { ...m, more: {} }, me.today)).toBe(false);
    expect(movable("2027-01-09", m, me.today)).toBe(false);
  });
});
