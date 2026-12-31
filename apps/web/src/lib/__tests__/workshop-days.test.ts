import { describe, expect, it } from "vitest";
import { dayOptions, riyadhClock, timesFor } from "../workshop-days";

const TIMES = ["15:00", "17:00", "19:00", "21:00"];

const DAILY = { openHour: 14, closeHour: 22, fridayClosed: false, holidays: [] }, SHUT = { ...DAILY, fridayClosed: true };

describe("riyadhClock", () => {
  it("reads the wall clock in Riyadh (UTC+3), across midnight", () => {
    expect(riyadhClock(new Date("2026-09-24T12:05:00Z"))).toBe("2026-09-24T15:05");
    expect(riyadhClock(new Date("2026-09-24T22:30:00Z"))).toBe("2026-09-25T01:30");
  });
});

describe("timesFor", () => {
  it("offers every time on a later day", () => {
    expect(timesFor("2026-09-26", "2026-09-24T20:00", TIMES, DAILY)).toEqual(TIMES);
  });
  it("offers only times at least an hour ahead today", () => {
    expect(timesFor("2026-09-24", "2026-09-24T16:10", TIMES, DAILY)).toEqual(["19:00", "21:00"]);
    expect(timesFor("2026-09-24", "2026-09-24T16:00", TIMES, DAILY)).toEqual(["17:00", "19:00", "21:00"]);
  });
});

describe("dayOptions", () => {
  it("starts today while a time is still ahead, and skips Fridays when closed", () => {
    // 2026-09-24 is a Thursday; the 25th is a Friday.
    expect(dayOptions("2026-09-24T10:00", 3, SHUT, TIMES)).toEqual(["2026-09-24", "2026-09-26", "2026-09-27"]);
    expect(dayOptions("2026-09-24T10:00", 3, DAILY, TIMES)).toEqual(["2026-09-24", "2026-09-25", "2026-09-26"]);
  });
  it("starts tomorrow once today's last time has passed", () => {
    expect(dayOptions("2026-09-24T20:30", 2, SHUT, TIMES)[0]).toBe("2026-09-26");
    expect(dayOptions("2026-09-23T20:30", 2, SHUT, TIMES)[0]).toBe("2026-09-24");
  });
  it("with no times listed, uses an hour before closing", () => {
    expect(dayOptions("2026-09-24T20:59", 1, DAILY, [])).toEqual(["2026-09-24"]);
    expect(dayOptions("2026-09-24T21:01", 1, DAILY, [])).toEqual(["2026-09-25"]);
  });
  it("rolls over month ends", () => {
    expect(dayOptions("2026-09-30T23:00", 2, DAILY, TIMES)).toEqual(["2026-10-01", "2026-10-02"]);
  });
  it("leaves out a holiday the store is shut on, and keeps the times inside a holiday's own hours", () => {
    const off = { from: "2026-09-26", until: "2026-09-27", closed: true, openHour: 14, closeHour: 22, name: "" };
    expect(dayOptions("2026-09-24T10:00", 2, { ...SHUT, holidays: [off] }, TIMES)).toEqual(["2026-09-24", "2026-09-28"]);
    const late = { ...DAILY, holidays: [{ ...off, closed: false, openHour: 16, closeHour: 18 }] };
    expect(timesFor("2026-09-26", "2026-09-24T10:00", ["15:00", "16:00", "17:30", "18:00"], late)).toEqual(["16:00", "17:30"]);
  });
});
