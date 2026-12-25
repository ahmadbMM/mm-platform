import { cache } from "react";
import { cookies } from "next/headers";
import { rpcServer } from "./account";
import { ACCOUNT_COOKIE, decodeSession } from "./account-core";
import { seasonOf, type Season } from "./season";

/** This year's Ramadan as the signed-in rider of this request may read it (lib/season.ts), once a request; null for a
 *  visitor who is not signed in, whose pages the edge keeps for everyone. */
export const viewerSeason: () => Promise<Season | null> = cache(async () => {
  const s = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  return s ? seasonOf(await rpcServer<unknown>("customer_season", { p_id: s.id, p_token: s.token })) : null;
});
