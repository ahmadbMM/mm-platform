import { describe, expect, it } from "vitest";
import { BADGE_SYS, HELD_ONLY, badgeList, climb, closestBadges, ledRides, perfectWeeks, profilePct, recordRows, rideMore, rideStats, seasonProgress, vlEdition, weekRuns, weekStreak, type BadgeData, type RecordSession } from "../ride-record";
import { CHEER_ORDER, eventDays } from "../badge-cheer";
import { RACE_MEDALS } from "../race-news";
import { finBadge } from "../hub";
import RideMore from "@/components/account/RideMore";
import AccountParts, { accountPartOf } from "@/components/account/AccountParts";
import Medal from "@/components/account/Medal";
import RideRecord from "@/components/account/RideRecord";
import { T as RECORD } from "@/components/account/RideRecord.text";
import { GLYPH } from "@/components/account/badge-glyphs";
import { bloodWords } from "@/content/blood-words";
import { farmBadge } from "@/content/farm-words";
import { paintBadge } from "@/content/paint-words";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// My Account's record follows the booking app's account page (_myrStats, _mrBadges, bd-next).
const today = "2026-10-01"; // a Thursday
const row = (o: Record<string, unknown>) => ({ id: String(o.session_id), session_date: o.session_id, status: "done", paid: true, queue_num: 1, type_preference: "Road", ...o });
const empty: BadgeData = { catalog: [], weeks: null, seasons: [], mine: [] };

describe("week runs", () => {
  it("count a streak back from this week or last", () => {
    expect(weekStreak(["2026-09-17", "2026-09-24", "2026-09-30"], today)).toBe(3);
    expect(weekStreak(["2026-09-17", "2026-09-24"], today)).toBe(2); // last week counts
    expect(weekStreak(["2026-09-10"], today)).toBe(0);
  });
  it("forgive one quiet week in four", () => {
    const r = weekRuns(["2026-09-03", "2026-09-10", "2026-09-24", "2026-09-30"], today);
    expect(r.best).toBe(2);
    expect(r.curS).toBe(5);
  });
  it("start again after the first quiet week when a second comes too soon", () => {
    const wk = (n: number) => new Date(Date.parse("2026-09-30T00:00:00Z") - (12 - n) * 7 * 864e5).toISOString().slice(0, 10); // week 12 = this week
    // weeks 1-3, 5, 7-11: the run 5..11 holds one quiet week (6), seven weeks long
    expect(weekRuns([1, 2, 3, 5, 7, 8, 9, 10, 11].map(wk), today)).toEqual({ best: 5, bestS: 7, curS: 7 });
    // two quiet weeks in a row (4 and 5) still end it
    expect(weekRuns([1, 2, 3, 6, 7, 8, 9, 10, 11].map(wk), today)).toEqual({ best: 6, bestS: 6, curS: 6 });
  });
  it("the Saturday ride called off on 26 December 2026 breaks nothing for whoever rides on 2 January", () => {
    const three = ["2026-12-05", "2026-12-12", "2026-12-19"], back = [...three, "2027-01-02"];
    for (const d of ["2026-12-26", "2026-12-27", "2027-01-02"]) expect(weekStreak(three, d)).toBe(3); // kept until that ride is over
    expect(weekStreak(three, "2027-01-03")).toBe(0);
    expect(weekStreak(back, "2027-01-02")).toBe(4);
    expect(weekStreak(back, "2027-01-08")).toBe(4);
    expect(weekRuns(back, "2027-01-08")).toEqual({ best: 4, bestS: 4, curS: 4 });
    expect(weekStreak([...three, "2027-01-01"], "2027-01-05")).toBe(1); // another day of that week does not bring it back
    expect(weekStreak([...three, "2026-12-23", "2027-01-02"], "2027-01-03")).toBe(5); // ridden on another day: counted as ever
  });
});

describe("dated badges and perfect weeks", () => {
  it("read a yearly window across New Year", () => {
    const rule = { rides: 2, windows: [{ from: "12-01", to: "02-29" }] };
    expect(seasonProgress(rule, ["2025-12-20", "2026-01-05"], today)).toMatchObject({ on: true, cur: null });
    expect(seasonProgress(rule, ["2025-12-20"], today).on).toBe(false);
  });
  it("count this week's sessions ridden", () => {
    const w = [{ w: "2026-09-27", ids: ["a", "b", "c"] }, { w: "2026-09-20", ids: ["x", "y"] }];
    expect(perfectWeeks(w, new Set(["a", "x", "y"]), today)).toMatchObject({ known: true, any: true, run: 1, cur: { n: 1, of: 3 } });
    expect(perfectWeeks(null, new Set(), today).known).toBe(false);
  });
});

describe("the badges", () => {
  const rows = recordRows(["2026-09-01", "2026-09-08", "2026-09-15", "2026-09-22"].map((d) => row({ session_id: d })));
  const ses = new Map<string, RecordSession>(rows.map((r) => [r.sessionId, { kind: "jcc", freeRide: false }]));
  const list = (data: BadgeData = empty, r = rows, s = ses, profile: Record<string, unknown> | null = null) => badgeList(r, s, data, today, profile);
  const on = (data?: BadgeData) => list(data).filter((x) => x.on).map((x) => x.slug);
  it("are earned by riding, as the booking app counts them", () => {
    // four nights first in the queue, all ridden: Front Row, one short of Pole Position (5 since 2026-10-12)
    expect(on()).toEqual(["first_lap", "front_row", "streak"]);
    // Grid Regular is First Lap's next level: the ladder's one tile counts towards it
    expect(list().find((x) => x.slug === "first_lap")).toMatchObject({ on: true, lvN: 1, p: "4/5", nx: { slug: "regular", on: false, p: "4/5" } });
  });
  it("keep National Day 96 and Back on Track out until earned, and staff's own badges last", () => {
    const slugs = list().map((x) => x.slug);
    expect(slugs).not.toContain("national_day_96");
    expect(slugs).not.toContain("back_on_track");
    // the T100 races are one ladder, where its first level stood (T100, the list's order), shown as the Sprint until one is given
    // and so is each badge staff give with its levels (2026-10-12), shown as its first level until one is given
    // (the Marshal ladder is earned by leading rides since 2026-11-06, so it sits with the ride badges, not here)
    expect(slugs.slice(-10)).toEqual(["perfect_week", "pit_crew", "green_flag", "scrutineer", "champion", "spirit", "t100_sprint", "t100_run", "bike_owner", "volunteer"]);
  });
  it("put a badge staff gave first, with their note and the day", () => {
    const L = list({ ...empty, mine: [{ slug: "champion", note: "Won the hill climb", at: "2026-09-30T18:00:00Z" }] });
    expect(L[0]).toMatchObject({ slug: "champion", on: true, given: { note: "Won the hill climb", at: "2026-09-30T18:00:00Z" } });
    expect(L.filter((x) => x.slug === "champion")).toHaveLength(1);
  });
  it("show Talent Scout only to a rider who holds it: never greyed to earn (the booking app, 2026-11-12)", () => {
    const cat = [{ slug: "first_lap", auto: true }, { slug: "volunteer", auto: false }, { slug: "talent_scout", icon: "pass", color: "gold", auto: false }];
    expect(list({ ...empty, catalog: cat }).map((x) => x.slug)).toEqual(["first_lap", "front_row", "streak", "volunteer"]); // Volunteer, given by staff too, still shows to earn
    const held = list({ ...empty, catalog: cat, mine: [{ slug: "talent_scout", note: null, at: "2026-09-30T18:00:00Z" }] });
    expect(held[0]).toMatchObject({ slug: "talent_scout", on: true, icon: "pass", color: "gold" });
    expect(GLYPH.pass).toBeTruthy();
    expect(RECORD.en.names.talent_scout[2]).toContain("get hired or find a job, anywhere");
  });
  it("let staff's switch decide who sees each badge (held_only), and keep Swimming Instructor to its holders (the booking app, 2026-11-12)", () => {
    // A catalogue without held_only: HELD_ONLY is the start, Swimming Instructor stays out as Talent Scout does.
    const cat = [{ slug: "first_lap", auto: true }, { slug: "volunteer", auto: false }, { slug: "swim_instructor", icon: "swim", color: "blue", auto: false }, { slug: "run_for_her", auto: true }];
    expect(list({ ...empty, catalog: cat }).map((x) => x.slug)).toEqual(["first_lap", "front_row", "streak", "volunteer"]);
    // The switch: Volunteer and First Lap switched off, Run for Her switched on. First Lap still shows: this rider earned it.
    const sw = cat.map((b) => ({ ...b, held_only: b.slug === "volunteer" || b.slug === "first_lap" || b.slug === "swim_instructor" }));
    expect(list({ ...empty, catalog: sw }).map((x) => x.slug)).toEqual(["first_lap", "front_row", "streak", "run_for_her"]);
    const held = list({ ...empty, catalog: sw, mine: [{ slug: "swim_instructor", note: null, at: "2026-09-30T18:00:00Z" }] });
    expect(held[0]).toMatchObject({ slug: "swim_instructor", on: true, icon: "swim", color: "blue" });
    expect(GLYPH.swim).toBeTruthy();
    expect(RECORD.en.names.swim_instructor[2]).toContain("teach others to swim");
  });
  it("show Company Challenge only to a rider who holds it, on the blue briefcase, in the app's words (the booking app, 2026-11-13)", () => {
    // the database gives it after the challenge's last day; a catalogue row without held_only keeps it to its holders (BDG_HELD_ONLY)
    const cat = [{ slug: "first_lap", auto: true }, { slug: "company_challenge", icon: "medal", color: "green", system: true, auto: false }];
    expect(HELD_ONLY.has("company_challenge")).toBe(true);
    expect(list({ ...empty, catalog: cat }).map((x) => x.slug)).toEqual(["first_lap", "front_row", "streak"]);
    expect(list(empty).map((x) => x.slug)).not.toContain("company_challenge"); // no catalogue: not one staff give by hand
    // staff's switch still decides (held_only false: shown to earn)
    expect(list({ ...empty, catalog: cat.map((b) => ({ ...b, held_only: false })) }).map((x) => x.slug)).toContain("company_challenge");
    const held = list({ ...empty, catalog: cat, mine: [{ slug: "company_challenge", note: null, at: "2026-11-30T21:00:00Z" }] });
    expect(held[0]).toMatchObject({ slug: "company_challenge", on: true, icon: "briefcase", color: "blue", given: { note: null, at: "2026-11-30T21:00:00Z" }, lv: null });
    expect(GLYPH.briefcase).toBeTruthy();
    expect(RECORD.en.names.company_challenge[0]).toBe("Company Challenge");
    expect(RECORD.ar.names.company_challenge[1]).toBe("إكمال جلسة ضمن تحدي شركتك");
    expect(serverLocalize(RECORD, "es").names.company_challenge[0]).toBe("Reto de empresa");
    expect(serverLocalize(RECORD, "zh").names.company_challenge[0]).toBe("企业挑战赛");
    const html = renderToStaticMarkup(createElement(RideRecord, { locale: "en", stats: null, led: 0, badges: held, t: RECORD.en, typeName: (x: string) => x, dur: { h: "{h} h", hm: "{h} h {m} min", m: "{m} min" } }));
    expect(html).toContain("Company Challenge");
    expect(html).toContain("Finish a session in your company’s challenge");
    expect(finBadge("company_challenge", [cat], serverLocalize(RECORD, "fr").names, "fr", BADGE_SYS))
      .toEqual({ k: "badge", name: "Défi d’entreprise", icon: "briefcase", color: "blue" });
  });
  it("leave out a badge the catalogue no longer lists, unless the rider holds it", () => {
    const cat = [{ slug: "first_lap" }, { slug: "regular" }];
    expect(list({ ...empty, catalog: cat }).map((x) => x.slug)).toEqual(["first_lap", "front_row", "streak"]);
    expect(list({ ...empty, catalog: cat })[0].lv!.map((x) => x.slug)).toEqual(["first_lap", "regular"]);
  });
  it("count Race Ready from the profile", () => {
    const full = { name: "A", email: "a@b.c", phone: "+966500000000", height: 170, birth_date: "1990-01-01", country: "SA", city: "Jeddah", photo: "x", type_preference: "Road" };
    expect(profilePct(full)).toBe(100);
    expect(profilePct({ ...full, type_preference: "Any", photo: null })).toBe(78);
    expect(list(empty, rows, ses, full)[0]).toMatchObject({ slug: "complete_profile", on: true, color: "special" });
  });
  it("say when a dated badge opens", () => {
    const season = { slug: "winter_series", rule: { rides: 6, windows: [{ from: "12-01", to: "02-29" }] } };
    const at = (day: string) => badgeList(rows, ses, { ...empty, seasons: [season] }, day, null).find((x) => x.slug === "winter_series");
    // out of sight until a week before it starts and once it is over (the booking app, 2026-12-30), open in between
    expect(list({ ...empty, seasons: [season] }).find((x) => x.slug === "winter_series")).toBeUndefined();
    expect(at("2026-11-23")).toBeUndefined();
    expect(at("2026-11-24")).toMatchObject({ on: false, p: "0/6", season: { curTo: null, next: "2026-12-01" } });
    expect(at("2027-01-10")).toMatchObject({ on: false, season: { curTo: "2027-02-29" } });
    expect(at("2027-03-01")).toBeUndefined();
    // earned, it stays all year
    const one = { slug: "autumn", rule: { rides: 2, windows: [{ from: "2026-09-01", to: "2026-09-30" }] } };
    expect(badgeList(rows, ses, { ...empty, seasons: [one] }, "2027-05-01", null).find((x) => x.slug === "autumn")).toMatchObject({ on: true });
  });
  it("show Super Licence (Learn to ride) only to its holders, and the ALVAS TT as the level over Carbon Club (the booking app, 2026-12-30)", () => {
    const cat = [{ slug: "super_licence", auto: false }, { slug: "carbon", auto: true }, { slug: "alvas_tt", icon: "alvas_tt", color: "purple", auto: false }];
    const L = list({ ...empty, catalog: cat });
    expect(L.map((x) => x.slug)).not.toContain("super_licence");
    expect(L.find((x) => x.slug === "carbon")).toMatchObject({ on: false, nx: { slug: "carbon" } });
    const held = list({ ...empty, catalog: cat, mine: [{ slug: "super_licence" }, { slug: "alvas_tt" }] });
    expect(held.map((x) => x.slug)).toContain("super_licence");
    expect(held.find((x) => x.slug === "alvas_tt")).toMatchObject({ on: true, lvN: 2, nx: null, icon: "alvas_tt" });
    expect([...climb(["alvas_tt"])].sort()).toEqual(["alvas_tt", "carbon"]);
    const svg = renderToStaticMarkup(createElement(Medal, { icon: "alvas_tt", color: "purple" }));
    expect(svg).not.toContain("<text"); // no words on the medal (the booking app, 2027-01-01)
    expect(svg).not.toContain("<g");
    for (const l of ["fr", "es", "pt", "de", "id", "ms", "tl", "ru", "zh", "ja", "hi", "ne", "bn", "ur"]) {
      const n = serverLocalize(RECORD, l).names.alvas_tt;
      for (const i of [0, 1, 2]) { expect(n[i], `${l} ${i}`).toContain("ALVAS TT"); expect(n[i], `${l} ${i}`).not.toBe(RECORD.en.names.alvas_tt[i]); }
    }
  });
  it("bring the two begun with the least left forward", () => {
    expect(closestBadges(list()).map((x) => [x.show.slug, x.n, x.of])).toEqual([["regular", 4, 5], ["pole_position", 4, 5]]);
    expect(closestBadges(list({ ...empty, mine: [{ slug: "regular" }] })).map((x) => x.show.slug)).not.toContain("regular");
  });
  it("do not count an unpaid ride, unless the ride was free", () => {
    const unpaid = recordRows([row({ session_id: "s1", session_date: "2026-09-01", paid: false })]);
    expect(unpaid).toHaveLength(1);
    expect(badgeList(unpaid, new Map([["s1", { kind: "jcc", freeRide: false }]]), empty, today, null).find((x) => x.slug === "first_lap")!.on).toBe(false);
    expect(badgeList(unpaid, new Map([["s1", { kind: "saturday", freeRide: true }]]), empty, today, null).find((x) => x.slug === "first_lap")!.on).toBe(true);
  });
  it("break a clean sheet on a no-show, and count add-ons for Fuel Stop", () => {
    const r = recordRows([row({ session_id: "2026-09-01" }), row({ session_id: "2026-09-08", status: "noshow" }), row({ session_id: "2026-09-15", addons: '[{"id":"w","qty":1}]' })]);
    const s = new Map<string, RecordSession>(r.map((x) => [x.sessionId, { kind: "jcc", freeRide: false }]));
    const L = badgeList(r, s, empty, today, null);
    expect(L.find((x) => x.slug === "clean_sheet")!.p).toBe("1/10");
    expect(L.find((x) => x.slug === "fuel")!.on).toBe(true);
  });
  it("count the Saturday social ride ladder: 1, 2, 3, 5, 10, 25, 50 and 100 ride days", () => {
    const sat = new Map<string, RecordSession>(rows.map((r) => [r.sessionId, { kind: "saturday", freeRide: true }]));
    const L = list(empty, rows, sat);
    // one ladder (2026-10-09 badge ladders): the top level reached, and the next level's progress; Tailwind and Momentum
    // for the second and third Saturday rides (main's 79601a9c, 2026-11-13)
    const c = L.find((x) => x.lv?.some((y) => y.slug === "rolling_start"))!;
    expect(c).toMatchObject({ slug: "momentum", on: true, color: "orange", lvN: 3, p: "4/5", nx: { slug: "slipstream" } });
    expect(c.lv!.map((x) => [x.slug, x.on, x.color])).toEqual([["rolling_start", true, "teal"], ["tailwind", true, "silver"], ["momentum", true, "orange"],
      ["slipstream", false, expect.any(String)], ["paceline", false, expect.any(String)], ["peloton", false, expect.any(String)], ["grand_tour", false, "purple"], ["hall_of_fame", false, "special"]]);
    // circuit nights do not count: the ladder is not begun
    expect(list().find((x) => x.lv?.some((y) => y.slug === "rolling_start"))).toMatchObject({ slug: "rolling_start", on: false, lvN: 0, p: "0/1" });
  });
  it("give Front Row only where the number is shown", () => {
    const appr = new Map<string, RecordSession>(rows.map((r) => [r.sessionId, { kind: "saturday", freeRide: true, approval: true }]));
    expect(list(empty, rows, appr).find((x) => x.slug === "front_row")!.on).toBe(false);
  });
});

describe("the distance ladder (the booking app, 2026-10-16)", () => {
  // the longest Saturday ride ridden: 20 Beginners, 40 Intermediates, or the ride's own - never the rides added up
  const km = (spec: [string | null, string?, { beg: number; int: number }?][]) => {
    const r = recordRows(spec.map(([g, status], i) => row({ session_id: `2026-09-${String(i + 1).padStart(2, "0")}`, ride_group: g, status: status ?? "done" })));
    const s = new Map<string, RecordSession>(r.map((x, i) => [x.sessionId, { kind: "saturday", freeRide: true, groupKm: spec[i][2] }]));
    const top = badgeList(r, s, empty, today, null).find((x) => x.slug.startsWith("km"))!;
    return [top.lvN, top.p];
  };
  it("gives 20 km Club for a Beginners ride and 40 km Club for an Intermediates one", () => {
    expect(km([["beg"]])).toEqual([1, "20/40"]);
    expect(km([["int"]])).toEqual([2, "40/70"]);
    expect(km([["beg", "waiting"]])).toEqual([0, "0/20"]);
  });
  it("takes the longest one ride, never the total: no group rides the Beginners' 20, a ride's own distance counts", () => {
    expect(km([["beg"], ["beg"], [null]])).toEqual([1, "20/40"]);
    expect(km([["int"], ["int"], ["beg"]])).toEqual([2, "40/70"]);
    expect(km([["int", "done", { beg: 20, int: 35 }]])).toEqual([1, "35/40"]);
    expect(km([["int", "done", { beg: 20, int: 100 }]])).toEqual([4, null]);
  });
  it("counts any bike ride on any day by the distance staff gave it, and never a run (2026-10-17)", () => {
    const one = (kind: RecordSession["kind"], dist?: number, status = "done") => {
      const r = recordRows([row({ session_id: "2026-09-02", status })]);
      const top = badgeList(r, new Map([[r[0].sessionId, { kind, freeRide: false, km: dist }]]), empty, today, null).find((x) => x.slug.startsWith("km"))!;
      return [top.lvN, top.p];
    };
    expect(one("jcc")).toEqual([0, "0/20"]);
    expect(one("jcc", 45)).toEqual([2, "45/70"]);
    expect(one("petromin", 72)).toEqual([3, "72/100"]);
    expect(one("jcc", 45, "noshow")).toEqual([0, "0/20"]);
    expect(one("runher", 30)).toEqual([0, "0/20"]);
  });
  it("counts a Friday Ride by its option's distance, the ride's own, else 60 or 80 km, never the Saturday 20 (2026-12-20)", () => {
    const fri = (g: string | null, own?: { f60: number; f80: number }, km?: number, one?: boolean) => {
      const r = recordRows([row({ session_id: "2026-09-04", ride_group: g })]);
      const top = badgeList(r, new Map([[r[0].sessionId, { kind: "fri" as const, freeRide: true, approval: true, friGroupKm: own, km, one }]]), empty, today, null).find((x) => x.slug.startsWith("km"))!;
      return [top.lvN, top.p];
    };
    expect(fri("f60")).toEqual([2, "60/70"]);
    expect(fri("f80")).toEqual([3, "80/100"]);
    expect(fri("f80", { f60: 60, f80: 100 })).toEqual([4, null]);
    // booked with no option on a date that has them and no distance of its own: the first option's, as the booking app
    // counts it (_rideKm; full review 2026-12-24, was 0); a one-ride date its one distance alone
    expect(fri(null)).toEqual([2, "60/70"]);
    expect(fri(null, { f60: 50, f80: 90 })).toEqual([2, "50/70"]);
    expect(fri(null, undefined, 45)).toEqual([2, "45/70"]);
    expect(fri(null, undefined, undefined, true)).toEqual([0, "0/20"]);
    expect(fri("f60", undefined, 45, true)).toEqual([2, "45/70"]);
    // a half kilometre counts whole on the way to the next badge, as the booking app writes it ("12/20", never "12.5/20")
    expect(fri(null, undefined, 12.5)).toEqual([0, "12/20"]);
  });
});

describe("badge ladders (the booking app's _bdgFold, 2026-10-09)", () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 3 + 7 * i)).toISOString().slice(0, 10));
  const rides = (n: number, kind: RecordSession["kind"] = "jcc") => {
    const r = recordRows(days(n).map((d) => row({ session_id: d })));
    return { r, s: new Map<string, RecordSession>(r.map((x) => [x.sessionId, { kind, freeRide: kind === "saturday" }])) };
  };
  it("fold each ladder into one badge: the top level reached, its levels and the next one's progress", () => {
    const { r, s } = rides(12);
    const L = badgeList(r, s, empty, today, null), laps = L.find((x) => x.slug === "podium")!;
    expect(L.filter((x) => ["first_lap", "regular", "podium", "corniche25"].includes(x.slug))).toHaveLength(1);
    expect(laps).toMatchObject({ on: true, lvN: 3, p: "12/25", nx: { slug: "corniche25" } });
    expect(laps.lv!.map((x) => [x.slug, x.on])).toEqual([["first_lap", true], ["regular", true], ["podium", true], ["corniche25", false]]);
    // the count counts each ladder once
    expect(L.map((x) => x.slug)).not.toContain("regular");
  });
  it("count a party's rows on one night as one ride, as the booking app does (bug hunt 2026-11-18)", () => {
    const party = ["a", "b", "c", "d"].map((x, i) => row({ id: `p-${x}`, session_id: "2026-01-03", queue_num: i + 1 }));
    const r = recordRows([...party, row({ session_id: "2026-01-10" })]);
    const s = new Map<string, RecordSession>(r.map((x) => [x.sessionId, { kind: "jcc", freeRide: false }]));
    const laps = badgeList(r, s, empty, today, null).find((x) => x.slug === "first_lap" || x.slug === "regular")!;
    expect(laps).toMatchObject({ slug: "first_lap", on: true, p: "2/5" });
    expect(laps.lv!.map((x) => [x.slug, x.on])).toEqual([["first_lap", true], ["regular", false], ["podium", false], ["corniche25", false]]);
  });
  it("show a ladder not begun as its first level, with nothing reached", () => {
    const L = badgeList([], new Map(), empty, today, null), t = L.find((x) => x.slug === "t100_sprint")!;
    expect(t).toMatchObject({ on: false, lvN: 0, nx: { slug: "t100_sprint" }, manual: true });
    expect(t.lv!.map((x) => x.slug)).toEqual(["t100_sprint", "t100"]);
  });
  it("give every level under one staff gave (T100 brings the Sprint, not the run)", () => {
    const L = badgeList([], new Map(), { ...empty, mine: [{ slug: "t100", note: "Sub 4 hours", at: "2026-10-09T10:00:00Z" }] }, today, null);
    const t = L[0];
    expect(t).toMatchObject({ slug: "t100", on: true, lvN: 2, nx: null, p: null, given: { note: "Sub 4 hours" } });
    expect(t.lv!.map((x) => [x.slug, x.on])).toEqual([["t100_sprint", true], ["t100", true]]);
    expect(L.filter((x) => /^t\d/.test(x.slug)).map((x) => [x.slug, x.on])).toEqual([["t100", true], ["t100_run", false]]);
    expect(closestBadges(L).map((x) => x.item.slug)).not.toContain("t100");
  });
  it("show Ironman 70.3 and 140.6 as one staff-given badge in two levels, on a red ribbon (the booking app, 2026-11-13)", () => {
    const cat = [
      { slug: "ironman_1406", icon: "ironman_1406", color: "gold", system: true, auto: false, held_only: false, sort: 88 },
      { slug: "ironman_703", icon: "ironman_703", color: "silver", system: true, auto: false, held_only: false, sort: 89 },
    ];
    const open = badgeList([], new Map(), { ...empty, catalog: cat }, today, null).find((x) => x.slug === "ironman_703")!;
    expect(open).toMatchObject({ on: false, lvN: 0, manual: true });
    expect(open.lv!.map((x) => x.slug)).toEqual(["ironman_703", "ironman_1406"]);
    const L = badgeList([], new Map(), { ...empty, catalog: cat, mine: [{ slug: "ironman_1406", note: null, at: "2026-11-13T10:00:00Z" }] }, today, null);
    expect(L[0]).toMatchObject({ slug: "ironman_1406", on: true, lvN: 2, nx: null });
    expect(L[0].lv!.map((x) => [x.slug, x.on])).toEqual([["ironman_703", true], ["ironman_1406", true]]);
    expect(L.filter((x) => x.slug.startsWith("ironman"))).toHaveLength(1);
    const svg = renderToStaticMarkup(createElement(Medal, { icon: "ironman_1406", color: "gold" }));
    expect(svg).toContain(">140.6</text>");
    expect(svg).toContain('fill="#c8202f"');
    expect(svg).toContain('fill="#e31837"'); // the M-Dot over the distance
    expect(renderToStaticMarkup(createElement(Medal, { icon: "ironman_703", color: "silver" }))).toMatch(/fill="#e31837".*>70\.3<\/text>/);
    const t100 = renderToStaticMarkup(createElement(Medal, { icon: "t100", color: "gold" }));
    expect(t100).toContain('fill="#05274f"'); // T100's navy ribbon, and T100's own logo on the medal (2026-12-09)
    expect(t100).toContain('class="bdg-t1l"');
    expect(t100).not.toContain("#e31837");
    for (const [icon, word] of [["t100_sprint", "SPRINT"], ["t100_run", "RUN"]]) {
      const m = renderToStaticMarkup(createElement(Medal, { icon, color: "blue" }));
      expect(m).toContain('class="bdg-t1l"');
      expect(m).toContain(`>${word}</text>`);
    }
    expect(RECORD.en.names.ironman_703[0]).toBe("Ironman 70.3 Finisher");
    expect(RECORD.ar.names.ironman_1406[0]).toBe("إنجاز آيرونمان 140.6");
  });
  it("climb a ride ladder from a level staff gave, whatever was ridden", () => {
    const L = badgeList([], new Map(), { ...empty, mine: [{ slug: "podium" }] }, today, null), laps = L.find((x) => x.slug === "podium")!;
    expect(laps).toMatchObject({ on: true, lvN: 3, nx: { slug: "corniche25", p: "0/25" } });
    expect(laps.lv!.slice(0, 2).every((x) => x.on)).toBe(true);
  });
  it("count Saturday rides up the community ladder: 1, 2, 3, 5, 10, 25, 50, 100", () => {
    const { r, s } = rides(6, "saturday");
    const c = badgeList(r, s, empty, today, null).find((x) => x.lv?.some((y) => y.slug === "rolling_start"))!;
    expect(c.lv!.map((x) => x.slug)).toEqual(["rolling_start", "tailwind", "momentum", "slipstream", "paceline", "peloton", "grand_tour", "hall_of_fame"]);
    expect(c).toMatchObject({ slug: "slipstream", lvN: 4, p: "6/10", nx: { slug: "paceline" } });
    expect(closestBadges([c])[0]).toMatchObject({ show: { slug: "paceline" }, n: 6, of: 10 });
  });
  it("count Friday Rides up their own ladder, one whose session did not load by its id's -fr (the booking app, 2026-12-30)", () => {
    const FRI = ["first_light", "second_wind", "breakaway", "tempo", "echelon", "road_captain", "queen_stage", "monument"];
    const find = (r: Parameters<typeof badgeList>[0], s: Parameters<typeof badgeList>[1], first: string) => badgeList(r, s, empty, today, null).find((x) => x.lv?.some((y) => y.slug === first))!;
    const { r, s } = rides(6, "fri");
    const c = find(r, s, "first_light");
    expect(c.lv!.map((x) => x.slug)).toEqual(FRI);
    expect(c.lv!.map((x) => [x.icon, x.color].join(" "))).toEqual(["teal", "silver", "orange", "green", "blue", "gold", "purple", "special"].map((k) => `sunrise ${k}`));
    expect(c).toMatchObject({ slug: "tempo", lvN: 4, p: "6/10", nx: { slug: "echelon" } });
    expect(find(r, s, "rolling_start")).toMatchObject({ on: false, p: "0/1" });
    const sat = rides(3, "saturday");
    expect(find(sat.r, sat.s, "first_light")).toMatchObject({ slug: "first_light", on: false, p: "0/1" });
    const gone = [{ ...r[0], sessionId: "2026-12-18-fr" }, { ...r[1], sessionId: "2026-12-25-fr", status: "noshow" as string as (typeof r)[number]["status"] }];
    expect(find(gone, new Map(), "first_light")).toMatchObject({ slug: "first_light", lvN: 1, p: "1/2" });
    for (const x of FRI) for (const L of [RECORD.en, RECORD.ar]) expect(L.names[x].every(Boolean)).toBe(true);
  });
  it("give the second and third Saturday rides a step each, Tailwind and Momentum (the booking app, new features build F1, 2026-11-13)", () => {
    const sat = (n: number, kind: RecordSession["kind"] = "saturday") => {
      const { r, s } = rides(n, kind);
      return badgeList(r, s, empty, today, null).find((x) => x.lv?.some((y) => y.slug === "rolling_start"))!;
    };
    expect(sat(1)).toMatchObject({ slug: "rolling_start", lvN: 1, p: "1/2", nx: { slug: "tailwind", on: false } });
    expect(sat(2)).toMatchObject({ slug: "tailwind", on: true, lvN: 2, p: "2/3", nx: { slug: "momentum" } });
    expect(sat(3)).toMatchObject({ slug: "momentum", on: true, lvN: 3, p: "3/5", nx: { slug: "slipstream" } });
    expect(closestBadges([sat(2)])[0]).toMatchObject({ show: { slug: "momentum" }, n: 2, of: 3 });
    // drawn as the app draws them (BDG_SYS): the Saturday ladder's wind, on the silver and the orange medal
    expect(sat(3).lv!.slice(1, 3).map((x) => [x.slug, x.icon, x.color])).toEqual([["tailwind", "wind", "silver"], ["momentum", "wind", "orange"]]);
    // a circuit evening is not a Saturday ride, and a run is not a ride
    expect(sat(3, "jcc")).toMatchObject({ slug: "rolling_start", on: false, lvN: 0, p: "0/1" });
    expect(sat(3, "runher")).toMatchObject({ slug: "rolling_start", on: false, lvN: 0 });
    // the app's own words (bdgTailwind, bdgMomentum and their D and A lines), in English, Arabic and the other languages
    expect(RECORD.en.names.tailwind).toEqual(["Tailwind", "2 community rides", "A tailwind is the wind at your back. Your second community ride puts it behind you."]);
    expect(RECORD.ar.names.momentum.slice(0, 2)).toEqual(["الزخم", "3 جولات مجتمعية"]);
    expect(serverLocalize(RECORD, "fr").names.tailwind[0]).toBe("Vent arrière");
    expect(serverLocalize(RECORD, "ur").names.momentum[1]).toBe("3 کمیونٹی رائیڈز");
    expect(serverLocalize(RECORD, "de").names.momentum[0]).toBe("Schwung");
    const { r, s } = rides(2, "saturday");
    const html = renderToStaticMarkup(createElement(RideRecord, { locale: "en", stats: null, led: 0, badges: badgeList(r, s, empty, today, null), t: RECORD.en, typeName: (x: string) => x, dur: { h: "{h} h", hm: "{h} h {m} min", m: "{m} min" } }));
    expect(html).toContain('aria-label="Tailwind · Level 2 of 8: 2 community rides"');
    // the rating pop-up's last screen names a fresh one in the page's language, drawn as the app draws it
    expect(finBadge("momentum", [[{ slug: "momentum", icon: "medal", color: "green", system: true }]], serverLocalize(RECORD, "ar").names, "ar", BADGE_SYS))
      .toEqual({ k: "badge", name: "الزخم", icon: "wind", color: "orange" });
  });
  it("draw a ladder as one tile with a dot per level, and its next level among the closest", () => {
    const { r, s } = rides(9, "saturday");
    const html = renderToStaticMarkup(createElement(RideRecord, { locale: "en", stats: null, led: 0, badges: badgeList(r, s, empty, today, null), t: RECORD.en, typeName: (x: string) => x, dur: { h: "{h} h", hm: "{h} h {m} min", m: "{m} min" } }));
    expect(html).toContain('aria-label="Slipstream · Level 4 of 8: 5 community rides"');
    expect(html).toMatch(/<span class="mr-badge-lv" aria-hidden="true">(<i class="on"><\/i>){4}(<i><\/i>){4}<\/span>/);
    // nine nights first in the queue, too: Pole Master (10 since 2026-10-12) is one away, as Paceline is, and comes first
    expect(html.match(/<strong>[^<]*<\/strong>/g)).toEqual(["<strong>Podium Pace</strong>", "<strong>Pole Master</strong>"]);
  });
  it("count Front Row's levels in nights first in the queue and ridden: 1, 5, 10, 25, 50", () => {
    const front = (r: ReturnType<typeof recordRows>, kind: RecordSession["kind"] = "jcc", freeRide = false) =>
      badgeList(r, new Map(r.map((x) => [x.sessionId, { kind, freeRide }])), empty, today, null).find((x) => x.lv?.some((y) => y.slug === "front_row"))!;
    const first = (n: number, o: Record<string, unknown> = {}) => recordRows(days(n).map((d) => row({ session_id: d, ...o })));
    expect(front(first(1))).toMatchObject({ slug: "front_row", on: true, lvN: 1, p: "1/5", nx: { slug: "pole_position" } });
    expect(front(first(4))).toMatchObject({ slug: "front_row", lvN: 1, p: "4/5" });
    expect(front(first(5))).toMatchObject({ slug: "pole_position", lvN: 2, p: "5/10", nx: { slug: "pole_master" } });
    expect(front(first(10))).toMatchObject({ slug: "pole_master", lvN: 3, p: "10/25", nx: { slug: "grid_leader" } });
    expect(front(first(25))).toMatchObject({ slug: "grid_leader", lvN: 4, p: "25/50", nx: { slug: "pole_legend" } });
    expect(front(first(50))).toMatchObject({ slug: "pole_legend", lvN: 5, nx: null, p: null, color: "special" });
    expect(front(first(50)).lv!.map((x) => [x.slug, x.on])).toEqual([["front_row", true], ["pole_position", true], ["pole_master", true], ["grid_leader", true], ["pole_legend", true]]);
    // booking #1 alone is not enough: unpaid, never checked in or a no-show never count
    for (const o of [{ paid: false }, { status: "waiting" }, { status: "active", paid: false }, { status: "noshow" }]) expect(front(first(5, o)), JSON.stringify(o)).toMatchObject({ on: false, lvN: 0, p: "0/1" });
    // nights never closed out, their days over (_bdgOver, 2026-12-30)
    expect(front(first(5, { status: "active" }))).toMatchObject({ slug: "pole_position", lvN: 2 });
    // a free ride counts unpaid, and an own bike counts once checked in
    expect(front(first(5, { paid: false }), "saturday", true)).toMatchObject({ slug: "pole_position", lvN: 2 });
    expect(front(first(1, { paid: false, status: "active", type_preference: "Own" }))).toMatchObject({ slug: "front_row", on: true });
    // a later number on the night is not first in the queue, and a party's rows are one night
    expect(front(first(5, { queue_num: 2 }))).toMatchObject({ on: false, p: "0/1" });
    const party = recordRows([row({ session_id: "2026-09-01" }), row({ id: "p2", session_id: "2026-09-01" })]);
    expect(front(party)).toMatchObject({ slug: "front_row", lvN: 1, p: "1/5" });
  });
  it("give every level under one staff gave on a staff ladder (Carbon Owner brings Road Bike Owner and Bike Owner)", () => {
    const L = badgeList([], new Map(), { ...empty, mine: [{ slug: "carbon_owner", note: "Bought in October" }] }, today, null);
    expect(L[0]).toMatchObject({ slug: "carbon_owner", on: true, lvN: 3, nx: null, icon: "bike", color: "special", given: { note: "Bought in October" } });
    expect(L[0].lv!.map((x) => [x.slug, x.on])).toEqual([["bike_owner", true], ["road_owner", true], ["carbon_owner", true]]);
    expect(L.filter((x) => ["bike_owner", "road_owner", "carbon_owner"].includes(x.slug))).toHaveLength(1);
    const m = badgeList([], new Map(), { ...empty, mine: [{ slug: "senior_marshal" }] }, today, null).find((x) => x.lv?.some((y) => y.slug === "marshal"))!;
    expect(m).toMatchObject({ slug: "senior_marshal", on: true, lvN: 2, nx: { slug: "chief_marshal", on: false } });
    expect(m.lv!.map((x) => x.slug)).toEqual(["marshal", "senior_marshal", "chief_marshal", "clerk_of_course", "race_director"]);
    // the Volunteer hours ladder (the booking app, VL14): the database gives Volunteer 25, the tile folds the five levels
    const v = badgeList([], new Map(), { ...empty, mine: [{ slug: "volunteer_25" }] }, today, null).find((x) => x.lv?.some((y) => y.slug === "volunteer"))!;
    expect(v).toMatchObject({ slug: "volunteer_25", on: true, lvN: 3, icon: "hand", color: "purple", nx: { slug: "volunteer_50", on: false } });
    expect(v.lv!.map((x) => [x.slug, x.on])).toEqual([["volunteer", true], ["volunteer_10", true], ["volunteer_25", true], ["volunteer_50", false], ["volunteer_100", false]]);
    expect([...climb(["carbon_owner", "grand_champion"])].sort()).toEqual(["bike_owner", "carbon_owner", "champion", "grand_champion", "hat_trick", "road_owner"]);
    // five levels on each of the seven ladders (2026-10-12): the top one brings all four under it
    expect([...climb(["world_champion", "race_director"])].sort()).toEqual(["champion", "chief_marshal", "clerk_of_course", "dynasty", "grand_champion", "hat_trick", "marshal", "race_director", "senior_marshal", "world_champion"]);
    const w = badgeList([], new Map(), { ...empty, mine: [{ slug: "world_champion" }] }, today, null)[0];
    expect(w).toMatchObject({ slug: "world_champion", lvN: 5, nx: null, icon: "trophy", color: "special" });
    expect(w.lv!.find((x) => x.slug === "grand_champion")).toMatchObject({ color: "red" });
  });
  it("climb a set of slugs held", () => {
    expect([...climb(["t100", "marshal"])].sort()).toEqual(["marshal", "t100", "t100_sprint"]);
    expect([...climb(["perfect_month"])].sort()).toEqual(["perfect_month", "perfect_week"]);
    expect([...climb(["first_lap"])]).toEqual(["first_lap"]);
  });
});

describe("Run for Her's pink ribbon (run_for_her, 2026-10-05)", () => {
  // A finished run is a done row on a session of kind 'runher' (event_kind 'community', ride_kind 'runher').
  const DAYS = ["2026-08-08", "2026-08-15", "2026-08-22", "2026-08-29", "2026-09-05"];
  const runRows = (status: string, n = 1) => recordRows(DAYS.slice(0, n).map((d) => row({ session_id: `${d}-rh`, session_date: d, status, paid: false, type_preference: "None", run_km: 5 })));
  const runSes = (rows: { sessionId: string }[]) => new Map<string, RecordSession>(rows.map((r) => [r.sessionId, { kind: "runher", freeRide: true, approval: false }]));
  const catalog = [{ slug: "run_for_her", icon: "ribbon", color: "red", system: true, auto: true }, { slug: "first_lap", system: true, auto: true }, { slug: "slipstream", system: true, auto: true }];
  it("stays hidden until a run is finished (done), then shows as the pink ribbon", () => {
    for (const status of ["waiting", "waitlist", "active", "noshow"]) {
      const r = runRows(status);
      expect(badgeList(r, runSes(r), empty, today, null).map((x) => x.slug), status).not.toContain("run_for_her");
    }
    const done = runRows("done");
    const b = badgeList(done, runSes(done), empty, today, null).find((x) => x.slug === "run_for_her");
    expect(b).toMatchObject({ on: true, icon: "ribbon", color: "pink" });
  });
  it("is drawn on the pink medal even though the badges table holds it as red", () => {
    const done = runRows("done");
    expect(badgeList(done, runSes(done), { ...empty, catalog }, today, null).find((x) => x.slug === "run_for_her")).toMatchObject({ on: true, icon: "ribbon", color: "pink" });
    expect(badgeList(recordRows([row({ session_id: "2026-09-01" })]), new Map([["2026-09-01", { kind: "jcc", freeRide: false }]]), { ...empty, catalog }, today, null).map((x) => x.slug)).not.toContain("run_for_her");
  });
  it("is not earned on a ride of another kind, and a run never counts towards the Saturday ladder", () => {
    const sat = recordRows([row({ session_id: "2026-09-05" })]);
    expect(badgeList(sat, new Map([["2026-09-05", { kind: "saturday", freeRide: true }]]), empty, today, null).map((x) => x.slug)).not.toContain("run_for_her");
    const runs = runRows("done", 5);
    const L = badgeList(runs, runSes(runs), empty, today, null);
    // not earned, and nothing counted (the ladder's thresholds are the Saturday badges' own business)
    for (const slug of ["rolling_start", "slipstream", "paceline"]) {
      const b = L.flatMap((x) => x.lv ?? [x]).find((x) => x.slug === slug);
      expect(b).toMatchObject({ on: false });
      expect(String(b?.p)).toMatch(/^0\//);
    }
    // a run is not a ride (the owner, 2026-10-18: no cycling on a session without a bike): no First Lap
    expect(L.flatMap((x) => x.lv ?? [x]).find((x) => x.slug === "first_lap")!.on).toBe(false);
  });
  it("is drawn as the booking app draws it: the ribbon on the pink special medal", () => {
    const svg = renderToStaticMarkup(createElement(Medal, { icon: "ribbon", color: "pink" }));
    expect(svg).toContain("bdg-sp");
    for (const c of ["#ffc9da", "#f2789f", "#c2416e", "#a3325b"]) expect(svg).toContain(c);
    expect(svg).toContain('class="rb o"');
  });
  it("does not make the distance a favourite bike, nor a run a ride (2026-10-18)", () => {
    const runs = runRows("done", 2);
    expect(rideStats(runs, runSes(runs), today)).toBeNull();
    expect(runs.map((r) => r.runKm)).toEqual([5, 5]);
  });
});

describe("Victory Lap's lap ring (victory_lap, 2026-10-17)", () => {
  // A finished race is a done row on a session of kind 'vlap' (checked out, or the session closed out).
  const vlRows = (status: string) => recordRows([row({ session_id: "2026-10-26-vl", session_date: "2026-10-26", status, paid: true, type_preference: "None", vl: { race: "ws", div: "so", shirt: "S" } })]);
  const vlSes = (rows: { sessionId: string }[]) => new Map<string, RecordSession>(rows.map((r) => [r.sessionId, { kind: "vlap", freeRide: false, approval: false }]));
  it("stays hidden until the race is finished (done), then shows as the lap ring", () => {
    for (const status of ["waiting", "waitlist", "active", "noshow"]) {
      const r = vlRows(status);
      expect(badgeList(r, vlSes(r), empty, "2026-10-27", null).map((x) => x.slug), status).not.toContain("victory_lap");
    }
    const done = vlRows("done");
    expect(badgeList(done, vlSes(done), empty, "2026-10-27", null).find((x) => x.slug === "victory_lap")).toMatchObject({ on: true, icon: "lapring", color: "vlap" });
    // whatever colour the badges table holds it in
    const catalog = [{ slug: "victory_lap", icon: "medal", color: "purple", system: true, auto: true }];
    expect(badgeList(done, vlSes(done), { ...empty, catalog }, "2026-10-27", null).find((x) => x.slug === "victory_lap")).toMatchObject({ on: true, icon: "lapring", color: "vlap" });
  });
  it("is not earned on any other kind, and the race never counts towards the Saturday ladder or a distance badge", () => {
    const sat = recordRows([row({ session_id: "2026-09-05" })]);
    expect(badgeList(sat, new Map([["2026-09-05", { kind: "saturday", freeRide: true }]]), empty, today, null).map((x) => x.slug)).not.toContain("victory_lap");
    const done = vlRows("done");
    const L = badgeList(done, vlSes(done), empty, "2026-10-27", null).flatMap((x) => x.lv ?? [x]);
    expect(L.find((x) => x.slug === "rolling_start")).toMatchObject({ on: false });
    expect(L.find((x) => x.slug === "km20")).toMatchObject({ on: false });
  });
  it("is drawn as the booking app draws it: the lap ring on the black-and-white special medal (2026-10-27)", () => {
    const svg = renderToStaticMarkup(createElement(Medal, { icon: "lapring", color: "vlap" }));
    expect(svg).toContain("bdg-sp");
    for (const c of ["#bdbdbd", "#333333", "#000000"]) expect(svg).toContain(c);
    expect(svg).not.toMatch(/#b9a6ff|#5b3fd6|#1b1236|#140c2e/);
    expect(svg).toContain('r="8.4"');
    expect(RECORD.en.names.victory_lap[0]).toBe("Victory Lap");
    expect(RECORD.ar.names.victory_lap[0]).toBe("فيكتوري لاب");
  });
});

// Victory Lap 2nd Edition (the booking app, 2026-12-27): a badge of its own, the lap ring with a 2 inside it. The date's
// mark (sessions.vl.ed, read into the record's session as vlEd) or its id says which edition a finished race was.
describe("Victory Lap 2nd Edition's lap ring (victory_lap_2, 2026-12-27)", () => {
  const vl = (id: string, status = "done") => row({ session_id: id, session_date: id.slice(0, 10), status, paid: true, type_preference: "None", vl: { race: "ws", div: "so", shirt: "S" } });
  const ED1 = "2026-10-26-vl", ED2 = "2027-01-02-vl", LATER = "2027-06-05-vl";
  const ses = (...x: [string, RecordSession][]) => new Map<string, RecordSession>(x);
  const first: RecordSession = { kind: "vlap", freeRide: false, approval: false }, second: RecordSession = { ...first, vlEd: 2 };
  const held = (rows: ReturnType<typeof recordRows>, s: Map<string, RecordSession>) => badgeList(rows, s, empty, "2027-06-10", null).filter((x) => x.on && /^victory_lap/.test(x.slug)).map((x) => x.slug).sort();

  it("splits the two badges by edition", () => {
    expect(held(recordRows([vl(ED1)]), ses([ED1, first]))).toEqual(["victory_lap"]);
    expect(held(recordRows([vl(ED2)]), ses([ED2, second]))).toEqual(["victory_lap_2"]);
    expect(held(recordRows([vl(ED1), vl(ED2)]), ses([ED1, first], [ED2, second]))).toEqual(["victory_lap", "victory_lap_2"]);
    // a later date marked as the 2nd edition by its settings alone
    expect(held(recordRows([vl(LATER)]), ses([LATER, second]))).toEqual(["victory_lap_2"]);
    expect(held(recordRows([vl(LATER)]), ses([LATER, first]))).toEqual(["victory_lap"]);
  });
  it("knows the 2nd edition's date by its id when its session is not loaded, or is loaded without the mark", () => {
    expect(held(recordRows([vl(ED2)]), new Map())).toEqual(["victory_lap_2"]);
    expect(held(recordRows([vl(ED2)]), ses([ED2, first]))).toEqual(["victory_lap_2"]);
    expect(held(recordRows([vl(ED1)]), new Map())).toEqual(["victory_lap"]); // the first's, by its id's -vl
    expect(vlEdition(ED2, new Map())).toBe(2);
    expect(vlEdition(ED1, new Map())).toBe(1);
    expect(vlEdition("2027-01-02", new Map())).toBe(0);
    expect(vlEdition(ED2, ses([ED2, { kind: "jcc", freeRide: false }]))).toBe(0); // a loaded session's kind decides
  });
  it("stays hidden until the race is finished, and is held only", () => {
    for (const status of ["waiting", "waitlist", "active", "noshow"]) {
      expect(badgeList(recordRows([vl(ED2, status)]), ses([ED2, second]), empty, "2027-01-03", null).map((x) => x.slug), status).not.toContain("victory_lap_2");
    }
    expect(HELD_ONLY.has("victory_lap_2")).toBe(true);
    // whatever colour the badges table holds it in: the first's special medal
    const catalog = [{ slug: "victory_lap_2", icon: "lapring2", color: "purple", system: true, auto: true }];
    expect(badgeList(recordRows([vl(ED2)]), ses([ED2, second]), { ...empty, catalog }, "2027-01-03", null).find((x) => x.slug === "victory_lap_2")).toMatchObject({ on: true, icon: "lapring2", color: "vlap" });
  });
  it("is drawn as the booking app draws it and named in every language", () => {
    expect(BADGE_SYS.victory_lap_2).toEqual(["lapring2", "vlap"]);
    expect(GLYPH.lapring2).toBe('<circle class="s" cx="12" cy="12.6" r="8.4"/><path class="s" d="M12 2.2v3.2"/><path class="s" d="M9.7 11.6a2.4 2.4 0 1 1 4.2 1.6L9.7 17.5h4.8"/>');
    const svg = renderToStaticMarkup(createElement(Medal, { icon: "lapring2", color: "vlap" }));
    for (const c of ["#bdbdbd", "#333333", "#000000"]) expect(svg).toContain(c);
    expect(svg).toContain("M9.7 11.6a2.4");
    expect(RECORD.en.names.victory_lap_2).toEqual(["Victory Lap 2", "Finish Victory Lap 2nd Edition.", "The lap ring, for everyone who raced and finished Victory Lap 2nd Edition with the MicroMobility community."]);
    expect(RECORD.ar.names.victory_lap_2).toEqual(["فيكتوري لاب 2", "إكمال سباق فيكتوري لاب النسخة الثانية.", "حلقة اللفة، لكل من شارك وأكمل سباق فيكتوري لاب النسخة الثانية مع مجتمع مايكروموبيليتي."]);
    const fr = (serverLocalize(RECORD, "fr").names as Record<string, readonly string[]>).victory_lap_2;
    expect(fr).toEqual(["Victory Lap 2", "Terminer la Victory Lap 2nd Edition.", "L’anneau du tour, pour toutes celles et ceux qui ont couru et terminé la Victory Lap 2nd Edition avec la communauté MicroMobility."]);
  });
  it("pops up once like the first, on the day it was earned, and the race pop-up may show it", () => {
    expect(CHEER_ORDER.indexOf("victory_lap_2")).toBe(CHEER_ORDER.indexOf("victory_lap") + 1);
    expect(RACE_MEDALS.has("victory_lap_2")).toBe(true);
    const rows = recordRows([vl(ED1), vl(ED2)]);
    expect(eventDays(rows, ses([ED1, first], [ED2, second]), new Map())).toMatchObject({ victory_lap: "2026-10-26", victory_lap_2: "2027-01-02" });
    expect(eventDays(recordRows([vl(ED2)]), new Map(), new Map())).toEqual({ victory_lap_2: "2027-01-02" });
    expect(eventDays(recordRows([vl(ED1)]), ses([ED1, first]), new Map())).toEqual({ victory_lap: "2026-10-26" });
  });
});

describe("your rides", () => {
  it("count nights, the favourite type, the time on the bike and the first ride", () => {
    const rows = recordRows([
      row({ session_id: "2026-09-29", queue_num: 7, ride_duration: 50 }), row({ id: "p2", session_id: "2026-09-29", queue_num: 8, type_preference: "Hybrid", ride_duration: 50 }),
      row({ session_id: "2026-09-15", ride_duration: 70 }), row({ session_id: "2025-12-01", type_preference: "Hybrid" }),
    ]);
    const s = rideStats(rows, new Map(), today)!;
    expect(s).toMatchObject({ year: 2, fav: "Road", minutes: 120, first: "2025-12-01", nWeeks: 2 });
    expect(s.weeks).toHaveLength(26);
    expect(s.weeks[25]).toBe(true);
    expect(rideStats(recordRows([row({ session_id: "x", status: "waiting" })]), new Map(), today)).toBeNull();
  });
});

describe("the booking app's paid and checked-in rules (bh14)", () => {
  const jcc = (r: { sessionId: string }[]) => new Map<string, RecordSession>(r.map((x) => [x.sessionId, { kind: "jcc", freeRide: false }]));
  const on = (r: ReturnType<typeof recordRows>, slug: string) => badgeList(r, jcc(r), empty, today, null).flatMap((x) => x.lv ?? [x]).find((x) => x.slug === slug)!.on;
  it("count a ride on the rider's own bike, never paid for, as ridden (_rideCompleted, _bdgRode)", () => {
    const own = recordRows([row({ session_id: "2026-09-01", paid: false, type_preference: "Own" })]);
    expect(on(own, "first_lap")).toBe(true);
    expect(rideStats(own, jcc(own), today)).toMatchObject({ first: "2026-09-01", fav: null });
    expect(on(recordRows([row({ session_id: "2026-09-01", paid: false })]), "first_lap")).toBe(false);
  });
  it("count a night never closed out for its paid riders once the day is over (_bdgOver)", () => {
    const night = (o: Record<string, unknown> = {}) => recordRows([row({ session_id: "2026-09-01", status: "active", ...o })]);
    expect(on(night(), "first_lap")).toBe(true);
    expect(on(night({ paid: false }), "first_lap")).toBe(false);
    expect(on(night({ status: "waiting" }), "first_lap")).toBe(false);
    expect(badgeList(night(), jcc(night()), empty, "2026-09-01", null).flatMap((x) => x.lv ?? [x]).find((x) => x.slug === "first_lap")!.on).toBe(false);
  });
  it("give Squad Captain only when every rider of the night is checked in and paid", () => {
    const night = (o: Record<string, unknown> = {}) => recordRows([row({ session_id: "2026-09-02" }), row({ id: "n2", session_id: "2026-09-02" }), row({ id: "n3", session_id: "2026-09-02", ...o })]);
    expect(on(night(), "squad")).toBe(true);
    for (const o of [{ status: "waiting" }, { status: "noshow" }, { paid: false }]) expect(on(night(o), "squad"), JSON.stringify(o)).toBe(false);
    expect(on(night({ paid: false, type_preference: "Own" }), "squad")).toBe(true);
  });
  it("give Fuel Stop only for add-ons paid for, Carbon only for a ride paid for", () => {
    const fuel = (o: Record<string, unknown>) => on(recordRows([row({ session_id: "2026-09-03", addons: [{ id: "w", qty: 1, p: 10 }], ...o })]), "fuel");
    expect(fuel({})).toBe(true);
    expect(fuel({ paid: false })).toBe(false);
    expect(fuel({ status: "waiting" })).toBe(false);
    expect(fuel({ addons: [{ id: "w", qty: 1, p: 0 }] })).toBe(false); // an extra at no cost
    expect(fuel({ price: 0 })).toBe(false); // on the house
    expect(fuel({ price: 0, promo_code: "FREE10" })).toBe(true);
    expect(on(recordRows([row({ session_id: "2026-09-04", type_preference: "Road Carbon", paid: false })]), "carbon")).toBe(false);
    expect(on(recordRows([row({ session_id: "2026-09-04", type_preference: "Road Carbon" })]), "carbon")).toBe(true);
  });
});

describe("Rode with Defe (defe_ride, 2026-10-18)", () => {
  // Checked in (active or done) on the Saturday ride with Defe, session 2026-10-24: members and Defe riders alike.
  const sat = new Map<string, RecordSession>([["2026-10-24", { kind: "saturday", freeRide: true, approval: true }], ["2026-10-17", { kind: "saturday", freeRide: true, approval: true }]]);
  const on = (sid: string, status: string) => badgeList(recordRows([row({ session_id: sid, status, paid: false })]), sat, empty, today, null).find((x) => x.slug === "defe_ride");
  it("comes with a check-in on the Defe ride and is drawn as the ribbon wheel", () => {
    expect(on("2026-10-24", "active")).toMatchObject({ on: true, icon: "defewheel", color: "defe" });
    expect(on("2026-10-24", "done")).toMatchObject({ on: true });
  });
  it("stays hidden without a check-in, and on any other ride", () => {
    for (const status of ["waiting", "noshow", "cancelled"]) expect(on("2026-10-24", status)?.on ?? false, status).toBe(false);
    expect(on("2026-10-17", "done")?.on ?? false).toBe(false);
  });
  it("is drawn on its own rose-into-berry medal", () => {
    const html = renderToStaticMarkup(createElement(Medal, { icon: "defewheel", color: "defe" }));
    expect(html).toContain("#f6c3d6");
    expect(html).toContain("#a22b63");
  });
});

describe("the Blood Donor and Volunteer badges (2026-11-05)", () => {
  const BD = "2026-11-05-bd";
  const bdRows = (donated: string | null) => recordRows([row({ id: "q1", session_id: BD, session_date: "2026-11-05", status: "done", donated_at: donated })]);
  const bdSes = new Map([[BD, { kind: "blood" as const, freeRide: true }]]);

  it("Blood Donor follows staff's Donated mark, and stays out of sight without it", () => {
    expect(badgeList(bdRows("2026-11-05T16:00:00Z"), bdSes, empty, today, null).find((x) => x.slug === "blood_donor")).toMatchObject({ on: true, icon: "drop", color: "red" });
    expect(badgeList(bdRows(null), bdSes, empty, today, null).map((x) => x.slug)).not.toContain("blood_donor");
  });

  it("a donation is not a ride", () => {
    expect(badgeList(bdRows("2026-11-05T16:00:00Z"), bdSes, empty, today, null).find((x) => x.slug === "first_lap")?.on).toBe(false);
  });

  it("Volunteer is given by staff, on its own special medal, and worded in English and Arabic", () => {
    const L = badgeList([], new Map(), { ...empty, mine: [{ slug: "volunteer", note: "Blood Donation night", at: "2026-11-05T18:00:00Z" }] }, today, null);
    expect(L.find((x) => x.slug === "volunteer")).toMatchObject({ on: true, icon: "hand", color: "volunteer", given: { note: "Blood Donation night" } });
    expect(badgeList([], new Map(), empty, today, null).find((x) => x.slug === "volunteer")).toMatchObject({ on: false });
    expect(RECORD.en.names.blood_donor[0]).toBe("Blood Donor");
    expect(RECORD.ar.names.volunteer[0]).toBe("التطوع");
  });
});

describe("the Blood Donation Visitor badge (blood_visitor, 2026-11-06)", () => {
  const BD = "2026-11-05-bd";
  const bvRows = (o: Record<string, unknown>) => recordRows([row({ id: "q1", session_id: BD, session_date: "2026-11-05", status: "done", blood_role: "visitor", ...o })]);
  const bdSes = new Map([[BD, { kind: "blood" as const, freeRide: true }]]);
  const slugs = (rows: ReturnType<typeof bvRows>, s: Map<string, RecordSession> = bdSes) => badgeList(rows, s, empty, today, null).map((x) => x.slug);

  it("is earned by a visitor's booking on a Blood Donation session that staff checked out, on the teal medal with the drop's outline", () => {
    expect(badgeList(bvRows({}), bdSes, empty, today, null).find((x) => x.slug === "blood_visitor")).toMatchObject({ on: true, icon: "dropo", color: "teal" });
    expect(GLYPH.dropo).toContain("evenodd");
  });

  it("goes to donors as well (the owner, 2026-11-06): a donor checked out, or marked Donated while still checked in", () => {
    expect(slugs(bvRows({ blood_role: null }))).toContain("blood_visitor");
    expect(slugs(bvRows({ blood_role: "donor" }))).not.toContain("blood_donor"); // Blood Donor only with the Donated mark
    expect(slugs(bvRows({ blood_role: "donor", status: "active", donated_at: "2026-11-05T18:00:00Z" }))).toEqual(expect.arrayContaining(["blood_visitor", "blood_donor"]));
  });

  it("stays out of sight until then: not checked out, another kind of session, or one that did not load", () => {
    expect(slugs(bvRows({ status: "active" }))).not.toContain("blood_visitor");
    expect(slugs(bvRows({ status: "waiting" }))).not.toContain("blood_visitor");
    expect(slugs(bvRows({ blood_role: null, status: "waiting" }))).not.toContain("blood_visitor");
    expect(slugs(bvRows({}), new Map([[BD, { kind: "event" as const, freeRide: true }]]))).not.toContain("blood_visitor");
    expect(slugs(bvRows({}), new Map())).not.toContain("blood_visitor");
  });

  it("is not Blood Donor, and a visit is not a ride", () => {
    const L = badgeList(bvRows({}), bdSes, empty, today, null);
    expect(L.map((x) => x.slug)).not.toContain("blood_donor");
    expect(L.find((x) => x.slug === "first_lap")?.on).toBe(false);
  });

  it("is worded by the event's own words, never the browser's dictionary", () => {
    expect(bloodWords(serverL("en")).visitorBadge[0]).toBe("Blood Donation Visitor");
    expect(bloodWords(serverL("ar")).visitorBadge[0]).toBe("زيارة حملة التبرع بالدم");
    expect(RECORD.en.names.blood_visitor).toBeUndefined();
  });
});

describe("the Farmhouse Night badge (farmhouse_night, 2026-11-14)", () => {
  // Coming to a Farm House Night (ride_kind 'farm', session id '<date>-fh'): a booking staff checked in (active) or checked
  // out (done), read from every row, as the night has no bike; shown only to those who came, as the night itself is
  // community members' alone.
  const FH = "2026-11-19-fh";
  const fhRows = (o: Record<string, unknown>) => recordRows([row({ id: "q1", session_id: FH, session_date: "2026-11-19", status: "done", paid: false, type_preference: "None", ...o })]);
  const fhSes = new Map<string, RecordSession>([[FH, { kind: "farm", freeRide: true, approval: true }]]);
  const slugs = (rows: ReturnType<typeof fhRows>, s: Map<string, RecordSession> = fhSes) => badgeList(rows, s, empty, today, null).map((x) => x.slug);

  it("is earned by a booking on a farm night that staff checked in or checked out, on its own medal: the barn under the moon", () => {
    for (const status of ["active", "done"]) {
      expect(badgeList(fhRows({ status }), fhSes, empty, today, null).find((x) => x.slug === "farmhouse_night"), status).toMatchObject({ on: true, icon: "barn", color: "farm" });
    }
    expect(BADGE_SYS.farmhouse_night).toEqual(["barn", "farm"]);
    expect(GLYPH.barn).toContain("evenodd");
    // the badges table may hold it in an ordinary colour: still its own medal
    const catalog = [{ slug: "farmhouse_night", icon: "barn", color: "red", system: true, auto: true }];
    expect(badgeList(fhRows({}), fhSes, { ...empty, catalog }, today, null).find((x) => x.slug === "farmhouse_night")).toMatchObject({ on: true, icon: "barn", color: "farm" });
  });

  it("stays out of sight until then: waiting, cancelled, a no-show, or a night of another kind", () => {
    for (const status of ["waiting", "cancelled", "noshow"]) expect(slugs(fhRows({ status })), status).not.toContain("farmhouse_night");
    const sat = recordRows([row({ id: "q2", session_id: "2026-11-21", session_date: "2026-11-21", status: "done" })]);
    expect(slugs(sat, new Map([["2026-11-21", { kind: "saturday" as const, freeRide: true }]]))).not.toContain("farmhouse_night");
    expect(slugs(fhRows({}), new Map([[FH, { kind: "event" as const, freeRide: true }]]))).not.toContain("farmhouse_night");
    expect(HELD_ONLY.has("farmhouse_night")).toBe(true);
    // a catalogue row without held_only keeps it to its holders
    expect(badgeList(fhRows({ status: "waiting" }), fhSes, { ...empty, catalog: [{ slug: "farmhouse_night", icon: "barn", color: "red", system: true, auto: true }] }, today, null).map((x) => x.slug)).not.toContain("farmhouse_night");
  });

  it("counts a farm night whose session did not load by its id's -fh, and no other id", () => {
    expect(slugs(fhRows({}), new Map())).toContain("farmhouse_night");
    expect(slugs(fhRows({ session_id: "2026-11-19-fh-2", id: "q4" }), new Map())).toContain("farmhouse_night");
    expect(slugs(fhRows({ status: "waiting" }), new Map())).not.toContain("farmhouse_night");
    for (const id of ["2026-11-19-bd", "2026-11-19", "2026-11-19-fhx"]) expect(slugs(fhRows({ session_id: id, id: "q5" }), new Map()), id).not.toContain("farmhouse_night");
  });

  it("is not a ride", () => {
    const L = badgeList(fhRows({}), fhSes, empty, today, null);
    expect(L.find((x) => x.slug === "first_lap")?.on).toBe(false);
    expect(L.find((x) => x.slug === "rolling_start")?.on).toBe(false);
  });

  it("is worded by the night's own words on the server, never the browser's dictionary", () => {
    expect(farmBadge(serverL("en"))).toEqual(["Farmhouse Night", "Come to one of our farmhouse nights.",
      "For joining a MicroMobility farmhouse night, an evening at the farm for community members and their families. Given once our team checks you in."]);
    expect(farmBadge(serverL("ar"))).toEqual(["ليلة فارم هاوس", "حضور ليلة فارم هاوس معنا.",
      "لحضورك ليلة فارم هاوس مع مايكروموبيليتي، أمسية في المزرعة لأعضاء المجتمع وعائلاتهم. تُمنح بعد أن يسجّل فريقنا حضورك."]);
    expect(farmBadge(serverL("fr"))[0]).toBe("Soirée à la ferme"); // the booking app's own French
    expect(farmBadge(serverL("de"))[0]).toBe("Farmhaus-Abend");
    expect(RECORD.en.names.farmhouse_night).toBeUndefined();
    expect(RECORD.ar.names.farmhouse_night).toBeUndefined();
  });

  it("is drawn on its own special medal, peach into the venue's rust and wine, the barn in white", () => {
    const html = renderToStaticMarkup(createElement(Medal, { icon: "barn", color: "farm" }));
    for (const c of ["bdg-sp", "#f3c7a9", "#c9502a", "#7e2034", "#6e2c1c", "M2.2 22.4V12.2"]) expect(html, c).toContain(c);
  });
});

describe("the DEFE 5KM Run's finisher badge (defe_5k, 2026-10-18)", () => {
  // A finished run is a done row on a session of kind 'defe5k'; shown only to those who earned it, as Run for Her's.
  const dfRows = (status: string) => recordRows([row({ session_id: "2026-09-24-df", session_date: "2026-09-24", status, paid: false, type_preference: "None", run_km: 5 })]);
  const dfSes = new Map<string, RecordSession>([["2026-09-24-df", { kind: "defe5k", freeRide: true, approval: false }]]);
  it("stays hidden until the run is finished (done), then shows as Defe's ribbon on its medal", () => {
    for (const status of ["waiting", "waitlist", "active", "noshow"]) expect(badgeList(dfRows(status), dfSes, empty, today, null).map((x) => x.slug), status).not.toContain("defe_5k");
    expect(badgeList(dfRows("done"), dfSes, empty, today, null).find((x) => x.slug === "defe_5k")).toMatchObject({ on: true, icon: "defe", color: "defe" });
    // the badges table holds it as red: still Defe's medal
    const catalog = [{ slug: "defe_5k", icon: "defe", color: "red", system: true, auto: true }];
    expect(badgeList(dfRows("done"), dfSes, { ...empty, catalog }, today, null).find((x) => x.slug === "defe_5k")).toMatchObject({ on: true, icon: "defe", color: "defe" });
  });
  it("is not earned on Run for Her or a ride", () => {
    const rh = new Map<string, RecordSession>([["2026-09-24-df", { kind: "runher", freeRide: true, approval: false }]]);
    expect(badgeList(dfRows("done"), rh, empty, today, null).map((x) => x.slug)).not.toContain("defe_5k");
    expect(badgeList(dfRows("done"), dfSes, empty, today, null).map((x) => x.slug)).not.toContain("run_for_her");
  });
  it("is drawn rose into berry, the ribbon inside the ring, with its words in English and Arabic", () => {
    const html = renderToStaticMarkup(createElement(Medal, { icon: "defe", color: "defe" }));
    expect(html).toContain("#d782a0");
    expect(html).toContain("#a22b63");
    expect(html).toContain('r="9.6"');
    expect(html).toContain("scale(.7)");
    expect(RECORD.en.names.defe_5k[0]).toBe("DEFE 5K");
    expect(RECORD.ar.names.defe_5k[1]).toBe("إكمال سباق دفء 5 كم.");
  });
});

describe("Rides led and the Marshal ladder (led_at, 2026-11-06)", () => {
  const ses = new Map<string, RecordSession>([["2026-09-01", { kind: "jcc", freeRide: false }], ["2026-09-08", { kind: "jcc", freeRide: false }], ["2026-09-09", { kind: "swim", freeRide: false }]]);
  const LED = "2026-09-01T18:00:00Z";
  const led = (o: Record<string, unknown>[]) => recordRows(o.map((x) => row(x)));
  const marshal = (rows: ReturnType<typeof led>, data: BadgeData = empty) => badgeList(rows, ses, data, today, null).find((x) => x.lv?.some((y) => y.slug === "marshal"))!;
  it("count a night led once the rider is checked in, on a bike", () => {
    expect(ledRides(led([{ session_id: "2026-09-01", led_at: LED }]), ses)).toBe(1); // done
    expect(ledRides(led([{ session_id: "2026-09-01", led_at: LED, status: "active" }]), ses)).toBe(1); // on the bike
    expect(ledRides(led([{ session_id: "2026-09-01", led_at: LED, paid: false }]), ses)).toBe(1); // led counts even unpaid, as the app's _ledN
    // two rows of one night (a party) count one night
    expect(ledRides(led([{ session_id: "2026-09-01", led_at: LED }, { session_id: "2026-09-01", id: "b", led_at: LED }, { session_id: "2026-09-08", led_at: LED }]), ses)).toBe(2);
  });
  it("never count a no-show, a lead still waiting, a night not led or one without a bike", () => {
    expect(ledRides(led([{ session_id: "2026-09-01", led_at: LED, status: "noshow" }]), ses)).toBe(0);
    expect(ledRides(led([{ session_id: "2026-09-01", led_at: LED, status: "waiting" }]), ses)).toBe(0);
    expect(ledRides(led([{ session_id: "2026-09-01" }, { session_id: "2026-09-08", led_at: null }]), ses)).toBe(0);
    expect(ledRides(led([{ session_id: "2026-09-09", led_at: LED }]), ses)).toBe(0); // the pool
  });
  it("earn Marshal at the first night led, its next level at ten", () => {
    expect(marshal(led([{ session_id: "2026-09-01", led_at: LED }]))).toMatchObject({ slug: "marshal", on: true, given: null, lvN: 1, p: "1/10", nx: { slug: "senior_marshal", on: false, p: "1/10" } });
    expect(marshal(led([{ session_id: "2026-09-01", led_at: LED, status: "noshow" }]))).toMatchObject({ slug: "marshal", on: false, lvN: 0, p: "0/1" });
    expect(marshal(led([{ session_id: "2026-09-01" }]))).toMatchObject({ on: false, lvN: 0 });
  });
  it("keep a Marshal level staff gave among the given ones, first, with their note", () => {
    const data = { ...empty, mine: [{ slug: "marshal", note: "Swept the ride", at: "2026-09-30T18:00:00Z" }] };
    const L = badgeList(led([{ session_id: "2026-09-01" }]), ses, data, today, null);
    expect(L[0]).toMatchObject({ slug: "marshal", on: true, given: { note: "Swept the ride", at: "2026-09-30T18:00:00Z" } });
    expect(L.filter((x) => x.lv?.some((y) => y.slug === "marshal"))).toHaveLength(1);
    // given and led alike: still the given one, first
    expect(badgeList(led([{ session_id: "2026-09-01", led_at: LED }]), ses, data, today, null)[0]).toMatchObject({ slug: "marshal", given: { note: "Swept the ride" } });
  });
  it("show Rides led under Your rides only once there is one", () => {
    const html = (n: number) => renderToStaticMarkup(createElement(RideRecord, { locale: "en", stats: null, led: n, badges: [], t: RECORD.en, typeName: (x: string) => x, dur: { h: "{h} h", hm: "{h} h {m} min", m: "{m} min" } }));
    expect(html(3)).toContain("Rides led: 3");
    expect(html(0)).toBe("");
  });
});

describe("Stats' more of the record (rideMore, the booking app's _myrMore, 2026-11-09)", () => {
  // today is 1 October 2026: the twelve months run November 2025 to October 2026
  const ses = new Map<string, RecordSession>([
    ["2026-10-01", { kind: "jcc", freeRide: false }], ["2026-09-20", { kind: "jcc", freeRide: false }], ["2026-09-05", { kind: "saturday", freeRide: true }],
    ["2026-07-07", { kind: "jcc", freeRide: false }], ["2025-01-05", { kind: "jcc", freeRide: false }], ["2026-08-10-sw", { kind: "swim", freeRide: true }],
  ]);
  const rows = recordRows([
    row({ session_id: "2026-10-01", type_preference: "Hybrid" }), row({ id: "p2", session_id: "2026-10-01", queue_num: 2, type_preference: "Road" }), // a party: one night, the rider's own row
    row({ session_id: "2026-09-20", type_preference: "Hybrid" }), row({ session_id: "2026-09-05", paid: false }),
    row({ session_id: "2026-07-07" }), row({ session_id: "2025-01-05", type_preference: "Own" }),
    row({ session_id: "2026-08-10-sw", session_date: "2026-08-10", type_preference: "None", paid: false }),
    row({ session_id: "2026-06-01", status: "noshow" }), // not ridden
    row({ session_id: "2026-05-05", type_preference: "Any" }), // a session the page could not read: a ride, of no kind
  ]);
  const names = { type: (t: string) => t, kind: (k: string) => ({ jcc: "Circuit", saturday: "Saturday", swim: "Pool" } as Record<string, string>)[k] ?? k, locale: "en" };
  const more = rideMore(rows, ses, today, names);
  it("counts ride nights by month over the last twelve, this month last; the pool is not a ride", () => {
    expect(more.months.map((x) => x.ym)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]);
    expect(more.months.map((x) => x.n)).toEqual([0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 2, 1]);
  });
  it("counts rides by bike type, an own bike by its name, never Any or None, most first and a tie by name", () => {
    expect(more.byType).toEqual([["Hybrid", 2], ["Road", 2], ["Own", 1]]);
  });
  it("counts sessions of every kind by event, the pool too, and leaves out one it could not read", () => {
    expect(more.byKind).toEqual([["jcc", 4], ["swim", 1], ["saturday", 1]]); // Pool before Saturday: a tie goes by name
  });
  it("draws twelve columns, one value on the highest (the latest of a tie), every third month named, and the lists", () => {
    const html = renderToStaticMarkup(createElement(RideMore, { locale: "en", more, t: RECORD.en, typeName: (x: string) => x, kindName: names.kind, earned: { n: 4, of: 30, href: "/account/badges" } }));
    expect(html.match(/<li /g)).toHaveLength(12);
    expect(html.match(/class="myr-mo-v"/g)).toHaveLength(1);
    expect(html).toContain('<span class="myr-mo-v">2</span>');
    expect(html).toContain('title="September 2026 · 2 rides"');
    expect(html).toContain('title="October 2026 · 1 ride"');
    expect(html.match(/class="myr-mo-b"/g)).toHaveLength(4);
    expect([...html.matchAll(/<span class="myr-mo-l" aria-hidden="true">([^<]*)<\/span>/g)].map((m) => m[1])).toEqual(["", "", "Jan", "", "", "Apr", "", "", "Jul", "", "", "Oct"]);
    for (const w of ["Rides by bike", "By event", "<dt>Circuit</dt><dd>4</dd>", "<dt>Pool</dt><dd>1</dd>", "Badges earned", "4/30", 'href="/account/badges"']) expect(html, w).toContain(w);
  });
  it("draws no chart without a ride in the twelve months, and nothing of a list with nothing in it", () => {
    const html = renderToStaticMarkup(createElement(RideMore, { locale: "en", more: { months: more.months.map((x) => ({ ...x, n: 0 })), byType: [], byKind: [] }, t: RECORD.en, typeName: (x: string) => x, kindName: names.kind, earned: null }));
    expect(html).toBe("");
  });
  it("speaks Arabic: the ride words of the booking app", () => {
    const html = renderToStaticMarkup(createElement(RideMore, { locale: "ar", more, t: RECORD.ar, typeName: (x: string) => x, kindName: names.kind, earned: null }));
    for (const w of ["الجولات حسب الشهر", "الجولات حسب الدراجة", "حسب الفعالية", "2 جولة", "1 جولة"]) expect(html, w).toContain(w);
    expect(RECORD.ar.rides("3")).toBe("3 جولات");
    expect(RECORD.ar.rides("11")).toBe("11 جولة");
  });
});

describe("the account page's three parts (2026-11-09)", () => {
  it("reads its part off the address; anything else is no part", () => {
    expect(accountPartOf(undefined)).toBe("account");
    expect(accountPartOf([])).toBe("account");
    expect(accountPartOf(["stats"])).toBe("stats");
    expect(accountPartOf(["badges"])).toBe("badges");
    for (const x of [["x"], ["account"], ["stats", "x"]]) expect(accountPartOf(x), x.join("/")).toBeNull();
  });
  it("links the three, the open one the current page", () => {
    const html = renderToStaticMarkup(createElement(AccountParts, { part: "stats", locale: "en", t: { account: "Account", stats: "Stats", badges: "Badges" } }));
    expect(html).toContain('href="/account"');
    expect(html).toContain('<a href="/account/stats" class="on" aria-current="page">Stats</a>');
    expect(html).toContain('href="/account/badges"');
    expect(html.match(/aria-current/g)).toHaveLength(1);
  });
  it("draws Your rides alone on Stats and the badges alone on Badges", () => {
    const props = { locale: "en", stats: null, led: 2, badges: badgeList(recordRows([row({ session_id: "2026-09-29" })]), new Map(), empty, today, null), t: RECORD.en, typeName: (x: string) => x, dur: { h: "{h} h", hm: "{h} h {m} min", m: "{m} min" } };
    const stats = renderToStaticMarkup(createElement(RideRecord, { ...props, part: "stats" }));
    const badges = renderToStaticMarkup(createElement(RideRecord, { ...props, part: "badges" }));
    expect(stats).toContain("Rides led: 2");
    expect(stats).not.toContain("mr-badge");
    expect(badges).not.toContain("Rides led");
    expect(badges).toContain("First Lap");
  });
});

describe("the Tee Painting Workshop badge (tee_painting, 2026-11-24)", () => {
  // Coming to a Tee Painting Workshop (ride_kind 'paint', session id '<date>-tp'): a booking staff checked in (active) or
  // checked out (done), read from every row (no bike); shown only to those who came, as the workshop itself is community
  // members' alone.
  const TP = "2026-11-28-tp";
  const tpRows = (o: Record<string, unknown>) => recordRows([row({ id: "q1", session_id: TP, session_date: "2026-11-28", status: "done", paid: false, type_preference: "None", ...o })]);
  const tpSes = new Map<string, RecordSession>([[TP, { kind: "paint", freeRide: false }]]);
  const slugs = (rows: ReturnType<typeof tpRows>, s: Map<string, RecordSession> = tpSes) => badgeList(rows, s, empty, today, null).map((x) => x.slug);

  it("is earned by a booking on a workshop that staff checked in or checked out, on its own medal: the painted T-shirt", () => {
    for (const status of ["active", "done"]) {
      expect(badgeList(tpRows({ status }), tpSes, empty, today, null).find((x) => x.slug === "tee_painting"), status).toMatchObject({ on: true, icon: "tee", color: "paint" });
    }
    expect(BADGE_SYS.tee_painting).toEqual(["tee", "paint"]);
    expect(GLYPH.tee).toContain("M6.4 3.6");
    const catalog = [{ slug: "tee_painting", icon: "tee", color: "red", system: true, auto: true }];
    expect(badgeList(tpRows({}), tpSes, { ...empty, catalog }, today, null).find((x) => x.slug === "tee_painting")).toMatchObject({ on: true, icon: "tee", color: "paint" });
  });

  it("stays out of sight until then: waiting, cancelled, a no-show, or a session of another kind", () => {
    for (const status of ["waiting", "cancelled", "noshow"]) expect(slugs(tpRows({ status })), status).not.toContain("tee_painting");
    expect(slugs(tpRows({}), new Map([[TP, { kind: "farm" as const, freeRide: true }]]))).not.toContain("tee_painting");
    expect(HELD_ONLY.has("tee_painting")).toBe(true);
    expect(badgeList(tpRows({ status: "waiting" }), tpSes, { ...empty, catalog: [{ slug: "tee_painting", icon: "tee", color: "red", system: true, auto: true }] }, today, null).map((x) => x.slug)).not.toContain("tee_painting");
  });

  it("counts a workshop whose session did not load by its id's -tp, and no other id", () => {
    expect(slugs(tpRows({}), new Map())).toContain("tee_painting");
    expect(slugs(tpRows({ session_id: "2026-11-28-tp-2", id: "q4" }), new Map())).toContain("tee_painting");
    expect(slugs(tpRows({ status: "waiting" }), new Map())).not.toContain("tee_painting");
    for (const id of ["2026-11-28-fh", "2026-11-28", "2026-11-28-tpx"]) expect(slugs(tpRows({ session_id: id, id: "q5" }), new Map()), id).not.toContain("tee_painting");
  });

  it("is not a ride", () => {
    const L = badgeList(tpRows({}), tpSes, empty, today, null);
    expect(L.find((x) => x.slug === "first_lap")?.on).toBe(false);
  });

  it("is worded on the server, the Arabic by the session's own title, never in the browser's dictionary", () => {
    expect(paintBadge(serverL("en"))).toEqual(["Tee Painting Workshop", "Come to one of our tee painting workshops.",
      "For joining a MicroMobility Tee Painting Workshop, drawing and colouring on MicroMobility T-shirts with the community. Given once our team checks you in."]);
    expect(paintBadge(serverL("ar"))[0]).toBe("ورشة الرسم على التيشيرت");
    expect(paintBadge(serverL("es"))[0]).toBe("Taller de pintura de camisetas");
    expect(paintBadge(serverL("de"))[0]).toBe("T-Shirt-Malworkshop");
    expect(RECORD.en.names.tee_painting).toBeUndefined();
    expect(RECORD.ar.names.tee_painting).toBeUndefined();
  });

  it("is drawn on its own special medal in the Paint Splash palette, the T-shirt in white", () => {
    const html = renderToStaticMarkup(createElement(Medal, { icon: "tee", color: "paint" }));
    for (const c of ["bdg-sp", "#f5b700", "#c7362b", "#1f2a44", "#a12a21", "M6.4 3.6"]) expect(html, c).toContain(c);
  });
});
