// A community application that waits for staff (card 11, 2026-12-27; the booking app's _lkMe and _lkSee): in place of
// Apply its rider reads that it is with our team, and one button opens it. customer_community_me says so ({pending, track});
// any other answer, or none, leaves Apply as it is. Plain logic, so it can be tested.
const FORM = "/community/registration";

/** Where "See my application" leads: its own status page, or the form (which knows an application that waits) when the
 *  answer names none; null when no application waits. */
export function applicationHref(d: unknown): string | null {
  if (!d || typeof d !== "object" || (d as { pending?: unknown }).pending !== true) return null;
  const track = (d as { track?: unknown }).track;
  return typeof track === "string" && /^[0-9a-f]{48}$/.test(track) ? `${FORM}?track=${track}` : FORM;
}
