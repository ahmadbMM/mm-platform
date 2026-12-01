import type { ReactNode } from "react";
import type { XpSession } from "@/lib/xp/session";

// Who is coming, ticked from the riders the account keeps (the owner's pick XK03-B): the booking steps' builder owns
// this file. This first draft is the step's frame alone.

/** A rider the account keeps (customer_riders): never a frame size. */
export type XpRider = { id: string; name: string; heightCm: number | null; bikeType: string | null };

export type XpRidersProps = { session: XpSession; riders: readonly XpRider[]; children?: ReactNode };

export default function XpRiders({ session, riders, children }: XpRidersProps) {
  return <section className="xp-riders" data-session={session.id} data-riders={riders.length}>{children}</section>;
}
