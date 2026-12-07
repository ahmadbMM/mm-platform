import type { L } from "@/i18n/tx";

// The Friday Ride's words (lib/fri.ts), in English and Arabic as the booking app names it (evFriName); every other
// language translates the English (src/i18n/tx). The ride is for the Friday Ride tag's holders alone (the user,
// 2026-12-06: "only make it visible for accounts that hold the new Friday badge"), so its words live here, on the server,
// as the Farm House Night's do (content/farm-words.ts): this file is never imported by a browser component and is no
// *.text.ts, whose words go to every page's browser in its dictionary (src/i18n/extract.ts); no field of the Website
// editor either, whose schema is public (api/site-schema). A page hands them on only with a Friday Ride date it shows a
// holder, or a booking on one. Until the ride's own details come its Details are the Wednesday Community Ride's, for a
// Friday (lib/wed.ts).

/** The kind's name in English: a session staff titled just this reads in the page's language (lib/rides.ts sessionName). */
export const FRI_NAME = "Friday Ride";
/** The kind's name in the page's language, for lib/rides.ts kindNames' readers. */
export const friName = (tx: L): string => tx("Friday Ride", "جولة الجمعة");

/** What its Details say, {gather} its meeting and {start} its start (lib/event-info.ts dateText). */
export const friAbout = (tx: L): string =>
  tx(
    "A Friday ride with the community from the Saturday Social Ride’s start point. We meet at {gather} and ride at {start}. Pick your bike when you book and pay its standard ride fare at the desk; your own bike rides free, and a helmet comes with every bike.",
    "جولة يوم الجمعة مع المجتمع من نقطة انطلاق جولة السبت الاجتماعية. نلتقي في {gather} وننطلق في {start}. اختر دراجتك عند الحجز وادفع أجرة الجولة المعتادة لها عند المكتب؛ دراجتك الخاصة مجانًا، والخوذة مع كل دراجة.",
  );
