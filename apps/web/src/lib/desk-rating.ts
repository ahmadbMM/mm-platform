import { reportEnd } from "./bike-report";
import { ENTRY_ID, isRated, type UnratedRide } from "./rating";
import type { TicketSession } from "./tickets";

// The return desk's code (2026-12-30; the booking app's _dkrLink): micromobility.sa/feedback, printed at the circuit's
// return desk. On a phone signed in with a ride tonight it opens that booking's own rating, the night closed by staff or
// not; the rating itself is the one every ride has (RatingGate). Tonight's ride is one the rider is checked in on or back
// from, on a session that hands out bikes, never a Saturday Social Ride (its posters have a code of their own): today's,
// or yesterday's until three hours after its end, for a night that runs past midnight. Signed out, or with no such ride,
// the page is the form for people with no account.

/** /bookings?rate=tonight here, /my-bookings?rate=tonight in the booking app: tonight's rating is asked for. */
export const DESK_RATE = "tonight";
export const DESK_BOOKINGS = `/bookings?rate=${DESK_RATE}`;
const AFTER_MS = 3 * 3600e3;

export type DeskRide = UnratedRide & { rated: boolean };

const S = (v: unknown) => (typeof v === "string" ? v : "");
const dayBefore = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);

/** The account's rides of today and yesterday it was checked in on, one per session (a party rates once, on its first
 *  rider); which one is tonight's is the sessions' to say (deskRide). `today` is Jeddah's date. */
export function deskRides(rows: Array<Record<string, unknown>>, today: string): DeskRide[] {
  const days = [today, dayBefore(today)], by = new Map<string, Array<Record<string, unknown>>>();
  for (const r of rows) {
    const day = (S(r.session_date) || S(r.session_id)).slice(0, 10), sid = S(r.session_id) || day;
    if ((r.status !== "active" && r.status !== "done") || typeof r.id !== "string" || !ENTRY_ID.test(r.id) || !days.includes(day)) continue;
    by.set(sid, [...(by.get(sid) ?? []), r]);
  }
  const qn = (r: Record<string, unknown>) => (typeof r.queue_num === "number" ? r.queue_num : 0);
  return [...by].map(([sessionId, list]) => {
    const first = [...list].sort((a, b) => qn(a) - qn(b))[0];
    return { entryId: S(first.id), sessionId, date: (S(first.session_date) || sessionId).slice(0, 10), ownBike: list.every((r) => r.type_preference === "Own"), rated: list.some(isRated) };
  });
}

/** Tonight's ride among them: of two in a day the later one still to rate, else the later one, rated already. */
export function deskRide(rides: DeskRide[], sessions: Map<string, TicketSession>, today: string, now: number): DeskRide | null {
  const on = rides.flatMap((r) => {
    const s = sessions.get(r.sessionId);
    if (!s || !s.bikes || s.kind === "saturday") return [];
    const end = reportEnd(s);
    return r.date === today || now < end + AFTER_MS ? [{ r, end }] : [];
  }).sort((a, b) => b.end - a.end).map((x) => x.r);
  return on.find((r) => !r.rated) ?? on[0] ?? null;
}
