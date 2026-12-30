import { HX_MEM } from "./weekly";
import type { XpSession } from "./session";

// Coming up on the site's Home (the owner's pick 3, 2026-12-30): the next three dates anyone can book now, by the rule of
// Experiences' own Coming up for a visitor who is not signed in (components/xp/XpAppHome.tsx xpAppUp; a test holds the two
// together): with places, never a members' date nor a kind only some may see, nor the T100 race, which has its own row at
// the top. It is the same for every visitor, so Home stays one page for all of them (lib/page-cache.ts).

/** The dates sent with the page: two more than the three shown, for the ones a kept page has outlived (components/home/ComingUpList.tsx). */
export const UP_SENT = 5;

export function xpComingUp(sessions: readonly XpSession[], n = UP_SENT): XpSession[] {
  return sessions.filter((s) => s.bookable && (s.status === "open" || s.status === "few") && !s.held && !s.members && s.kind !== "t100r" && !HX_MEM.has(s.kind)).slice(0, n);
}

/** The moment a date is over (epoch ms): its end in Jeddah, past midnight where it runs into the next day, else its start;
 *  the end of its day where it says no time. */
export function xpOver(s: Pick<XpSession, "date" | "start" | "end">): number {
  const at = (hm: string) => Date.parse(`${s.date}T${hm}:00+03:00`), last = s.end ?? s.start;
  if (!last) return at("00:00") + 864e5;
  return at(last) + (s.start && s.end && s.end <= s.start ? 864e5 : 0);
}
