import { cache } from "react";
import { cookies } from "next/headers";
import { ACCOUNT_COOKIE, decodeSession } from "./account-core";
import { loadRides, taggedRides, withTagged, type RideData } from "./rides";

// The rides as the visitor of this request may see them (the Triathlon Youth Session, 2026-12-14; lib/tyouth.ts): the public copy
// (loadRides, kept a minute for everyone) and, for a signed-in account, the tag-gated dates its own token is given
// (lib/rides.ts taggedRides: list_sessions gives one to its tag holders alone). Read once a request, never kept past it,
// so one account's private dates never reach another visitor. A page that lists or books a date for the visitor reads
// this; a page made for everyone (the sitemap, a share preview) keeps loadRides.
async function read(): Promise<RideData | null> {
  const s = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  const [rides, tagged] = await Promise.all([loadRides(), s ? taggedRides(s) : Promise.resolve([])]);
  return withTagged(rides, tagged);
}

export const ridesForViewer: () => Promise<RideData | null> = cache(read);
