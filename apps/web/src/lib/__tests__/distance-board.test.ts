import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as ride-record.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import Medal from "@/components/account/Medal";
import type { ReactElement } from "react";
import { T as RECORD } from "@/components/account/RideRecord.text";
import { BOARD_WORDS } from "@/components/leaderboard/Leaderboard.words";
import { RSEC_WORDS } from "@/components/results/ResultsSection.words";
import Leaderboard from "@/components/leaderboard/Leaderboard";
import { serverLocalize } from "@/i18n/dicts";
import { LOCALE_CODES } from "@/i18n/locales";
import { GET as boardRoute } from "../../app/api/leaderboard/route";
import { GET as mineRoute, POST as mineSend } from "../../app/api/account/distances/route";
import { askChoices, proofKind } from "../badge-request";
import {
  asGender, boardName, boardSubject, claimBody, kmMi, startGender, claimProblem, claimRefusal, kmNum, readBoard, readKm, readMine, refusalWord,
  BOARD_LINK, BOARD_MEDAL, BOARDS, asAge, asBoard, boardHref, boardQuery, boardTop, figureText, isSigninRefusal, moveOf, nextLine, nextPlace, readPlaces, unitOf,
  type BoardMe, type BoardRow,
} from "../distance-board";
import { BADGE_SYS, HELD_ONLY, badgeList, type BadgeData } from "../ride-record";
import { plainText } from "../share-picture";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// The distance leaderboards (the booking app's distance-board.js, rentals migration 20261127180000): what the database
// answers, read safely; the claim's checks and the words it says them in; the share picture; the Longest Ride medals
// and badges; and the two routes, which send the account cookie's session to the database and never hand it back.
const SITE = "https://micromobility.sa";
const TOK = "tk1a2b3c4d5e6f7g8h9i";
const COOKIE = `NEXT_LOCALE=en; mm_acct=c1~${TOK}`;
const PDF = "data:application/pdf;base64," + Buffer.from("%PDF-1.4\n%%EOF").toString("base64");
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const db = (body: unknown, status = 200) => vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => answer(body, status));
const sentTo = (f: ReturnType<typeof db>, n = 0) => {
  const [url, init] = f.mock.calls[n] as [string, RequestInit];
  return { fn: url.split("/rpc/")[1], args: JSON.parse(String(init.body)) as Record<string, unknown> };
};
const post = (body: unknown, o: { cookie?: string; origin?: string } = {}) =>
  new Request(SITE + "/api/account/distances", { method: "POST", headers: { origin: o.origin ?? SITE, "content-type": "application/json", ...(o.cookie === "" ? {} : { cookie: o.cookie ?? COOKIE }) }, body: JSON.stringify(body) });
const get = (path: string, cookie = "") => new Request(SITE + path, { headers: cookie ? { cookie } : {} });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });


describe("the boards as the database answers them", () => {
  it("reads distance_board's rows: shared ranks, every full name (null: Member), never with dashes, the medal, the rider's own and last week's place", () => {
    const a = readBoard({ ok: true, board: "longest", gender: "female", age: null, unit: "km", wk: "2026-12-06", rows: [
      { r: 1, v: 120, km: 120, name: "Sara Ahmed Alzahrani", medal: 1, mine: false, pr: 2 },
      { r: 2, v: 90.5, km: 90.5, name: null, medal: 2, mine: true, pr: 1 },
      { r: 2, v: 90.5, km: 90.5, name: "Noor-Al_Huda Khalid", medal: null, mine: false, pr: null },
      { r: "x", v: 10 }, { r: 0, v: 5 },
    ], near: [], hits: null, me: { r: 2, v: 90.5, km: 90.5, n: 2, next: 29.5, pr: 1, public: true, member: true, gender: "female", age: "30s" } })!;
    expect([a.board, a.gender, a.age, a.unit, a.hits, a.near]).toEqual(["longest", "female", null, "km", null, []]);
    expect(a.rows.map((x) => [x.r, x.v, x.name, x.medal, x.mine, x.pr])).toEqual([[1, 120, "Sara Ahmed Alzahrani", 1, false, 2], [2, 90.5, null, 2, true, 1], [2, 90.5, "Noor Al Huda Khalid", null, false, null]]);
    // `n` (the row's position) is never read: nothing counts riders
    expect(a.me).toEqual({ r: 2, v: 90.5, km: 90.5, next: 29.5, pr: 1, member: true, gender: "female", age: "30s" });
    // the rides and streak boards: v alone, no km
    const r = readBoard({ ok: true, board: "rides_year", gender: "male", age: "u30", unit: "rides", rows: [{ r: 1, v: 17, km: null, name: "A B", mine: false, pr: null }],
      near: [{ r: 22, v: 3, km: null, name: "C D", mine: true }], hits: [{ r: 22, v: 3, name: "C D", mine: true }], me: { r: 22, v: 3, n: 26, next: 1, pr: null, member: true } })!;
    expect([r.board, r.age, r.unit, r.rows[0].v, r.rows[0].km, r.near[0].mine, r.hits?.length]).toEqual(["rides_year", "u30", "rides", 17, null, true, 1]);
    // not on the board: no place, and nothing to pass
    expect(readBoard({ ok: true, board: "streak", rows: [], me: { member: false, next: 3, gender: "male" } })?.me).toEqual({ r: null, v: null, km: null, next: null, pr: null, member: false, gender: "male", age: null });
    // an unknown board or gender reads as Longest ride, men; an older answer (km only) still reads
    expect(readBoard({ ok: true, board: "nope", gender: "x", rows: [{ r: 1, km: 40, name: "E F" }] })).toMatchObject({ board: "longest", gender: "male", unit: "km", rows: [{ r: 1, v: 40, km: 40 }], me: null, hits: null });
    expect(readBoard({ ok: true, board: "year", gender: "all", rows: [] })?.gender).toBe("all");
    // All (2026-11-28): asked for by name; a visitor without an account's gender starts on it
    expect([asGender("all"), asGender("female"), asGender("x")]).toEqual(["all", "female", "male"]);
    expect([startGender("female"), startGender("male"), startGender(null), startGender("other")]).toEqual(["female", "male", "all", "all"]);
    expect(readBoard({ ok: false, error: "signin" })).toBeNull();
    expect([isSigninRefusal({ ok: false, error: "signin" }), isSigninRefusal({ ok: false, error: "token" }), isSigninRefusal({ ok: false }), isSigninRefusal(null)]).toEqual([true, true, false, false]);
    expect(readBoard(null)).toBeNull();
    expect(boardName(" - ")).toBeNull();
  });

  it("knows the seven boards, their units, the age groups and the search", () => {
    expect(BOARDS).toEqual(["longest", "month", "lifetime", "year", "rides_month", "rides_year", "streak"]);
    expect(BOARDS.map(unitOf)).toEqual(["km", "km", "km", "km", "rides", "rides", "sat"]);
    expect([asBoard("streak"), asBoard("x"), asAge("50p"), asAge("60s"), asAge(null)]).toEqual(["streak", "longest", "50p", null, null]);
    expect([boardQuery(" Sa "), boardQuery("S"), boardQuery("س"), boardQuery("سا"), boardQuery(null), boardQuery("a\u0000b")]).toEqual(["Sa", null, null, "سا", null, "ab"]);
    expect(boardQuery("x".repeat(90))?.length).toBe(60);
    expect(boardHref()).toBe("/results?part=leaderboards");
    expect(boardHref({ b: "rides_month", g: "female", a: "40s" })).toBe("/results?part=leaderboards&b=rides_month&g=female&a=40s");
  });

  it("reads my_board_places: the account's place on each board it is on, in the boards' order", () => {
    expect(readPlaces({ ok: true, gender: "male", member: true, places: [
      { board: "streak", r: 3, v: 9, unit: "sat" }, { board: "longest", r: 12, v: 82.5, unit: "km" }, { board: "nope", r: 1, v: 1 }, { board: "year", r: 0, v: 3 }, { board: "longest", r: 1, v: 1 },
    ] })).toEqual({ member: true, gender: "male", places: [{ board: "longest", r: 12, v: 82.5, unit: "km" }, { board: "streak", r: 3, v: 9, unit: "sat" }] });
    expect(readPlaces({ ok: true, gender: null, member: false, places: [] })).toEqual({ member: false, gender: null, places: [] });
    expect(readPlaces({ ok: false, error: "signin" })).toBeNull();
  });

  it("reads customer_distances: the rider's own figures and distances, nothing it cannot read", () => {
    const m = readMine({ ok: true, best: 82.5, at: "2026-11-01", lifetime: "640", year: 410.4, public: true, member: false, medal: 3, claims: [
      { id: 7, kind: "total", km: 500, d: "2026-10-31", from: "2026-01-01", status: "pending", source: "claim", reply: null, at: "2026-11-02T10:00:00Z" },
      { id: 8, kind: "ride", km: 60, d: "2026-10-04", from: null, status: "declined", source: "claim", reply: " Blurry ", at: "2026-10-05T10:00:00Z" },
      { id: 9, kind: "lap", km: 1, d: "2026-10-04", status: "pending", source: "claim" },
      { id: 10, kind: "ride", km: 210, d: null, from: null, status: "approved", source: "staff", reply: null, at: "2026-11-28T10:00:00Z" }, // staff gave no date (2026-11-28)
    ] })!;
    expect(m).toMatchObject({ best: 82.5, lifetime: 640, year: 410.4, member: false, medal: 3 });
    expect(m.claims.map((x) => [x.id, x.kind, x.from, x.reply])).toEqual([[7, "total", "2026-01-01", null], [8, "ride", null, "Blurry"], [10, "ride", null, null]]);
    expect(m.claims[2].d).toBeNull();
    expect(readMine({ ok: false, error: "token" })).toBeNull();
  });

  it("writes a distance as the app does: Latin digits, a whole number bare, else one decimal; and reads Arabic digits typed", () => {
    expect([kmNum(40), kmNum(40.04), kmNum(82.55), kmNum("x")]).toEqual(["40", "40", "82.6", "0"]);
    expect(readKm("١٢٣٫٥")).toBe(123.5);
    // in kilometres and miles (2026-11-28), each to one decimal, a whole number bare
    expect([kmMi(90, BOARD_WORDS.en), kmMi(100, BOARD_WORDS.en), kmMi(0.5, BOARD_WORDS.ms), kmMi(160.9344, BOARD_WORDS.ja)]).toEqual(["90 km · 55.9 mi", "100 km · 62.1 mi", "0.5 km · 0.3 batu", "160.9 km · 100 マイル"]);
    expect(readKm("۴۲")).toBe(42);
    expect(readKm(" 12,5 ")).toBe(12.5);
    // a thousands grouping is the whole number, never a point
    expect([readKm("1,500"), readKm("12,345,678"), readKm("١٬٥٠٠"), readKm("1,50")]).toEqual([1500, 12345678, 1500, 1.5]);
    expect(readKm("12 km")).toBeNaN();
  });

  it("writes each board's figure: kilometres and miles, rides, Saturdays, one and many", () => {
    const w = { ...BOARD_WORDS.en, ...RSEC_WORDS.en };
    expect([figureText("km", 90, w), figureText("rides", 17, w), figureText("rides", 1, w), figureText("sat", 9, w), figureText("sat", 1, w)])
      .toEqual(["90 km · 55.9 mi", "17 rides", "1 ride", "9 Saturdays", "1 Saturday"]);
    const ar = { ...BOARD_WORDS.ar, ...RSEC_WORDS.ar };
    // Arabic counts in two forms: the plural from 3 to 10, the singular after
    expect([figureText("rides", 4, ar), figureText("rides", 11, ar), figureText("sat", 5, ar), figureText("sat", 12, ar)]).toEqual(["4 جولات", "11 جولة", "5 أيام سبت", "12 سبت"]);
  });

  it("says the movement since the week began, the place to pass next and what it takes, and the podium apart from the rest", () => {
    expect([moveOf(3, 5), moveOf(5, 3), moveOf(4, 4), moveOf(4, null)]).toEqual([2, -2, null, null]);
    const row = (r: number, v: number, mine = false): BoardRow => ({ r, v, km: v, name: null, medal: null, mine, pr: null });
    const rows = [row(1, 300), row(2, 250), row(2, 250), row(4, 200), row(5, 180, true)];
    const me = (o: Partial<BoardMe>): BoardMe => ({ r: 5, v: 180, km: 180, next: 20, pr: null, member: true, gender: "male", age: null, ...o });
    expect(nextPlace(me({}), rows)).toBe(4);
    expect(nextLine("km", me({}), rows, RSEC_WORDS.en)).toBe("20 km more to pass #4");
    expect(nextLine("km", me({ r: 4, v: 200, next: 50 }), rows, RSEC_WORDS.en)).toBe("50 km more to pass #2"); // a shared rank
    expect(nextLine("rides", me({ r: 5, v: 180, next: 1 }), [...rows.slice(0, 4), row(4, 181)], RSEC_WORDS.en)).toBe("1 more ride to pass #4");
    expect(nextLine("sat", me({ next: 20 }), rows, RSEC_WORDS.en)).toBe("20 more Saturdays to pass #4");
    expect(nextLine("km", me({ r: 1, v: 300, next: null }), rows, RSEC_WORDS.en)).toBeNull(); // the leader
    expect(nextLine("km", me({ next: 7 }), rows, RSEC_WORDS.en)).toBeNull(); // that figure is not among the rows read
    expect(nextLine("km", null, rows, RSEC_WORDS.en)).toBeNull();
    const many = Array.from({ length: 14 }, (_, i) => row(i + 1, 100 - i));
    expect(boardTop(many)).toEqual({ podium: many.slice(0, 3), rest: many.slice(3, 10) });
    const tied = [row(1, 9), row(1, 9), row(3, 8), row(4, 7)];
    expect(boardTop(tied).podium.map((x) => x.r)).toEqual([1, 1, 3]);
    expect(boardTop([row(1, 9), row(2, 8), row(4, 6)]).podium.map((x) => x.r)).toEqual([1, 2]);
    expect(boardTop([])).toEqual({ podium: [], rest: [] });
  });
});

describe("Add a distance", () => {
  const f = { kind: "ride" as const, km: "80", d: "2026-11-20", from: "", proof: PDF };
  it("checks the distance, then the dates, then the proof, as the booking app's form", () => {
    expect(claimProblem(f, "2026-11-27")).toBeNull();
    expect(claimProblem({ ...f, km: "0.5" }, "2026-11-27")).toBe("eKm");
    // no maximum for a ride or a total (2026-11-28), only the column's room
    expect(claimProblem({ ...f, km: "301" }, "2026-11-27")).toBeNull();
    expect(claimProblem({ ...f, kind: "total", km: "50001", from: "2026-01-01" }, "2026-11-27")).toBeNull();
    expect(claimProblem({ ...f, km: "100000" }, "2026-11-27")).toBe("eKm");
    expect(claimProblem({ ...f, d: "2026-11-28" }, "2026-11-27")).toBe("eDate");
    expect(claimProblem({ ...f, kind: "total", from: "2026-11-21" }, "2026-11-27")).toBe("eDate");
    expect(claimProblem({ ...f, kind: "total", from: "" }, "2026-11-27")).toBe("eDate");
    expect(claimProblem({ ...f, proof: null }, "2026-11-27")).toBe("eProof");
  });
  it("reads the body a page posts, and refuses one without a proof, a date or a kind", () => {
    expect(claimBody({ kind: "ride", km: "82.55", date: "2026-11-20", from: "2026-01-01", note: "  Strava  ", proof: PDF, proofName: "ride\n.pdf" }))
      .toEqual({ p_kind: "ride", p_km: 82.6, p_date: "2026-11-20", p_from: null, p_note: "Strava", p_proof: PDF, p_proof_name: "ride.pdf" });
    const GPX = "data:application/gpx+xml;base64," + Buffer.from("<gpx></gpx>").toString("base64");
    expect(claimBody({ kind: "ride", km: 40, date: "2026-11-20", proof: GPX, proofName: "a.gpx" })).toMatchObject({ p_proof: GPX, p_proof_name: "a.gpx" });
    for (const bad of [GPX + "<", GPX.replace("gpx+xml", "xml"), "data:application/gpx+xml;base64," + "A".repeat(3_000_000)]) expect(claimBody({ kind: "ride", km: 40, date: "2026-11-20", proof: bad })).toBeNull();
    expect(proofKind(GPX)).toBeNull(); // a badge request takes none
    expect(refusalWord("proof", true)).toBe("eGpx");
    expect(readMine({ ok: true, gpx: true })?.gpx).toBe(true);
    expect(readMine({ ok: true })).not.toHaveProperty("gpx"); // a database that reads none yet: not offered
    expect(claimBody({ kind: "total", km: 400, date: "2026-11-20", from: "2026-01-01", proof: PDF })?.p_from).toBe("2026-01-01");
    expect(claimBody({ kind: "total", km: 400, date: "2026-11-20", proof: PDF })).toBeNull();
    expect(claimBody({ kind: "ride", km: 40, date: "2026-11-20" })).toBeNull();
    expect(claimBody({ kind: "ride", km: 40, date: "2026-11-20", proof: "data:text/html;base64,PGI+" })).toBeNull();
    expect(claimBody({ kind: "lap", km: 40, date: "2026-11-20", proof: PDF })).toBeNull();
    expect(claimBody({ kind: "ride", km: 420, date: "2026-11-20", proof: PDF })?.p_km).toBe(420);
    expect(claimBody({ kind: "ride", km: 100000, date: "2026-11-20", proof: PDF })).toBeNull();
    expect(claimBody({ kind: "ride", km: 40, date: "20 Nov", proof: PDF })).toBeNull();
  });
  it("says the database's refusals in the form's words", () => {
    expect(["km", "date", "proof", "limit", "token", "x"].map((e) => claimRefusal({ ok: false, error: e }))).toEqual(["km", "date", "proof", "limit", "signin", "generic"]);
    expect(["km", "date", "proof", "invalid", "limit", "busy", undefined].map((e) => refusalWord(e))).toEqual(["eKm", "eDate", "eProof", "eProof", "eLimit", "eNet", "eNet"]);
  });
});

describe("Results > Leaderboards as it is drawn", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ r: i + 1, v: 300 - i * 10, km: 300 - i * 10, name: `Rider Number${i + 1}`, medal: null, mine: false, pr: i === 0 ? 2 : i === 1 ? 1 : null }));
  const answer = (o: Record<string, unknown> = {}) => readBoard({ ok: true, board: "lifetime", gender: "male", unit: "km", rows,
    near: [{ r: 20, v: 90, km: 90, name: "Above Me", mine: false, pr: 21 }, { r: 21, v: 82, km: 82, name: "Own Name", mine: true, pr: 24 }],
    me: { r: 21, v: 82, km: 82, n: 21, next: 8, pr: 24, member: true, gender: "male", age: "50p" }, ...o })!;
  const draw = (board = answer(), a: "u30" | null = null) => renderToStaticMarkup(createElement(Leaderboard, { locale: "en", b: board.board, g: "male", a, board, mine: null, first: "Own" }));
  it("pins your place with what it takes to pass the next, then the podium with its numbers written, the top 10 and Around you", () => {
    const h = draw();
    const at = (x: string) => { const i = h.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    expect(at("Your place")).toBeLessThan(at('class="lb-pod"'));
    expect(h).toContain('<span class="lb-me-r" dir="ltr">#21</span>');
    expect(h).toContain("8 km more to pass #20");
    expect(h).toMatch(/aria-label="Up 3 this week"/); // 24 -> 21
    // the podium: 1, 2 and 3 written on the medals, 2-1-3 left to CSS
    expect(h).toMatch(/lb-step at-1 p1[^>]*><span class="lb-disc" dir="ltr">1<\/span>/);
    expect(h).toMatch(/lb-step at-3 p3[^>]*><span class="lb-disc" dir="ltr">3<\/span>/);
    // rows 4-10 only, then Around you; rows 11 and 12 are left out
    expect(h).toContain("Rider Number10");
    expect(h).not.toContain("Rider Number11");
    expect(at("Rider Number10")).toBeLessThan(at("Around you"));
    expect(at("Around you")).toBeLessThan(at("Own Name"));
    expect(h).toMatch(/lb-row mine/);
    expect(h).toContain("Find a rider on this board");
    expect(h).toContain("Add a distance");
    // no count of riders, no emoji
    expect(h).not.toMatch(/\b(riders|of 12|of 21)\b/);
    expect(h).not.toMatch(/\p{Extended_Pictographic}/u);
    // an age group: no arrows
    expect(draw(answer(), "u30")).not.toContain("this week");
  });
  it("says how to get on a board you are not on, and offers no Share there", () => {
    const off = draw(answer({ board: "rides_month", unit: "rides", near: [], me: { member: true, gender: "male" } }));
    expect(off).toContain("Finish a ride with us to get on this board.");
    expect(off).not.toContain(">Share<");
    expect(off).not.toContain("Add a distance");
    const nm = draw(answer({ near: [], me: { member: false } }));
    expect(nm).toContain("Only community members are ranked.");
  });
});

describe("the share picture", () => {
  it("names the board, the distance and the place with the board's gender, the medal held, and the leaderboard's address", () => {
    const w = BOARD_WORDS.en;
    const s = boardSubject("longest", "female", 2, 90.5, 2, w);
    expect([s.label, plainText(s.name), plainText(s.level), s.medal, s.file, s.foot]).toEqual(["Longest ride", "90.5 km · 56.2 mi", "#2 · Women", { icon: "lr2", color: "silver" }, "micromobility-longest", BOARD_LINK]);
    const y = boardSubject("year", "male", 14, 410, 1, w);
    expect([y.label, plainText(y.level), y.medal]).toEqual(["Kilometres this year", "#14 · Men", { icon: "road", color: "green" }]); // a medal only on Longest ride
    expect(BOARD_LINK).toBe("micromobility.sa/leaderboard");
    // All (2026-11-28): the place alone, no gender word
    expect(plainText(boardSubject("longest", "all", 4, 90.5, 2, w).level)).toBe("#4");
    expect(plainText(boardSubject("lifetime", "male", 1, 640, null, BOARD_WORDS.ar).name)).toBe("640 كم · 397.7 ميل");
    // the rides and streak boards (2026-12-08): their own name and figure
    const r = boardSubject("rides_month", "male", 3, 17, null, { ...BOARD_WORDS.en, ...RSEC_WORDS.en });
    expect([r.label, plainText(r.name), plainText(r.level), r.file]).toEqual(["Most rides this month", "17 rides", "#3 · Men", "micromobility-rides-month"]);
    expect(plainText(boardSubject("streak", "female", 1, 1, null, { ...BOARD_WORDS.en, ...RSEC_WORDS.en }).name)).toBe("1 Saturday");
  });
});

describe("the words", () => {
  it("are in every language the site speaks, the booking app's own in the eleven it speaks, with Latin digits", () => {
    const en = BOARD_WORDS.en;
    expect(Object.keys(BOARD_WORDS).sort()).toEqual([...LOCALE_CODES].sort());
    for (const [l, w] of Object.entries(BOARD_WORDS)) {
      expect(Object.keys(w), l).toEqual(Object.keys(en));
      for (const v of Object.values(w)) expect(v.trim(), l).not.toBe("");
      expect(w.km, l).toContain("{0}");
      expect(w.mi, l).toContain("{0}");
      expect(w.all.trim(), l).not.toBe("");
      for (const v of Object.values(w)) expect(v, `${l} digits`).not.toMatch(/[٠-٩۰-۹०-९০-৯]/);
    }
    expect(BOARD_WORDS.ar.onlyMembers).toBe("يُرتَّب أعضاء المجتمع فقط.");
    expect(BOARD_WORDS.ms.secBoard).toBe("Pendahulu");
    expect(BOARD_WORDS.en.eKm).toBe("Enter a distance of 1 km or more.");
    expect(BOARD_WORDS.ne.eKm).toBe("1 किमी वा बढी दूरी लेख्नुहोस्।");
    expect(BOARD_WORDS.ar.noDate).toBe("بلا تاريخ");
    expect(Object.keys(BOARD_WORDS.en)).not.toContain("nameSw"); // the name switch went (2026-11-28)
  });
});

describe("the Results section's words", () => {
  it("are in every language the site speaks, each with the English's numbers to fill, Latin digits, no emoji", () => {
    const en = RSEC_WORDS.en;
    expect(Object.keys(RSEC_WORDS).sort()).toEqual([...LOCALE_CODES].sort());
    for (const [l, w] of Object.entries(RSEC_WORDS)) {
      expect(Object.keys(w), l).toEqual(Object.keys(en));
      for (const [k, v] of Object.entries(w)) {
        expect(v.trim(), `${l}.${k}`).not.toBe("");
        expect(v, `${l}.${k}`).not.toMatch(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef]/); // Latin digits only (Nepali and Bengali too)
        expect(v, `${l}.${k}`).not.toMatch(/\p{Extended_Pictographic}/u);
        // the place to pass is always filled in
        if (k.startsWith("next")) expect(v, `${l}.${k}`).toContain("{1}");
      }
      for (const k of ["rides", "sats", "nextKm", "nextRides", "nextSats", "upA", "downA", "yearT"] as const) expect(w[k], `${l}.${k}`).toContain("{0}");
    }
    // no count of riders anywhere
    for (const w of Object.values(RSEC_WORDS)) for (const v of Object.values(w)) expect(v).not.toMatch(/\{0\} (riders|members)|of \{0\}/);
  });
});

describe("Longest Ride Gold, Silver and Bronze", () => {
  it("are drawn as the race medal with the place struck on it, on the brand green ribbon", () => {
    for (const [n, [icon, color]] of Object.entries(BOARD_MEDAL)) {
      const svg = renderToStaticMarkup(createElement(Medal, { icon, color }));
      expect(svg).toContain("bdg-race");
      expect(svg).toContain(`>#${n}</text>`);
      expect(svg).toContain('fill="#03c46a"');
    }
    expect([BADGE_SYS.lr_gold, BADGE_SYS.lr_silver, BADGE_SYS.lr_bronze]).toEqual([["lr1", "gold"], ["lr2", "silver"], ["lr3", "orange"]]);
  });
  it("show only to a holder and are never offered to request, with or without the catalogue", () => {
    const row = (slug: string, icon: string) => ({ slug, icon, color: "gold", name: slug, system: true, auto: true, held_only: true });
    const cat = [row("lr_gold", "lr1"), row("lr_silver", "lr2"), row("lr_bronze", "lr3"), { slug: "marshal", icon: "shield", color: "orange", name: "Marshal", system: true, auto: false }];
    const data = (catalog: BadgeData["catalog"], m: BadgeData["mine"] = []): BadgeData => ({ catalog, weeks: null, seasons: [], mine: m });
    for (const c of [cat, []]) {
      const none = badgeList([], new Map(), data(c), "2026-11-27", null);
      expect(none.some((x) => x.slug.startsWith("lr_")), "hidden until held").toBe(false);
      expect(askChoices(none).some((x) => x.slug.startsWith("lr_"))).toBe(false);
      const held = badgeList([], new Map(), data(c, [{ slug: "lr_silver", at: "2026-11-27T10:00:00Z" }]), "2026-11-27", null);
      expect(held.find((x) => x.slug === "lr_silver")).toMatchObject({ on: true, icon: "lr2", color: "silver" });
      expect(askChoices(held).some((x) => x.slug.startsWith("lr_"))).toBe(false);
    }
    for (const s of ["lr_gold", "lr_silver", "lr_bronze"]) expect(HELD_ONLY.has(s)).toBe(true);
  });
  it("have their words in English, Arabic and the languages translated from the English", () => {
    expect(RECORD.en.names.lr_gold).toEqual(["Longest Ride Gold", "Hold the longest measured single ride among members", expect.stringContaining("Longest ride leaderboard")]);
    expect(RECORD.ar.names.lr_bronze[0]).toBe("أطول جولة: البرونزية");
    expect(serverLocalize(RECORD, "fr").names.lr_silver[0]).toBe("Plus longue sortie : Argent");
    expect(serverLocalize(RECORD, "ja").names.lr_gold[0]).toBe("最長ライド：ゴールド");
  });
});

describe("the routes", () => {
  it("GET /api/leaderboard reads a board for a signed-in account only, with the cookie's session - never back", async () => {
    const none = db({ ok: true, board: "longest", gender: "male", rows: [] });
    vi.stubGlobal("fetch", none);
    const out = await boardRoute(get("/api/leaderboard?b=year&g=female"));
    expect([out.status, await out.json()]).toEqual([401, { ok: false, error: "signin" }]);
    expect(none).not.toHaveBeenCalled();
    const f = db({ ok: true, board: "year", gender: "female", unit: "km", rows: [{ r: 1, v: 400, km: 400, name: null, medal: null, mine: true, pr: 2 }], near: [], hits: null, me: { r: 1, v: 400, km: 400, n: 1, next: null, pr: 2, public: false, member: true, gender: "female", age: "40s" } });
    vi.stubGlobal("fetch", f);
    const res = await boardRoute(get("/api/leaderboard?b=year&g=female", COOKIE));
    expect(res.headers.get("cache-control")).toBe("no-store, private");
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ ok: true, board: { board: "year", rows: [{ r: 1, mine: true, pr: 2 }], me: { r: 1, age: "40s" } } });
    expect(text).not.toContain(TOK);
    expect(sentTo(f)).toEqual({ fn: "distance_board", args: { p_board: "year", p_gender: "female", p_id: "c1", p_token: TOK, p_age: null, p_q: null } });
    // the age group and the search (two letters or more) go as the board asks them; anything else is left out
    const g = db({ ok: true, board: "streak", gender: "male", rows: [], hits: [] });
    vi.stubGlobal("fetch", g);
    await boardRoute(get("/api/leaderboard?b=streak&g=x&a=50p&q=%20Sara%20", COOKIE));
    expect(sentTo(g).args).toEqual({ p_board: "streak", p_gender: "male", p_id: "c1", p_token: TOK, p_age: "50p", p_q: "Sara" });
    await boardRoute(get("/api/leaderboard?b=drop&a=old&q=S", COOKIE));
    expect(sentTo(g, 1).args).toEqual({ p_board: "longest", p_gender: "male", p_id: "c1", p_token: TOK, p_age: null, p_q: null });
    // a session the database refuses: signed out
    vi.stubGlobal("fetch", db({ ok: false, error: "signin" }));
    const re = await boardRoute(get("/api/leaderboard", COOKIE));
    expect([re.status, await re.json()]).toEqual([401, { ok: false, error: "signin" }]);
    vi.stubGlobal("fetch", db({ message: "Could not find the function" }, 404));
    expect((await boardRoute(get("/api/leaderboard", COOKIE))).status).toBe(502);
  });

  it("GET /api/account/distances reads the account's own, signed in only", async () => {
    expect((await mineRoute(get("/api/account/distances"))).status).toBe(401);
    const f = db({ ok: true, best: 40, at: "2026-11-01", lifetime: 80, year: 80, public: false, member: true, medal: null, claims: [] });
    vi.stubGlobal("fetch", f);
    expect(await (await mineRoute(get("/api/account/distances", COOKIE))).json()).toMatchObject({ ok: true, mine: { best: 40, lifetime: 80 } });
    expect(sentTo(f)).toEqual({ fn: "customer_distances", args: { p_id: "c1", p_token: TOK } });
  });

  it("POST sends a claim and a take-back, and says the database's refusals", async () => {
    let f = db({ ok: true, id: 31 });
    vi.stubGlobal("fetch", f);
    expect(await (await mineSend(post({ action: "claim", kind: "ride", km: 82.5, date: "2026-11-20", proof: PDF, proofName: "a.pdf" }))).json()).toEqual({ ok: true, id: 31 });
    expect(sentTo(f)).toMatchObject({ fn: "customer_distance_claim", args: { p_id: "c1", p_token: TOK, p_kind: "ride", p_km: 82.5, p_date: "2026-11-20", p_from: null, p_note: null, p_proof: PDF, p_proof_name: "a.pdf" } });
    vi.stubGlobal("fetch", db({ ok: false, error: "limit" }));
    const lim = await mineSend(post({ action: "claim", kind: "ride", km: 82.5, date: "2026-11-20", proof: PDF }));
    expect([lim.status, await lim.json()]).toEqual([409, { ok: false, error: "limit" }]);
    f = db({ ok: true });
    vi.stubGlobal("fetch", f);
    expect(await (await mineSend(post({ action: "withdraw", id: 31 }))).json()).toEqual({ ok: true });
    expect(sentTo(f)).toEqual({ fn: "customer_distance_withdraw", args: { p_id: "c1", p_token: TOK, p_claim: 31 } });
    vi.stubGlobal("fetch", db({ ok: false, error: "token" }));
    expect((await mineSend(post({ action: "withdraw", id: 31 }))).status).toBe(401);
    // a claim that no longer waits (decided a moment ago, or taken back by a second tap) is "gone", not a server that failed
    vi.stubGlobal("fetch", db({ ok: false, error: "gone" }));
    const gone = await mineSend(post({ action: "withdraw", id: 31 }));
    expect([gone.status, await gone.json()]).toEqual([409, { ok: false, error: "gone" }]);
    // nothing reaches the database: another site, no account, a body it cannot read
    const none = db({ ok: true });
    vi.stubGlobal("fetch", none);
    expect((await mineSend(post({ action: "withdraw", id: 31 }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await mineSend(post({ action: "withdraw", id: 31 }, { cookie: "" }))).status).toBe(401);
    expect((await mineSend(post({ action: "public", on: true }))).status).toBe(400); // the name switch went (2026-11-28)
    expect((await mineSend(post({ action: "claim", kind: "ride", km: 40, date: "2026-11-20" }))).status).toBe(400);
    expect((await mineSend(post({ action: "withdraw", id: "1; drop" }))).status).toBe(400);
    expect((await mineSend(post({ action: "nope" }))).status).toBe(400);
    expect(none).not.toHaveBeenCalled();
  });
});
