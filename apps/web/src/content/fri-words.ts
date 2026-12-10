import type { L } from "@/i18n/tx";

// The Friday Ride's words (lib/fri.ts), in English and Arabic as the booking app names it (evFriName, friWho); every other
// language translates the English (src/i18n/tx), the ones the booking app speaks in its own wording. Since 2026-12-10 the
// ride is seen by everyone in Experiences and booked by the Friday Ride tag's holders alone; its words stay on the server
// as they were (this file is never imported by a browser component), a page handing them on with a Friday Ride date or a
// booking on one. No field of the Website editor either.

/** The kind's name in English: a session staff titled just this reads in the page's language (lib/rides.ts sessionName). */
export const FRI_NAME = "Friday Ride";
/** The kind's name in the page's language, for lib/rides.ts kindNames' readers. */
export const friName = (tx: L): string => tx("Friday Ride", "جولة الجمعة");

/** Who books it (the booking app's friWho), in its Details. */
export const friWho = (tx: L): string => tx("Friday Ride tag holders", "حاملو وسم جولة الجمعة");

/** What its Details say, {gather} its meeting and {start} its start (lib/event-info.ts dateText). Nothing about bikes or
 *  their rental (the user, 2026-12-10: "dont mention anything about bike rentals"): the bike step is simply left out. */
export const friAbout = (tx: L): string =>
  tx(
    "A Friday ride with the community. We meet at {gather} at the meeting point and set off at {start}.",
    "جولة يوم الجمعة مع المجتمع. نلتقي في {gather} عند نقطة التجمع وننطلق في {start}.",
  );
