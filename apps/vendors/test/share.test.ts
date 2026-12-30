import { describe, expect, it } from "vitest";
import { MM_PHONE_TEXT } from "../src/client/contact";
import { planText } from "../src/client/share";

const venue = { name: "Harbour Cafe", name_ar: "مقهى الميناء", offer_en: "Coffee and a croissant", offer_ar: "" };
const d = { day: "2027-01-02", riders: 95, ride_time: "05:45 - 06:15", expect: { low: 80, high: 90, fixed: true } };

describe("the plan shared with the kitchen", () => {
  it("says the day, the arrival, the riders, how many to expect, the offer and the number", () => {
    const text = planText("en", d, venue, "2026-12-30").split("\n");
    expect(text).toHaveLength(7);
    expect(text[0]).toBe("MicroMobility breakfast, Harbour Cafe");
    expect(text[2]).toMatch(/^Riders arrive: about 7:45/);
    expect(text[3]).toBe("95 riders booked so far");
    expect(text[4]).toBe("Expect about 80 to 90");
    expect(text[6]).toContain(MM_PHONE_TEXT);
  });
  it("leaves out what is not known, and says who started once the ride is on its way", () => {
    expect(planText("en", { day: d.day, riders: null }, { ...venue, offer_en: "" }, "2026-12-30").split("\n")).toHaveLength(3);
    expect(planText("en", { ...d, started: 84, booked: 120 }, venue, d.day)).toContain("Started: 84 of 120 booked");
  });
  it("speaks Arabic with Western digits", () => {
    const text = planText("ar", d, venue, "2026-12-30");
    expect(text).toContain("مقهى الميناء");
    expect(text).toContain("80");
    expect(text).not.toMatch(/[\u0660-\u0669]/);
  });
});
