import { bizOf } from "@/lib/biz";
import { loadSiteContent, type SiteContent } from "@/lib/site";

// Saved riders (the owner's pick XK03-B) keep other people's names and heights with an account, so they wait behind
// their own staff switch (Website editor > Experiences facts > "Saved riders", content key xp.general.ridersOn, off by
// default) until the Privacy Notice says so. Off: the list answers "none here" and nothing is saved, and the booking
// steps ask for each rider as they always did. On in test mode, where the browser suites exercise the feature.
export async function savedRidersOn(): Promise<boolean> {
  if (process.env.MM_TEST_SITE_OPEN === "1") return true;
  const content = await loadSiteContent();
  return content?.["xp.general.ridersOn"] === true;
}

/** My Account's "Riders I book for" (2026-12-30): the page shows while the booking app's own Saved riders switch is on
 *  (Settings > Business, public setting saved_riders), as the app's page does. The list is the account's, one for both. */
export const ridersPageOn = (content: SiteContent | null | undefined): boolean => process.env.MM_TEST_SITE_OPEN === "1" || bizOf(content).savedRiders;
/** Whether a saved rider may be removed: from the booking steps while they show them, from My Account while it has the page. */
export async function ridersRemovable(): Promise<boolean> {
  return (await savedRidersOn()) || ridersPageOn(await loadSiteContent());
}
