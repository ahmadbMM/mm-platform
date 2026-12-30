import type { Session } from "./account-core";
import { inTime } from "./in-time";
import { loadRides, upcoming } from "./rides";
import { buHomeDate, isBu } from "./rm10k";
import { riyadhClock } from "./workshop-days";
import { loadXp } from "./xp/load";
import type { XpSession } from "./xp/session";

type Card = { s: XpSession; today: string };

async function read(locale: string): Promise<Card | null> {
  const ahead = upcoming((await loadRides())?.sessions ?? [], riyadhClock(new Date()));
  if (!ahead.some((s) => isBu(s) && s.featured)) return null;
  const xp = await loadXp(locale);
  const s = xp && buHomeDate(xp.sessions, xp.viewer.member);
  return xp && s ? { s, today: xp.today } : null;
}

/** Home's Riyadh Marathon Build Up Race card (components/rm10k/BuildUpHome.tsx) for this visitor, or null for none. It is
 *  the members' alone, so nothing is asked for anyone signed out, nor while no featured date of the race is still ahead
 *  (the sessions are kept a minute for everyone); then the date as Experiences lists it to them, with what they hold
 *  (loadXp: their membership and bookings). A read that fails or is slow leaves the card out, and never holds Home
 *  (lib/in-time.ts: loadXp asks several, some after others). */
export async function buildUpHome(acct: Session | null, locale: string): Promise<Card | null> {
  return acct ? inTime(read(locale)) : null;
}
