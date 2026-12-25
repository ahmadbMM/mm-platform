import type { L } from "@/i18n/tx";

// The Riyadh Marathon Build Up Race's badge words (lib/rm10k.ts; the user, 2026-12-24: "create a badge for this run"). The
// race is for community members' eyes alone (lib/farm.ts MEMBERS_EYES), so the badge's words live here, on the server, as
// the Tee Painting Workshop's do (content/paint-words.ts): this file is never imported by a browser component and is no
// *.text.ts, whose words go to every page's browser in its dictionary (src/i18n/extract.ts). A page hands them on only to
// one who holds the badge.

/** The Build Up 10K badge on My Account (rm_buildup, lib/ride-record.ts): its name, how it is earned and what it means,
 *  in the booking app's words (bdgRmBuildup, D and A). */
export const buBadge = (tx: L): [string, string, string] => [
  tx("Build Up 10K", "التحضيري 10 كم"),
  tx("Finish the Riyadh Marathon Build Up Race.", "إكمال السباق التحضيري لماراثون الرياض."),
  tx(
    "For everyone who ran the 10 km Riyadh Marathon build-up race in Jeddah with the MicroMobility community.",
    "لكل من ركض السباق التحضيري لماراثون الرياض (10 كم) في جدة مع مجتمع مايكروموبيليتي.",
  ),
];
