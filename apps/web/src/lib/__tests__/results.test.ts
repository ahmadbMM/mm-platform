import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import {
  RESULTS_PATH, bodyOf, eventOf, metaLine, readCard, readGet, readList, readPopup, readPost, refusalOf, resultDate, resultHref,
  resultIdParam, safeLink, safePhoto, seenId, standingCols, titleOf,
} from "../results";
import { readResult, readResults } from "../results-server";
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
    expect(readCard(CARD)).toEqual({ id: 7, event: "Race Arabia", eventAr: "سباق العربية", title: "Race Arabia 2026", titleAr: "سباق العربية 2026", date: "2026-11-28", link: "https://racearabia.com/results", photo: true, membersOnly: false, publishedAt: "2026-11-30T10:00:00Z" });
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
