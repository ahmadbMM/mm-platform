// Fetching the next page as a visitor goes to its link (2026-12-25): the mouse resting there, the
// keyboard's focus, and for a plain link the press itself. By the time the link is let go, the page is often in the browser.
//
// Never a page the site would have to draw for a guess. Every link in view used to be fetched, thirteen drawings for one
// visit of Home (2026-10-05), so links were made to fetch nothing. Now the edge keeps most pages for everyone
// (lib/page-cache.ts), and only what it answers is fetched here:
//   - the pages that are the same for everyone, signed in or not (FREE);
//   - the rest it keeps, once this browser is known to be signed out. A signed-in rider's Home, Club or Experiences is
//     their own, drawn from their bookings in the database: never on a guess. Who is signed in is what the page's first
//     check heard (components/account/EmergencyGateLoader.tsx asks on every page): <html data-signed="out">.
// A registration form is one of the first since 2026-12-30: the edge keeps its first screen for everyone (page-cache.ts FORM_PAGES).
// Fetched, never run: no pop-up, step count or analytics of a page nobody opened. Never an address with a question in it
// (?kind=, ?month=), drawn each time, nor one that does something when asked (the API; an old /ar/... address, which sets
// the language; the store, which leaves the site, or, where it is the site's own (staging), says its stock, as the
// Marketplace does; a payment or an order).
//
// Two ways, by what the link is:
//   - the site's own <Link> (i18n/Link.tsx) moves inside the page: aheadOf() says whether the router may fetch;
//   - a plain <a>, as most of the site's links are, opens a new page: AHEAD_RULES, the speculation rules the layout writes
//     once (Chrome, Edge, Samsung Internet; other browsers pass over them). They leave the site's <Link> (a[data-nav]) out.
// lib/__tests__/ahead.test.ts holds both to the edge's own rules, so neither asks for a page the edge does not keep.

/** The same for everyone: lib/page-cache.ts ACCOUNT_FREE_PAGES. */
const FREE: readonly string[] = ["about", "help", "terms", "privacy", "journal", "gallery", "business", "routes", "bikes", "ambassadors", "races"];
/** The registration forms, the same for everyone as well: lib/page-cache.ts FORM_PAGES. */
const FORMS: readonly string[] = ["/community/registration", "/petromin", "/saturday", "/lockers", "/farmhouse"];
/** Drawn for each visitor, or no page at all, by the first part of the address (page-cache.ts SKIP, and proxy.ts's own). The
 *  forms' are here for what is under them (/lockers/7, a locker's tag); a form's own address is in FORMS. */
const EACH: readonly string[] = ["api", "_next", "media", "b", "account", "bookings", "feedback", "ask", "preview", "login", "store", "ride", "claim", "pay", "saved", "marketplace", "community", "petromin", "saturday", "lockers", "farmhouse"];

/** How long a mouse rests on a link before it is taken as meant (a pointer crossing the menu means none of it). */
export const HOVER_MS = 100;

/** Whether a <Link>'s page is worth the router fetching ahead. `out`: nobody is signed in on this browser. */
export function aheadOf(href: unknown, out: boolean): boolean {
  const path = typeof href === "string" ? href.split("#")[0] : "";
  if (!/^\/(?!\/)[^?.]*$/.test(path)) return false;
  if (FORMS.includes(path)) return true;
  const [, first = "", second = ""] = path.split("/");
  if (EACH.includes(first) || /^[a-z]{2}$/.test(first)) return false;
  if ((first === "bikes" && /^\d+$/.test(second)) || (first === "testimonials" && second === "write")) return false;
  return out || FREE.includes(first);
}

const under = (names: readonly string[]) => names.flatMap((n) => [`/${n}`, `/${n}/*`]);
const rule = (eagerness: "moderate" | "conservative", ...and: object[]) => ({
  eagerness,
  where: { and: [...and, { not: { href_matches: ["/*\\?(.+)", "/*.*"] } }, { not: { selector_matches: ["a[data-nav]", "a[target]", "a[download]", "a[rel~=nofollow]"] } }] },
});
const OUT = { selector_matches: "html[data-signed=out] a" };
const DATES = under(["experiences"]);
const KEPT = { not: { href_matches: [...under(EACH), "/:lang([a-z]{2})", "/:lang([a-z]{2})/*", "/bikes/:tag(\\d+)", "/testimonials/write"] } };

/** The speculation rules, as the layout writes them. "moderate" is a mouse resting 200 ms (on a phone, a link in view as
 *  the scrolling stops), "conservative" the press itself. Chrome uses a fetched page for up to five minutes, and a page
 *  that says a date's places is never older than one (page-cache.ts LIVE), so those are fetched when pressed. */
export const AHEAD_RULES: string = JSON.stringify({
  prefetch: [
    rule("moderate", { href_matches: under(FREE) }, KEPT),
    rule("moderate", { href_matches: FORMS }),
    rule("moderate", OUT, { href_matches: "/*" }, KEPT, { not: { href_matches: DATES } }),
    rule("conservative", OUT, { href_matches: DATES }),
  ],
});

/** What the page's first check heard: whether nobody is signed in. A sign-in or sign-out takes it back (quiet.ts
 *  forgetQuiet, which every one of them goes through): the rules above then match no page of anyone's own, and the browser
 *  drops what it had fetched by them. */
export function sayOut(out: boolean): void {
  const root = typeof document === "undefined" ? null : document.documentElement;
  if (out) root?.setAttribute("data-signed", "out");
  else root?.removeAttribute("data-signed");
}
export const isOut = (): boolean => typeof document !== "undefined" && document.documentElement.getAttribute("data-signed") === "out";
