import { EVENT_OF } from "@/lib/event-info";
import type { PastRide, RideOther, RideSession } from "@/lib/rides";
import type { XpSession } from "./session";

// A weekly ride keeps its row in a week without a date (the owner, 2026-12-25; the booking app's _hxWk): a kind of
// Experiences that ran on three dates a week apart stays listed for three weeks after the last one, with nothing staff
// have to do; one that has ended leaves by itself. Plain logic over what is read, so it can be tested.

/** A weekly ride with no date to show: the last day it ran and its first time then, whether it is the members', and the
 *  coming date staff called off, if they did. */
export type XpWeekly = { kind: RideSession["kind"]; date: string; start: string | null; members: boolean; off: string | null };

/** The kinds only members are shown on Home (the booking app's HX_MEM): anyone else is told nothing of them. */
export const HX_MEM: ReadonlySet<string> = new Set(["farm", "paint", "wed", "rm10k", "alula"]);
const KEEP_DAYS = 21;
const add = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const dow = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/** The weekly rides without a date for this visitor. `listed`: the dates they are shown (a kind with one is not here);
 *  `others`: the coming dates no list shows, the called-off ones among them. */
export function xpWeekly(past: readonly PastRide[], listed: readonly Pick<XpSession, "kind">[], others: readonly RideOther[] | undefined, viewer: { member: boolean }, today: string): XpWeekly[] {
  const on = new Set<string>(listed.map((s) => s.kind)), by = new Map<string, Map<string, PastRide>>();
  for (const s of past) {
    // the kinds of the Experiences list: a Petromin night has a card of its own, the T100 race its own way in
    if (EVENT_OF[s.kind] !== "community" || s.kind === "petromin" || s.kind === "t100r" || on.has(s.kind) || s.date >= today || (!viewer.member && HX_MEM.has(s.kind))) continue;
    if (!by.has(s.kind)) by.set(s.kind, new Map());
    by.get(s.kind)!.set(s.date, s);
  }
  return [...by.values()].flatMap((dates) => {
    const ds = [...dates.keys()].sort().reverse();
    const run = ds.find((d) => dates.has(add(d, -7)) && dates.has(add(d, -14)));
    const last = run && ds.find((d) => dow(d) === dow(run));
    if (!last || last < add(today, -KEEP_DAYS)) return [];
    const s = dates.get(last)!;
    const off = (others ?? []).filter((o) => o.off && o.kind === s.kind && o.date >= today).map((o) => o.date).sort()[0] ?? null;
    return [{ kind: s.kind, date: last, start: s.start, members: s.members, off }];
  });
}
