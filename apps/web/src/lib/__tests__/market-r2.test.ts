import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as savedGet, POST as savedPost } from "../../app/api/market/saved/route";
import { GET as searchesGet, POST as searchesPost } from "../../app/api/market/searches/route";
import { POST as seenPost } from "../../app/api/market/searches/seen/route";
import { POST as deletePost } from "../../app/api/market/searches/delete/route";
import { POST as offerPost } from "../../app/api/market/offer/route";
import { POST as answerPost } from "../../app/api/market/offer/answer/route";
import { POST as checkPost } from "../../app/api/market/check/route";
import { POST as statePost } from "../../app/api/market/listing/state/route";
import { T } from "../../components/market/Market.text";
import { MK_ERRORS, mkCheckPrice, mkErrorKey, mkSettings, type MkMessage } from "../market/core";
import { canBookCheck, checkDate, checkItems, checkOpen, sellerSignals } from "../market/r2";
import { mkSearchCount, mkSearchesNew } from "../market/server";
import { W1_NONE, w1Ago, w1FiltersOfQuery, w1Href, w1SearchLabel, w1SearchQuery, w1Visible, w1WithoutCity, type W1Filters } from "../market/w1";
import { w1BrowseSizes, w1ChartOf, w1FitSizes, w1Fits, w1Height, w1SizeKey } from "../market/w1-fit";
import { canAnswerOffer, isOffer, offerAmount, offerAnswerBody, offerBody, offerHoursLeft, offerStatus } from "../market/w3";
import { resetSiteContent } from "../site";

// The Marketplace's round 2 (owner's picks 2026-12-01): "Fits my height", saved listings and searches, offers, the
// workshop check, the seller card, MicroMobility's own listings kept off, and the new routes. Nothing is read or
// written anywhere: every database call is a stub.

const NOW = Date.parse("2026-12-01T09:00:00+03:00");
const f = (patch: Partial<W1Filters> = {}): W1Filters => ({ ...W1_NONE, ...patch });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const SESSION = "c1~" + "a".repeat(32);
const WHO = { p_id: "c1", p_token: "a".repeat(32) };
const SITE = "https://micromobility.sa";
const post = (path: string, body: unknown, o: { cookie?: string | null } = {}) =>
  new Request(`${SITE}${path}`, {
    method: "POST",
    headers: { origin: SITE, ...(o.cookie === null ? {} : { cookie: o.cookie ?? `mm_acct=${SESSION}` }), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const get = (path: string, cookie: string | null = `mm_acct=${SESSION}`) => new Request(`${SITE}${path}`, { headers: cookie ? { cookie } : {} });

describe("Fits my height (K15)", () => {
  it("reads a height of 100 to 250 cm, in any digits", () => {
    expect([w1Height("175"), w1Height("١٧٥"), w1Height(250), w1Height("99"), w1Height("251"), w1Height("17a"), w1Height("")]).toEqual([175, 175, 250, null, null, null, null]);
  });
  it("uses the owner's chart by bike type: Road for road, gravel and TT, Hybrid for mountain, city and e-bikes", () => {
    expect(["cycling-bike-road", "cycling-bike-gravel", "cycling-bike-tt"].map(w1ChartOf)).toEqual(["road", "road", "road"]);
    expect(["cycling-bike-mountain", "cycling-bike-city", "cycling-bike-electric"].map(w1ChartOf)).toEqual(["hybrid", "hybrid", "hybrid"]);
    expect(["cycling-bike-kids", "cycling-bike-bmx", "cycling-helmets", null].map(w1ChartOf)).toEqual([null, null, null, null]);
    expect(w1FitSizes(175, "road")).toEqual(["m", "54", "55", "56"]);
    expect(w1FitSizes(175, "hybrid")).toEqual(["m", "17", "18"]);
    expect(w1FitSizes(190, "hybrid")[0]).toBe("l");
    expect(w1FitSizes(140, "road")).toEqual([]); // a kids' height has no frame size
  });
  it("sends both charts' sizes, ten at most, and marks a listing in the size", () => {
    expect(w1BrowseSizes(175)).toEqual(["m", "54", "55", "56", "17", "18"]);
    expect(w1BrowseSizes(182, "road")).toEqual(w1FitSizes(182, "road"));
    expect(w1BrowseSizes(182, "hybrid")).toEqual(w1FitSizes(182, "hybrid"));
    for (let h = 145; h <= 250; h++) expect(w1BrowseSizes(h).length).toBeLessThanOrEqual(10);
    expect(w1SizeKey(" 54 cm")).toBe("54");
    expect(w1SizeKey('17"')).toBe("17");
    expect(w1Fits(175, "cycling-bike-road", "54cm")).toBe(true);
    expect(w1Fits(175, "cycling-bike-road", "L")).toBe(false);
    expect(w1Fits(175, "cycling-bike-mountain", "M")).toBe(true);
    expect(w1Fits(null, "cycling-bike-road", "54")).toBe(false);
    expect(w1Fits(175, "cycling-helmets", "M")).toBe(false);
  });
});

describe("the browse page, round 2", () => {
  it("keeps MicroMobility's own listings off while staff do (G02)", () => {
    const items = [{ id: 1, seller_kind: "private" }, { id: 2, seller_kind: "company" }, { id: 3, seller_kind: "shop" }];
    expect(w1Visible(items, false).map((c) => c.id)).toEqual([1, 3]);
    expect(w1Visible(items, true).map((c) => c.id)).toEqual([1, 2, 3]);
    expect(mkSettings({}).companyOn).toBe(false);
    expect(mkSettings({ "marketplace.company_on": true }).companyOn).toBe(true);
  });
  it("says how long ago a listing went up in minutes, hours, days or weeks", () => {
    const at = (ms: number) => new Date(NOW - ms).toISOString();
    expect(w1Ago(at(30_000), NOW)).toEqual({ n: 1, unit: "m" });
    expect(w1Ago(at(2 * 3_600_000), NOW)).toEqual({ n: 2, unit: "h" });
    expect(w1Ago(at(2 * 86_400_000), NOW)).toEqual({ n: 2, unit: "d" });
    expect(w1Ago(at(21 * 86_400_000), NOW)).toEqual({ n: 3, unit: "w" });
    expect(w1Ago(null, NOW)).toBeNull();
  });
  it("turns a search into what a saved search keeps, and back into the same address", () => {
    const search = f({ sport: "cycling", city: "jeddah", max: 3000, q: "trek", ships: true, sort: "price_asc" });
    const q = w1SearchQuery(search);
    expect(q).toEqual({ sport: "cycling", city: "jeddah", price_max: 3000, q: "trek", ships: true });
    expect(w1Href("/marketplace", w1FiltersOfQuery(q))).toBe("/marketplace?q=trek&sport=cycling&city=jeddah&max=3000&ships=1");
    expect(w1FiltersOfQuery({ kind: "company" })).toEqual(W1_NONE);
    expect(w1FiltersOfQuery("junk")).toEqual(W1_NONE);
  });
  it("names a saved search by what it narrows", () => {
    const names = { cat: (s: string) => (s === "cycling" ? "Cycling" : null), city: (k: string) => (k === "jeddah" ? "Jeddah" : k), upTo: (a: string) => `up to SAR ${a}`, from: (a: string) => `from SAR ${a}`, all: "All listings" };
    expect(w1SearchLabel(f({ q: "trek", sport: "cycling", city: "jeddah", max: 3000 }), names)).toBe('"trek" · Cycling · Jeddah · up to SAR 3,000');
    expect(w1SearchLabel(f({ sport: "cycling", min: 2000, max: 5000 }), names)).toBe("Cycling · from SAR 2,000 · up to SAR 5,000");
    expect(w1SearchLabel(f({ min: 2000 }), names)).toBe("from SAR 2,000");
    expect(w1SearchLabel(W1_NONE, names)).toBe("All listings");
    expect(w1SearchLabel(f({ q: "x".repeat(90) }), names).length).toBeLessThanOrEqual(80);
  });
  it("shows the same search in other cities when one city has nothing (K20)", () => {
    expect(w1WithoutCity(f({ sport: "cycling", city: "jeddah", ships: true }))).toEqual(f({ sport: "cycling" }));
    expect(w1WithoutCity(f({ sport: "cycling" }))).toBeNull();
  });
});

describe("offers (K07)", () => {
  const offer = (patch: Partial<MkMessage> = {}): MkMessage => ({ id: 5, mine: false, body: "Offer SAR 2900", at: "2026-12-01T05:00:00Z", kind: "offer", amount: 2900, offer_status: "open", offer_expires: "2026-12-02T05:00:00Z", offer_mine: false, ...patch });
  it("reads an offer's state and the hours it has left", () => {
    expect(isOffer(offer())).toBe(true);
    expect(isOffer({ kind: "text" })).toBe(false);
    expect(offerStatus(offer(), NOW)).toBe("open");
    expect(offerStatus(offer({ offer_expires: "2026-12-01T05:00:00Z" }), NOW)).toBe("expired");
    expect(offerStatus(offer({ offer_status: "countered" }), NOW)).toBe("countered");
    expect(offerHoursLeft("2026-12-02T05:00:00Z", NOW)).toBe(23);
    expect(offerHoursLeft("2026-12-01T05:00:00Z", NOW)).toBeNull();
  });
  it("lets only the other side answer an open offer", () => {
    expect(canAnswerOffer(offer(), NOW)).toBe(true);
    expect(canAnswerOffer(offer({ offer_mine: true }), NOW)).toBe(false);
    expect(canAnswerOffer(offer({ offer_status: "declined" }), NOW)).toBe(false);
  });
  it("checks an amount and the two routes' bodies", () => {
    expect([offerAmount("2,900"), offerAmount("٢٩٠٠"), offerAmount("0"), offerAmount("500001"), offerAmount("2.5")]).toEqual([2900, 2900, null, null, null]);
    // read as the listing's price is: trailing zeros go, a decimal comma is never a thousands comma
    expect([offerAmount("1400.00"), offerAmount("1200,00"), offerAmount("1200,50"), offerAmount("1200,5"), offerAmount("500,000")]).toEqual([1400, 1200, null, null, 500000]);
    expect(offerBody({ listing: 7, amount: 2900 })).toEqual({ listing: 7, amount: 2900, nameMode: "none" });
    expect(offerBody({ listing: 7, amount: 2900, nameMode: "short" })).toEqual({ listing: 7, amount: 2900, nameMode: "short" });
    for (const b of [{ listing: "7", amount: 1 }, { listing: 7, amount: 0 }, { listing: 7, amount: 1, nameMode: "full" }]) expect(offerBody(b)).toBeNull();
    expect(offerAnswerBody({ message: 5, action: "accept" })).toEqual({ message: 5, action: "accept", amount: null });
    expect(offerAnswerBody({ message: 5, action: "counter", amount: 2700 })).toEqual({ message: 5, action: "counter", amount: 2700 });
    for (const b of [{ message: 5, action: "counter" }, { message: 5, action: "accept", amount: 3 }, { message: 5, action: "maybe" }]) expect(offerAnswerBody(b)).toBeNull();
  });
});

describe("the workshop check (B06) and the seller card (K09)", () => {
  it("reads the price staff set, and hides the button without one", () => {
    expect([mkCheckPrice(150), mkCheckPrice("150"), mkCheckPrice(null), mkCheckPrice(0), mkCheckPrice(1.5), mkCheckPrice("x")]).toEqual([150, 150, null, null, null, null]);
    expect(mkSettings({ "marketplace.check_price": 150 }).checkPrice).toBe(150);
    expect(mkSettings({}).checkPrice).toBeNull();
  });
  it("offers a check on a private seller's listing on sale with none open", () => {
    const l = { status: "live" as const, seller_kind: "private" as const, check: null };
    expect(canBookCheck(l, 150)).toBe(true);
    expect(canBookCheck(l, null)).toBe(false);
    expect(canBookCheck({ ...l, seller_kind: "shop" }, 150)).toBe(false);
    expect(canBookCheck({ ...l, status: "reserved" }, 150)).toBe(false);
    const c = { id: 1, status: "requested" as const, price: 150, preferred_date: "2026-12-03", booked_for: null };
    expect(canBookCheck({ ...l, check: c }, 150)).toBe(false);
    expect(canBookCheck({ ...l, check: { ...c, status: "done" } }, 150)).toBe(true);
    expect(checkOpen(c)).toBe(true);
  });
  it("takes a day from today to 60 days on, on Riyadh's calendar", () => {
    expect(checkDate("2026-12-01", NOW)).toBe("2026-12-01");
    expect(checkDate("2027-01-30", NOW)).toBe("2027-01-30");
    expect(checkDate("2027-01-31", NOW)).toBeNull();
    expect(checkDate("2026-11-30", NOW)).toBeNull();
    expect(checkDate("2026-02-30", NOW)).toBeNull();
    expect(checkDate("1/12/2026", NOW)).toBeNull();
  });
  it("draws a done check's list and the seller's signals, and nothing it was not given", () => {
    expect(checkItems([{ item: "Brakes", ok: true }, { item: " ", ok: true }, { ok: true }, "x", { item: "Tyres", ok: false }])).toEqual([{ item: "Brakes", ok: true }, { item: "Tyres", ok: false }]);
    expect(checkItems(null)).toEqual([]);
    expect(sellerSignals({ kind: "private", name: "sara A.", shop: null, since: "2025", sold: 4, reply_hours: 2.4 }, "sara A.")).toEqual({ initial: "S", since: "2025", replyHours: 2, sold: 4, cr: null });
    expect(sellerSignals({ kind: "private", name: null, shop: null, since: "last year", sold: 0, reply_hours: null }, "")).toEqual({ initial: "", since: null, replyHours: null, sold: null, cr: null });
    expect(sellerSignals({ kind: "shop", name: null, shop: null, cr_no: "4030123456" }, "Wheel House").cr).toBe("4030123456");
  });
  it("says every refusal the round 2 database can answer", () => {
    for (const d of ["bump", "saves", "searches", "checks"]) expect(T.en.errors[mkErrorKey("limit", d)], d).toBeTruthy();
    for (const e of MK_ERRORS) expect(T.ar.errors[mkErrorKey(e)], e).toBeTruthy();
    expect(Object.keys(T.ar.errors).sort()).toEqual(Object.keys(T.en.errors).sort());
  });
});

describe("the hearts' read (components/market/r2/store.ts)", () => {
  type Saved = { ready: boolean; signedIn: boolean; ids: ReadonlySet<number> };
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock("react"); vi.resetModules(); });
  /** A page of the Marketplace with one heart on it: what the heart knows, what it asked, the browser's `online`, and
   *  leaving the page. `answer` is what the site says to the next read (null: no connection). */
  async function page(first: Response | null) {
    const net = { answer: first, asked: 0 };
    const on = new Map<string, () => void>();
    let know: () => Saved = () => ({ ready: false, signedIn: false, ids: new Set() });
    let leave = () => {};
    vi.stubGlobal("window", { addEventListener: (n: string, f: () => void) => on.set(n, f), removeEventListener: (n: string) => on.delete(n) });
    vi.stubGlobal("fetch", async () => { net.asked++; if (!net.answer) throw new TypeError("Failed to fetch"); return net.answer.clone(); });
    vi.resetModules();
    vi.doMock("react", async (importOriginal) => ({
      ...(await importOriginal<typeof import("react")>()),
      useSyncExternalStore: (sub: (f: () => void) => () => void, now: () => Saved) => { know = now; leave = sub(() => {}); return now(); },
      useEffect: (run: () => void) => run(),
    }));
    const { useMkSaved: mount } = await import("../../components/market/r2/store");
    mount();
    await vi.advanceTimersByTimeAsync(0);
    return { net, on, know: () => know(), leave: () => leave(), later: (ms: number) => vi.advanceTimersByTimeAsync(ms) };
  }

  it("is asked again by itself after one that failed, so a visitor with no account gets the way to sign in", async () => {
    const p = await page(null);
    expect([p.net.asked, p.know().ready]).toEqual([1, false]); // a failed read says nothing about the account (stg6-1)
    await p.later(2_999);
    expect(p.net.asked).toBe(1);
    p.net.answer = json({ ok: false, error: "busy" }, 429);
    await p.later(1);
    expect([p.net.asked, p.know().ready]).toEqual([2, false]);
    p.net.answer = json({ ok: true, signedIn: false, ids: [], items: [] });
    await p.later(6_000);
    expect([p.net.asked, p.know().ready, p.know().signedIn]).toEqual([3, true, false]);
    await p.later(600_000);
    expect(p.net.asked).toBe(3); // answered: no more
  });
  it("is asked five times more at most, then at once when the connection is back, its tries counted afresh", async () => {
    const p = await page(null);
    await p.later(600_000);
    expect([p.net.asked, p.know().ready]).toEqual([6, false]);
    p.on.get("online")!();
    await p.later(0);
    expect(p.net.asked).toBe(7); // said to be back a moment too early: tried again, not given up on
    p.net.answer = json({ ok: true, signedIn: true, ids: [3] });
    await p.later(3_000);
    expect([p.net.asked, p.know().ready, p.know().signedIn, p.know().ids.has(3)]).toEqual([8, true, true, true]);
    p.on.get("online")!();
    await p.later(600_000);
    expect(p.net.asked).toBe(8); // known: the connection coming back asks nothing
  });
  it("is left alone once no heart is on the page", async () => {
    const p = await page(null);
    p.leave();
    expect(p.on.size).toBe(0);
    await p.later(600_000);
    expect(p.net.asked).toBe(1);
  });
});

describe("the round 2 routes", () => {
  let calls: { fn: string; args: Record<string, unknown> }[] = [];
  let answer: (fn: string, args: Record<string, unknown>) => Response = () => json({});
  let content: { key: string; value: unknown }[] = [];
  beforeEach(() => {
    calls = [];
    content = [];
    resetSiteContent();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes("/rest/v1/site_content")) return json(content);
      if (u.includes("/rest/v1/market_categories")) return json([]);
      const fn = u.split("/rpc/")[1] ?? "";
      const args = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      calls.push({ fn, args });
      return answer(fn, args);
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); resetSiteContent(); });
  const body = async (r: Response) => (await r.json()) as Record<string, unknown>;

  it("read the hearts: a visitor with no database call, an account by its cookie", async () => {
    expect(await body(await savedGet(get("/api/market/saved?ids=1", null)))).toEqual({ ok: true, signedIn: false, ids: [], items: [] });
    expect(calls).toEqual([]);
    answer = () => json({ items: [{ id: 3 }], ids: [3, 4] });
    expect(await body(await savedGet(get("/api/market/saved?ids=1")))).toEqual({ ok: true, signedIn: true, ids: [3, 4] });
    expect(await body(await savedGet(get("/api/market/saved")))).toEqual({ ok: true, signedIn: true, ids: [3, 4], items: [{ id: 3 }] });
    expect(calls[0]).toEqual({ fn: "market_saved", args: WHO });
  });
  it("turn a heart on or off, and refuse anything else before the database", async () => {
    answer = () => json({ saved: true });
    expect(await body(await savedPost(post("/api/market/saved", { listing: 12, on: true, p_id: "x" })))).toEqual({ ok: true, saved: true });
    expect(calls[0]).toEqual({ fn: "market_save", args: { ...WHO, p_listing: 12, p_on: true } });
    for (const b of [{ listing: 12 }, { listing: "12", on: true }, { listing: 0, on: false }]) expect((await savedPost(post("/api/market/saved", b))).status).toBe(400);
    expect((await savedPost(post("/api/market/saved", { listing: 12, on: true }, { cookie: null }))).status).toBe(401);
    answer = () => json({ code: "P0001", message: "MKT_OWN" }, 400);
    expect(await body(await savedPost(post("/api/market/saved", { listing: 12, on: true })))).toEqual({ ok: false, error: "own" });
  });
  it("save a search as the browse query its filters ask for, never as sent", async () => {
    answer = () => json({ search: { id: 9, label: "Cycling", query: {}, new_count: 0 } });
    const r = await searchesPost(post("/api/market/searches", { filters: { sport: "cycling", city: "jeddah", sort: "price_asc", seller: "company", evil: 1 }, label: "  Cycling · Jeddah " }));
    expect((await body(r)).ok).toBe(true);
    expect(calls[0]).toEqual({ fn: "market_search_save", args: { ...WHO, p: { sport: "cycling", city: "jeddah" }, p_label: "Cycling · Jeddah" } });
    expect((await searchesPost(post("/api/market/searches", { filters: [], label: "x" }))).status).toBe(400);
    expect((await searchesPost(post("/api/market/searches", { filters: {}, label: "" }))).status).toBe(400);
    answer = () => json({ code: "P0001", message: "MKT_LIMIT: searches" }, 400);
    expect(await body(await searchesPost(post("/api/market/searches", { filters: {}, label: "All" })))).toEqual({ ok: false, error: "limit", detail: "searches" });
  });
  it("list, open and delete saved searches, and add up their new listings for the account's dot", async () => {
    answer = () => json({ items: [{ id: 1, label: "a", query: {}, new_count: 3 }, { id: 2, label: "b", query: {}, new_count: 0 }] });
    expect((await body(await searchesGet(get("/api/market/searches")))).items).toHaveLength(2);
    expect(await mkSearchesNew({ id: "c1", token: "a".repeat(32) })).toBe(3);
    answer = () => json(null);
    expect(await body(await seenPost(post("/api/market/searches/seen", { id: 1 })))).toEqual({ ok: true });
    expect(await body(await deletePost(post("/api/market/searches/delete", { id: 2 })))).toEqual({ ok: true });
    expect(calls.slice(-2)).toEqual([{ fn: "market_search_seen", args: { ...WHO, p_search: 1 } }, { fn: "market_search_delete", args: { ...WHO, p_search: 2 } }]);
    expect((await seenPost(post("/api/market/searches/seen", { id: "1" }))).status).toBe(400);
    answer = () => json({ code: "P0001", message: "MKT_BUSY" }, 400);
    expect(await mkSearchesNew({ id: "c1", token: "a".repeat(32) })).toBe(0);
  });
  it("make and answer an offer with the contract's arguments only", async () => {
    answer = () => json({ thread_id: 4, message: { id: 8 } });
    expect(await body(await offerPost(post("/api/market/offer", { listing: 12, amount: 2900, nameMode: "short" })))).toEqual({ ok: true, thread_id: 4, message: { id: 8 } });
    expect(calls[0]).toEqual({ fn: "market_offer_make", args: { ...WHO, p_listing: 12, p_amount: 2900, p_name_mode: "short" } });
    answer = () => json({ message: { id: 9 } });
    await answerPost(post("/api/market/offer/answer", { message: 8, action: "counter", amount: 2700 }));
    await answerPost(post("/api/market/offer/answer", { message: 8, action: "decline" }));
    expect(calls.slice(1).map((c) => c.args)).toEqual([{ ...WHO, p_message: 8, p_action: "counter", p_amount: 2700 }, { ...WHO, p_message: 8, p_action: "decline", p_amount: null }]);
    expect((await offerPost(post("/api/market/offer", { listing: 12, amount: 0 }))).status).toBe(400);
    expect((await answerPost(post("/api/market/offer/answer", { message: 8, action: "counter" }))).status).toBe(400);
    answer = () => json({ code: "P0001", message: "MKT_OWN" }, 400);
    expect(await body(await answerPost(post("/api/market/offer/answer", { message: 8, action: "accept" })))).toEqual({ ok: false, error: "own" });
  });
  it("book a workshop check for a day in reach, with a cleaned note", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    try {
      answer = () => json({ request: { id: 3, status: "requested", price: 150, preferred_date: "2026-12-03", booked_for: null } });
      expect((await body(await checkPost(post("/api/market/check", { listing: 12, date: "2026-12-03", note: "  after 5  " })))).ok).toBe(true);
      expect(calls[0]).toEqual({ fn: "market_check_request", args: { ...WHO, p_listing: 12, p_date: "2026-12-03", p_note: "after 5" } });
      await checkPost(post("/api/market/check", { listing: 12, date: "2026-12-03" }));
      expect(calls[1].args.p_note).toBeNull();
      for (const b of [{ listing: 12, date: "2026-11-30" }, { listing: 12, date: "2027-03-01" }, { listing: 12, date: "2026-12-03", note: "x".repeat(301) }, { listing: 12, date: "2026-12-03", note: 5 }]) {
        expect((await checkPost(post("/api/market/check", b))).status, JSON.stringify(b)).toBe(400);
      }
      answer = () => json({ code: "P0001", message: "MKT_DUP: check" }, 400);
      expect(await body(await checkPost(post("/api/market/check", { listing: 12, date: "2026-12-03" })))).toEqual({ ok: false, error: "dup", detail: "check" });
    } finally { vi.useRealTimers(); }
  });
  it("refresh a listing to the top, and mark it sold to one buyer's thread", async () => {
    answer = () => json({ listing: { id: 12 }, commission: null, purge: 0 });
    await statePost(post("/api/market/listing/state", { id: 12, action: "bump" }));
    await statePost(post("/api/market/listing/state", { id: 12, action: "sold", price: 2800, thread: 31 }));
    expect(calls.map((c) => c.args)).toEqual([
      { ...WHO, p_listing: 12, p_action: "bump", p_price: null, p_thread: null },
      { ...WHO, p_listing: 12, p_action: "sold", p_price: 2800, p_thread: 31 },
    ]);
    answer = () => json({ code: "P0001", message: "MKT_LIMIT: bump" }, 400);
    expect(await body(await statePost(post("/api/market/listing/state", { id: 12, action: "bump" })))).toEqual({ ok: false, error: "limit", detail: "bump" });
  });
  it("count the Marketplace's matches for the Store's search line only while it is open", async () => {
    answer = () => json({ items: [{ id: 1, title: "a", price: 1, seller_kind: "private" }, { id: 2, title: "b", price: 1, seller_kind: "company" }], next: null, sports: [], categories: [] });
    expect(await mkSearchCount("trek")).toBe(0); // the launch switch is off
    expect(calls).toEqual([]);
    resetSiteContent();
    content = [{ key: "marketplace.on", value: true }];
    expect(await mkSearchCount("  trek  ")).toBe(1); // MicroMobility's own is not counted while kept off
    expect(calls[0]).toEqual({ fn: "market_browse", args: { p: { q: "trek" } } });
    expect(await mkSearchCount("   ")).toBe(0);
  });
});
