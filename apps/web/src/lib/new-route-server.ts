import { T as BOOKING } from "@/components/experiences/Booking.text";
import { newRouteWords } from "@/components/experiences/NewRoute.words";
import { xpKindWords } from "@/components/xp/XpKind.words";
import { serverLocalize } from "@/i18n/dicts";
import { RIDE_GROUP_KM } from "./kind-theme";
import { newRouteView, type NewRouteView } from "./new-route";
import type { RideSession } from "./rides";
import { routeTrackOf } from "./route-track";
import type { SiteContent } from "./site";
import { spotHeld } from "./tickets";

/** What a page draws of a Saturday date's new route, in its language: null on any other date, while staff hold the route back
 *  until its announce time, and on a date with no route picked (its mark says the rest). */
export function newRouteFor(s: Pick<RideSession, "newRoute" | "routeSlug" | "groupKm"> & Parameters<typeof spotHeld>[0] | null | undefined, content: SiteContent | null, locale: string): NewRouteView | null {
  if (!s?.newRoute || !s.routeSlug || spotHeld(s)) return null;
  const g = serverLocalize(BOOKING, locale).groups;
  return newRouteView(routeTrackOf(content, s.routeSlug), s.groupKm ?? RIDE_GROUP_KM, { beg: g.beg, int: g.int, km: xpKindWords(locale).km, turn: newRouteWords(locale).turn }, locale);
}
