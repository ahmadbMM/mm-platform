// The Riyadh Marathon Build Up Race - Jeddah (the booking app, 2026-12-24; the user: "create a new session based and
// themed on this [the race's registration page] make sure as one of the steps to ask the registrants if they signed
// through the link above or not and if not let them sign through it, open it only for community members"): ride_kind
// 'rm10k', event_kind 'community', session id '<date>-rm'. The Saudi Sports for All Federation's 10 km build-up race
// ahead of the Riyadh Marathon 2027, first on Saturday 26 December 2026 at Jeddah Promenade, waves from 6:00 to 6:40 AM;
// the MicroMobility group meets at 5:30. A date inside MicroMobility Experiences (the community card), never a card of
// its own, featured as made; for community members alone, and shown to them alone (lib/farm.ts MEMBERS_EYES, as the Tee
// Painting Workshop); free, one place per account, first come first served, nobody approves it, 17 and over on race day.
// A run, the DEFE 5KM Run's sibling: no bike, everyone runs 10 km (queue_entries.run_km, set by the database); it
// gathers, as Run for Her does ("05:30 - 06:00": the meeting, then the first wave), and has a breakfast stop, held until
// staff show it by hand (sessions.reveal_at 'infinity': a time that never comes, read as no time, so nothing is said of
// the stop and no "announced at" line; lib/rides.ts revealOf, lib/tickets.ts spotHeld). It is booked in the booking app
// alone (its runner step and its race registration step): this site hands its date over. The race itself is entered
// on the organiser's page (BU_RACE_URL); a place is asked "Have you registered for the race on its official page?"
// until Yes (queue_entries.race_reg, lib/race-reg.ts). No wallet pass. Its finisher's badge is rm_buildup
// (lib/ride-record.ts). Plain logic, so it can be tested (the booking app's _isBu, BU_*).

/** Where the race itself is entered: the organiser's page (the booking app's BU_RACE_URL, without the tracking the link
 *  was shared with). */
export const BU_RACE_URL = "https://in.njuko.com/riyadh-marathon-build-up-race---jeddah1796654514941?currentPage=select-competition";
/** Jeddah Promenade's map, the race's own link (the booking app's BU_MAP_URL): where the bib and the kit are collected. */
export const BU_MAP_URL = "https://maps.app.goo.gl/csxRZ45CaBJQ7X1a9";
/** Everyone runs 10 km (the booking app's BU_KM; the database sets run_km 10 whoever writes the row). */
export const BU_KM = 10;
/** Where it is when the row names no place: a row whose breakfast stop is held comes without its location (the booking
 *  app's _sessLoc). */
export const BU_VENUE = "Jeddah Promenade";

/** The day the race bib and the kit are handed out, as buKitTxt says it, and when that closes (the user, 2026-12-25: "in the
 *  build up race booking card add bib collection point and time"; the booking app's BU_KIT_DAY, BU_KIT_END). */
export const BU_KIT_DAY = "2026-12-25";
export const BU_KIT_END = "2026-12-25T22:00:00+03:00";
/** Whether the bib can still be collected: what "Your next booking" on Experiences says it until (_buBibOn). */
export const buBibOn = (nowMs: number): boolean => nowMs < Date.parse(BU_KIT_END);
/** buKitTxt's place, date and hours: "place · date · hours" in every language (Japanese has no space before its dot). */
export const buKitParts = (txt: string): string[] => txt.split(/\s*·\s*/);

/** A Riyadh Marathon Build Up Race date, by the session's kind. */
export const isBu = (s: { kind?: string | null } | null | undefined): boolean => s?.kind === "rm10k";

/** The date the race's own card on Home and on Experiences says (components/rm10k/BuildUpHome.tsx; the booking app's
 *  _buLandSess): the soonest one featured, for a community member; null for none. The sessions come soonest first, those
 *  ahead alone (lib/xp/session.ts buildXpSessions). */
export const buHomeDate = <S extends { kind: string; featured: boolean }>(sessions: readonly S[], member: boolean): S | null =>
  (member ? sessions.find((s) => isBu(s) && s.featured) : null) ?? null;

/** The race question in the race's words, from the ticket's (components/booking/tickets.text.ts bu*, the booking app's
 *  buRegQ, buRegSub, buRegNoNote, buRegYesNote and defeRegLink): no discount code (`code` ""). */
export const buRegText = (t: { buRegQ: string; buRegSub: string; buRegNoNote: string; buRegYesNote: string; defeRegLink: string }) =>
  ({ q: t.buRegQ, sub: t.buRegSub, noNote: t.buRegNoNote, code: "", link: t.defeRegLink, yesNote: t.buRegYesNote });
