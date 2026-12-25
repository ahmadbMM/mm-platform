// The 2026-10-04 audit's pure rules: Arabic plurals, the password policy, the contact's phone and
// email, the ride's times, the 48-hour rule, declined dates, roles and the insights.
import { describe, expect, it } from "vitest";
import { plural, PLURALS, pluralForm } from "../src/client/plurals";
import {
  arrivalWindow, canCancelSeries, canEditVenue, canRequest, dayStatus, e164, emailOk, fullMonths, insights, limitsOf, passwordProblem, pickable, rideTimes, venueOpen, within48h,
  type CalDay, type Me, type Mine, type SharedRatings, type Tier,
} from "../src/client/model";
import { LANGS, STRINGS } from "../src/client/strings";
import { deviceLang } from "../src/client/app";

const mine = (o: Partial<Mine> = {}): Mine => ({ id: 1, status: "confirmed", kind: "single", series_id: null, note: "", staff_note: "", ...o });
const tier: Tier = { id: "multi", name_en: "Multi", name_ar: "", modes: ["single", "multi"], max_per_month: 2, horizon_days: 120, min_lead_days: 7, cancel_cutoff_days: 5, benefits: [] };

describe("plurals", () => {
  it("picks Arabic's six forms", () => {
    expect([0, 1, 2, 3, 10, 11, 99, 100, 101].map((n) => pluralForm("ar", n))).toEqual(["zero", "one", "two", "few", "few", "many", "many", "other", "other"]);
    expect([1, 2, 0].map((n) => pluralForm("en", n))).toEqual(["one", "other", "other"]);
  });

  it("words riders booked in each Arabic form, with Western digits", () => {
    expect(plural("ar", "ridersBooked", 1)).toBe("درّاج واحد مسجّل");
    expect(plural("ar", "ridersBooked", 2)).toBe("درّاجان مسجّلان");
    expect(plural("ar", "ridersBooked", 5)).toBe("5 درّاجين مسجّلين");
    expect(plural("ar", "ridersBooked", 12)).toBe("12 درّاجًا مسجّلًا");
    expect(plural("ar", "ridersBooked", 100)).toBe("100 درّاج مسجّل");
    expect(plural("en", "ridersBooked", 1)).toBe("1 rider booked");
    expect(plural("en", "ridersBooked", 1200)).toBe("1,200 riders booked");
    expect(plural("ar", "ridersBooked", 1200)).not.toMatch(/[٠-٩]/);
  });

  it("fills the other placeholders", () => {
    expect(plural("en", "previewSummary", 3, { ok: 2 })).toBe("2 of 3 dates can be requested.");
    expect(plural("ar", "previewSummary", 2, { ok: 1 })).toBe("يمكن طلب 1 من أصل تاريخين.");
  });

  it("has an other form for every phrase in every language, and the same phrases", () => {
    expect(Object.keys(PLURALS.ar).sort()).toEqual(Object.keys(PLURALS.en).sort());
    expect(Object.keys(PLURALS.ms).sort()).toEqual(Object.keys(PLURALS.en).sort());
    for (const lang of ["en", "ar", "ms"] as const) for (const f of Object.values(PLURALS[lang])) expect(f.other).toBeTruthy();
  });

  it("every string key has every language", () => {
    for (const lang of ["ar", "ms"] as const) {
      expect(Object.keys(STRINGS[lang]).sort()).toEqual(Object.keys(STRINGS.en).sort());
      for (const [k, v] of Object.entries(STRINGS[lang])) expect(v, `${lang}.${k}`).toBeTruthy();
    }
  });

  it("words Malay counts with its one form, the noun the same for any number, with Western digits", () => {
    expect([0, 1, 2, 5, 100].map((n) => pluralForm("ms", n))).toEqual(["other", "other", "other", "other", "other"]);
    expect(plural("ms", "ridersBooked", 1)).toBe("1 penunggang telah menempah");
    expect(plural("ms", "ridersBooked", 1200)).toBe("1,200 penunggang telah menempah");
    expect(plural("ms", "previewSummary", 3, { ok: 2 })).toBe("2 daripada 3 tarikh boleh dimohon.");
    expect(plural("ms", "days", 7)).toBe("7 hari");
  });
});

describe("languages", () => {
  it("offers English, Arabic and Malay, each by its own name, Arabic alone right to left", () => {
    expect(LANGS.map((l) => l.code)).toEqual(["en", "ar", "ms"]);
    expect(LANGS.map((l) => l.code).sort()).toEqual(Object.keys(STRINGS).sort());
    expect(LANGS.map((l) => l.label)).toEqual(["English", "العربية", "Bahasa Melayu"]);
    expect(LANGS.filter((l) => l.rtl).map((l) => l.code)).toEqual(["ar"]);
  });

  it("opens in the device's language when the portal has it, else English", () => {
    expect(deviceLang("ms-MY")).toBe("ms");
    expect(deviceLang("ms")).toBe("ms");
    expect(deviceLang("ms_BN")).toBe("ms");
    expect(deviceLang("ar-SA")).toBe("ar");
    expect(deviceLang("en-US")).toBe("en");
    expect(deviceLang("id-ID")).toBe("en"); // Indonesian is not Malay
    expect(deviceLang("fr")).toBe("en");
    expect(deviceLang(undefined)).toBe("en");
    expect(deviceLang("")).toBe("en");
  });
});

describe("password policy (NIST SP 800-63B, as vendor_set_password checks it)", () => {
  const ctx = { login: "owner@harbourcafe.sa", venueNames: ["Harbour Cafe", "مقهى الميناء"] };
  it("wants 10 to 200 characters and no composition rules", () => {
    expect(passwordProblem("short one", ctx)).toBe("WEAK_PASSWORD");
    expect(passwordProblem("a".repeat(201), ctx)).toBe("WEAK_PASSWORD");
    expect(passwordProblem("long quiet morning ride", ctx)).toBe("");
    expect(passwordProblem("all lowercase words here", ctx)).toBe("");
  });
  it("refuses common passwords", () => {
    expect(passwordProblem("Password123", ctx)).toBe("COMMON_PASSWORD");
    expect(passwordProblem("micromobility", ctx)).toBe("COMMON_PASSWORD");
    expect(passwordProblem("1234567890", ctx)).toBe("COMMON_PASSWORD");
    expect(passwordProblem("zzzzzzzzzzzz", ctx)).toBe("COMMON_PASSWORD");
  });
  it("refuses the login, the phone or the venue's name inside it", () => {
    expect(passwordProblem("owner-is-me-2026", ctx)).toBe("PERSONAL_PASSWORD");
    expect(passwordProblem("best harbour cafe ever", ctx)).toBe("PERSONAL_PASSWORD");
    expect(passwordProblem("HarbourCafe!!2026", ctx)).toBe("PERSONAL_PASSWORD");
    expect(passwordProblem("في مقهى الميناء دائما", ctx)).toBe("PERSONAL_PASSWORD");
    expect(passwordProblem("my number 0501234567", { login: "0501234567" })).toBe("PERSONAL_PASSWORD");
    expect(passwordProblem("call 501234567 now!", { login: "+966501234567" })).toBe("PERSONAL_PASSWORD");
  });
});

describe("the contact's phone and email", () => {
  it("writes phones as E.164, Saudi numbers made whole", () => {
    expect(e164("0501234567")).toBe("+966501234567");
    expect(e164("501234567")).toBe("+966501234567");
    expect(e164("+966 50 123 4567")).toBe("+966501234567");
    expect(e164("00966501234567")).toBe("+966501234567");
    expect(e164("+44 20 7946 0958")).toBe("+442079460958");
    expect(e164("")).toBe("");
    expect(e164("call me")).toBeNull();
    expect(e164("12")).toBeNull();
  });
  it("refuses a Saudi unified or toll-free number written without + (it was saved as +92..., Pakistan)", () => {
    expect(e164("920012345")).toBeNull();
    expect(e164("9200 12345")).toBeNull();
    expect(e164("8001234567")).toBeNull();
    expect(e164("800 123 4567")).toBeNull();
    // Written with + or 00 it is taken as given, as before.
    expect(e164("+966 9200 12345")).toBe("+966920012345");
    expect(e164("00971501234567")).toBe("+971501234567");
    expect(e164("971501234567")).toBe("+971501234567");
  });
  it("reads Arabic, Persian, Hindi and Bengali digits and drops a Saudi trunk 0 after the country code", () => {
    expect(e164("\u0660\u0665\u0665\u0661\u0662\u0663\u0664\u0665\u0666\u0667")).toBe("+966551234567");
    expect(e164("\u06F0\u06F5\u06F5\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7")).toBe("+966551234567");
    expect(e164("\u0966\u096B\u096B\u0967\u0968\u0969\u096A\u096B\u096C\u096D")).toBe("+966551234567");
    expect(e164("\u09E6\u09EB\u09EB\u09E7\u09E8\u09E9\u09EA\u09EB\u09EC\u09ED")).toBe("+966551234567");
    expect(e164("+966 055 123 4567")).toBe("+966551234567");
    expect(e164("00966 0551234567")).toBe("+966551234567");
    expect(e164("+966 55 123 4567")).toBe("+966551234567");
  });
  it("checks an email's shape", () => {
    expect(emailOk("")).toBe(true);
    expect(emailOk("a@b.co")).toBe(true);
    expect(emailOk("a@b")).toBe(false);
    expect(emailOk("a b@c.de")).toBe(false);
  });
});

describe("the ride's times and the 48 hours", () => {
  it("reads gathering and start, and an arrival window after the start", () => {
    expect(rideTimes("05:45 - 06:15")).toEqual({ gather: "05:45", start: "06:15" });
    expect(rideTimes("6:00–6:30")).toEqual({ gather: "06:00", start: "06:30" });
    expect(rideTimes("")).toBeNull();
    expect(rideTimes(null)).toBeNull();
    expect(arrivalWindow("06:15")).toEqual(["07:45", "08:45"]);
  });
  it("counts 48 hours to the day's start in Riyadh, for confirmed dates only", () => {
    const now = Date.parse("2026-10-08T12:00:00+03:00");
    expect(within48h("2026-10-10", mine(), now)).toBe(true);   // 36 hours to midnight
    expect(within48h("2026-10-11", mine(), now)).toBe(false);  // 60 hours
    expect(within48h("2026-10-10", mine({ status: "pending" }), now)).toBe(false);
  });
});

describe("declined dates and roles", () => {
  const day = (o: Partial<CalDay>): CalDay => ({ day: "2026-11-07", state: "open", reason: "", mine: null, taken: false, riders: null, ...o });
  it("Available means bookable: not in a month at the plan's limit, not for a paused venue", () => {
    const venue = { status: "active" } as Me["venue"];
    // Two live dates in November (the plan's limit), one in December, a cancelled one counting for nothing.
    const held = [day({ day: "2026-11-14", mine: mine() }), day({ day: "2026-11-21", mine: mine({ status: "pending" }) }),
      day({ day: "2026-12-05", mine: mine() }), day({ day: "2026-12-12", mine: mine({ status: "cancelled" }) })];
    expect([...fullMonths(held, tier)]).toEqual(["2026-11"]);
    expect(fullMonths(held, { ...tier, max_per_month: null }).size).toBe(0);
    const limits = limitsOf({ venue, tier }, held);
    expect(dayStatus("2026-11-07", day({}), "2026-10-04", tier, limits)).toBe("quota");
    expect(pickable(day({}), "2026-10-04", tier, limits)).toBe(false);
    expect(dayStatus("2026-12-19", day({ day: "2026-12-19" }), "2026-10-04", tier, limits)).toBe("available");
    // The venue's own dates, a taken one and one inside the notice period read as before.
    expect(dayStatus("2026-11-14", held[0], "2026-10-04", tier, limits)).toBe("confirmed");
    expect(dayStatus("2026-11-07", day({ taken: true }), "2026-10-04", tier, limits)).toBe("taken");
    expect(dayStatus("2026-10-08", day({ day: "2026-10-08" }), "2026-10-04", tier, limits)).toBe("soon");
    // Paused by staff, or a plan no longer offered: the database refuses every date.
    for (const me of [{ venue: { status: "paused" } as Me["venue"], tier }, { venue, tier: { ...tier, active: false } }]) {
      expect(venueOpen(me)).toBe(false);
      expect(dayStatus("2026-12-19", day({ day: "2026-12-19" }), "2026-10-04", tier, limitsOf(me, []))).toBe("paused");
    }
    expect(venueOpen({ venue, tier })).toBe(true);
  });
  it("a request not chosen reads Declined; a cancelled one reads Cancelled unless it can be asked for again", () => {
    expect(dayStatus("2026-11-07", day({ mine: mine({ status: "declined" }), taken: true }), "2026-10-04", tier)).toBe("declined");
    expect(dayStatus("2026-11-07", day({ mine: mine({ status: "cancelled" }) }), "2026-10-04", tier)).toBe("available");
    expect(dayStatus("2026-11-07", day({ mine: mine({ status: "cancelled" }), taken: true }), "2026-10-04", tier)).toBe("cancelled");
    // Declined only because another venue was confirmed: once that venue cancels and the date is
    // free, it can be asked for again (the database answers ok); a decline staff chose stays.
    const auto = mine({ status: "declined", staff_note: "another_venue" });
    expect(dayStatus("2026-11-07", day({ mine: auto, taken: true }), "2026-10-04", tier)).toBe("declined");
    expect(dayStatus("2026-11-07", day({ mine: auto }), "2026-10-04", tier)).toBe("available");
    expect(pickable(day({ mine: auto }), "2026-10-04", tier)).toBe(true);
    expect(dayStatus("2026-11-07", day({ mine: auto, state: "closed" }), "2026-10-04", tier)).toBe("declined");
    expect(dayStatus("2026-10-08", day({ day: "2026-10-08", mine: auto }), "2026-10-04", tier)).toBe("declined"); // inside the notice period
    expect(dayStatus("2026-11-07", day({ mine: mine({ status: "declined" }) }), "2026-10-04", tier)).toBe("declined");
    expect(dayStatus("2026-11-07", day({ mine: mine({ status: "declined", staff_note: "No space that day" }) }), "2026-10-04", tier)).toBe("declined");
  });
  it("owner, manager and viewer", () => {
    expect([canRequest("owner"), canRequest("manager"), canRequest("viewer")]).toEqual([true, true, false]);
    expect([canEditVenue("owner"), canEditVenue("manager")]).toEqual([true, false]);
    expect([canCancelSeries("owner"), canCancelSeries("manager")]).toEqual([true, false]);
  });
});

describe("insights", () => {
  it("counts hosted and coming breakfasts, the last six turnouts, and the averages", () => {
    const fb = (rating: number, turnout: number | null) => ({ booking_id: 1, venue_id: 3, day: "", rating, turnout, went_well: "", improve: "", created_at: "", updated_at: "" });
    const days: CalDay[] = [
      { day: "2026-09-05", state: "open", reason: "", taken: false, riders: 20, mine: mine({ feedback: fb(4, 15) }) },
      { day: "2026-09-12", state: "open", reason: "", taken: false, riders: 18, mine: mine({ feedback: fb(5, null) }) },
      { day: "2026-09-19", state: "open", reason: "", taken: false, riders: 9, mine: mine({ status: "declined" }) },
      { day: "2026-10-10", state: "open", reason: "", taken: false, riders: 30, mine: mine() },
    ];
    const shared = [{ booking_id: 1, day: "2026-09-05", riders: 9, averages: { breakfast: 8 }, comments: [], shared_at: "" },
      { booking_id: 2, day: "2026-09-12", riders: 4, averages: { breakfast: 9 }, comments: [], shared_at: "" }] as SharedRatings[];
    const s = insights(days, shared, "2026-10-04");
    expect(s.hosted).toBe(2);
    expect(s.upcoming).toBe(1);
    expect(s.recent).toEqual([{ day: "2026-09-12", riders: 18, turnout: null }, { day: "2026-09-05", riders: 20, turnout: 15 }]);
    expect(s.sharedAvg).toBe(8.5);
    expect(s.ownAvg).toBe(4.5);
    expect(s.ownCount).toBe(2);
  });

  it("today's breakfast moves to hosted once its feedback is given", () => {
    const fb = { booking_id: 1, venue_id: 3, day: "2026-10-10", rating: 5, turnout: 30, went_well: "", improve: "", created_at: "", updated_at: "" };
    const today = "2026-10-10";
    const before = insights([{ day: today, state: "open", reason: "", taken: false, riders: 30, mine: mine() }], [], today);
    expect([before.hosted, before.upcoming, before.ownCount]).toEqual([0, 1, 0]);
    const after = insights([{ day: today, state: "open", reason: "", taken: false, riders: 30, mine: mine({ feedback: fb }) }], [], today);
    expect([after.hosted, after.upcoming, after.ownAvg, after.ownCount]).toEqual([1, 0, 5, 1]);
    expect(after.recent).toEqual([{ day: today, riders: 30, turnout: 30 }]);
  });
});
