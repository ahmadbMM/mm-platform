import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { offlineMark } from "../../../scripts/offline-mark.mjs";
import { LOCALE_CODES, TRANSLATED } from "@/i18n/locales";
import { ticketPlusWords } from "@/components/booking/TicketPlus.words";
import { KEPT, OFFLINE, TRY, dropCard, dropKept, keepTickets, keepCard, KEPT_CARD, keptUntil, offlineOn, sweepKept, type KeptTicket } from "../offline";

// The page a phone shows with no signal, and the tickets kept for it (lib/offline.ts; public/sw.js, public/offline/).
const PUB = resolve(__dirname, "../../../public");
const read = (f: string) => readFileSync(resolve(PUB, f), "utf8");
const SW = read("sw.js");

describe("the helper's files", () => {
  it("sw.js names the files as they are: after a change to public/offline/ run `node scripts/offline-mark.mjs`", () => {
    expect(/const MARK = "([^"]*)"/.exec(SW)?.[1]).toBe(offlineMark());
  });
  it("one switch: on in both places, or off in both", () => {
    expect(/^const ON = (true|false);$/m.exec(SW)?.[1]).toBe(String(OFFLINE));
  });
  it("every file it keeps exists, and the page and its styles ask for no other", () => {
    const kept = new Set([...SW.matchAll(/"(\/(?:offline|vendor|site|fonts)\/[^"]+\.[^"]+)"/g)].map((m) => m[1]));
    expect(kept.size).toBe(9);
    for (const f of kept) expect(existsSync(resolve(PUB, `.${f.split("?")[0]}`)), f).toBe(true);
    const page = SW.slice(SW.indexOf("const PAGE"), SW.indexOf("</html>"));
    for (const m of [...page.matchAll(/(?:src|href)="(\/[^"]+\.[^"]+)"/g), ...read("offline/page.css").matchAll(/url\(([^)]+)\)/g)]) expect(kept.has(m[1]), m[1]).toBe(true);
  });
  it("the code it draws uses the same library as the site's", () => {
    expect(read("vendor/qrcode-generator-1.5.2.js")).toBe(readFileSync(resolve(__dirname, "../../../node_modules/qrcode-generator/qrcode.js"), "utf8"));
  });
  it("speaks every language of the site, in the site's own words where it has them", () => {
    const self: { MM_OFF?: Record<string, Record<string, string>> } = {};
    runInNewContext(read("offline/words.js"), { self });
    const w = self.MM_OFF!;
    expect(Object.keys(w).sort()).toEqual([...LOCALE_CODES].sort());
    for (const l of LOCALE_CODES) {
      expect(Object.keys(w[l]), l).toEqual(Object.keys(w.en));
      for (const [k, v] of Object.entries(w[l])) expect(v.trim(), `${l} ${k}`).not.toBe("");
      expect(w[l].at, l).toContain("{0}");
      expect(w[l].ticket, l).toBe(ticketPlusWords(l).tkShowTicket);
    }
    for (const l of TRANSLATED) expect(w[l].again, l).toBe((JSON.parse(readFileSync(resolve(__dirname, `../../i18n/tx/${l}.json`), "utf8")) as Record<string, string>)["Try again"]);
  });
});

// sw.js itself, with a browser's parts stood in for
type Ev = { request?: unknown; data?: unknown; respondWith?: (p: Promise<Response>) => void; waitUntil: (p: Promise<unknown>) => void };
function helper(fetcher: (r: { url: string }) => Promise<Response>, code = SW) {
  const stores = new Map<string, Map<string, Response>>(), on = new Map<string, (e: Ev) => void>(), unregister = vi.fn(async () => true);
  const keyOf = (r: unknown) => { const s = typeof r === "string" ? r : (r as { url: string }).url; const u = new URL(s, "https://micromobility.sa"); return u.pathname + u.search; };
  const open = async (n: string) => {
    const s = stores.get(n) ?? stores.set(n, new Map()).get(n)!;
    return { match: async (r: unknown) => s.get(keyOf(r))?.clone(), put: async (r: unknown, v: Response) => void s.set(keyOf(r), v), addAll: async (l: unknown[]) => { for (const x of l) s.set(keyOf(x), new Response("file")); } };
  };
  class Req { url: string; constructor(u: string) { this.url = u; } }
  runInNewContext(code, {
    self: { location: { origin: "https://micromobility.sa" }, addEventListener: (k: string, f: (e: Ev) => void) => on.set(k, f), skipWaiting: vi.fn(), registration: { unregister } },
    caches: { open, keys: async () => [...stores.keys()], delete: async (n: string) => stores.delete(n) }, fetch: fetcher, Request: Req, Response, URL, setTimeout, Promise, Set,
  });
  const fire = async (k: string, e: Partial<Ev>) => { const w: Promise<unknown>[] = []; on.get(k)?.({ ...e, waitUntil: (p) => void w.push(p) }); await Promise.all(w); };
  /** The answer to a request, or null when the browser is left to ask by itself. */
  const get = (path: string, mode = "navigate", method = "GET") => {
    let a: Promise<Response> | null = null;
    on.get("fetch")?.({ request: { url: path.startsWith("http") ? path : `https://micromobility.sa${path}`, mode, method }, respondWith: (p) => { a = p; }, waitUntil: () => {} });
    return a as Promise<Response> | null;
  };
  return { stores, on, fire, get, unregister };
}
const dead = async (): Promise<Response> => { throw new TypeError("Failed to fetch"); };

describe("the helper", () => {
  afterEach(() => { vi.useRealTimers(); });
  it("gives a page as the network gives it, and keeps no page", async () => {
    const h = helper(async (r) => new Response(`live ${r.url}`));
    await h.fire("install", {}); await h.fire("activate", {});
    const before = JSON.stringify([...h.stores].map(([n, s]) => [n, [...s.keys()]]));
    for (const p of ["/", "/bookings", "/bookings?tk=e1", "/account", "/club"]) expect(await (await h.get(p)!).text()).toBe(`live https://micromobility.sa${p}`);
    expect(JSON.stringify([...h.stores].map(([n, s]) => [n, [...s.keys()]]))).toBe(before);
  });
  it("leaves the API, photos, files, another site and anything sent alone", async () => {
    const h = helper(dead);
    await h.fire("install", {});
    for (const p of ["/api/account/handoff?code=x", "/media/p/1.jpg", "/_next/static/a.js", "/b/42", "/sitemap.xml", "https://experiences.micromobility.sa/"]) expect(await h.get(p), p).toBeNull();
    expect(await h.get("/bookings", "navigate", "POST")).toBeNull();
    expect(await h.get("/api/account/pending", "cors")).toBeNull();
    expect(await h.get("/site/logo-mark-dark.png", "no-cors")).toBeNull(); // the site's own pages' logo
    expect(await (await h.get("/site/logo-mark-dark.png?off", "no-cors"))!.text()).toBe("file");
  });
  it("gives its own page when the network fails, never as an answer that could be taken for the page asked for", async () => {
    const h = helper(dead);
    await h.fire("install", {});
    const r = (await h.get("/help"))!;
    expect(r.status).toBe(503);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.text()).toContain("/offline/page.js");
  });
  it("on My Bookings waits four seconds and passes over a server's error only while a ticket is kept", async () => {
    const until = Date.now() + 3600e3;
    const h = helper(async () => new Response("down", { status: 502 }));
    await h.fire("install", {});
    expect((await (await h.get("/bookings"))!).status).toBe(502);
    await h.fire("message", { data: { mm: "kept", on: true, until } });
    expect((await (await h.get("/ar/bookings"))!).status).toBe(503);
    expect((await (await h.get("/club"))!).status).toBe(502);
    vi.useFakeTimers();
    const slow = helper(() => new Promise<Response>(() => {}));
    await slow.fire("install", {}); await slow.fire("message", { data: { mm: "kept", on: true, until } });
    let got: Response | null = null; void slow.get("/bookings")!.then((r) => { got = r; });
    await vi.advanceTimersByTimeAsync(3900); expect(got).toBeNull();
    await vi.advanceTimersByTimeAsync(200); expect(got!.status).toBe(503);
    await slow.fire("message", { data: { mm: "kept", on: false } });
    let none: Response | null = null; void slow.get("/bookings")!.then((r) => { none = r; });
    await vi.advanceTimersByTimeAsync(9000); expect(none).toBeNull(); // nothing kept: the page is waited for
  });
  it("once the kept tickets' last day is over it waits for the network again, though no page of the site said so", async () => {
    const until = Date.now() - 1;
    const h = helper(async () => new Response("down", { status: 502 }));
    await h.fire("install", {}); await h.fire("message", { data: { mm: "kept", on: true, until } });
    expect((await (await h.get("/bookings"))!).status).toBe(502);
    vi.useFakeTimers();
    let answer: (r: Response) => void = () => {};
    const slow = helper(() => new Promise<Response>((go) => { answer = go; }));
    await slow.fire("install", {}); await slow.fire("message", { data: { mm: "kept", on: true, until } });
    let got: Response | null = null; void slow.get("/bookings")!.then((r) => { got = r; });
    await vi.advanceTimersByTimeAsync(6000); expect(got).toBeNull();
    answer(new Response("live")); await vi.advanceTimersByTimeAsync(1); expect(await got!.text()).toBe("live");
  });
  it("switched off, it empties what it kept, takes itself away and answers nothing", async () => {
    const h = helper(dead, SW.replace("const ON = true;", "const ON = false;"));
    h.stores.set("mm-web-old", new Map()); h.stores.set("mm-web-kept", new Map()); h.stores.set("other", new Map());
    await h.fire("install", {}); await h.fire("activate", {});
    expect([...h.stores.keys()]).toEqual(["other"]);
    expect(h.unregister).toHaveBeenCalledTimes(1);
    expect(h.on.has("fetch")).toBe(false);
  });
});

describe("the tickets kept on the phone", () => {
  const store = new Map<string, string>(), post = vi.fn();
  const T = (id: string, on: string, u = Date.now() + 1e6): KeptTicket => ({ id, on, u, name: "Open Sports Day", day: "", time: "", place: "", who: [] });
  const of = { who: "in.1.a", locale: "en", heading: "Bookings", at: "Wed 30 Dec, 8 PM" };
  const at = (hostname: string) => vi.stubGlobal("window", { location: { hostname, search: "" } });
  beforeEach(() => {
    store.clear(); post.mockClear(); at("micromobility.sa");
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    vi.stubGlobal("navigator", { serviceWorker: { ready: Promise.resolve({ active: { postMessage: post } }) } });
  });
  afterEach(() => vi.unstubAllGlobals());
  const ids = () => (JSON.parse(store.get(KEPT) ?? '{"t":[]}') as { t: { id: string }[] }).t.map((x) => x.id);

  it("runs at the live address and staging, elsewhere only when asked for", () => {
    expect(offlineOn()).toBe(true);
    at("localhost"); expect(offlineOn()).toBe(false);
    store.set(TRY, "1"); expect(offlineOn()).toBe(true);
    at("example.com"); expect(offlineOn()).toBe(false);
  });
  it("are the page's own, soonest first, one copy, none once none is ahead", async () => {
    keepTickets([T("b", "2027-01-05 20:00"), T("a", "2027-01-02 06:00"), T("gone", "2026-12-01 06:00", 1)], of);
    expect(ids()).toEqual(["a", "b"]);
    keepTickets([T("c", "2027-01-05 20:00")], of);
    expect(ids()).toEqual(["c"]);
    keepTickets([], of);
    expect(store.has(KEPT)).toBe(false);
    await vi.waitFor(() => expect(post.mock.calls.map((c) => (c[0] as { on: boolean }).on)).toEqual([true, true, false]));
    // the helper is told when the last of them ends
    post.mockClear();
    const end = Date.now() + 9e6;
    keepTickets([T("a", "x", end), T("b", "y")], of);
    await vi.waitFor(() => expect(post).toHaveBeenCalledWith({ mm: "kept", on: true, until: end }));
  });
  it("are never kept under a sign-out, and go with every sign-in, sign-out and look at the sign-in form", async () => {
    keepTickets([T("a", "x")], { ...of, who: "out.1.a" });
    expect(store.has(KEPT)).toBe(false);
    const q = await import("@/components/account/quiet");
    for (const now of ["in", "out", "form"] as const) { keepTickets([T("a", "x")], of); q.forgetQuiet(now); expect(store.has(KEPT), now).toBe(false); }
    keepTickets([T("a", "x")], of); q.saidSignedOut(q.signMark(), false); expect(store.has(KEPT)).toBe(false);
  });
  it("go the morning after their day", () => {
    expect(new Date(keptUntil("2026-12-31")).toISOString()).toBe("2027-01-01T03:00:00.000Z");
    keepTickets([T("a", "x", Date.now() + 1000), T("b", "y", Date.now() + 9000)], of);
    sweepKept(Date.now() + 5000); expect(ids()).toEqual(["b"]);
    sweepKept(Date.now() + 10_000); expect(store.has(KEPT)).toBe(false);
    store.set(KEPT, "{"); sweepKept(); expect(store.has(KEPT)).toBe(false);
    dropKept();
  });
  it("the member card is kept beside them: no ticket left does not take it, a sign-out does", async () => {
    const card = { code: "MMM-0123456789abcdef", name: "Sara", kind: "Community Member", label: "QR", facts: [["Level", "Pro"]] as [string, string][], until: null, none: "No ride booked" };
    keepCard(card, of);
    expect(JSON.parse(store.get(KEPT_CARD)!)).toEqual({ v: 1, who: of.who, l: "en", h: of.heading, at: of.at, c: card });
    keepTickets([], of); keepTickets([T("a", "x", Date.now() + 1000)], of); sweepKept(Date.now() + 5000);
    expect(store.has(KEPT_CARD)).toBe(true);
    const q = await import("@/components/account/quiet");
    for (const now of ["in", "out", "form"] as const) { keepCard(card, of); q.forgetQuiet(now); expect(store.has(KEPT_CARD), now).toBe(false); }
    keepCard(card, { ...of, who: "out.2.b" }); expect(store.has(KEPT_CARD)).toBe(false);
    keepCard(card, of); dropCard(); expect(store.has(KEPT_CARD)).toBe(false);
    at("example.com"); keepCard(card, of); expect(store.has(KEPT_CARD)).toBe(false);
  });
  it("say no price and nothing of how a booking is paid (TicketCard.tsx)", () => {
    const card = readFileSync(resolve(__dirname, "../../components/booking/TicketCard.tsx"), "utf8");
    const kept = card.slice(card.indexOf("const kept: KeptTicket"), card.indexOf("} : null;", card.indexOf("const kept: KeptTicket")));
    expect(kept.length).toBeGreaterThan(300);
    expect(kept).not.toMatch(/price|paid|total|payTag|promoCode|phone/i);
  });
});
