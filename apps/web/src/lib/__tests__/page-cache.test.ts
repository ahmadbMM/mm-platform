import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ACCOUNT_FREE_PAGES, BROWSER_CACHE, NO_PAGE_CACHE, PAGE_STALE, firstVisitKey, pageCacheKey, pageLang, plainCanonical, servePage } from "../page-cache";

// The edge page cache (lib/page-cache.ts): which requests may be answered from a copy, and how.
const SITE = "https://micromobility.sa";
const get = (path: string, cookie = "", method = "GET") => new Request(SITE + path, { method, headers: cookie ? { cookie } : {} });

describe("pageCacheKey", () => {
  it("keys a page by its address, its language and the deploy", () => {
    expect(pageCacheKey(get("/club?lang=ar"), "v1")).toBe("https://page-cache.micromobility.sa/club?lang=ar&v=v1");
    expect(pageCacheKey(get("/club", "NEXT_LOCALE=de"), "v1")).toBe("https://page-cache.micromobility.sa/club?lang=de&v=v1");
    expect(pageCacheKey(get("/club?lang=ar", "NEXT_LOCALE=de"), "v1")).toContain("lang=ar"); // the address wins, as it does on the page
    expect(pageCacheKey(get("/club?lang=ar"), "v2")).toContain("v=v2");
  });
  it("never guesses a language: a first visit is rendered", () => {
    expect(pageCacheKey(get("/club"), "v1")).toBeNull();
    expect(pageCacheKey(get("/club", "NEXT_LOCALE=xx"), "v1")).toBeNull();
    expect(pageCacheKey(get("/club?lang=xx"), "v1")).toBeNull();
  });
  it("leaves signed-in visitors, staff previews and other queries alone", () => {
    expect(pageCacheKey(get("/club?lang=en", "mm_acct=abc"), "v1")).toBeNull();
    expect(pageCacheKey(get("/?lang=en", "NEXT_LOCALE=en; mm_preview=tok"), "v1")).toBeNull();
    // a pending account hand-off draws that account's name on the signed-out view: never kept
    expect(pageCacheKey(get("/club?lang=en", "NEXT_LOCALE=en; mm_acct_next=c1~tok"), "v1")).toBeNull();
    expect(pageCacheKey(get("/club?lang=en&tag=x"), "v1")).toBeNull();
    expect(pageCacheKey(get("/club?lang=en", "", "POST"), "v1")).toBeNull();
  });
  it("ignores tracking parameters: a shared link is the same page, under the same key", () => {
    expect(pageCacheKey(get("/club?lang=en&utm_source=ig&utm_medium=story"), "v1")).toBe("https://page-cache.micromobility.sa/club?lang=en&v=v1");
    expect(pageCacheKey(get("/club?fbclid=abc", "NEXT_LOCALE=ar"), "v1")).toBe("https://page-cache.micromobility.sa/club?lang=ar&v=v1");
    for (const q of ["gclid=1", "igshid=2", "mc_cid=3&mc_eid=4", "UTM_CAMPAIGN=x"]) expect(pageCacheKey(get(`/club?lang=en&${q}`), "v1"), q).toBe("https://page-cache.micromobility.sa/club?lang=en&v=v1");
    expect(pageCacheKey(get("/club?lang=en&utm=x"), "v1")).toBeNull(); // not one of them
    // an ad click (Google adds gad_source beside gclid, gbraid/wbraid on an iPhone) and a link shared from Instagram (igsh), TikTok, X, Bing
    for (const q of ["gclid=1&gad_source=1&gad_campaignid=22", "gbraid=x", "wbraid=x", "igsh=MzRlODBiNWFlZA==", "ttclid=1", "twclid=1", "msclkid=1", "srsltid=1", "sc_cid=1", "_gl=1*abc"]) {
      expect(pageCacheKey(get(`/club?lang=en&${q}`), "v1"), q).toBe("https://page-cache.micromobility.sa/club?lang=en&v=v1");
    }
    expect(pageCacheKey(get("/club?lang=en&gad=x"), "v1")).toBeNull();
  });
  it("draws a request with two language cookies: the key would read the first, the site the last", () => {
    expect(pageCacheKey(get("/experiences", "NEXT_LOCALE=ar; NEXT_LOCALE=en"), "v1")).toBeNull();
    expect(firstVisitKey(get("/experiences", "NEXT_LOCALE=ar; NEXT_LOCALE=en"), "v1")).toBeNull();
    expect(pageCacheKey(get("/experiences?lang=ar", "NEXT_LOCALE=ar; NEXT_LOCALE=en"), "v1")).toContain("lang=ar"); // the address decides, on the page too
  });
  it("keeps a move inside the site (Next's ?_rsc= request) under a key of its own, by what Next's headers say", () => {
    const rsc = (path: string, tree: string, headers: Record<string, string> = {}) => new Request(SITE + path, { headers: { cookie: "NEXT_LOCALE=ar", rsc: "1", "next-router-state-tree": tree, ...headers } });
    const a = pageCacheKey(rsc("/club?_rsc=abc12", "tree-from-home"), "v1");
    expect(a).toMatch(/^https:\/\/page-cache\.micromobility\.sa\/club\?lang=ar&v=v1&rsc=abc12\.[a-z0-9]+$/);
    expect(a).not.toBe(pageCacheKey(get("/club", "NEXT_LOCALE=ar"), "v1")); // never the page's own copy
    expect(pageCacheKey(rsc("/club?_rsc=abc12", "tree-from-home"), "v1")).toBe(a);
    expect(pageCacheKey(rsc("/club?_rsc=abc12", "tree-from-about"), "v1")).not.toBe(a); // asked from another page
    expect(pageCacheKey(rsc("/club?_rsc=abc12", "tree-from-home", { "next-router-prefetch": "1" }), "v1")).not.toBe(a);
    expect(pageCacheKey(get("/club?_rsc=abc12", "NEXT_LOCALE=ar"), "v1")).toBeNull(); // the parameter without Next's header is another query
    expect(pageCacheKey(rsc("/club?_rsc=abc12&tag=x", "t"), "v1")).toBeNull();
    expect(pageCacheKey(new Request(SITE + "/club?_rsc=abc12", { headers: { cookie: "NEXT_LOCALE=ar; mm_acct=a~b", rsc: "1" } }), "v1")).toBeNull(); // signed in
    expect(pageCacheKey(rsc("/account?_rsc=abc12", "t"), "v1")).toBeNull();
    expect(firstVisitKey(new Request(SITE + "/club", { headers: { rsc: "1" } }), "v1")).toBeNull(); // a language is never learnt from data
  });
  it("answers a signed-in rider from everyone's copy on a page that never reads the account, and nowhere else", () => {
    for (const p of ["/about", "/help", "/terms", "/privacy", "/journal", "/journal/chain-care", "/gallery", "/business", "/routes", "/bikes/road/carbon", "/ambassadors"]) {
      expect(pageCacheKey(get(`${p}?lang=en`, "mm_acct=a~b"), "v1"), p).toBe(`https://page-cache.micromobility.sa${p}?lang=en&v=v1`);
      expect(pageCacheKey(get(`${p}?lang=en`, "mm_acct=a~b; mm_preview=tok"), "v1"), p).toBeNull(); // a staff preview never
      expect(pageCacheKey(get(`${p}?lang=en`, "mm_acct_next=c1~tok"), "v1"), p).toBeNull(); // nor a pending hand-off
    }
    for (const p of ["/", "/experiences", "/club", "/results", "/live", "/merch", "/survey", "/signup", "/testimonials", "/events", "/aboutus", "/bikes/42"]) {
      expect(pageCacheKey(get(`${p}?lang=en`, "mm_acct=a~b"), "v1"), p).toBeNull();
    }
    expect(firstVisitKey(get("/about", "mm_acct=a~b"), "v1")).not.toBeNull();
    expect(firstVisitKey(get("/club", "mm_acct=a~b"), "v1")).toBeNull();
  });
  it("lists as account-free only pages whose server side never reads the request's cookies (the staff preview's aside)", () => {
    const src = resolve(__dirname, "../..");
    const file = (base: string) => [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((f) => existsSync(f) && statSync(f).isFile());
    const pagesUnder = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pagesUnder(join(dir, e.name)) : /^(?:page|layout)\.tsx$/.test(e.name) ? [join(dir, e.name)] : []));
    // one walk over all of them: every file a server component of these pages can come to
    const readers = (starts: string[]): string[] => {
      const seen = new Set<string>(), found: string[] = [], todo = [...starts];
      while (todo.length) {
        const f = todo.pop() as string;
        if (seen.has(f)) continue;
        seen.add(f);
        const code = readFileSync(f, "utf8");
        if (/from\s*["']next\/headers["']/.test(code) && !f.endsWith(join("lib", "page-state.ts"))) found.push(f.slice(src.length + 1));
        if (/^\s*["']use client["']/.test(code)) continue; // a browser component cannot read the request
        for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^import\s+)["']([@.][^"'\n]*)["']/gm)) {
          const to = m[1].startsWith("@/") ? file(join(src, m[1].slice(2))) : m[1].startsWith(".") ? file(resolve(dirname(f), m[1])) : undefined;
          if (to) todo.push(to);
        }
      }
      return found;
    };
    // lib/page-state.ts reads the staff preview's cookie alone, which is never kept
    expect(readFileSync(join(src, "lib/page-state.ts"), "utf8")).not.toMatch(/ACCOUNT_COOKIE|readAccount|getAccount/);
    const pages = ACCOUNT_FREE_PAGES.flatMap((name) => { const p = pagesUnder(join(src, "app/[locale]", name)); expect(p.length, name).toBeGreaterThan(0); return p; });
    expect(readers([join(src, "app/layout.tsx"), join(src, "app/[locale]/layout.tsx"), ...pages])).toEqual([]);
    // the walk does find a reader where there is one: the Club's page reads the account
    expect(readers([join(src, "app/[locale]/club/page.tsx")])).toContain("lib/account.ts");
  }, 30_000);
  it("never keeps the account page, the API, media, bike tag pages, forms or files", () => {
    for (const p of ["/account", "/api/account", "/media/home/x.jpg", "/b/42", "/bikes/42", "/bikes/000042/", "/petromin", "/community/registration", "/preview", "/en/club", "/robots.txt", "/_next/static/x.js"]) {
      expect(pageCacheKey(get(`${p}${p.includes("?") ? "&" : "?"}lang=en`), "v1"), p).toBeNull();
    }
  });
  it("never keeps an Ask page: the list, a page of questions or its big screen, in any language, signed in or not", () => {
    for (const p of ["/ask", "/ask/", "/ask/farm-ideas", "/ask/farm-ideas/", "/ask/farm-ideas/screen"]) {
      expect(pageCacheKey(get(`${p}?lang=en`), "v1"), p).toBeNull();
      expect(pageCacheKey(get(p, "NEXT_LOCALE=ar"), "v1"), p).toBeNull();
      expect(firstVisitKey(get(p), "v1"), p).toBeNull();
      expect(plainCanonical(get(p)), p).toBeNull();
    }
    expect(pageCacheKey(get("/ask/farm-ideas/screen?k=abcdef&lang=en"), "v1")).toBeNull();
    // a page whose name only starts the same way is a page like any other
    expect(pageCacheKey(get("/asking?lang=en"), "v1")).toBe("https://page-cache.micromobility.sa/asking?lang=en&v=v1");
  });
  it("a malformed cookie is read as written, never a 500 on every page", () => {
    expect(() => pageCacheKey(get("/club", "NEXT_LOCALE=%E0"), "v1")).not.toThrow();
    expect(pageCacheKey(get("/club", "NEXT_LOCALE=%E0"), "v1")).toBeNull(); // not a language: rendered
    expect(pageCacheKey(get("/club?lang=en", "mm_acct=%"), "v1")).toBeNull(); // still a signed-in visitor
    expect(pageCacheKey(get("/club", "NEXT_LOCALE=de; x=%"), "v1")).toBe("https://page-cache.micromobility.sa/club?lang=de&v=v1");
  });
  it("keeps the bike catalogue's pages, which only a staff edit changes", () => {
    for (const p of ["/bikes", "/bikes/road", "/bikes/road/carbon", "/bikes/road/carbon/alvas-da54"]) {
      expect(pageCacheKey(get(`${p}?lang=en`), "v1"), p).toBe(`https://page-cache.micromobility.sa${p}?lang=en&v=v1`);
    }
  });
});

describe("servePage", () => {
  const html = (body = "<html>page</html>", headers: Record<string, string> = {}) =>
    new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "set-cookie": "NEXT_LOCALE=ar; Path=/", "cache-control": "private, no-store", ...headers } });
  const fakeCache = () => {
    const m = new Map<string, Response>();
    return { m, match: async (k: string) => m.get(k)?.clone(), put: async (k: string, r: Response) => { m.set(k, r); }, delete: async (k: string) => m.delete(k) };
  };
  const ctx = () => { const waits: Promise<unknown>[] = []; return { waits, waitUntil: (p: Promise<unknown>) => { waits.push(p); } }; };

  it("renders once, then answers from the copy - without anyone's cookies, asked again by the browser but kept for Back", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async () => html()) };
    const c1 = ctx();
    const first = await servePage(get("/club?lang=ar"), { CF_VERSION_METADATA: { id: "v1" } }, c1, handler, cache);
    expect(first.headers.get("cache-control")).toBe(BROWSER_CACHE);
    expect(BROWSER_CACHE).not.toContain("no-store"); // no-store kept every page out of the back/forward cache
    expect(first.headers.get("set-cookie")).toContain("NEXT_LOCALE=ar"); // the visitor's own answer keeps its cookie
    expect(await first.text()).toBe("<html>page</html>");
    await Promise.all(c1.waits);
    const stored = [...cache.m.values()][0];
    expect(stored.headers.get("set-cookie")).toBeNull();
    expect(stored.headers.get("cache-control")).toBe(`public, max-age=${PAGE_STALE}`); // kept for a stale answer; fresh for a minute
    const again = await servePage(get("/club?lang=ar"), { CF_VERSION_METADATA: { id: "v1" } }, ctx(), handler, cache);
    expect(handler.fetch).toHaveBeenCalledTimes(1);
    expect(again.headers.get("x-mm-page-cache")).toBe("hit");
    expect(again.headers.get("cache-control")).toBe(BROWSER_CACHE);
    expect(again.headers.get("set-cookie")).toContain("NEXT_LOCALE=ar"); // ?lang= still becomes the visitor's language
  });
  it("keeps nothing but a whole HTML page, and is off with PAGE_CACHE=off", async () => {
    const cache = fakeCache();
    const redirect = { fetch: vi.fn(async () => new Response(null, { status: 307, headers: { location: "/" } })) };
    const c = ctx();
    await servePage(get("/club?lang=ar"), {}, c, redirect, cache);
    await Promise.all(c.waits);
    expect(cache.m.size).toBe(0);
    const handler = { fetch: vi.fn(async () => html()) };
    await servePage(get("/club?lang=ar"), { PAGE_CACHE: "off" }, ctx(), handler, cache);
    expect(cache.m.size).toBe(0);
  });
  it("leaves a page it may not keep as it was drawn: a signed-in visitor's keeps no-store", async () => {
    const handler = { fetch: vi.fn(async () => html()) };
    const res = await servePage(get("/club?lang=ar", "mm_acct=a~b"), {}, ctx(), handler, fakeCache());
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
  // 2026-11-09 08:00 UTC = 11:00 in Jeddah
  const T0 = Date.UTC(2026, 10, 9, 8, 0, 0);
  const env = { CF_VERSION_METADATA: { id: "v1" } };
  it("after its minute, answers from the copy at once and draws a fresh one behind it, one at a time", async () => {
    const cache = fakeCache();
    let n = 0;
    const handler = { fetch: vi.fn(async () => html(`<html lang="ar">page ${++n}</html>`)) };
    const c1 = ctx();
    await servePage(get("/club?lang=ar"), env, c1, handler, cache, T0);
    await Promise.all(c1.waits);
    const c2 = ctx();
    const later = await servePage(get("/club?lang=ar"), env, c2, handler, cache, T0 + 20 * 60 * 1000);
    expect(later.headers.get("x-mm-page-cache")).toBe("stale");
    expect(await later.text()).toBe('<html lang="ar">page 1</html>'); // no wait for a page to be drawn
    expect(later.headers.get("x-mm-stored")).toBeNull();
    const c3 = ctx();
    await servePage(get("/club?lang=ar"), env, c3, handler, cache, T0 + 20 * 60 * 1000); // a second visitor meanwhile
    await Promise.all([...c2.waits, ...c3.waits]);
    expect(handler.fetch).toHaveBeenCalledTimes(2); // one fresh drawing, not two
    const next = await servePage(get("/club?lang=ar"), env, ctx(), handler, cache, Date.now());
    expect(next.headers.get("x-mm-page-cache")).toBe("hit");
    expect(await next.text()).toBe('<html lang="ar">page 2</html>');
  });
  it("gives up a fresh drawing that never settles, and starts another once it is taken as lost", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async () => html('<html lang="en">page</html>')) };
    const c1 = ctx();
    await servePage(get("/journal?lang=en"), env, c1, handler, cache, T0);
    await Promise.all(c1.waits);
    handler.fetch.mockImplementation(() => new Promise<Response>(() => {})); // cut off: never settles
    const stale = (at: number) => servePage(get("/journal?lang=en"), env, ctx(), handler, cache, at);
    expect((await stale(T0 + 2 * 60 * 1000)).headers.get("x-mm-page-cache")).toBe("stale");
    expect(handler.fetch).toHaveBeenCalledTimes(2);
    await stale(T0 + 2 * 60 * 1000 + 10_000); // still drawing: not a second one
    expect(handler.fetch).toHaveBeenCalledTimes(2);
    await stale(T0 + 2 * 60 * 1000 + 40_000); // lost: drawn again
    expect(handler.fetch).toHaveBeenCalledTimes(3);
  });
  it("never answers with a copy older than six hours, or one drawn before midnight in Jeddah", async () => {
    const draw = async (stored: number, now: number) => {
      const cache = fakeCache();
      const handler = { fetch: vi.fn(async () => html()) };
      const c = ctx();
      await servePage(get("/club?lang=en"), env, c, handler, cache, stored);
      await Promise.all(c.waits);
      const res = await servePage(get("/club?lang=en"), env, ctx(), handler, cache, now);
      return { state: res.headers.get("x-mm-page-cache"), drawn: handler.fetch.mock.calls.length };
    };
    expect(await draw(T0, T0 + 5 * 3600 * 1000)).toEqual({ state: "stale", drawn: 2 }); // 16:00, same day: the copy, and a fresh one drawn behind it
    expect(await draw(T0, T0 + 7 * 3600 * 1000)).toEqual({ state: null, drawn: 2 }); // seven hours on
    const beforeMidnight = Date.UTC(2026, 10, 9, 20, 50); // 23:50 in Jeddah
    expect(await draw(beforeMidnight, beforeMidnight + 20 * 60 * 1000)).toEqual({ state: null, drawn: 2 }); // 00:10 the next day
  });
  it("answers a date's page and its booking steps from the copy only while fresh: they say live places", async () => {
    // ...and so do the lists that lead there (each date's places left, or fully booked): /experiences and a kind's dates
    // and a session's own page (/experiences/s/<id>), which says the same places and offers Book (full review 2026-12-24)
    for (const path of ["/experiences/saturday-ride/2026-12-12", "/experiences/saturday-ride/2026-12-12/book", "/experiences/s/2026-12-12-sat", "/experiences", "/experiences/saturday-ride"]) {
      const cache = fakeCache();
      const handler = { fetch: vi.fn(async () => html()) };
      const c = ctx();
      await servePage(get(`${path}?lang=en`), env, c, handler, cache, T0);
      await Promise.all(c.waits);
      expect((await servePage(get(`${path}?lang=en`), env, ctx(), handler, cache, T0 + 30_000)).headers.get("x-mm-page-cache")).toBe("hit");
      expect((await servePage(get(`${path}?lang=en`), env, ctx(), handler, cache, T0 + 20 * 60 * 1000)).headers.get("x-mm-page-cache")).toBeNull();
      expect(handler.fetch).toHaveBeenCalledTimes(2);
    }
  });
  it("lets a page taken down go from the next visit (switched off, Coming Soon, a hidden article), and keeps the copy through a database blip", async () => {
    const after = async (answer: () => Response) => {
      const cache = fakeCache();
      let n = 0;
      const handler = { fetch: vi.fn(async () => (++n === 1 ? html() : answer())) };
      const visit = async (at: number) => { const c = ctx(); const res = await servePage(get("/events?lang=en"), env, c, handler, cache, at); await Promise.all(c.waits); return res; };
      await visit(T0);
      const stale = await visit(T0 + 20 * 60 * 1000); // the old page at once; the fresh answer drawn behind it
      const next = await visit(T0 + 21 * 60 * 1000);
      return { first: stale.headers.get("x-mm-page-cache"), next: next.headers.get("x-mm-page-cache"), status: next.status };
    };
    const home = (headers: Record<string, string> = {}) => () => new Response(null, { status: 307, headers: { location: `${SITE}/`, ...headers } });
    expect(await after(home())).toEqual({ first: "stale", next: null, status: 307 }); // switched off, or Coming Soon: Home
    expect(await after(() => new Response("<html>not found</html>", { status: 404, headers: { "content-type": "text/html" } }))).toEqual({ first: "stale", next: null, status: 404 });
    expect(await after(() => new Response("down", { status: 503 }))).toEqual({ first: "stale", next: "stale", status: 200 });
    expect(await after(home({ [NO_PAGE_CACHE]: "1" }))).toEqual({ first: "stale", next: "stale", status: 200 }); // drawn without the site's state
  });
  it("answers a first visit from the copy in the language the site drew for the same browser languages, never a guessed one", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async (r: Request) => html(`<html lang="${/^ar/.test(r.headers.get("accept-language") || "") ? "ar" : "en"}" dir="ltr">club</html>`)) };
    const visit = (al: string) => new Request(SITE + "/club?utm_source=ig", { headers: { "accept-language": al } });
    const c1 = ctx();
    const firstAr = await servePage(visit("ar-SA,ar;q=0.9"), env, c1, handler, cache, T0);
    expect(firstAr.headers.get("x-mm-page-cache")).toBeNull(); // a header never seen: drawn
    await Promise.all(c1.waits);
    const again = await servePage(visit("ar-SA,ar;q=0.9"), env, ctx(), handler, cache, T0 + 1000);
    expect(again.headers.get("x-mm-page-cache")).toBe("hit");
    expect(await again.text()).toContain('lang="ar"');
    expect(again.headers.get("set-cookie")).toBeNull(); // the language stays the browser's, as when drawn
    // the same page for a visitor whose cookie says Arabic
    expect((await servePage(get("/club", "NEXT_LOCALE=ar"), env, ctx(), handler, cache, T0 + 1000)).headers.get("x-mm-page-cache")).toBe("hit");
    // other browser languages are drawn, then learnt in their turn
    const other = await servePage(visit("fr-FR"), env, ctx(), handler, cache, T0 + 1000);
    expect(other.headers.get("x-mm-page-cache")).toBeNull();
    expect(handler.fetch).toHaveBeenCalledTimes(2);
  });
  it("learns nothing from a page whose language cannot be read, and knows a page's language from its html tag", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async () => html("<html>no language</html>")) };
    const c = ctx();
    await servePage(new Request(SITE + "/club", { headers: { "accept-language": "de" } }), env, c, handler, cache, T0);
    await Promise.all(c.waits);
    expect(cache.m.size).toBe(0);
    expect(pageLang('<!DOCTYPE html><html lang="zh-Hans" dir="ltr" class="x">')).toBe("zh");
    expect(pageLang('<html dir="rtl" lang="ur">')).toBe("ur");
    expect(pageLang("<html>")).toBeNull();
    expect(firstVisitKey(get("/club", "NEXT_LOCALE=ar"), "v1")).toBeNull(); // not a first visit
    expect(firstVisitKey(get("/account"), "v1")).toBeNull();
    expect(firstVisitKey(get("/club", "mm_acct=x"), "v1")).toBeNull();
    expect(firstVisitKey(get("/club?tag=x"), "v1")).toBeNull();
  });
  it("draws a page that will be kept without the visitor's tracking parameters, and without the account on an account-free page", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async (r: Request) => html(undefined, { "x-asked": new URL(r.url).pathname })) };
    const c = ctx();
    await servePage(get("/club?lang=ar&fbclid=PERSON1&utm_source=ig&mc_eid=77"), env, c, handler, cache, T0);
    await Promise.all(c.waits);
    expect(handler.fetch.mock.calls[0][0].url).toBe(`${SITE}/club?lang=ar`);
    // behind a stale answer too
    const c2 = ctx();
    await servePage(get("/club?lang=ar&gclid=PERSON2"), env, c2, handler, cache, T0 + 20 * 60 * 1000);
    await Promise.all(c2.waits);
    expect(handler.fetch.mock.calls[1][0].url).toBe(`${SITE}/club?lang=ar`);
    // a page that is the visitor's own is asked for as it came
    await servePage(get("/club?lang=ar&fbclid=PERSON3", "mm_acct=a~b"), env, ctx(), handler, cache, T0);
    expect(handler.fetch.mock.calls[2][0].url).toContain("fbclid=PERSON3");
    // an account-free page: a signed-in rider's request is drawn without the account, and kept for everyone
    const c3 = ctx();
    const about = await servePage(get("/about?lang=en", "NEXT_LOCALE=en; mm_acct=a~b; x=1"), env, c3, handler, cache, T0);
    await Promise.all(c3.waits);
    expect(handler.fetch.mock.calls[3][0].headers.get("cookie")).toBe("NEXT_LOCALE=en; x=1");
    expect(about.headers.get("cache-control")).toBe(BROWSER_CACHE);
    expect((await servePage(get("/about?lang=en"), env, ctx(), handler, cache, T0 + 1000)).headers.get("x-mm-page-cache")).toBe("hit");
    expect((await servePage(get("/about?lang=en", "mm_acct=z~z"), env, ctx(), handler, cache, T0 + 1000)).headers.get("x-mm-page-cache")).toBe("hit");
  });
  it("keeps a move inside the site as its own copy: a page's data is never the answer to a request for the page", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async (r: Request) => (r.headers.get("rsc") === "1" ? new Response("0:data", { headers: { "content-type": "text/x-component" } }) : html())) };
    const move = () => new Request(`${SITE}/club?_rsc=abc12`, { headers: { cookie: "NEXT_LOCALE=ar", rsc: "1", "next-router-state-tree": "tree" } });
    const c = ctx();
    expect(await (await servePage(move(), env, c, handler, cache, T0)).text()).toBe("0:data");
    await Promise.all(c.waits);
    const again = await servePage(move(), env, ctx(), handler, cache, T0 + 1000);
    expect(again.headers.get("x-mm-page-cache")).toBe("hit");
    expect(again.headers.get("content-type")).toBe("text/x-component");
    expect(handler.fetch).toHaveBeenCalledTimes(1);
    const page = await servePage(get("/club", "NEXT_LOCALE=ar"), env, ctx(), handler, cache, T0 + 1000);
    expect(page.headers.get("x-mm-page-cache")).toBeNull();
    expect(await page.text()).toBe("<html>page</html>");
    // a whole page answered to a data request (or the reverse) is not kept
    const odd = fakeCache(), c2 = ctx();
    await servePage(move(), env, c2, { fetch: vi.fn(async () => html()) }, odd, T0);
    await Promise.all(c2.waits);
    expect(odd.m.size).toBe(0);
  });
  it("gives the copy in hand when the site cannot answer, and a plain page in English and Arabic when there is none", async () => {
    const page = (path: string, accept = "text/html,application/xhtml+xml") => new Request(SITE + path, { headers: { accept } });
    for (const fail of [async () => { throw new Error("Worker threw exception"); }, async () => new Response("error", { status: 500 })]) {
      const cache = fakeCache();
      let down = false;
      const handler = { fetch: vi.fn(async () => (down ? fail() : html('<html lang="en">kept</html>'))) };
      const c = ctx();
      // a date's page (never answered stale while the site is well) and a page whose copy is from yesterday
      await servePage(page("/experiences/saturday-ride/2026-12-12?lang=en"), env, c, handler, cache, T0);
      await servePage(page("/club?lang=en"), env, c, handler, cache, T0);
      await Promise.all(c.waits);
      down = true;
      const live = await servePage(page("/experiences/saturday-ride/2026-12-12?lang=en"), env, ctx(), handler, cache, T0 + 20 * 60 * 1000);
      expect([live.status, live.headers.get("x-mm-page-cache"), await live.text()]).toEqual([200, "stale", '<html lang="en">kept</html>']);
      const old = await servePage(page("/club?lang=en"), env, ctx(), handler, cache, T0 + 7 * 3600 * 1000);
      expect(old.status).toBe(200);
    }
    // no copy: a throw is the plain page, never kept; the site's own 5xx page stands
    const cache = fakeCache();
    const thrower = { fetch: vi.fn(async (): Promise<Response> => { throw new Error("down"); }) };
    const c = ctx();
    const res = await servePage(page("/club?lang=en"), env, c, thrower, cache, T0);
    await Promise.all(c.waits);
    expect([res.status, res.headers.get("cache-control"), res.headers.get("retry-after")]).toEqual([503, "no-store", "30"]);
    const text = await res.text();
    expect(text).toContain("Something went wrong");
    expect(text).toContain("حدث خطأ ما");
    expect(cache.m.size).toBe(0);
    expect((await servePage(page("/account"), env, ctx(), thrower, cache, T0)).status).toBe(503); // a page of the visitor's own too
    const own = await servePage(page("/club?lang=en"), env, ctx(), { fetch: vi.fn(async () => new Response("<html>the site's error page</html>", { status: 500, headers: { "content-type": "text/html" } })) }, cache, T0);
    expect([own.status, await own.text()]).toEqual([500, "<html>the site's error page</html>"]);
    // the API, a script's fetch and anything but a GET fail as they did
    await expect(servePage(get("/api/account"), env, ctx(), thrower, cache, T0)).rejects.toThrow("down");
    await expect(servePage(page("/api/account"), env, ctx(), thrower, cache, T0)).rejects.toThrow("down");
    await expect(servePage(new Request(`${SITE}/account`, { method: "POST" }), env, ctx(), thrower, cache, T0)).rejects.toThrow("down");
  });
  it("keeps a staff photo for an hour, by its address and size, so the site is not asked for each one", async () => {
    const cache = fakeCache();
    const CC = "public, max-age=3600, stale-while-revalidate=86400";
    const handler = { fetch: vi.fn(async (r: Request) => new Response(`photo ${new URL(r.url).search}`, { headers: { "content-type": "image/webp", "cache-control": CC } })) };
    const c = ctx();
    const first = await servePage(get("/media/home/x.jpg?w=640"), env, c, handler, cache, T0);
    expect(first.headers.get("x-mm-page-cache")).toBeNull();
    await Promise.all(c.waits);
    const [key, kept] = [...cache.m.entries()][0];
    expect(key).toBe("https://page-cache.micromobility.sa/__media/micromobility.sa/media/home/x.jpg?w=640");
    expect(kept.headers.get("cache-control")).toBe("public, max-age=3600");
    const again = await servePage(get("/media/home/x.jpg?w=640&utm_source=ig", "mm_acct=a~b"), env, ctx(), handler, cache, T0);
    expect([again.headers.get("x-mm-page-cache"), again.headers.get("cache-control"), again.headers.get("content-type"), await again.text()]).toEqual(["hit", CC, "image/webp", "photo ?w=640"]);
    expect(handler.fetch).toHaveBeenCalledTimes(1);
    await servePage(get("/media/home/x.jpg?w=1280"), env, ctx(), handler, cache, T0); // another size is another copy
    await servePage(get("/media/home/x.jpg?w=999"), env, ctx(), handler, cache, T0); // any other width is the photo itself
    expect(handler.fetch).toHaveBeenCalledTimes(3);
    // a photo that is not there, one that could not be fetched, a part of a file and staging's photos are not this copy
    const none = fakeCache(), c2 = ctx();
    await servePage(get("/media/home/gone.jpg"), env, c2, { fetch: vi.fn(async () => new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=60" } })) }, none, T0);
    await servePage(get("/media/home/slow.jpg"), env, c2, { fetch: vi.fn(async () => new Response("slow", { status: 504, headers: { "cache-control": "no-store" } })) }, none, T0);
    await servePage(new Request(`${SITE}/media/home/x.pdf`, { headers: { range: "bytes=0-99" } }), env, c2, handler, none, T0);
    await Promise.all(c2.waits);
    expect(none.m.size).toBe(0);
    const stg = await servePage(new Request("https://staging.micromobility.sa/media/home/x.jpg?w=640"), env, ctx(), handler, cache, T0);
    expect(stg.headers.get("x-mm-page-cache")).toBeNull();
  });
  it("never keeps a page drawn without the site's state (the proxy marks it)", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async () => html("<html>coming soon</html>", { [NO_PAGE_CACHE]: "1" })) };
    const c = ctx();
    await servePage(get("/?lang=en"), {}, c, handler, cache);
    await Promise.all(c.waits);
    expect(cache.m.size).toBe(0);
  });
});

describe("plainCanonical", () => {
  it("names a page's plain address as its canonical one when no language is asked for", () => {
    expect(plainCanonical(get("/"))).toBe("https://micromobility.sa/");
    expect(plainCanonical(get("/business"))).toBe("https://micromobility.sa/business");
    expect(plainCanonical(get("/business/"))).toBe("https://micromobility.sa/business");
    expect(plainCanonical(get("/club?utm_source=instagram"))).toBe("https://micromobility.sa/club");
  });
  it("leaves a language's address, the account, the API and files as the page wrote them", () => {
    for (const p of ["/?lang=ar", "/club?lang=en", "/account", "/account/stats", "/api/health", "/media/home/x.jpg", "/robots.txt", "/preview"]) {
      expect(plainCanonical(get(p)), p).toBeNull();
    }
  });
});
