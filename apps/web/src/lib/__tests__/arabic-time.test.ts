import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clockAt, clockSpan, dayClock, dayText, fmtClock, spanDash } from "../clock";
import { claimWhen } from "../claim";
import { DATE_STYLES, datePattern, fmtPattern } from "../date-pattern";
import { remindWhen } from "../open-remind";
import { calLong } from "../reserve-calendar";
import { timesText } from "../rides";
import { fmtDayShort, rowTime } from "../tickets";
import { xpShortDay } from "../xp/kind-view";
import { xpTime } from "../xp/session";
import { xpWhen } from "../xp/when";

// Arabic hours and days written one way on both sites, the booking app's: "9 م - 11 م", "الخميس 7 يناير". NB is the space
// that never breaks, which keeps the ص or م on its hour's line.
const NB = "\u00a0";
const DAYS = { today: "اليوم", tomorrow: "غداً" };

describe("an hour in Arabic", () => {
  it("has no :00, and its mark never stands alone on the next line", () => {
    expect(["21:00", "05:45", "00:00", "12:00", "12:30"].map((x) => fmtClock(x, "ar"))).toEqual([`9${NB}م`, `5:45${NB}ص`, `12${NB}ص`, `12${NB}م`, `12:30${NB}م`]);
    expect(clockAt("2027-01-07T18:00:00Z", "ar")).toBe(`9${NB}م`);
  });
  it("has a hyphen in a range, where the other languages keep their dash", () => {
    const clock = (l: string) => (x: string) => fmtClock(x, l), s = { times: ["21:00", "23:00"] as [string, string], gathers: false };
    expect(clockSpan(fmtClock("21:00", "ar"), fmtClock("23:00", "ar"))).toBe(`9${NB}م - 11${NB}م`);
    expect(rowTime(s, clock("ar"))).toBe(`9${NB}م - 11${NB}م`);
    expect(timesText(s.times, false, clock("ar"), { gather: "", start: "" })).toBe(`9${NB}م - 11${NB}م`);
    expect(xpTime({ start: "21:00", end: "23:00" }, "ar")).toBe(`9${NB}م - 11${NB}م`);
    expect(xpTime({ start: "21:00", end: "23:00" }, "en")).toBe("9 PM – 11 PM");
    expect(xpTime({ start: "21:00", end: "23:00" }, "de")).toBe("21:00 – 23:00");
    expect(xpTime({ start: "21:00", end: "23:00" }, "ur")).toContain(" – ");
    expect([spanDash("ar"), spanDash("en")]).toEqual([" - ", " – "]);
  });
});

describe("a day in Arabic", () => {
  it("is the weekday, the day and the month with no comma after the weekday", () => {
    expect(fmtDayShort("2027-01-07", "ar")).toBe("الخميس 7 يناير");
    expect(xpShortDay("2027-01-07", "ar", "2026-12-30")).toBe("الخميس 7 يناير 2027");
    expect(calLong("2027-01-07", "ar")).toBe("الخميس 7 يناير");
    expect(xpWhen({ date: "2027-01-07", start: "21:00" }, "ar", "2026-12-30", DAYS)).toBe(`الخميس 7 يناير · 9${NB}م`);
    expect(claimWhen({ date: "2027-01-07", time: "21:00 - 23:00" }, "ar")).toBe(`الخميس 7 يناير · 9${NB}م`);
    expect(remindWhen(Date.parse("2027-01-07T06:00:00Z"), "ar")).toBe(`الخميس 7 يناير · 9${NB}ص`);
    expect(dayClock("2027-01-07T18:00:00Z", "ar", { weekday: "short", day: "numeric", month: "short" })).toBe(`الخميس 7 يناير، 9${NB}م`);
    expect(fmtPattern(datePattern("ar", DATE_STYLES.rideDay), "2027-01-07")).toBe("الخميس 7 يناير");
  });
  it("keeps every other language, Urdu's comma too, and a date with no weekday", () => {
    expect(dayText("جمعرات، 7 جنوری", "ur")).toBe("جمعرات، 7 جنوری");
    expect(dayText("Do., 7. Jan.", "de")).toBe("Do., 7. Jan.");
    expect(dayText("7 يناير 2027", "ar")).toBe("7 يناير 2027");
    expect(dayText("الخميس، 7 يناير، 9 م", "ar")).toBe("الخميس 7 يناير، 9 م");
  });
});

describe("the fixed Arabic texts", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((x) => {
    const p = join(dir, x);
    if (statSync(p).isDirectory()) return x === "__tests__" || x === "tx" || x === "forms" ? [] : files(p);
    return /\.tsx?$/.test(x) ? [p] : [];
  });
  it("say no hour the old ways: \"9-11 مساءً\", \"4–10 م\", \"2م\"", () => {
    const old = /\d(?::\d{2})?\s?(?:مساءً|صباح[اً]|ظهر[اً])|\d\s?[–-]\s?\d{1,2}(?::\d{2})?\s?[صم](?![\u0600-\u06FF])|\d(?::\d{2})?[صم](?![\u0600-\u06FF])/; // (an escape in the code is read as the space it is)
    const hits = files(join(__dirname, "../..")).flatMap((p) => readFileSync(p, "utf8").replaceAll("\\u00a0", NB).split("\n").flatMap((l, i) => (old.test(l) && !/^\s*(?:\/\/|\*)/.test(l) ? [`${p.split("/src/")[1]}:${i + 1}`] : [])));
    expect(hits).toEqual([]);
  });
});
