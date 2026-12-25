import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arabicFiles, faceTags, forgetFaces, headStyles, neutralLinks, withStyles } from "../early-links";
import { asksInArabic } from "../page-cache";
import { front } from "../../../edge/front.js";

// What a page asks for early (lib/early-links.ts, edge/front.js): its Link header, which Cloudflare's Early Hints may send
// to the next visitor of the same address whoever they are, and the Arabic letters in an Arabic or Urdu page's head.
const SITE = "https://micromobility.sa";
const AR = "unicode-range:U+6??,U+750-77F,U+FB50-FDFF";
const LATIN = "unicode-range:U+??,U+131,U+152-153";
const face = (family: string, weight: string, file: string, range: string) => `@font-face{font-family:${family};font-style:normal;font-weight:${weight};font-display:swap;src:url(../media/${file}.woff2)format("woff2");${range}}`;
// a stylesheet as the build writes it (the language layout's, 2026-12-24)
const CSS = [
  face("Space Grotesk", "300 700", "sg-s.p.1", LATIN),
  ...["400", "500", "600", "700"].flatMap((w) => [face("IBM Plex Sans Arabic", w, `plex-ar-${w}-s.2`, AR), face("IBM Plex Sans Arabic", w, `plex-la-${w}-s.3`, LATIN)]),
  "@font-face{font-family:IBM Plex Sans Arabic Fallback;src:local(Arial);ascent-override:107.25%}",
  face("Rubik", "300 900", "rubik-ar-s.4", AR),
  '.a__variable{--cs-font-en:"Space Grotesk", "Space Grotesk Fallback"}.b__variable{--cs-font-ar:"IBM Plex Sans Arabic", "IBM Plex Sans Arabic Fallback"}.c__variable{--cs-font-fh:"Rubik", "Rubik Fallback"}',
].join("");
const FILES = ["/_next/static/media/plex-ar-400-s.2.woff2", "/_next/static/media/plex-ar-700-s.2.woff2"];
const FONT = '</_next/static/media/sg-s.p.1.woff2>; rel=preload; as="font"; crossorigin=""; type="font/woff2"';
const STYLE = '</_next/static/chunks/layout.css>; rel=preload; as="style"';

describe("the Link header a page leaves with", () => {
  it("names only the files every visitor of the address is given: never a rider's own photo, which Early Hints would send to the next one", () => {
    const own = '<https://abcd.supabase.co/storage/v1/object/public/photos/p/rider,1.jpg>; rel=preload; as="image"';
    expect(neutralLinks([FONT, own, STYLE, '</site/logo-mark-dark.png>; rel=preload; as="image"', '</api/testimonials/photo/7>; rel=preload; as="image"'].join(", ")))
      .toBe([FONT, STYLE, '</site/logo-mark-dark.png>; rel=preload; as="image"'].join(", "));
    expect(neutralLinks(own)).toBeNull();
    expect(neutralLinks(null)).toBeNull();
    expect(neutralLinks([FONT, STYLE].join(", "))).toBe([FONT, STYLE].join(", ")); // as the site wrote it
  });
  it("names no font on an Arabic page: its letters are named in its own head", () => {
    expect(neutralLinks([FONT, STYLE].join(", "), true)).toBe(STYLE);
    expect(neutralLinks(FONT, true)).toBeNull();
  });
  it("adds the stylesheets a kept page's head waits for, and no picture", () => {
    const html = '<html><head><link rel="preload" as="image" imageSrcSet="/site/home/hero.w640.webp 640w" fetchPriority="high"/><link rel="stylesheet" href="/_next/static/chunks/layout.css" data-precedence="next"/><link rel="stylesheet" href="/_next/static/chunks/home.css" data-precedence="next"/></head><body></body></html>';
    expect(headStyles(html)).toEqual(["/_next/static/chunks/layout.css", "/_next/static/chunks/home.css"]);
    expect(withStyles([FONT, STYLE].join(", "), html)).toBe(`${FONT}, ${STYLE}, </_next/static/chunks/home.css>; rel=preload; as="style"`);
    expect(withStyles(null, "<html>no head</html>")).toBeNull();
  });
});

describe("the Arabic letters' files", () => {
  it("are read from the deploy's own stylesheet: the family --cs-font-ar names, its regular and bold, the Arabic range alone", () => {
    expect(arabicFiles(CSS, "/_next/static/chunks/layout.css")).toEqual(FILES);
    expect(arabicFiles(CSS.replace(/--cs-font-ar:/, "--cs-font-xx:"), "/_next/static/chunks/layout.css")).toEqual([]);
    expect(arabicFiles(".x{color:red}", "/_next/static/chunks/x.css")).toEqual([]);
    // a variable face is one file for both, and the range may be written out
    expect(arabicFiles(`${face("Noto", "100 900", "noto", "unicode-range:U+0600-06FF")}.v{--cs-font-ar:"Noto", "x"}`, "/_next/static/chunks/x.css")).toEqual(["/_next/static/media/noto.woff2"]);
  });
  it("are looked for on a page a browser opens in Arabic or Urdu, by its address, its saved language, else its browser's", () => {
    const ask = (path: string, headers: Record<string, string> = {}, accept = "text/html") => asksInArabic(new Request(SITE + path, { headers: { accept, ...headers } }));
    expect(ask("/club?lang=ar")).toBe(true);
    expect(ask("/club", { cookie: "NEXT_LOCALE=ur" })).toBe(true);
    expect(ask("/club", { "accept-language": "ar-SA,ar;q=0.9" })).toBe(true);
    expect(ask("/club?lang=en", { cookie: "NEXT_LOCALE=ar", "accept-language": "ar" })).toBe(false);
    expect(ask("/club", { cookie: "NEXT_LOCALE=en", "accept-language": "ar" })).toBe(false);
    expect(ask("/club", { "accept-language": "en-US,ar;q=0.8" })).toBe(false);
    expect(ask("/api/account?lang=ar")).toBe(false);
    expect(ask("/club?lang=ar", {}, "*/*")).toBe(false);
  });
});

// Cloudflare's HTMLRewriter, as far as the front uses it: a start tag's attributes, what is put before it, the end.
type El = { getAttribute(a: string): string | null; setAttribute(a: string, v: string): void; before(c: string): void };
class Rewriter {
  private on_: [string, { element?: (el: El) => void; text?: unknown }][] = [];
  private ends: (() => void)[] = [];
  on(sel: string, h: { element?: (el: El) => void }) { this.on_.push([sel, h]); return this; }
  onDocument(h: { end?: () => void }) { if (h.end) this.ends.push(h.end); return this; }
  transform(res: Response) {
    const run = (html: string) => html.replace(/<(html|link)\b[^>]*>/g, (tag: string, name: string) => {
      let put = "", t = tag;
      const el: El = {
        getAttribute: (a) => new RegExp(`\\s${a}="([^"]*)"`).exec(t)?.[1] ?? null,
        setAttribute: (a, v) => { t = t.replace(new RegExp(`\\s${a}="[^"]*"`), ` ${a}="${v}"`); },
        before: (c) => { put += c; },
      };
      const fits = (sel: string) => sel.split("[")[0] === name && [...sel.matchAll(/\[(\w+)(\^?)="([^"]*)"\]/g)].every(([, a, starts, v]) => (starts ? el.getAttribute(a)?.startsWith(v) : el.getAttribute(a) === v));
      for (const [sel, h] of this.on_) if (fits(sel)) h.element?.(el);
      return put + t;
    });
    const body = new ReadableStream({ start: async (c) => { c.enqueue(new TextEncoder().encode(run(await res.text()))); this.ends.forEach((f) => f()); c.close(); } });
    return new Response(body, { status: res.status, headers: res.headers });
  }
}

describe("the front", () => {
  const page = (lang: string, dir: string) => `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><meta charSet="utf-8"/><link rel="preload" as="image" href="/site/x.png"/><link rel="stylesheet" href="/_next/static/chunks/fonts.css"/><link rel="stylesheet" href="/_next/static/chunks/layout.css"/></head><body>${lang}</body></html>`;
  const own = '<https://abcd.supabase.co/p/me.jpg>; rel=preload; as="image"';
  const SHEETS: Record<string, string> = { "/_next/static/chunks/fonts.css": "body{margin:0}", "/_next/static/chunks/layout.css": CSS };
  let cache: Map<string, Response>, assets: ReturnType<typeof vi.fn>;
  const ask = async (path: string, answer: () => Response, headers: Record<string, string> = {}, deploy = "v1") => {
    const waits: Promise<unknown>[] = [];
    const env = { ASSETS: { fetch: assets }, CF_VERSION_METADATA: { id: deploy } };
    const res = await front(() => ({ fetch: async () => answer() })).fetch(new Request(SITE + path, { headers: { accept: "text/html", ...headers } }), env, { waitUntil: (p: Promise<unknown>) => { waits.push(p); } });
    const text = await res.text();
    await Promise.all(waits);
    return { res, text, link: res.headers.get("link") };
  };
  const html = (body: string, link = [FONT, STYLE].join(", ")) => () => new Response(body, { headers: { "content-type": "text/html; charset=utf-8", link } });
  beforeEach(() => {
    forgetFaces();
    cache = new Map();
    assets = vi.fn(async (r: Request) => new Response(SHEETS[new URL(r.url).pathname] ?? "", { status: SHEETS[new URL(r.url).pathname] ? 200 : 404 }));
    vi.stubGlobal("caches", { default: { match: async (k: string) => cache.get(k)?.clone(), put: async (k: string, r: Response) => { cache.set(k, r); }, delete: async (k: string) => cache.delete(k) } });
    vi.stubGlobal("HTMLRewriter", Rewriter);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("puts the Arabic letters' files in an Arabic page's head once its deploy's stylesheets have been read, behind the first such page", async () => {
    const first = await ask("/account?lang=ar", html(page("ar", "rtl")));
    expect(first.text).toBe(page("ar", "rtl")); // sent as it is; nobody waited
    expect(first.link).toBe(STYLE);
    expect(assets.mock.calls.map((c) => new URL((c[0] as Request).url).pathname)).toEqual(["/_next/static/chunks/fonts.css", "/_next/static/chunks/layout.css"]);
    const next = await ask("/account?lang=ar", html(page("ar", "rtl")));
    expect(next.text).toBe(page("ar", "rtl").replace('<link rel="stylesheet" href="/_next/static/chunks/fonts.css"/>', `${faceTags(FILES)}<link rel="stylesheet" href="/_next/static/chunks/fonts.css"/>`));
    expect(next.text).toContain('<link rel="preload" href="/_next/static/media/plex-ar-400-s.2.woff2" as="font" type="font/woff2" crossorigin="anonymous">');
    // another Worker instance here knows them from the edge's note, and Urdu pages wear the same face
    forgetFaces();
    expect((await ask("/account", html(page("ur", "rtl")), { cookie: "NEXT_LOCALE=ur" })).text).toContain(faceTags(FILES));
    expect(assets).toHaveBeenCalledTimes(2);
    // a new deploy names its own
    expect((await ask("/account?lang=ar", html(page("ar", "rtl")), {}, "v2")).text).not.toContain("plex-ar");
  });
  it("leaves every other page's body alone, and keeps a rider's own picture out of its Link header", async () => {
    await ask("/account?lang=ar", html(page("ar", "rtl")));
    const en = await ask("/account?lang=en", html(page("en", "ltr"), [FONT, own, STYLE].join(", ")));
    expect([en.text, en.link]).toEqual([page("en", "ltr"), [FONT, STYLE].join(", ")]);
    // a browser that seemed to ask in Arabic, and a page that is not: the page's own direction decides
    expect((await ask("/account", html(page("en", "ltr")), { "accept-language": "ar" })).text).toBe(page("en", "ltr"));
    // what is not a page is handed on as it came
    const api = await ask("/api/account?lang=ar", () => new Response("{}", { headers: { "content-type": "application/json", link: own } }));
    expect([api.text, api.link]).toEqual(["{}", own]);
  });
  it("dresses a page answered from the edge's copy as it does one just drawn, and still names a plain address", async () => {
    await ask("/account?lang=ar", html(page("ar", "rtl")));
    const canon = page("ar", "rtl").replace("</head>", '<link rel="canonical" href="https://micromobility.sa/club?lang=ar"/></head>');
    await ask("/club", html(canon), { cookie: "NEXT_LOCALE=ar" });
    const kept = await ask("/club", () => { throw new Error("not asked"); }, { cookie: "NEXT_LOCALE=ar" });
    expect(kept.res.headers.get("x-mm-page-cache")).toBe("hit");
    expect(kept.text).toContain(faceTags(FILES));
    expect(kept.text).toContain('<link rel="canonical" href="https://micromobility.sa/club"/>');
    expect(kept.link).toBe(`${STYLE}, </_next/static/chunks/fonts.css>; rel=preload; as="style"`);
    // the copy itself stays as the site drew it
    expect(await [...cache.entries()].find(([k]) => k.includes("/club"))?.[1].clone().text()).toBe(canon);
  });
});
