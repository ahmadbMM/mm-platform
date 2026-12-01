import { loadSiteContent } from "@/lib/site";

// Saved riders (the owner's pick XK03-B) keep other people's names and heights with an account, so they wait behind
// their own staff switch (Website editor > Experiences facts > "Saved riders", content key xp.general.ridersOn, off by
// default) until the Privacy Notice says so. Off: the list answers "none here" and nothing is saved, and the booking
// steps ask for each rider as they always did. On in test mode, where the browser suites exercise the feature.
export async function savedRidersOn(): Promise<boolean> {
  if (process.env.MM_TEST_SITE_OPEN === "1") return true;
  const content = await loadSiteContent();
  return content?.["xp.general.ridersOn"] === true;
}
