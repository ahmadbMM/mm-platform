import type { L } from "@/i18n/tx";

// The AlUla Trail Race Trip's own words (lib/alula.ts; the user, 2026-12-28). The trip is for community members' eyes
// alone (lib/farm.ts MEMBERS_EYES), so its words live here, on the server, as the Tee Painting Workshop's badge words do
// (content/paint-words.ts): this file is never imported by a browser component and is no *.text.ts, whose words go to
// every page's browser in its dictionary (src/i18n/extract.ts). A page hands them on only to one who is shown the trip.
// The booking app's words, word for word (alCheckIn, alCheckOut, alVillaK, alVillaMen, alVillaWomen, bdgAlula, D and A).

export type StayWords = { checkIn: string; checkOut: string };

/** The two words of a stay, said in place of a time of day: "Check-in 21 Jan · Check-out 23 Jan" (lib/alula.ts stayText). */
export const stayWords = (tx: L): StayWords => ({ checkIn: tx("Check-in", "تسجيل الوصول"), checkOut: tx("Check-out", "تسجيل المغادرة") });

/** Whose villas a date is (the booking app's _alVillaWord): the men's, the women's (the date's gender_only), and the
 *  label they are said under. */
export const villaWords = (tx: L): { k: string; male: string; female: string } => ({
  k: tx("Villa", "الفيلا"),
  male: tx("Men’s villas", "فلل الرجال"),
  female: tx("Women’s villas", "فلل النساء"),
});

/** The trip's badge on My Account (alula_trip, lib/ride-record.ts): its name, how it is earned and what it means. */
export const alulaBadge = (tx: L): [string, string, string] => [
  tx("AlUla Trail Race Trip", "رحلة سباق درب العلا"),
  tx("Go on the AlUla Trail Race Trip.", "المشاركة في رحلة سباق درب العلا."),
  tx(
    "For joining the MicroMobility trip to the AlUla Trail Race. Given once our team checks you in.",
    "لمشاركتك في رحلة مايكروموبيليتي إلى سباق درب العلا. تُمنح بعد أن يسجّل فريقنا حضورك.",
  ),
];
