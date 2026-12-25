import type { BookingRow } from "@/lib/account-core";
import type { RideKind } from "@/lib/rides";
import { rideCompleted, ticketRow, type TicketRow } from "@/lib/tickets";

// Ride again (the owner, 2026-12-25; the booking app's _hxAgain): the riders of a first circuit night, for 30 days after it,
// while nothing is booked and the night named is at most two days away. Only for a rider who scored the bike 7 or more and
// got the bike they booked; any fact that is not known answers null, and the ordinary card stands. Its Book opens that night
// with the same riders, heights and bikes filled in, all of it to change; no bike is held. Plain logic, so it can be tested.

export type XpAgainRider = { name: string; height: string; type: string; you?: true };
export type XpAgain = { id: string; riders: XpAgainRider[] };

type Done = { t: TicketRow; bike: number | null; got: boolean | null };
const day = (d: string) => Date.parse(`${d}T12:00:00Z`) / 864e5;
const nm = (v: unknown) => String(v ?? "").trim().toLowerCase();

const read = (rows: readonly BookingRow[]): Done[] => rows.flatMap((r) => {
  const t = ticketRow(r);
  if (!t) return [];
  const d = r.rating_detail as { got_booked?: unknown } | null | undefined, n = Number(r.rating_bike);
  return [{ t, bike: r.rating_bike != null && Number.isFinite(n) && n > 0 ? n : null, got: d && typeof d === "object" && typeof d.got_booked === "boolean" ? d.got_booked : null }];
});

/** Whether it is worth asking for the rest: nothing ahead, and a finished ride of the last 30 days whose bike scored 7 or
 *  more. The dates' kinds and the bikes handed over are read only then. */
export function againMay(rows: readonly BookingRow[] | null, today: string): boolean {
  const l = read(rows ?? []);
  return !l.some((x) => x.t.status !== "done" && x.t.date >= today)
    && l.some((x) => x.t.status === "done" && x.t.date <= today && day(today) - day(x.t.date) <= 30 && (x.bike ?? 0) >= 7);
}
/** The dates and the bikes to ask about. */
export const againAsks = (rows: readonly BookingRow[]): { sessions: string[]; bikes: string[] } => {
  const done = read(rows).filter((x) => x.t.status === "done");
  return { sessions: [...new Set(done.map((x) => x.t.sessionId))], bikes: [...new Set(done.filter((x) => x.got === null).flatMap((x) => x.t.bikeIds ?? (x.t.bikeId ? [x.t.bikeId] : [])))] };
};

/** `kinds`: each booked date's kind and whether it was free; `bikes`: each bike's type by its id; `s`: the night named, its
 *  places left (null when not counted) and how many riders one account may book on it; `name`: the account's. */
export function xpAgain(rows: readonly BookingRow[] | null, o: {
  kinds: ReadonlyMap<string, { kind: RideKind; freeRide: boolean }>; bikes: ReadonlyMap<string, string>;
  s: { id: string; date: string; left: number | null; cap: number } | null; name: string; today: string;
}): XpAgain | null {
  const { s, today } = o;
  if (!s || !rows || !againMay(rows, today)) return null;
  const done = read(rows).filter((x) => x.t.status === "done");
  if (done.some((x) => !o.kinds.has(x.t.sessionId))) return null;
  const g = done.filter((x) => { const k = o.kinds.get(x.t.sessionId)!; return k.kind === "jcc" && rideCompleted(x.t, k.freeRide); }).sort((a, b) => (a.t.queueNum ?? 0) - (b.t.queueNum ?? 0));
  if (!g.length || g.some((x) => x.t.sessionId !== g[0].t.sessionId)) return null;
  const was = day(today) - day(g[0].t.date);
  if (!(was >= 0 && was <= 30) || !(day(s.date) - day(today) <= 2) || (s.left ?? 0) < g.length || s.cap < g.length) return null;
  const got = (x: Done): boolean | null => {
    if (x.got !== null) return x.got;
    const types = (x.t.bikeIds ?? (x.t.bikeId ? [x.t.bikeId] : [])).flatMap((id) => o.bikes.get(id) ?? []);
    return types.length ? types.includes(x.t.type) : null;
  };
  const rated = g.filter((x) => x.bike !== null);
  if (!rated.length || rated.some((x) => (x.bike as number) < 7 || !got(x)) || g.some((x) => got(x) === false || !x.t.type || ["Any", "Own", "None"].includes(x.t.type))) return null;
  const me = g.findIndex((x) => nm(x.t.name) === nm(o.name));
  if (me < 0 && g.length === 1) return null; // one rider on a booking is always the account's own: somebody else's bike and height are not theirs
  if (me > 0) g.unshift(g.splice(me, 1)[0]);
  return { id: s.id, riders: g.map((x, i) => ({ name: x.t.name, height: x.t.height ? String(x.t.height) : "", type: x.t.type, ...(me >= 0 && i === 0 ? { you: true as const } : {}) })) };
}

/** The bikes in words, each type once: "Road × 2, Hybrid". */
export function againBikes(riders: readonly { type: string }[], name: (type: string) => string, rtl: boolean): string {
  const n = new Map<string, number>();
  for (const r of riders) n.set(r.type, (n.get(r.type) ?? 0) + 1);
  return [...n].map(([k, c]) => name(k) + (c > 1 ? ` × ${c}` : "")).join(rtl ? "، " : ", ");
}
