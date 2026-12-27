// The rain warning (the owner, 2026-12-27: "put a warning today in the website until 11 pm that not to speed today in
// the circuit because of the rain"): a band at the top of every page and a box on every booking's ticket
// (components/site/RainWarning.tsx), until 23:00 in Jeddah that night. It goes by itself: the server stops drawing it
// then, and a page already open takes it away at that moment (a page kept at the edge can be a little older than the
// hour: lib/page-cache.ts). For the next wet day, move the moment below; the words are the component's.

/** When the warning ends: 23:00 in Jeddah (UTC+3 all year) on 27 December 2026. */
export const RAIN_UNTIL = Date.parse("2026-12-27T23:00:00+03:00");

/** Whether the warning is still to be read at `now`. */
export const rainNow = (now: number, until: number = RAIN_UNTIL): boolean => now < until;

/** Whether a page being drawn carries the warning: until it ends, and never under the site's browser checks
 *  (MM_TEST_SITE_OPEN, lib/site.ts: never set on the Worker), whose pages must be the same at any hour of any day. */
export const rainDrawn = (now: number = Date.now()): boolean => rainNow(now) && process.env.MM_TEST_SITE_OPEN !== "1";
