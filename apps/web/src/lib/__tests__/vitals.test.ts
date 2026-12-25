import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/vitals/route";
import { MAX_VIEWS, PAGES, routeOf, vitalsLines } from "../vitals";

// How fast the site is for its visitors (components/site/Vitals.tsx, lib/vitals-client.ts, app/api/vitals): what a report
// may put in the log, and what must never reach it - an address, a query, a booking's number.
const APP = resolve(__dirname, "../../app/[locale]");
/** Every page of the site by its folder (the catch-all behind the 404 aside). */
function folders(dir = APP, at = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "[...rest]" ? [] : folders(join(dir, e.name), `${at}/${e.name}`)) : e.name === "page.tsx" ? [at || "/"] : []);
}
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const PIXEL = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Mobile Safari/537.36";
const one = (view: Record<string, unknown>, more: Record<string, unknown> = {}) => vitalsLines({ lang: "ar", views: [view], ...more }, IPHONE, "SA")[0];

describe("the page a number is for", () => {
  it("is known for every page of the site: a page added there is added to PAGES", () => {
    expect(folders().filter((p) => !(PAGES as readonly string[]).includes(p))).toEqual([]);
    expect(new Set(PAGES).size).toBe(PAGES.length);
  });
  it("is its folder's name, with nothing of the address that names a date, a post or an account's page", () => {
    for (const p of PAGES) {
      const address = p.replace("/[[...part]]", "/riding").replace("/[[...id]]", "/12").replace(/\[\w+\]/g, "2026-12-26");
      expect(routeOf(address), address).toBe(p);
      expect(routeOf(address === "/" ? "/" : `${address}/`), address).toBe(p);
    }
    expect(routeOf("/account")).toBe("/account/[[...part]]");
    expect(routeOf("/survey")).toBe("/survey/[[...id]]");
    expect(routeOf("/store/cart")).toBe("/store/cart"); // the staging site's: a page, not a product
    expect(routeOf("/experiences/learn")).toBe("/experiences/learn"); // its own page, not a kind
    expect(routeOf("/experiences/saturday/2026-12-26/book")).toBe("/experiences/[kind]/[date]/book");
  });
  it("is \"other\" for an address the site has no page for", () => {
    for (const p of ["/claim/0123456789abcdef0123456789abcdef", "/no-such-page", "/en/club", "", "club"]) expect(routeOf(p), p).toBe("other");
  });
});

describe("a report's lines in the log", () => {
  it("are flat, one a page view, with the numbers whole and the phone only as iPhone, Android or other", () => {
    const lines = vitalsLines({ lang: "ar", mem: 4, views: [
      { path: "/experiences/saturday/2026-12-26", nav: "navigate", lcp: 2310.7, lcp_el: "main>div.xp-hero>img", lcp_ttfb: 320.2, lcp_wait: 200, lcp_load: 900, lcp_draw: 890.5, cls: 0.04567, cls_el: "div.xp-list" },
      { path: "/experiences/saturday/2026-12-26/book", nav: "soft-navigation", inp: 248, inp_el: "button.bk-btn", inp_wait: 20, inp_run: 180, inp_draw: 48, inp_script: "/_next/static/chunks/ab12.js" },
    ] }, PIXEL, "SA");
    expect(lines).toEqual([
      { kind: "web-vitals", route: "/experiences/[kind]/[date]", nav: "navigate", lang: "ar", os: "android", mem: 4, country: "SA", lcp: 2311, lcp_el: "main>div.xp-hero>img", lcp_ttfb: 320, lcp_wait: 200, lcp_load: 900, lcp_draw: 891, cls: 0.0457, cls_el: "div.xp-list" },
      { kind: "web-vitals", route: "/experiences/[kind]/[date]/book", nav: "soft-navigation", lang: "ar", os: "android", mem: 4, country: "SA", inp: 248, inp_el: "button.bk-btn", inp_wait: 20, inp_run: 180, inp_draw: 48, inp_script: "/_next/static/chunks/ab12.js" },
    ]);
  });
  it("never name a rider: no address, no query, no number out of an element's id", () => {
    const line = one({ path: "/ask/farm-ideas?k=s3cret", nav: "navigate", lcp: 900, lcp_el: "#tk-6f1c2a9e-0b1d-4c33-9a11-2f3e4d5c6b7a>div.tk-face", inp: 60, inp_el: "form#acm-pw-cur>button#_r_1a_", inp_script: "/app.js?token=abc#x" });
    expect(line).toMatchObject({ route: "/ask/[slug]", lcp_el: "#n>div.tk-face", inp_el: "form#acm-pw-cur>button#n", inp_script: "/app.js" });
    expect(JSON.stringify(line)).not.toMatch(/6f1c2a9e|farm-ideas|s3cret|token/);
    expect(one({ path: "/bookings/77f0", nav: "x", cls: 0 })).toEqual({ kind: "web-vitals", route: "other", nav: "other", lang: "ar", os: "ios", country: "SA", cls: 0 });
  });
  it("say why Back drew the page again, in the browser's own words only", () => {
    expect(one({ path: "/", nav: "back-forward", lcp: 1, bfcache: ["response-cache-control-no-store", "unload-listener", "<b>x</b>", 7] }).bfcache).toBe("response-cache-control-no-store, unload-listener");
    expect(one({ path: "/", nav: "navigate", lcp: 1, bfcache: [] })).not.toHaveProperty("bfcache");
  });
  it("leave out what is not a number, a language or a country, and a view with no number at all", () => {
    expect(one({ path: "/", nav: "navigate", lcp: "900", inp: Number.NaN, cls: -1 })).toBeUndefined();
    expect(vitalsLines({ lang: "<script>", mem: "8", views: [{ path: "/", nav: "navigate", lcp: 1e12, cls: 1e9 }] }, "curl/8", "XXX")).toEqual([
      { kind: "web-vitals", route: "/", nav: "navigate", os: "other", lcp: 600_000, cls: 100 },
    ]);
    for (const body of [null, 42, "x", [], {}, { views: "x" }, { views: [null, 1, "x"] }]) expect(vitalsLines(body), JSON.stringify(body)).toEqual([]);
    expect(vitalsLines({ views: Array.from({ length: 50 }, () => ({ path: "/", cls: 0 })) })).toHaveLength(MAX_VIEWS);
    expect(String(one({ path: "/", lcp: 1, lcp_el: "a".repeat(5000) }).lcp_el)).toHaveLength(160);
  });
});

describe("api/vitals", () => {
  const send = (body: string, headers: Record<string, string> = {}) =>
    POST(new Request("https://micromobility.sa/api/vitals", { method: "POST", headers: { origin: "https://micromobility.sa", "user-agent": IPHONE, "cf-ipcountry": "SA", cookie: "mm_acct=c1~tk1a2b3c4d5e6f7g8h9i", ...headers }, body }));
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { log = vi.spyOn(console, "log").mockImplementation(() => {}); });
  afterEach(() => vi.restoreAllMocks());

  it("writes one line a page view to the log, as an object whose fields the dashboard can count, and nothing of the cookies", async () => {
    const res = await send(JSON.stringify({ lang: "en", views: [{ path: "/", nav: "navigate", lcp: 1200 }, { path: "/club", nav: "back-forward-cache", lcp: 30 }] }));
    expect([res.status, res.headers.get("cache-control"), res.headers.getSetCookie()]).toEqual([204, "no-store", []]);
    expect(log.mock.calls.map((c: unknown[]) => c[0])).toEqual([
      { kind: "web-vitals", route: "/", nav: "navigate", lang: "en", os: "ios", country: "SA", lcp: 1200 },
      { kind: "web-vitals", route: "/club", nav: "back-forward-cache", lang: "en", os: "ios", country: "SA", lcp: 30 },
    ]);
  });
  it("takes a report from this site's own pages only, a short one, and only a report", async () => {
    expect((await send(JSON.stringify({ views: [{ path: "/", lcp: 1 }] }), { origin: "https://evil.example" })).status).toBe(403);
    expect((await send(JSON.stringify({ views: [{ path: "/", lcp: 1, x: "a".repeat(17_000) }] }))).status).toBe(413);
    for (const body of ["", "x", "null", "[]", "{}"]) expect((await send(body)).status, body).toBe(400);
    expect(log).not.toHaveBeenCalled();
  });
});
