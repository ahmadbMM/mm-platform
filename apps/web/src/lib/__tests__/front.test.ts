import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { front } from "../../../edge/front.js";
import { OLD_NAMES_UNTIL } from "../cookie-names";
import { SECURITY_HEADERS } from "../security-headers";

// The front Worker (edge/front.js) as a visitor meets it: the page's nonce and policy, the session cookies' names, the
// edge's copies and staging's marks, together. The site behind it is a stub; Cloudflare's HTMLRewriter is stood in for
// below, as far as the front uses it.
const SITE = "https://micromobility.sa";
const S1 = "c1~a1b2c3d4e5f6a7b8c9d0";
const ATTR = "; HttpOnly; Secure; SameSite=Lax";
const HTML = '<!DOCTYPE html><html lang="en"><head><title>Club</title><link rel="canonical" href="https://micromobility.sa/club?lang=en"/><link rel="preload" as="script" href="/_next/static/chunks/a.js"/><link rel="preload" as="style" href="/_next/static/a.css"/>'
  + '<script src="/_next/static/chunks/a.js" async=""></script></head><body><script>self.__next_f.push([1,"x"])</script><script src="https://evil.example/x.js"></script></body></html>';

type Attrs = Record<string, string>;
type Handler = { element?(el: { getAttribute(n: string): string | null; setAttribute(n: string, v: string): void }): void; text?(t: { text: string; lastInTextNode: boolean; remove(): void; replace(c: string): void }): void };
class Rewriter {
  private rules: [string, Handler][] = [];
  on(selector: string, handler: Handler) { this.rules.push([selector, handler]); return this; }
  transform(res: Response): Response {
    const matches = (tag: string, a: Attrs, sel: string) => { const m = /^(\w+)(?:\[(\w+)="([^"]+)"\])?$/.exec(sel); return !!m && m[1] === tag && (!m[2] || a[m[2]] === m[3]); };
    const run = (html: string) => html
      .replace(/<(script|link)\b([^>]*?)(\/?)>/g, (_all, tag: string, raw: string, end: string) => {
        const a: Attrs = Object.fromEntries([...raw.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
        for (const [sel, h] of this.rules) if (h.element && matches(tag, a, sel)) h.element({ getAttribute: (n) => a[n] ?? null, setAttribute: (n, v) => { a[n] = v; } });
        return `<${tag}${Object.entries(a).map(([n, v]) => ` ${n}="${v}"`).join("")}${end}>`;
      })
      .replace(/<title>([^<]*)<\/title>/g, (_all, t: string) => {
        let out = t;
        for (const [sel, h] of this.rules) if (h.text && sel === "title") h.text({ text: t, lastInTextNode: true, remove: () => { out = ""; }, replace: (c) => { out = c; } });
        return `<title>${out}</title>`;
      });
    const from = res.body;
    const body = from && new ReadableStream<Uint8Array>({ async start(c) { c.enqueue(new TextEncoder().encode(run(await new Response(from).text()))); c.close(); } });
    return new Response(body, res);
  }
}

const waits: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => { waits.push(p); } };
let kept: Map<string, Response>;
let asked: Request[];
/** The site: a page, or what `answers` says for a path. */
const siteOf = (answers: Record<string, () => Response> = {}) => () => ({
  fetch: async (req: Request) => {
    asked.push(req);
    const h = new Headers({ "content-type": "text/html; charset=utf-8", "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate" });
    for (const { key, value } of SECURITY_HEADERS) h.set(key, value);
    return answers[new URL(req.url).pathname]?.() ?? new Response(HTML, { headers: h });
  },
});
const ask = (path: string, o: { cookie?: string; method?: string; env?: Record<string, unknown>; site?: ReturnType<typeof siteOf>; headers?: Record<string, string> } = {}) =>
  front(o.site ?? siteOf()).fetch(new Request(SITE + path, { method: o.method ?? "GET", headers: { accept: "text/html", ...(o.cookie ? { cookie: o.cookie } : {}), ...o.headers } }), o.env ?? {}, ctx) as Promise<Response>;
const nonceOf = (policy: string | null) => /'nonce-([^']+)'/.exec(policy ?? "")?.[1] ?? "";
const nonces = (html: string) => [...html.matchAll(/<(\w+)([^>]*)>/g)].filter((m) => / nonce="/.test(m[2])).map((m) => / nonce="([^"]*)"/.exec(m[2])![1]);

beforeEach(() => {
  kept = new Map(); asked = []; waits.length = 0;
  vi.stubGlobal("HTMLRewriter", Rewriter);
  vi.stubGlobal("caches", { default: { match: async (k: string) => kept.get(k)?.clone(), put: async (k: string, r: Response) => { kept.set(k, r); }, delete: async (k: string) => kept.delete(k) } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("a page through the front", () => {
  it("has a nonce of its own on its scripts and in the policy that asks for it, which only reports; the copy at the edge has none", async () => {
    const one = await ask("/club?lang=en"), html = await one.text();
    const nonce = nonceOf(one.headers.get("content-security-policy-report-only"));
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{24}$/);
    expect(nonces(html)).toEqual([nonce, nonce, nonce]); // the preload, the file and the script in the page
    expect(html).toContain('<script src="https://evil.example/x.js">'); // from an address the policy does not name: none
    expect(one.headers.get("content-security-policy")).toContain("script-src 'self' 'unsafe-inline'"); // still in force
    expect(one.headers.get("reporting-endpoints")).toBe('csp="/api/csp-report"');
    await Promise.all(waits);
    const copy = [...kept.values()][0];
    expect(await copy.clone().text()).toBe(HTML);
    expect(copy.headers.get("content-security-policy-report-only")).toBeNull();
    // the next visitor is answered from that copy, with another nonce
    const two = await ask("/club?lang=en");
    expect(two.headers.get("x-mm-page-cache")).toBe("hit");
    expect(asked).toHaveLength(1);
    const other = nonceOf(two.headers.get("content-security-policy-report-only"));
    expect(other).not.toBe(nonce);
    expect(new Set(nonces(await two.text()))).toEqual(new Set([other]));
  });
  it("is under the strict policy with STRICT_CSP=enforce, and as the site drew it with off", async () => {
    const strict = await ask("/club?lang=en", { env: { STRICT_CSP: "enforce" } });
    const policy = strict.headers.get("content-security-policy") ?? "";
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(policy).toContain("frame-ancestors 'self' https://staff.micromobility.sa");
    expect(new Set(nonces(await strict.text()))).toEqual(new Set([nonceOf(policy)]));
    expect(strict.headers.get("content-security-policy-report-only")).toBeNull();
    const off = await ask("/club?lang=en", { env: { STRICT_CSP: "off" } });
    expect(off.headers.get("content-security-policy-report-only")).toBeNull();
    expect(await off.text()).toBe(HTML);
  });
  it("says encrypted connections only for the addresses below too with HSTS_ALL alone, never on staging", async () => {
    const said = async (env: Record<string, string>) => (await ask("/club?lang=en", { env })).headers.get("strict-transport-security");
    const own = await said({});
    for (const env of [{ HSTS_ALL: "" }, { HSTS_ALL: "on" }, { HSTS_ALL: "toString" }, { HSTS_ALL: "subdomains", MM_ENV: "staging" }] as Record<string, string>[]) expect(await said(env), JSON.stringify(env)).toBe(own);
    expect(await said({ HSTS_ALL: "subdomains" })).toBe("max-age=31536000; includeSubDomains");
    expect(await said({ HSTS_ALL: "preload" })).toBe("max-age=63072000; includeSubDomains; preload");
  });
  it("still names its plain address as canonical, and staging still marks every page and answers robots.txt itself", async () => {
    expect(await (await ask("/club", { cookie: "NEXT_LOCALE=en" })).text()).toContain('rel="canonical" href="https://micromobility.sa/club"');
    expect(await (await ask("/club?lang=en")).text()).toContain('href="https://micromobility.sa/club?lang=en"');
    const env = { MM_ENV: "staging" };
    const page = await ask("/club", { cookie: "NEXT_LOCALE=en", env }), html = await page.text();
    expect(html).toContain("<title>[Staging] Club</title>");
    expect(html).toContain('href="https://micromobility.sa/club?lang=en"');
    expect(nonces(html)).toHaveLength(3);
    expect(page.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    asked = [];
    expect(await (await ask("/robots.txt", { env })).text()).toBe("User-agent: *\nDisallow: /\n");
    expect(asked).toHaveLength(0);
    const www = await front(siteOf()).fetch(new Request("https://www.micromobility.sa/club?x=1"), {}, ctx);
    expect([www.status, www.headers.get("location")]).toEqual([301, "https://micromobility.sa/club?x=1"]);
  });
});

describe("a rider's session through the front", () => {
  const json = (set: string[] = []) => () => { const h = new Headers({ "content-type": "application/json", "cache-control": "no-store" }); for (const c of set) h.append("set-cookie", c); return new Response("{}", { headers: h }); };
  it("is read under the browser's name, and a signed-in page is never kept", async () => {
    await ask("/club?lang=en", { cookie: `__Host-mm_acct=${S1}` });
    expect(asked[0].headers.get("cookie")).toBe(`mm_acct=${S1}`);
    await Promise.all(waits);
    expect(kept.size).toBe(0);
    // on a page that never reads the account it is not passed on, and the page is everyone's
    await ask("/about?lang=en", { cookie: `__Host-mm_acct=${S1}` });
    expect(asked[1].headers.get("cookie") || "").toBe("");
    await Promise.all(waits);
    expect(kept.size).toBe(1);
  });
  it("signs in and out under the browser's names, the API's answers otherwise as they were", async () => {
    const site = siteOf({ "/api/account": json([`mm_acct=${S1}; Path=/; Max-Age=2592000${ATTR}`, `mm_acct_next=; Path=/; Max-Age=0${ATTR}`]), "/api/health": json() });
    const res = await ask("/api/account", { method: "POST", site });
    expect(res.headers.getSetCookie()).toEqual([`__Host-mm_acct=${S1}; Path=/; Max-Age=2592000${ATTR}`, `__Host-mm_acct_next=; Path=/; Max-Age=0${ATTR}`]);
    expect(await res.text()).toBe("{}");
    expect(res.headers.get("content-security-policy-report-only")).toBeNull();
    expect((await ask("/api/health", { site })).headers.getSetCookie()).toEqual([]);
  });
  it("from before the change goes on until the change is over, and gets its new name with the next page", async () => {
    vi.useFakeTimers({ now: OLD_NAMES_UNTIL - 60_000, toFake: ["Date"] });
    const page = await ask("/club?lang=en", { cookie: `mm_acct=${S1}` });
    expect(asked[0].headers.get("cookie")).toBe(`mm_acct=${S1}`);
    expect(page.headers.getSetCookie()).toEqual([`__Host-mm_acct=${S1}; Path=/; Max-Age=2592000${ATTR}`, `mm_acct=; Path=/; Max-Age=0${ATTR}`]);
    vi.setSystemTime(OLD_NAMES_UNTIL);
    const late = await ask("/club?lang=en", { cookie: `mm_acct=${S1}` });
    expect(asked[1].headers.get("cookie")).toBeNull();
    expect(late.headers.getSetCookie()).toEqual([]);
  });
});

describe("an address with its language in front", () => {
  const go = async (path: string, headers: Record<string, string> = {}, env = {}) => { const r = await ask(path, { headers, env }); return { status: r.status, to: r.headers.get("location"), cookie: r.headers.get("set-cookie"), robots: r.headers.get("x-robots-tag") }; };
  it("is moved by the front itself to the page without it, in that language from then on", async () => {
    for (const [from, to, lang] of [["/ar", "/", "ar"], ["/ar/", "/", "ar"], ["/en/club", "/club", "en"], ["/ur/experiences/saturday-ride/2026-12-26-2/book/", "/experiences/saturday-ride/2026-12-26-2/book", "ur"], ["/ar/events?kind=yoga&month=2027-01", "/events?kind=yoga&month=2027-01", "ar"], ["/ar/community/registration?inv=0123456789abcdef", "/community/registration?inv=0123456789abcdef", "ar"]]) {
      expect(await go(from, { "sec-fetch-dest": "document" }), from).toMatchObject({ status: 307, to, cookie: `NEXT_LOCALE=${lang}; Path=/; Max-Age=31536000; SameSite=lax` });
    }
    expect((await go("/ar/club")).cookie).toContain("NEXT_LOCALE=ar"); // a browser that does not say what it asks for
    expect((await go("/ar/club?lang=de")).cookie).toContain("NEXT_LOCALE=de"); // the question in the address wins, as on the page
    expect(asked).toHaveLength(0); // never asked of the site
  });
  it("is moved without a cookie for a move inside the site, whose sum Next checks goes on with it", async () => {
    expect(await go("/ar/club?_rsc=1abc", { rsc: "1", "sec-fetch-dest": "empty" })).toMatchObject({ status: 307, to: "/club?_rsc=1abc", cookie: null });
    // opened as a page, asked for again by the offline helper: still a page the visitor opens
    expect((await go("/ar/club", { "sec-fetch-dest": "empty", "sec-fetch-mode": "navigate" })).cookie).toContain("NEXT_LOCALE=ar;");
    expect(asked).toHaveLength(0);
  });
  it("is left to the site where it is no plain move, and never leads to another site", async () => {
    const own = ["/ar/store", "/en/claim/0123456789abcdef0123456789abcdef", "/en/community", "/ar/Club", "/ar/club/x.png", "/ar//evil.example", "/ar/%5Cevil.example", "/ar/%2F%2Fevil.example", "/xx/club", "/arx", "/club"];
    for (const p of own) { const r = await ask(p); expect([r.status, r.headers.get("location")], p).toEqual([200, null]); }
    expect(asked).toHaveLength(own.length);
    await ask("/ar/club", { method: "POST" });
    expect(asked).toHaveLength(own.length + 1);
  });
  it("is still marked as staging's there", async () => {
    expect(await go("/ar/club", {}, { MM_ENV: "staging" })).toMatchObject({ status: 307, to: "/club", robots: "noindex, nofollow" });
  });
});
