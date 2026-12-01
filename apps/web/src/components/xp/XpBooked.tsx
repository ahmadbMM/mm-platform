import type { ReactNode } from "react";
import type { XpSession } from "@/lib/xp/session";

// The booked screen (the owner's pick XA01-B: what happens next, then Calendar, Wallet and Directions, the number once):
// the booking steps' builder owns this file. This first draft is the screen's frame alone.

export type XpBookedProps = { session: XpSession; children?: ReactNode };

export default function XpBooked({ session, children }: XpBookedProps) {
  return <section className="xp-booked" data-session={session.id}>{children}</section>;
}
