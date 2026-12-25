import { bizOf } from "@/lib/biz";
import { seasonNow } from "@/lib/season";
import { loadSiteContent } from "@/lib/site";
import { riyadhClock } from "@/lib/workshop-days";

/** The footer's store hours on a page that is one copy for everyone (lib/page-cache.ts ACCOUNT_FREE_PAGES): Ramadan's own in
 *  the month, once staff make its dates public (biz.public's `season`; lib/season.ts publicSeason), else the everyday ones.
 *  Reads the public settings alone, never the request; a page that knows its rider has StoreHours.tsx. */
export default async function PublicHours({ hours, ram }: { hours: string; ram: string }) {
  if (!ram) return <>{hours}</>;
  return <>{seasonNow(bizOf(await loadSiteContent()).season, riyadhClock(new Date()).slice(0, 10)) === "ramadan" ? ram : hours}</>;
}
