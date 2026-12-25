import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type ComponentProps, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import {
  NO_MENUS, clockIn, compareRows, favAsk, filterPosts, groupPosts, menuKey, menuOptions, menuPosts, moreFilters, moreOn, placeAt, postYear,
  readCard, readDetail, readFav, readList, readPost, readSearch, rowPasses, rowsAsk, searchText, viewRows, contestStats, type ResultCard,
} from "../results";
import { readRowsById } from "../results-server";
import { POST as favPOST } from "../../app/api/account/results/fav/route";
import { POST as searchPOST } from "../../app/api/account/results/search/route";
import { POST as rowsPOST } from "../../app/api/account/results/rows/route";
import RacesList from "../../components/results/RacesList";
import ResultsBoard from "../../components/results/ResultsBoard";
import ResultView from "../../components/results/ResultView";
import CompareDialog from "../../components/results/CompareDialog";
import { T } from "../../components/results/Results.text";
import { RR_WORDS, rrWords, sportName, sportNames } from "../../components/results/ResultsRework.words";
import { LOCALES } from "../../i18n/locales";
import { serverLocalize } from "../../i18n/dicts";

// The Results rework on the site (the user, 2026-12-10; the booking app's rider-results.js; rentals migration
// 20261210220000): the card's new fields and how a database without them reads, the races grouped by year with the
// favourites on top, the four menus, the master search's fold and its answer, favourites, a race's further filters
// (in the page and as result_rows is asked), two finishers compared, the two new routes, and the words in every language.
// There is no database here: every call is stubbed.
const SITE = "https://micromobility.sa";
const TOK = "tk1a2b3c4d5e6f7g8h9i";
const ACCT = `NEXT_LOCALE=en; mm_acct=c1~${TOK}`;
const JPG = "data:image/jpeg;base64,/9j/4AAQ";
const render = renderUntyped as (el: ReactElement) => string;
const intl = (el: ReactElement) => render(createElement(NextIntlClientProvider, { locale: "en", messages: {} } as ComponentProps<typeof NextIntlClientProvider>, el));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const rpc = (answer: (fn: string, body: Record<string, unknown>) => Response) => vi.fn(async (url: string, init?: RequestInit) => {
  const fn = String(url).split("/rpc/")[1] ?? "";
  return answer(fn, JSON.parse(String(init?.body ?? "{}")));
});
const callsOf = (f: ReturnType<typeof rpc>) => f.mock.calls.map(([url, init]) => ({ fn: String(url).split("/rpc/")[1], args: JSON.parse(String((init as RequestInit).body)) as Record<string, unknown> }));
const post = (path: string, body: unknown, o: { origin?: string; cookie?: string } = {}) =>
  new Request(`${SITE}/api/account/results/${path}`, { method: "POST", headers: { origin: o.origin ?? SITE, "content-type": "application/json", ...(o.cookie === "" ? {} : { cookie: o.cookie ?? ACCT }) }, body: JSON.stringify(body) });

const OLD = { id: 3, event: "Race Arabia", event_ar: "", title: "Old Race", title_ar: "", date: "2025-03-01", link: null, photo: false, members_only: false, published_at: "2025-03-02T10:00:00Z", detailed: true };
const card = (o: Record<string, unknown>): ResultCard => readCard({ ...OLD, sport: null, organiser: null, organiser_ar: null, city: null, city_ar: null, thumb: null, mine: false, fav: false, ...o })!;
const LIST = [
  card({ id: 1, title: "KAUST Triathlon", title_ar: "ترايثلون كاوست", date: "2026-11-28", sport: "triathlon", organiser: "Race Arabia", organiser_ar: "سباق العربية", city: "Thuwal", city_ar: "ثول", thumb: JPG, fav: true }),
  card({ id: 2, title: "Riyadh Marathon", date: "2026-02-14", sport: "running", organiser: "SFA", city: "Riyadh", city_ar: "الرياض", mine: true }),
  card({ id: 4, title: "Corniche Criterium", date: "2025-10-03", sport: "cycling", organiser: "race arabia", city: "Jeddah", city_ar: "جدة" }),
  card({ id: 5, title: "Undated Swim", date: null, sport: "swimming", city: "Jeddah" }),
  card({ id: 6, title: "Pink Run", date: "2026-10-24", sport: "running", organiser: "Masafat", city: "Jeddah", city_ar: "جدة" }),
];

describe("a race's card since the rework", () => {
  it("reads the sport, the organiser, the city, the small picture and the favourite; a database before it says none", () => {
    expect(LIST[0]).toMatchObject({ sport: "triathlon", organiser: "Race Arabia", organiserAr: "سباق العربية", city: "Thuwal", cityAr: "ثول", thumb: JPG, fav: true, rework: true });
    expect(readCard(OLD)).toMatchObject({ sport: null, organiser: "", city: "", thumb: null, fav: null, rework: false });
    expect(card({ sport: "Chess" }).sport).toBeNull();
    expect(card({ sport: "CYCLING" }).sport).toBe("cycling");
    // only a JPEG, PNG or WebP data: URL of a row's size is a picture
    expect(card({ thumb: "https://x.example/a.jpg" }).thumb).toBeNull();
    expect(card({ thumb: `data:image/jpeg;base64,${"A".repeat(30000)}` }).thumb).toBeNull();
    expect(card({ fav: "yes" }).fav).toBeNull();
    // result_get's card names the sport and no favourite
    expect(readPost({ ...OLD, sport: "running", city: "Jeddah", body: "", standings: [] })).toMatchObject({ sport: "running", city: "Jeddah", fav: null, rework: true });
    // result_get's item says the favourite too (the star on the top of a race)
    expect(readPost({ ...OLD, sport: null, fav: true, body: "", standings: [] })?.fav).toBe(true);
    // a list picture is 8,000 bytes at most
    expect(card({ thumb: `data:image/jpeg;base64,${"A".repeat(7900)}` }).thumb).not.toBeNull();
    expect(card({ thumb: `data:image/jpeg;base64,${"A".repeat(8000)}` }).thumb).toBeNull();
    expect(readList({ ok: true, items: [{ ...OLD, fav: true }] })?.[0].fav).toBe(true);
  });
});

describe("the races under their years, the favourites on top", () => {
  it("groups by the event's year, the newest first, the undated last; a favourite is not again under its year", () => {
    expect(postYear(LIST[0])).toBe(2026);
    expect(postYear(LIST[3])).toBeNull();
    const g = groupPosts(LIST, new Set([1]));
    expect(g.fav.map((c) => c.id)).toEqual([1]);
    expect(g.years.map((y) => [y.year, y.items.map((c) => c.id)])).toEqual([[2026, [6, 2]], [2025, [4]], [null, [5]]]);
    const none = groupPosts(LIST, new Set());
    expect(none.fav).toEqual([]);
    expect(none.years[0]).toEqual({ year: 2026, items: [LIST[0], LIST[4], LIST[1]] });
    // the favourites: the newest first too, an undated one last
    expect(groupPosts(LIST, new Set([5, 4, 2])).fav.map((c) => c.id)).toEqual([2, 4, 5]);
    expect(groupPosts([], new Set([1]))).toEqual({ fav: [], years: [] });
  });

  it("the four menus come from the races present and combine", () => {
    const o = menuOptions(LIST, "en");
    expect(o.sports).toEqual(["triathlon", "running", "cycling", "swimming"]);
    expect(o.years).toEqual([2026, 2025]);
    // an organiser written in two cases is one choice
    expect(o.organisers).toEqual([{ k: "masafat", name: "Masafat" }, { k: "race arabia", name: "Race Arabia" }, { k: "sfa", name: "SFA" }]);
    expect(o.cities.map((c) => c.name)).toEqual(["Jeddah", "Riyadh", "Thuwal"]);
    expect(menuOptions(LIST, "ar").cities.map((c) => c.name).sort()).toEqual(["الرياض", "ثول", "جدة"].sort());
    expect(menuKey(" Race  Arabia ", "")).toBe("race arabia");
    expect(menuKey("", "جدة")).toBe("جدة");
    const ids = (m: Partial<typeof NO_MENUS>) => menuPosts(LIST, { ...NO_MENUS, ...m }).map((c) => c.id);
    expect(ids({})).toEqual([1, 2, 4, 5, 6]);
    expect(ids({ sport: "running" })).toEqual([2, 6]);
    expect(ids({ sport: "running", city: "jeddah" })).toEqual([6]);
    expect(ids({ year: "2025" })).toEqual([4]);
    expect(ids({ organiser: "race arabia" })).toEqual([1, 4]);
    expect(ids({ organiser: "race arabia", year: "2026", city: "riyadh" })).toEqual([]);
    expect(menuOptions([readCard(OLD)!], "en")).toEqual({ sports: [], years: [2025], organisers: [], cities: [] });
  });

  it("the races' search also reads the organiser, the city and the sport, in both languages", () => {
    const names = sportNames("fr");
    const ids = (q: string) => filterPosts(LIST, q, names).map((c) => c.id);
    expect(ids("thuwal")).toEqual([1]);
    expect(ids("جدة")).toEqual([4, 6]);
    expect(ids("masafat pink")).toEqual([6]);
    expect(ids("سباق العربية")).toEqual([1]);
    expect(ids("cycling")).toEqual([4]);
    expect(ids("cyclisme")).toEqual([4]);
    expect(ids("الدراجات")).toEqual([4]);
    expect(ids("running jeddah")).toEqual([6]);
    expect(ids("chess")).toEqual([]);
    // a card of a database before the rework is searched as before
    expect(filterPosts([readCard(OLD)!], "arabia").map((c) => c.id)).toEqual([3]);
  });
});

describe("the master search", () => {
  it("asks from two letters, or for a bib's digits; never for less", () => {
    expect(searchText("a")).toBe("");
    expect(searchText("  ")).toBe("");
    expect(searchText(" al ")).toBe("al");
    expect(searchText("7")).toBe("7");
    expect(searchText("٥٧")).toBe("57");
    expect(searchText("५७")).toBe("57");
    expect(searchText("Falcons ২")).toBe("Falcons 2");
    expect(searchText("a.")).toBe("");
    expect(searchText("سا")).toBe("سا");
    expect(searchText("x".repeat(90))).toHaveLength(60);
    expect(searchText(null)).toBe("");
    expect(searchText(57)).toBe("");
  });

  it("reads the finishers and whether there are others, never a count", () => {
    const row = { rid: 9, title: "KAUST Triathlon", title_ar: "", event: "Race Arabia", event_ar: "", date: "2026-11-28", row: "p12", k: "oly", kn: "Individual Olympic", kn_ar: null, pos: 3, b: "57", n: "Sara Khalid", t: "2:14:16" };
    const a = readSearch({ ok: true, rows: [row, { ...row, row: "bad id!" }, { ...row, n: " " }, { ...row, rid: 0 }, null], more: true, total: 812 });
    expect(a).toEqual({ ok: true, more: true, rows: [{ rid: 9, title: "KAUST Triathlon", titleAr: "", event: "Race Arabia", eventAr: "", date: "2026-11-28", row: "p12", k: "oly", kn: "Individual Olympic", knAr: "", pos: 3, b: "57", n: "Sara Khalid", t: "2:14:16" }] });
    expect(JSON.stringify(a)).not.toContain("812");
    expect(readSearch({ ok: true, rows: [] })).toEqual({ ok: true, rows: [], more: false });
    expect(readSearch({ ok: false, error: "signin" })).toEqual({ ok: false, error: "signin" });
    expect(readSearch({ ok: true })).toEqual({ ok: false, error: "generic" });
    expect(readSearch(null)).toEqual({ ok: false, error: "generic" });
  });
});

describe("favourites", () => {
  it("reads what a page posts and what the database answers", () => {
    expect(favAsk({ rid: 7, on: true })).toEqual({ rid: 7, on: true });
    expect(favAsk({ rid: "7", on: false })).toEqual({ rid: 7, on: false });
    for (const bad of [null, {}, { rid: 7 }, { rid: 7, on: "yes" }, { rid: 0, on: true }, { rid: "x", on: true }]) expect(favAsk(bad)).toBeNull();
    expect(readFav({ ok: true, fav: true })).toEqual({ ok: true, fav: true });
    for (const e of ["signin", "gone", "many"]) expect(readFav({ ok: false, error: e })).toEqual({ ok: false, error: e });
    expect(readFav({ ok: false, error: "boom" })).toEqual({ ok: false, error: "generic" });
    expect(readFav({ ok: true })).toEqual({ ok: false, error: "generic" });
  });
});

const RACE = {
  contests: [{ k: "run", name: "10K", name_ar: "١٠ كم", team: false }],
  rows: [
    { id: "a1", k: "run", b: "1", n: "Amal Fast", g: "F", r: 1, t: "40:00", p: "4:00 min/km", tm: "Jeddah Runners", legs: { s1: ["19:30"], s2: ["20:30"] } },
    { id: "a2", k: "run", b: "2", n: "Badr Mid", g: "M", r: 2, t: "50:00", p: "5:00 min/km", cl: "Corniche Club", legs: { s1: ["26:00"], s2: ["19:00"], s3: ["0:10"] } },
    { id: "a3", k: "run", b: "3", n: "Carla Slow", g: "F", r: 3, t: "1:05:00", p: "6:30 min/km", tm: "Jeddah Runners" },
    { id: "a4", k: "run", b: "4", n: "Dana Out", g: "F", t: "DNF" },
  ],
};
const R = readDetail(RACE)!;
const view = (o: object = {}) => viewRows(R, { k: "run", g: "", ag: "", sort: "finish", ...o }).map((x) => x.row.id);

describe("a race's further filters", () => {
  it("a time as it is typed: a clock, or minutes alone", () => {
    expect(clockIn("1:02:09")).toBe(3729);
    expect(clockIn("45:00")).toBe(2700);
    expect(clockIn(" 45 ")).toBe(2700);
    expect(clockIn("٤٥")).toBe(2700);
    expect(clockIn("59:07.55")).toBe(3547);
    for (const bad of ["", "abc", "1:2", "99999"]) expect(clockIn(bad), bad).toBeNull();
  });

  it("filters the rows in the page by finish time, pace, who finished, and a team or club", () => {
    expect(R.rows[1].cl).toBe("Corniche Club");
    expect(view()).toEqual(["a1", "a2", "a3", "a4"]);
    expect(view({ tmin: 2700 })).toEqual(["a2", "a3"]);
    expect(view({ tmax: 3000 })).toEqual(["a1", "a2"]);
    expect(view({ tmin: 2401, tmax: 3000 })).toEqual(["a2"]);
    expect(view({ pmax: 300 })).toEqual(["a1", "a2"]);
    expect(view({ pmin: 301 })).toEqual(["a3"]);
    expect(view({ st: "fin" })).toEqual(["a1", "a2", "a3"]);
    expect(view({ st: "dnf" })).toEqual(["a4"]);
    expect(view({ tm: "jeddah RUN" })).toEqual(["a1", "a3"]);
    expect(view({ tm: "corniche" })).toEqual(["a2"]);
    expect(view({ tm: "jeddah", g: "F", tmax: 2400 })).toEqual(["a1"]);
    expect(view({ tm: "  " })).toEqual(["a1", "a2", "a3", "a4"]);
    // nothing set passes everyone; a row without a time never passes a filter on it
    expect(rowPasses(R.rows[3], {})).toBe(true);
    expect(rowPasses(R.rows[3], { tmax: 999999 })).toBe(false);
    expect(rowPasses(R.rows[3], { pmin: 0 })).toBe(false);
    expect(moreOn({})).toBe(0);
    // the badge counts each value set: a From and a To are two
    expect(moreOn({ tmin: 0, tmax: 9, pmin: null, st: "", tm: " " })).toBe(2);
    expect(moreOn({ tmin: 1, tmax: 2, pmin: 3, pmax: 4, st: "dnf", tm: "x" })).toBe(6);
    // sorted by a leg and filtered: the places are the list's own count
    const placed = { ...R.rows[1], legs: [{ ...R.rows[1].legs[0], place: 9 }] };
    expect(placeAt({ k: "run", g: "", ag: "", sort: "s1" }, placed, 0, 2)).toBe(9);
    expect(placeAt({ k: "run", g: "", ag: "", sort: "s1", tm: "corniche" }, placed, 0, 2)).toBe(1);
  });

  it("shows a filter only when the race has that data", () => {
    const st = contestStats(R).get("run");
    expect(moreFilters(R.rows, R.contests[0], st, false, false)).toEqual({ time: true, pace: true, st: true, tm: true });
    const plain = readDetail({ contests: RACE.contests, rows: [{ id: "b1", k: "run", n: "Only One", r: 1, t: "40:00" }] })!;
    expect(moreFilters(plain.rows, plain.contests[0], contestStats(plain).get("run"), false, true)).toEqual({ time: false, pace: false, st: false, tm: false });
    // a big race: only a database with the rework is asked, the team or club once a row read names one
    const big = { ...st!, avg: 3000, p: true };
    expect(moreFilters([], R.contests[0], big, true, false)).toEqual({ time: false, pace: false, st: false, tm: false });
    expect(moreFilters([], R.contests[0], big, true, true)).toEqual({ time: true, pace: true, st: true, tm: false });
    expect(moreFilters(R.rows, R.contests[0], { ...big, p: false, avg: null }, true, true)).toEqual({ time: false, pace: false, st: true, tm: true });
    // a relay (team) contest is never offered the team or club
    expect(moreFilters(R.rows, { k: "run", team: true }, st, false, true).tm).toBe(false);
  });

  it("hands them to result_rows only when asked for, each checked", () => {
    const base = { rid: 21, k: "fm" };
    const p0 = { k: "fm", g: "", ag: "", nat: "", sort: "finish", dir: "asc", off: 0, lim: 100 };
    expect(rowsAsk(base)).toEqual({ rid: 21, p: p0 });
    expect(rowsAsk({ ...base, tmin: 10800, tmax: 14400, pmin: 240, pmax: 360, st: "fin", tm: " Jeddah Runners " })).toEqual({ rid: 21, p: { ...p0, tmin: 10800, tmax: 14400, pmin: 240, pmax: 360, st: "fin", tm: "Jeddah Runners" } });
    expect(rowsAsk({ ...base, tmin: 0, st: "", tm: "" })).toEqual({ rid: 21, p: { ...p0, tmin: 0 } });
    expect(rowsAsk({ ...base, tmax: null })).toEqual({ rid: 21, p: p0 });
    expect(rowsAsk({ ...base, tm: "x".repeat(80) })?.p.tm).toHaveLength(60);
    expect(rowsAsk({ ...base, tm: "Team २" })?.p.tm).toBe("Team 2");
    for (const bad of [{ tmin: -1 }, { tmax: 1.5 }, { pmin: "300" }, { pmax: 2000000 }, { st: "won" }]) expect(rowsAsk({ ...base, ...bad }), JSON.stringify(bad)).toBeNull();
  });
});

describe("two finishers compared", () => {
  it("gives the gap in total and per leg, the faster one, and bars where the longer is the faster", () => {
    const c = compareRows(R.rows[0], R.rows[1]);
    expect(c.total).toEqual({ k: "finish", a: { time: "40:00", secs: 2400 }, b: { time: "50:00", secs: 3000 }, gap: 600, faster: "a", wa: 1, wb: 0.8 });
    expect(c.legs.map((l) => [l.k, l.gap, l.faster])).toEqual([["s1", 390, "a"], ["s2", 90, "b"], ["s3", null, null]]);
    // the faster one's bar is full, the slower one's shorter by as much as it was slower
    expect(c.legs[0].wa).toBe(1);
    expect(c.legs[0].wb).toBeCloseTo(1170 / 1560, 5);
    expect(c.legs[1].wb).toBe(1);
    expect(c.legs[1].wa).toBeCloseTo(1140 / 1230, 5);
    // a leg only one has is that one's alone
    expect(c.legs[2]).toMatchObject({ a: null, b: { time: "0:10", secs: 10 }, wa: 0, wb: 1 });
    // the other way round the sides swap
    const back = compareRows(R.rows[1], R.rows[0]);
    expect(back.total).toMatchObject({ gap: 600, faster: "b", wa: 0.8, wb: 1 });
    expect(back.legs.map((l) => l.k)).toEqual(["s1", "s2", "s3"]);
  });

  it("the same time has no faster one; no time, no gap", () => {
    expect(compareRows(R.rows[0], R.rows[0]).total).toMatchObject({ gap: 0, faster: null, wa: 1, wb: 1 });
    const dnf = compareRows(R.rows[0], R.rows[3]);
    expect(dnf.total).toMatchObject({ gap: null, faster: null, b: { time: "DNF", secs: null } });
    expect(dnf.legs.every((l) => l.b === null && l.gap === null)).toBe(true);
    // hundredths are kept
    const h = compareRows({ t: "59:07.55", secs: 3547.55, legs: [] }, { t: "59:08.21", secs: 3548.21, legs: [] });
    expect(h.total.gap).toBe(0.66);
  });

  it("is drawn in a centred pop-up: both names, both times as bars, the gap on the slower side, Faster on the faster", () => {
    const html = render(createElement(CompareDialog, { a: R.rows[0], b: R.rows[1], contests: new Map(R.contests.map((x) => [x.k, x])), w: serverLocalize(T, "en"), rw: RR_WORDS.en, locale: "en", onClose: () => {} }));
    expect(html).toContain('class="rg-gate"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain("Amal Fast");
    expect(html).toContain("Badr Mid");
    expect(html).toContain("+10:00");
    expect(html).toContain("+6:30");
    expect(html).toContain("+1:30");
    expect(html).toContain("Split 3");
    expect(html.match(/>Faster</g)).toHaveLength(3);
    expect(html).toContain("A longer bar is faster");
    expect(html).toContain("inline-size:80.0%");
  });
});

describe("the reworked pages as they are drawn", () => {
  const words = { find: "Search races by name or event", none: "No race matches your search." };
  it("the races: compact rows under their years, the favourites on top, the star, four menus, and no count of people", () => {
    const html = intl(createElement(RacesList, { list: LIST, w: words, rw: RR_WORDS.en, sports: sportNames("en") }));
    const at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const year = (y: number) => at(`<bdi dir="ltr">${y}</bdi>`);
    expect(at("Favourites</h2>")).toBeLessThan(year(2026));
    expect(year(2026)).toBeLessThan(year(2025));
    expect(year(2025)).toBeLessThan(at("Other</h2>"));
    expect(html).toContain(">Yours<");
    expect(html).not.toContain("No date");
    // the favourite once only, with its picture; the others their sport's icon
    expect(html.split("KAUST Triathlon").length - 1).toBe(1);
    expect(html).toContain(`src="${JPG}"`);
    expect(html.match(/rs-thumb-ic/g)).toHaveLength(4);
    expect(html).toContain("Triathlon · Thuwal · 28 Nov 2026");
    expect(html.match(/aria-label="Add to favourites"/g)).toHaveLength(4);
    expect(html.match(/aria-label="Remove from favourites"/g)).toHaveLength(1);
    for (const m of ["Sport", "Year", "Organiser", "City"]) expect(html).toContain(`<span>${m}</span>`);
    expect(html).toContain("Search races, names or bibs");
    // the tabs wait for a search; no numbers of people anywhere
    expect(html).not.toContain(">Finishers<");
    expect(html).not.toMatch(/\d+ (finishers|results|races)/i);
  });

  it("a database before the rework: the rows and the Year menu alone, no star, the races' own search", () => {
    const old = [readCard(OLD)!, readCard({ ...OLD, id: 8, title: "Newer", date: "2026-01-05" })!];
    const html = intl(createElement(RacesList, { list: old, w: words, rw: RR_WORDS.en, sports: sportNames("en") }));
    expect(html).not.toContain("rs-star");
    for (const m of ["Sport", "Organiser", "City"]) expect(html).not.toContain(`<span>${m}</span>`);
    expect(html).toContain("<span>Year</span>");
    expect(html).toContain("Search races by name or event");
    expect(html).toContain("Race Arabia · 1 Mar 2025");
    expect(html).not.toContain("Favourites");
    expect(html).not.toContain("favourites");
  });

  it("the top of a race: the banner, the title and the star, then chips Sport / City / date", () => {
    const p = readPost({ ...OLD, sport: "triathlon", city: "Thuwal", city_ar: "ثول", photo_url: JPG, body: "", standings: [] })!;
    const top = createElement("h1", null, "Old Race");
    const html = render(createElement(ResultView, { post: p, locale: "en", w: serverLocalize(T, "en"), board: true, rw: RR_WORDS.en, top }));
    expect(html.indexOf("rs-banner")).toBeLessThan(html.indexOf("<h1>"));
    expect(html.indexOf("<h1>")).toBeLessThan(html.indexOf("rs-chips"));
    expect(html).toMatch(/rs-chips.*Triathlon.*Thuwal.*1 Mar 2025/);
    const ar = render(createElement(ResultView, { post: p, locale: "ar", w: serverLocalize(T, "ar"), board: true, rw: RR_WORDS.ar, top }));
    expect(ar).toContain("ترايثلون");
    expect(ar).toContain("ثول");
    // the pop-up's post is drawn as before
    const pop = render(createElement(ResultView, { post: p, locale: "en", w: serverLocalize(T, "en") }));
    expect(pop).not.toContain("rs-chips");
    expect(pop).not.toContain("rs-banner");
  });

  it("the board leads with the podium, then the search and Filters with the race's own further filters, and Compare on an opened row", () => {
    const html = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: R, rid: 7, want: "a1" }));
    expect(html.indexOf("rs-podium")).toBeLessThan(html.indexOf("rs-search"));
    expect(html.indexOf("rs-search")).toBeLessThan(html.indexOf("rs-fbtn"));
    for (const x of ["Team or club", "Finish time", "From", "To", "Status", "Did not finish"]) expect(html, x).toContain(x);
    expect(html.match(/>Compare</g)).toHaveLength(1);
    expect(html).toContain("Jeddah Runners");
    // a race without that data has none of them
    const plain = readDetail({ contests: RACE.contests, rows: [{ id: "b1", k: "run", n: "Only One", r: 1, t: "40:00" }] })!;
    const none = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: plain, rid: 7 }));
    for (const x of ["Team or club", "Finish time", "Status"]) expect(none, x).not.toContain(x);
  });
});

describe("the rework's routes", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("POST /api/account/results/fav: this site's pages only, signed in, result_fav with the cookie's session - never the token back", async () => {
    const f = rpc((_fn, b) => json({ ok: true, fav: b.p_on }));
    vi.stubGlobal("fetch", f);
    const res = await favPOST(post("fav", { rid: 7, on: true }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const text = await res.text();
    expect(text).not.toContain(TOK);
    expect(JSON.parse(text)).toEqual({ ok: true, fav: true });
    expect(await (await favPOST(post("fav", { rid: 7, on: false }))).json()).toEqual({ ok: true, fav: false });
    expect(callsOf(f)).toEqual([
      { fn: "result_fav", args: { p_id: "c1", p_token: TOK, p_rid: 7, p_on: true } },
      { fn: "result_fav", args: { p_id: "c1", p_token: TOK, p_rid: 7, p_on: false } },
    ]);
    f.mockClear();
    expect((await favPOST(post("fav", { rid: 7, on: true }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await favPOST(post("fav", { rid: 7, on: true }, { cookie: "" }))).status).toBe(401);
    expect((await favPOST(post("fav", { rid: 7 }))).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    for (const [error, status] of [["signin", 401], ["gone", 409], ["many", 409]] as const) {
      vi.stubGlobal("fetch", rpc(() => json({ ok: false, error })));
      const r = await favPOST(post("fav", { rid: 7, on: true }));
      expect(r.status, error).toBe(status);
      expect(await r.json()).toEqual({ ok: false, error });
    }
    // a database without favourites yet: said so, so the page draws no star
    vi.stubGlobal("fetch", rpc(() => json({ code: "PGRST202", message: "Could not find the function public.result_fav" }, 404)));
    const absent = await favPOST(post("fav", { rid: 7, on: true }));
    expect(absent.status).toBe(501);
    expect(await absent.json()).toEqual({ ok: false, error: "absent" });
    vi.stubGlobal("fetch", rpc(() => json({ message: "boom" }, 500)));
    expect((await favPOST(post("fav", { rid: 7, on: true }))).status).toBe(502);
  });

  it("POST /api/account/results/search: signed in, results_search with the cookie's session, the rows and `more` alone", async () => {
    const row = { rid: 9, title: "KAUST Triathlon", title_ar: "", event: "", event_ar: "", date: "2026-11-28", row: "p12", k: "oly", kn: "Individual Olympic", kn_ar: null, pos: 3, b: "57", n: "Sara Khalid", t: "2:14:16" };
    const f = rpc(() => json({ ok: true, rows: [row], more: true }));
    vi.stubGlobal("fetch", f);
    const res = await searchPOST(post("search", { q: " sara kh " }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const text = await res.text();
    expect(text).not.toContain(TOK);
    expect(JSON.parse(text)).toEqual({ ok: true, rows: [row], more: true });
    expect(readSearch(JSON.parse(text))).toMatchObject({ ok: true, more: true, rows: [{ rid: 9, row: "p12", n: "Sara Khalid" }] });
    expect(callsOf(f)).toEqual([{ fn: "results_search", args: { p_id: "c1", p_token: TOK, p_q: "sara kh", p_limit: 40 } }]);
    f.mockClear();
    // a bib in Arabic digits goes in Latin ones; one letter is never asked
    await searchPOST(post("search", { q: "٥٧" }));
    expect(callsOf(f)[0].args.p_q).toBe("57");
    f.mockClear();
    const short = await searchPOST(post("search", { q: "s" }));
    expect(short.status).toBe(400);
    expect(await short.json()).toEqual({ ok: false, error: "short" });
    expect((await searchPOST(post("search", {}))).status).toBe(400);
    expect((await searchPOST(post("search", { q: "sara" }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await searchPOST(post("search", { q: "sara" }, { cookie: "" }))).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "signin" })));
    expect((await searchPOST(post("search", { q: "sara" }))).status).toBe(401);
    vi.stubGlobal("fetch", rpc(() => json({ code: "PGRST202", message: "Could not find the function public.results_search" }, 404)));
    const absent = await searchPOST(post("search", { q: "sara" }));
    expect(absent.status).toBe(501);
    expect(await absent.json()).toEqual({ ok: false, error: "absent" });
    vi.stubGlobal("fetch", rpc(() => json({ message: "boom" }, 500)));
    expect((await searchPOST(post("search", { q: "sara" }))).status).toBe(502);
  });

  it("the rows route hands the further filters to result_rows; a row is read by its id for a board opened on it", async () => {
    const f = rpc(() => json({ ok: true, total: 12, off: 0, rows: [] }));
    vi.stubGlobal("fetch", f);
    expect((await rowsPOST(post("rows", { rid: 21, k: "fm", tmin: 10800, tmax: 14400, st: "fin", tm: "Jeddah" }))).status).toBe(200);
    expect(callsOf(f)).toEqual([{ fn: "result_rows", args: { p_rid: 21, p_id: "c1", p_token: TOK, p: { k: "fm", g: "", ag: "", nat: "", sort: "finish", dir: "asc", off: 0, lim: 100, tmin: 10800, tmax: 14400, st: "fin", tm: "Jeddah" } } }]);
    f.mockClear();
    expect((await rowsPOST(post("rows", { rid: 21, k: "fm", st: "won" }))).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    const g = rpc(() => json({ ok: true, total: 1, off: 0, rows: [{ id: "a9", k: "fm", n: "Sara Khalid", nat: "IL" }] }));
    vi.stubGlobal("fetch", g);
    expect(await readRowsById(21, { id: "c1", token: TOK }, ["a9"])).toEqual([{ id: "a9", k: "fm", n: "Sara Khalid", nat: "" }]);
    expect(callsOf(g)).toEqual([{ fn: "result_rows", args: { p_rid: 21, p_id: "c1", p_token: TOK, p: { ids: ["a9"] } } }]);
    g.mockClear();
    expect(await readRowsById(21, null, ["a9"])).toEqual([]);
    expect(await readRowsById(21, { id: "c1", token: TOK }, [])).toEqual([]);
    expect(g).not.toHaveBeenCalled();
  });
});

describe("the rework's words", () => {
  it("are in every language the site speaks: none empty, Latin digits, no dash, the name's place kept", () => {
    const keys = Object.keys(RR_WORDS.en) as (keyof typeof RR_WORDS.en)[];
    expect(Object.keys(RR_WORDS).sort()).toEqual(LOCALES.map((l) => l.code).sort());
    for (const l of LOCALES) {
      const w = rrWords(l.code);
      expect(Object.keys(w).sort(), l.code).toEqual([...keys].sort());
      for (const k of keys) {
        expect(w[k].trim(), `${l.code} ${k}`).not.toBe("");
        expect(w[k], `${l.code} ${k}`).not.toMatch(/[٠-٩۰-۹०-९০-৯—–]/);
      }
      expect(w.comparing, l.code).toContain("{0}");
      // nothing but English is left in English (the sports' international names apart)
      if (l.code !== "en") for (const k of ["favs", "compare", "teamClub", "typeMore", "dnf"] as const) expect(w[k], `${l.code} ${k}`).not.toBe(RR_WORDS.en[k]);
    }
    expect(rrWords("xx")).toBe(RR_WORDS.en);
    expect(sportName("cycling", RR_WORDS.de)).toBe("Radsport");
    expect(sportNames("fr").running).toBe("Course à pied Running الجري");
    // the booking app's own wording where it has the word
    expect(RR_WORDS.en).toMatchObject({ yours: "Yours", races: "Races", findAll: "Search races, names or bibs", cancel: "Stop comparing", comparing: "Comparing with {0}" });
    expect(RR_WORDS.fr.finishers).toBe("Participants");
    expect(RR_WORDS.pt.sport).toBe("Desporto");
  });
});
