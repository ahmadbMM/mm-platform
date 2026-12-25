import { bizOf } from "@/lib/biz";
import { decodeSession, ACCOUNT_COOKIE } from "@/lib/account-core";
import { loadBikeTypes, loadRecordSessions } from "@/lib/ride-record-data";
import { ridesForViewer } from "@/lib/rides-viewer";
import { cookies } from "next/headers";
import { againAsks, againMay, xpAgain, type XpAgain } from "./again";
import { xpCircuit } from "./home";
import type { XpPage } from "./load";

/** Ride again for the rider of this request (lib/xp/again.ts), on the circuit's next night, or null. What it needs beyond
 *  the page's own reads - the kinds of the dates they rode, the types of the bikes they were given - is asked only of an
 *  account that may have it. */
export async function loadAgain(xp: XpPage, name: string): Promise<XpAgain | null> {
  if (!xp.viewer.signedIn || !againMay(xp.mine, xp.today)) return null;
  const { nt, nx } = xpCircuit(xp.sessions);
  const account = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  if (!nt || nt !== nx || !account) return null;
  const asks = againAsks(xp.mine ?? []);
  const [kinds, bikes, rides] = await Promise.all([loadRecordSessions(asks.sessions, account), loadBikeTypes(asks.bikes), ridesForViewer()]);
  return xpAgain(xp.mine, {
    kinds, bikes, name, today: xp.today,
    s: { id: nt.id, date: nt.date, left: rides?.sessions.find((x) => x.id === nt.id)?.left ?? null, cap: bizOf(xp.content).jccAccountCap },
  });
}
