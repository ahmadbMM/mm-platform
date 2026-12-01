// Which Experiences a browser test meets (apps/web/src/lib/xp/switch.ts). The site under test runs in test mode
// (MM_TEST_SITE_OPEN=1), where the rebuilt Experiences are on unless a request carries the cookie mm_xp=v1. The suites
// that check the site as visitors have it today start every browser with that cookie (XP_V1, set once in each
// playwright config), so they keep testing what is live until the switch is turned on for everyone. A spec for the
// rebuilt pages starts without it: test.use({ storageState: XP_V2 }).
const cookie = { name: "mm_xp", value: "v1", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" as const };

/** Today's pages: the old picker on /experiences, and no page at /experiences/<kind>. */
export const XP_V1 = { cookies: [cookie], origins: [] };
/** The rebuilt Experiences. */
export const XP_V2 = { cookies: [], origins: [] };
