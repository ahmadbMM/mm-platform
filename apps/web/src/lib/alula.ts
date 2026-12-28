// The AlUla Trail Race Trip (the booking app, 2026-12-28; the user: "create me a new session for a alula trip to
// participate in alula trail race it's gonna only contain the villas the members ae gonna sleep in the night of the
// race, check in 21 january and check out 23 january"): ride_kind 'alula', event_kind 'community', session id
// '<date>-al'. Two nights in villas at AlUla for the AlUla Trail Race (21-22 January 2027). A date inside MicroMobility
// Experiences (the community card), never a card of its own, featured as made; for community members alone, and shown
// to them alone (lib/farm.ts MEMBERS_EYES, as the Tee Painting Workshop); one place per account, each booking approved
// by staff (needs_approval, hide_queue) and then paid by bank transfer; the men's villas and the women's villas are two
// sessions (sessions.gender_only), each with its chip. No bike, no breakfast, no gathering.
// A stay, not a time of day: session_date is the check-in, and the check-out is bike_slots._out (YYYY-MM-DD), else
// AL_NIGHTS nights later. Wherever a time of day would be said, the stay is: "Check-in 21 Jan · Check-out 23 Jan".
// It is booked in the booking app alone (its distance step, the bank transfer and its receipt, the race's page as the
// last step): this site hands its date over, and its ticket here says the stay, the chip, and that the code waits on
// the transfer. Its badge is alula_trip (lib/ride-record.ts). Plain logic, so it can be tested (the booking app's _isAl,
// _alIn, _alOut, _alTimeTxt, _arHold).

/** The nights of a stay whose row names no check-out (the booking app's AL_NIGHTS). */
export const AL_NIGHTS = 2;
/** Where it is when the row names no place (the booking app's _sessLoc). */
export const AL_VENUE = "AlUla";

/** An AlUla Trail Race Trip date, by the session's kind. */
export const isAl = (s: { kind?: string | null } | null | undefined): boolean => s?.kind === "alula";

/** A stay: the day of the check-in and the day of the check-out, both YYYY-MM-DD. */
export type Stay = { in: string; out: string };

const DAY = /^\d{4}-\d\d-\d\d$/;

/** A trip's stay (the booking app's _alIn, _alOut): the check-in is the session's date; the check-out is the row's own
 *  (bike_slots._out, stored as JSON text or an object) when it is a day after the check-in, else AL_NIGHTS nights later. */
export function alStay(date: string, slots: unknown): Stay {
  let o: unknown = slots;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch { o = null; } }
  const out = o && typeof o === "object" ? (o as Record<string, unknown>)._out : null;
  if (typeof out === "string" && DAY.test(out) && out > date) return { in: date, out };
  const ms = Date.parse(`${date}T12:00:00Z`);
  return { in: date, out: Number.isFinite(ms) ? new Date(ms + AL_NIGHTS * 864e5).toISOString().slice(0, 10) : date };
}

/** The stay of a session of the kind, and of no other. */
export const stayOf = (kind: string, date: string, slots: unknown): { stay: Stay } | Record<string, never> => (kind === "alula" ? { stay: alStay(date, slots) } : {});

/** The stay as it is said in place of a time of day (the booking app's _alTimeTxt): "Check-in 21 Jan · Check-out 23 Jan".
 *  `day` writes a day in the page's language. */
export const stayText = (s: Stay, w: { checkIn: string; checkOut: string }, day: (iso: string) => string): string =>
  `${w.checkIn} ${day(s.in)} · ${w.checkOut} ${day(s.out)}`;

/** A stay still ahead on `today` (YYYY-MM-DD, Riyadh): until its check-out, that day included (the booking app's
 *  _bookingAhead). */
export const stayAhead = (s: Stay, today: string): boolean => s.out >= today;

/** A place approved and published whose transfer staff have still to confirm: no code yet, and the ticket does not say
 *  "confirmed" (the booking app's _arHold for the trip). A waitlisted row owes nothing. */
export const alHold = (rows: readonly { paid: boolean; status: string; approval?: string | null }[], s: { kind?: string | null; published?: boolean } | null | undefined): boolean =>
  isAl(s) && !!s?.published && rows.some((r) => r.approval === "approved" && !r.paid && r.status !== "waitlist");
