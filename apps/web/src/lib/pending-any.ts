import { pendingClub } from "./blood";
import { raceRegCandidates } from "./race-reg";
import { bfWaiting, pendingRating } from "./rating";
import { shareCandidates } from "./share";
import { pendingWaivers } from "./waiver";

// The five pop-ups every page asks for (WaiverGateLoader, ShareGateLoader, ClubGateLoader, RaceGateLoader,
// RatingGateLoader) each read the account's whole booking history (my_bookings) through a route of their own, so a
// page with nothing owed downloaded it five times (full review 2026-12-24). /api/account/pending reads it once and
// says which of the five could have something waiting; only those go on to ask their own route.

export type PendingAny = { waiver: boolean; share: boolean; club: boolean; race: boolean; rating: boolean };
export type PendingGate = keyof PendingAny;

/** Which pop-ups could have something waiting, from the account's rows alone (no session is read): each is true
 *  whenever its own route could name something - a row its route goes on to judge by the session counts as
 *  waiting - so a false is that route's "nothing waits", and a true only means "ask the route". */
export function pendingAny(rows: Record<string, unknown>[], today: string, customerId: string): PendingAny {
  return {
    waiver: pendingWaivers(rows, today, customerId).length > 0,
    share: shareCandidates(rows, today, customerId).length > 0,
    club: pendingClub(rows, today, customerId) !== null,
    race: raceRegCandidates(rows, today, customerId).length > 0,
    rating: pendingRating(rows, today) !== null || bfWaiting(rows, today).length > 0,
  };
}
