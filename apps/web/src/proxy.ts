import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { LANG_COOKIE, routing } from "./i18n/routing";
import { hiddenPageTarget, isComingSoon, loadSiteContent, siteCanOpen } from "./lib/site";
import { comingSoonTarget } from "./lib/coming-soon-route";
import { PREVIEW_COOKIE, isStaffToken } from "./lib/preview";
import { ACCOUNT_COOKIE, IN_COOKIE, OFF_COOKIE } from "./lib/account-core";
import { DESK_RATE } from "./lib/desk-rating";
import { askedLang } from "./lib/lang-url";
import { BOOKING_URL, STORE_URL } from "./lib/links";
import { storeOpen } from "./lib/store-core";
import { NO_PAGE_CACHE } from "./lib/page-cache";
import { apexTarget, movedStatus } from "./lib/canonical-host";
import { SECURITY_HEADERS } from "./lib/security-headers";
import { reportServerError } from "./lib/server-error";
import { SITE_URL } from "./lib/seo";
import { hiddenCard } from "./lib/xp/share-card";

const intl = createMiddleware(routing);

// The registration forms' addresses (see the matcher below).
// (micromobility.sa/dukan and /petromin-invite were pages of their own for two days; since 2026-11-13 Dukan's employees and
// Petromin's guests are on /petromin, and those two addresses are no page at all: not found, like any other.)
const FORM_ADDRESSES = ["/community/registration", "/petromin", "/saturday", "/lockers", "/farmhouse"];
export function formAddress(pathname: string): string | null {
  const p = pathname.toLowerCase().replace(/\/+$/, "");
  return FORM_ADDRESSES.includes(p) ? p : null;
}
// The forms that are pages of the website now (app/[locale]/<address>: the site's header, footer and languages around
// the form; the user, 2026-11-09). A form opens whatever Coming Soon says (drawn alone while the site is closed:
// components/forms/FormPage.tsx). The page each build writes was served here too, with ?classic=1, until the owner
// retired it on 2026-12-25: the word is not read any more, and an old link with it opens the website's page.
export const SITE_FORMS: readonly string[] = ["/community/registration", "/petromin", "/saturday", "/lockers", "/farmhouse"];

// micromobility.sa/defe was the Defe x MicroMobility booking page for the Saturday Social Ride (2026-10-17); the user
// turned it off on 2026-11-09 ("we don't need it anymore"). A link to it still around (Defe's posts, a shared message)
// opens the Saturday ride's page, in the language it asked for; its other questions (a Defe code) mean nothing there.
// Temporary (307), so no browser keeps it should the page come back.
export function defeTarget(pathname: string, params: URLSearchParams): string | null {
  if (!/^\/defe\/?$/i.test(pathname)) return null;
  const lang = askedLang(params);
  return "/saturday" + (lang ? `?lang=${lang}` : "");
}

// micromobility.sa/store opens the online store (a hosted Salla shop, on its own domain), at the
// address staff set (Website > Whole site > Other addresses), in Arabic when the visitor reads Arabic
// or no language is known, and in English for every other of the site's languages (the shop has only
// the two; bug hunt 2026-11-18). The language is the one asked for or last picked, else the browser's. Before Coming Soon, so the shop is reachable while the site is
// closed. Temporary (307): the shop's address can change without browsers keeping the old one.
// Once staff open the site's own store (store.open, with payments on: lib/store-core.ts storeOpen),
// /store and everything under it are the site's pages (app/[locale]/store). While it is closed, its
// shopping pages (a product, the cart, checkout) go to the shop too; an order's page and Track order
// still answer, so an order placed before the store closed stays reachable.
const STORE_PATH = /^\/(?:(en|ar)\/)?store(?:\/([^/]*))?(?:\/.*)?$/;
const STORE_KEPT = new Set(["order", "track"]);
export async function storeTarget(pathname: string, req: NextRequest): Promise<string | null> {
  const m = pathname.match(STORE_PATH);
  if (!m || STORE_KEPT.has(m[2] ?? "")) return null;
  const content = await loadSiteContent();
  if (storeOpen(content)) return null;
  const set = content?.["site.links.store"];
  const href = set && typeof set === "object" ? String((set as { href?: unknown }).href ?? "") : "";
  const base = (/^https:\/\//i.test(href) ? href : STORE_URL).replace(/\/+$/, "");
  const lang = m[1] || askedLang(req.nextUrl.searchParams) || req.cookies.get(LANG_COOKIE.name)?.value;
  const known = !!lang && (routing.locales as readonly string[]).includes(lang);
  // a first visit: the language the browser asks for, as every page of the site follows it
  const first = known ? lang : /^\s*([a-z]{2,3})\b/i.exec(req.headers.get("accept-language") ?? "")?.[1].toLowerCase() ?? "ar";
  return `${base}/${first === "ar" ? "ar" : "en"}`;
}

// The Saturday ride's posters (the user, 2026-12-15: the codes "under micromobility.sa not the experiences subdomain").
// PRINTED on A3 posters, so these three never change or go; each opens the booking app, whatever the site's state:
//   /ride/check-in?satci=<code>   checks a member in, sends anyone else to the staff. The code stays in the query as
//                                 ?satci=, which the ticket's own scanners (the app's and the site's) read off the poster.
//   /ride/route                   the ride's route: the Google Maps link and the Garmin file
//   /ride/feedback                the rating of the account's latest Saturday ride
// Temporary (307) and never kept, so the app's side can move without a phone remembering the old one.
const RIDE_PAGE = /^\/ride\/(check-in|route|feedback)\/?$/i;
export function rideTarget(pathname: string, params: URLSearchParams): string | null {
  const m = RIDE_PAGE.exec(pathname);
  if (!m) return null;
  const to = new URL("my-bookings", BOOKING_URL), page = m[1].toLowerCase();
  if (page === "route") to.searchParams.set("route", "saturday");
  else if (page === "feedback") to.searchParams.set("rate", "saturday");
  else {
    const code = params.get("satci") ?? "";
    if (/^[A-Za-z0-9-]{4,40}$/.test(code)) to.searchParams.set("satci", code);
  }
  const lang = askedLang(params);
  if (lang) to.searchParams.set("lang", lang);
  return to.toString();
}

// The return desk's code (2026-12-30; PRINTED: micromobility.sa/feedback never changes). A phone signed in to the booking
// app alone (lib/account-core.ts IN_COOKIE says "b", and no account of this site comes with the request) goes there: the
// app opens tonight's booking on its rating, or sends the phone back as /feedback?from=app when it has none, and it is
// never sent twice. Signed in here, the page itself looks for tonight's ride (app/[locale]/feedback); signed out on both,
// it is the form at once.
const FEEDBACK_PAGE = /^\/feedback\/?$/;
export function deskTarget(pathname: string, params: URLSearchParams, cookie: (name: string) => string | undefined): string | null {
  if (!FEEDBACK_PAGE.test(pathname) || params.get("from") === "app") return null;
  if (cookie(ACCOUNT_COOKIE) || cookie(OFF_COOKIE) || !(cookie(IN_COOKIE) ?? "").includes("b")) return null;
  const to = new URL("my-bookings", BOOKING_URL), lang = askedLang(params);
  to.searchParams.set("rate", DESK_RATE);
  if (lang) to.searchParams.set("lang", lang);
  return to.toString();
}

// The staff preview page; the staff page still opens it as /en/preview or /ar/preview.
const PREVIEW_PAGE = /^(?:\/(?:en|ar))?\/preview\/?$/;
// A fleet bike's NFC tag page: /bikes/<its number> (components/bikes/FleetBike.tsx).
const FLEET_PAGE = /^\/bikes\/\d{1,6}\/?$/;
// A bike's own tag on a phone signed in to the booking app (2026-12-30): "Problem with the bike" there, with this bike
// named, when its rider is on a bike today; with nobody on one the app sends the phone back as /bikes/42?from=app, and it
// is never sent twice. A staff phone has gone to the staff app before this (staffTapTarget); everyone else gets the page.
export function tagTarget(pathname: string, params: URLSearchParams, cookie: (name: string) => string | undefined): string | null {
  if (!FLEET_PAGE.test(pathname) || params.get("from") === "app") return null;
  if (cookie(OFF_COOKIE) || !(cookie(IN_COOKIE) ?? "").includes("b")) return null;
  const to = new URL("my-bookings", BOOKING_URL), lang = askedLang(params);
  to.searchParams.set("bikeproblem", String(Number(pathname.split("/")[2])));
  if (lang) to.searchParams.set("lang", lang);
  return to.toString();
}
// The Learn to ride sign-up (owner, 2026-09-28: usable now, "linked to the main website the same
// way the forms are"): open whatever Coming Soon and the Experiences switch say. Only its own
// switch (Experiences > Learn to ride) closes it, which the page itself reads; while the site is
// Coming Soon the page stands alone, with nothing that leads into the closed site
// (app/[locale]/experiences/learn). The old /en and /ar addresses too, which next-intl sends on.
const LEARN_PAGE = /^(?:\/(?:en|ar))?\/experiences\/learn\/?$/;
// The Privacy Notice opens the same way: the Learn to ride sign-up (and the registration forms)
// link to it, and the notice a sign-up agrees to must be readable whatever the site's state. While
// the site is Coming Soon it stands alone too (app/[locale]/privacy).
const PRIVACY_PAGE = /^(?:\/(?:en|ar))?\/privacy\/?$/;
// The Returns and Complaints pages (the store build, 2026-11-15, L12) open the same way: a returns promise made anywhere -
// the footer, a product page, the payment page - must lead to the policy whatever the site's, the store's and the Help
// page's switches say, and so must the way to complain. While the site is Coming Soon they stand alone too.
export const POLICY_PAGE = /^(?:\/(?:en|ar))?\/(?:returns|complaints)\/?$/;
// "Ask" (the owner, 2026-11-13: questions people answer signed in, everything under one link): micromobility.sa/ask
// (the open pages and the code box), /ask/<slug> (a page of questions) and /ask/<slug>/screen (the same page on a TV
// or a projector). Links shared in the community's chat and shown on a screen, so they open the same way, whatever
// the site's state: the first two stand alone while the site is Coming Soon, and the screen always does
// (app/[locale]/ask). A slug is lower-case letters, digits and single dashes.
const ASK_PAGE = /^(?:\/(?:en|ar))?\/ask(?:\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/screen)?)?\/?$/;
// Testimonials (the user, 2026-11-18: the page works by its link only until staff turn on the launch switch):
// micromobility.sa/testimonials (the published ones) and /testimonials/write (a signed-in rider writes one). Their link
// may be shared before the switch is on, so they open the same way as the Ask pages, whatever the site's state: alone
// while the site is Coming Soon (components/testimonials/TmFrame.tsx).
const TESTIMONIALS_PAGE = /^(?:\/(?:en|ar))?\/testimonials(?:\/write)?\/?$/;
// Race results (2026-12-01): micromobility.sa/results and one post (/results?id=7), which the pop-up and the booking app
// link: open the same way, whatever the site's state (alone while it is Coming Soon, TmFrame). The leaderboards' old
// address, /leaderboard, goes on to Results > Leaderboards (2026-12-08), so it opens the same way.
const RESULTS_PAGE = /^(?:\/(?:en|ar))?\/(?:results|leaderboard)\/?$/;
/** An Ask address typed with capitals (a phone's keyboard writes micromobility.sa/Ask off the big screen) is the same
 *  address in lower case; null for any other address. Only the path changes: a screen's key (?k=) is kept as written. */
export function askLower(pathname: string): string | null {
  return /^\/ask(?:\/|$)/i.test(pathname) && pathname !== pathname.toLowerCase() ? pathname.toLowerCase() : null;
}

/** Any other address with a capital in it (/Experiences off a poster, a phone's keyboard, a link typed by hand) is the same
 *  page in lower case, where no address of the site has one; null for an address without. What is written as %D8 stays as it
 *  is, and so do its questions (?ref=...). It was "not found" until the full hunt of 2026-12-30. */
export function lowerAddress(pathname: string): string | null {
  const low = pathname.replace(/%[0-9A-Fa-f]{2}|[A-Z]+/g, (m) => (m[0] === "%" ? m : m.toLowerCase()));
  return low === pathname ? null : low;
}

/** /community, the start of the membership form's address and no page of its own: the Club, which says what the community is and
 *  how to join, or the form itself while the Club is switched off. */
export function communityTarget(pathname: string, clubOn: boolean): string | null {
  return /^(?:\/(?:en|ar))?\/community\/?$/.test(pathname) ? (clubOn ? "/club" : "/community/registration") : null;
}

// A staff phone tapping a bike's chip goes to the staff app, not the bike's page (owner,
// 2026-09-29): staff.micromobility.sa/?bike=42 puts the bike into the check-in open on that phone,
// or opens the return of the rider who has it. The staff app marks its phones with this cookie,
// written for micromobility.sa each time its panel opens and taken away on sign-out; a rider's
// phone has none and gets the page. It only picks the address - the staff app asks for its own
// sign-in before it shows a bike - and the answer is never kept, since the same address answers
// two ways. /bikes/42 and the chips' older /?bike=42 (/b/42 reaches /bikes/42 first, next.config).
export const STAFF_TAP_COOKIE = "mm_staff_tap";
const STAFF_APP = "https://staff.micromobility.sa";
// A locker's tag (the booking app's lockers, 2026-11-09): micromobility.sa/lockers/7 (the lockers are plain numbers since
// the lockers page; a tag written before reads /lockers/L7). A staff phone goes on to staff.micromobility.sa/?locker=7
// (that locker's sheet, or into the check-in open on the phone); a rider's phone to the lockers page with that locker
// picked, /lockers?locker=7 (lockerRiderTarget). /lockers itself is the page (app/lockers, outside the proxy).
const LOCKER_PAGE = /^\/lockers\/([A-Za-z]{0,3}\d{1,4})\/?$/;
// A rider's show-at-desk QR (2026-11-09): micromobility.sa/lockers/r/<rental id>. A staff phone goes on to
// staff.micromobility.sa/?lkr=<id> (that rider's lockers that evening, keys handed in a tap); a rider's phone to /lockers.
const LOCKER_RENTAL = /^\/lockers\/r\/([0-9a-fA-F-]{36})\/?$/;
export function staffTapTarget(pathname: string, searchParams: URLSearchParams, cookie: string | undefined): string | null {
  if (cookie !== "1") return null;
  const lk = LOCKER_PAGE.exec(pathname);
  if (lk) return `${STAFF_APP}/?locker=${lk[1].toUpperCase()}`;
  const lr = LOCKER_RENTAL.exec(pathname);
  if (lr) return `${STAFF_APP}/?lkr=${lr[1].toLowerCase()}`;
  const code = FLEET_PAGE.test(pathname) ? pathname.split("/")[2] : pathname === "/" ? searchParams.get("bike") : null;
  return code && /^\d{1,6}$/.test(code) ? `${STAFF_APP}/?bike=${Number(code)}` : null;
}

/** A rider tapping a locker's tag: the lockers page with that locker picked (the page reads 7, 07 and L7 alike),
 *  any ?lang= kept. Null for anything else. */
export function lockerRiderTarget(pathname: string, searchParams?: URLSearchParams): string | null {
  // any of the site's languages: the lockers page speaks all sixteen, and this answer comes before the cookie is set
  const lang = searchParams ? askedLang(searchParams) : null;
  if (LOCKER_RENTAL.test(pathname)) return lang ? `/lockers?lang=${lang}` : "/lockers";
  const m = LOCKER_PAGE.exec(pathname);
  if (!m) return null;
  const q = new URLSearchParams({ locker: m[1].toUpperCase() });
  if (lang) q.set("lang", lang);
  return `/lockers?${q.toString()}`;
}

// /claim/<token> (and /en|ar/claim/<token>): the waitlist claim link's other spelling, sent to
// /?claim=<token>, any ?lang= kept. Null for anything else.
const CLAIM_PATH = /^(?:\/(?:en|ar))?\/claim\/([0-9a-fA-F]{32})\/?$/;
export function claimTarget(pathname: string, searchParams: URLSearchParams): string | null {
  const m = pathname.match(CLAIM_PATH);
  if (!m) return null;
  const q = new URLSearchParams({ claim: m[1].toLowerCase() });
  const lang = searchParams.get("lang");
  if (lang && /^[a-z]{2}$/.test(lang)) q.set("lang", lang);
  return `/?${q.toString()}`;
}

/** Every page's address is answered here first, so an error here takes the whole site down. Next tells instrumentation.ts of a
 *  proxy's errors only where the proxy runs on the edge runtime, and this one runs on Node: it is reported here, then
 *  thrown on to the error page as before. */
export default async function proxy(req: NextRequest) {
  try {
    return await answer(req);
  } catch (e) {
    reportServerError(e, req.method, { routePath: "/proxy", routeType: "proxy" });
    throw e;
  }
}

async function answer(req: NextRequest) {
  // The handoff spec writes the tag URL as /?bike=42; the chips carry /b/42, and the page now
  // lives at /bikes/42 (next.config redirects the chips' address there). Anything still using
  // the query form is moved over here rather than through next.config redirects, because those
  // append the original query and would leave ?bike=42 sitting in the address bar. The code
  // belongs in the path or nowhere.
  const { pathname, searchParams } = req.nextUrl;
  // www.micromobility.sa is the same site: every address moves to micromobility.sa, path and query
  // kept (lib/canonical-host.ts; worker.js does it first in production, before the edge's copies).
  const apex = apexTarget(req.url);
  if (apex) return NextResponse.redirect(apex, movedStatus(req.method));
  // The forms answer at one lower-case address each; a link typed or printed another way
  // (/Petromin, /community/Registration/) is sent there, as their own Workers did.
  const defe = defeTarget(pathname, searchParams);
  if (defe) return NextResponse.redirect(new URL(defe, req.url), 307);
  const ride = rideTarget(pathname, searchParams);
  if (ride) {
    const res = NextResponse.redirect(ride, 307);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  // Which phone it is decides, so the answer is never kept.
  const desk = deskTarget(pathname, searchParams, (name) => req.cookies.get(name)?.value);
  if (desk) {
    const res = NextResponse.redirect(desk, 307);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  const ask = askLower(pathname);
  if (ask) return NextResponse.redirect(new URL(ask + req.nextUrl.search, req.url), 307);
  const form = formAddress(pathname);
  if (form && form !== pathname) return NextResponse.redirect(new URL(form + req.nextUrl.search, req.url), 301);
  const store = await storeTarget(pathname, req);
  if (store) return NextResponse.redirect(store, 307);
  const staffTap = staffTapTarget(pathname, searchParams, req.cookies.get(STAFF_TAP_COOKIE)?.value);
  if (staffTap) {
    const res = NextResponse.redirect(staffTap, 307);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  const tag = tagTarget(pathname, searchParams, (name) => req.cookies.get(name)?.value);
  if (tag) {
    const res = NextResponse.redirect(tag, 307);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  // The same address answers a staff phone and a rider's two ways, so neither answer is kept.
  const lockerTo = lockerRiderTarget(pathname, searchParams);
  if (lockerTo) {
    const res = NextResponse.redirect(new URL(lockerTo, req.url), 307);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  // A waitlist claim link written as /claim/<token> goes to the address the booking app uses,
  // /?claim=<token> (app/[locale]/page.tsx draws the card there, whatever the site's state).
  const claim = claimTarget(pathname, searchParams);
  if (claim) return NextResponse.redirect(new URL(claim, req.url), 307);
  const low = lowerAddress(pathname);
  if (low) return NextResponse.redirect(new URL(low + req.nextUrl.search, req.url), 308);
  if (pathname === "/") {
    const code = searchParams.get("bike");
    if (code && /^\d{1,6}$/.test(code)) {
      // any ?lang= kept, as the locker's and the claim link's redirects keep it: the bike's page then sets the cookie
      const asked = askedLang(searchParams);
      const to = new URL(`/bikes/${Number(code)}${asked ? `?lang=${asked}` : ""}`, req.url);
      return NextResponse.redirect(to, 307);
    }
  }
  // ?lang=ar / ?lang=en shows the page in that language at the address as given, and keeps it
  // as the visitor's language from then on. next-intl reads the language from the cookie, so
  // the request is given it here; the answer (a page or a redirect) sets it for the next ones.
  const lang = askedLang(searchParams);
  if (lang) req.cookies.set(LANG_COOKIE.name, lang);
  let unknownState = false;
  const keepLang = (res: NextResponse) => {
    if (unknownState) res.headers.set(NO_PAGE_CACHE, "1");
    if (lang) res.cookies.set(LANG_COOKIE.name, lang, { path: "/", maxAge: LANG_COOKIE.maxAge, sameSite: "lax" });
    return res;
  };
  // A fleet bike's tag page (/bikes/42: a rider tapping a sticker) opens whatever the site's
  // state - Coming Soon on, or the Bikes page not switched on. It is never a catalogue page: a
  // category's address starts with a letter (the database insists), so digits can only be a tag.
  // The Learn to ride sign-up, the Privacy Notice, the Returns and Complaints pages, the Ask pages, the testimonials' and
  // race results open the same way (LEARN_PAGE, PRIVACY_PAGE, POLICY_PAGE, ASK_PAGE, TESTIMONIALS_PAGE, RESULTS_PAGE).
  // A form's page (SITE_FORMS) carries the site's security headers from here: next.config.ts leaves its address out.
  // The site's state is read before these pages too (kept a minute, so it costs nothing more): they draw themselves from
  // it (lib/page-state.ts), so one drawn with no copy of it is marked like any other and the edge never keeps it.
  const content = siteCanOpen() ? await loadSiteContent() : null;
  unknownState = siteCanOpen() && content === null;
  if (form) {
    const res = keepLang(intl(req));
    for (const { key, value } of SECURITY_HEADERS) res.headers.set(key, value);
    return res;
  }
  if (FLEET_PAGE.test(pathname) || LEARN_PAGE.test(pathname) || PRIVACY_PAGE.test(pathname) || POLICY_PAGE.test(pathname) || ASK_PAGE.test(pathname) || TESTIMONIALS_PAGE.test(pathname) || RESULTS_PAGE.test(pathname)) return keepLang(intl(req));
  // While the site is Coming Soon, it is the only page: /login, /about and anything else go
  // back to it. /store forwards to the shop before this runs (above), and the old /b/42 tag
  // address is redirected to /bikes/42 before this runs (next.config redirects).
  // Until Home exists the site is closed whatever staff have set, so nothing is read here yet.
  // Once it is open, a page staff have not switched on (Website > Pages) goes to its stand-in, else to Home (lib/site.ts STAND_IN).
  // The state is the last good copy read (lib/memo.ts: this instance's, else the edge's), so a
  // database blip keeps the site as staff left it. Only with no copy anywhere is it read as Coming
  // Soon - and then the page is marked so the edge never keeps it for everyone (lib/page-cache.ts).
  const closed = siteCanOpen() ? isComingSoon(content) : true;
  const community = communityTarget(pathname, !closed && hiddenPageTarget("/club", content) === null);
  if (community) return keepLang(NextResponse.redirect(new URL(community, req.url), 307));
  const soon = closed ? comingSoonTarget(pathname) : hiddenPageTarget(pathname, content);
  // A signed-in staff member previewing the site (lib/preview.ts) passes; the preview page itself
  // must always load, since it is how preview starts.
  const previewing = soon && !PREVIEW_PAGE.test(pathname) ? await isStaffToken(req.cookies.get(PREVIEW_COOKIE)?.value) : false;
  if (soon && !previewing && !PREVIEW_PAGE.test(pathname)) return keepLang(NextResponse.redirect(new URL(soon, req.url), 307));
  // A members' or a tag holders' kind, asked for by nobody signed in: its name and picture for a chat's preview of the link,
  // and the way to sign in for a person (lib/xp/share-card.ts). Never kept: an account's answer is the page itself.
  const signedOut = !req.cookies.get(ACCOUNT_COOKIE)?.value || !!req.cookies.get(OFF_COOKIE)?.value;
  const card = signedOut && !previewing ? hiddenCard(pathname, req.nextUrl.search, lang, SITE_URL) : null;
  if (card) return keepLang(new NextResponse(card, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow", [NO_PAGE_CACHE]: "1" } }));
  // No Link header naming the page's languages: the page's own <link rel="alternate"> tags do that
  // (lib/seo.ts), and the header - 1.5 KB on every answer, the page's data included - said the same.
  return keepLang(intl(req));
}

// /b/* is the tag pages' old address: the NFC chips hold micromobility.sa/b/42, and next.config
// redirects it to /bikes/42 before anything here runs. It stays excluded so that address is never
// handled as a site page, whatever else changes. /bikes/42 itself does come here (FLEET_PAGE).
// Only /b and /api themselves and what is under them: a bare "b" also caught /business, which
// was a 404 once its address lost the /en in front.
// The registration forms come here too: a form that is a page of the website is drawn through next-intl like any page
// (whatever Coming Soon says).
export const config = { matcher: ["/((?!api/|api$|b/|b$|_next|.*\\..*).*)"] };
