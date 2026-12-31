// What the site's log keeps of a page's speed (app/api/vitals): one flat line a page view, so the dashboard can take the
// 75th percentile of a number by page (DEPLOY.md, "Monitoring"). The numbers are measured in the visitor's browser
// (lib/vitals-client.ts) and everything here is checked and cut to size: a script can send anything.
//
// Nothing says who the visitor was. The page is its folder's name, never its address (/journal/[slug], /account/[[...part]]),
// and an address the site has no page for is "other"; an element's id with a digit in it, which can be a booking's or a
// question's number, is "#n"; the phone is only iPhone, Android or other, with its memory where the browser says it.

/** Every page of the site by its folder under app/[locale] (lib/__tests__/vitals.test.ts reads the folders: a page added
 *  there is added here, or its numbers land under "other"). A page only one branch has may stand in it. */
export const PAGES = [
  "/", "/about", "/account/[[...part]]", "/ambassadors", "/ask", "/ask/[slug]", "/ask/[slug]/screen",
  "/bikes", "/bikes/[category]", "/bikes/[category]/[sub]", "/bikes/[category]/[sub]/[model]", "/bookings", "/business",
  "/club", "/community/registration", "/events", "/experiences", "/experiences/[kind]", "/experiences/[kind]/[date]",
  "/experiences/[kind]/[date]/book", "/experiences/learn", "/farmhouse", "/feedback", "/forgot-password", "/gallery", "/help",
  "/journal", "/journal/[slug]", "/leaderboard", "/live", "/lockers", "/login", "/merch", "/petromin", "/preview", "/privacy", "/races/[race]",
  "/results", "/routes", "/saturday", "/signup", "/survey/[[...id]]", "/terms", "/testimonials", "/testimonials/write", "/workshop",
  // the staging site's own (payments, the store, the marketplace): named here too, so both branches keep one list
  "/complaints", "/custom-bike", "/experiences/s/[id]", "/marketplace", "/marketplace/[id]", "/marketplace/inbox",
  "/marketplace/inbox/[id]", "/marketplace/mine", "/marketplace/my-shop", "/marketplace/rules", "/marketplace/sell",
  "/marketplace/sell/[id]", "/marketplace/shop/[slug]", "/marketplace/shops/apply", "/pay/[id]", "/returns", "/saved",
  "/store", "/store/[slug]", "/store/cart", "/store/category/[cat]", "/store/checkout", "/store/collection/[slug]",
  "/store/gift-card", "/store/order/[no]", "/store/q/[token]", "/store/saved", "/store/track",
] as const;
// A page with a name of its own comes before one that takes any name (/experiences/learn, then /experiences/[kind]).
const RULES = [...PAGES].sort((a, b) => a.split("[").length - b.split("[").length)
  .map((p) => [p, new RegExp(`^${p.replace(/\/\[\[\.\.\.\w+\]\]/, "(?:/.+)?").replace(/\[\w+\]/g, "[^/]+")}/?$`)] as const);

/** The page an address is, by its folder's name; "other" for one the site has no page for. */
export const routeOf = (path: string): string => RULES.find(([, re]) => re.test(path))?.[0] ?? "other";

const NAV = new Set(["navigate", "reload", "back-forward", "back-forward-cache", "prerender", "restore", "soft-navigation"]);
/** The most page views one report holds (lib/vitals-client.ts keeps no more). */
export const MAX_VIEWS = 20;

const text = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
/** Milliseconds, whole, ten minutes at most. */
const ms = (v: unknown) => (typeof v === "number" && v >= 0 && Number.isFinite(v) ? Math.round(Math.min(v, 600_000)) : undefined);
/** An element as the web-vitals library names it: "main>section.hm-top>img.hm-top-img". */
const element = (v: unknown) => text(v, 160).replace(/#[^#.>\s]*\d[^#.>\s]*/g, "#n") || undefined;
const osOf = (ua: string) => (/iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "other");

/** The log's lines for one report: a line a page view that has a number, none for a body that is not a report. */
export function vitalsLines(body: unknown, ua = "", country = ""): Record<string, string | number>[] {
  const b = body as { lang?: unknown; mem?: unknown; views?: unknown } | null;
  if (!b || typeof b !== "object" || !Array.isArray(b.views)) return [];
  const every = {
    lang: /^[a-z]{2}(?:-[a-z]{2,4})?$/i.test(text(b.lang, 10)) ? text(b.lang, 10) : undefined,
    os: osOf(ua),
    mem: typeof b.mem === "number" && b.mem > 0 && b.mem <= 1024 ? b.mem : undefined,
    country: /^[A-Z]{2}$/.test(country) ? country : undefined,
  };
  return b.views.slice(0, MAX_VIEWS).flatMap((x: unknown) => {
    const v = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const lcp = ms(v.lcp), inp = ms(v.inp);
    const cls = typeof v.cls === "number" && v.cls >= 0 && Number.isFinite(v.cls) ? Math.round(Math.min(v.cls, 100) * 1e4) / 1e4 : undefined;
    if (lcp === undefined && inp === undefined && cls === undefined) return [];
    const why = Array.isArray(v.bfcache) ? v.bfcache.filter((r): r is string => typeof r === "string" && /^[\w-]{1,60}$/.test(r)).slice(0, 10).join(", ") : "";
    const line: Record<string, string | number | undefined> = {
      kind: "web-vitals", route: routeOf(text(v.path, 300)), nav: NAV.has(text(v.nav, 30)) ? text(v.nav, 30) : "other", ...every,
      ...(lcp === undefined ? {} : { lcp, lcp_el: element(v.lcp_el), lcp_ttfb: ms(v.lcp_ttfb), lcp_wait: ms(v.lcp_wait), lcp_load: ms(v.lcp_load), lcp_draw: ms(v.lcp_draw) }),
      ...(inp === undefined ? {} : { inp, inp_el: element(v.inp_el), inp_wait: ms(v.inp_wait), inp_run: ms(v.inp_run), inp_draw: ms(v.inp_draw), inp_script: text(v.inp_script, 200).split(/[?#]/)[0] || undefined }),
      ...(cls === undefined ? {} : { cls, cls_el: element(v.cls_el) }),
      bfcache: why || undefined,
    };
    return [Object.fromEntries(Object.entries(line).filter((e): e is [string, string | number] => e[1] !== undefined))];
  });
}
