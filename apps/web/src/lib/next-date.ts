import { siteBookingWindow } from "./booking-window";
import { riyadhClock } from "./workshop-days";
import type { SiteContent } from "./site";
import { upcoming, type RideData, type RideSession } from "./rides";
import { xpKindFor } from "./xp/kinds";
import { xpDateSlugs, xpStatus } from "./xp/session";
import { xpV2Set } from "./xp/switch";

// The next date with places, for a page that is one copy for everyone (the Routes page, a past race's page): the kinds
// every visitor sees and the public texts name, read as a visitor nobody knows is told them.

export type NextDate = { date: string; href: string; session: RideSession };
const NOBODY = { member: false, petromin: false, vlap: false, held: new Map() };
export const CIRCUIT_ROUTE = "jeddah-corniche-circuit";

/** Every date ahead a visitor could book, soonest first; none while the dates have no pages of their own. */
export function openDates(rides: RideData | null, content: SiteContent | null, at: Date = new Date()): NextDate[] {
  if (!rides || !xpV2Set(content)) return [];
  const now = riyadhClock(at), c = { now, nowMs: at.getTime(), window: siteBookingWindow(content), viewer: NOBODY };
  const listed = new Set(rides.sessions.map((s) => s.id));
  const slugs = xpDateSlugs([...rides.sessions, ...(rides.others ?? []).filter((o) => !listed.has(o.id))]);
  return upcoming([...rides.sessions], now).flatMap((s) => {
    const k = xpKindFor(s.kind);
    if (k.kind !== s.kind || !k.public || k.nameKey === null) return [];
    const st = xpStatus(s, c);
    return st.bookable && (st.status === "open" || st.status === "few") ? [{ date: s.date, href: `/experiences/${k.slug}/${slugs.get(s.id) ?? s.date}`, session: s }] : [];
  });
}

/** The route a date is ridden on: the one staff tied it to, else the circuit on an Open Sports Day there. */
export const routeOf = (s: Pick<RideSession, "kind" | "routeSlug" | "location">): string | null =>
  s.routeSlug || (s.kind === "jcc" && (!s.location || s.location === "JCC") ? CIRCUIT_ROUTE : null);

export const nextOnRoute = (dates: readonly NextDate[], slug: string): NextDate | null => (slug && dates.find((d) => routeOf(d.session) === slug)) || null;
