import { TEST_OPEN, type SiteContent } from "@/lib/site";

// The switch the rebuilt Experiences sit behind (the owner's picks of 2026-12-01). Off, every page answers exactly as it
// did before the rebuild: /experiences is the three-step picker and the new addresses (/experiences/<kind>,
// /experiences/<kind>/<date>, /experiences/<kind>/<date>/book) are not found. On, /experiences is the list and those
// addresses are pages. Staff flip it in the Website editor (Experiences > New Experiences: site_content
// "experiences.v2.on", content/pages/experiences.ts); a bare "experiences.v2" row set to true reads as on too. A staff
// member previewing the site (the mm_preview cookie, lib/preview.ts) always sees it on, so it can be checked on the live
// site before visitors meet it. Test mode (MM_TEST_SITE_OPEN=1, lib/site.ts) sees it on too, unless the request asks for
// the pages as they are today (the mm_xp=v1 cookie, read in test mode alone: lib/xp/switch-server.ts).
// Plain logic here, so it can be tested; the request's part (its cookies) is lib/xp/switch-server.ts xpOn.

/** The Website editor's toggle (content/pages/experiences.ts: section "v2", field "on"). */
export const XP_V2_KEY = "experiences.v2.on";
/** The same switch as one bare row, for a hand-set value. */
export const XP_V2_BARE = "experiences.v2";
/** Test mode only: a request with this cookie set to XP_V1 is drawn as the pages are today. */
export const XP_V1_COOKIE = "mm_xp";
export const XP_V1 = "v1";

/** Whether staff have switched the rebuilt Experiences on for everyone: an explicit true, nothing else. */
export const xpV2Set = (content: SiteContent | null | undefined): boolean => content?.[XP_V2_KEY] === true || content?.[XP_V2_BARE] === true;

/** Whether this request is drawn with the rebuilt Experiences: staff switched them on, or a staff member is previewing
 *  (`preview`), or the site runs in test mode and the request did not ask for today's pages (`test.v1`). `test.open`
 *  is the site's own test mode unless a test names it. */
export function xpV2(content: SiteContent | null | undefined, preview: boolean, test: { open?: boolean; v1?: boolean } = {}): boolean {
  if (xpV2Set(content) || preview) return true;
  return (test.open ?? TEST_OPEN) && !test.v1;
}
