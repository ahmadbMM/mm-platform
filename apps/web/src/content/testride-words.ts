import type { L } from "@/i18n/tx";

// A test ride of a shop bike (ride_kind 'testride'; the booking app's evTestName), in English and Arabic as the booking app
// names it; every other language translates the English (src/i18n/tx). The site lists no test ride (lib/rides.ts
// UNLISTED_KINDS): only what a rider already holds of one (a ticket, its claim, its rating, its waiver) says this name.

/** The kind's name in English: a session staff titled just this reads in the page's language (lib/rides.ts sessionName). */
export const TESTRIDE_NAME = "Test ride";
/** The kind's name in the page's language, for lib/rides.ts kindNames' readers. */
export const testrideName = (tx: L): string => tx("Test ride", "تجربة دراجة");
