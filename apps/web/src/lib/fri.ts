// The Friday Ride (the booking app, 2026-12-06; the user then: "create a new friday ride under micromobility experiences only
// make it visible for accounts that hold the new Friday badge"). ride_kind 'fri', event_kind 'community', session id
// '<date>-fr', open_to_all false. A date inside MicroMobility Experiences (the community card), never featured as made.
//
// 2026-12-10, the user: "for the friday ride i want it to under the micromobility experiences card and only people with the
// tag to be able to register for it"; their picks: everyone sees it, a holder of the Friday Ride tag (tag_friday, which staff
// give by hand) books it, member or not, and "don't add the bike step". So (the booking app's migration
// 20261210180000_t100_open_fri_tag): its sessions carry no required_tag_id and the public read gives them to every visitor,
// signed in or not; the database refuses a booking on one from anyone but a holder (FRI_TAG), and fri_holder(p_id, p_token)
// answers whether this account may book it (asked on the server, lib/booking-server.ts). A non-holder sees the date, and its
// Book says only holders can register (friLockMsg). No bike step, no bike rented, no charge, and its words say nothing of
// bikes or their rental (the user, 2026-12-10: "dont mention anything about bike rentals"; paid_ride false), booked as the other kinds without a bike are (type "None"). It gathers, then starts (its _time,
// "05:30 - 06:00" as made), at its own meeting point (sessions.meet_url; WED_MEET_URL when a row names none), over the
// distance staff set (bike_slots._km.all, 60 km as made). Its words are the server's (content/fri-words.ts).
//
// 2026-12-13, the user: "whenever a non communtiy members when he clicks a community session to register show the him the
// community application button as we used to do", then "allow the friday tag even if no community tag to enter the friday
// ride and book it" (20261213190000): a holder books it, member or not; a non-member without the tag is shown the members
// pop-up with the application (MEMBERS_ONLY), a member without it the lock (FRI_TAG).

/** The Friday Ride tag (public.tags id). */
export const FRI_TAG = "tag_friday";

/** A Friday Ride date, by the session's kind. */
export const isFri = (s: { kind?: string | null } | null | undefined): boolean => s?.kind === "fri";

/** The Friday Ride's distance as made (the booking app's new-session form, 2026-12-07). */
export const FRI_KM = 60;

/** A Friday Ride's distance in km, from the session's settings (bike_slots._km.all, as the booking app's _rgKmSlot saves
 *  it): a value from just above 0 to 500, else FRI_KM. */
export function friKm(slots: unknown): number {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  const k = o && typeof o === "object" ? (o as Record<string, unknown>)._km : null;
  const v = k && typeof k === "object" ? Number((k as Record<string, unknown>).all) : NaN;
  return v > 0 && v <= 500 ? v : FRI_KM;
}
