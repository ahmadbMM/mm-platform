import { ksaAt, type TicketRow, type TicketSession } from "./tickets";
import { ENTRY_ID } from "./rating";
import { lastTime } from "./last-time";
import { problemOf } from "./ticket-plus-read";

// "Report a bike problem" on My Account's ticket (the booking app's new features build F15, 2026-11-13: _brpEnd, _brpRows,
// _brpHtml and bike-report.js; rentals migration 20261114081500). A rider checked in with a fleet bike has one button on the
// ticket, until 3 hours after the session's last time; it opens a centred pop-up with the faults and an optional note of
// 300 characters, sent through bike_report (app/api/account/bike-report) to the staff Workshop list. After a report one
// quiet chip stands where the button was for the ten minutes in which the server refuses another; a refusal by the limits
// (one a booking every 10 minutes, 5 a booking, 8 an account a day) shows the same chip and is never said. A read without
// the column shows nothing.

/** The faults, as the database names them (bike_reports.fault), in the pop-up's order; too small and too big since a rider may
 *  ask for another bike (the owner's pick 27, 2026-12-25), and only a database that carries the request takes them. */
export const BRP_FAULTS = ["brakes", "gears", "tyre", "chain", "saddle", "lights", "small", "big", "other"] as const;
export type BrpFault = (typeof BRP_FAULTS)[number];
export const brpFaults = (swap: boolean): readonly BrpFault[] => (swap ? BRP_FAULTS : BRP_FAULTS.filter((k) => k !== "small" && k !== "big"));
/** The note's length at most. */
export const BRP_NOTE_MAX = 300;
/** How long the chip stands after a report (the server's one-a-booking limit). */
export const BRP_QUIET_MS = 10 * 6e4;
/** How long after the session's last time a report is taken: 6 hours on a Saturday Social Ride, whose window ends as the ride
 *  leaves (the owner, 2026-12-25), 3 on every other (the booking app's _brpFor; bike_report, 20261226180000). */
export const brpAfterMs = (s: Pick<TicketSession, "kind">): number => (s.kind === "saturday" ? 6 : 3) * 3600e3;

/** The session's last moment as the server reads it (the booking app's _brpEnd, _session_window): its window's end, an
 *  end before its start being the next day's; a single time is its own end, but for a Victory Lap's (lastTime); a session
 *  without times runs 9 to 11. */
export function reportEnd(s: Pick<TicketSession, "date" | "times"> & Partial<Pick<TicketSession, "kind">>): number {
  const [a, z] = s.times ? [s.times[0], lastTime(s.kind, s.times)] : ["09:00", "11:00"];
  const from = ksaAt(s.date, a), to = ksaAt(s.date, z);
  return Number.isFinite(to) ? (to < from ? to + 864e5 : to) : from;
}

/** A row's bikes: every one on it, the first being bikeId. */
export const rowBikes = (r: Pick<TicketRow, "bikeId" | "bikeIds">): string[] => r.bikeIds ?? (r.bikeId ? [r.bikeId] : []);

/** The booking's rows that may report now (the booking app's _brpRows): checked in or done, with a bike, carrying the
 *  column, on a bike session known to the page, until 3 hours after its last time. */
export function reportRows(rows: TicketRow[], s: TicketSession | undefined, now: number): TicketRow[] {
  if (!s || !s.bikes || !(now < reportEnd(s) + brpAfterMs(s))) return [];
  return rows.filter((r) => (r.status === "active" || r.status === "done") && r.bikeReportAt !== undefined && rowBikes(r).length > 0);
}

/** One bike the pop-up offers: the booking it is on, the bike, and its rider's name (the account's own party); `type`, the bike
 *  type of a rider whose bike is not on the booking (a request for another names it by that). */
export type BrpOption = { booking: string; bike: string; who: string; type?: string };

// "Problem with the bike" asks for another bike (the owner's pick 27, 2026-12-25; the booking app's _brpHtml, rentals
// 20261227160000): the request stands on the ticket with where to bring the bike until the crew hand another, or for half an
// hour after the session. A row without the column (bike_problem) keeps the report above as it was.
/** How long after the session's last time a request stands. */
export const SWAP_AFTER_MS = 30 * 6e4;
export type BikeAsk = { booking: string; who: string; type: string; fault: string; at: number; area: "hm" | "road" | "any" };
/** Where a rider brings the bike: the type's own area, else the booking's, else bike collection. */
export const swapArea = (type: string, area?: string | null): BikeAsk["area"] =>
  /^(Road|Road Carbon|Gravel)$/.test(type) ? "road" : /^(Hybrid|Mountain)$/.test(type) ? "hm" : area === "road" || area === "hm" ? area : "any";
/** The riders who may ask, each once with their first bike or its type, the requests on now, and when all of it ends; null
 *  where the database has no such column or nobody is out on a bike. */
export function bikeSwap(rows: TicketRow[], s: TicketSession | undefined, now: number): { options: BrpOption[]; asks: BikeAsk[]; reported: Record<string, number>; until: number } | null {
  if (!s || !(now < reportEnd(s) + brpAfterMs(s))) return null;
  const L = rows.filter((r) => r.status === "active" && r.bikeProblem !== undefined && (rowBikes(r).length > 0 || (s.bikes && !!r.type && r.type !== "Own" && r.type !== "None")));
  if (!L.length) return null;
  const until = reportEnd(s) + SWAP_AFTER_MS, reported: Record<string, number> = {};
  for (const r of L) { const at = Date.parse(r.bikeReportAt ?? ""); if (Number.isFinite(at)) reported[r.id] = at; }
  return {
    until, reported,
    options: L.flatMap((r) => (rowBikes(r).length ? rowBikes(r) : [""]).map((bike) => ({ booking: r.id, bike, who: r.name, type: r.type }))),
    asks: L.flatMap((r) => { const p = r.bikeProblem; return p && !p.done && now < until ? [{ booking: r.id, who: r.name, type: p.type || r.type, fault: p.fault, at: Date.parse(p.at), area: swapArea(p.type || r.type, r.area) }] : []; }),
  };
}
/** What the ticket shows (the booking app's _brpHtml): null nothing; else the bikes the pop-up offers, and when each of
 *  those bookings last reported (epoch milliseconds, by booking; brpChipUntil reads it). */
export function bikeReport(rows: TicketRow[], s: TicketSession | undefined, now: number): { options: BrpOption[]; reported: Record<string, number> } | null {
  const L = reportRows(rows, s, now);
  if (!L.length) return null;
  const reported: Record<string, number> = {};
  for (const r of L) {
    const at = r.bikeReportAt ? Date.parse(r.bikeReportAt) : NaN;
    if (Number.isFinite(at)) reported[r.id] = at;
  }
  return { options: L.flatMap((r) => rowBikes(r).map((bike) => ({ booking: r.id, bike, who: r.name }))), reported };
}

/** When the chip gives way to the button again: the chip stands while every booking the pop-up offers reported in the last
 *  ten minutes (a party's other rider still has the button); null when the button shows now. */
export function brpChipUntil(bookings: readonly string[], reported: Readonly<Record<string, number>>, now: number): number | null {
  const ends = [...new Set(bookings)].map((b) => (typeof reported[b] === "number" ? reported[b] + BRP_QUIET_MS : NaN));
  return ends.length > 0 && ends.every((t) => Number.isFinite(t) && t > now) ? Math.min(...ends) : null;
}

/** A report a ticket posts, read safely: {booking, fault, note?, bike?, swap?} (swap: another bike is asked for); the note's spaces tidied and cut to 300, empty as
 *  null; null for a body it cannot take. */
export function bikeReportBody(body: unknown): { booking: string; fault: BrpFault; note: string | null; bike: string | null; swap: boolean } | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.booking !== "string" || !ENTRY_ID.test(b.booking)) return null;
  const swap = b.swap === true, fault = brpFaults(swap).find((f) => f === b.fault);
  if (!fault) return null;
  if (b.bike != null && (typeof b.bike !== "string" || !ENTRY_ID.test(b.bike))) return null;
  if (b.note != null && typeof b.note !== "string") return null;
  const note = typeof b.note === "string" ? b.note.replace(/\s+/g, " ").trim().slice(0, BRP_NOTE_MAX).trim() : "";
  return { booking: b.booking, fault, note: note || null, bike: typeof b.bike === "string" ? b.bike : null, swap };
}

/** bike_report's answer as the route says it: ok, or why not - "limit" (refused quietly), "none" (not the rider's booking,
 *  not checked in, or no such bike), "closed" (the time to report is over), "signin" (the token is no longer the account's)
 *  or "generic". `on`: a request for another bike stands on the booking (a second one within the limit is the same). */
export function bikeReportAnswer(data: unknown): { ok: true; at: string | null; on?: true } | { ok: false; error: "limit" | "none" | "closed" | "signin" | "generic" } {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  const p = problemOf(d?.problem), on = p && !p.done ? { on: true as const } : {};
  if (d?.ok === true || (d?.error === "limit" && p)) return { ok: true, at: typeof d?.at === "string" ? d.at : null, ...on };
  const e = d?.error;
  return { ok: false, error: e === "limit" || e === "none" || e === "closed" ? e : e === "denied" ? "signin" : "generic" };
}
