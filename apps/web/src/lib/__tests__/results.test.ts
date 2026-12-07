import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import {
  RESULTS_PATH, ageGroups, behindFirst, bodyOf, contestName, contestStats, eventOf, findMine, fold, gapText, legKeys, legShares,
  metaLine, nameKey, readCard, readDetail, readGet, readList, readPopup, readPost, refusalOf, resultDate, resultHref, resultIdParam,
  rowMatches, safeLink, safePhoto, searchRows, seenId, standingCols, timeSecs, titleOf, viewRows, type RaceDetail,
  average, behindAgeFirst, certUrl, clockText, strongestLeg, topPercent, vsAverage,
} from "../results";
import { accountName, readResult, readResults } from "../results-server";
import ResultsBoard from "../../components/results/ResultsBoard";
import { resetSiteContent } from "../site";
import { pageCacheKey } from "../page-cache";
import { COMMUNITY, NAV_LINKS } from "../links";
import proxy from "../../proxy";
import { GET as popupGET, POST as seenPOST } from "../../app/api/account/results/route";
import ResultView from "../../components/results/ResultView";
import { T } from "../../components/results/Results.text";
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
const rpc = (answer: (fn: string, body: Record<string, unknown>) => Response) => vi.fn(async (url: string, init?: RequestInit) => {
  const fn = String(url).split("/rpc/")[1] ?? "";
  return answer(fn, JSON.parse(String(init?.body ?? "{}")));
});
const callsOf = (f: ReturnType<typeof rpc>) => f.mock.calls.map(([url, init]) => ({ fn: String(url).split("/rpc/")[1], args: JSON.parse(String((init as RequestInit).body)) as Record<string, unknown> }));

const CARD = { id: 7, event: "Race Arabia", event_ar: "سباق العربية", title: "Race Arabia 2026", title_ar: "سباق العربية 2026", date: "2026-11-28", link: "https://racearabia.com/results", photo: true, sessions: ["s1"], rows: 3, members_only: false, published_at: "2026-11-30T10:00:00Z" };
const POST = { ...CARD, body: "Well done to everyone.\nSee you next year.", body_ar: "", standings: [{ p: "1", n: "Sara Ahmed Alzahrani", c: "Women", t: "1:02:03" }, { p: "2", n: "Omar Khalid", c: "", t: "1:05:10" }, { p: "", n: "", c: "x", t: "" }], photo_url: PNG };

describe("the posts as the database answers them", () => {
  it("reads a card; anything it cannot use is left out", () => {
    expect(readCard(CARD)).toEqual({ id: 7, event: "Race Arabia", eventAr: "سباق العربية", title: "Race Arabia 2026", titleAr: "سباق العربية 2026", date: "2026-11-28", link: "https://racearabia.com/results", photo: true, membersOnly: false, publishedAt: "2026-11-30T10:00:00Z", detailed: false });
    expect(readCard({ ...CARD, detailed: true })?.detailed).toBe(true);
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
    expect(readPopup({ ok: true, item: null, sessions: {}, latest: CARD })).toEqual({ item: null });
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
  });
  it("has the booking app's Arabic, and every language's own words", () => {
    expect(T.ar).toMatchObject({ title: "النتائج", all: "كل النتائج", full: "النتائج الكاملة", place: "المركز", name: "الاسم", cat: "الفئة", time: "الوقت", close: "إغلاق", empty: "لا توجد نتائج منشورة بعد" });
    expect(serverLocalize(T, "fr").all).toBe("Tous les résultats");
    expect(serverLocalize(T, "de").title).toBe("Ergebnisse");
  });
  it("is on the header under Community", () => {
    expect(NAV_LINKS.find((l) => l.key === "results")).toMatchObject({ href: RESULTS_PATH, en: "Results", ar: "النتائج" });
    expect(COMMUNITY.pages).toContain("results");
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

  it("reads the list for everyone, and with the account's session the members' too; a session the database refuses reads as everyone's", async () => {
    const f = rpc((fn, b) => (b.p_token ? json({ ok: false, error: "signin" }) : json({ ok: true, items: [CARD] })));
    vi.stubGlobal("fetch", f);
    expect((await readResults({ id: "c1", token: TOK }))?.map((c) => c.id)).toEqual([7]);
    expect(callsOf(f)).toEqual([
      { fn: "results_list", args: { p_id: "c1", p_token: TOK, p_limit: 50 } },
      { fn: "results_list", args: { p_id: null, p_token: null, p_limit: 50 } },
    ]);
    vi.stubGlobal("fetch", rpc(() => json({ message: "boom" }, 500)));
    expect(await readResults(null)).toBeNull();
  });
  it("reads one post with the session (which marks it seen), or why there is none", async () => {
    const f = rpc(() => json({ ok: true, item: POST }));
    vi.stubGlobal("fetch", f);
    expect(await readResult(7, { id: "c1", token: TOK })).toMatchObject({ post: { id: 7 } });
    expect(callsOf(f)[0]).toEqual({ fn: "result_get", args: { p_rid: 7, p_id: "c1", p_token: TOK } });
    vi.stubGlobal("fetch", rpc(() => json({ ok: false, error: "members" })));
    expect(await readResult(7, null)).toEqual({ error: "members" });
    vi.stubGlobal("fetch", rpc(() => json({}, 503)));
    expect(await readResult(7, null)).toEqual({ error: "generic" });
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
    expect(callsOf(f)).toEqual([{ fn: "results_popup", args: { p_id: "c1", p_token: TOK } }]);
    vi.stubGlobal("fetch", rpc(() => json({ ok: true, item: null })));
    expect(await (await popupGET(get(ACCT))).json()).toEqual({ signedIn: true, item: null });
    vi.stubGlobal("fetch", rpc(() => json({ ok: true, item: { id: 8, title: "" } })));
    expect(await (await popupGET(get(ACCT))).json()).toEqual({ signedIn: true, item: null });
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
    expect(D.contests[0]).toEqual({ k: "oly", name: "Individual Olympic", nameAr: "أولمبي فردي", team: false, link: "https://my.raceresult.com/437828/results#3_A20A27", legs: [], cert: null });
    expect(D.rows).toHaveLength(8);
    expect(D.rows.map((r) => r.i)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(D.rows[0]).toMatchObject({ k: "oly", b: "57", n: "Feher Moussa", ag: "M16-44", g: "M", r: 1, gr: 1, ar: 1, t: "1:58:16", secs: 7096 });
    expect(D.rows[0].legs).toEqual([
      { k: "swim", time: "23:18", secs: 1398, pace: "1:27 min/100m", place: 1, agPlace: 1 },
      { k: "bike", time: "1:01:36", secs: 3696, pace: "38.9 km/h", place: 1, agPlace: 1 },
      { k: "run", time: "33:22", secs: 2002, pace: "3:23 min/km", place: 1, agPlace: 1 },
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
    expect(d.contests).toEqual([{ k: "ok", name: "OK", nameAr: "", team: false, link: null, legs: [], cert: null }]);
    expect(d.rows[0]).toMatchObject({ b: "7", n: "Lina <b>", g: "F", r: 3, gr: null, ar: null, t: "soon", secs: null });
    expect(d.rows[0].legs).toEqual([{ k: "bike", time: "1:00", secs: 60, pace: "", place: null, agPlace: 2 }]);
  });
  it("reads race times and says gaps", () => {
    expect(timeSecs("1:58:16")).toBe(7096);
    expect(timeSecs("23:18")).toBe(1398);
    expect(timeSecs("0:59.4")).toBe(59);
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
    expect(oly({ sort: "run", g: "F" }).map((x) => [x.row.b, x.place])).toEqual([["51", 11], ["65", 20]]);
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
  const html = (d: RaceDetail, mine: number[] = []) => render(createElement(ResultsBoard, { detail: d, mine }));
  it("has the search, the contests as tabs, the filters and the sort, the count, the podium and every finisher of the first contest", () => {
    const h = html(D);
    expect(h).toContain('type="search"');
    expect(h).toContain('placeholder="Search by name or bib"');
    expect(h).toContain('role="tablist"');
    expect(h.match(/role="tab"/g)).toHaveLength(2);
    expect(h).toMatch(/aria-selected="true"[^>]*>Individual Olympic</);
    expect(h).toContain(">Women</button>");
    expect(h).toContain('<option value="M45-55">M45-55</option>');
    for (const s of ["Finish", "Swim", "Bike", "Run"]) expect(h).toContain(`>${s}</button>`);
    expect(h).toContain(">6 finishers</p>");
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
    expect(h).toContain(">Your result</span>");
    expect(h).toMatch(/rs-mine-place" dir="ltr">9</);
    expect(h).toContain("<bdi>Giulia Bennici</bdi>");
  });
  it("draws a single team contest without tabs or filters", () => {
    const team = readDetail({ ...DETAIL, contests: [DETAIL.contests[1]] })!;
    const h = html(team);
    expect(h).not.toContain('role="tablist"');
    expect(h).not.toContain(">Women</button>");
    expect(h).not.toContain("<select");
    expect(h).toContain(">2 finishers</p>");
    expect(w.finishers(2)).toBe("2 finishers");
  });
  it("has every language's words for the board", () => {
    expect(T.ar).toMatchObject({ find: "ابحث عن نتيجتك", yours: "نتيجتك", swim: "سباحة" });
    expect(serverLocalize(T, "fr").bib("57")).toBe("Dossard 57");
    expect(serverLocalize(T, "ru").finishers(12)).toBe("Финишировали: 12");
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
    expect(st.legs.swim).toMatchObject({ n: 3, avg: 600, best: { time: "8:00", secs: 480 } });
    expect(st.legs.swim.best.row.n).toBe("Bo Li");
    expect(st.legs.bike.best.row.n).toBe("Ana Ruiz");
    expect(average([])).toBeNull();
    expect(average([1, 2])).toBe(2);
  });
  it("tells a finisher's Top N%, the gaps, the finish and each leg against the average, and the strongest leg", () => {
    expect(topPercent(1, 3)).toBe(34);
    expect(topPercent(3, 3)).toBe(100);
    expect(topPercent(1, 1000)).toBe(1);
    expect(topPercent(null, 3)).toBe(0);
    expect(topPercent(1, 1)).toBe(0);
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
    expect(strongestLeg(FULL.rows[2])).toBe(""); // 2, 3, 2: two legs share the best
    expect(strongestLeg({ ...FULL.rows[2], legs: FULL.rows[2].legs.slice(0, 1) })).toBe(""); // one leg with a place
  });
});
