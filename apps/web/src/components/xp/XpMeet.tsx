import type { XpSession } from "@/lib/xp/session";

// The meeting point as a map picture with Directions (the owner's pick XF04): the kind page's builder owns this file.
// This first draft names the place, and nothing when the session has none.

export type XpMeetProps = { place: XpSession["place"] };

export default function XpMeet({ place }: XpMeetProps) {
  return place?.name ? <p className="xp-line">{place.name}</p> : null;
}
