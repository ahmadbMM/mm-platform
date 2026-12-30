import { recordNights, type RecordSession } from "./ride-record";
import type { RideKind } from "./rides";
import { ticketRow, type TicketRow } from "./tickets";

// The five titles a rider goes through by the rides they complete, exactly as the booking app counts and names them (its
// _mrTier on Stats and under the name on My Account: Newcomer, Regular from 3, Pro from 10, Elite from 25, Legend from 50).
// The Club page lists them (components/club/TitleLadder.tsx) and a member's card there wears theirs; the names and the
// words round them are in components/club/RiderTitles.words.ts. Change a number here only with the booking app's.
export type RiderTitleKey = "newcomer" | "regular" | "pro" | "elite" | "legend";
export const RIDER_TITLES: readonly { key: RiderTitleKey; at: number }[] = [
  { key: "newcomer", at: 0 }, { key: "regular", at: 3 }, { key: "pro", at: 10 }, { key: "elite", at: 25 }, { key: "legend", at: 50 },
];

/** The title `rides` completed rides hold, and the next one: how many rides are left to it, and how far along the way from
 *  this title to it the rider is, in percent. next: null at the last. */
export function riderTitle(rides: number): { key: RiderTitleKey; next: { key: RiderTitleKey; need: number; pct: number } | null } {
  const i = RIDER_TITLES.reduce((at, x, k) => (rides >= x.at ? k : at), 0), now = RIDER_TITLES[i], nx = RIDER_TITLES[i + 1];
  return { key: now.key, next: nx ? { key: nx.key, need: nx.at - rides, pct: Math.round(((Math.max(0, rides) - now.at) / (nx.at - now.at)) * 100) } : null };
}

/** The rides an account completed, as Stats counts them (lib/ride-record.ts recordNights: sessions on a bike, each once),
 *  and how many of them were the community's own. */
export type RideCount = { rides: number; group: number };
const GROUP: ReadonlySet<RideKind> = new Set<RideKind>(["saturday", "wed", "fri", "snd96"]);
export function rideCount(rows: Record<string, unknown>[], sessions: Map<string, RecordSession>): RideCount {
  const nights = recordNights(rows.map(ticketRow).filter((r): r is TicketRow => !!r), sessions);
  return { rides: nights.length, group: nights.filter((r) => { const k = sessions.get(r.sessionId)?.kind; return !!k && GROUP.has(k); }).length };
}
