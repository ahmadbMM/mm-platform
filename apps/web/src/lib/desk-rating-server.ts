import type { Session } from "./account-core";
import { deskRide, deskRides, type DeskRide } from "./desk-rating";
import { loadTicketSessions } from "./tickets-data";
import { riyadhClock } from "./workshop-days";

/** Tonight's ride of an account, from its bookings (lib/desk-rating.ts), its sessions read as the account sees them. */
export async function deskRideOf(acct: Session, rows: Array<Record<string, unknown>>): Promise<DeskRide | null> {
  const now = new Date(), today = riyadhClock(now).slice(0, 10), rides = deskRides(rows, today);
  return rides.length ? deskRide(rides, await loadTicketSessions(rides.map((r) => r.sessionId), acct), today, now.getTime()) : null;
}
