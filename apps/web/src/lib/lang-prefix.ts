import { LOCALE_CODES } from "../i18n/locales";

// An old address with its language in front (/ar/club) and every pick in the header's language menu (SiteNav.tsx, which asks
// for that address): the page has no language in its address since 2026-09-25, so the site answers "go to /club", in that
// language from then on. That answer is the same whatever the site holds, and it crossed to Frankfurt and back for it, 0.12 to
// 0.17 s before the page itself was even asked for: the front answers it beside the visitor since 2026-12-30 (edge/front.js).
//
// Exactly as the site does (proxy.ts, next-intl's middleware):
//   - a temporary move (307) to the address without the language, every question in it kept;
//   - the language is kept for a year (i18n/routing.ts LANG_COOKIE, whose cookie this is), but only for a page the visitor
//     opens. A move inside the site (Sec-Fetch-Dest: empty) sets none here: the link itself has just written it in the browser,
//     and a page Next asks for again behind the visitor's back would put the old language back. A page opened through the
//     offline helper (public/sw.js asks for it again itself) also comes as "empty", but its Sec-Fetch-Mode is still navigate;
//   - ?lang= in the address wins over the one in front, as it does on the page.
// Left to the site: an address it does not simply move (the store, a waitlist claim's link, /community, a capital letter),
// and any with a character no page of the site has in its address (a dot, a %, a second slash).
const PREFIXED = new RegExp(`^/(${LOCALE_CODES.join("|")})((?:/[a-z0-9_~-]+)*)/?$`);
const OWN = /^\/(?:store|claim|community)(?:\/|$)/;
const COOKIE = "NEXT_LOCALE";
const YEAR = 60 * 60 * 24 * 365;

/** The front's answer to an address with its language in front, or null when the site is to answer. */
export function langPrefixAnswer(req: Request): Response | null {
  if (req.method !== "GET" && req.method !== "HEAD") return null;
  const url = new URL(req.url);
  const m = PREFIXED.exec(url.pathname);
  if (!m || (OWN.test(m[2]) && m[2] !== "/community/registration")) return null;
  const headers = new Headers({ location: (m[2] || "/") + url.search, "cache-control": "private, no-store" });
  const dest = req.headers.get("sec-fetch-dest");
  if (dest === null || dest === "document" || req.headers.get("sec-fetch-mode") === "navigate") {
    const asked = url.searchParams.get("lang") ?? "";
    const lang = (LOCALE_CODES as readonly string[]).includes(asked) ? asked : m[1];
    headers.append("set-cookie", `${COOKIE}=${lang}; Path=/; Max-Age=${YEAR}; SameSite=lax`);
  }
  return new Response(null, { status: 307, headers });
}
