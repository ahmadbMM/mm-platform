import { siteBookingWindow } from "@/lib/booking-window";
import { loadRides, upcoming, type RideData } from "@/lib/rides";
import type { SiteContent } from "@/lib/site";
import { riyadhClock } from "@/lib/workshop-days";
import { xpStatus } from "./session";

// Whether a circuit night can be booked now, with places, by anyone: the community form's last card says "Book a circuit
// night" only then (forms/community, which asks api/circuit-open; the owner, 2026-12-25), and "Open the booking site" at any
// other time.

export function circuitOpenIn(rides: RideData | null, content: SiteContent | null, now: Date): boolean {
  const c = { now: riyadhClock(now), nowMs: now.getTime(), window: siteBookingWindow(content), viewer: { member: false, petromin: false, vlap: false, held: new Map() } };
  return upcoming(rides?.sessions ?? [], c.now).some((s) => {
    if (s.kind !== "jcc" || s.gender) return false; // a night for men or women only is not offered to whoever applied
    const { status, bookable } = xpStatus(s, c);
    return bookable && (status === "open" || status === "few");
  });
}

/** Never stands in the form's way: a read that fails says no. */
export async function circuitOpen(content: SiteContent | null): Promise<boolean> {
  try { return circuitOpenIn(await loadRides(), content, new Date()); } catch { return false; }
}
