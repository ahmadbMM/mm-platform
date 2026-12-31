import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ACCOUNT_FREE_PAGES, BROWSER_CACHE, FORM_PAGES, NO_PAGE_CACHE, PAGE_STALE, firstVisitKey, pageCacheKey, pageLang, plainCanonical, servePage } from "../page-cache";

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
    // the browser's own names for them, which the front changes before it asks here (lib/cookie-names.ts), all the same
    for (const c of ["__Host-mm_acct=a~b", "__Host-mm_acct_next=c1~tok"]) for (const p of ["/club?lang=en", "/about?lang=en"]) expect(pageCacheKey(get(p, c), "v1"), p + c).toBeNull();
    expect(pageCacheKey(get("/club?lang=en&tag=x"), "v1")).toBeNull();
    expect(pageCacheKey(get("/club?lang=en", "", "POST"), "v1")).toBeNull();
    expect(pageCacheKey(get("/.well-known/change-password?lang=en"), "v1")).toBeNull(); // a redirect to the password page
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
    expect(a).toBe("https://page-cache.micromobility.sa/club?lang=ar&v=v1&rsc=tree-from-home%0A%0A");
    expect(a).not.toBe(pageCacheKey(get("/club", "NEXT_LOCALE=ar"), "v1")); // never the page's own copy
    expect(pageCacheKey(rsc("/club?_rsc=abc12", "tree-from-home"), "v1")).toBe(a);
    expect(pageCacheKey(rsc("/club?_rsc=abc12", "tree-from-about"), "v1")).not.toBe(a); // asked from another page
    expect(pageCacheKey(rsc("/club?_rsc=abc12", "tree-from-home", { "next-router-prefetch": "1" }), "v1")).not.toBe(a);
    expect(pageCacheKey(rsc("/club?_rsc=abc12", "tree-from-home", { "next-router-segment-prefetch": "/_tree" }), "v1")).not.toBe(a);
    // the page the visitor is on, and Next's sum of its headers, are not part of the answer: one copy for every page it is asked from
    expect(pageCacheKey(rsc("/club?_rsc=zz9", "tree-from-home", { "next-url": "/ar/about" }), "v1")).toBe(a);
    expect(pageCacheKey(get("/club?_rsc=abc12", "NEXT_LOCALE=ar"), "v1")).toBeNull(); // the parameter without Next's header is another query
    expect(pageCacheKey(rsc("/club?_rsc=abc12&tag=x", "t"), "v1")).toBeNull();
  });
  it("never keeps a move inside the site for a visitor whose page is their own, or to a page answered each time", () => {
    const move = (path: string, cookie = "") => new Request(`${SITE}${path}?_rsc=abc12`, { headers: { rsc: "1", "next-router-state-tree": "t", ...(cookie ? { cookie } : {}) } });
    for (const own of ["mm_acct=a~b", "mm_preview=tok", "mm_acct_next=c1~tok"]) {
      for (const lang of ["", "NEXT_LOCALE=ar; "]) {
        expect(pageCacheKey(move("/club", lang + own), "v1"), lang + own).toBeNull();
        expect(firstVisitKey(move("/club", lang + own), "v1"), lang + own).toBeNull();
      }
    }
    for (const p of ["/account", "/account/contact", "/bookings", "/feedback", "/login", "/preview", "/ask", "/ask/farm-ideas", "/bikes/42", "/testimonials/write", "/api/account", "/en/club"]) {
      expect(pageCacheKey(move(p, "NEXT_LOCALE=ar"), "v1"), p).toBeNull();
      expect(firstVisitKey(move(p), "v1"), p).toBeNull();
    }
  });
  it("may leave next-url out of a move's key only while no route of the site intercepts another", () => {
    const app = resolve(__dirname, "../../app");
    const folders = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => [e.name, ...folders(join(dir, e.name))]);
    expect(folders(app).filter((n) => /^\(\.{1,3}\)/.test(n))).toEqual([]);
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
    const forms = FORM_PAGES.map((p) => join(src, "app/[locale]", p, "page.tsx"));
    expect(readers([join(src, "app/layout.tsx"), join(src, "app/[locale]/layout.tsx"), ...pages, ...forms])).toEqual([]);
    // nor does a form's page read the questions in its address, which its key and its drawing leave out
    for (const f of [...forms, join(src, "components/forms/FormPage.tsx")]) expect(readFileSync(f, "utf8"), f).not.toMatch(/searchParams/);
    // the walk does find a reader where there is one: the Club's page reads the account
    expect(readers([join(src, "app/[locale]/club/page.tsx")])).toContain("lib/account.ts");
  }, 30_000);
  it("never keeps the account page, the API, media, bike tag pages or files", () => {
    for (const p of ["/account", "/api/account", "/media/home/x.jpg", "/b/42", "/bikes/42", "/bikes/000042/", "/preview", "/en/club", "/robots.txt", "/_next/static/x.js"]) {
      expect(pageCacheKey(get(`${p}${p.includes("?") ? "&" : "?"}lang=en`), "v1"), p).toBeNull();
    }
  });
  it("keeps a registration form's first screen for everyone, signed in or not, whatever its address asks", () => {
    for (const p of FORM_PAGES) {
      const key = `https://page-cache.micromobility.sa${p}?lang=en&v=v1`;
      expect(pageCacheKey(get(`${p}?lang=en`), "v1"), p).toBe(key);
      expect(pageCacheKey(get(p, "NEXT_LOCALE=en; mm_acct=a~b"), "v1"), p).toBe(key);
      // an invitation, a one-time code, an application's own link: read by the form in the browser, never part of a key
      for (const q of ["inv=0123456789abcdef", "code=secret&lang=en", "track=secret", "locker=7&from=ig"]) expect(pageCacheKey(get(`${p}?${q}`, "NEXT_LOCALE=en"), "v1"), q).toBe(key);
      expect(firstVisitKey(get(`${p}?code=secret`), "v1"), p).not.toMatch(/secret/);
      // a staff preview and a waiting hand-off are still drawn, and so is a language the site does not have
      for (const c of ["mm_preview=t", "mm_acct_next=c1~t"]) expect(pageCacheKey(get(`${p}?lang=en`, c), "v1"), p + c).toBeNull();
      expect(pageCacheKey(get(`${p}?lang=xx&inv=1`), "v1"), p).toBeNull();
      expect(firstVisitKey(get(`${p}?lang=xx&inv=1`), "v1"), p).toBeNull();
      // a move inside the site keeps its questions, and is drawn with them
      expect(pageCacheKey(new Request(`${SITE}${p}?inv=1&_rsc=x`, { headers: { cookie: "NEXT_LOCALE=en", rsc: "1" } }), "v1"), p).toBeNull();
    }
    // only the forms' own addresses: one with a slash at its end is redirected by the site with its questions, a locker's tag and a page's questions elsewhere are as they were
    for (const p of ["/community/registration/", "/saturday/", "/lockers/7", "/club", "/about"]) expect(pageCacheKey(get(`${p}?lang=en&inv=1`), "v1"), p).toBeNull();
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
  // 2026-11-09 08:00 UTC = 11:00 in Jeddah
  const T0 = Date.UTC(2026, 10, 9, 8, 0, 0);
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
  it("keeps a page that is sent in pieces whole, sends each piece on at once, and never keeps one cut off midway", async () => {
    // a cache that reads the copy to its end, as Cloudflare's does, and refuses one that breaks off
    const m = new Map<string, string>();
    const cache = { match: async (k: string) => (m.has(k) ? new Response(m.get(k), { headers: { "content-type": "text/html", "x-mm-stored": String(T0) } }) : undefined), put: async (k: string, r: Response) => { m.set(k, await r.text()); }, delete: async (k: string) => m.delete(k) };
    const pieces = (end: (c: ReadableStreamDefaultController<Uint8Array>) => void) => {
      let c!: ReadableStreamDefaultController<Uint8Array>;
      const send = (t: string) => c.enqueue(new TextEncoder().encode(t));
      const body = new ReadableStream<Uint8Array>({ start(x) { c = x; } });
      return { body, send, end: () => end(c) };
    };
    const ask = async (page: ReturnType<typeof pieces>, w: ReturnType<typeof ctx>) => servePage(get("/experiences/yoga/2026-12-12?lang=en"), { CF_VERSION_METADATA: { id: "v1" } }, w, { fetch: async () => new Response(page.body, { headers: { "content-type": "text/html; charset=utf-8" } }) }, cache, T0);
    const cut = pieces((c) => c.error(new Error("cut off"))), c1 = ctx();
    const broken = (await ask(cut, c1)).body!.getReader();
    cut.send("<html>frame");
    await broken.read();
    cut.end();
    await expect(broken.read()).rejects.toThrow("cut off");
    await Promise.all(c1.waits);
    expect(m.size).toBe(0);
    const page = pieces((c) => c.close()), c2 = ctx();
    const visitor = (await ask(page, c2)).body!.getReader();
    page.send("<html>frame");
    expect(new TextDecoder().decode((await visitor.read()).value)).toBe("<html>frame"); // while the rest is still being read
    expect(m.size).toBe(0);
    page.send(" the late part</html>");
    page.end();
    await Promise.all(c2.waits);
    expect([...m.values()]).toEqual(["<html>frame the late part</html>"]);
  });
  it("draws a form's kept page without the visitor's own code, link or account, and gives it to the next one", async () => {
    const cache = fakeCache(), handler = { fetch: vi.fn(async (req: Request) => html(`<html>${new URL(req.url).search}${req.headers.get("cookie")}</html>`)) }, c = ctx();
    const env = { CF_VERSION_METADATA: { id: "v1" } };
    await servePage(get("/community/registration?lang=ar&code=secret1&track=secret2&utm_source=ig", "NEXT_LOCALE=en; mm_acct=a~b"), env, c, handler, cache);
    await Promise.all(c.waits);
    const next = await servePage(get("/community/registration?lang=ar&inv=0123456789abcdef"), env, ctx(), handler, cache);
    expect(next.headers.get("x-mm-page-cache")).toBe("hit");
    expect(await next.text()).toBe("<html>?lang=arNEXT_LOCALE=en</html>");
    expect(handler.fetch).toHaveBeenCalledTimes(1);
  });
  it("sends a form's address with a slash at its end to the site whole: its redirect keeps the invitation, the code, the locker", async () => {
    for (const p of ["/community/registration/?inv=0123456789abcdef", "/saturday/?code=SAT-1", "/lockers/?locker=7"]) for (const cookie of ["", "NEXT_LOCALE=en"]) {
      const handler = { fetch: vi.fn(async (req: Request) => { const u = new URL(req.url); return new Response(null, { status: 301, headers: { location: u.pathname.replace(/\/$/, "") + u.search } }); }) };
      expect(pageCacheKey(get(p, cookie), "v1"), p).toBeNull();
      const cache = fakeCache(), c = ctx();
      const res = await servePage(get(p, cookie), { CF_VERSION_METADATA: { id: "v1" } }, c, handler, cache);
      await Promise.all(c.waits);
      expect(res.headers.get("location"), p).toBe(p.replace("/?", "?"));
      expect(cache.m.size, p).toBe(0);
    }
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
  it("answers Home from an old copy for ten minutes, not six hours: its Coming up offers Book on the next dates", async () => {
    const visit = async (path: string, minutes: number) => {
      const cache = fakeCache(), c = ctx(), handler = { fetch: async () => html() };
      await servePage(get(path), env, c, handler, cache, T0);
      await Promise.all(c.waits);
      return (await servePage(get(path), env, ctx(), handler, cache, T0 + minutes * 60_000)).headers.get("x-mm-page-cache");
    };
    expect([await visit("/?lang=en", 5), await visit("/?lang=en", 11), await visit("/club?lang=en", 20)]).toEqual(["stale", null, "stale"]);
  });
  it("answers a date's page and its booking steps from the copy only while fresh: they say live places", async () => {
    // ...and so do the lists that lead there (each date's places left, or fully booked): /experiences, /events (the same list
    // as a calendar) and a kind's dates; a day's later session has its date with -2; and a session's own page
    // (/experiences/s/<id>), which says the same places and offers Book
    for (const path of ["/experiences/saturday-ride/2026-12-12", "/experiences/saturday-ride/2026-12-12/book", "/experiences/pool/2026-12-05-2", "/experiences/pool/2026-12-05-2/book", "/experiences/s/2026-12-12-sat", "/experiences", "/experiences/saturday-ride", "/events"]) {
      const cache = fakeCache();
      const handler = { fetch: vi.fn(async () => html()) };
      const c = ctx();
      await servePage(get(`${path}?lang=en`), env, c, handler, cache, T0);
      await Promise.all(c.waits);
      expect((await servePage(get(`${path}?lang=en`), env, ctx(), handler, cache, T0 + 30_000)).headers.get("x-mm-page-cache"), path).toBe("hit");
      expect((await servePage(get(`${path}?lang=en`), env, ctx(), handler, cache, T0 + 20 * 60 * 1000)).headers.get("x-mm-page-cache"), path).toBeNull();
      expect(handler.fetch).toHaveBeenCalledTimes(2);
    }
  });
  it("lets a page taken down go from the next visit (switched off, Coming Soon, a hidden article), and keeps the copy through a database blip", async () => {
    const after = async (answer: () => Response) => {
      const cache = fakeCache();
      let n = 0;
      const handler = { fetch: vi.fn(async () => (++n === 1 ? html() : answer())) };
      const visit = async (at: number) => { const c = ctx(); const res = await servePage(get("/club?lang=en"), env, c, handler, cache, at); await Promise.all(c.waits); return res; };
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
    // a list of languages too long to be told from another: drawn, and nothing learnt from it
    const many = (last: string) => new Request(SITE + "/club", { headers: { "accept-language": `${"en-GB;q=0.1,".repeat(17)}${last}` } });
    expect([firstVisitKey(many("ar"), "v1"), firstVisitKey(many("de"), "v1")]).toEqual([null, null]);
    expect(firstVisitKey(new Request(SITE + "/club", { headers: { "accept-language": "en-GB,en;q=0.9,ar;q=0.8" } }), "v1")).toContain("?al=en-gb%2Cen%3Bq%3D0.9%2Car%3Bq%3D0.8&v=v1");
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
  it("answers a first visitor's move inside the site from the copy too, in the language learnt from the page, and never learns one from data", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async (r: Request) => (r.headers.get("rsc") === "1"
      ? new Response(`0:data ${r.headers.get("accept-language")}`, { headers: { "content-type": "text/x-component" } })
      : html(`<html lang="${/^ar/.test(r.headers.get("accept-language") || "") ? "ar" : "en"}">club</html>`))) };
    // no language cookie: a first visit sets none (next-intl keeps one only for a language other than the browser's)
    const move = (al: string, headers: Record<string, string> = {}) => new Request(`${SITE}/events?_rsc=abc12`, { headers: { rsc: "1", "next-router-state-tree": "tree", "accept-language": al, ...headers } });
    const ask = async (req: Request) => { const c = ctx(); const res = await servePage(req, env, c, handler, cache, T0); await Promise.all(c.waits); return res; };
    // nothing drawn yet for these languages: drawn, nothing kept and nothing learnt
    expect((await ask(move("ar-SA,ar;q=0.9"))).headers.get("x-mm-page-cache")).toBeNull();
    expect(cache.m.size).toBe(0);
    await ask(new Request(`${SITE}/club`, { headers: { "accept-language": "ar-SA,ar;q=0.9" } })); // the page they opened
    expect((await ask(move("ar-SA,ar;q=0.9"))).headers.get("x-mm-page-cache")).toBeNull(); // the first click to it is drawn, and kept
    const again = await ask(move("ar-SA,ar;q=0.9", { "next-url": "/ar/about" })); // the next visitor's, from any page
    expect([again.headers.get("x-mm-page-cache"), await again.text()]).toEqual(["hit", "0:data ar-SA,ar;q=0.9"]);
    expect(again.headers.get("set-cookie")).toBeNull();
    // the same copy as a visitor's whose cookie says Arabic; another language's is its own
    const cookie = new Request(`${SITE}/events?_rsc=abc12`, { headers: { rsc: "1", "next-router-state-tree": "tree", cookie: "NEXT_LOCALE=ar" } });
    expect((await ask(cookie)).headers.get("x-mm-page-cache")).toBe("hit");
    expect((await ask(move("en-GB"))).headers.get("x-mm-page-cache")).toBeNull();
    // a short key, however long the router's tree
    for (const k of cache.m.keys()) expect(k.length, k).toBeLessThan(200);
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
  it("answers a move inside the site from its copy for the minute alone, never older, not even when the site fails: Next then loads the page itself", async () => {
    const move = () => new Request(`${SITE}/club?_rsc=abc12`, { headers: { cookie: "NEXT_LOCALE=ar", rsc: "1", "next-router-state-tree": "tree" } });
    for (const fail of [async (): Promise<Response> => { throw new Error("down"); }, async () => new Response("error", { status: 500 })]) {
      const cache = fakeCache();
      let n = 0, down = false;
      const handler = { fetch: vi.fn(async (r: Request) => (down ? fail() : r.headers.get("rsc") === "1" ? new Response(`0:"drawn ${++n}"`, { headers: { "content-type": "text/x-component" } }) : html('<html lang="ar">kept</html>'))) };
      const visit = async (r: Request, at: number) => { const c = ctx(); const res = await servePage(r, env, c, handler, cache, at); await Promise.all(c.waits); return res; };
      await visit(move(), T0);
      expect([...cache.m.values()][0].headers.get("cache-control")).toBe("public, max-age=60"); // the edge drops it then
      await visit(get("/club", "NEXT_LOCALE=ar"), T0);
      expect(await (await visit(move(), T0 + 60_000)).text()).toBe('0:"drawn 1"');
      const later = await visit(move(), T0 + 20 * 60 * 1000); // a page would be answered from the copy here, a fresh one behind it
      expect([later.headers.get("x-mm-page-cache"), await later.text()]).toEqual([null, '0:"drawn 2"']);
      down = true;
      const at = T0 + 40 * 60 * 1000;
      const failed = await servePage(move(), env, ctx(), handler, cache, at).then((r) => String(r.status), (e: Error) => e.message);
      expect(["500", "down"]).toContain(failed);
      const page = await visit(get("/club", "NEXT_LOCALE=ar"), at); // what Next asks for next: the page, which still has its copy
      expect([page.status, page.headers.get("x-mm-page-cache"), await page.text()]).toEqual([200, "stale", '<html lang="ar">kept</html>']);
    }
  });
  it("never keeps a move's data with an error, a page not found or a redirect in it (Next answers those 200), and keeps nobody waiting to find out", async () => {
    const move = () => new Request(`${SITE}/bikes?_rsc=abc12`, { headers: { cookie: "NEXT_LOCALE=en", rsc: "1", "next-router-state-tree": "tree" } });
    const data = (body: BodyInit) => new Response(body, { headers: { "content-type": "text/x-component" } });
    const kept = async (body: string) => {
      const cache = fakeCache(), c = ctx();
      const res = await servePage(move(), env, c, { fetch: vi.fn(async () => data(body)) }, cache, T0);
      const text = await res.text();
      await Promise.all(c.waits);
      return { text, copies: cache.m.size };
    };
    const rows = '0:{"b":"v1","f":[["","$L1"]]}\n1:["$","main",null,{}]\n';
    for (const digest of ["1234567890", "", "NEXT_HTTP_ERROR_FALLBACK;404", "NEXT_REDIRECT;replace;/;307;"]) {
      const body = `${rows}3:E${JSON.stringify({ digest })}\n`;
      expect(await kept(body), digest).toEqual({ text: body, copies: 0 }); // the visitor's own answer is as the site gave it
    }
    expect((await kept(`${rows}2:T4,text1f:E{"digest":"9"}\n`)).copies).toBe(0); // a long text's row ends with no new line
    // the same words written on a page are text in its data, their quotes escaped
    const said = `${rows}2:["$","p",null,{"children":${JSON.stringify('3:E{"digest":"1"}')}}]\n`;
    expect(await kept(said)).toEqual({ text: said, copies: 1 });
    // the answer is given while its data is still coming; the copy is made once all of it has
    let coming!: ReadableStreamDefaultController<Uint8Array>;
    const slow = new ReadableStream<Uint8Array>({ start: (s) => { coming = s; } });
    const bytes = (s: string) => new TextEncoder().encode(s);
    coming.enqueue(bytes(rows));
    const cache = fakeCache(), c = ctx();
    const res = await servePage(move(), env, c, { fetch: vi.fn(async () => data(slow)) }, cache, T0);
    expect(new TextDecoder().decode((await res.body!.getReader().read()).value)).toBe(rows);
    expect(cache.m.size).toBe(0);
    coming.enqueue(bytes('2:"end"\n'));
    coming.close();
    await Promise.all(c.waits);
    expect(await [...cache.m.values()][0].text()).toBe(`${rows}2:"end"\n`);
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
    expect(text).toContain("حدث خلل لدينا");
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
    // every width a photo route answers is a copy of its own (staging's gives 320 and 1600 files of their own too)
    const sizes = fakeCache(), c3 = ctx(), widths = ["", "?w=320", "?w=640", "?w=1280", "?w=1600"];
    for (const w of widths) await servePage(get(`/media/home/x.jpg${w}`), env, c3, handler, sizes, T0);
    await Promise.all(c3.waits);
    for (const w of widths) {
      const res = await servePage(get(`/media/home/x.jpg${w}`), env, ctx(), handler, sizes, T0);
      expect([res.headers.get("x-mm-page-cache"), await res.text()], w).toEqual(["hit", `photo ${w}`]);
    }
  });
  it("answers a browser's \"has it changed?\" about a photo with a 304 and no body, from the copy or from the site, and keeps the whole photo either way", async () => {
    const CC = "public, max-age=3600, stale-while-revalidate=86400", ETAG = '"abc123"', MOD = "Tue, 01 Dec 2026 10:00:00 GMT";
    // the site as its route answers (app/media/[...path]/route.ts): asked the question, a 304 of its own, which has nothing to keep
    const site = () => vi.fn(async (r: Request) => (r.headers.has("if-none-match") || r.headers.has("if-modified-since")
      ? new Response(null, { status: 304, headers: { etag: ETAG, "cache-control": CC } })
      : new Response("photo bytes", { headers: { "content-type": "image/webp", "content-length": "11", "cache-control": CC, etag: ETAG, "last-modified": MOD } })));
    const ask = (h: Record<string, string> = {}) => new Request(`${SITE}/media/home/x.jpg?w=640`, { headers: h });
    const same: Record<string, string>[] = [{ "if-none-match": ETAG }, { "if-none-match": `W/${ETAG}` }, { "if-none-match": `"zzz", ${ETAG}` }, { "if-none-match": "*" }, { "if-modified-since": MOD }];
    const other: Record<string, string>[] = [{ "if-none-match": '"old"' }, { "if-none-match": '"old"', "if-modified-since": MOD }, { "if-modified-since": "Mon, 30 Nov 2026 10:00:00 GMT" }];
    for (const h of [...same, ...other]) {
      const cache = fakeCache(), fetch = site(), c = ctx(), changed = other.includes(h), told = JSON.stringify(h);
      // no copy yet: the site is asked for the photo itself, the browser's question is answered from it, and it is kept whole
      const miss = await servePage(ask(h), env, c, { fetch }, cache, T0);
      expect([miss.status, await miss.text(), miss.headers.get("etag"), miss.headers.get("cache-control")], told).toEqual([changed ? 200 : 304, changed ? "photo bytes" : "", ETAG, CC]);
      if (!changed) expect(miss.headers.get("content-length")).toBeNull();
      await Promise.all(c.waits);
      const whole = await servePage(ask(), env, ctx(), { fetch }, cache, T0);
      expect([whole.status, whole.headers.get("x-mm-page-cache"), await whole.text()], told).toEqual([200, "hit", "photo bytes"]);
      // and from the copy
      const hit = await servePage(ask(h), env, ctx(), { fetch }, cache, T0);
      expect([hit.status, hit.headers.get("x-mm-page-cache"), await hit.text(), hit.headers.get("etag"), hit.headers.get("cache-control")], told).toEqual([changed ? 200 : 304, "hit", changed ? "photo bytes" : "", ETAG, CC]);
      expect(fetch).toHaveBeenCalledTimes(1);
    }
    // a photo that is not there is said so, whatever the browser holds
    const none = await servePage(ask({ "if-none-match": ETAG }), env, ctx(), { fetch: vi.fn(async () => new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=60" } })) }, fakeCache(), T0);
    expect(none.status).toBe(404);
  });
  it("never keeps a page drawn without the site's state (the proxy marks it)", async () => {
    const cache = fakeCache();
    const handler = { fetch: vi.fn(async () => html("<html>coming soon</html>", { [NO_PAGE_CACHE]: "1" })) };
    const c = ctx();
    await servePage(get("/?lang=en"), {}, c, handler, cache);
    await Promise.all(c.waits);
    expect(cache.m.size).toBe(0);
  });
  it("names every stylesheet of a kept page's head in its Link header, once, beside what the site sent", async () => {
    const cache = fakeCache();
    const page = '<html lang="en"><head><link rel="stylesheet" href="/_next/static/chunks/a.css" data-precedence="next"/><link rel="stylesheet" href="/_next/static/chunks/b.css" data-precedence="next"/></head><body><link rel="stylesheet" href="/_next/static/chunks/late.css"/></body></html>';
    const font = '</_next/static/media/f.woff2>; rel=preload; as="font"; crossorigin=""; type="font/woff2"';
    const handler = { fetch: vi.fn(async () => html(page, { link: `${font}, </_next/static/chunks/a.css>; rel=preload; as="style"` })) };
    const c = ctx();
    await servePage(get("/club?lang=en"), env, c, handler, cache, T0);
    await Promise.all(c.waits);
    const kept = await servePage(get("/club?lang=en"), env, ctx(), handler, cache, T0 + 1000);
    expect(kept.headers.get("link")).toBe(`${font}, </_next/static/chunks/a.css>; rel=preload; as="style", </_next/static/chunks/b.css>; rel=preload; as="style"`);
    expect(await kept.text()).toBe(page);
  });

  // The store every data centre shares (Workers KV, the front's PAGES_KV binding): a second fakeCache is another city.
  const fakeStore = () => {
    const m = new Map<string, string>();
    return { m, get: vi.fn(async (k: string) => m.get(k) ?? null), put: vi.fn(async (k: string, v: string) => { m.set(k, v); }), delete: vi.fn(async (k: string) => { m.delete(k); }) };
  };
  const slow = () => new Promise<Response>(() => {}); // the site starting on a cold machine: no answer yet
  const SECRET = { "set-cookie": "NEXT_LOCALE=ar; Path=/" };
  /** One city draws a page at T0 with the store bound: what the store holds after. */
  const drawnElsewhere = async (path: string, store: ReturnType<typeof fakeStore>, body = '<html lang="ar">kept</html>', headers: Record<string, string> = {}) => {
    const c = ctx();
    await servePage(new Request(SITE + path, { headers }), { ...env, PAGES_KV: store }, c, { fetch: async () => html(body, SECRET) }, fakeCache(), T0);
    await Promise.all(c.waits);
  };
  it("answers a quiet city's first visitor from the copy another city keeps, while the page is drawn for the next", async () => {
    const store = fakeStore();
    await drawnElsewhere("/club?lang=ar", store);
    expect([...store.m.keys()]).toEqual(["https://page-cache.micromobility.sa/club?lang=ar&v=v1"]);
    expect([...store.m.values()][0]).not.toMatch(/set-cookie/i);
    expect(store.put.mock.calls[0]).toEqual([expect.any(String), expect.any(String), { expirationTtl: PAGE_STALE }]);
    // another city, twenty minutes on, the site cold
    const here = fakeCache(), at = T0 + 20 * 60_000, c = ctx();
    let answer: (r: Response) => void = () => {};
    const handler = { fetch: vi.fn(() => new Promise<Response>((r) => { answer = r; })) };
    const res = await servePage(get("/club?lang=ar"), { ...env, PAGES_KV: store }, c, handler, here, at);
    expect([res.headers.get("x-mm-page-cache"), res.headers.get("cache-control"), res.headers.get("x-mm-stored"), await res.text()]).toEqual(["shared", BROWSER_CACHE, null, '<html lang="ar">kept</html>']);
    expect(res.headers.get("set-cookie")).toContain("NEXT_LOCALE=ar"); // ?lang= still becomes the visitor's language
    // a second visitor before the page is drawn: from this city's own copy now, and nothing more is asked of the site
    const second = await servePage(get("/club?lang=ar"), { ...env, PAGES_KV: store }, ctx(), handler, here, at + 500);
    expect([second.headers.get("x-mm-page-cache"), handler.fetch.mock.calls.length]).toEqual(["stale", 1]);
    // the page arrives: kept here and for every city
    answer(html('<html lang="ar">fresh</html>'));
    await Promise.all(c.waits);
    await new Promise((r) => setTimeout(r, 5));
    expect(await (await servePage(get("/club?lang=ar"), { ...env, PAGES_KV: store }, ctx(), handler, here, at + 5_000)).text()).toBe('<html lang="ar">fresh</html>');
    expect([...store.m.values()][0]).toContain("fresh");
  });
  it("never waits for the store: the page drawn first answers, and a store that is slow, broken or empty changes nothing", async () => {
    const stores = [
      { get: () => new Promise<string | null>(() => {}), put: async () => {}, delete: async () => {} },
      { get: async () => { throw new Error("KV is down"); }, put: async () => { throw new Error("KV is full"); }, delete: async () => {} },
      { get: async () => null, put: async () => {}, delete: async () => {} },
      { get: async () => "not a copy", put: async () => {}, delete: async () => {} },
    ];
    for (const store of stores) {
      const cache = fakeCache(), c = ctx();
      const res = await servePage(get("/club?lang=en"), { ...env, PAGES_KV: store }, c, { fetch: async () => html('<html lang="en">drawn</html>') }, cache, T0);
      expect([res.headers.get("x-mm-page-cache"), await res.text()]).toEqual([null, '<html lang="en">drawn</html>']);
      await Promise.all(c.waits);
      expect(cache.m.size).toBe(1); // kept here as ever
    }
  });
  it("keeps the edge's own rules on a shared copy: the deploy, six hours, the day in Jeddah, a live page's minute", async () => {
    const visit = async (path: string, at: number, version = "v1") => {
      const store = fakeStore();
      await drawnElsewhere(path, store);
      const res = await servePage(get(path), { CF_VERSION_METADATA: { id: version }, PAGES_KV: store }, ctx(), { fetch: async () => { await new Promise((r) => setTimeout(r, 5)); return html("<html>drawn</html>"); } }, fakeCache(), at);
      return res.headers.get("x-mm-page-cache");
    };
    expect(await visit("/club?lang=en", T0 + 30_000)).toBe("shared");
    expect(await visit("/club?lang=en", T0 + 5 * 3600_000)).toBe("shared");
    expect(await visit("/club?lang=en", T0 + 5 * 3600_000, "v2")).toBeNull(); // another deploy's page names other files
    expect(await visit("/club?lang=en", T0 + 7 * 3600_000)).toBeNull();
    expect(await visit("/club?lang=en", T0 + 13.5 * 3600_000)).toBeNull(); // 00:30 the next day
    expect(await visit("/experiences?lang=en", T0 + 30_000)).toBe("shared"); // live places: within their minute alone
    expect(await visit("/experiences?lang=en", T0 + 90_000)).toBeNull();
    expect(await visit("/?lang=en", T0 + 5 * 60_000)).toBe("shared"); // Home: ten minutes
    expect(await visit("/?lang=en", T0 + 11 * 60_000)).toBeNull();
  });
  it("neither reads nor writes a page that is the visitor's own, a page never kept, or anything with PAGE_CACHE=off", async () => {
    const store = fakeStore(), handler = { fetch: async () => html() }, c = ctx();
    for (const [path, cookie] of [["/club?lang=ar", "mm_acct=a~b"], ["/club?lang=ar", "mm_preview=tok"], ["/club?lang=ar", "mm_acct_next=c1~tok"], ["/account?lang=ar", ""], ["/ask/farm?lang=ar", ""], ["/bikes/42?lang=ar", ""], ["/media/home/x.jpg", ""], ["/club?lang=ar&tag=x", ""]]) {
      await servePage(get(path, cookie), { ...env, PAGES_KV: store }, c, handler, fakeCache(), T0);
    }
    await servePage(get("/club?lang=ar"), { ...env, PAGES_KV: store, PAGE_CACHE: "off" }, c, handler, fakeCache(), T0);
    await Promise.all(c.waits);
    expect([store.get.mock.calls.length, store.put.mock.calls.length, store.m.size]).toEqual([0, 0, 0]);
  });
  it("tells a city a browser's language too, so a first visit there is answered from the shared copy", async () => {
    const store = fakeStore(), al = { "accept-language": "ar-SA,ar;q=0.9,en-US;q=0.8,en;q=0.7" };
    await drawnElsewhere("/club", store, '<html lang="ar" dir="rtl">kept</html>', al);
    expect(store.m.size).toBe(2); // the page, and the language those browser languages are drawn in
    const here = fakeCache(), c = ctx();
    const first = () => new Request(`${SITE}/club?utm_source=ig`, { headers: al });
    const res = await servePage(first(), { ...env, PAGES_KV: store }, c, { fetch: slow }, here, T0 + 60 * 60_000);
    expect([res.headers.get("x-mm-page-cache"), res.headers.get("set-cookie"), await res.text()]).toEqual(["shared", null, '<html lang="ar" dir="rtl">kept</html>']);
    await new Promise((r) => setTimeout(r, 5));
    const next = await servePage(first(), { ...env, PAGES_KV: store }, ctx(), { fetch: slow }, here, T0 + 61 * 60_000);
    expect(next.headers.get("x-mm-page-cache")).toBe("stale"); // learnt here now, and kept here
    // browser languages no city has seen are drawn, never guessed
    const other = await servePage(new Request(`${SITE}/club`, { headers: { "accept-language": "ar-EG" } }), { ...env, PAGES_KV: store }, ctx(), { fetch: async () => html('<html lang="ar">drawn</html>') }, fakeCache(), T0 + 1000);
    expect(other.headers.get("x-mm-page-cache")).toBeNull();
  });
  it("gives a shared copy when the site cannot answer, and takes one down everywhere when its page is gone", async () => {
    const store = fakeStore();
    await drawnElsewhere("/experiences?lang=en", store); // a live page: never stale while the site is well
    for (const fail of [async (): Promise<Response> => { throw new Error("down"); }, async () => new Response("error", { status: 502 })]) {
      const res = await servePage(get("/experiences?lang=en"), { ...env, PAGES_KV: store }, ctx(), { fetch: fail }, fakeCache(), T0 + 2 * 3600_000);
      expect([res.status, res.headers.get("x-mm-page-cache")]).toEqual([200, "stale"]);
    }
    const c = ctx();
    const gone = await servePage(get("/experiences?lang=en"), { ...env, PAGES_KV: store }, c, { fetch: async () => new Response(null, { status: 307, headers: { location: `${SITE}/` } }) }, fakeCache(), T0 + 2 * 3600_000);
    await Promise.all(c.waits);
    expect([gone.status, store.m.size]).toEqual([307, 0]);
  });
  it("takes down the copy it has just placed here when the page behind it turns out to be gone, so the next visitor gets the 404", async () => {
    for (const status of [404, 307]) {
      const store = fakeStore();
      await drawnElsewhere("/journal/chain-care?lang=en", store);
      const here = fakeCache(), c = ctx();
      let answer: (r: Response) => void = () => {};
      const site = { fetch: () => new Promise<Response>((r) => { answer = r; }) };
      const first = await servePage(get("/journal/chain-care?lang=en"), { ...env, PAGES_KV: store }, c, site, here, T0 + 60_000);
      expect([first.headers.get("x-mm-page-cache"), here.m.size]).toEqual(["shared", 1]);
      answer(new Response(null, { status, ...(status === 307 ? { headers: { location: `${SITE}/` } } : {}) }));
      await Promise.all(c.waits);
      await new Promise((r) => setTimeout(r, 5));
      expect([here.m.size, store.m.size], String(status)).toEqual([0, 0]);
      const next = await servePage(get("/journal/chain-care?lang=en"), { ...env, PAGES_KV: store }, ctx(), { fetch: async () => new Response(null, { status }) }, here, T0 + 61_000);
      expect(next.status).toBe(status);
    }
  });
  it("keeps a long address under a name the store takes, and never answers with another page's copy", async () => {
    const store = fakeStore(), path = `/journal/${"%D8%A7".repeat(120)}?lang=ar`;
    await drawnElsewhere(path, store);
    const [name] = [...store.m.keys()];
    expect(name.length).toBeLessThanOrEqual(512);
    const visit = (p: string) => servePage(get(p), { ...env, PAGES_KV: store }, ctx(), { fetch: async () => { await new Promise((r) => setTimeout(r, 5)); return html("<html>drawn</html>"); } }, fakeCache(), T0 + 1000);
    expect((await visit(path)).headers.get("x-mm-page-cache")).toBe("shared");
    store.m.set("https://page-cache.micromobility.sa/help?lang=ar&v=v1", store.m.get(name) as string); // a name that is not its own
    expect((await visit("/help?lang=ar")).headers.get("x-mm-page-cache")).toBeNull();
  });
});

describe("the front Worker's settings (wrangler.edge.jsonc)", () => {
  it("keep a variable set by hand (PAGE_CACHE=off) through deploys: keep_vars at the top level, the only place wrangler reads it", () => {
    const text = readFileSync(resolve(__dirname, "../../../wrangler.edge.jsonc"), "utf8");
    const cfg = JSON.parse(text.replace(/^\s*\/\/.*$/gm, "")) as { keep_vars?: unknown; env: Record<string, object> };
    expect(cfg.keep_vars).toBe(true);
    expect(Object.keys(cfg.env)).toEqual(["production", "staging"]);
    for (const env of Object.values(cfg.env)) expect(env).not.toHaveProperty("keep_vars");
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
