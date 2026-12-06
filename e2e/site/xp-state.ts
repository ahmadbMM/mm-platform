// Which Experiences a browser test meets (apps/web/src/lib/xp/switch.ts). The site under test runs in test mode
// (MM_TEST_SITE_OPEN=1), where the rebuilt Experiences are on unless a request carries the cookie mm_xp=v1. The suites
// that check the site as visitors have it today start every browser with that cookie (XP_V1, set once in each
// playwright config), so they keep testing what is live until the switch is turned on for everyone. A spec for the
// rebuilt pages starts without it: test.use({ storageState: XP_V2 }).
const cookie = { name: "mm_xp", value: "v1", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" as const };
// The MMC x KAUST pop-up on Home (apps/web/src/components/merch/MerchPop.tsx) shows once to every new browser while orders
// are open; a suite that is not about it starts as a browser that has seen it, so it never covers the page under test.
// A spec about it starts without (tests-account/merch.spec.ts: MERCH_POP).
const merchSeen = { ...cookie, name: "mm_merch_pop", value: "1" };

/** Today's pages: the old picker on /experiences, and no page at /experiences/<kind>. */
export const XP_V1 = { cookies: [cookie, merchSeen], origins: [] };
/** The rebuilt Experiences. */
export const XP_V2 = { cookies: [merchSeen], origins: [] };
/** Today's pages, as a browser that has not seen the MMC x KAUST pop-up yet. */
export const MERCH_POP = { cookies: [cookie], origins: [] };
