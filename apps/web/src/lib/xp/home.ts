import { heldState } from "@/lib/held";
import { lastTime } from "@/lib/last-time";
import type { RideKind, RideOther } from "@/lib/rides";
import type { TicketRow } from "@/lib/tickets";
import { seasonNow, type Season } from "@/lib/season";
import type { XpHeld, XpSession } from "./session";

// What leads /experiences for each visitor (the owner, 2026-12-25; the booking app's Home, renderLandingAvail): their own
// next booking, then the circuit's card where it belongs. Plain logic, so it can be tested; components/xp/XpAppHome.tsx
// draws it.

/** The circuit's next night the visitor holds no place on, full or not, once its booking is open to them (the app's
 *  _hxNight), and the next one with places (`nx`, the same night while it has them; _nextFree). */
export type XpCircuit = { nt: XpSession | null; nx: XpSession | null };
const places = (s: XpSession) => s.bookable && (s.status === "open" || s.status === "few");
export function xpCircuit(sessions: readonly XpSession[]): XpCircuit {
  const l = sessions.filter((s) => s.kind === "jcc" && !s.held && s.status !== "notOpen" && s.status !== "membersFirst");
  const nt = l[0] ?? null;
  return { nt, nx: nt ? l.find(places) ?? null : null };
}

/** The next date of a session's kind with places, after it, that the visitor holds nothing on: named by a Fully booked date
 *  in the app's words ("Book Sun 3 Jan"). `soon`: the next one whose booking has not opened yet, for its reminder. */
export const xpNextFree = (dates: readonly XpSession[], s: XpSession, viewer: { member: boolean }, soon = false): XpSession | null => xpNextFrees(dates, s, viewer, soon)[0] ?? null;
/** All of them, soonest first: the booking steps look through them for one that still has a bike type (lib/xp/next-type.ts). */
export function xpNextFrees(dates: readonly XpSession[], s: XpSession, viewer: { member: boolean }, soon = false): XpSession[] {
  const from = dates.findIndex((x) => x.id === s.id);
  return dates.filter((x, i) => i > from && x.kind === s.kind && !x.held && !x.out && (viewer.member || s.members || !x.members) && (soon ? x.status === "notOpen" && !!x.opensAt : places(x)));
}

/** The next date to offer in place of a ride that is off, full of a waitlist nobody gets a place from, or changed (the owner's
 *  picks 18 and 21, 2026-12-25; the booking app's _nextFree): of its kind, with places, not held, after it (from today on where it
 *  has gone by), never a members' date unless it was one, nor a men's or women's date other than its own. */
export function xpNextAfter(dates: readonly XpSession[], s: { id: string; kind: string; date: string; start?: string | null; members?: boolean; gender?: "male" | "female" | "mixed" | null }, today: string): XpSession | null {
  const at = (d: string, h?: string | null) => `${d} ${h ?? ""}`, from = s.date < today ? "" : at(s.date, s.start);
  return dates.find((x) => x.kind === s.kind && x.id !== s.id && !x.held && !x.out && places(x) && at(x.date, x.start) > from && (s.members || !x.members)
    && (!x.gender || x.gender === "mixed" || x.gender === s.gender)) ?? null;
}

/** A date called off and opened again, with places the visitor does not hold: its cancelled row offers that very date before any
 *  later one (2026-12-30; the booking app's _cxOffHtml). */
export const xpOnAgain = (dates: readonly XpSession[], id: string): XpSession | null => dates.find((x) => x.id === id && !x.held && !x.out && places(x)) ?? null;

/** Whether the circuit has a card at all (never in Ramadan while no night can be booked: no Open Sports Day sessions then),
 *  and whether it stands at the top, right under the rider's own booking: on the day of a night they hold no place on, and
 *  every day for an account that never booked. */
export function xpCircuitCard(c: XpCircuit, o: { today: string; season: Season | null; never: boolean }): { on: boolean; up: boolean } {
  const on = !!c.nx || (!!c.nt && c.nt.status !== "full") || seasonNow(o.season, o.today) !== "ramadan";
  return { on, up: on && (c.nt?.date === o.today || o.never) };
}

/** The rider's next booking, whatever its day and whether it is a place or the waitlist (_todayCardHtml): the soonest date
 *  they hold that is not over. A date staff closed since is no longer listed: it is found among the others by its kind and
 *  its day. */
export type XpOwn = { id: string; kind: RideKind; date: string; start: string | null; name: string; held: XpHeld; place: string };
const HELD: Record<"ok" | "wl" | "rsv", XpHeld> = { ok: "booked", wl: "waitlist", rsv: "reserved" };
export function xpOwnNext(sessions: readonly XpSession[], others: readonly RideOther[] | undefined, held: ReadonlyMap<string, TicketRow[]>, names: Partial<Record<RideKind, string>>, now: string): XpOwn | null {
  const out: XpOwn[] = [], today = now.slice(0, 10), hm = now.slice(11, 16);
  for (const [id, rows] of held) {
    const s = sessions.find((x) => x.id === id);
    if (s) { if (s.held) out.push({ id, kind: s.kind, date: s.date, start: s.gather ?? s.start, name: s.name, held: s.held, place: s.place?.name ?? "" }); continue; }
    const o = (others ?? []).find((x) => x.id === id && !x.off);
    const st = o ? heldState(rows, { approval: !!rows[0]?.approval }) : null;
    if (!o || !st || o.date < today || (o.date === today && o.times && o.times[1] >= o.times[0] && lastTime(o.kind, o.times) <= hm)) continue;
    out.push({ id, kind: o.kind, date: o.date, start: o.times?.[0] ?? null, name: names[o.kind] ?? "", held: HELD[st], place: "" });
  }
  return out.filter((x) => x.name).sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? "").localeCompare(b.start ?? ""))[0] ?? null;
}
