import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import config from "../../../next.config";
import { MOYASAR_FORM_CSS, MOYASAR_FORM_JS } from "../pay/config";
import { SITE_FORMS } from "../../proxy";
import { API_DATA, SECURITY_HEADERS } from "../security-headers";

// The site's own headers (next.config.ts headers()). Of jsDelivr, the Content-Security-Policy allows
// only the MapLibre files the live ride map loads (components/live/LiveMap.tsx), never the whole host,
// which serves any npm package or GitHub file.
async function csp(): Promise<Record<string, string[]>> {
  const rules = (await config.headers?.()) ?? [];
  const value = rules.flatMap((r) => r.headers).find((h) => h.key === "Content-Security-Policy")?.value ?? "";
  return Object.fromEntries(value.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...src]) => [name, src]));
}

describe("the site's Content-Security-Policy", () => {
  it("allows MapLibre's own two files at the version the live map loads, and nothing else from jsDelivr", async () => {
    const live = readFileSync(resolve(__dirname, "../../components/live/LiveMap.tsx"), "utf8");
    const base = live.match(/const MAPLIBRE = "([^"]+)"/)?.[1];
    expect(base).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\/maplibre-gl@[\d.]+\/dist\/maplibre-gl$/);
    const c = await csp();
    expect(c["script-src"]).toContain(`${base}.js`);
    expect(c["style-src"]).toContain(`${base}.css`);
    for (const [name, src] of Object.entries(c)) {
      for (const s of src.filter((x) => x.includes("jsdelivr"))) expect([`${base}.js`, `${base}.css`, MOYASAR_FORM_JS, MOYASAR_FORM_CSS], `${name} ${s}`).toContain(s);
    }
  });
  it("allows Moyasar's payment form at the version the payment page loads, and its API (2026-11-10)", async () => {
    const c = await csp();
    expect(c["script-src"]).toContain(MOYASAR_FORM_JS);
    expect(c["style-src"]).toContain(MOYASAR_FORM_CSS);
    expect(c["connect-src"]).toContain("https://api.moyasar.com");
    expect(c["frame-src"]).not.toContain("https://api.moyasar.com"); // 3-D Secure is a full-page visit
  });
  it("still lets Next's own inline scripts run (pages kept at the edge cannot carry a nonce: the front Worker adds it, csp-nonce.test.ts)", async () => {
    const src = (await csp())["script-src"];
    expect(src).toContain("'unsafe-inline'");
    // a hash or a nonce in the list switches 'unsafe-inline' off: MapLibre's hashes stay on its own two tags
    expect(src.filter((s) => /^'(sha\d+|nonce)-/.test(s))).toEqual([]);
  });
  it("tells the site what a browser refused, by the name the reporting header gives the address", async () => {
    const c = await csp();
    expect(c["report-uri"]).toEqual(["/api/csp-report"]);
    expect(c["report-to"]).toEqual(["csp"]);
    const rules = (await config.headers?.()) ?? [];
    expect(rules.flatMap((r) => r.headers).find((h) => h.key === "Reporting-Endpoints")?.value).toBe('csp="/api/csp-report"');
  });
});

// The policy trusts an address, not what jsDelivr answers from it: the live map asks for each of the two files with the
// sha384 its npm package has, and the browser refuses any other copy (web-security-8, 2026-12-25).
describe("the live map's two files (components/live/LiveMap.tsx)", () => {
  // A new version brings its own two hashes (DEPLOY.md says how to get them): with these no browser would take it.
  const FILE = "https://cdn.jsdelivr.net/npm/maplibre-gl@5.12.0/dist/maplibre-gl";
  const CSS = { url: `${FILE}.css`, integrity: "sha384-mnM9NG1099tBMNxdDQNDKIxYcn/fmqQXFJvbT5l1MsrWvzfxBEffceBsw75/cW2R", crossOrigin: "anonymous" };
  const JS = { url: `${FILE}.js`, integrity: "sha384-7+0QVD3+GoeOjaW35yTmpj0FR1K45ugw4ZUY0qEFomHSmAude6e9nB6/Xy5aPnzQ", crossOrigin: "anonymous" };

  type Tag = { href?: string; src?: string; integrity?: string; crossOrigin?: string; onload?: () => void; onerror?: () => void; remove: () => void };
  // A page's <head>: the tags in it now, and each file as it was asked for (the browser fetches a tag as it is added).
  async function page() {
    const head: Tag[] = [], asked: Record<string, unknown>[] = [];
    vi.stubGlobal("window", { addEventListener: () => {} }); // (staging's lib/install-prompt.ts listens on every page)
    vi.stubGlobal("document", {
      createElement: () => { const el: Tag = { remove: () => { head.splice(head.indexOf(el), 1); } }; return el; },
      head: { appendChild: (el: Tag) => { head.push(el); asked.push({ url: el.href ?? el.src, integrity: el.integrity, crossOrigin: el.crossOrigin }); } },
    });
    vi.resetModules();
    const { loadMapLibre } = await import("../../components/live/LiveMap");
    return { head, asked, loadMapLibre };
  }
  afterEach(() => { vi.unstubAllGlobals(); });

  it("are asked for once each, with that version's hash", async () => {
    const { head, asked, loadMapLibre } = await page();
    const map = loadMapLibre();
    expect(asked).toEqual([CSS, JS]);
    Object.assign(window, { maplibregl: {} });
    for (const el of head) el.onload?.();
    expect(await map).toBe(window.maplibregl);
    expect(await loadMapLibre()).toBe(window.maplibregl);
    expect(asked).toHaveLength(2);
  });
  it("are both needed: a refused one fails the map, and the next try asks for that one alone", async () => {
    for (const [refused, again] of [[0, CSS], [1, JS]] as const) {
      const { head, asked, loadMapLibre } = await page();
      const first = loadMapLibre();
      const bad = head[refused], good = head[1 - refused];
      Object.assign(window, { maplibregl: {} });
      good.onload?.();
      bad.onerror?.();
      await expect(first).rejects.toThrow("maplibre");
      expect(head).toEqual([good]);
      const next = loadMapLibre();
      expect(asked).toEqual([CSS, JS, again]);
      head[1].onload?.();
      expect(await next).toBe(window.maplibregl);
    }
  });
});

describe("the site's Permissions-Policy", () => {
  async function policy(): Promise<string> {
    const rules = (await config.headers?.()) ?? [];
    return rules.flatMap((r) => r.headers).find((h) => h.key === "Permissions-Policy")?.value ?? "";
  }
  it("lets the site itself ask for a location: the ticket's Need help? adds it to the WhatsApp message (bug hunt 2026-11-18)", async () => {
    const p = await policy();
    expect(p).toContain("geolocation=(self)");
    expect(p).not.toContain("geolocation=()");
  });
  // staging: payments stay with the site's own pages (payment=(self): Apple Pay on its payment page), never off
  it("keeps the microphone off, and payments to the site itself", async () => {
    const p = await policy();
    for (const f of ["microphone=()", "payment=(self)"]) expect(p).toContain(f);
    expect(p).not.toContain("payment=()");
  });
  it("lets the site itself, and no frame of another site, open the camera: a Saturday ride's self check-in scans the poster (2026-12-13)", async () => {
    const p = await policy();
    expect(p).toContain("camera=(self)");
    expect(p).not.toMatch(/camera=\*|camera=\(\)/);
  });
  it("lets no script add an unload listener, which would end the instant Back and Forward (2026-12-25)", async () => {
    expect((await policy()).split(", ")).toContain("unload=()");
    expect(SECURITY_HEADERS.find((h) => h.key === "Permissions-Policy")?.value).toBe(await policy()); // the proxy's copy, at the forms' addresses
  });
});

// The proxy sends the site's headers at the forms' addresses (proxy.ts), so the config leaves all five out.
describe("the addresses the config leaves to the proxy's headers", () => {
  it("leaves out every form's address, and nothing that only looks like one", async () => {
    const source = ((await config.headers?.()) ?? [])[0]?.source ?? "";
    const re = new RegExp(`^${source}$`);
    expect(SITE_FORMS.length).toBe(5);
    for (const f of SITE_FORMS) expect(re.test(f), f).toBe(false);
    for (const p of ["/", "/en/saturday", "/ar/lockers", "/saturdays", "/lockers/r/1", "/farmhouse/x", "/community", "/api/account"]) expect(re.test(p), p).toBe(true);
  });
});

describe("what another site may hold of ours (web-security-6, 2026-12-25)", () => {
  it("gives no page of another site a handle on ours, at the forms' addresses too", () => {
    expect(SECURITY_HEADERS.find((h) => h.key === "Cross-Origin-Opener-Policy")?.value).toBe("same-origin");
  });
  it("keeps the API's data answers to this site's own pages, and leaves pictures, passes, public feeds and the editor's schema alone", async () => {
    const rule = ((await config.headers?.()) ?? []).find((r) => r.source === API_DATA);
    expect(rule?.headers).toEqual([{ key: "Cross-Origin-Resource-Policy", value: "same-origin" }]);
    const re = new RegExp(`^${API_DATA}$`);
    for (const p of ["/api/account", "/api/account/pending", "/api/booking", "/api/booking/riders", "/api/leaderboard", "/api/testimonials/mine", "/api/health", "/api/google-wallet"]) expect(re.test(p), p).toBe(true);
    for (const p of ["/", "/club", "/media/home/x.jpg", "/api/testimonials/photo/7", "/api/account/hub-photo", "/api/wallet-pass", "/api/petromin-pass", "/api/xp/feed", "/api/xp/cal/saturday", "/api/site-schema"]) expect(re.test(p), p).toBe(false);
  });
});
