// The Friday Ride (the booking app, 2026-12-06; the user: "create a new friday ride under micromobility experiences only
// make it visible for accounts that hold the new Friday badge"; their pick: the tag holders who are community members):
// ride_kind 'fri', event_kind 'community', session id '<date>-fr', every session saved with required_tag_id 'tag_friday'
// (the Friday Ride tag, which staff give by hand) and open_to_all false. Until its own details come it is the Wednesday
// Community Ride's twin (lib/wed.ts): a date inside MicroMobility Experiences (the community card), never featured as
// made; a bike ride at the standard fare of the bike type picked, paid at the desk, the rider's own bike free, a helmet
// with every bike; first come first served, no approval, one place per member, no place limit said, no ride groups,
// distance or route; it gathers, then starts (its _time "06:00 - 06:30"), at the Saturday ride's start point
// (sessions.meet_url, else WED_MEET_URL). The Saturday ride's green, as the Wednesday ride.
// Who sees it: a signed-in Community member who holds the tag, and nobody else - no date, card, chip, kind page, Details,
// Events entry, reminder, count or name. The public read of the sessions never holds one (list_sessions and the table's
// RLS give a gated row to its holders and staff alone; lib/rides.ts loadRides drops a fri row besides), so a date comes
// only from the account's own read (lib/rides.ts taggedRides, lib/rides-viewer.ts), and lib/farm.ts MEMBERS_EYES keeps it
// from a holder who is not a member. Its words are the server's (content/fri-words.ts), never a field of the Website
// editor (whose schema is public) nor a browser's dictionary. The tag's own chip is staff's: the rider never sees it.

/** The Friday Ride tag (public.tags id). */
export const FRI_TAG = "tag_friday";

/** A Friday Ride date, by the session's kind. */
export const isFri = (s: { kind?: string | null } | null | undefined): boolean => s?.kind === "fri";
