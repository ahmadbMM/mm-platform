import type { RideKind } from "./rides";

// Which sessions are ridden on a bike (the owner, 2026-10-18: "make sure all non-cycling related sessions
// dont include anything about cycling anywhere especially in surveys registration etc."). The pool, the
// workshop, an event, Run for Her, Victory Lap and the DEFE 5KM Run have no bikes: what a rider reads about
// them (the rating, the ticket, the claim card, the booking steps) never says ride, rider or bike, and their
// nights never count towards Your rides or the ride badges. Arena Heros (2026-10-28), a race in teams of 2, has
// none either, nor the Blood Donation event (2026-11-03), nor yoga (2026-11-12), nor the Farm House Night (2026-11-13), nor the KAUST Triathlon (2026-11-22), nor the Tee Painting Workshop (2026-11-23).
// Plain logic, so it can be tested.

/** The kinds ridden on a bike (the booking app's KIND_TRAITS). */
export const BIKE_KINDS: ReadonlySet<RideKind> = new Set<RideKind>(["jcc", "saturday", "petromin", "snd96", "wed", "fri", "tyouth", "testride"]); // the Wednesday Community Ride (2026-11-25), the Friday Ride (2026-12-06), the Triathlon Youth Session (2026-12-14), a test ride (2026-12-25)
/** The kinds without a bike (the same list as lib/rides.ts rideKind's, lib/event-info.ts rentsBikes). */
export const NON_BIKE_KINDS: ReadonlySet<string> = new Set<RideKind>(["swim", "workshop", "event", "runher", "vlap", "defe5k", "rm10k", "arena", "blood", "yoga", "farm", "ktri", "paint", "ktbus", "t100r", "alula"]);
/** A session id the booking app gives a kind without a bike (its _sessIdSuffix: '-tw' the workshop, '-ev' an
 *  event, '-rh' Run for Her; '-vl' Victory Lap, '-df' the DEFE 5KM Run, '-ah' Arena Heros, '-bd' the Blood Donation
 *  event, '-yg' yoga, '-fh' the Farm House Night, '-kt' the KAUST Triathlon, '-kb' and '-kv' the KAUST transport's bus and van, '-tp' the Tee Painting Workshop, '-t1' the Saudi Arabia T100 race, '-rm' the Riyadh Marathon Build Up Race, '-al' the AlUla Trail Race Trip), which answers when the session itself did not load. The pool's sessions carry no suffix of their own:
 *  only their kind tells. */
const NON_BIKE_ID = /^\d{4}-\d\d-\d\d-(tw|ev|rh|vl|df|ah|bd|yg|fh|kt|kb|kv|tp|t1|rm|al)(-|$)/;

/** Whether a session still offers a bike type: no Road Carbon on a no-carbon ride, and no type staff closed on it (the
 *  booking app's bikeTypeOpts and _typeClosed; the owner, 2026-11-03). What is not offered is not priced. */
export const typeOffered = (s: { noCarbon?: boolean; closedTypes?: string[] }, type: string): boolean =>
  !(s.noCarbon && type === "Road Carbon") && !s.closedTypes?.includes(type);

/** A session without a bike: by its kind, or by its id when the session did not load. */
export const isNonBike = (kind: string | null | undefined, sessionId?: string | null): boolean =>
  (!!kind && NON_BIKE_KINDS.has(kind)) || NON_BIKE_ID.test(sessionId ?? "");
