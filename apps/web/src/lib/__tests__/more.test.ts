import { describe, expect, it } from "vitest";
import { hoursText, isOneRide, kmAllOf, moreClean, moreOf, moreView, type MoreWords } from "../more";
import { lvlGroups, lvlSlotsOf, lvlView, type LvlWords } from "../level";
import { toSession } from "../rides";
import { bookSessionOf, xpSteps } from "../booking-xp";
import { hasDetailsStep, hasFriGroupStep, hasRideGroups, regSteps, rgOk, rideGroupsOf, validateRiders } from "../booking";
import { bookingEntries, checkBooking, liveSession, type BookInput } from "../booking-server";

// More about a ride and the one-ride Friday date (the booking app's _more and _one, 2026-12-21; lib/more.ts).

const EN: MoreWords = {
  km: "{0} km", elevGain: "{0} m elevation gain", elevK: "Elevation gain", metres: "{0} m",
  timeK: "Ride time", hour1: "About 1 hour", hours: "About {0} hours", bring: "What to bring", important: "Important", ar: false,
};
const AR: MoreWords = {
  km: "{0} كم", elevGain: "ارتفاع تراكمي {0} م", elevK: "الارتفاع التراكمي", metres: "{0} م",
  timeK: "مدة الجولة", hour1: "ساعة واحدة تقريبًا", hours: "{0} ساعة تقريبًا", hour2: "ساعتان تقريبًا", hoursFew: "{0} ساعات تقريبًا",
  bring: "ماذا تحضر", important: "مهم", ar: true,
};

// 25 December as staff save it
const SLOTS25 = JSON.stringify({
  _time: "06:00 - 06:30", _km: { all: 75 }, _one: 1,
  _lvl: { all: { t: ["exp"], d: 4, ce: "Experienced riders only", ca: "للدراجين ذوي الخبرة فقط" } },
  _more: { el: 475, hr: 3, be: "Arrange your nutrition and hydration for a 3 hour ride", ba: "رتّب تغذيتك وترطيبك لجولة مدتها 3 ساعات",
    me: "About 1 hour out of the city", ma: "على بعد ساعة تقريبًا من المدينة", ie: "No registration and QR code, no participation", ia: "لا تسجيل ولا رمز QR، لا مشاركة" },
});
const FR = {
  id: "2099-12-25-fr", session_date: "2099-12-25", day: "Friday", status: "open", event_kind: "community", ride_kind: "fri", title: "Friday Ride",
  open_to_all: false, paid_ride: false, needs_approval: true, hide_queue: true, price: null, capacity: 500, spots: null,
  bike_slots: SLOTS25, location: null, meet_url: "https://maps.app.goo.gl/UTnJEZMaN8QTM3ar6?g_st=iw", description: "An early Friday ride with the community.", required_tag_id: null,
};
const FR2 = { ...FR, id: "2099-12-18-fr", session_date: "2099-12-18", bike_slots: '{"_time":"05:30 - 06:00","_km":{"f60":60,"f80":80}}' };

describe("lib/more.ts reads _more", () => {
  it("keeps every part in range, drops the rest, and is null when nothing is left", () => {
    expect(moreOf(SLOTS25)).toMatchObject({ el: 475, hr: 3, me: "About 1 hour out of the city", ia: "لا تسجيل ولا رمز QR، لا مشاركة" });
    expect(moreClean({ el: 0, hr: 30 })).toBeNull();
    expect(moreClean({ el: 9001 })).toBeNull();
    expect(moreClean({ el: 12.5 })).toBeNull();
    expect(moreClean({ el: "475" })).toMatchObject({ el: 475 });
    expect(moreClean({ hr: 0.4 })).toBeNull();
    expect(moreClean({ hr: 1.5 })).toMatchObject({ hr: 1.5 });
    expect(moreClean({ hr: "2.5" })).toMatchObject({ hr: 2.5 });
    expect(moreClean({ hr: 24 })).toMatchObject({ hr: 24 });
    expect(moreClean({ be: "  bring   water ", me: "x".repeat(200) })).toMatchObject({ be: "bring water", me: "x".repeat(120) });
    expect(moreClean({ ie: "y".repeat(300) })?.ie).toHaveLength(200);
    expect(moreClean(null)).toBeNull();
    expect(moreClean("x")).toBeNull();
    expect(moreOf("not json")).toBeNull();
    expect(moreOf({ _more: { be: 3 } })).toBeNull();
  });
  it("reads _one on a Friday Ride alone", () => {
    expect(isOneRide("fri", SLOTS25)).toBe(true);
    expect(isOneRide("fri", { _one: true })).toBe(true);
    expect(isOneRide("fri", { _one: "1" })).toBe(true);
    expect(isOneRide("fri", { _one: 0 })).toBe(false);
    expect(isOneRide("fri", FR2.bike_slots)).toBe(false);
    expect(isOneRide("fri", null)).toBe(false);
    expect(isOneRide("saturday", SLOTS25)).toBe(false);
    expect(isOneRide("wed", { _one: 1 })).toBe(false);
  });
  it("reads the one distance, _km.all", () => {
    expect(kmAllOf(SLOTS25)).toBe(75);
    expect(kmAllOf({ _km: { all: "42.5" } })).toBe(42.5);
    expect(kmAllOf({ _km: { all: 0 } })).toBeNull();
    expect(kmAllOf({ _km: { all: 900 } })).toBeNull();
    expect(kmAllOf(FR2.bike_slots)).toBeNull();
  });
  it("says the ride time in English and in Arabic's own forms", () => {
    expect([1, 1.5, 2, 3, 24].map((h) => hoursText(h, EN))).toEqual(["About 1 hour", "About 1.5 hours", "About 2 hours", "About 3 hours", "About 24 hours"]);
    expect([1, 2, 3, 10, 11, 2.5].map((h) => hoursText(h, AR))).toEqual(["ساعة واحدة تقريبًا", "ساعتان تقريبًا", "3 ساعات تقريبًا", "10 ساعات تقريبًا", "11 ساعة تقريبًا", "2.5 ساعة تقريبًا"]);
  });
});

describe("moreView: the Details rows", () => {
  const m = moreOf(SLOTS25);
  it("on a ride without groups: the distance with the elevation gain, the ride time, then what to bring and the important line", () => {
    expect(moreView(m, { groups: false, km: 75 }, EN)).toEqual({
      meet: "About 1 hour out of the city", distance: "75 km · 475 m elevation gain",
      facts: [{ k: "Ride time", v: "About 3 hours" }],
      after: [{ k: "What to bring", v: "Arrange your nutrition and hydration for a 3 hour ride" }, { k: "Important", v: "No registration and QR code, no participation", strong: true }],
    });
    expect(moreView(m, { groups: false, km: 75 }, AR)).toMatchObject({ meet: "على بعد ساعة تقريبًا من المدينة", distance: "75 كم · ارتفاع تراكمي 475 م", facts: [{ k: "مدة الجولة", v: "3 ساعات تقريبًا" }] });
  });
  it("only the elevation gain when no distance is known; only the distance when no _more", () => {
    expect(moreView({ ...m!, hr: 0 }, { groups: false, km: null }, EN).distance).toBe("475 m elevation gain");
    expect(moreView(null, { groups: false, km: 40 }, EN)).toEqual({ meet: null, distance: "40 km", facts: [], after: [] });
    expect(moreView(null, { groups: false, km: null }, EN)).toEqual({ meet: null, distance: null, facts: [], after: [] });
  });
  it("keeps a run's distances as said, the elevation gain after them", () => {
    expect(moreView(null, { groups: false, km: null, distance: "3 km · 5 km" }, EN).distance).toBe("3 km · 5 km");
    expect(moreView({ ...m!, el: 20 }, { groups: false, km: null, distance: "5 km" }, EN).distance).toBe("5 km · 20 m elevation gain");
  });
  it("on a ride with groups: the elevation gain is its own row, the distance stays the groups'", () => {
    expect(moreView(m, { groups: true, km: 75, distance: "60 km · 80 km" }, EN)).toMatchObject({
      distance: "60 km · 80 km", facts: [{ k: "Elevation gain", v: "475 m" }, { k: "Ride time", v: "About 3 hours" }],
    });
    expect(moreView(m, { groups: true, km: null }, AR).facts[0]).toEqual({ k: "الارتفاع التراكمي", v: "475 م" });
  });
  it("reads the English where the Arabic is missing, and the Arabic where the English is", () => {
    const one = moreClean({ be: "Water", ia: "مهم جدًا" });
    expect(moreView(one, { groups: false, km: null }, AR).after).toEqual([{ k: "ماذا تحضر", v: "Water" }, { k: "مهم", v: "مهم جدًا", strong: true }]);
    expect(moreView(one, { groups: false, km: null }, EN).after).toEqual([{ k: "What to bring", v: "Water" }, { k: "Important", v: "مهم جدًا", strong: true }]);
  });
});

describe("a one-ride Friday date (25 December)", () => {
  const s = toSession(FR)!, s2 = toSession(FR2)!;
  it("is read as one ride of its one distance, never the two options", () => {
    expect(s).toMatchObject({ kind: "fri", one: true, kmAll: 75 });
    expect(s.friGroupKm).toBeUndefined();
    expect(s.more).toMatchObject({ el: 475, hr: 3 });
    expect(s2.one).toBeUndefined();
    expect(s2.friGroupKm).toEqual({ f60: 60, f80: 80 });
    expect(s2.more).toBeUndefined();
  });
  it("has no Ride group step and no groups to pick, on the booking's every reader", () => {
    const b = bookSessionOf(s, { name: "Friday Ride", day: "Friday", time: "6:00 AM" });
    expect(b.one).toBe(true);
    expect(hasRideGroups(b)).toBe(false);
    expect(hasFriGroupStep(b)).toBe(false);
    expect(hasDetailsStep(b)).toBe(false);
    expect(rideGroupsOf(b)).toEqual([]);
    expect(rgOk("f60", b)).toBe(false);
    expect(regSteps(b)).toEqual([1, 3]);
    expect(xpSteps(b, false)).toEqual(["review"]);
    expect(validateRiders(b, [{ name: "", height: "", type: "" }], null, "Sara Ali")).toBeNull();
    const b2 = bookSessionOf(s2, { name: "Friday Ride", day: "Friday", time: "5:30 AM" });
    expect(hasRideGroups(b2)).toBe(true);
    expect(regSteps(b2)).toEqual([1, 2, 3]);
  });
  it("is booked with no ride group, and the server still refuses a two-option date without one", () => {
    const live = liveSession(FR, "2099-12-01")!, live2 = liveSession(FR2, "2099-12-01")!;
    expect(live.one).toBe(true);
    expect(live2.one).toBeUndefined();
    const me = [{ name: "", height: "", type: "" as const }];
    const a = { name: "Sara Ali", live: {}, rejected: [], gender: null };
    const input = { sessionId: FR.id, riders: me, group: null, addons: [], promo: null, waiver: true, payNow: false, wallet: false, seatOnly: true } as BookInput;
    const ok = checkBooking(input, live, a);
    expect(ok).toMatchObject({ ok: true });
    const rows = bookingEntries(input, me, live, { name: "Sara Ali", house: null }, null);
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveProperty("ride_group");
    expect(rows[0]).toMatchObject({ approval: "pending", type_preference: "None" });
    // a group sent anyway is never stored on it
    expect(bookingEntries({ ...input, group: "f80" }, me, live, { name: "Sara Ali", house: null }, null)[0]).not.toHaveProperty("ride_group");
    expect(checkBooking({ ...input, sessionId: FR2.id }, live2, a)).toMatchObject({ ok: false, error: "invalid" });
  });
  it("reads its level from the one entry, all", () => {
    const w: LvlWords = {
      tiers: { first: "First-timers", beg: "Beginners", int: "Intermediates", adv: "Advanced", exp: "Experts" },
      diff: ["", "Easy", "Moderate", "Challenging", "Hard", "Very hard"], range: "{0} to {1}", pace: "About {0} km/h",
      suits: "Suitable for", difficulty: "Difficulty", paceK: "Pace", note: "Good to know", intl: "en-GB", ar: false,
    };
    expect(lvlGroups("fri", SLOTS25)).toEqual(["all"]);
    expect(lvlGroups("fri", FR2.bike_slots)).toEqual(["f60", "f80"]);
    expect(lvlGroups("fri")).toEqual(["f60", "f80"]);
    expect(lvlSlotsOf("fri", SLOTS25)).toMatchObject({ _one: 1 });
    expect(s.lvl).toMatchObject({ _one: 1 });
    const v = lvlView("fri", s.lvl, w)!;
    expect(v.card).toBe("Experienced riders only");
    expect(v.facts).toEqual([{ k: "Suitable for", d: 0, v: "Experts", note: null }, { k: "Difficulty", d: 4, v: "Hard", note: null }]);
  });
});
