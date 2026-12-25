import { cache } from "react";
import { cookies } from "next/headers";
import { rpcServer } from "./account";
import { ACCOUNT_COOKIE, decodeSession } from "./account-core";
import { bizOf } from "./biz";
import { seasonOf, type Season } from "./season";
import { loadSiteContent } from "./site";

/** This year's Ramadan as the signed-in rider of this request may read it (lib/season.ts), once a request; for a
 *  visitor who is not signed in, and where the account's own answer has none, the dates staff made public (biz.public's `season`,
 *  2026-12-25), or null while there are none. */
export const viewerSeason: () => Promise<Season | null> = cache(async () => {
  const s = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  const own = s ? seasonOf(await rpcServer<unknown>("customer_season", { p_id: s.id, p_token: s.token })) : null;
  return own ?? bizOf(await loadSiteContent()).season;
});
