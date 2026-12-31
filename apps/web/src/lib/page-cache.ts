import { LOCALES, LOCALE_CODES } from "../i18n/locales";
import { refused } from "./ask-again";
import { notChanged } from "./not-changed";
import { withStyles } from "./early-links";
import { oursTwo } from "./net-words";

// Pages kept at Cloudflare's edge for a minute (worker.js wraps the site's Worker with this).
// Every page used to be rendered afresh for every visitor - 0.3 to 0.9 s before the first byte.
// A copy is kept only when it cannot differ between two visitors:
//   - a plain GET of a site page, with no query but ?lang;
//   - in a language the request names (?lang=, or the NEXT_LOCALE cookie a first visit sets), so
//     a visitor's language is never guessed - a first visit with neither is rendered as before;
//   - not signed in and not a staff preview (their cookies bring their own pages: the Club card,
//     the preview bar), and never the account page, the feedback page (the return desk's code: proxy.ts sends a phone signed
//     in to the booking app on to it, so every request for it is the site's to answer), the API, media, the NFC bike pages (a bike's
//     status is live: /bikes/42, and its old address /b/42) or the Ask pages (/ask: which
//     pages are open, a page's questions and its results change by the second, and by who is asking) and the page
//     where a rider writes a testimonial (/testimonials/write: the sign-in, or the rider's own); the published
//     testimonials (/testimonials) are one page for everyone and are kept like any other; of the Marketplace, the
//     browse page, a shop's page and the rules are kept, and never a listing's own page (/marketplace/123: once it is
//     sold, removed or deleted it must stop being shown at once, not after a copy's hours), the selling form, My
//     listings, the inbox, My shop or a shop's application (each the sign-in, or the account's own);
//   - a registration form (FORM_PAGES; since 2026-12-30, the join form took 1.2 to 1.9 s to its first byte where Home took 0.3)
//     is the same page for everyone: its first screen is kept, and what is a visitor's own - the draft on their phone, the
//     account they are signed in to, the invitation or the one-time code in the address - is read by the form's script in their
//     browser, from the address they came with. So no question in a form's address is part of its key, and none but ?lang
//     goes to the site with the request the kept page is drawn from: a code or a link of one person's own stays theirs;
//   - for this deploy only: a new deploy's pages name new build files, so the key carries its id.
// Staff edits already show within a minute (lib/site.ts reads them once a minute), so a minute's
// copy changes nothing staff see. PAGE_CACHE = "off" turns it off at once: a variable of the FRONT Worker
// (micromobility-web / micromobility-web-staging), set by hand in the dashboard (Settings > Variables and Secrets) or
// with `wrangler secret put PAGE_CACHE -c wrangler.edge.jsonc --env production`. It stays through deploys
// (wrangler.edge.jsonc keep_vars) until it is removed by hand.
//
// After the minute (the user, 2026-11-09: the first visit after a quiet spell took up to 2.5 s): the copy still answers,
// at once, while a fresh one is drawn behind it for the next visitor - for up to six hours (Home, whose
// Coming up offers Book, for ten minutes: HOME_STALE), and never past midnight in
// Jeddah, so a page that says "tonight" or names the coming ride is never a day old. A quiet spell used to mean the copy
// was gone and the Worker cold, so that visitor waited for the whole page to be drawn (the database in Frankfurt, the
// server's code readied on first use). A staff edit shows from the second visit after it, or within the minute on a
// busy page; staff previewing see their pages drawn every time, as before.
//
// A first visit (no ?lang, no language cookie) is answered from the copy too, in the language the site draws for that
// browser's languages - learned from the site itself: each first visit drawn notes which language next-intl chose for
// its Accept-Language, and the next visit with the same header is answered in that one. A header never seen yet is
// drawn as before, so a visitor's language is never guessed.
//
// Since the review of 2026-12-24:
//   - a move inside the site (Next asks for the page's data at the same address with ?_rsc= and its own headers) is
//     kept too, under a key of its own - the address, the language, the deploy and what those headers say - and answered
//     from it for its minute alone, never older (an old one outlived the page's own fresh drawing by hours). One that
//     carries an error is never kept (FAILED_ROW). A page's data is never the answer to a request for the page, nor the
//     reverse. A first visitor's moves are
//     so every click of a new visitor was drawn). Next's ?_rsc= and next-url, which say only where the visitor came
//     from, are no part of the key, so a move fetched ahead (lib/ahead.ts) is one copy whichever page it is asked from; one
//     that was not carries the tree of the page the visitor is on, and has a copy for each;
//   - the request a kept page is drawn from carries no tracking parameter (a visitor's ad click id never reaches a page
//     everyone is then given), and on a page that never reads the account (ACCOUNT_FREE) no account cookie;
//   - on those pages a signed-in rider is answered from the same copies as everyone else;
//   - two language cookies on one request (the key read the first, the site the last) are drawn, never kept;
//   - a staff photo (/media) is kept here for an hour, so the site's own Worker is not started for each one;
//   - when the site cannot answer (it throws, or answers 5xx) a page's copy in hand is given whatever its age, and with
//     no copy a throw becomes a plain "back in a moment" page in English and Arabic, not Cloudflare's error page. A move
//     inside the site fails as it is: Next then loads the page itself, which is answered so;
//   - a photo the browser holds and asks about ("has it changed?") is answered 304 with no body, from the copy here too.
//
// A second store, shared by every data centre (2026-12-25): the copies above live in the data centre that drew them, so
// the first visitor in a quiet city, or of a language few read, still waited for a whole page to be drawn. With a Workers
// KV namespace bound to the front as PAGES_KV (wrangler.edge.jsonc; DEPLOY.md, "Page copies shared between data centres"),
// every copy kept here is kept there too, under the same key and by the same rules: the same deploy, language and day in
// Jeddah, never a page's data (good for a minute alone), a request whose cookies are its own (PRIVATE) nor a page of SKIP, and a live page (LIVE) only within its
// minute. A page this data centre may not answer itself is asked of the shared store and drawn at the same time, and
// whichever comes first answers - so the store never makes anyone wait, slow or empty as it may be - while the page just
// drawn is kept for the next visitor. x-mm-page-cache says "shared" on such an answer. Without the binding nothing of
// this runs; PAGE_CACHE = "off" stops both stores.

export const PAGE_TTL = 60;
export const PAGE_STALE = 6 * 60 * 60;
/** Home's own: Coming up offers Book on the next dates, and a copy hours old still offered one that had filled or been
 *  called off since. Ten minutes, not a live page (LIVE): Home stays quick between two visits near each other. */
export const HOME_STALE = 10 * 60;
const STORED = "x-mm-stored";
const JEDDAH = 3 * 60 * 60 * 1000; // UTC+3 all year
const jeddahDay = (ms: number) => Math.floor((ms + JEDDAH) / 86_400_000);
const HTML_LANG = new Map<string, string>(LOCALES.map((l) => [l.html.toLowerCase(), l.code]));
const LANGS = new Set<string>(LOCALE_CODES);
// Payment pages (/pay/<id>) and the store's cart, checkout, order and tracking pages change with every payment: never kept (2026-11-10).
// Nor a quote's link (/store/q/<token>, 2026-11-18): it says it was used the moment its order is paid.
const SKIP = /^\/(?:\.well-known|api|_next|media|mkt|b|account|bookings|feedback|ask|preview|login|en|ar|bikes\/\d{1,6}|pay|store\/(?:cart|checkout|order|track|q)|testimonials\/write|saved|marketplace\/(?:\d+|sell|mine|inbox|my-shop|shops\/apply))(?:\/|$)/;
// mm_acct_next: a pending account hand-off (lib/handoff.ts HANDOFF_COOKIE), whose signed-out view names the account.
// The front gives the site's own names here (lib/cookie-names.ts siteCookies); the browser's are private all the same.
const PRIVATE = ["mm_acct", "mm_preview", "mm_acct_next", "__Host-mm_acct", "__Host-mm_acct_next"];
/** Whether a request carries one of them, whatever it holds: a session that has ended is still a request of its own here.
 *  Who fetches pages ahead asks this same question (api/account/emergency, lib/ahead.ts sayOut). */
export const hasPrivateCookie = (header: string | null): boolean => PRIVATE.some((n) => cookieOf(header, n) !== null);
// A date's page and its booking steps say live places and full bike types: answered from the copy only while it is fresh
// (PAGE_TTL), never stale - an old copy showed a date open that had filled, or a type full that had a place again.
// The lists that lead there (/experiences, /experiences/<kind>) say the same of each date - places left, fully booked -
// and were answered up to six hours old: a date shown open that the date's own page then said was full. Live as well.
// A session's own page (/experiences/s/<id>, the link riders share) says the same places and offers Book: the same.
// So are /events, the same list as a calendar, and a day's later sessions, whose address is the date with -2, -3
// (lib/xp/session.ts xpDateSlugs).
const LIVE = /^\/(?:events|experiences(?:\/s\/[^/]+|\/[^/]+(?:\/\d{4}-\d{2}-\d{2}(?:-\d{1,2})?(?:\/book)?)?)?)\/?$/;
const LANG_COOKIE = "NEXT_LOCALE";
// Tracking parameters (utm_*, fbclid...) change nothing on the page: a link from Instagram or a
// newsletter is the same page, so they neither stop the copy being used nor give it a key of its own.
// Google Ads adds gad_source / gad_campaignid (and gbraid / wbraid on an iPhone) beside gclid, Instagram's share links
// carry igsh, TikTok ttclid, X twclid, Microsoft msclkid, Google Shopping srsltid, Snapchat sccid / sc_*, Analytics _gl:
// without them here an ad click or a shared link was always drawn afresh, the slowest answer for the dearest visit.
const TRACKING = /^(?:utm_[a-z]+|fbclid|gclid|gclsrc|dclid|gad_[a-z]+|gbraid|wbraid|igshid|igsh|ttclid|twclid|msclkid|srsltid|sccid|sc_[a-z]+|_gl|mc_cid|mc_eid)$/i;
const ACCOUNT = "mm_acct";
/** The pages whose whole server side never reads the account (their page files, by folder under app/[locale]): a
 *  signed-in rider gets the same HTML as anyone, so the same copy. lib/__tests__/page-cache.test.ts walks each one's
 *  imports and fails when one comes to read the request's cookies (lib/page-state.ts aside: the staff preview's cookie,
 *  which is never kept). Home, Experiences, the Club, results, live, merch, the survey, sign-up and the testimonials
 *  read it and stay off this list. */
export const ACCOUNT_FREE_PAGES = ["about", "help", "terms", "privacy", "journal", "gallery", "business", "routes", "bikes", "ambassadors", "races"] as const;
const ACCOUNT_FREE = new RegExp(`^/(?:${ACCOUNT_FREE_PAGES.join("|")})(?:/|$)`);
/** The registration forms (proxy.ts SITE_FORMS): pages whose server side reads neither the account nor the address's questions
 *  (the same test walks them), so everyone, signed in or not, is given the same copy. These addresses exactly: one with a
 *  slash at its end is redirected to them by the site (proxy.ts formAddress), with the questions it came with. */
export const FORM_PAGES = ["/community/registration", "/petromin", "/saturday", "/lockers", "/farmhouse"] as const;
const isForm = (pathname: string) => (FORM_PAGES as readonly string[]).includes(pathname);
const accountFree = (pathname: string) => ACCOUNT_FREE.test(pathname) || isForm(pathname);
const privateCookies = (pathname: string) => (accountFree(pathname) ? PRIVATE.filter((n) => n !== ACCOUNT) : PRIVATE);
/** A request with the same cookie named twice in a way that matters: the key would read one, the site the other. */
const twice = (header: string | null, name: string) => (header || "").split(";").filter((p) => p.split("=")[0].trim() === name).length > 1;
// Next's own headers on a move inside the site: the answer differs with each, so each is part of the key (they are the
// ones its Vary names). Not next-url, the page the visitor is on: it changes an answer only where one route intercepts
// another, and Next itself drops it everywhere else (base-server setVaryHeader); the site has no such route (a test says
// so). Nor ?_rsc=, which is a sum of all four that Next checks itself: a wrong one is redirected, never kept.
const RSC_HEADERS = ["next-router-state-tree", "next-router-prefetch", "next-router-segment-prefetch"];
/** A short name for a long text (two 32-bit FNV-1a sums): the end of a long name in the shared store (nameOf). */
function sum(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b) + 0x9e3779b9;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const isRsc = (req: Request) => req.headers.get("rsc") === "1";
const DATA = "&rsc=";
/** The key as the cache holds it: what Next's headers say (the router's whole tree) in a few characters, a SHA-256 of it,
 *  so no made-up header ever stands for another's answer. A page's own key is short already. */
async function brief(key: string | null): Promise<string | null> {
  const i = key ? key.indexOf(DATA) : -1;
  if (!key || i < 0) return key;
  try {
    const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key.slice(i + DATA.length))));
    return key.slice(0, i + DATA.length) + [...sum].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch { return null; } // no copy: the site draws it
}

/** A question in the address that changes nothing on the page drawn: tracking, and on a form's page any but the language's. A
 *  move inside the site keeps a form's: Next tells the browser which questions the data was drawn for. */
const idle = (k: string, form: boolean) => TRACKING.test(k) || (form && k !== "lang");

type Cache = { match(k: string): Promise<Response | undefined>; put(k: string, r: Response): Promise<void>; delete(k: string): Promise<boolean> };
type Ctx = { waitUntil(p: Promise<unknown>): void };
/** The shared store (a Workers KV namespace), the calls this file makes of it. */
export type SharedStore = { get(k: string): Promise<string | null>; put(k: string, v: string, o: { expirationTtl: number }): Promise<void>; delete(k: string): Promise<void> };
type Env = { PAGE_CACHE?: string; PAGES_KV?: SharedStore; CF_VERSION_METADATA?: { id?: string } };
type Handler = { fetch(req: Request, env: never, ctx: never): Promise<Response> };

/** One cookie's value from a Cookie header, or null. */
export function cookieOf(header: string | null, name: string): string | null {
  for (const part of (header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      const raw = part.slice(i + 1).trim();
      // A malformed value (a lone "%" from a hand-edited or truncated cookie) threw here, outside
      // servePage's try, and that browser got a 500 on every page; it is read as written instead.
      try { return decodeURIComponent(raw); } catch { return raw; }
    }
  }
  return null;
}

/** The copy a request may be answered from, or null when it must be rendered. */
export function pageCacheKey(req: Request, version: string): string | null {
  if (req.method !== "GET") return null;
  const url = new URL(req.url);
  if (SKIP.test(url.pathname) || /\.[a-z0-9]+$/i.test(url.pathname)) return null;
  const rsc = isRsc(req), form = !rsc && isForm(url.pathname);
  for (const k of url.searchParams.keys()) if (k !== "lang" && !idle(k, form) && !(rsc && k === "_rsc")) return null;
  const cookie = req.headers.get("cookie");
  if (privateCookies(url.pathname).some((n) => cookieOf(cookie, n) !== null)) return null;
  const asked = url.searchParams.get("lang");
  if (asked !== null && !LANGS.has(asked)) return null;
  // two language cookies: this reads the first, the site the last, and a page in one language was kept as the other's
  if (asked === null && twice(cookie, LANG_COOKIE)) return null;
  const saved = cookieOf(cookie, LANG_COOKIE);
  const lang = asked ?? (saved && LANGS.has(saved) ? saved : null);
  if (!lang) return null;
  const data = rsc ? DATA + encodeURIComponent(RSC_HEADERS.map((h) => req.headers.get(h) || "").join("\n")) : "";
  return `https://page-cache.micromobility.sa${url.pathname}?lang=${lang}&v=${encodeURIComponent(version)}${data}`;
}

/** Where a first visit (no ?lang, no language cookie, nothing private) learns its language: the copy of what the site
 *  drew for the same Accept-Language, or null when the request is not a first visit to a page that may be kept. A first
 *  visitor's move inside the site reads it too (the site picks the same language for the same header), and never writes
 *  it: a language is learnt from a page's own <html lang>, never from data. */
export function firstVisitKey(req: Request, version: string): string | null {
  if (req.method !== "GET") return null;
  const url = new URL(req.url);
  if (SKIP.test(url.pathname) || /\.[a-z0-9]+$/i.test(url.pathname)) return null;
  const rsc = isRsc(req), form = !rsc && isForm(url.pathname);
  for (const k of url.searchParams.keys()) if (!idle(k, form) && !(k === "_rsc" && rsc)) return null;
  const cookie = req.headers.get("cookie");
  if (privateCookies(url.pathname).some((n) => cookieOf(cookie, n) !== null) || cookieOf(cookie, LANG_COOKIE) !== null) return null;
  const al = (req.headers.get("accept-language") || "").trim().toLowerCase();
  if (al.length > 200) return null; // too long for a key: cut short, two languages would have shared one, and one's page been kept as the other's
  return `https://page-cache.micromobility.sa/__first-lang?al=${encodeURIComponent(al)}&v=${encodeURIComponent(version)}`;
}

/** The language a drawn page is in (<html lang="...">), as a site language code, or null. */
export function pageLang(htmlText: string): string | null {
  const m = htmlText.slice(0, 4000).match(/<html\b[^>]*\blang="([^"]+)"/i);
  return (m && HTML_LANG.get(m[1].toLowerCase())) || null;
}

/** Set by the proxy on a page drawn without the site's state (the database unreachable and no copy
 *  of it anywhere yet): such a page reads as Coming Soon, and must not be kept for everyone. */
export const NO_PAGE_CACHE = "x-mm-no-page-cache";

/** What a browser is told about a page anyone may see: ask again every time (no-cache), but keep it
 *  for the Back button. "no-store" - Next's default for a page drawn on request - kept every page out of
 *  the browser's back/forward cache, so Back drew it again from the network. Signed-in pages (the
 *  account, a staff preview) never come through here and keep no-store. */
export const BROWSER_CACHE = "private, no-cache, max-age=0, must-revalidate";

/** A whole page (or, for a move inside the site, a page's data: never one kept as the other). */
const storable = (r: Response, rsc = false) => r.status === 200 && (r.headers.get("content-type") || "").startsWith(rsc ? "text/x-component" : "text/html") && !r.headers.has(NO_PAGE_CACHE);
/** The page is no longer there: a page staff switched off or Coming Soon turned on (the proxy's 307 to Home), a journal
 *  article hidden or deleted (404). Not a database blip: an error (5xx) or a page drawn without the site's state
 *  (NO_PAGE_CACHE) leaves the copy as it is. */
const gone = (r: Response) => !r.headers.has(NO_PAGE_CACHE) && ((r.status >= 300 && r.status < 400) || r.status === 404 || r.status === 410);

/** A row of a page's data that says something failed. Next answers a move inside the site 200 whatever happens while it is
 *  drawn (a 404 or a 500 is set on a whole page alone): a thrown error, a page not found and a redirect are each a row,
 *  3:E{"digest":"..."}, for that visitor's browser to act on. The page's own words do not read as one (quotes escaped). */
const FAILED_ROW = /[0-9a-f]:E\{"digest"/;

/** When a copy was kept. */
const storedAt = (h: Headers) => Number(h.get(STORED)) || 0;

function toStore(r: Response, now: number, body: string, keep = PAGE_STALE): Response {
  const h = new Headers(r.headers);
  h.delete("set-cookie");
  h.set("cache-control", `public, max-age=${keep}`);
  h.set(STORED, String(now));
  // the stylesheets its head waits for, named ahead of the page (early-links.ts)
  const link = (h.get("content-type") || "").startsWith("text/html") ? withStyles(h.get("link"), body) : null;
  if (link) h.set("link", link);
  return new Response(body, { status: r.status, headers: h });
}

// ── The shared store ─────────────────────────────────────────────────────────────────────────────
// A copy there is one text: a line of JSON (its own key, its headers) and the page. A name in Workers KV is 512 bytes at
// most: a longer key keeps its start and a sum of the whole, and the key on the copy itself says whether it is the one
// asked for. Every call here is a convenience: a store that is slow, full or down is as if it were not there.
type SharedCopy = { headers: [string, string][]; text: string };
type Found = { k: string; copy: SharedCopy };
const NAME_MAX = 400;
const nameOf = (k: string) => (k.length <= NAME_MAX ? k : `${k.slice(0, NAME_MAX)}~${sum(k)}`);
async function sharedGet(kv: SharedStore, k: string): Promise<SharedCopy | null> {
  try {
    const v = await kv.get(nameOf(k));
    const cut = v ? v.indexOf("\n") : -1;
    if (!v || cut < 0) return null;
    const head = JSON.parse(v.slice(0, cut)) as { k?: unknown; h?: unknown };
    return head.k === k && Array.isArray(head.h) ? { headers: head.h as [string, string][], text: v.slice(cut + 1) } : null;
  } catch { return null; }
}
async function sharedPut(kv: SharedStore | null, k: string, headers: Headers | null, text: string): Promise<void> {
  try { await kv?.put(nameOf(k), `${JSON.stringify({ k, h: headers ? [...headers] : [] })}\n${text}`, { expirationTtl: PAGE_STALE }); } catch { /* as if it were not there */ }
}
async function sharedDrop(kv: SharedStore | null, k: string): Promise<void> {
  try { await kv?.delete(nameOf(k)); } catch { /* it goes by itself within six hours */ }
}
const copyOf = (c: SharedCopy) => new Response(c.text, { status: 200, headers: c.headers });

function fromStore(r: Response, req: Request, state: "hit" | "stale" | "shared"): Response {
  const h = new Headers(r.headers);
  h.delete(STORED);
  h.set("cache-control", BROWSER_CACHE); // browsers ask again; the edge answers
  h.set("x-mm-page-cache", state);
  // ?lang= also makes that language the visitor's (proxy.ts sets the cookie on a rendered page).
  const asked = new URL(req.url).searchParams.get("lang");
  if (asked && LANGS.has(asked)) h.append("set-cookie", `${LANG_COOKIE}=${asked}; Path=/; Max-Age=31536000; SameSite=lax`);
  return new Response(r.body, { status: r.status, headers: h });
}

// The copies being drawn again behind a stale answer, in this Worker: one at a time each, by when each began. A
// drawing cut off with its request (Cloudflare drops a waitUntil past its budget without settling it, lib/memo.ts)
// never reaches its `finally`: one still on the list after REFRESH_LOST_MS is taken as lost and the next stale
// answer starts another (bug hunt 2026-11-18).
const refreshing = new Map<string, number>();
const REFRESH_LOST_MS = 35_000;

const withLang = (req: Request, lang: string) => new Request(req.url + (req.url.includes("?") ? "&" : "?") + "lang=" + lang, { headers: req.headers });

/** The request a page that may be kept is drawn from: no tracking parameter nor a form's own questions (the page is then
 *  everyone's, and a visitor's click id or one-time code is theirs alone), and no account cookie on a page that never reads it. */
function toDraw(req: Request): Request {
  const url = new URL(req.url);
  const form = !isRsc(req) && isForm(url.pathname);
  let changed = false;
  for (const k of [...new Set(url.searchParams.keys())]) if (idle(k, form)) { url.searchParams.delete(k); changed = true; }
  const cookie = req.headers.get("cookie");
  const signedIn = accountFree(url.pathname) && cookieOf(cookie, ACCOUNT) !== null;
  if (!changed && !signedIn) return req;
  const out = new Request(url.toString(), req);
  if (signedIn) out.headers.set("cookie", (cookie || "").split(";").filter((p) => p.split("=")[0].trim() !== ACCOUNT).join(";"));
  return out;
}

/** The site cannot answer and there is no copy: said plainly in English and Arabic (the words of app/global-error.tsx),
 *  where the visitor got Cloudflare's own error page. Never kept; the browser may ask again in half a minute. */
function downPage(): Response {
  const body = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>MicroMobility</title></head>'
    + '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#FBF9F4;color:#1A1919;font-family:system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box"><main>'
    + '<h1 style="font-size:28px;margin:0 0 8px">' + oursTwo("en")[0] + '</h1>'
    + '<p lang="ar" dir="rtl" style="font-size:22px;font-weight:700;margin:0 0 16px">' + oursTwo("ar")[0] + '</p>'
    + '<p style="color:#57605A;margin:0 0 24px">' + oursTwo("en")[1] + '</p>'
    + '<p lang="ar" dir="rtl" style="color:#57605A;margin:0 0 24px">' + oursTwo("ar")[1] + '</p>'
    + '<a href="" style="display:inline-block;font:inherit;font-weight:700;padding:12px 22px;border-radius:999px;border:1px solid #1A1919;background:#1A1919;color:#FFFFFF;text-decoration:none">Try again · <span lang="ar" dir="rtl">حاول مرة أخرى</span></a>'
    + "</main></body></html>";
  return new Response(body, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "30", "x-robots-tag": "noindex" } });
}
/** A page with no copy to fall back on: the site's answer, or the plain page above when it throws or is stopped before it
 *  has written one (a 503 with nothing in it, which a browser shows as its own error). */
async function orDown(req: Request, env: Env, ctx: Ctx, handler: Handler): Promise<Response> {
  try {
    const res = await handler.fetch(req, env as never, ctx as never);
    return refused(res) ? downPage() : res;
  } catch { return downPage(); }
}
/** A browser asking for a page to show (not a script's fetch, a file or the API). */
const wantsPage = (req: Request) => req.method === "GET" && !isRsc(req) && (req.headers.get("accept") || "").includes("text/html") && !/^\/(?:api|_next|media)(?:\/|$)/.test(new URL(req.url).pathname);

/** Whether a browser is asking for a page that will be read in Arabic letters, as far as the request says: the language in
 *  the address, else the visitor's saved one, else their browser's first. (The page's own dir="rtl" has the last word,
 *  edge/front.js.) */
export function asksInArabic(req: Request): boolean {
  if (!wantsPage(req)) return false;
  const said = new URL(req.url).searchParams.get("lang") ?? cookieOf(req.headers.get("cookie"), LANG_COOKIE) ?? req.headers.get("accept-language") ?? "";
  return /^\s*(?:ar|ur)\b/i.test(said);
}

// A staff photo (app/media/[...path]/route.ts): the site's route already keeps the storage's answer at the edge for a
// day, but the route itself - the whole site's Worker - ran for every photo of every visitor. Its answer is kept here
// for an hour (with the day the storage's copy may already be old, a photo staff delete is gone within about a day,
// as before), by its address and the ?w= size alone, per host (the real site and staging share this cache).
const MEDIA_KEEP = 60 * 60;
const MEDIA_CC = "x-mm-cache-control";
// Each ?w= the route answers with a file of its own (WIDTHS in app/media/[...path]/route.ts: two here, four on staging) is
// a copy of its own; any other is the photo itself.
const MEDIA_W = new Set(["320", "640", "1280", "1600"]);
function mediaKey(req: Request): string | null {
  if (req.method !== "GET" || req.headers.has("range")) return null;
  const url = new URL(req.url);
  if (!url.pathname.startsWith("/media/")) return null;
  const w = url.searchParams.get("w") || "";
  return `https://page-cache.micromobility.sa/__media/${url.host}${url.pathname}?w=${MEDIA_W.has(w) ? w : ""}`;
}
/** "It has not changed" (304): the photo's headers and no body, for a browser that asks about the copy it holds. */
function unchanged(from: Headers): Response {
  const h = new Headers(from);
  h.delete("content-length");
  return new Response(null, { status: 304, headers: h });
}
async function serveMedia(key: string, req: Request, env: Env, ctx: Ctx, handler: Handler, cache: Cache): Promise<Response> {
  try {
    const hit = await cache.match(key);
    if (hit) {
      const h = new Headers(hit.headers);
      h.set("cache-control", h.get(MEDIA_CC) || "public, max-age=3600");
      h.delete(MEDIA_CC);
      h.set("x-mm-page-cache", "hit");
      if (notChanged(req, h.get("etag"), h.get("last-modified"))) {
        void hit.body?.cancel().catch(() => undefined);
        return unchanged(h);
      }
      return new Response(hit.body, { status: hit.status, headers: h });
    }
  } catch { /* the copy is a convenience: ask the site */ }
  // The site is asked for the photo itself, without the browser's "has it changed?": its 304 has nothing to keep, so the
  // photos browsers hold were never kept here. The whole one is kept, and the browser's question answered from it.
  const ask = new Request(req);
  for (const name of ["if-none-match", "if-modified-since"]) ask.headers.delete(name);
  const res = await handler.fetch(ask, env as never, ctx as never);
  const same = res.status === 200 && notChanged(req, res.headers.get("etag"), res.headers.get("last-modified"));
  const cc = res.headers.get("cache-control") || "";
  if (res.status === 200 && /^public\b/.test(cc) && !res.headers.has("set-cookie")) {
    const h = new Headers(res.headers);
    h.set(MEDIA_CC, cc);
    h.set("cache-control", `public, max-age=${MEDIA_KEEP}`);
    const copy = new Response(same ? res.body : res.clone().body, { status: 200, headers: h });
    ctx.waitUntil(cache.put(key, copy).catch(() => {}));
  } else if (same) void res.body?.cancel().catch(() => undefined);
  return same ? unchanged(res.headers) : res;
}

/** Answers a request from the edge's copy when it may, else renders it (and keeps a copy). */
export async function servePage(req: Request, env: Env, ctx: Ctx, handler: Handler, cache: Cache | null = edgeCache(), now: number = Date.now()): Promise<Response> {
  if (env.PAGE_CACHE === "off" || !cache) return wantsPage(req) ? orDown(req, env, ctx, handler) : handler.fetch(req, env as never, ctx as never);
  const media = mediaKey(req);
  if (media) return serveMedia(media, req, env, ctx, handler, cache);
  const version = env.CF_VERSION_METADATA?.id || "local";
  let key = await brief(pageCacheKey(req, version));
  const first = key ? null : firstVisitKey(req, version);
  if (!key && !first) {
    if (!wantsPage(req)) return handler.fetch(req, env as never, ctx as never);
    // a page that is the visitor's own (signed in, a preview): nothing kept to fall back on, but never Cloudflare's error page
    return orDown(req, env, ctx, handler);
  }
  const rsc = isRsc(req);
  const draw = toDraw(req);
  // a move's data answers for its minute alone, sooner than the shared store has it elsewhere: whole pages only
  const kv = rsc ? null : env.PAGES_KV ?? null;
  const { pathname } = new URL(req.url), live = LIVE.test(pathname), staleFor = pathname === "/" ? HOME_STALE : PAGE_STALE;
  /** How a copy kept at `stored` may answer now: "hit" within its minute; "stale" for six hours of the same day in
   *  Jeddah (Home for ten minutes), never on a live page; null when it may not. */
  const may = (stored: number): "hit" | "stale" | null =>
    now - stored <= PAGE_TTL * 1000 ? "hit" : now - stored <= staleFor * 1000 && jeddahDay(stored) === jeddahDay(now) && !live && !rsc ? "stale" : null;
  /** Keeps a page for everyone it may answer: in this data centre, and in the shared store for the others. */
  const keep = async (k: string, res: Response, at: number, text: string) => {
    const copy = toStore(res, at, text);
    await Promise.all([sharedPut(kv, k, copy.headers, text), cache.put(k, copy)]);
  };
  /** Notes the language the site chose for this visitor's browser languages, for the next first visit with the same. */
  const note = (lang: string) => cache.put(first as string, new Response(lang, { headers: { "content-type": "text/plain", "cache-control": `public, max-age=${PAGE_STALE}` } }));

  let hit: Response | undefined;
  try {
    if (first) {
      const learnt = await cache.match(first);
      const lang = learnt ? (await learnt.text()).trim() : "";
      if (LANGS.has(lang)) key = await brief(pageCacheKey(withLang(req, lang), version));
    }
    hit = key ? await cache.match(key) : undefined;
    // a move inside the site never gets an old copy, not even when the site then fails: Next loads the page itself
    const state = hit ? may(storedAt(hit.headers)) : null;
    if (rsc && !state) hit = undefined;
    if (hit && state) {
      const k = key as string;
      const began = refreshing.get(k);
      if (state === "stale" && (began === undefined || now - began > REFRESH_LOST_MS)) {
        refreshing.set(k, now);
        ctx.waitUntil((async () => {
          try {
            const res = await handler.fetch(new Request(draw), env as never, ctx as never);
            if (storable(res)) await keep(k, res, Date.now(), await res.text());
            // a page taken down goes from the edge too: kept, the old page was answered for the rest of the six hours
            else if (gone(res)) await Promise.all([cache.delete(k), sharedDrop(kv, k)]);
          } catch { /* the next visitor draws it */ } finally { if (refreshing.get(k) === now) refreshing.delete(k); }
        })());
      }
      return fromStore(hit, req, state);
    }
  } catch { /* the edge's copy is a convenience: render */ }

  // Nothing here may answer. The shared store is asked for another data centre's copy (and, on a first visit, for the
  // language those browser languages are drawn in) while the page is drawn.
  const elsewhere = (async (): Promise<Found | null> => {
    if (!kv) return null;
    let k = key;
    if (!k && first) {
      const lang = (await sharedGet(kv, first))?.text ?? "";
      if (!LANGS.has(lang)) return null;
      ctx.waitUntil(note(lang).catch(() => {}));
      k = await brief(pageCacheKey(withLang(req, lang), version));
    }
    const copy = k ? await sharedGet(kv, k) : null;
    return k && copy ? { k, copy } : null;
  })().catch(() => null);

  const drawn = (async (): Promise<Response> => {
    // The site cannot answer (it threw, or a 5xx): the copy in hand is better than an error page, whatever its age (no
    // store holds one past six hours); with none, the site's own error page stands, and a throw gets the plain page.
    const inHand = async (): Promise<Response | null> => {
      if (hit && !hit.bodyUsed) return hit;
      const other = await elsewhere;
      return other && copyOf(other.copy);
    };
    let res: Response;
    try {
      res = await handler.fetch(draw, env as never, ctx as never);
    } catch (e) {
      const c = await inHand();
      if (c) return fromStore(c, req, "stale");
      if (rsc) throw e;
      return downPage();
    }
    if (res.status >= 500) {
      const c = await inHand();
      if (c) return fromStore(c, req, "stale");
      if (refused(res) && !rsc) return downPage(); // not even the site's error page: the Worker was stopped (lib/ask-again.ts)
    }
    if (!storable(res, rsc)) {
      // a page taken down while only the shared store had a copy goes from there too
      if (kv && gone(res)) ctx.waitUntil(elsewhere.then((o) => (o || key ? sharedDrop(kv, (o?.k ?? key) as string) : undefined)));
      return res;
    }
    const copy = res.clone();
    ctx.waitUntil((async () => {
      const text = await copy.text();
      if (rsc) {
        // kept only when nothing in it failed, for its minute, in this data centre; a language is never learnt from data
        if (key && !FAILED_ROW.test(text)) await cache.put(key, toStore(copy, now, text, PAGE_TTL));
        return;
      }
      // A first visit whose Accept-Language is new here: the page is kept under the language it turns out to be in (read
      // from the page itself), and that language noted for the header, so the two always agree.
      const lang = key ? null : pageLang(text);
      const k = key ?? (lang ? await brief(pageCacheKey(withLang(req, lang), version)) : null);
      if (!k) return;
      if (first && lang) await Promise.all([note(lang), sharedPut(kv, first, null, lang)]);
      await keep(k, copy, now, text);
    })().catch(() => {}));
    const h = new Headers(res.headers);
    h.set("cache-control", BROWSER_CACHE);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  })();
  if (!kv) return drawn;

  const soonest = await Promise.race([drawn, elsewhere.then<Response | Found>((o) => (o && may(storedAt(new Headers(o.copy.headers))) ? o : drawn))]);
  if (soonest instanceof Response) return soonest;
  // The copy came first. It is kept here too, for whoever comes before the page being drawn is done (the page then takes
  // its place); this visitor's own drawing goes to nobody.
  const { k, copy } = soonest;
  const near = copyOf(copy);
  near.headers.set("cache-control", `public, max-age=${Math.max(PAGE_TTL, PAGE_STALE - Math.round((now - storedAt(near.headers)) / 1000))}`);
  refreshing.set(k, now);
  const placed = cache.put(k, near).catch(() => {});
  ctx.waitUntil(placed);
  // the page turns out to have been taken down: the copy just placed here goes too, as the store's does
  ctx.waitUntil(drawn.then(async (r) => { if (gone(r)) { await placed; await cache.delete(k); } await r.body?.cancel(); }).catch(() => {}).finally(() => { if (refreshing.get(k) === now) refreshing.delete(k); }));
  return fromStore(copyOf(copy), req, "shared");
}

const SITE = "https://micromobility.sa";

/** The canonical address of a page asked for at its plain address (no ?lang=): the plain address
 *  itself, the "x-default" its language links name (lib/seo.ts). The page names the address of the
 *  language it was drawn in, which is right for /club?lang=ar - but at /club it pointed search engines
 *  from the x-default to one of its own alternates (Lighthouse: "points to another hreflang location").
 *  worker.js rewrites it on the way out, after the edge's copy (kept per language) is stored or read.
 *  Null when the address names a language, or is not a site page (the account, the API, a file). */
export function plainCanonical(req: Request): string | null {
  if (req.method !== "GET") return null;
  const url = new URL(req.url);
  if (url.searchParams.has("lang") || SKIP.test(url.pathname) || /\.[a-z0-9]+$/i.test(url.pathname)) return null;
  return SITE + (url.pathname === "/" ? "/" : url.pathname.replace(/\/+$/, ""));
}

function edgeCache(): Cache | null {
  try { return ((globalThis as { caches?: { default?: Cache } }).caches?.default) ?? null; } catch { return null; }
}
