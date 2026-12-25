import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vitalsLines } from "../vitals";

// The browser's side of the speed reports (lib/vitals-client.ts): one report as the page is hidden, a view a page, each
// view once. The web-vitals library is stood in for: a test hands its callbacks the numbers it would.
type Metric = { navigationType: string; navigationId: number; navigationStartTime?: number; navigationURL?: string; value: number; attribution: Record<string, unknown> };
const heard: Record<string, (m: Metric) => void> = {};
const asked: Record<string, unknown> = {};
vi.mock("web-vitals/attribution", () => Object.fromEntries(["onLCP", "onINP", "onCLS"].map((k) => [k, (f: (m: Metric) => void, opts: unknown) => { heard[k] = f; asked[k] = opts; }])));

const SITE = "https://micromobility.sa";
const LCP = { target: "main>img", timeToFirstByte: 100, resourceLoadDelay: 50, resourceLoadDuration: 300, elementRenderDelay: 50 };
const INP = { interactionTarget: "button.go", inputDelay: 5, processingDuration: 60, presentationDelay: 15 };
const doc = { visibilityState: "visible", documentElement: { lang: "ar" }, addEventListener: (_: string, f: () => void) => { onHide = f; } };
let onHide = () => {};
let beacons: { url: string; body: Promise<string> }[] = [];
let entry: Record<string, unknown> = {};

beforeEach(async () => {
  vi.resetModules();
  beacons = []; entry = {};
  Object.assign(doc, { visibilityState: "visible" });
  vi.stubGlobal("location", new URL(`${SITE}/club?ref=x`));
  vi.stubGlobal("document", doc);
  vi.stubGlobal("navigator", { deviceMemory: 4, sendBeacon: (url: string, b: Blob) => { beacons.push({ url, body: b.text() }); return true; } });
  vi.stubGlobal("performance", { getEntriesByType: () => [entry] });
  (await import("../vitals-client")).measure();
});
afterEach(() => vi.unstubAllGlobals());

const hide = () => { doc.visibilityState = "hidden"; onHide(); doc.visibilityState = "visible"; onHide(); };
const reports = async () => Promise.all(beacons.map(async (b) => JSON.parse(await b.body) as { lang: string; mem: number; views: Record<string, unknown>[] }));
const hard = { navigationType: "navigate", navigationId: 1, navigationStartTime: 0, navigationURL: `${SITE}/club?ref=x&code=123` };

describe("a page load that is measured", () => {
  it("is reported once, when the page is hidden: the numbers with their elements, the path without its query", async () => {
    heard.onLCP({ ...hard, value: 500, attribution: LCP });
    heard.onINP({ ...hard, value: 80, attribution: { ...INP, longestScript: { entry: { sourceURL: `${SITE}/_next/static/chunks/a.js?v=1` } } } });
    expect(beacons).toHaveLength(0);
    heard.onCLS({ ...hard, value: 0.02, attribution: { largestShiftTarget: "div.list" } });
    hide();
    expect(beacons.map((b) => b.url)).toEqual(["/api/vitals"]);
    expect(await reports()).toEqual([{ lang: "ar", mem: 4, views: [{
      path: "/club", nav: "navigate", lcp: 500, lcp_el: "main>img", lcp_ttfb: 100, lcp_wait: 50, lcp_load: 300, lcp_draw: 50,
      inp: 80, inp_el: "button.go", inp_wait: 5, inp_run: 60, inp_draw: 15, inp_script: "/_next/static/chunks/a.js", cls: 0.02, cls_el: "div.list",
    }] }]);
    // seen again after another app: the same page view is not sent twice, whatever its numbers became
    heard.onINP({ ...hard, value: 400, attribution: INP });
    hide();
    expect(beacons).toHaveLength(1);
  });
  it("tells the pages of a visit apart: a move inside the site, and a page Back brought back whole", async () => {
    heard.onLCP({ ...hard, value: 500, attribution: LCP });
    heard.onLCP({ navigationType: "soft-navigation", navigationId: 2, navigationStartTime: 9000, navigationURL: `${SITE}/experiences`, value: 300, attribution: LCP });
    hide();
    heard.onLCP({ navigationType: "back-forward-cache", navigationId: 2, navigationStartTime: 20_000, navigationURL: `${SITE}/experiences`, value: 20, attribution: { ...LCP, target: undefined } });
    hide();
    const sent = await reports();
    expect(sent.map((r) => r.views.map((v) => [v.path, v.nav]))).toEqual([[["/club", "navigate"], ["/experiences", "soft-navigation"]], [["/experiences", "back-forward-cache"]]]);
    for (const k of ["onLCP", "onINP", "onCLS"]) expect(asked[k]).toEqual({ reportSoftNavs: true });
    // what the server makes of it
    expect(sent.flatMap((r) => vitalsLines(r)).map((l) => l.route)).toEqual(["/club", "/experiences", "/experiences"]);
  });
  it("says why Back had to draw the page again, its frames' reasons too, and calls code in the page itself inline", async () => {
    entry = { notRestoredReasons: { reasons: [{ reason: "response-cache-control-no-store" }], children: [{ reasons: [{ reason: "unload-listener" }, { reason: "response-cache-control-no-store" }], children: null }] } };
    heard.onINP({ ...hard, navigationType: "back-forward", value: 80, attribution: { ...INP, longestScript: { entry: { sourceURL: `${SITE}/club?ref=x&code=123` } } } });
    hide();
    expect((await reports())[0].views[0]).toMatchObject({ bfcache: ["response-cache-control-no-store", "unload-listener"], inp_script: "inline" });
  });
  it("sends nothing for a page with no number, and names the page by its address when the browser does not", async () => {
    hide();
    expect(beacons).toHaveLength(0);
    heard.onCLS({ navigationType: "navigate", navigationId: 0, value: 0, attribution: {} });
    hide();
    expect((await reports())[0].views).toEqual([{ path: "/club", nav: "navigate", cls: 0, cls_el: "" }]);
  });
});

describe("the loader", () => {
  const src = readFileSync(resolve(__dirname, "../../components/site/Vitals.tsx"), "utf8");
  it("asks for the library only for a sampled load of the real site, never for a browser driven by a script", () => {
    expect(src).toMatch(/if \(process\.env\.NODE_ENV !== "production" \|\| navigator\.webdriver \|\| Math\.random\(\) >= SHARE\) return;/);
    expect(src).not.toMatch(/^import .*(vitals-client|web-vitals)/m); // never in every page's download
    expect(src).toMatch(/import\("@\/lib\/vitals-client"\)/);
  });
  it("measures nobody until the Privacy Notice says so", () => {
    const notice = readFileSync(resolve(__dirname, "../../content/privacy-notice.ts"), "utf8");
    if (!/how quickly a page loaded/i.test(notice)) expect(src).toMatch(/^const SHARE: number = 0;$/m);
  });
  it("is on every page of the site", () => {
    expect(readFileSync(resolve(__dirname, "../../app/[locale]/layout.tsx"), "utf8")).toContain("<Vitals />");
  });
});
