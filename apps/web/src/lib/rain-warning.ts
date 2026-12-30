// The rain warning (the owner, 2026-12-27: "put a warning today in the website until 11 pm that not to speed today in
// the circuit because of the rain"; then, 2026-12-28: "add a button on the website on all sessions to do this on demand
// on any session whenever this happens and make me choose the start time and date and end time and date"). Staff set it
// on a session in the booking app's staff panel, with the moment it starts and the moment it ends: the session's settings
// then carry `_rain` (sessions.bike_slots, JSON kept as text): {"f": "<when it starts>", "u": "<when it ends>"}, two ISO
// instants. While any session's warning is on, a band stands at the top of every page; a booking's ticket carries the
// box while its own session's is (components/site/RainWarning.tsx). Each comes and goes by the clock: on the server as
// it draws, and in the browser on a page left open or kept at the edge (lib/page-cache.ts). The read behind the band is
// lib/rain-warning-data.ts; a ticket's window comes with its session (lib/tickets.ts). Nothing here reads anything: the
// browser has this file too.

/** One warning: on from `f` until `u` (not including it), both in milliseconds since 1970. */
export type RainWindow = { f: number; u: number };

/** The warning written in a session's settings (bike_slots, as text or already read): its two moments, the end after
 *  the start. Null with no `_rain`, or one that does not say both. */
export function rainWindow(slots: unknown): RainWindow | null {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { return null; }
  }
  const w = o && typeof o === "object" ? (o as Record<string, unknown>)._rain : null;
  if (!w || typeof w !== "object") return null;
  const at = (v: unknown) => (typeof v === "string" && v.trim() ? Date.parse(v) : NaN);
  const f = at((w as Record<string, unknown>).f), u = at((w as Record<string, unknown>).u);
  return Number.isFinite(f) && Number.isFinite(u) && u > f ? { f, u } : null;
}

/** A session's warning, from its row: the one in its settings, unless staff deleted the session or called it off. */
export function rainOf(r: { bike_slots?: unknown; status?: unknown; cancelled_at?: unknown }): RainWindow | null {
  if (r.status === "deleted" || r.cancelled_at != null) return null;
  return rainWindow(r.bike_slots);
}

/** Whether a warning is on at `now`: from its start, until its end. */
export const rainOn = (w: RainWindow | null | undefined, now: number): boolean => !!w && w.f <= now && now < w.u;

/** Whether any of them is on at `now`: what the band at the top of a page asks. */
export const rainAny = (ws: readonly RainWindow[], now: number): boolean => ws.some((w) => rainOn(w, now));

/** The warnings on at `now` or still to come, soonest first: what a page is given, so one kept or left open shows the
 *  band when a warning starts and takes it away when the last one ends. */
export const rainAhead = (ws: readonly RainWindow[], now: number): RainWindow[] =>
  ws.filter((w) => now < w.u).sort((a, b) => a.f - b.f || a.u - b.u);

/** How old the warnings a page holds may be before its browser asks for them again (components/site/RainWarning.tsx): a page
 *  kept at the edge may be hours old after a quiet spell, and one left open is as old as its drawing, so a warning staff
 *  have just set was missing on them and one they ended early stood until its old end (the full hunt of 2026-12-30). */
export const RAIN_STALE_MS = 120_000;
/** Whether warnings read at `at` are asked for again at `now`: a device whose clock is wrong asks too. */
export const rainStale = (at: number, now: number): boolean => Math.abs(now - at) > RAIN_STALE_MS;

/** The warnings in an answer of /api/rain; null for anything that is not one, which changes nothing on the page. */
export function rainList(v: unknown): RainWindow[] | null {
  const w = v && typeof v === "object" ? (v as { w?: unknown }).w : null;
  if (!Array.isArray(w)) return null;
  return (w as (RainWindow | null)[]).flatMap((x) => (x && Number.isFinite(x.f) && Number.isFinite(x.u) && x.u > x.f ? [{ f: x.f, u: x.u }] : []));
}

/** How long from `now` until one of them next starts or ends, in milliseconds; null when nothing is left to happen. */
export function rainNext(ws: readonly RainWindow[], now: number): number | null {
  const next = ws.flatMap((w) => [w.f, w.u]).filter((t) => t > now).sort((a, b) => a - b)[0];
  return next === undefined ? null : next - now;
}

// setTimeout's longest wait (24.8 days): a moment further off is looked at again then.
const LONGEST = 2 ** 31 - 1;

/** Calls `fn` each time one of them starts or ends, a moment after, for as long as something is left to happen; the
 *  answer stops it. The timer is set again after every call, so a warning that starts and then ends is heard twice. */
export function rainWatch(ws: readonly RainWindow[], fn: () => void, clock: () => number = Date.now): () => void {
  let id: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    const left = rainNext(ws, clock());
    id = left === null ? undefined : setTimeout(() => { fn(); arm(); }, Math.min(left + 500, LONGEST));
  };
  arm();
  return () => clearTimeout(id);
}
