import {
  heightOk, isRiderType, kidsHeight, needsBike, typeOptions, typeTaken, typeWaits, type BikeType, type BookSession, type Rider,
} from "@/lib/booking";
import type { SavedRider, XpPartyRider } from "@/lib/booking-xp";

// Who is coming, from the account's own bookings (the owner's picks 15, 16, 24, 49 and 56, 2026-12-25; the booking app's
// _usualLast, _rdPast, _rdPicks, _rdTap, BK_ORDER and _wtTys): the last circuit booking filled in, the people of past
// bookings as names to tap, the bikes in one order, and the other bikes a waiting rider would take. The rows are the
// account's alone, read with its own token (lib/booking-server.ts bookingAccount) and sent to nobody else. Nothing here
// books, prices or holds a bike. Plain logic, so it can be tested.

export type PastRider = { name: string; height: string; type: BikeType | "" };
export type UsualRider = PastRider & { you?: true };

const S = (v: unknown): string => (typeof v === "string" ? v : "");
/** A name compared: one space between words, no case (the app's _rdKey). */
export const nameKey = (v: unknown): string => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
/** Whether a rider's row is the account's own: no name on row 1 stands for it. */
export const isMe = (name: string, acct: string): boolean => !nameKey(name) || nameKey(name) === nameKey(acct);

/** A child's height older than this is asked again: they grow. */
const CHILD_DAYS = 183;
/** At most this many people of past bookings are sent. */
const PAST_MAX = 12;

type Row = Record<string, unknown>;
const live = (r: Row) => !["cancelled", "removed"].includes(S(r.status)) && r.approval !== "rejected";
const sidOf = (r: Row) => S(r.session_id) || S(r.session_date);
const dayOf = (r: Row) => (S(r.session_date) || S(r.session_id)).slice(0, 10);
const cm = (r: Row) => (heightOk(Number(r.height)) ? String(Number(r.height)) : "");
/** A bike of ours a rider rode: never Any, None or an own bike. */
const real = (v: unknown): BikeType | "" => (isRiderType(v) && v !== "Own" ? v : "");

/** The people of the account's bookings but its holder, newest first: each one's name, last known height (a child's of
 *  more than six months ago left out) and last known bike. */
export function pastRiders(rows: readonly Row[], acct: string, today: string): PastRider[] {
  const old = new Date(Date.parse(`${today}T12:00:00Z`) - CHILD_DAYS * 864e5).toISOString().slice(0, 10);
  const m = new Map<string, PastRider & { at?: string }>();
  const newest = rows.filter(live).sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || (Number(a.queue_num) || 0) - (Number(b.queue_num) || 0));
  for (const r of newest) {
    const k = nameKey(r.name);
    if (!k || k === nameKey(acct)) continue;
    let p = m.get(k);
    if (!p) m.set(k, (p = { name: S(r.name).replace(/\s+/g, " ").trim().slice(0, 60), height: "", type: "" }));
    if (!p.height && cm(r)) { p.height = cm(r); p.at = dayOf(r); }
    if (!p.type) p.type = real(r.type_preference);
  }
  return [...m.values()].slice(0, PAST_MAX).map(({ at, ...p }) => (kidsHeight(p.height) && !((at ?? "") > old) ? { ...p, height: "" } : p));
}

/** The dates whose kind is asked before the last circuit booking is known: the account's newest ones. */
export const usualAsks = (rows: readonly Row[]): string[] =>
  [...new Set(rows.filter(live).sort((a, b) => dayOf(b).localeCompare(dayOf(a))).map(sidOf).filter(Boolean))].slice(0, 20);

/** The riders of the account's last circuit booking (`circuit`: whether a date is a circuit night), its holder first;
 *  none for an account that never booked one. */
export function usualParty(rows: readonly Row[], acct: string, circuit: (sessionId: string) => boolean): UsualRider[] {
  const mine = rows.filter((r) => live(r) && circuit(sidOf(r)));
  const last = mine.reduce<Row | null>((a, r) => (!a || dayOf(r) > dayOf(a) ? r : a), null);
  if (!last) return [];
  const g = mine.filter((r) => sidOf(r) === sidOf(last)).sort((a, b) => (Number(a.queue_num) || 0) - (Number(b.queue_num) || 0));
  const me = g.findIndex((r) => nameKey(r.name) === nameKey(acct));
  if (me > 0) g.unshift(g.splice(me, 1)[0]);
  return g.slice(0, 10).map((r, i) => ({ name: S(r.name).trim().slice(0, 60), height: cm(r), type: real(r.type_preference), ...(me >= 0 && i === 0 ? { you: true as const } : {}) }));
}

type Sess = Pick<BookSession, "community" | "kind" | "closedTypes" | "typeLeft">;
/** The bikes in one order wherever they are listed (the app's BK_ORDER). */
export const BIKE_ORDER: readonly BikeType[] = ["Hybrid", "Road", "Mountain", "Kids", "Road Carbon", "Own"];
/** The bikes one rider is offered: in BIKE_ORDER, their own last one first (`last`), and no Kids bike over 144 cm. */
export function bikesFor(s: Sess, hidden: string[], height: string, last?: string | null): BikeType[] {
  const tall = heightOk(height) && !kidsHeight(height);
  const l = typeOptions(s, hidden).filter((t) => t !== "Kids" || !tall).sort((a, b) => BIKE_ORDER.indexOf(a) - BIKE_ORDER.indexOf(b));
  return last && (l as string[]).includes(last) ? [last as BikeType, ...l.filter((t) => t !== last)] : l;
}

/** The bike rider `i` starts on: Kids for a child, else `want` where it is offered and has a place for them, else none. */
function bikeAt(s: Sess, hidden: string[], riders: readonly Pick<Rider, "type">[], i: number, height: string, want: string): BikeType | "" {
  const ok = (t: string): t is BikeType => (typeOptions(s, hidden) as string[]).includes(t) && !typeTaken(s, riders, i, t);
  if (want && want !== "Any" && ok(want) && (want !== "Kids" || kidsHeight(height))) return want;
  return kidsHeight(height) && ok("Kids") ? "Kids" : "";
}

/** The last circuit booking on this date's form (the app's _nightFill): its riders, never more than `cap`, the account's
 *  own row with the account's height. `done`: one rider, the account's own, with nothing left to ask, so the last step
 *  opens. Null when it holds nothing to start from. */
export function usualFill(s: Sess, hidden: string[], usual: readonly UsualRider[], acct: { name: string; height: number | null }, cap: number): { riders: XpPartyRider[]; done: boolean } | null {
  if (!usual.length || s.kind !== "jcc" || (usual.length === 1 && !usual[0].you)) return null;
  const riders: XpPartyRider[] = [];
  for (const u of usual.slice(0, Math.max(1, cap))) {
    const height = u.you && acct.height ? String(acct.height) : u.height;
    riders.push({ name: u.you ? (usual.length > 1 && cap > 1 ? acct.name : "") : u.name, height, type: "", ...(u.you ? { you: true as const } : {}) });
    const i = riders.length - 1;
    riders[i].type = bikeAt(s, hidden, riders, i, height, u.type);
  }
  return { riders, done: riders.length === 1 && heightOk(riders[0].height) && !!riders[0].type };
}

export type RiderPick = PastRider & { me?: true; sid?: string };
/** The names to tap over an empty name box, for rider `i`: the account holder unless they already ride, the saved riders
 *  (their switch: none while it is off), then the people of past bookings, up to six with the holder. */
export function riderPicks(riders: readonly Pick<Rider, "name">[], i: number, acct: { name: string; height: number | null; last: string }, past: readonly PastRider[], saved: readonly SavedRider[] = []): RiderPick[] {
  const used = new Set(riders.flatMap((r, j) => (j === i ? [] : [nameKey(r.name) || (j === 0 ? nameKey(acct.name) : "")])));
  const out: RiderPick[] = [];
  if (nameKey(acct.name) && !used.has(nameKey(acct.name))) out.push({ name: acct.name, height: acct.height ? String(acct.height) : "", type: real(acct.last), me: true });
  for (const r of saved) if (!used.has(nameKey(r.name))) out.push({ name: r.name, height: r.heightCm ? String(r.heightCm) : "", type: real(r.bikeType), sid: r.id });
  const rest = past.filter((p) => !used.has(nameKey(p.name)) && !saved.some((r) => nameKey(r.name) === nameKey(p.name)));
  return [...out, ...rest.slice(0, Math.max(0, 6 - out.filter((x) => !x.sid).length))];
}
/** A name tapped, as rider `i` of this date: their name, height and bike, the bike only where it is offered and has a place. */
export function riderOfPick(p: RiderPick, s: Sess, hidden: string[], riders: readonly XpPartyRider[], i: number): XpPartyRider {
  const bike = needsBike(s);
  return { name: p.name, height: bike ? p.height : "", type: bike ? bikeAt(s, hidden, riders, i, p.height, p.type) : "", ...(p.sid ? { sid: p.sid } : {}) };
}

/** The other bikes rider `i`, waiting for a full type, may name (the app's _wtTys): counted on this date, full for them
 *  too, open, offered to them, never Kids or Road Carbon; none on a Petromin night or a ride with approval. */
export function alsoTypes(s: Sess & Pick<BookSession, "approval">, hidden: string[], riders: readonly Pick<Rider, "type" | "height">[], i: number): BikeType[] {
  const own = riders[i]?.type;
  if (s.approval || !typeWaits(s) || !own || own === "Own" || own === "Kids" || own === "Any" || !typeTaken(s, riders, i, own)) return [];
  return (["Hybrid", "Road", "Mountain"] as const).filter((t) => t !== own && typeOptions(s, hidden).includes(t) && s.typeLeft?.[t] != null && typeTaken(s, riders, i, t));
}
/** The same as a request carries it: for each rider, at most two known types; null for nothing named at all. */
export function alsoOf(v: unknown, riders: number): BikeType[][] | null {
  if (!Array.isArray(v)) return null;
  const out = Array.from({ length: riders }, (_, i) => (Array.isArray(v[i]) ? [...new Set((v[i] as unknown[]).filter((t): t is BikeType => t === "Hybrid" || t === "Road" || t === "Mountain"))].slice(0, 2) : []));
  return out.some((x) => x.length) ? out : null;
}
