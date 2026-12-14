// The Triathlon Youth Session (the booking app, 2026-12-14; the user: "make a new HIDDEN session (Triathlon Youth Session,
// Sundays 5:15 AM to 6:30 AM) and make a tag for the Saudi Triathlon Federation's athletes: 'Triathlon KSA Federation
// National Team'. All athletes are under 18."). ride_kind 'tyouth', event_kind 'community', session id '<date>-ty',
// required_tag_id 'tag_tri_nt', open_to_all true (the tag alone admits: no membership asked), no approval, paid_ride false.
//
// Hidden: only a signed-in holder of the tag is shown a date of it, anywhere. The public read never holds one (list_sessions
// and the table's RLS give a gated row to holders and staff alone, and lib/rides.ts loadRides drops any tyouth row besides);
// a holder's dates come from the account's own read (lib/rides.ts taggedRides), added for that request alone
// (lib/rides-viewer.ts ridesForViewer). A direct link from anyone else finds no such date. The database refuses a booking
// on one from anyone but a holder; the site needs no holder check of its own (the session read for the account is empty).
//
// The riders pick a bike type as on a JCC night: each type shows its JCC fare (ride_prices) crossed out, then "Free · 100%
// discount"; the total is 0. Its words are the server's (content/tyouth-words.ts).

/** The national team's tag (public.tags id). */
export const TYOUTH_TAG = "tag_tri_nt";

/** A Triathlon Youth Session date, by the session's kind. */
export const isTyouth = (s: { kind?: string | null } | null | undefined): boolean => s?.kind === "tyouth";

/** Whether the bike step shows each type's fare crossed out with the 100% discount beside it (the Triathlon Youth Session). */
export const fareStruck = (s: { kind?: string | null } | null | undefined): boolean => isTyouth(s);
