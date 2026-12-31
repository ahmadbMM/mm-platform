import { describe, expect, it } from "vitest";
import { siteSchema } from "@/content/pages/site";
import { shownOn } from "../announce";
import { resolvePage } from "../content-core";
import { holidayDays, holidaysNear, holidaysOf, hoursOf, openState } from "../store-hours";
import { companyData } from "../structured-data";

const base = { openHour: 14, closeHour: 22, fridayClosed: true };
const eid = { name: "Eid", from: "2027-03-08", until: "2027-03-10", closed: true, openHour: 14, closeHour: 22 };
const late = { name: "", from: "2027-03-11", until: "", closed: false, openHour: 16, closeHour: 1 };

describe("openState", () => {
  it("reads the everyday hours", () => {
    const h = hoursOf(base); // 2026-09-24 is a Thursday
    expect(openState(h, "2026-09-24T15:00")).toMatchObject({ open: true, next: "closes", hour: 22 });
    expect(openState(h, "2026-09-24T09:00")).toMatchObject({ open: false, next: "opens", hour: 14 });
    expect(openState(h, "2026-09-24T22:00")).toMatchObject({ open: false, next: "saturday" });
    expect(openState(h, "2026-09-25T15:00")).toMatchObject({ open: false, next: "tomorrow" });
  });
  it("shuts on a holiday, names it and says the day it opens again", () => {
    const h = hoursOf({ ...base, holidays: [late, eid] });
    expect(openState(h, "2027-03-08T15:00")).toEqual({ open: false, name: "Eid", next: "day", day: "2027-03-11" });
    expect(openState(h, "2027-03-10T15:00")).toMatchObject({ open: false, next: "tomorrow" });
    expect(openState(h, "2027-03-11T15:00")).toMatchObject({ open: false, next: "opens", hour: 16 });
    // past midnight belongs to the evening before, though that Friday is shut
    expect(openState(h, "2027-03-12T00:30")).toMatchObject({ open: true, next: "closes", hour: 1 });
    expect(openState(h, "2027-03-12T01:00")).toMatchObject({ open: false, next: "tomorrow" });
  });
});

describe("holidays", () => {
  it("come from what staff saved, a line without a date left out", () => {
    const c = resolvePage(siteSchema, { "site.contact.holidays": [{ from: "2027-03-08", until: "soon", name: { en: "Eid", ar: "العيد" } }, { from: "" }] }, "ar").contact;
    expect(holidaysOf(c)).toEqual([{ from: "2027-03-08", until: "2027-03-08", closed: true, openHour: 14, closeHour: 22, name: "العيد" }]);
    expect(holidaysOf(resolvePage(siteSchema, null, "en").contact)).toEqual([]);
  });
  it("are said from two weeks before until they are over", () => {
    const all = holidaysOf({ holidays: [eid] });
    expect(["2027-02-21", "2027-02-22", "2027-03-10", "2027-03-11"].map((d) => holidaysNear(all, d).length)).toEqual([0, 1, 1, 0]);
    expect(holidayDays(all[0], "en")).toMatch(/8.*10 Mar/);
  });
  it("reach the store's data for search engines until they are over", () => {
    const store = (day: string) => (companyData({ contact: { ...base, holidays: [eid] } }, "en", day) as Record<string, unknown>[]).find((x) => String(x["@id"]).endsWith("#store"));
    expect(store("2027-03-01")?.specialOpeningHoursSpecification).toEqual([{ "@type": "OpeningHoursSpecification", validFrom: "2027-03-08", validThrough: "2027-03-10", opens: "00:00", closes: "00:00" }]);
    expect(store("2027-03-11")?.specialOpeningHoursSpecification).toBeUndefined();
  });
});

it("shows a message from its first day to its last", () => {
  expect(["2027-01-01", "2027-01-02", "2027-01-05", "2027-01-06"].map((d) => shownOn(d, "2027-01-02", "2027-01-05"))).toEqual([false, true, true, false]);
  expect(shownOn("2027-01-01", "", "")).toBe(true);
});
