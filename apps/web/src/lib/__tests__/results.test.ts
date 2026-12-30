import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createElement, type ComponentProps, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import {
  RESULTS_PATH, ageGroups, behindFirst, bodyOf, contestName, contestStats, eventOf, findMine, gapText, legKeys, legShares,
  metaLine, nameKey, readCard, readDetail, readGet, readList, readPopup, readPost, refusalOf, resultDate, resultHref, resultIdParam,
  filterPosts, resultsYear, rowMatches, safeLink, safePhoto, searchRows, seenId, standingCols, timeSecs, titleOf, viewRows, type RaceDetail,
  average, behindAgeFirst, certUrl, clockText, strongestLeg, vsAverage,
  askRows, holdsIn, linkAsk, mayClaim, myFigures, myLegs, personalBests, readClaim, readMine, readMyResult, readMyResults,
  resultRowHref, rowParam, contestTab, groupContest, groupName, isFinisher, podiumSteps, raceGroups, teamCount,
  countryCode, countryName, splitNo,
  ageRank, clockAt, countryList, rowClock, sortTime,
  lapCountText, lapLines, lapsText,
} from "../results";
import { fold } from "../fold";
import { accountName, readMyResultsFor, readNameRows, readResult, readResults } from "../results-server";
import { POST as rowsPOST } from "../../app/api/account/results/rows/route";
import { boardSorts, cleanRows, fsKey, kmMark, mergeRows, placeAt, readBigStats, readRowsPage, rowsAsk, sortValue, type BoardView } from "../results";
import { POST as linksPOST } from "../../app/api/account/results/links/route";
import ResultsBoard from "../../components/results/ResultsBoard";
import { RR_WORDS } from "../../components/results/ResultsRework.words";
import { resetSiteContent } from "../site";
import { pageCacheKey } from "../page-cache";
import { COMMUNITY, HEADER, NAV_LINKS } from "../links";
import proxy from "../../proxy";
import { GET as popupGET, POST as seenPOST } from "../../app/api/account/results/route";
import ResultView from "../../components/results/ResultView";
import AccResults from "../../components/account/AccResults";
import { NextIntlClientProvider } from "next-intl";
import { T, legName } from "../../components/results/Results.text";
import { serverLocalize } from "../../i18n/dicts";
import { LOCALE_CODES } from "../../i18n/locales";

const render = renderUntyped as (el: ReactElement) => string;

// Race results on the website (the booking app's rider-results.js; rentals migration 20261201130000): what the database
// answers, read safely; the post as it is drawn; the pop-up's route, which sends the account cookie's session to the
// database and never back; and /results, which opens by its link. There is no database here: every call is stubbed.
const SITE = "https://micromobility.sa";
const TOK = "tk1a2b3c4d5e6f7g8h9i";
const ACCT = `NEXT_LOCALE=en; mm_acct=c1~${TOK}`;
const PNG = "data:image/png;base64,iVBORw0KGgo=";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
// customer_race_news (card 53, race-news.ts) is asked first; here the database does not have it yet (xp25-rest.test.ts has it)
const rpc = (answer: (fn: string, body: Record<string, unknown>) => Response) => vi.fn(async (url: string, init?: RequestInit) => {
  const fn = String(url).split("/rpc/")[1] ?? "";
  if (fn === "customer_race_news") return json({ code: "PGRST202", message: "Could not find the function public.customer_race_news" }, 404);
  return answer(fn, JSON.parse(String(init?.body ?? "{}")));
});
const callsOf = (f: ReturnType<typeof rpc>) => f.mock.calls.map(([url, init]) => ({ fn: String(url).split("/rpc/")[1], args: JSON.parse(String((init as RequestInit).body)) as Record<string, unknown> }));

const CARD = { id: 7, event: "Race Arabia", event_ar: "سباق العربية", title: "Race Arabia 2026", title_ar: "سباق العربية 2026", date: "2026-11-28", link: "https://racearabia.com/results", photo: true, sessions: ["s1"], rows: 3, members_only: false, published_at: "2026-11-30T10:00:00Z" };
const POST = { ...CARD, body: "Well done to everyone.\nSee you next year.", body_ar: "", standings: [{ p: "1", n: "Sara Ahmed Alzahrani", c: "Women", t: "1:02:03" }, { p: "2", n: "Omar Khalid", c: "", t: "1:05:10" }, { p: "", n: "", c: "x", t: "" }], photo_url: PNG };

describe("the posts as the database answers them", () => {
  it("reads a card; anything it cannot use is left out", () => {
    expect(readCard(CARD)).toEqual({ id: 7, event: "Race Arabia", eventAr: "سباق العربية", title: "Race Arabia 2026", titleAr: "سباق العربية 2026", date: "2026-11-28", link: "https://racearabia.com/results", photo: true, membersOnly: false, publishedAt: "2026-11-30T10:00:00Z", detailed: false, ran: false,
      sport: null, organiser: "", organiserAr: "", city: "", cityAr: "", thumb: null, fav: null, rework: false });
    expect(readCard({ ...CARD, detailed: true })?.detailed).toBe(true);
    // the account ran in it (results_list's `mine`, 2026-12-08): "Your result" on the post
    expect(readCard({ ...CARD, mine: true })?.ran).toBe(true);
    expect(readCard({ ...CARD, mine: "yes" })?.ran).toBe(false);
    expect(readCard({ ...CARD, id: "12" })?.id).toBe(12);
    for (const bad of [null, [], { ...CARD, id: 0 }, { ...CARD, id: "x" }, { ...CARD, title: "", title_ar: " " }]) expect(readCard(bad)).toBeNull();
    expect(readCard({ ...CARD, date: "soon", link: "http://racearabia.com" })).toMatchObject({ date: null, link: null });
    expect(readList({ ok: true, items: [CARD, { id: -1 }, null], signed_in: false })?.map((c) => c.id)).toEqual([7]);
    expect(readList({ ok: false, error: "x" })).toBeNull();
    expect(readList({ ok: true })).toEqual([]);
  });
  it("reads a whole post: its text, the places that name someone or a place, and only a picture as its photo", () => {
    const p = readPost(POST)!;
    expect(p.standings).toEqual([{ p: "1", n: "Sara Ahmed Alzahrani", c: "Women", t: "1:02:03" }, { p: "2", n: "Omar Khalid", c: "", t: "1:05:10" }]);
    expect(p.photoUrl).toBe(PNG);
    expect(readPost({ ...POST, photo_url: "data:text/html;base64,PGI+" })).toMatchObject({ photoUrl: null, photo: false });
    expect(readPost({ ...POST, standings: "x" })?.standings).toEqual([]);
    expect(standingCols(p.standings)).toEqual(["p", "n", "c", "t"]);
    expect(standingCols([{ p: "1", n: "Lina", c: "", t: "" }])).toEqual(["p", "n"]);
    expect(readGet({ ok: true, item: POST })).toMatchObject({ post: { id: 7 } });
    expect(readGet({ ok: false, error: "members" })).toEqual({ error: "members" });
    expect(readGet({ ok: false, error: "gone" })).toEqual({ error: "gone" });
    expect(readGet(null)).toEqual({ error: "generic" });
    expect(readPopup({ ok: true, item: null, sessions: {}, latest: CARD })).toEqual({ item: null, linked: null });
    expect(readPopup({ ok: true, item: POST })?.item?.title).toBe("Race Arabia 2026");
    expect(readPopup({ ok: false, error: "signin" })).toBeNull();
    expect(refusalOf({ ok: false, error: "signin" })).toBe("signin");
    expect(refusalOf({ ok: false, error: "nope" })).toBe("generic");
  });
  it("takes only an https link and a JPEG, PNG or WebP picture", () => {
    expect(safeLink("https://example.com/r?x=1")).toBe("https://example.com/r?x=1");
    for (const bad of ["http://example.com", "javascript:alert(1)", "https://a b", "", 5]) expect(safeLink(bad)).toBeNull();
    expect(safePhoto("data:image/webp;base64,AAAA")).toBe("data:image/webp;base64,AAAA");
    for (const bad of ["data:image/svg+xml;base64,AAAA", "https://x/y.png", "data:image/png;base64,<x>"]) expect(safePhoto(bad)).toBeNull();
  });
  it("reads a post's id from its address", () => {
    expect(resultIdParam("7")).toBe(7);
    expect(resultIdParam(["9", "1"])).toBe(9);
    for (const bad of [undefined, "", "0", "-1", "7a", "1e3"]) expect(resultIdParam(bad), String(bad)).toBeNull();
    expect(resultHref(7)).toBe("/results?id=7");
    expect(seenId({ id: 7 })).toBe(7);
    expect(seenId({ id: "x" })).toBeNull();
  });
});

describe("the words", () => {
  it("picks the Arabic on the Arabic page when staff wrote it, else the English", () => {
    const p = readPost(POST)!;
    expect(titleOf(p, "ar")).toBe("سباق العربية 2026");
    expect(titleOf(p, "fr")).toBe("Race Arabia 2026");
    expect(bodyOf(p, "ar")).toBe(POST.body);
    expect(eventOf({ event: "", eventAr: "مسافات" }, "en")).toBe("مسافات");
  });
  it("says the date with Latin digits in every language, and the event before it", () => {
    expect(resultDate("2026-11-28", "en")).toBe("28 Nov 2026");
    for (const l of LOCALE_CODES) expect(resultDate("2026-11-28", l), l).toMatch(/28/);
    expect(resultDate(null, "en")).toBe("");
    expect(metaLine(readCard(CARD)!, "en")).toBe("Race Arabia · 28 Nov 2026");
    expect(metaLine(readCard({ ...CARD, date: null, event: "", event_ar: "" })!, "en")).toBe("30 Nov 2026");
    // the publishing day is Riyadh's: 01:30 on 9 Dec in Riyadh is 22:30 on 8 Dec in UTC
    expect(metaLine(readCard({ ...CARD, date: null, event: "", event_ar: "", published_at: "2026-12-08T22:30:00+00:00" })!, "en")).toBe("9 Dec 2026");
  });
  it("has the booking app's Arabic, and every language's own words", () => {
    expect(T.ar).toMatchObject({ title: "النتائج", all: "كل النتائج", full: "النتائج الكاملة", place: "المركز", name: "الاسم", cat: "الفئة", time: "الوقت", close: "إغلاق", empty: "لا توجد نتائج منشورة بعد" });
    expect(serverLocalize(T, "fr").all).toBe("Tous les résultats");
    expect(serverLocalize(T, "de").title).toBe("Ergebnisse");
  });
  it("is a header section of its own, beside Community (the Results section, 2026-12-08)", () => {
    expect(NAV_LINKS.find((l) => l.key === "results")).toMatchObject({ href: RESULTS_PATH, en: "Results", ar: "النتائج" });
    expect(COMMUNITY.pages).not.toContain("results");
    expect(HEADER.indexOf("results")).toBe(HEADER.indexOf("community") + 1);
  });
  it("finds races by title or event in either language, every word typed, letters folded", () => {
    const list = [readCard(CARD)!, readCard({ ...CARD, id: 8, title: "Victory Lap", title_ar: "لفة النصر", event: "Jeddah Corniche Circuit", event_ar: "" })!];
    expect(filterPosts(list, "").map((c) => c.id)).toEqual([7, 8]);
    expect(filterPosts(list, "  ").map((c) => c.id)).toEqual([7, 8]);
    expect(filterPosts(list, "race").map((c) => c.id)).toEqual([7]);
    expect(filterPosts(list, "CORNICHE lap").map((c) => c.id)).toEqual([8]);
    expect(filterPosts(list, "النصر").map((c) => c.id)).toEqual([8]);
    expect(filterPosts(list, "2026 arabia").map((c) => c.id)).toEqual([7]);
    expect(filterPosts(list, "nope")).toEqual([]);
  });
  it("sums up the account's own year: races dated in it, the best overall place among them, the kilometres given", () => {
    const at = (date: string | null, r: number | null, status: "linked" | "claimed" = "linked") => ({ result: { id: 1, event: "", eventAr: "", title: "", titleAr: "", date }, rowData: { r } as never, status });
    expect(resultsYear([at("2026-03-01", 12), at("2026-11-28", 4), at("2025-12-01", 1), at(null, 2), at("2026-06-01", null)], 2026, 410.5))
      .toEqual({ year: 2026, races: 3, best: 4, km: 410.5 });
    // a 'This is me' staff have not approved yet counts for nothing
    expect(resultsYear([at("2026-03-01", 12), at("2026-04-01", 1, "claimed")], 2026, null)).toEqual({ year: 2026, races: 1, best: 12, km: null });
    expect(resultsYear([], 2026, null)).toEqual({ year: 2026, races: 0, best: null, km: null });
  });
});

describe("a post as it is drawn", () => {
  const w = serverLocalize(T, "en");
  it("shows the photo, the event and date, the text, the places with only the columns that have data, and Full results in a new tab", () => {
    const html = render(createElement(ResultView, { post: readPost(POST)!, locale: "en", w }));
    expect(html).toContain(`src="${PNG}"`);
    expect(html).toContain("<bdi>Race Arabia</bdi> · <bdi>28 Nov 2026</bdi>");
    expect(html).toContain("Well done to everyone.");
    expect(html.match(/<th /g)?.length).toBe(4);
    expect(html).toContain(">Place</th>");
    expect(html).toContain("Sara Ahmed Alzahrani");
    expect(html).toContain('href="https://racearabia.com/results" target="_blank" rel="noopener noreferrer">Full results</a>');
    expect(html).not.toContain("Community members");
  });
  it("leaves out what a post does not have, and says a members-only post is for members", () => {
    const p = readPost({ ...POST, photo_url: null, link: null, body: "", members_only: true, standings: [{ p: "1", n: "Lina" }, { n: "Noor" }] })!;
    const html = render(createElement(ResultView, { post: p, locale: "en", w }));
    expect(html).not.toContain("<img");
    expect(html).not.toContain("Full results");
    expect(html).not.toContain("rs-body");
    expect(html.match(/<th /g)?.length).toBe(2);
    expect(html).not.toContain(">Category</th>");
    expect(html).toContain("Community members");
    expect(html).not.toMatch(/[\u{1F300}-\u{1FAFF}☀-➿]/u);
  });
});

describe("the reads and the pop-up's route", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const get = (cookie = "") => new Request(`${SITE}/api/account/results`, { headers: cookie ? { cookie } : {} });
  const post = (body: unknown, o: { origin?: string; cookie?: string } = {}) =>
    new Request(`${SITE}/api/account/results`, { method: "POST", headers: { origin: o.origin ?? SITE, "content-type": "application/json", ...(o.cookie === "" ? {} : { cookie: o.cookie ?? ACCT }) }, body: JSON.stringify(body) });

  it("reads the list with the account's session only (signed-in accounts only, 2026-12-08); a session refused is \"signin\"", async () => {
    const f = rpc(() => json({ ok: true, items: [{ ...CARD, mine: true }], signed_in: true }));
    vi.stubGlobal("fetch", f);
    const got = await readResults({ id: "c1", token: TOK });
    expect(got !== "signin" && got?.map((c) => [c.id, c.ran])).toEqual([[7, true]]);
    expect(callsOf(f)).toEqual([{ fn: "results_list", args: { p_id: "c1", p_token: TOK, p_limit: 200 } }]);
    // signed out: nothing is asked
    const none = rpc(() => json({ ok: true, items: [CARD] }));
    vi.stubGlobal("fetch", none);
    expect(await readResults(null)).toBe("signin");
    expect(none).not.toHaveBeenCalled();
    const g = rpc(() => json({ ok: false, error: "signin" }));
    vi.stubGlobal("fetch", g);
    expect(await readResults({ id: "c1", token: TOK })).toBe("signin");
    expect(callsOf(g)).toHaveLength(1); // never again without the session
    vi.stubGlobal("fetch", rpc(() => json({ message: "boom" }, 500)));
    expect(await readResults({ id: "c1", token: TOK })).toBeNull();
  });
  it("reads one post with the session (which marks it seen), or why there is none", async () => {
    const f = rpc(() => json({ ok: true, item: POST }));
    vi.stubGlobal("fetch", f);
    expect(await readResult(7, { id: "c1", token: TOK })).toMatchObject({ post: { id: 7 } });
    expect(callsOf(f)[0]).toEqual({ fn: "result_get", args: { p_rid: 7, p_id: "c1", p_token: TOK } });
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "members" })));
    expect(await readResult(7, { id: "c1", token: TOK })).toEqual({ error: "members" });
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "signin" })));
    expect(await readResult(7, { id: "c1", token: TOK })).toEqual({ error: "signin" });
    vi.stubGlobal("fetch", rpc(() => json({}, 503)));
    expect(await readResult(7, { id: "c1", token: TOK })).toEqual({ error: "generic" });
    // signed out: the sign-in, nothing asked
    const none = rpc(() => json({ ok: true, item: POST }));
    vi.stubGlobal("fetch", none);
    expect(await readResult(7, null)).toEqual({ error: "signin" });
    expect(none).not.toHaveBeenCalled();
  });
  it("GET: signed out without asking; signed in, results_popup with the cookie's session, the post whole - never the token", async () => {
    const none = rpc(() => json({}));
    vi.stubGlobal("fetch", none);
    expect(await (await popupGET(get())).json()).toEqual({ signedIn: false });
    expect(none).not.toHaveBeenCalled();
    const f = rpc(() => json({ ok: true, item: POST, sessions: { s1: 7 }, latest: CARD }));
    vi.stubGlobal("fetch", f);
    const res = await popupGET(get(ACCT));
    expect(res.headers.get("cache-control")).toBe("no-store, private");
    const text = await res.text();
    expect(text).not.toContain(TOK);
    expect(JSON.parse(text)).toMatchObject({ signedIn: true, item: { id: 7, photo_url: PNG } });
    expect(JSON.parse(text).item.standings[0].n).toBe("Sara Ahmed Alzahrani");
    expect(callsOf(f)).toEqual([{ fn: "customer_race_news", args: { p_id: "c1", p_token: TOK } }, { fn: "results_popup", args: { p_id: "c1", p_token: TOK } }]);
    vi.stubGlobal("fetch", rpc(() => json({ ok: true, item: null })));
    expect(await (await popupGET(get(ACCT))).json()).toEqual({ signedIn: true, item: null, linked: null });
    vi.stubGlobal("fetch", rpc(() => json({ ok: true, item: { id: 8, title: "" } })));
    expect(await (await popupGET(get(ACCT))).json()).toEqual({ signedIn: true, item: null, linked: null });
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "signin" })));
    expect(await (await popupGET(get(ACCT))).json()).toEqual({ signedIn: false });
    vi.stubGlobal("fetch", rpc(() => json({ code: "PGRST202", message: "Could not find the function public.results_popup" }, 404)));
    expect(await (await popupGET(get(ACCT))).json()).toEqual({ signedIn: true, item: null });
    vi.stubGlobal("fetch", rpc(() => json({ message: "boom" }, 500)));
    expect((await popupGET(get(ACCT))).status).toBe(502);
  });
  it("POST marks the post seen for the account: this site's pages only, signed in, a post id", async () => {
    const f = rpc(() => json({ ok: true }));
    vi.stubGlobal("fetch", f);
    expect(await (await seenPOST(post({ id: 7 }))).json()).toEqual({ ok: true });
    expect(callsOf(f)).toEqual([{ fn: "result_seen", args: { p_id: "c1", p_token: TOK, p_rid: 7 } }]);
    expect((await seenPOST(post({ id: 7 }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await seenPOST(post({ id: 7 }, { cookie: "" }))).status).toBe(401);
    expect((await seenPOST(post({ id: "x" }))).status).toBe(400);
    expect(f).toHaveBeenCalledTimes(1);
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "signin" })));
    expect((await seenPOST(post({ id: 7 }))).status).toBe(401);
  });
});

describe("Account > My results", () => {
  it("shows only the owner's own: this year, their place on each board (each opening it), and Is this you? to find a race", () => {
    const intl = (el: ReactElement) => render(createElement(NextIntlClientProvider, { locale: "en", messages: {} } as ComponentProps<typeof NextIntlClientProvider>, el));
    const html = intl(createElement(AccResults, { locale: "en", items: [], year: 2026, places: { member: true, places: [
      { board: "year", r: 4, v: 410.5, unit: "km" as const }, { board: "rides_month", r: 2, v: 6, unit: "rides" as const }, { board: "streak", r: 1, v: 1, unit: "sat" as const },
    ] }, failed: "could not be read" }));
    expect(html).toContain("2026 so far");
    expect(html).toContain("410.5 km · 255.1 mi");
    expect(html).toContain('href="/results?part=leaderboards&amp;b=rides_month"');
    expect(html).toContain("Most rides this month");
    expect(html).toContain("6 rides");
    expect(html).toContain("1 Saturday");
    expect(html).toContain("No race results on your account yet.");
    expect(html).not.toContain("could not be read");
    expect(html).toContain('href="/results">Find a race</a>');
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
    const nm = intl(createElement(AccResults, { locale: "en", items: null, year: 2026, places: { member: false, places: [] }, failed: "could not be read" }));
    expect(nm).toContain("Only community members are ranked on the leaderboards.");
    expect(nm).not.toContain("so far");
    // results that could not be read are said so, never "no results yet" (full review 2026-12-24)
    expect(nm).toContain("could not be read");
    expect(nm).not.toContain("No race results on your account yet.");
  });
});

describe("the address", () => {
  beforeEach(() => resetSiteContent());
  afterEach(() => resetSiteContent());
  it("opens by its link whatever the site's state (here Coming Soon: no database), a post's too", async () => {
    for (const p of ["/results", "/results/", "/results?id=7"]) {
      const res = await proxy(new NextRequest(SITE + p));
      expect(res.status, p).toBe(200);
      expect(new URL(res.headers.get("x-middleware-rewrite") || "").pathname, p).toBe("/en/results");
    }
    expect((await proxy(new NextRequest(`${SITE}/results/7`))).status).toBe(307);
    // the leaderboards' old address opens the same way, on to Results > Leaderboards (app/[locale]/leaderboard)
    const lb = await proxy(new NextRequest(`${SITE}/leaderboard?b=year`));
    expect(lb.status).toBe(200);
    expect(new URL(lb.headers.get("x-middleware-rewrite") || "").pathname).toBe("/en/leaderboard");
  });
  it("keeps the list at the edge for a signed-out visitor, never a post's address or a signed-in visit", () => {
    const req = (p: string, cookie = "NEXT_LOCALE=en") => new Request(`${SITE}${p}`, { headers: { cookie } });
    expect(pageCacheKey(req("/results"), "v1")).toContain("/results?lang=en");
    expect(pageCacheKey(req("/results?id=7"), "v1")).toBeNull();
    expect(pageCacheKey(req("/results", ACCT), "v1")).toBeNull();
  });
});

// A post with the race's whole results (2026-12-06, KAUST Triathlon; rentals migration 20261206210000): rows as the
// database keeps them, taken from the real KAUST results (Individual Olympic and Team Olympic).
const DETAIL = {
  v: 1, source: "raceresult",
  contests: [
    { k: "oly", name: "Individual Olympic", name_ar: "أولمبي فردي", team: false, link: "https://my.raceresult.com/437828/results#3_A20A27" },
    { k: "toly", name: "Team Olympic", name_ar: "أولمبي فرق", team: true, link: "https://my.raceresult.com/437828/results#4_B2663D" },
    { k: "none", name: "Nobody", team: false, link: "https://x.example/r" },
  ],
  rows: [
    { k: "oly", b: "57", n: "Feher Moussa", ag: "M16-44", g: "M", ar: 1, t: "1:58:16", legs: { swim: ["23:18", "1:27 min/100m", 1, 1], bike: ["1:01:36", "38.9 km/h", 1, 1], run: ["33:22", "3:23 min/km", 1, 1] }, r: 1, gr: 1 },
    { k: "oly", b: "59", n: "Jack Strode", ag: "M16-44", g: "M", ar: 2, t: "2:14:16", legs: { swim: ["29:44", "1:50 min/100m", 3, 2], bike: ["1:03:46", "37.6 km/h", 7, 6], run: ["40:46", "4:08 min/km", 2, 2] }, r: 2, gr: 2 },
    { k: "oly", b: "42", n: "Christian Hessling", ag: "M16-44", g: "M", ar: 3, t: "2:20:10", legs: { swim: ["36:51", "2:13 min/100m", 21, 15], bike: ["1:02:09", "38.6 km/h", 4, 4], run: ["41:10", "4:10 min/km", 3, 3] }, r: 3, gr: 3 },
    { k: "oly", b: "51", n: "Giulia Bennici", ag: "F16-44", g: "F", ar: 1, t: "2:28:09", legs: { swim: ["35:36", "2:10 min/100m", 17, 1], bike: ["1:06:04", "36.3 km/h", 12, 1], run: ["46:29", "4:42 min/km", 11, 1] }, r: 9, gr: 1 },
    { k: "oly", b: "65", n: "Malgorzata Chojnacka", ag: "F56+", g: "F", ar: 1, t: "2:43:22", legs: { swim: ["38:21", "2:19 min/100m", 23, 1], bike: ["1:13:27", "32.6 km/h", 27, 1], run: ["51:34", "5:13 min/km", 20, 1] }, r: 25, gr: 2 },
    { k: "oly", b: "39", n: "Bachir Nasr", ag: "M45-55", g: "M", ar: 1, t: "2:23:01", legs: { swim: ["32:50", "2:03 min/100m", 10, 3], bike: ["1:06:10", "36.2 km/h", 13, 2], run: ["44:01", "4:27 min/km", 4, 1] }, r: 4, gr: 4 },
    { k: "toly", b: "9", n: "Too Fit to Quit", ag: "", g: "", t: "2:10:11", legs: { swim: ["26:58", "1:40 min/100m", 2, 2], bike: ["1:02:59", "38.1 km/h", 1, 1], run: ["40:14", "4:04 min/km", 1, 1] }, r: 1, ar: 1 },
    { k: "toly", b: "10", n: "Tri-RMC", ag: "", g: "", t: "2:22:54", legs: { swim: ["26:32", "1:39 min/100m", 1, 1], bike: ["1:10:09", "34.2 km/h", 10, 10], run: ["46:13", "4:41 min/km", 4, 4] }, r: 2, ar: 2 },
    { k: "nope", b: "1", n: "Not In A Contest", t: "1:00:00", r: 1 },
    { k: "oly", b: "2", n: "  ", t: "1:00:00", r: 1 },
    null,
  ],
};
const D = readDetail(DETAIL)!;
const oly = (o: Partial<{ g: "" | "F" | "M"; ag: string; sort: string }> = {}) => viewRows(D, { k: "oly", g: "", ag: "", sort: "finish", ...o });

describe("a race's whole results", () => {
  it("reads the contests and the finishers; a contest with no one, a row with no name or contest, are left out", () => {
    expect(D.contests.map((c) => c.k)).toEqual(["oly", "toly"]);
    expect(D.contests[0]).toEqual({ k: "oly", name: "Individual Olympic", nameAr: "أولمبي فردي", team: false, link: "https://my.raceresult.com/437828/results#3_A20A27", legs: [], cert: null, d: "", dAr: "", grp: "", grpAr: "", tab: "", tabAr: "", pair: false, at: "", lc: null, lpm: {} });
    expect(D.rows).toHaveLength(8);
    expect(D.rows.map((r) => r.i)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(D.rows[0]).toMatchObject({ k: "oly", b: "57", n: "Feher Moussa", ag: "M16-44", g: "M", r: 1, gr: 1, ar: 1, t: "1:58:16", secs: 7096 });
    expect(D.rows[0].legs).toEqual([
      { k: "swim", time: "23:18", secs: 1398, pace: "1:27 min/100m", place: 1, agPlace: 1, cum: "" },
      { k: "bike", time: "1:01:36", secs: 3696, pace: "38.9 km/h", place: 1, agPlace: 1, cum: "" },
      { k: "run", time: "33:22", secs: 2002, pace: "3:23 min/km", place: 1, agPlace: 1, cum: "" },
    ]);
    expect(D.rows[6]).toMatchObject({ g: "", gr: null, ar: 1, ag: "" });
    expect(readPost({ ...POST, detail: DETAIL })).toMatchObject({ detailed: true, detail: { contests: [{ k: "oly" }, { k: "toly" }] } });
    expect(readPost(POST)).toMatchObject({ detailed: false, detail: null });
    expect(readPost({ ...POST, detailed: true })).toMatchObject({ detailed: true, detail: null });
  });
  it("reads every field defensively", () => {
    for (const bad of [null, [], {}, { contests: [], rows: [] }, { contests: "x", rows: [] }, { ...DETAIL, rows: [] }]) expect(readDetail(bad)).toBeNull();
    const d = readDetail({
      contests: [{ k: "a b", name: "Bad key" }, { k: "x", name: "", name_ar: "" }, { k: "ok", name: "OK", link: "javascript:alert(1)" }, { k: "ok", name: "Twice" }],
      rows: [{ k: "ok", b: 7, n: "Lina <b>", g: "f", r: "3", gr: -1, ar: 1.5, t: "soon", legs: { swim: ["", "x"], "bad key": ["1:00"], bike: ["1:00", null, "x", 2], run: "1:00" } }],
    })!;
    expect(d.contests).toEqual([{ k: "ok", name: "OK", nameAr: "", team: false, link: null, legs: [], cert: null, d: "", dAr: "", grp: "", grpAr: "", tab: "", tabAr: "", pair: false, at: "", lc: null, lpm: {} }]);
    expect(d.rows[0]).toMatchObject({ b: "7", n: "Lina <b>", g: "F", r: 3, gr: null, ar: null, t: "soon", secs: null });
    expect(d.rows[0].legs).toEqual([{ k: "bike", time: "1:00", secs: 60, pace: "", place: null, agPlace: 2, cum: "" }]);
  });
  it("reads race times and says gaps", () => {
    expect(timeSecs("1:58:16")).toBe(7096);
    expect(timeSecs("23:18")).toBe(1398);
    expect(timeSecs("0:59.4")).toBe(59.4);
    for (const bad of ["", "1:60", "abc", "1:2:3:4", null]) expect(timeSecs(bad), String(bad)).toBeNull();
    expect(gapText(245)).toBe("+4:05");
    expect(gapText(3729)).toBe("+1:02:09");
    expect(gapText(0)).toBe("+0:00");
  });
  it("finds a name by any word's start, accents and case aside, or a bib exactly or by its start, in every contest", () => {
    expect(rowMatches({ n: "Feher Moussa", b: "57" }, "feh mou")).toBe(true);
    expect(rowMatches({ n: "Feher Moussa", b: "57" }, "moussa")).toBe(true);
    expect(rowMatches({ n: "Feher Moussa", b: "57" }, "oussa")).toBe(false);
    expect(rowMatches({ n: "Fehér Moussa", b: "57" }, "FEHER")).toBe(true);
    expect(rowMatches({ n: "Tri-RMC", b: "10" }, "rmc")).toBe(true);
    expect(rowMatches({ n: "Feher Moussa", b: "57" }, "5")).toBe(true);
    expect(rowMatches({ n: "Feher Moussa", b: "57" }, "٥٧")).toBe(true);
    expect(rowMatches({ n: "Feher Moussa", b: "57" }, "7")).toBe(false);
    expect(rowMatches({ n: "Feher Moussa", b: "57" }, "  ")).toBe(false);
    expect(fold("Ğülİa")).toBe("gulia");
    // Arabic whichever way it is spelled (the booking app's _dkXF, 2026-12-25)
    for (const [a, b] of [["أحمد", "احمد"], ["إيمان", "ايمان"], ["آمنة", "امنه"], ["ٱلعلي", "العلى"], ["فاطمة", "فاطمه"], ["مُحَمَّد", "محمد"], ["محمـــد", "محمد"], ["هانئ", "هاني"], ["مؤمن", "مومن"]]) expect(fold(a), a).toBe(fold(b));
    expect(rowMatches({ n: "أحمد الزهرانى", b: "7" }, "احمد الزهراني")).toBe(true);
    expect(nameKey("فاطمة علي")).not.toBe(nameKey("فاطمه علي")); // a claim is matched as the database matches it
    expect(searchRows(D, "5").map((r) => r.b)).toEqual(["57", "59", "51"]); // by contest and place
    expect(searchRows(D, "9").map((r) => r.b)).toEqual(["9"]);
    const two = readDetail({ contests: DETAIL.contests, rows: [{ k: "oly", b: "15", n: "A B", r: 1 }, { k: "toly", b: "1", n: "C D", r: 2 }] })!;
    expect(searchRows(two, "1").map((r) => r.b)).toEqual(["1", "15"]); // the bib typed exactly first
    expect(searchRows(D, "t").map((r) => r.n)).toEqual(["Too Fit to Quit", "Tri-RMC"]);
    expect(searchRows(D, "s").map((r) => r.n)).toEqual(["Jack Strode"]);
  });
  it("matches the account's name with the same words, in any order, dashes and accents aside", () => {
    expect(nameKey("Al-Zahrani, Sara")).toBe(nameKey("sara al zahrani"));
    expect(nameKey("Fehér  MOUSSA")).toBe("feher moussa");
    expect(findMine(D, "Moussa Feher").map((r) => r.i)).toEqual([0]);
    expect(findMine(D, "Feher")).toEqual([]);
    expect(findMine(D, "Feher Moussa Ali")).toEqual([]);
    expect(findMine(D, "")).toEqual([]);
    expect(findMine(D, "tri rmc").map((r) => r.n)).toEqual(["Tri-RMC"]);
  });
  it("orders a view and shows the place it means: overall, the gender's, the age group's, or the leg's", () => {
    expect(oly().map((x) => [x.row.b, x.place])).toEqual([["57", 1], ["59", 2], ["42", 3], ["39", 4], ["51", 9], ["65", 25]]);
    expect(oly({ g: "F" }).map((x) => [x.row.b, x.place])).toEqual([["51", 1], ["65", 2]]);
    expect(oly({ g: "M", ag: "M45-55" }).map((x) => [x.row.b, x.place])).toEqual([["39", 1]]);
    expect(oly({ ag: "F56+" }).map((x) => [x.row.b, x.place])).toEqual([["65", 1]]);
    expect(oly({ sort: "swim" }).map((x) => [x.row.b, x.place])).toEqual([["57", 1], ["59", 3], ["39", 10], ["51", 17], ["42", 21], ["65", 23]]);
    // filtered, a leg's places are the list's own count (2026-12-08, as the booking app's _rsbPlace)
    expect(oly({ sort: "run", g: "F" }).map((x) => [x.row.b, x.place])).toEqual([["51", 1], ["65", 2]]);
    expect(viewRows(D, { k: "toly", g: "", ag: "", sort: "swim" }).map((x) => x.row.b)).toEqual(["10", "9"]);
  });
  it("knows a contest's legs, age groups, counts, the gap to the winner and each leg's share", () => {
    const olyRows = D.rows.filter((r) => r.k === "oly");
    expect(legKeys(olyRows)).toEqual(["swim", "bike", "run"]);
    expect(ageGroups(olyRows)).toEqual(["F16-44", "F56+", "M16-44", "M45-55"]);
    expect(ageGroups(["M56+", "M16-44", "F45-55", "M45-55"].map((ag) => ({ ...olyRows[0], ag })))).toEqual(["F45-55", "M16-44", "M45-55", "M56+"]);
    const st = contestStats(D);
    expect(st.get("oly")).toMatchObject({ n: 6, g: { M: 4, F: 2 }, ag: { "M16-44": 3, "F16-44": 1, "F56+": 1, "M45-55": 1 }, first: 7096, legKs: ["swim", "bike", "run"] });
    expect(st.get("toly")).toMatchObject({ n: 2, g: {}, first: 7811 });
    expect(behindFirst(D.rows[0], st.get("oly"))).toBe("—");
    expect(behindFirst(D.rows[1], st.get("oly"))).toBe("+16:00");
    expect(behindFirst(D.rows[4], st.get("oly"))).toBe("+45:06");
    expect(behindFirst({ ...D.rows[1], secs: null }, st.get("oly"))).toBe("");
    const sh = legShares(D.rows[0]);
    expect(sh.map((x) => x.k)).toEqual(["swim", "bike", "run"]);
    expect(sh.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1);
    expect(sh[1].share).toBeCloseTo(3696 / 7096);
    expect(legShares({ ...D.rows[0], legs: [] })).toEqual([]);
    expect(contestName(D.contests[0], "ar")).toBe("أولمبي فردي");
    expect(contestName(D.contests[0], "fr")).toBe("Individual Olympic");
  });
});

describe("the results board as it is drawn", () => {
  const w = serverLocalize(T, "en");
  const html = (d: RaceDetail, legacyMine: number[] = []) => render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: d, rid: 7, legacyMine }));
  it("has the search, the contests as tabs, the filters and the sort, the podium and every finisher of the first contest, and no count of people", () => {
    const h = html(D);
    expect(h).toContain('type="search"');
    expect(h).toContain('placeholder="Search by name or bib"');
    expect(h).toContain('role="tablist"');
    expect(h.match(/role="tab"/g)).toHaveLength(2);
    expect(h).toMatch(/aria-selected="true"[^>]*>Individual Olympic</);
    expect(h).toContain(">Women</button>");
    expect(h).toContain('<option value="M45-55">M45-55</option>'); // no "(n)" after a group
    // every column's name sorts (the wide table's head), and Sort by lists them (2026-12-08)
    for (const s of ["Place", "Name", "Finish", "Swim", "Bike", "Run"]) expect(h).toContain(`<button type="button" class="rs-hb">${s}`);
    for (const s of ["swim", "bike", "run"]) expect(h).toContain(`<option value="${s}">`);
    expect(h).not.toMatch(/\d+ finishers?|Finishers|Top \d+%/); // no head counts for customers (2026-12-08)
    expect(h).toContain('aria-label="Podium"');
    expect(h.match(/class="rs-pod rs-pod-/g)).toHaveLength(3);
    expect(h.match(/class="rs-row"/g)).toHaveLength(6);
    expect(h).toContain("<bdi>Bib 57 · M16-44</bdi>");
    expect(h).toContain('aria-expanded="false"');
    expect(h).toContain('<bdi class="rs-time" dir="ltr">1:58:16</bdi>');
    expect(h).not.toContain("Your result");
    expect(h).not.toMatch(/[\u{1F300}-\u{1FAFF}☀-➿]/u);
  });
  it("leads with Your result for the rows found for the account", () => {
    const h = html(D, [3]);
    expect(h).toContain(">Your result</p>");
    expect(h).toMatch(/rs-mine-place" dir="ltr">9</);
    expect(h).toContain("<bdi>Giulia Bennici</bdi>");
  });
  it("draws a single team contest without tabs or filters: Sort by and the Order alone", () => {
    const team = readDetail({ ...DETAIL, contests: [DETAIL.contests[1]] })!;
    const h = html(team);
    expect(h).not.toContain('role="tablist"');
    expect(h).not.toContain(">Women</button>");
    expect(h.match(/<select/g)).toHaveLength(1);
    expect(h).toContain('class="rs-fl rs-sel rs-sortsel"');
    expect(h).not.toContain("rs-ag");
    expect(h).not.toContain("rs-nat");
    expect(h).not.toContain("finishers");
  });
  it("has every language's words for the board", () => {
    expect(T.ar).toMatchObject({ find: "البحث عن نتيجتك", yours: "نتيجتك", swim: "سباحة" });
    expect(serverLocalize(T, "fr").bib("57")).toBe("Dossard 57");
    expect(w).not.toHaveProperty("finishers");
    for (const l of LOCALE_CODES) if (l !== "en") expect(serverLocalize(T, l).find, l).not.toBe("Find your result");
  });
  it("puts Original results under a post on its page, and leaves the list of places to the board", () => {
    const p = readPost({ ...POST, detail: DETAIL })!;
    const h = render(createElement(ResultView, { post: p, locale: "en", w, board: true }));
    expect(h).toContain(">Original results</p>");
    expect(h).toContain('href="https://my.raceresult.com/437828/results#3_A20A27" target="_blank" rel="noopener noreferrer"><bdi>Individual Olympic</bdi>');
    expect(h).not.toContain("<table");
    expect(h).toContain(">Full results</a>");
    const pop = render(createElement(ResultView, { post: p, locale: "en", w }));
    expect(pop).not.toContain("Original results");
    expect(pop).toContain("<table");
  });
});

describe("the account's name for Your result", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("is customer_profile's name with the cookie's session; none without one or when it cannot be read", async () => {
    const f = rpc(() => json([{ name: " Feher Moussa ", email: "x@y.z" }]));
    vi.stubGlobal("fetch", f);
    expect(await accountName({ id: "c1", token: TOK })).toBe("Feher Moussa");
    expect(callsOf(f)).toEqual([{ fn: "customer_profile", args: { p_id: "c1", p_token: TOK } }]);
    expect(await accountName(null)).toBe("");
    expect(f).toHaveBeenCalledTimes(1);
    vi.stubGlobal("fetch", rpc(() => json([])));
    expect(await accountName({ id: "c1", token: TOK })).toBe("");
    vi.stubGlobal("fetch", rpc(() => json({ message: "boom" }, 500)));
    expect(await accountName({ id: "c1", token: TOK })).toBe("");
  });
});

describe("a race's legs come back in the race's order", () => {
  it("swim, bike, run whatever order the database's object has", () => {
    const d = readDetail({ contests: [{ k: "oly", name: "Olympic" }], rows: [{ k: "oly", b: "1", n: "Sara Khalid", t: "2:00:00",
      legs: { run: ["40:00", "", 1, 1], bike: ["1:00:00", "", 1, 1], swim: ["20:00", "", 1, 1], walk: ["1:00", "", 1, 1] } }] });
    expect(d?.rows[0].legs.map((l) => l.k)).toEqual(["swim", "bike", "run", "walk"]);
  });
});

// The fuller board (2026-12-06, the user: "include all the details you can in the results page ... legs timings and
// everything"): the contest's own leg order, the certificate, the contest in numbers and an opened finisher's figures.
describe("the fuller board's figures", () => {
  const leg = (t: string, p: number | null = null, a: number | null = null) => [t, "", p, a];
  const FULL = readDetail({
    contests: [{ k: "oly", name: "Olympic", team: false, legs: ["swim", "bike", "run"], cert: "https://my.raceresult.com/437828/certificates?key={x}&pdf=1", d: "x", book: "y" },
      { k: "team", name: "Team", team: true, cert: "https://example.com/no-slot.pdf" }],
    rows: [
      { id: "r1", x: "A 7/1", k: "oly", b: "1", n: "Ana Ruiz", ag: "F16-44", g: "F", r: 1, gr: 1, ar: 1, t: "1:00:00", legs: { run: leg("20:00", 1, 1), bike: leg("30:00", 2, 1), swim: leg("10:00", 3, 1) } },
      { id: "r2", x: "", k: "oly", b: "2", n: "Bo Li", ag: "M16-44", g: "M", r: 2, gr: 1, ar: 1, t: "1:10:00", legs: { swim: leg("8:00", 1, 1), bike: leg("35:00", 1, 1), run: leg("27:00", 3, 1) } },
      { id: "r3", x: "9", k: "oly", b: "3", n: "Cy Diaz", ag: "M16-44", g: "M", r: 3, gr: 2, ar: 2, t: "1:20:00", legs: { swim: leg("12:00", 2, 2), bike: leg("40:00", 3, 2), run: leg("28:00", 2, 2) } },
      { k: "team", b: "9", n: "The Team", r: 1, t: "2:00:00", legs: { walk: leg("1:00"), run: leg("59:00"), swim: leg("1:00:00") } },
    ],
  })!;
  const st = contestStats(FULL).get("oly")!;
  it("draws the legs in the contest's own order, else swim, bike, run and then the rest", () => {
    expect(FULL.contests[0].legs).toEqual(["swim", "bike", "run"]);
    expect(FULL.rows[0].legs.map((l) => l.k)).toEqual(["swim", "bike", "run"]);
    expect(FULL.rows[3].legs.map((l) => l.k)).toEqual(["swim", "run", "walk"]);
    const own = readDetail({ contests: [{ k: "a", name: "A", legs: ["run", "swim"] }], rows: [{ k: "a", n: "X Y", t: "1:00", legs: { swim: leg("1:00"), bike: leg("2:00"), run: leg("3:00") } }] })!;
    expect(own.rows[0].legs.map((l) => l.k)).toEqual(["run", "swim", "bike"]);
    expect(contestStats(own).get("a")!.legKs).toEqual(["run", "swim", "bike"]);
  });
  it("reads a row's ids and the organiser's certificate; only an https address with {x} is one", () => {
    expect(FULL.rows[0]).toMatchObject({ id: "r1", x: "A 7/1" });
    expect(certUrl(FULL.contests[0], FULL.rows[0])).toBe("https://my.raceresult.com/437828/certificates?key=A%207%2F1&pdf=1");
    expect(certUrl(FULL.contests[0], FULL.rows[1])).toBeNull(); // no x
    expect(FULL.contests[1].cert).toBeNull(); // no {x}
    expect(readDetail({ contests: [{ k: "a", name: "A", cert: "javascript:alert('{x}')" }], rows: [{ k: "a", n: "X Y" }] })!.contests[0].cert).toBeNull();
  });
  it("has the contest in numbers: finishers per gender, the fastest, the average finish and each leg's fastest", () => {
    expect(st).toMatchObject({ n: 3, g: { F: 1, M: 2 }, first: 3600, avg: 4200, legKs: ["swim", "bike", "run"] });
    expect(st.win?.n).toBe("Ana Ruiz");
    expect(st.agFirst).toEqual({ "F16-44": 3600, "M16-44": 4200 });
    expect(st.legs.swim).toMatchObject({ n: 3, avg: 600, best: { time: "8:00", name: "Bo Li" } });
    expect(st.legs.bike.best.name).toBe("Ana Ruiz");
    expect(average([])).toBeNull();
    expect(average([1, 2])).toBe(2);
  });
  it("tells a finisher's gaps, the finish and each leg against the average, and the strongest leg", () => {
    expect(vsAverage(3600, 4200, 3)).toBe(-600);
    expect(vsAverage(4800, 4200, 3)).toBe(600);
    expect(vsAverage(4200, 4200, 3)).toBeNull();
    expect(vsAverage(3600, 4200, 1)).toBeNull();
    expect(vsAverage(null, 4200, 3)).toBeNull();
    expect(clockText(600)).toBe("10:00");
    expect(clockText(3729)).toBe("1:02:09");
    expect(behindAgeFirst(FULL.rows[2], st)).toBe("+10:00");
    expect(behindAgeFirst(FULL.rows[1], st)).toBe("—");
    expect(behindAgeFirst(FULL.rows[0], st)).toBe(""); // alone in the age group
    expect(strongestLeg(FULL.rows[0])).toBe("run");
    expect(strongestLeg(FULL.rows[1])).toBe(""); // swim and bike both first
    // a transition's place never makes it the strongest leg
    const tr = { ...FULL.rows[0], legs: [{ ...FULL.rows[0].legs[0], k: "t1", place: 1 }, { ...FULL.rows[0].legs[0], k: "swim", place: 3 }, { ...FULL.rows[0].legs[0], k: "run", place: 2 }] };
    expect(strongestLeg(tr)).toBe("run");
    expect(strongestLeg(FULL.rows[2])).toBe(""); // 2, 3, 2: two legs share the best
    expect(strongestLeg({ ...FULL.rows[2], legs: FULL.rows[2].legs.slice(0, 1) })).toBe(""); // one leg with a place
  });
});

// Results linked to the account (the user, 2026-12-06: "add a way to link each account with he's/she's ranking and record
// from the list ... people can see their rankings and previous participations from their account page"; rentals migration
// 20261207003000): result_get's `mine`, my_results' cards, personal bests, "This is me" and its route.
describe("results linked to the account", () => {
  const lg = (t: string, p: number | null = null, a: number | null = null) => [t, "", p, a];
  const RACE = {
    contests: [
      { k: "oly", name: "Individual Olympic", name_ar: "أولمبي فردي", d: "Olympic", d_ar: "أولمبي", team: false, legs: ["swim", "bike", "run"] },
      { k: "tspr", name: "Team Sprint", team: true, d: "Sprint" },
      { k: "spr", name: "Individual Sprint", team: false, d: "Sprint" },
    ],
    rows: [
      { id: "p1", k: "oly", b: "57", n: "Feher Moussa", g: "M", r: 1, t: "1:58:16", legs: { run: lg("33:22", 1, 1), bike: lg("1:01:36", 1, 1), swim: lg("23:18", 1, 1) } },
      { id: "p2", k: "oly", b: "88", n: "Sara Khalid", g: "F", r: 2, t: "2:39:45", legs: { swim: lg("37:02", 2, 1), bike: lg("1:12:30", 2, 1), run: lg("50:13", 2, 1) } },
      { id: "p3", k: "oly", b: "89", n: "Khalid Sara", g: "F", r: 3, t: "2:50:00", legs: {} },
      { id: "t1", k: "tspr", b: "9", n: "Fast Friends", r: 1, t: "1:20:00", legs: { run: lg("25:00", 3, 3), bike: lg("40:00", 1, 1), swim: lg("15:00", 2, 2) } },
      { id: "s1", k: "spr", b: "5", n: "Sara Khalid", r: 4, t: "1:30:00", legs: { swim: lg("14:00", 4, 2), bike: lg("41:00", 3, 1), run: lg("35:00", 5, 2) } },
    ],
  };
  const RD = readDetail(RACE)!;
  const card = (link: number, row: number, o: Record<string, unknown> = {}) => ({
    link, status: "linked", legs: [], at: "2026-12-06T10:00:00Z",
    result: { id: 5, event: "KAUST Triathlon", event_ar: "ترايثلون كاوست", title: "KAUST Triathlon 2026 results", title_ar: null, date: "2026-12-04" },
    contest: RACE.contests.find((c) => c.k === RACE.rows[row].k), row: RACE.rows[row], n: 3, ng: 2, nag: 1, first_t: "1:58:16", ...o,
  });

  it("reads the viewer's own rows on a post, and a database without them as none to read", () => {
    expect(readMine([{ link: 31, row: "p2", legs: [], status: "linked" }, { link: 32, row: "t1", legs: ["BIKE", "x y"], status: "claimed" },
      { link: 33, row: "bad id!", status: "linked" }, { link: 34, row: "p3", status: "declined" }, { link: 0, row: "p3", status: "linked" }, null]))
      .toEqual([{ link: 31, row: "p2", legs: [], status: "linked" }, { link: 32, row: "t1", legs: ["bike"], status: "claimed" }]);
    expect(readMine(undefined)).toBeNull();
    expect(readPost({ ...POST, mine: [{ link: 31, row: "p2", legs: [], status: "linked" }] })?.mine).toHaveLength(1);
    expect(readPost(POST)?.mine).toBeNull();
  });
  it("reads my_results' cards: the post, the contest, and the row, never how many finished; anything broken is left out", () => {
    const items = readMyResults({ ok: true, items: [card(31, 1), card(32, 3, { status: "claimed", legs: ["bike", "walk"] }), { link: 1 }, card(33, 1, { row: { n: "No Id" } })] })!;
    expect(items.map((x) => x.link)).toEqual([31, 32]);
    expect(items[0]).toMatchObject({ row: "p2", status: "linked", result: { id: 5, event: "KAUST Triathlon", date: "2026-12-04" }, contest: { k: "oly", d: "Olympic", dAr: "أولمبي" } });
    expect(items[0].rowData).toMatchObject({ n: "Sara Khalid", r: 2, t: "2:39:45" });
    for (const k of ["n", "ng", "nag"]) expect(items[0]).not.toHaveProperty(k); // how many finished is never carried (2026-12-25)
    expect(items[1].legs).toEqual(["bike"]); // only a leg the row has
    expect(readMyResults({ ok: false, error: "signin" })).toBeNull();
    expect(readMyResult(null)).toBeNull();
  });
  it("shows a relay's own legs: one leg's place and time is the card's; an individual's whole race", () => {
    const team = readMyResult(card(32, 3, { legs: ["bike"] }))!;
    expect(myLegs(team).map((l) => l.k)).toEqual(["bike"]);
    expect(myFigures(team)).toMatchObject({ place: 1, time: "40:00" });
    expect(myFigures(team)).not.toHaveProperty("n"); // the place, never "of N" (no head counts)
    const two = readMyResult(card(33, 3, { legs: ["run", "swim"] }))!;
    expect(myFigures(two)).toMatchObject({ place: 1, time: "1:20:00" });
    expect(myFigures(two).legs.map((l) => l.k)).toEqual(["swim", "run"]);
    const solo = readMyResult(card(31, 1))!;
    expect(myLegs(solo).map((l) => l.k)).toEqual(["swim", "bike", "run"]);
    expect(myFigures(solo)).toMatchObject({ place: 2, time: "2:39:45", legs: [] });
  });
  it("has personal bests per distance from the linked results: the best finish of their own races, the best of each leg", () => {
    const items = [readMyResult(card(31, 1))!, readMyResult(card(32, 3, { legs: ["bike"] }))!, readMyResult(card(34, 4))!,
      readMyResult(card(35, 0, { status: "claimed" }))!];
    const pb = personalBests(items, "en");
    expect(pb.map((g) => g.name)).toEqual(["Olympic", "Sprint"]);
    expect(pb[0].fin).toMatchObject({ time: "2:39:45", event: "KAUST Triathlon" }); // the waiting 1:58:16 does not count
    expect(pb[0].legs.map((l) => [l.k, l.best.time])).toEqual([["swim", "37:02"], ["bike", "1:12:30"], ["run", "50:13"]]);
    expect(pb[1].fin?.time).toBe("1:30:00"); // the relay's team time is not theirs
    expect(pb[1].legs.map((l) => [l.k, l.best.time])).toEqual([["swim", "14:00"], ["bike", "40:00"], ["run", "35:00"]]);
    expect(personalBests(items, "ar")[0].name).toBe("أولمبي");
  });
  it("keeps one distance one group on an Arabic page when only some of its contests carry an Arabic name (full review 2026-12-24)", () => {
    const a = readMyResult(card(31, 1))!, b = readMyResult(card(34, 4))!;
    const same = { ...b, contest: { ...a.contest, dAr: "", nameAr: "" } }; // the same distance, written in English alone
    expect(personalBests([same, a], "ar").map((g) => g.name)).toEqual(personalBests([a], "ar").map((g) => g.name));
    expect(personalBests([same, a], "en")).toHaveLength(1);
  });
  it("gives a row that did not finish no place in any view, and counts a time's places from the rows that have one (full review 2026-12-24)", () => {
    const rows = D.rows.filter((r) => r.k === "oly");
    const dnf = { ...rows[rows.length - 1], r: null, gr: null, ar: null, t: "", secs: null };
    expect(placeAt({ k: "oly", g: "F", ag: "", sort: "finish" }, dnf, 3, 9)).toBeNull();
    expect(placeAt({ k: "oly", g: "", ag: "", sort: "t" }, dnf, 3, 9)).toBeNull();
    const d2 = { ...D, rows: D.rows.map((r) => (r.i === dnf.i ? dnf : r)) };
    const n = rows.length - 1; // the finishers
    expect(viewRows(d2, { k: "oly", g: "", ag: "", sort: "t", dir: "desc" }).map((x) => x.place)).toEqual([...Array.from({ length: n }, (_, i) => n - i), null]);
    expect(viewRows(d2, { k: "oly", g: "", ag: "", sort: "t" }).map((x) => x.place)).toEqual([...Array.from({ length: n }, (_, i) => i + 1), null]);
  });
  it("writes a lap's pace and length with the page's units", () => {
    expect(lapsText(5, 320)).toBe("5 × 320 m");
    expect(lapsText(3, 1200, { km: (x) => `${x} كم`, m: (x) => `${x} م` })).toBe("3 × 1.2 كم");
    expect(lapsText(5, 0)).toBe("");
  });
  it("offers the rows of the account's name the rider may still ask for, one row of individuals per contest", () => {
    expect(askRows(RD, [], "Sara Khalid").map((r) => r.id)).toEqual(["p2", "p3", "s1"]);
    const mine = [{ link: 31, row: "p2", legs: [], status: "claimed" as const }];
    expect(holdsIn(RD, mine, "oly")).toBe(true);
    expect(holdsIn(RD, mine, "spr")).toBe(false);
    expect(askRows(RD, mine, "Sara Khalid").map((r) => r.id)).toEqual(["s1"]);
    expect(mayClaim(RD, mine, RD.rows[0])).toBe(false); // another row of a contest of individuals where they hold one
    expect(mayClaim(RD, mine, RD.rows[3])).toBe(true); // a relay: any number of people, each with their legs
    expect(mayClaim(RD, [...mine, { link: 32, row: "t1", legs: ["bike"], status: "linked" }], RD.rows[3])).toBe(false);
    expect(mayClaim(RD, [], { ...RD.rows[0], id: "" })).toBe(false);
    expect(mayClaim(RD, [], { ...RD.rows[3], legs: [] })).toBe(false); // a relay's row with no leg times: nothing to pick
  });
  it("reads result_claim's answer, and what a page posts", () => {
    expect(readClaim({ ok: true, status: "claimed", link: 40 })).toEqual({ ok: true, status: "claimed", link: 40 });
    expect(readClaim({ ok: true, status: "linked", link: "41" })).toEqual({ ok: true, status: "linked", link: 41 });
    for (const e of ["taken", "declined", "limit", "legs", "gone", "members", "signin", "one"]) expect(readClaim({ ok: false, error: e })).toEqual({ ok: false, error: e });
    expect(readClaim({ ok: false, error: "boom" })).toEqual({ ok: false, error: "generic" });
    expect(readClaim(null)).toEqual({ ok: false, error: "generic" });
    expect(linkAsk({ do: "claim", rid: 5, row: "t1", legs: ["Bike", "bike", "<x>"] })).toEqual({ do: "claim", rid: 5, row: "t1", legs: ["bike"] });
    expect(linkAsk({ do: "cancel", link: 32 })).toEqual({ do: "cancel", link: 32 });
    expect(linkAsk({ do: "seen", link: "33" })).toEqual({ do: "seen", link: 33 });
    for (const bad of [null, {}, { do: "claim", rid: 5, row: "a b" }, { do: "claim", row: "t1" }, { do: "cancel" }, { do: "drop", link: 1 }]) expect(linkAsk(bad)).toBeNull();
    expect(resultRowHref(5, "p1042")).toBe("/results?id=5&row=p1042");
    expect(rowParam("p1042")).toBe("p1042");
    expect(rowParam(["t1"])).toBe("t1");
    for (const bad of [undefined, "", "a b", "x".repeat(41)]) expect(rowParam(bad)).toBeNull();
    expect(readPopup({ ok: true, item: null, linked: card(31, 1) })?.linked?.link).toBe(31);
  });
  it("draws Your result from the links and offers Is this you? with This is me", () => {
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: RD, rid: 5, links: [{ link: 32, row: "t1", legs: ["bike"], status: "claimed" }], ask: [1, 4] }));
    expect(h).toContain(">Your result</p>");
    expect(h).toContain("<bdi>Fast Friends</bdi>");
    expect(h).toMatch(/Your part of the race: <span>Bike <bdi dir="ltr">40:00<\/bdi>/);
    expect(h).toContain('class="rs-wait">Waiting for approval</span>');
    expect(h).toContain(">Is this you?</p>");
    expect(h.match(/>This is me<\/button>/g)).toHaveLength(2);
    const want = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: RD, rid: 5, links: [], want: "s1" }));
    expect(want).toMatch(/aria-selected="true"[^>]*>Individual Sprint</);
    expect(want).toContain('aria-expanded="true"');
    expect(want).toContain(">This is me</button>"); // the opened row offers it
    const out = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: RD, rid: 5, want: "s1" }));
    expect(out).not.toContain("This is me"); // signed out
  });

  describe("on the server and through the site's route", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    });
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
    const post = (body: unknown, o: { origin?: string; cookie?: string } = {}) =>
      new Request(`${SITE}/api/account/results/links`, { method: "POST", headers: { origin: o.origin ?? SITE, "content-type": "application/json", ...(o.cookie === "" ? {} : { cookie: o.cookie ?? ACCT }) }, body: JSON.stringify(body) });
    it("reads my_results with the session; none without one or when it cannot be read", async () => {
      const f = rpc(() => json({ ok: true, items: [card(31, 1)] }));
      vi.stubGlobal("fetch", f);
      expect((await readMyResultsFor({ id: "c1", token: TOK }))?.map((x) => x.link)).toEqual([31]);
      expect(callsOf(f)).toEqual([{ fn: "my_results", args: { p_id: "c1", p_token: TOK } }]);
      expect(await readMyResultsFor(null)).toBeNull();
      vi.stubGlobal("fetch", rpc(() => json({ code: "PGRST202" }, 404)));
      expect(await readMyResultsFor({ id: "c1", token: TOK })).toBeNull();
    });
    it("asks, takes back and marks seen with the cookie's session, never handing the token back", async () => {
      const f = rpc((fn) => json(fn === "result_claim" ? { ok: true, status: "claimed", link: 40 } : { ok: true }));
      vi.stubGlobal("fetch", f);
      const res = await linksPOST(post({ do: "claim", rid: 5, row: "t1", legs: ["bike"] }));
      const text = await res.text();
      expect(text).not.toContain(TOK);
      expect(JSON.parse(text)).toEqual({ ok: true, status: "claimed", link: 40 });
      expect(await (await linksPOST(post({ do: "cancel", link: 40 }))).json()).toEqual({ ok: true });
      expect(await (await linksPOST(post({ do: "seen", link: 31 }))).json()).toEqual({ ok: true });
      expect(callsOf(f)).toEqual([
        { fn: "result_claim", args: { p_id: "c1", p_token: TOK, p_rid: 5, p_row: "t1", p_legs: ["bike"] } },
        { fn: "result_claim_cancel", args: { p_id: "c1", p_token: TOK, p_link: 40 } },
        { fn: "result_link_seen", args: { p_id: "c1", p_token: TOK, p_link: 31 } },
      ]);
      vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "taken" })));
      const no = await linksPOST(post({ do: "claim", rid: 5, row: "p2", legs: [] }));
      expect(no.status).toBe(409);
      expect(await no.json()).toEqual({ ok: false, error: "taken" });
      expect((await linksPOST(post({ do: "claim", rid: 5, row: "p2" }, { origin: "https://evil.example" }))).status).toBe(403);
      expect((await linksPOST(post({ do: "claim", rid: 5, row: "p2" }, { cookie: "" }))).status).toBe(401);
      expect((await linksPOST(post({ do: "claim", rid: "x" }))).status).toBe(400);
    });
    it("hands the pop-up the linked result with the newest post", async () => {
      vi.stubGlobal("fetch", rpc(() => json({ ok: true, item: null, linked: card(31, 1) })));
      const b = await (await popupGET(new Request(`${SITE}/api/account/results`, { headers: { cookie: ACCT } }))).json();
      expect(b).toMatchObject({ signedIn: true, item: null, linked: { link: 31, row: { id: "p2" } } });
      vi.stubGlobal("fetch", rpc(() => json({ ok: true, item: null, linked: { link: 1 } })));
      expect(await (await popupGET(new Request(`${SITE}/api/account/results`, { headers: { cookie: ACCT } }))).json()).toEqual({ signedIn: true, item: null, linked: null });
    });
  });
});

// Groups and doubles (2026-12-07, Victory Lap by Fitness Empire; rentals migration 20261207200000; the booking app's
// _rsbRead, _rsbTabsHtml, _rsbGrp): contests in groups (the race, then its divisions), doubles contests counted in teams,
// and rows that did not finish. The names are made up.
describe("a race in groups, with doubles and rows that did not finish", () => {
  const ws = { grp: "Women’s Singles", grp_ar: "فردي السيدات" }, md = { grp: "Men’s Doubles", grp_ar: "زوجي الرجال" };
  const VL = {
    contests: [
      { k: "ws_so", name: "Women’s Singles · Sprint Open", name_ar: "فردي السيدات · سبرنت مفتوح", ...ws, tab: "Sprint Open · 4 km", tab_ar: "سبرنت مفتوح · 4 كم" },
      { k: "ws_op", name: "Women’s Singles · Open", ...ws, tab: "Open · 6.1 km" },
      { k: "md_so", name: "Men’s Doubles · Sprint Open", ...md, tab: "Sprint Open · 4 km", pair: true },
      { k: "md_op", name: "Men’s Doubles · Open", ...md, tab: "Open · 6.1 km", pair: true },
    ],
    rows: [
      { id: "b1", k: "ws_so", b: "1", n: "Amal One", g: "F", r: 1, t: "33:26" },
      { id: "b2", k: "ws_so", b: "2", n: "Basma Two", g: "F", r: 2, t: "35:00" },
      { id: "b3", k: "ws_so", b: "3", n: "Dana Three", g: "F", t: "DSQ" },
      { id: "b4", k: "ws_so", b: "4", n: "Eman Four", g: "F", t: "DNF" },
      { id: "b5", k: "ws_op", b: "5", n: "Farah Five", g: "F", r: 1, t: "50:10" },
      { id: "b10", k: "md_so", b: "10", n: "Adam Ten", g: "M", r: 1, t: "30:00", w: "Badr Eleven", tm: "Team 1" },
      { id: "b11", k: "md_so", b: "11", n: "Badr Eleven", g: "M", r: 1, t: "30:00", w: "Adam Ten", tm: "Team 1" },
      { id: "b12", k: "md_so", b: "12", n: "Carl Twelve", g: "M", r: 2, t: "31:00", w: "Dan Thirteen", tm: "Team 2" },
      { id: "b13", k: "md_so", b: "13", n: "Dan Thirteen", g: "M", r: 2, t: "31:00", w: "Carl Twelve", tm: "Team 2" },
      { id: "b14", k: "md_so", b: "14", n: "Eli Fourteen", g: "M", r: 3, t: "32:00", w: "Finn Fifteen", tm: "Team 3" },
      { id: "b15", k: "md_so", b: "15", n: "Finn Fifteen", g: "M", r: 3, t: "32:00", w: "Eli Fourteen", tm: "Team 3" },
      { id: "b16", k: "md_so", b: "16", n: "Gus Sixteen", g: "M", t: "DNF", w: "Hal Seventeen", tm: "Team 4" },
      { id: "b17", k: "md_so", b: "17", n: "Hal Seventeen", g: "M", t: "DNF", w: "Gus Sixteen", tm: "Team 4" },
      { id: "b20", k: "md_op", b: "20", n: "Ian Twenty", g: "M", r: 1, t: "45:00", w: "Jon Twentyone", tm: "Team 5" },
      { id: "b21", k: "md_op", b: "21", n: "Jon Twentyone", g: "M", r: 1, t: "45:00", w: "Ian Twenty", tm: "Team 5" },
      { id: "b22", k: "md_op", b: "22", n: "Kai Twentytwo", g: "M", r: 2, t: "46:00", w: "Lee Twentythree", tm: "Team 6" },
      { id: "b23", k: "md_op", b: "23", n: "Lee Twentythree", g: "M", r: 2, t: "46:00", w: "Kai Twentytwo", tm: "Team 6" },
    ],
  };
  const V = readDetail(VL)!;
  const html = (d: RaceDetail, want: string | null = null) => render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: d, rid: 7, want }));

  it("finds the groups only when every contest names one and there are two or more", () => {
    expect(raceGroups(V)).toEqual(["Women’s Singles", "Men’s Doubles"]);
    expect(V.contests[0]).toMatchObject({ grp: "Women’s Singles", grpAr: "فردي السيدات", tab: "Sprint Open · 4 km", tabAr: "سبرنت مفتوح · 4 كم", pair: false });
    expect(V.contests[2]).toMatchObject({ pair: true, team: false });
    // one contest without a group: none; one group only: none
    expect(raceGroups(readDetail({ ...VL, contests: VL.contests.map((c, i) => (i ? c : { ...c, grp: "" })) })!)).toEqual([]);
    expect(raceGroups(readDetail({ contests: VL.contests.slice(0, 2), rows: VL.rows })!)).toEqual([]);
    expect(groupName(V.contests[0], "ar")).toBe("فردي السيدات");
    expect(groupName(V.contests[2], "fr")).toBe("Men’s Doubles");
    expect(contestTab(V.contests[0], "en", true)).toBe("Sprint Open · 4 km");
    expect(contestTab(V.contests[0], "ar", true)).toBe("سبرنت مفتوح · 4 كم");
    expect(contestTab(V.contests[1], "ar", true)).toBe("Open · 6.1 km");
    expect(contestTab(V.contests[0], "en", false)).toBe("Women’s Singles · Sprint Open");
    // another group opens on the same division, else on its first contest
    expect(groupContest(V, "Men’s Doubles", V.contests[1])?.k).toBe("md_op");
    expect(groupContest(V, "Men’s Doubles", { tab: "Elite" })?.k).toBe("md_so");
    expect(groupContest(V, "Nobody’s", V.contests[0])).toBeUndefined();
  });

  it("counts a doubles race in teams, and reads the partner and the team on its rows only", () => {
    const st = contestStats(V);
    expect(st.get("md_so")).toMatchObject({ n: 3, g: { M: 6 } });
    expect(st.get("md_op")?.n).toBe(2);
    expect(V.rows.find((r) => r.id === "b10")).toMatchObject({ w: "Badr Eleven", tm: "Team 1", r: 1 });
    expect(V.rows.find((r) => r.id === "b1")).toMatchObject({ w: "", tm: "" });
    expect(teamCount(V.rows.filter((r) => r.k === "md_so"))).toBe(4);
    // a team with pair is a relay's team, never a doubles race; partners without a team's label count each
    const odd = readDetail({ contests: [{ k: "a", name: "A", team: true, pair: true }, { k: "b", name: "B", pair: true }],
      rows: [{ k: "a", n: "Relay", r: 1, t: "1:00:00", w: "X", tm: "T" }, { k: "b", n: "One", r: 1, t: "10:00" }, { k: "b", n: "Two", r: 1, t: "10:00" }] })!;
    expect(odd.contests.map((c) => c.pair)).toEqual([false, true]);
    expect(odd.rows[0]).toMatchObject({ w: "", tm: "" });
    expect(contestStats(odd).get("b")?.n).toBe(2);
    // pairs timed and placed one by one (Hybrid One Bahar, no pair): each row keeps its partner and team, athletes count each
    const solo = readDetail({ contests: [{ k: "d", name: "Doubles" }],
      rows: [{ k: "d", n: "Wissem Maraoui", r: 1, t: "42:25", w: "Ahmed Felifel", tm: "Hybrid Duo" }, { k: "d", n: "Ahmed Felifel", r: 2, t: "44:43", w: "Wissem Maraoui", tm: "Hybrid Duo" }] })!;
    expect(solo.contests[0].pair).toBe(false);
    expect(solo.rows[0]).toMatchObject({ w: "Ahmed Felifel", tm: "Hybrid Duo", r: 1 });
    expect(contestStats(solo).get("d")?.n).toBe(2);
    expect(render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: solo, rid: 9 }))).toContain("with Ahmed Felifel");
    // the podium: a team on each step, only with three teams
    const steps = podiumSteps(viewRows(V, { k: "md_so", g: "", ag: "", sort: "finish" }), true);
    expect(steps.map((s) => s.map((x) => x.row.n))).toEqual([["Adam Ten", "Badr Eleven"], ["Carl Twelve", "Dan Thirteen"], ["Eli Fourteen", "Finn Fifteen"]]);
    expect(podiumSteps(viewRows(V, { k: "md_op", g: "", ag: "", sort: "finish" }), true)).toEqual([]);
  });

  it("does not count a row that did not finish, lists it last and keeps it off the podium", () => {
    const dsq = V.rows.find((r) => r.id === "b3")!;
    expect(dsq).toMatchObject({ r: null, t: "DSQ", secs: null });
    expect(isFinisher(dsq)).toBe(false);
    expect(isFinisher(V.rows[0])).toBe(true);
    expect(isFinisher({ r: 4, secs: null })).toBe(true);
    const st = contestStats(V).get("ws_so")!;
    expect(st).toMatchObject({ n: 2, g: { F: 2 }, avg: 2053 });
    expect(st.win?.n).toBe("Amal One");
    const rows = viewRows(V, { k: "ws_so", g: "", ag: "", sort: "finish" });
    expect(rows.map((x) => [x.row.n, x.place])).toEqual([["Amal One", 1], ["Basma Two", 2], ["Dana Three", null], ["Eman Four", null]]);
    expect(podiumSteps(rows, false).map((s) => s[0].row.n)).toEqual(["Amal One", "Basma Two"]);
  });

  it("draws the groups as pills over the chosen group's tabs, and a contest of one gender without the gender filter", () => {
    const h = html(V);
    expect(h).toContain('class="rs-grps"');
    expect(h).toMatch(/aria-pressed="true"[^>]*><bdi>Women’s Singles<\/bdi>/);
    expect(h).toMatch(/aria-pressed="false"[^>]*><bdi>Men’s Doubles<\/bdi>/);
    expect(h.match(/role="tab"/g)).toHaveLength(2);
    expect(h).toMatch(/aria-selected="true"[^>]*>Sprint Open · 4 km</);
    expect(h).toContain(">Open · 6.1 km</button>");
    expect(h).not.toContain(">Women</button>");
    expect(h).not.toContain("women ·");
    expect(h).not.toMatch(/Finishers|finishers/);
    expect(h.match(/class="rs-row"/g)).toHaveLength(4);
    expect(h.match(/class="rs-pod rs-pod-/g)).toHaveLength(2);
    expect(h).toMatch(/class="rs-place" dir="ltr">—<\/span>.*Dana Three.*DSQ/s);
    expect(h).not.toContain("with Nobody");
  });

  it("opens a linked row in its own group and contest, with its partner and its team", () => {
    const h = html(V, "b12");
    expect(h).toMatch(/aria-pressed="true"[^>]*><bdi>Men’s Doubles<\/bdi>/);
    expect(h).toMatch(/aria-selected="true"[^>]*>Sprint Open · 4 km</);
    expect(h).not.toContain("<span>Teams</span>");
    expect(h).not.toContain("3 teams");
    expect(h.match(/class="rs-pod rs-pod-/g)).toHaveLength(3);
    expect(h).toContain("<strong><bdi>Adam Ten</bdi> &amp; <bdi>Badr Eleven</bdi></strong>");
    expect(h).toContain("<bdi>Bib 12 · with Dan Thirteen</bdi>");
    expect(h).toContain('<p class="rs-sum rs-pair"><bdi>Team 2</bdi> · <bdi>with Dan Thirteen</bdi></p>');
    expect(h).toContain('<dt>Overall</dt><dd><bdi dir="ltr">2</bdi></dd>'); // the place, never "of N"
    expect(h).not.toContain('<bdi dir="ltr">2/3</bdi>');
    expect(h).not.toContain("Top 67%");
    expect(h.match(/class="rs-row( open)?"/g)).toHaveLength(8);
  });

  it("says the new words in every language", () => {
    expect(T.ar.withP("Dan")).toBe("مع Dan");
    expect(serverLocalize(T, "fr").withP("Dan")).toBe("avec Dan");
    for (const l of LOCALE_CODES) if (l !== "en") expect(serverLocalize(T, l).withP("Dan"), l).not.toBe("with Dan");
  });

  it("leaves a race without groups as it was: its contests as the tabs, every row a finisher, the filter where both raced", () => {
    expect(raceGroups(D)).toEqual([]);
    expect(D.rows.every(isFinisher)).toBe(true);
    expect(D.rows.every((r) => r.w === "" && r.tm === "")).toBe(true);
    expect(contestStats(D).get("oly")).toMatchObject({ n: 6, g: { M: 4, F: 2 } });
    expect(contestStats(D).get("toly")).toMatchObject({ n: 2, g: {} });
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: D, rid: 7 }));
    expect(h).not.toContain("rs-grps");
    expect(h).not.toContain("rs-pair");
    expect(h).toMatch(/aria-selected="true"[^>]*>Individual Olympic</);
    expect(h).toContain(">Team Olympic</button>");
    for (const s of ["All", "Women", "Men"]) expect(h).toContain(`>${s}</button>`);
    expect(h).not.toContain("2 women · 4 men");
    expect(h).not.toContain("<span>Finishers</span>");
    expect(h).not.toContain("6 finishers");
    expect(h.match(/class="rs-pod rs-pod-/g)).toHaveLength(3);
    expect(h).toContain("<strong><bdi>Feher Moussa</bdi></strong>");
  });
});

// A leg's laps (2026-12-08, the S3F U20 Series Jeddah 2; the booking app's _rsbLp, _rsbLpm, _rsbLapsHtml): a row's lp
// {leg: [lap times]} and a contest's lpm {leg: metres a lap}, listed under the leg in an opened row.
describe("a leg's laps: time, pace, the place on each lap and the fastest lap", () => {
  const LAPS = {
    contests: [{ k: "jr", name: "Junior", legs: ["swim", "t1", "run"], lpm: { run: 320, bad: "x", tiny: 2 } }],
    rows: [
      { id: "a1", k: "jr", b: "6", n: "Yousif First", g: "M", r: 1, t: "12:53", legs: { swim: ["05:57", "", 2], t1: ["00:50", "", 2], run: ["06:06", "", 1] }, lp: { run: ["01:07", "01:11", "01:17", "01:16", "01:17"] } },
      { id: "a2", k: "jr", b: "7", n: "Albaraa Second", g: "M", r: 2, t: "13:18", legs: { run: ["06:37", "", 2] }, lp: { Run: ["01:11", "01:13", "01:22", "01:26", "01:27"], swim: ["x"] } },
      { id: "a3", k: "jr", b: "1", n: "Maha Third", g: "F", r: 3, t: "15:22", legs: { run: ["08:28", "", 3] }, lp: ["01:00"] },
    ],
  };
  const L = readDetail(LAPS)!;
  const st = contestStats(L).get("jr");
  it("reads lap lengths and laps, leaving out what is not a lap", () => {
    expect(L.contests[0].lpm).toEqual({ run: 320 });
    expect(L.rows.map((r) => Object.keys(r.lp))).toEqual([["run"], ["run"], []]);
    expect(st?.laps.run?.[0]).toEqual([67, 71]);
    expect(lapsText(5, 320)).toBe("5 × 320 m");
    expect(lapsText(3, 1200)).toBe("3 × 1.2 km");
    expect(lapsText(3, 0)).toBe("");
  });
  it("works out each lap's pace, place and the fastest lap", () => {
    const x = lapLines(L.rows[1], L.contests[0], st, "run");
    expect(x.map((l) => [l.n, l.time, l.pace, l.place, l.fastest])).toEqual([
      [1, "01:11", "3:42 min/km", 2, true], [2, "01:13", "3:48 min/km", 2, false], [3, "01:22", "4:16 min/km", 2, false],
      [4, "01:26", "4:29 min/km", 2, false], [5, "01:27", "4:32 min/km", 2, false]]);
    expect(x.some((l) => "of" in l)).toBe(false); // the place on a lap, never "of N" (no head counts)
    expect(x[0].w).toBe(1);
    // two laps as fast: no fastest lap; no length: no pace
    expect(lapLines(L.rows[0], { ...L.contests[0], lpm: {} }, st, "run").map((l) => [l.pace, l.fastest])).toEqual([["", true], ["", false], ["", false], ["", false], ["", false]]);
    expect(lapLines(L.rows[2], L.contests[0], st, "run")).toEqual([]);
  });
  it("draws the laps under the run in an opened row, in English and in Arabic", () => {
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: L, rid: 9, want: "a1" }));
    expect(h).toContain("Laps");
    expect(h).toContain("5 × 320 m");
    expect(h.match(/class="rs-lap"/g)).toHaveLength(5);
    expect(h).toContain("Lap 1");
    expect(h).toContain("Fastest lap");
    expect(h).toContain("3:29 min/km");
    expect(T.ar.lapN(2)).toBe("اللفة 2");
  });
});

// A race ranked by its chip time, with timing sections (2026-12-07, Masafat's 10K-JED; the booking app's _rsbRead,
// _rsbDetail, _rsbLegName): a row's gun time, pace and country, and the sections s1..s8 as legs. The names are made up.
describe("a run ranked by chip time: splits, the chip and gun times, the pace and the nationality", () => {
  const sp = (t: string, p: number) => [t, "", p, null];
  const RUN = {
    contests: [{ k: "10k", name: "10K", d: "10K", legs: ["s1", "s2", "s3", "s4"], m: 10000 }],
    rows: [
      { id: "r1", k: "10k", b: "101", n: "Omar First", g: "M", r: 1, gr: 1, t: "38:20", gt: "38:25", p: "3:50 min/km", nat: "sa", legs: { s4: sp("9:20", 1), s2: sp("9:40", 1), s1: sp("9:30", 2), s3: sp("9:50", 1) } },
      { id: "r2", k: "10k", b: "102", n: "Lina Second", g: "F", r: 2, gr: 1, t: "40:00", gt: "40:10", p: "4:00 min/km", nat: "EG", legs: { s1: sp("9:20", 1), s2: sp("10:00", 2), s3: sp("10:20", 2), s4: sp("10:20", 2) } },
      { id: "r3", k: "10k", b: "103", n: "Noor Third", g: "F", r: 3, gr: 2, t: "50:00", nat: "IL" },
      { id: "r4", k: "10k", b: "104", n: "Zed Fourth", g: "M", r: 4, gr: 2, t: "55:00", nat: "SAU", c: "SA" },
    ],
  };
  const R = readDetail(RUN)!;
  const html = (d: RaceDetail, want: string | null = null) => render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: d, rid: 9, want }));

  it("reads the gun time, the pace and the country, never IL, and no longer a contest's metres or a row's c", () => {
    expect(R.contests[0]).toMatchObject({ legs: ["s1", "s2", "s3", "s4"], d: "10K" });
    expect(R.contests[0]).not.toHaveProperty("m");
    expect(R.rows[3]).not.toHaveProperty("c");
    expect(R.rows.map((r) => [r.gt, r.ct, r.p, r.nat])).toEqual([["38:25", "", "3:50 min/km", "SA"], ["40:10", "", "4:00 min/km", "EG"], ["", "", "", ""], ["", "", "", ""]]);
    for (const bad of ["IL", "il", "SAU", "S", "1A", 5, null]) expect(countryCode(bad)).toBe("");
    expect(R.rows[0].legs.map((l) => l.k)).toEqual(["s1", "s2", "s3", "s4"]);
    expect(contestStats(R).get("10k")).toMatchObject({ n: 4, nats: { SA: 1, EG: 1 }, ct: false, p: true, legKs: ["s1", "s2", "s3", "s4"] });
    expect(contestStats(D).get("oly")?.nats).toEqual({});
  });

  it("names the timing sections and the countries in the page's language", () => {
    expect([splitNo("s1"), splitNo("s8"), splitNo("s9"), splitNo("s0"), splitNo("swim"), splitNo("s12")]).toEqual([1, 8, 0, 0, 0, 0]);
    expect(legName("s3", T.en)).toBe("Split 3");
    expect(legName("s3", T.ar)).toBe("المقطع 3");
    // a transition is named, never shown as its key (2026-12-08, the S3F U20 Series Jeddah 3)
    expect([legName("t1", T.en), legName("t2", T.en), legName("t1", T.ar), legName("t3", T.en)]).toEqual(["Transition 1", "Transition 2", "الانتقال 1", "T3"]);
    expect(legName("run", T.en)).toBe("Run");
    expect(legName("s2", serverLocalize(T, "fr"))).toBe("Section 2");
    expect(legName("s2", serverLocalize(T, "ms"))).toBe("Bahagian 2");
    for (const l of LOCALE_CODES) if (l !== "en") expect(serverLocalize(T, l).nat, l).not.toBe("Nationality");
    expect(countryName("SA", "en")).toBe("Saudi Arabia");
    expect(countryName("EG", "ar")).toBe("مصر");
    expect(countryName("ZZ", "en")).toBeTruthy();
  });

  it("draws the splits by name, no Nationalities card and an opened finisher's facts: Chip time (the finish), Gun time, Pace, Nationality", () => {
    const h = html(R, "r1");
    for (const n of [1, 2, 3, 4]) expect(h).toContain(`>Split ${n}</button>`);
    expect(h).not.toContain(">Chip time</button>");
    expect(h).toContain("<span>Split 1 · Fastest</span><strong dir=\"ltr\">9:20</strong><small><bdi>Lina Second</bdi></small>");
    expect(h).toContain("<span>Average finish</span><strong dir=\"ltr\">45:50</strong></div>");
    expect(h).not.toContain("Nationalities"); // no count of countries (no head counts)
    expect(h).toMatch(/Average finish.*Split 1 · Fastest/s);
    expect(h).toContain("<bdi>Bib 101 · Saudi Arabia</bdi>");
    expect(h).toContain('<dl class="rs-ranks rs-facts"><div><dt>Chip time</dt><dd><bdi dir="ltr">38:20</bdi></dd></div><div><dt>Gun time</dt><dd><bdi dir="ltr">38:25</bdi></dd></div>'
      + '<div><dt>Pace</dt><dd><bdi dir="ltr">3:50 min/km</bdi></dd></div><div><dt>Nationality</dt><dd><bdi>Saudi Arabia</bdi></dd></div></dl>');
    expect(h).toMatch(/rs-sum.*rs-facts.*rs-split/s);
    expect(h).toContain("background:#2f6fd6");
    expect(h).toContain("background:#8b5cf6");
    expect(h).not.toContain("<dt>Speed</dt>");
    // a row with none of them: no facts
    expect(html(R, "r3")).not.toContain("rs-facts");
  });

  it("leaves a race without these fields as it was", () => {
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: D, rid: 7, want: D.rows[0].id }));
    expect(h).not.toContain("rs-facts");
    expect(h).not.toContain("Nationalities");
  });
});

// A run's own details (the user, 2026-12-07, on the Def'e 5K: "extract all possible results and details and info you can";
// the booking app's rider-results.js, rentals migration 20261207210000): chip and gun time, pace, nationality, the count
// of an unnamed age group and the gun's time of day. Each is optional: the triathlon above has none and is drawn as before.
const RUN5 = {
  contests: [{ k: "5k", name: "5 km Run", name_ar: "جري 5 كم", team: false, link: "https://my.raceresult.com/430882/results#0_672D9B", cert: "https://my.raceresult.com/430882/details0/certificate/{x}/Certi%205km", d: "5 km", d_ar: "5 كم", at: "19:15:00" }],
  rows: [
    { id: "p678", x: "678", k: "5k", b: "1189", n: "Amin Abdullah", g: "M", nat: "AF", r: 1, gr: 1, ar: 1, an: 83, t: "16:08", ct: "16:06", p: "3:13 min/km" },
    { id: "p12", x: "12", k: "5k", b: "20", n: "Sara Alzahrani", g: "F", nat: "sa", r: 2, gr: 1, ar: 2, an: 40, t: "23:06", ct: "16:00", p: "4:37 min/km" },
    { id: "p13", x: "13", k: "5k", b: "21", n: "Omar Khalid", g: "M", nat: "SAU", r: 3, gr: 2, ar: 3, an: 83, t: "24:00", ct: "23:50", p: "4:48 min/km" },
    { id: "p14", x: "14", k: "5k", b: "22", n: "Lina Haddad", g: "F", nat: "SA", r: 4, gr: 2, ar: 3, an: -2, t: "25:00", ct: "24:30", p: "5:00 min/km" },
    { id: "p15", x: "15", k: "5k", b: "23", n: "Noor Aziz", g: "F", nat: "IL", r: 5, gr: 3, t: "26:00", ct: "27:00" },
  ],
};
const R5 = readDetail(RUN5)!;
const run = (o: Partial<{ g: "" | "F" | "M"; ag: string; sort: string; nat: string }> = {}) => viewRows(R5, { k: "5k", g: "", ag: "", sort: "finish", ...o });

describe("a run's own details", () => {
  it("keeps the chip time, the pace, the country, the age group's count and the gun's time of day; drops what it cannot use", () => {
    expect(R5.contests[0].at).toBe("19:15:00");
    expect(R5.rows[0]).toMatchObject({ t: "16:08", secs: 968, ct: "16:06", ctSecs: 966, p: "3:13 min/km", nat: "AF", an: 83, ag: "", ar: 1 });
    expect(R5.rows.map((r) => r.nat)).toEqual(["AF", "SA", "", "SA", ""]);
    expect(R5.rows.map((r) => r.an)).toEqual([83, 40, 83, null, null]);
    expect(R5.rows[4]).toMatchObject({ ct: "27:00", p: "" });
    expect(readDetail({ ...RUN5, rows: [{ ...RUN5.rows[0], ct: "x".repeat(40), p: "y".repeat(40) }] })!.rows[0]).toMatchObject({ ct: "x".repeat(20), ctSecs: null, p: "y".repeat(30) });
    for (const at of ["7pm", "19:15:00:00", "1915", " ", 1915, null]) expect(readDetail({ ...RUN5, contests: [{ ...RUN5.contests[0], at }] })!.contests[0].at, String(at)).toBe("");
    expect(readDetail({ ...RUN5, contests: [{ ...RUN5.contests[0], at: "7:05" }] })!.contests[0].at).toBe("7:05");
  });
  it("counts the countries, and knows the contest has chip times and paces", () => {
    const s = contestStats(R5).get("5k")!;
    expect(s.nats).toEqual({ AF: 1, SA: 2 });
    expect([s.ct, s.p]).toEqual([true, true]);
    expect(s.win?.n).toBe("Amin Abdullah");
  });
  it("sorts by the chip time, the places 1, 2, 3 ... in that order", () => {
    const v = run({ sort: "ct" });
    expect(v.map((x) => x.row.n)).toEqual(["Sara Alzahrani", "Amin Abdullah", "Omar Khalid", "Lina Haddad", "Noor Aziz"]);
    expect(v.map((x) => x.place)).toEqual([1, 2, 3, 4, 5]);
    expect(sortTime(v[0].row, "ct")).toBe("16:00");
    expect(sortTime(v[0].row, "swim")).toBe("");
    // by the gun time the organiser's own places stand
    expect(run().map((x) => x.place)).toEqual([1, 2, 3, 4, 5]);
    expect(run({ g: "F" }).map((x) => x.place)).toEqual([1, 2, 3]);
  });
  it("filters by a country, the places 1, 2, 3 ... among its finishers", () => {
    const v = run({ nat: "SA" });
    expect(v.map((x) => [x.row.n, x.place])).toEqual([["Sara Alzahrani", 1], ["Lina Haddad", 2]]);
    expect(run({ nat: "SA", g: "F", sort: "ct" }).map((x) => [x.row.n, x.place])).toEqual([["Sara Alzahrani", 1], ["Lina Haddad", 2]]);
    expect(run({ nat: "AF" }).map((x) => x.place)).toEqual([1]);
    expect(run({ nat: "FR" })).toEqual([]);
  });
  it("works out the start and the finish on the clock from the gun's time of day", () => {
    expect(rowClock(R5.rows[1], R5.contests[0])).toEqual({ start: "19:22:06", finish: "19:38:06" });
    expect(rowClock(R5.rows[0], R5.contests[0])).toEqual({ start: "19:15:02", finish: "19:31:08" });
    // a chip time longer than the gun time gives no start; no gun's time of day gives neither
    expect(rowClock(R5.rows[4], R5.contests[0])).toEqual({ start: "", finish: "19:41:00" });
    expect(rowClock(R5.rows[1], { at: "" })).toEqual({ start: "", finish: "" });
    expect(rowClock({ secs: null, ctSecs: 960 }, R5.contests[0])).toEqual({ start: "", finish: "" });
    // a race ranked by chip time (gt set): the finish is the gun time on the clock, the start the delay after the gun
    expect(rowClock({ secs: 960, ctSecs: null, gt: "0:18:00" }, { at: "19:15" })).toEqual({ start: "19:17:00", finish: "19:33:00" });
    expect(clockAt("19:15", 61)).toBe("19:16:01");
    expect(clockAt("7:05:09", 0)).toBe("7:05:09");
    expect(clockAt("23:59:30", 45)).toBe("0:00:15");
    expect(clockAt("19:75", 10)).toBe("");
    expect(clockAt("19:15:00", -1)).toBe("");
    expect(clockAt("19:15:00", null)).toBe("");
  });
  it("places a finisher in an age group the race does not name, never out of how many (no head counts)", () => {
    expect(ageRank(R5.rows[1])).toBe("2");
    expect(ageRank(R5.rows[3])).toBe("");
    expect(ageRank(R5.rows[4])).toBe("");
    // a named group: the place alone too
    expect(ageRank(D.rows[1])).toBe("2");
    expect(ageRank({ ag: "M16-44", ar: null, an: null })).toBe("");
  });
  it("names a country in the page's language, and lists a contest's countries by name, never with their counts", () => {
    expect(countryName("AF", "en")).toBe("Afghanistan");
    expect(countryName("SA", "ar")).toMatch(/السعودية/);
    const s = contestStats(R5).get("5k");
    expect(countryList(s, "en")).toEqual([{ k: "AF", name: "Afghanistan" }, { k: "SA", name: "Saudi Arabia" }]);
    expect(countryList(s, "ar").map((x) => x.k).sort()).toEqual(["AF", "SA"]);
    expect(countryList(undefined, "en")).toEqual([]);
  });
  it("draws the run's board: Gun time and Chip time to sort by and in columns, a Pace column, the nationality filter and number", () => {
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: R5, rid: 9 }));
    expect(h).not.toContain('role="tablist"');
    for (const s of ["Gun time", "Chip time", "Pace"]) expect(h).toContain(`<button type="button" class="rs-hb">${s}</button>`);
    expect(h).not.toContain(">Finish</button>");
    expect([...h.matchAll(/<option value="(finish|name|bib|g|nat|t|ct|p)"[^>]*>([^<]*)<\/option>/g)].map((m) => m[2])).toEqual(["Place", "Name", "Bib number", "Gender", "Nationality", "Gun time", "Chip time", "Pace"]);
    expect(h).toMatch(/<span role="columnheader" class="rs-c"><button type="button" class="rs-hb">Chip time<\/button><\/span><span role="columnheader" class="rs-c"><button type="button" class="rs-hb">Pace<\/button><\/span><span role="columnheader" class="rs-c"><button type="button" class="rs-hb">Gun time<\/button><\/span><span role="columnheader" class="rs-c">Behind first<\/span>/);
    expect(h).toContain("--rs-cols:44px minmax(0,1fr)  84px 104px 92px 84px 16px");
    expect(h).toContain('<span class="rs-c rs-c-leg" dir="ltr">16:06</span><span class="rs-c rs-c-pace" dir="ltr">3:13 min/km</span>');
    expect(h).not.toContain("<span>Nationalities</span>");
    expect(h).toMatch(/<span class="rs-fk">Nationality<\/span><select><option value="" selected="">All nationalities<\/option><option value="AF">Afghanistan<\/option><option value="SA">Saudi Arabia<\/option><\/select>/); // no "(n)" after a country
    expect(h).toContain("<bdi>Bib 1189 · Afghanistan</bdi>");
    expect(h).toContain("<bdi>Bib 21</bdi>");
    expect(h).not.toMatch(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}☀-➿]/u);
  });
  it("opens a runner on the facts: gun and chip time, pace, the clock and the nationality; the age-group place, never out of its count", () => {
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: R5, rid: 9, want: "p12" }));
    expect(h).toContain('<dt>Age group</dt><dd><bdi dir="ltr">2</bdi></dd>');
    const facts = /<dl class="rs-ranks rs-facts">(.*?)<\/dl>/.exec(h)?.[1] ?? "";
    expect(facts.match(/<dt>(.*?)<\/dt>/g)?.map((x) => x.replace(/<[^>]+>/g, ""))).toEqual(["Gun time", "Chip time", "Pace", "Started at", "Finished at", "Nationality"]);
    expect(facts).toContain('<dt>Gun time</dt><dd><bdi dir="ltr">23:06</bdi></dd>');
    expect(facts).toContain('<dt>Chip time</dt><dd><bdi dir="ltr">16:00</bdi></dd>');
    expect(facts).toContain('<dt>Pace</dt><dd><bdi dir="ltr">4:37 min/km</bdi></dd>');
    expect(facts).toContain('<dt>Started at</dt><dd><bdi dir="ltr">19:22:06</bdi></dd>');
    expect(facts).toContain('<dt>Finished at</dt><dd><bdi dir="ltr">19:38:06</bdi></dd>');
    expect(facts).toContain("<dt>Nationality</dt><dd><bdi>Saudi Arabia</bdi></dd>");
    // the gun time and the nationality are said once
    expect(h.match(/<dt>Gun time<\/dt>/g)).toHaveLength(1);
    expect(h.match(/<dt>Nationality<\/dt>/g)).toHaveLength(1);
    expect(h).not.toContain("<span>Nationalities</span>");
    expect(h).not.toMatch(/<bdi dir="ltr">\d+\/\d+<\/bdi>/); // no place "of N" anywhere
    expect(h).toContain('href="https://my.raceresult.com/430882/details0/certificate/12/Certi%205km"');
    // a runner with no country, no pace and a chip time past the gun time: only what can be told
    const h5 = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: R5, rid: 9, want: "p15" }));
    expect((/<dl class="rs-ranks rs-facts">(.*?)<\/dl>/.exec(h5)?.[1] ?? "").match(/<dt>(.*?)<\/dt>/g)?.map((x) => x.replace(/<[^>]+>/g, ""))).toEqual(["Gun time", "Chip time", "Finished at"]);
    expect(h5).not.toContain("<dt>Age group</dt>");
  });
  it("leaves a triathlon as it was: no run columns, filter, number or facts", () => {
    expect(D.contests.every((c) => c.at === "")).toBe(true);
    expect(D.rows.every((r) => r.ct === "" && r.ctSecs === null && r.p === "" && r.nat === "" && r.gt === "" && r.an === null)).toBe(true);
    const s = contestStats(D).get("oly")!;
    expect([s.nats, s.ct, s.p]).toEqual([{}, false, false]);
    expect(viewRows(D, { k: "oly", g: "", ag: "", sort: "ct" }).map((x) => x.place)).toEqual([1, 2, 3, 4, 5, 6]);
    const first = D.rows.find((r) => r.k === "oly")!;
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: readDetail({ ...DETAIL, rows: DETAIL.rows.map((r, i) => (r && i === 0 ? { ...r, id: "t1" } : r)) })!, rid: 7, want: "t1" }));
    for (const s of ["Gun time", "Chip time", "Nationalit", "Started at", "Finished at", "rs-facts", "rs-c-pace", "rs-nat"]) expect(h, s).not.toContain(s);
    expect(h).toContain(">Finish</button>");
    expect(h).toContain("--rs-cols:44px minmax(0,1fr) 84px 84px 84px 92px 84px 16px");
    expect(h).toContain(`<dt>Age group</dt><dd><bdi dir="ltr">1</bdi></dd>`);
    expect(h).toContain(`<bdi>Bib ${first.b} · ${first.ag}</bdi>`);
  });
  it("goes with groups and doubles: a country is counted among the finishers only, and a row says its country and then its partner", () => {
    const P = readDetail({
      contests: [{ k: "dbl", name: "Mixed Doubles", team: false, pair: true, at: "06:30" }],
      rows: [
        { id: "a1", k: "dbl", b: "1", n: "Adam Reed", g: "M", nat: "GB", r: 1, t: "40:00", ct: "39:50", w: "Olivia Sutton", tm: "Team 43" },
        { id: "a2", k: "dbl", b: "2", n: "Olivia Sutton", g: "F", nat: "SA", r: 1, t: "40:00", ct: "39:50", w: "Adam Reed", tm: "Team 43" },
        { id: "a3", k: "dbl", b: "3", n: "Hana Saleh", g: "F", nat: "EG", t: "DNF", w: "Omar Saleh", tm: "Team 7" },
      ],
    })!;
    const s = contestStats(P).get("dbl")!;
    expect([s.n, s.nats, s.ct]).toEqual([1, { GB: 1, SA: 1 }, true]);
    expect(P.rows[0]).toMatchObject({ w: "Olivia Sutton", tm: "Team 43", nat: "GB", ct: "39:50" });
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: P, rid: 9, want: "a1" }));
    expect(h).toContain("<bdi>Bib 1 · United Kingdom · with Olivia Sutton</bdi>");
    expect(h).toMatch(/<p class="rs-sum rs-pair">.*?<\/p><dl class="rs-ranks rs-facts">/);
    expect(h).toContain('<dt>Finished at</dt><dd><bdi dir="ltr">7:10:00</bdi></dd>');
    expect(h).toMatch(/<option value="SA">Saudi Arabia<\/option><option value="GB">United Kingdom<\/option><\/select>/); // no "(n)"
    expect(h).toContain(">Chip time</button>");
  });
  it("says a gun time beside a finish that is the chip time (gt), and a chip time beside one that is the gun time (ct)", () => {
    const M = readDetail({
      contests: [{ k: "10k", name: "10K", at: "06:00:00" }],
      rows: [
        { id: "m1", k: "10k", b: "1", n: "Omar First", g: "M", r: 1, t: "38:20", gt: "38:25", nat: "SA" },
        { id: "m2", k: "10k", b: "2", n: "Lina Second", g: "F", r: 2, t: "40:10", ct: "40:00", gt: "41:00", nat: "SA", p: "4:00 min/km" },
        { id: "m3", k: "10k", b: "3", n: "Zed Third", g: "M", r: 3, t: "50:00", nat: "EG" },
      ],
    })!;
    const s = contestStats(M).get("10k")!;
    expect(s.nats).toEqual({ SA: 2, EG: 1 });
    expect(viewRows(M, { k: "10k", g: "", ag: "", sort: "finish", nat: "SA" }).map((x) => [x.row.id, x.place])).toEqual([["m1", 1], ["m2", 2]]);
    const names = (h: string) => (/<dl class="rs-ranks rs-facts">(.*?)<\/dl>/.exec(h)?.[1] ?? "").match(/<dt>(.*?)<\/dt>/g)?.map((x) => x.replace(/<[^>]+>/g, ""));
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: M, rid: 9, want: "m2" }));
    expect(h).not.toContain("<span>Nationalities</span>");
    // the row's own chip time wins: the finish is the gun time, and gt is not said again
    expect(names(h)).toEqual(["Gun time", "Chip time", "Pace", "Started at", "Finished at", "Nationality"]);
    expect(h).toContain('<dt>Gun time</dt><dd><bdi dir="ltr">40:10</bdi></dd>');
    expect(h).toContain('<dt>Chip time</dt><dd><bdi dir="ltr">40:00</bdi></dd>');
    expect(h).toContain("<bdi>Bib 1 · Saudi Arabia</bdi>");
    const h1 = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: M, rid: 9, want: "m1" }));
    // ranked by chip time: the finish on the clock is the gun time (06:38:25), the start the chip's delay after the gun
    expect(names(h1)).toEqual(["Chip time", "Gun time", "Started at", "Finished at", "Nationality"]);
    expect(h1).toContain("6:38:25");
    expect(h1).toContain("6:00:05");
    expect(h1).toContain('<dt>Chip time</dt><dd><bdi dir="ltr">38:20</bdi></dd>');
    // IL is never a country
    expect(readDetail({ ...RUN5, rows: [{ ...RUN5.rows[0], nat: "il" }] })!.rows[0].nat).toBe("");
  });
  it("has the run's words in Arabic as the booking app says them, and in every language", () => {
    expect(T.ar).toMatchObject({ chip: "وقت الشريحة", gun: "الوقت الرسمي", nat: "الجنسية", allNat: "كل الجنسيات", startAt: "وقت الانطلاق", finAt: "وقت الوصول" });
    expect(serverLocalize(T, "fr")).toMatchObject({ chip: "Temps réel", gun: "Temps officiel", allNat: "Toutes les nationalités" });
    for (const l of LOCALE_CODES) if (l !== "en") expect(serverLocalize(T, l).allNat, l).not.toBe("All nationalities");
  });
});

// A lap race (2026-12-08, a cycling criterium at Jeddah Corniche Circuit; rentals migration 20261208210000): a row's lc
// (laps ridden; a lapped rider is a DNF with the laps done), a contest's lc (the race's laps), times to the hundredth.
const CRIT = {
  contests: [{ k: "men", name: "Men", lc: 7 }, { k: "women", name: "Women" }],
  rows: [
    { id: "c1", k: "men", b: "1", n: "Fahad First", g: "M", r: 1, t: "1:05:54.10", lc: 7, p: "41.2 km/h" },
    { id: "c2", k: "men", b: "2", n: "Sami Second", g: "M", r: 2, t: "1:05:54.76", lc: 7 },
    { id: "c3", k: "men", b: "3", n: "Ali Fivelaps", g: "M", t: "DNF", lc: 5, p: "38.0 km/h" },
    { id: "c4", k: "men", b: "4", n: "Omar Sixlaps", g: "M", t: "DNF", lc: 6 },
    { id: "c5", k: "men", b: "5", n: "Zaid Nolaps", g: "M", t: "DNF" },
    { id: "c6", k: "women", b: "6", n: "Lina Three", g: "F", r: 1, t: "59:07.55", lc: 3 },
  ],
};
const CR = readDetail(CRIT)!;

describe("a lap race: the laps and times to the hundredth", () => {
  it("reads hundredths, and still nothing for what is not a time", () => {
    expect(timeSecs("59:07.55")).toBeCloseTo(3547.55, 6);
    expect(timeSecs("1:05:54.10")).toBeCloseTo(3954.1, 6);
    expect(timeSecs("1:05:54")).toBe(3954);
    for (const bad of ["59:07.", "59:07.5x", "DNF", "1:05:54.10.2"]) expect(timeSecs(bad), bad).toBeNull();
  });
  it("says times, gaps and averages to the hundredth, and whole seconds as before", () => {
    expect(clockText(3547.55)).toBe("59:07.55");
    expect(clockText(3954.1)).toBe("1:05:54.10");
    expect(clockText(600)).toBe("10:00");
    expect(clockText(59.999)).toBe("1:00");
    expect(gapText((timeSecs("1:05:54.76") as number) - (timeSecs("1:05:54.10") as number))).toBe("+0:00.66");
    expect(gapText(245)).toBe("+4:05");
    expect(behindFirst(CR.rows[1], contestStats(CR).get("men"))).toBe("+0:00.66");
    // the clock of day floors the hundredths
    expect(clockAt("19:15:00", 59.6)).toBe("19:15:59");
  });
  it("reads a row's laps and a contest's laps; anything but a whole number above 0 is none", () => {
    expect(CR.contests.map((c) => c.lc)).toEqual([7, null]);
    expect(CR.rows.map((r) => r.lc)).toEqual([7, 7, 5, 6, null, 3]);
    for (const lc of ["x", 0, -2, 2.5, null]) {
      const d = readDetail({ contests: [{ ...CRIT.contests[0], lc }], rows: [{ ...CRIT.rows[0], lc }] })!;
      expect([d.contests[0].lc, d.rows[0].lc], String(lc)).toEqual([null, null]);
    }
    expect(readDetail({ contests: [CRIT.contests[0]], rows: [{ ...CRIT.rows[0], lc: "4" }] })!.rows[0].lc).toBe(4);
    // lp is another field (a leg's lap times): never read as the laps
    const L = readDetail({ contests: [{ k: "men", name: "Men", lp: 7 }], rows: [{ ...CRIT.rows[0], lc: undefined, lp: 7 }] })!;
    expect([L.contests[0].lc, L.rows[0].lc]).toEqual([null, null]);
    expect(contestStats(CR).get("men")!.lc).toBe(true);
    expect(contestStats(R5).get("5k")!.lc).toBe(false);
  });
  it("lists the places first, then a lapped rider with more laps before one with fewer, then the rest", () => {
    const v = viewRows(CR, { k: "men", g: "", ag: "", sort: "finish" });
    expect(v.map((x) => [x.row.id, x.place])).toEqual([["c1", 1], ["c2", 2], ["c4", null], ["c3", null], ["c5", null]]);
  });
  it("says the laps of an opened row: n of m when the contest has its laps, else n", () => {
    expect(lapCountText(CR.rows[2], CR.contests[0], T.en.lapsOf)).toBe("5 of 7");
    expect(lapCountText(CR.rows[2], CR.contests[0], T.ar.lapsOf)).toBe("5 من 7");
    expect(lapCountText(CR.rows[2], CR.contests[0], serverLocalize(T, "ur").lapsOf)).toBe("7 میں سے 5");
    expect(lapCountText(CR.rows[5], CR.contests[1], T.en.lapsOf)).toBe("3");
    expect(lapCountText(CR.rows[4], CR.contests[0], T.en.lapsOf)).toBe("");
    expect(serverLocalize(T, "fr")).toMatchObject({ lapsC: "Tours" });
    for (const l of LOCALE_CODES) if (!["en", "tl"].includes(l)) expect(serverLocalize(T, l).lapsC, l).not.toBe("Laps");
  });
  it("draws a Laps column after the pace and the laps before the pace in an opened row; a race without laps has neither", () => {
    const names = (h: string) => (/<dl class="rs-ranks rs-facts">(.*?)<\/dl>/.exec(h)?.[1] ?? "").match(/<dt>(.*?)<\/dt>/g)?.map((x) => x.replace(/<[^>]+>/g, ""));
    const h = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: CR, rid: 9, want: "c3" }));
    // the columns' names are sort buttons (every column sorts, 2026-12-08): Pace, then Laps, then the finish
    expect(h).toMatch(/<button type="button" class="rs-hb">Pace<\/button><\/span><span role="columnheader" class="rs-c"><button type="button" class="rs-hb">Laps<\/button><\/span><span role="columnheader" class="rs-c"><button type="button" class="rs-hb">Finish<\/button>/);
    expect(h).toContain('<option value="lc">Laps</option>');
    expect(h).toContain('<span class="rs-c rs-c-lc" dir="ltr">5</span>');
    expect(names(h)).toEqual(["Laps", "Pace"]);
    expect(h).toContain("<dt>Laps</dt><dd><bdi>5 of 7</bdi></dd>");
    const h6 = render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: readDetail({ ...CRIT, contests: [{ k: "men", name: "Men" }] })!, rid: 9, want: "c3" }));
    expect(h6).toContain('<dt>Laps</dt><dd><bdi dir="ltr">5</bdi></dd>');
    expect(render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: R5, rid: 9 }))).not.toContain("Laps");
  });
});

// Every column sorts, the filters behind one button, a hundred rows at a time, and a big race read from the database a
// page at a time (the user, 2026-12-08, on the Riyadh Marathon's 29,002 finishers: "this is a major race make sure to add
// sorts on all columns available and to add all filters possible but under a filter button, apply this to this race and
// all races uploaded before are uploading and will be uploaded in the future"; rentals migration 20261208230000, the
// booking app's _rsbSorts, _rsbSortV, _rsbPlace, _rsbBigStats, _rsbLegName). The names are made up.
describe("every column sorts, the filters behind one button, and a big race a page at a time", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const mat = (t: string, p: number | null, cum: string) => [t, "5:00 min/km", p, null, cum];
  const MAR = {
    contests: [{ k: "fm", name: "Marathon", legs: ["km5", "km10", "km21.1", "km30", "km40", "km42.2"] }],
    rows: [
      { id: "a1", k: "fm", b: "12", n: "Zaid Alpha", g: "M", ag: "M30-34", nat: "SA", r: 1, gr: 1, ar: 1, t: "2:10:00", gt: "2:10:05", p: "3:05 min/km", sp: "19.5 km/h", h1: "1:04:00", h2: "1:06:00", st: "06:25:43", ft: "08:35:43",
        legs: { "km21.1": mat("34:00", 2, "1:04:00"), km5: mat("15:00", 3, "15:00"), km10: mat("15:00", 1, "30:00") } },
      { id: "a2", k: "fm", b: "7", n: "Élodie Bravo", g: "F", ag: "F30-34", nat: "FR", r: 2, gr: 1, ar: 1, t: "2:30:00", gt: "2:30:20", p: "3:33 min/km", legs: { km5: mat("17:00", 5, "17:00"), km10: mat("18:00", 4, "35:00") } },
      { id: "a3", k: "fm", b: "A-103", n: "omar charlie", g: "M", ag: "M30-34", nat: "EG", r: 3, gr: 2, ar: 2, t: "2:45:00", p: "3:55 min/km", legs: { km5: mat("19:00", 9, "19:00") } },
      { id: "a4", k: "fm", b: "", n: "Dana Delta", g: "F", ag: "", nat: "IL", t: "DNF" },
    ],
  };
  const M = readDetail(MAR)!;
  const mv = (o: Partial<{ g: "" | "F" | "M"; ag: string; sort: string; nat: string; dir: "asc" | "desc" }> = {}) => viewRows(M, { k: "fm", g: "", ag: "", sort: "finish", ...o });
  const ids = (v: ReturnType<typeof mv>) => v.map((x) => x.row.id);
  const BIG = {
    big: 21, contests: MAR.contests,
    rows: [MAR.rows[1]],
    stats: { fm: {
      n: 29002, g: { F: 9000, M: 20002, X: "many" }, nat: { SA: 20000, FR: 12, IL: 3, bad: 0 }, ag: { "M30-34": { n: 4000, win: 7800 }, "F30-34": { n: 1500, win: 9000 }, none: {} },
      ct: false, gt: true, p: true, b: true, legKs: ["km5", "km10", "KM21.1", "km30", "km40", "km42.2", "<x>"],
      legs: { km5: { n: 28990, avg: 1800, t: "14:10", by: "Zaid Alpha" }, km10: { n: 0 } }, win: { t: "2:10:00", n: "Zaid Alpha" }, avg: 16200,
      of: 30500, gof: { F: 9400, M: 21100, X: 3 },
    } },
  };
  const B = readDetail(BIG)!;
  const html = (d: RaceDetail, o: Partial<ComponentProps<typeof ResultsBoard>> = {}) => render(createElement(ResultsBoard, { rw: RR_WORDS.en, detail: d, rid: 21, ...o }));

  it("offers a sort for every column a contest's data has, and no other", () => {
    expect(boardSorts(D.contests[0], contestStats(D).get("oly"))).toEqual(["finish", "name", "bib", "g", "ag", "t", "swim", "bike", "run"]);
    // a team contest: no gender, age group or nationality
    expect(boardSorts(D.contests[1], contestStats(D).get("toly"))).toEqual(["finish", "name", "bib", "t", "swim", "bike", "run"]);
    // a run with a chip time, a pace and countries
    expect(boardSorts(R5.contests[0], contestStats(R5).get("5k"))).toEqual(["finish", "name", "bib", "g", "nat", "t", "ct", "p"]);
    // a marathon: the gun time beside a chip-time finish, and each kilometre mark
    expect(boardSorts(M.contests[0], contestStats(M).get("fm"))).toEqual(["finish", "name", "bib", "g", "ag", "nat", "t", "gt", "p", "km5", "km10", "km21.1"]);
    expect(boardSorts(B.contests[0], contestStats(B).get("fm"))).toEqual(["finish", "name", "bib", "g", "ag", "nat", "t", "gt", "p", "km5", "km10", "km21.1", "km30", "km40", "km42.2"]);
    expect(boardSorts(M.contests[0], undefined)).toEqual(["finish", "name", "t"]);
  });

  it("gives a row's value under each sort: seconds, a bib's number or text; null when it has none", () => {
    const [a1, a2, a3, a4] = M.rows;
    expect([sortValue(a1, "t"), sortValue(a1, "gt"), sortValue(a1, "p"), sortValue(a1, "km21.1"), sortValue(a1, "bib")]).toEqual([7800, 7805, 185, 2040, 12]);
    expect([sortValue(a2, "name"), sortValue(a3, "name"), sortValue(a3, "bib"), sortValue(a2, "g"), sortValue(a2, "ag"), sortValue(a2, "nat")]).toEqual(["elodie bravo", "omar charlie", 103, "F", "F30-34", "FR"]);
    for (const k of ["t", "gt", "ct", "p", "km5", "bib", "ag", "nat", "swim"]) expect(sortValue(a4, k), k).toBeNull();
    expect(sortValue(a3, "gt")).toBeNull();
    expect(sortValue(a2, "km21.1")).toBeNull();
  });

  it("sorts by any column, either way round, the rows without the value last both ways", () => {
    expect(ids(mv())).toEqual(["a1", "a2", "a3", "a4"]);
    // by place the other way round is the list reversed (as the database orders it)
    expect(ids(mv({ dir: "desc" }))).toEqual(["a4", "a3", "a2", "a1"]);
    expect(ids(mv({ sort: "name" }))).toEqual(["a4", "a2", "a3", "a1"]);
    expect(ids(mv({ sort: "name", dir: "desc" }))).toEqual(["a1", "a3", "a2", "a4"]);
    // a bib by its number; the row without one last, ascending and descending
    expect(ids(mv({ sort: "bib" }))).toEqual(["a2", "a1", "a3", "a4"]);
    expect(ids(mv({ sort: "bib", dir: "desc" }))).toEqual(["a3", "a1", "a2", "a4"]);
    expect(ids(mv({ sort: "t", dir: "desc" }))).toEqual(["a3", "a2", "a1", "a4"]);
    expect(ids(mv({ sort: "gt" }))).toEqual(["a1", "a2", "a3", "a4"]);
    expect(ids(mv({ sort: "gt", dir: "desc" }))).toEqual(["a2", "a1", "a3", "a4"]);
    expect(ids(mv({ sort: "p", dir: "desc" }))).toEqual(["a3", "a2", "a1", "a4"]);
    expect(ids(mv({ sort: "km10" }))).toEqual(["a1", "a2", "a3", "a4"]);
    expect(ids(mv({ sort: "km10", dir: "desc" }))).toEqual(["a2", "a1", "a3", "a4"]);
    expect(ids(mv({ sort: "km21.1", dir: "desc" }))).toEqual(["a1", "a2", "a3", "a4"]);
    // text: the age group, the gender, the country (IL is never read, so that row has none)
    expect(ids(mv({ sort: "ag" }))).toEqual(["a2", "a1", "a3", "a4"]);
    expect(ids(mv({ sort: "ag", dir: "desc" }))).toEqual(["a1", "a3", "a2", "a4"]);
    expect(ids(mv({ sort: "g" }))).toEqual(["a2", "a4", "a1", "a3"]);
    expect(ids(mv({ sort: "nat" }))).toEqual(["a3", "a2", "a1", "a4"]);
    expect(ids(mv({ sort: "nat", dir: "desc" }))).toEqual(["a1", "a2", "a3", "a4"]);
    // filters narrow it first
    expect(ids(mv({ g: "M", sort: "t", dir: "desc" }))).toEqual(["a3", "a1"]);
    expect(ids(mv({ nat: "FR" }))).toEqual(["a2"]);
    expect(sortTime(M.rows[0], "t")).toBe("2:10:00");
    expect(sortTime(M.rows[0], "gt")).toBe("2:10:05");
    expect(sortTime(M.rows[0], "km10")).toBe("15:00");
  });

  it("shows the place the view means", () => {
    const v = (o: Partial<BoardView>): BoardView => ({ k: "oly", g: "", ag: "", sort: "finish", ...o });
    const jack = D.rows[1], giulia = D.rows[3];
    // by place: the contest's, the gender's, the age group's; a country's is the list's count
    expect(placeAt(v({}), giulia, 4, 6)).toBe(9);
    expect(placeAt(v({ g: "F" }), giulia, 0, 2)).toBe(1);
    expect(placeAt(v({ ag: "F16-44" }), giulia, 0, 1)).toBe(1);
    expect(placeAt(v({ nat: "SA" }), giulia, 2, 5)).toBe(3);
    expect(placeAt(v({ nat: "SA", dir: "desc" }), giulia, 2, 5)).toBe(3);
    expect(placeAt(v({ nat: "SA", dir: "desc" }), giulia, 0, 5)).toBe(5);
    expect(placeAt(v({ g: "F" }), { ...giulia, gr: null }, 1, 2)).toBe(2);
    expect(placeAt(v({}), { ...giulia, r: null }, 5, 6)).toBeNull();
    // by a leg: the place on it; the list's count once filtered or turned round
    expect(placeAt(v({ sort: "swim" }), jack, 1, 6)).toBe(3);
    expect(placeAt(v({ sort: "swim", g: "M" }), jack, 1, 4)).toBe(2);
    expect(placeAt(v({ sort: "swim", dir: "desc" }), jack, 4, 6)).toBe(2);
    // by a time or the pace: the list's count
    for (const sort of ["t", "ct", "gt", "p"]) expect(placeAt(v({ sort }), giulia, 3, 6), sort).toBe(4);
    expect(placeAt(v({ sort: "t", dir: "desc" }), giulia, 0, 6)).toBe(6);
    // by a name, a bib, a gender, an age group or a country: the runner's own place
    for (const sort of ["name", "bib", "g", "ag", "nat"]) expect(placeAt(v({ sort }), giulia, 0, 6), sort).toBe(9);
    // a kilometre mark's place is the race's place at that point: the list's count
    expect(placeAt({ k: "fm", g: "", ag: "", sort: "km5" }, M.rows[1], 1, 3)).toBe(2);
    expect(mv({ sort: "km5" }).map((x) => x.place)).toEqual([1, 2, 3, null]); // the last did not finish: no mark, no place
    expect(oly({ sort: "swim" }).map((x) => x.place)).toEqual([1, 3, 10, 17, 21, 23]);
  });

  it("names a kilometre mark, colours aside, and never calls one the strongest leg", () => {
    expect([kmMark("km3.4"), kmMark("km21.1"), kmMark("km10"), kmMark("km"), kmMark("kmx"), kmMark("s1"), kmMark("km1.")]).toEqual(["3.4", "21.1", "10", "", "", "", ""]);
    expect(legName("km21.1", T.en)).toBe("21.1 km");
    expect(legName("km10", T.ar)).toBe("10 كم");
    expect(legName("km3.4", serverLocalize(T, "fr"))).toBe("3.4 km");
    expect(legName("kmx", T.en)).toBe("Kmx");
    // the first row's legs: three marks with places 3, 1, 2 - none is "strongest"
    expect(M.rows[0].legs.map((l) => [l.k, l.place, l.cum])).toEqual([["km5", 3, "15:00"], ["km10", 1, "30:00"], ["km21.1", 2, "1:04:00"]]);
    expect(strongestLeg(M.rows[0])).toBe("");
    expect(strongestLeg(D.rows[1])).toBe("run");
  });

  it("reads a leg's time at its end, up to 16 legs a row, and a big run's own facts", () => {
    expect(M.rows[0]).toMatchObject({ sp: "19.5 km/h", h1: "1:04:00", h2: "1:06:00", st: "06:25:43", ft: "08:35:43", gt: "2:10:05" });
    expect(M.rows[1]).toMatchObject({ sp: "", h1: "", h2: "", st: "", ft: "" });
    expect(D.rows[0].legs[0].cum).toBe("");
    const many = readDetail({ contests: [{ k: "a", name: "A", legs: Array.from({ length: 20 }, (_, i) => `km${i + 1}`) }], rows: [{ k: "a", n: "X Y", st: "soon", ft: "25:99:99x", legs: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`km${i + 1}`, ["5:00"]])) }] })!;
    expect(many.rows[0].legs).toHaveLength(16);
    expect(many.contests[0].legs).toHaveLength(16);
    expect(many.rows[0]).toMatchObject({ st: "", ft: "" });
  });

  it("reads a big race: its numbers as the database counted them, every value checked, and only the viewer's rows", () => {
    expect(B.big).toBe(true);
    expect(B.rows.map((r) => r.id)).toEqual(["a2"]);
    const st = contestStats(B).get("fm")!;
    expect(st).toMatchObject({ n: 29002, g: { F: 9000, M: 20002 }, ag: { "M30-34": 4000, "F30-34": 1500 }, agFirst: { "M30-34": 7800, "F30-34": 9000 }, nats: { SA: 20000, FR: 12 }, ct: false, gt: true, p: true, b: true, first: 7800, avg: 16200 });
    expect(Object.keys(st.g)).toEqual(["F", "M"]);
    expect(Object.keys(st.nats)).toEqual(["SA", "FR"]); // never IL
    expect(Object.keys(st.ag)).toEqual(["M30-34", "F30-34"]);
    expect(st.legKs).toEqual(["km5", "km10", "km21.1", "km30", "km40", "km42.2"]);
    expect(st.legs).toEqual({ km5: { n: 28990, avg: 1800, best: { name: "Zaid Alpha", time: "14:10" } } });
    expect(st.win).toEqual({ t: "2:10:00", n: "Zaid Alpha" });
    // the organiser's own field is read as given, never shown (no head counts for customers)
    expect(st).toMatchObject({ of: 30500, gof: { F: 9400, M: 21100 } });
    // nothing usable: every contest still has its (empty) numbers
    expect(readBigStats(null, [{ k: "fm" }]).fm).toMatchObject({ n: 0, g: {}, ag: {}, nats: {}, legKs: [], legs: {}, win: null, first: null, avg: null, ct: false, gt: false, p: false, b: false });
    expect(readBigStats({ fm: { n: "12", win: { t: "", n: "x" }, legKs: "km5" } }, [{ k: "fm" }]).fm).toMatchObject({ n: 12, win: null, legKs: [] });
    // a big post with no row of the viewer's is still a board; a small one without rows is none
    expect(readDetail({ big: 21, contests: MAR.contests, rows: [], stats: BIG.stats })?.rows).toEqual([]);
    expect(readDetail({ contests: MAR.contests, rows: [] })).toBeNull();
    expect(M.big).toBeUndefined();
  });

  it("folds the account's name as the database does, and only a name of two words or more is asked for", () => {
    expect(fsKey("Sara Al-Zahrani")).toBe("al sara zahrani");
    expect(fsKey("  ÉLODIE   bravo ")).toBe("bravo elodie");
    expect(fsKey("Sara")).toBe("");
    expect(fsKey("")).toBe("");
  });

  it("reads what the board posts and what the database answers, and joins a page's rows to the board's own", () => {
    expect(rowsAsk({ rid: 21, k: "fm", g: "f", ag: "F30-34", nat: "fr", sort: "KM21.1", dir: "desc", off: 100 })).toEqual({ rid: 21, p: { k: "fm", g: "F", ag: "F30-34", nat: "FR", sort: "km21.1", dir: "desc", off: 100, lim: 100 } });
    expect(rowsAsk({ rid: "21", k: "fm" })).toEqual({ rid: 21, p: { k: "fm", g: "", ag: "", nat: "", sort: "finish", dir: "asc", off: 0, lim: 100 } });
    expect(rowsAsk({ rid: 21, q: "  zaid alpha ", off: 0 })).toEqual({ rid: 21, p: { q: "zaid alpha", off: 0, lim: 100 } });
    // a race number in any digits goes in Latin: result_rows compares it with the bib as it is kept
    for (const q of ["٥٧", "۵۷", " ५७ ", "৫৭"]) expect(rowsAsk({ rid: 21, q }), q).toEqual({ rid: 21, p: { q: "57", off: 0, lim: 100 } });
    expect(rowsAsk({ rid: 21, ids: ["a1", "a1", "a b", 7] })).toEqual({ rid: 21, p: { ids: ["a1"] } });
    for (const bad of [null, {}, { k: "fm" }, { rid: 21 }, { rid: 21, k: "f m" }, { rid: 21, k: "fm", g: "X" }, { rid: 21, k: "fm", dir: "up" }, { rid: 21, k: "fm", sort: "a b" },
      { rid: 21, k: "fm", nat: "IL" }, { rid: 21, k: "fm", nat: "Saudi" }, { rid: 21, k: "fm", off: -1 }, { rid: 21, k: "fm", off: "x" }, { rid: 21, q: "  " }, { rid: 21, ids: [] }]) expect(rowsAsk(bad), JSON.stringify(bad)).toBeNull();
    expect(readRowsPage({ ok: true, total: 29002, off: 0, rows: [{ id: "a1" }] })).toEqual({ ok: true, total: 29002, rows: [{ id: "a1" }] });
    for (const e of ["signin", "gone", "members", "contest"]) expect(readRowsPage({ ok: false, error: e })).toEqual({ ok: false, error: e });
    expect(readRowsPage({ ok: true })).toEqual({ ok: false, error: "generic" });
    expect(readRowsPage(null)).toEqual({ ok: false, error: "generic" });
    expect(cleanRows([{ id: "a4", nat: "il" }, { id: "a1", nat: "SA" }, null])).toEqual([{ id: "a4", nat: "" }, { id: "a1", nat: "SA" }, null]);
    // a row already on the board is the same object; a new one takes the next number; a row of no contest or no name is dropped
    const m = mergeRows(B.rows, B.contests, [MAR.rows[0], MAR.rows[1], { id: "zz", k: "nope", n: "No Contest" }, { id: "a9", k: "fm", n: " " }, null]);
    expect(m.got.map((r) => [r.id, r.i])).toEqual([["a1", 1], ["a2", 0]]);
    expect(m.got[1]).toBe(B.rows[0]);
    expect(m.rows.map((r) => r.id)).toEqual(["a2", "a1"]);
    expect(B.rows).toHaveLength(1);
    const same = mergeRows(m.rows, B.contests, [MAR.rows[0]]);
    expect(same.rows).toBe(m.rows);
    expect(same.got[0]).toBe(m.rows[1]);
  });

  it("asks the database for the rows of the account's name with the session, on the server only", async () => {
    const f = rpc(() => json({ ok: true, total: 2, off: 0, rows: [MAR.rows[1], { id: "x", k: "fm", n: "Bravo Elodie", nat: "IL" }] }));
    vi.stubGlobal("fetch", f);
    expect(await readNameRows(21, { id: "c1", token: TOK }, "Élodie Bravo")).toEqual([MAR.rows[1], { id: "x", k: "fm", n: "Bravo Elodie", nat: "" }]);
    expect(callsOf(f)).toEqual([{ fn: "result_rows", args: { p_rid: 21, p_id: "c1", p_token: TOK, p: { fs: "bravo elodie" } } }]);
    f.mockClear();
    expect(await readNameRows(21, { id: "c1", token: TOK }, "Sara")).toEqual([]);
    expect(await readNameRows(21, null, "Sara Khalid")).toEqual([]);
    expect(f).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "gone" })));
    expect(await readNameRows(21, { id: "c1", token: TOK }, "Sara Khalid")).toEqual([]);
  });

  it("POST /api/account/results/rows: this site's pages only, signed in, and result_rows with the cookie's session - never the token back", async () => {
    const post = (body: unknown, o: { origin?: string; cookie?: string } = {}) =>
      new Request(`${SITE}/api/account/results/rows`, { method: "POST", headers: { origin: o.origin ?? SITE, "content-type": "application/json", ...(o.cookie === "" ? {} : { cookie: o.cookie ?? ACCT }) }, body: JSON.stringify(body) });
    const f = rpc(() => json({ ok: true, total: 29002, off: 100, rows: [MAR.rows[0], MAR.rows[3]] }));
    vi.stubGlobal("fetch", f);
    const res = await rowsPOST(post({ rid: 21, k: "fm", g: "M", sort: "km10", dir: "desc", off: 100 }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const text = await res.text();
    expect(text).not.toContain(TOK);
    expect(JSON.parse(text)).toEqual({ ok: true, total: 29002, rows: [MAR.rows[0], { ...MAR.rows[3], nat: "" }] });
    expect(callsOf(f)).toEqual([{ fn: "result_rows", args: { p_rid: 21, p_id: "c1", p_token: TOK, p: { k: "fm", g: "M", ag: "", nat: "", sort: "km10", dir: "desc", off: 100, lim: 100 } } }]);
    f.mockClear();
    expect((await rowsPOST(post({ rid: 21, k: "fm" }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await rowsPOST(post({ rid: 21, k: "fm" }, { cookie: "" }))).status).toBe(401);
    expect((await rowsPOST(post({ rid: 21 }))).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    // the database's refusals, and no answer
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "signin" })));
    expect((await rowsPOST(post({ rid: 21, q: "zaid" }))).status).toBe(401);
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "members" })));
    const no = await rowsPOST(post({ rid: 21, q: "zaid" }));
    expect([no.status, await no.json()]).toEqual([409, { ok: false, error: "members" }]);
    vi.stubGlobal("fetch", rpc(() => json({}, 503)));
    expect((await rowsPOST(post({ rid: 21, q: "zaid" }))).status).toBe(502);
  });

  it("draws one Filters button, closed, with the filters, Sort by and the Order inside; the search stays outside", () => {
    const h = html(D);
    expect(h).toMatch(/<button type="button" class="rs-fbtn" aria-expanded="false" aria-controls="[^"]+"><svg[^>]*aria-hidden="true"[^>]*>.*?<\/svg>Filters<\/button>/);
    expect(h).not.toContain('class="rs-fn"'); // no filter is on
    const panel = /<div id="([^"]+)" class="rs-fm" hidden="">(.*?)<\/div><\/div><p class="rs-count"/s.exec(h);
    expect(panel).not.toBeNull();
    expect(h).toContain(`aria-controls="${panel![1]}"`);
    const p = panel![2];
    // the gender pills, the age groups and the sorts with every column, the order: all inside the panel
    expect(p).toMatch(/role="group" aria-label="Gender"><button type="button" aria-pressed="true">All<\/button><button type="button" aria-pressed="false">Women<\/button><button type="button" aria-pressed="false">Men<\/button>/);
    expect(p).toContain('<option value="M45-55">M45-55</option>'); // no "(n)" after a group
    expect(p).toContain('<option value="M16-44">M16-44</option>');
    expect([...p.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].filter((m) => ["finish", "name", "bib", "g", "ag", "t", "swim", "bike", "run"].includes(m[1])).map((m) => m[2]))
      .toEqual(["Place", "Name", "Bib number", "Gender", "Age group", "Time", "Swim", "Bike", "Run"]);
    expect(p).toMatch(/role="group" aria-label="Order"><button type="button" aria-pressed="true">Ascending<\/button><button type="button" aria-pressed="false">Descending<\/button>/);
    expect(p).not.toContain("Clear filters");
    // nothing of them outside it, and the search box is not in it
    expect(h.replace(p, "")).not.toContain(">Women</button>");
    expect(h.replace(p, "")).not.toContain("<select");
    expect(p).not.toContain('type="search"');
    expect(h).toContain('type="search"');
    expect(h).not.toMatch(/[\u{1F300}-\u{1FAFF}☀-➿]/u);
  });

  it("makes each column's name a button that sorts, the sorted one with its arrow and aria-sort", () => {
    const h = html(D);
    const heads = [...h.matchAll(/<span role="columnheader"( aria-sort="(\w+)")?[^>]*>(?:<button type="button" class="rs-hb">)?([^<]*)(?:<span class="rs-ar" aria-hidden="true">([^<]*)<\/span>)?/g)].map((m) => [m[3], m[2] ?? "", m[4] ?? ""]);
    expect(heads).toEqual([["Place", "ascending", "↑"], ["Name", "", ""], ["Swim", "", ""], ["Bike", "", ""], ["Run", "", ""], ["Finish", "", ""], ["Behind first", "", ""]]);
    expect(h.match(/class="rs-hb"/g)).toHaveLength(6); // every column but the gap
    expect(h).toContain('role="table" aria-label="Sort by"');
  });

  it("draws a hundred rows at a time, with Show more", () => {
    const rows = Array.from({ length: 230 }, (_, i) => ({ id: `r${i + 1}`, k: "a", b: String(i + 1), n: `Runner ${i + 1}`, g: i % 2 ? "F" : "M", r: i + 1, t: `${30 + Math.floor(i / 60)}:${String(i % 60).padStart(2, "0")}` }));
    const big = readDetail({ contests: [{ k: "a", name: "A" }], rows })!;
    const h = html(big);
    expect(h.match(/class="rs-row"/g)).toHaveLength(100);
    expect(h).not.toContain("finishers");
    expect(h).toContain('<button type="button" class="rs-more">Show more</button>');
    // a row opened from My results that is past the first hundred leads the list
    const far = html(big, { want: "r150" });
    expect(far.match(/class="rs-row(?: open)?"/g)).toHaveLength(101);
    expect(far).toMatch(/<ul class="rs-rows"><li class="rs-row open">.*?<bdi>Runner 150<\/bdi>/s);
    expect(html(D)).not.toContain("rs-more");
  });

  it("keeps a race of more than five legs out of the columns and the numbers, and opens a runner on the new facts", () => {
    const six = { ...MAR, rows: MAR.rows.map((r, i) => (i ? r : { ...r, legs: { ...r.legs, km30: mat("30:00", 2, "1:34:00"), km40: mat("30:00", 1, "2:04:00"), "km42.2": mat("6:00", 1, "2:10:00") } })) };
    const S6 = readDetail(six)!;
    const h = html(S6, { want: "a1" });
    expect(contestStats(S6).get("fm")!.legKs).toHaveLength(6);
    expect(h).not.toContain("km · Fastest");
    expect(h).not.toContain("rs-c-leg");
    expect(h).toContain('<option value="km21.1">21.1 km</option>');
    // five legs or fewer: a column and a card each
    const few = html(M);
    expect(few).toContain("<span>21.1 km · Fastest</span>");
    expect(few.match(/class="rs-hb"/g)).toHaveLength(7); // place, name, three marks, pace, the finish
    // the opened row: the facts after the pace, and each mark's time at that point
    const facts = [...h.matchAll(/<dt>([^<]*)<\/dt><dd><bdi[^>]*>([^<]*)<\/bdi><\/dd>/g)].map((m) => [m[1], m[2]]);
    expect(facts.slice(facts.findIndex((x) => x[0] === "Pace"))).toEqual([["Pace", "3:05 min/km"], ["Speed", "19.5 km/h"], ["First half", "1:04:00"], ["Second half", "1:06:00"], ["Started at", "06:25:43"], ["Finished at", "08:35:43"], ["Nationality", "Saudi Arabia"]]);
    expect(h).toContain('Time at this point <bdi dir="ltr">1:04:00</bdi>');
    expect(h).not.toContain("Strongest leg");
    expect(h.match(/class="rs-leg"/g)).toHaveLength(6);
  });

  it("draws a big race from its numbers, never a count of people, Loading until the first page is here, the viewer's row leading", () => {
    const h = html(B, { links: [{ link: 5, row: "a2", legs: [], status: "linked" }], want: "a2" });
    expect(h).not.toContain("29002");
    expect(h).not.toContain("<span>Finishers</span>");
    expect(h).not.toContain("women ·");
    expect(h).toContain("<span>Fastest</span><strong dir=\"ltr\">2:10:00</strong><small><bdi>Zaid Alpha</bdi></small>");
    expect(h).toContain('<option value="M30-34">M30-34</option>');
    expect(h).toContain('<option value="FR">France</option>');
    expect(h).not.toContain("Israel");
    expect(h).toContain('<option value="km42.2">42.2 km</option>');
    expect(h).toContain('<p class="rs-note" role="status">Loading…</p>');
    expect(h).toContain(">Your result</p>");
    expect(h).toMatch(/<li class="rs-row open">.*?<bdi>Élodie Bravo<\/bdi>/s);
    // her places alone: never out of the organiser's own field, no Top N%
    expect(h).toContain('<dt>Overall</dt><dd><bdi dir="ltr">2</bdi></dd>');
    expect(h).toContain('<dt>Gender</dt><dd><bdi dir="ltr">1</bdi></dd>');
    expect(h).not.toContain("30500");
    expect(h).not.toContain("Top 1%");
    expect(h).not.toContain("rs-more");
  });

  it("says the new words in every language, Latin digits", () => {
    expect(T.ar).toMatchObject({ filters: "التصفية", asc: "تصاعدي", desc: "تنازلي", order: "الترتيب", clear: "مسح التصفية", more: "عرض المزيد", h1: "النصف الأول", h2: "النصف الثاني", speed: "السرعة", atMat: "الوقت عند هذه النقطة", loading: "جارٍ التحميل…" });
    expect(serverLocalize(T, "fr")).toMatchObject({ filters: "Filtres", asc: "Croissant", desc: "Décroissant", order: "Ordre", clear: "Effacer les filtres", more: "Afficher plus", h1: "Première moitié", h2: "Seconde moitié", atMat: "Temps à ce point" });
    expect(serverLocalize(T, "ms")).toMatchObject({ filters: "Penapis", more: "Tunjuk lagi", clear: "Kosongkan penapis" });
    const keys = ["filters", "asc", "desc", "order", "clear", "more", "h1", "h2", "atMat", "bibNo"] as const;
    for (const l of LOCALE_CODES) {
      const w = serverLocalize(T, l);
      if (l !== "en") for (const k of keys) expect(w[k], `${l} ${k}`).not.toBe(T.en[k]);
      expect(w.kmAt("21.1"), l).toMatch(/21\.1/);
      for (const k of keys) expect(w[k], `${l} ${k}`).not.toMatch(/[٠-٩۰-۹०-९০-৯]/);
    }
  });
});
