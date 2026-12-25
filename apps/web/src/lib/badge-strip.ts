import { eventDays } from "./badge-cheer";
import { badgeList, type BadgeItem } from "./ride-record";

// The newest badges along the foot of My Account's profile card (card 65, 2026-12-27; the booking app's _acbNew): three at
// most, by the day staff gave it or its event was; one earned by riding by the ride that brought it, found by leaving the
// latest rides out one day at a time until it is no longer held (forty days back at most). No day known: last. Plain
// logic, so it can be tested.
type List = typeof badgeList;
type Args = Parameters<List>;

export type BadgeStrip = { n: number; of: number; items: BadgeItem[] };

export function badgeStrip(all: BadgeItem[], rows: Args[0], sessions: Args[1], data: Args[2], today: string, profile: Args[4], donated: Map<string, string> = new Map(), list: List = badgeList): BadgeStrip | null {
  // a ladder is one badge, drawn as the level reached
  const on = all.filter((x) => x.on);
  if (!on.length) return null;
  const at = new Map<BadgeItem, number>(), left = new Set<BadgeItem>();
  const days = eventDays(rows, sessions, donated);
  for (const x of on) {
    const v = Date.parse(x.given?.at || days[x.slug] || "");
    if (Number.isFinite(v)) at.set(x, v); else left.add(x);
  }
  const day = (r: Args[0][number]) => String(r.date || r.sessionId || "").slice(0, 10);
  const rode = [...new Set(rows.filter((r) => r.status === "done" || r.status === "active").map(day))].filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().reverse().slice(0, 40);
  for (const d of rode) {
    const v = Date.parse(`${d}T12:00:00Z`);
    if (!left.size || [...at.values()].filter((y) => y >= v).length > 2) break;
    // held before that day: each badge at the level it stood at then
    const held = new Set(list(rows.filter((r) => day(r) < d), sessions, data, today, profile).filter((x) => x.on).map((x) => x.slug));
    for (const x of [...left]) if (!held.has(x.slug)) { at.set(x, v); left.delete(x); }
  }
  const items = on.map((x, i) => [x, i] as const).sort((p, q) => (at.get(q[0]) ?? 0) - (at.get(p[0]) ?? 0) || p[1] - q[1]).slice(0, 3).map(([x]) => x);
  return { n: on.length, of: all.length, items };
}
