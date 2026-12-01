import type { Session } from "./account-core";
import { rpcServer } from "./account";
import { memo } from "./memo";
import { merchOn, readMerch, type Merch } from "./merch";

// The MMC x KAUST collection's reads on the server (lib/merch.ts): the page's first answer, and whether Home shows the
// card and the pop-up.

/** What the page shows: customer_merch for a signed-in rider (null from it: the session ended, so the public answer),
 *  else merch_public. Null when neither can be read (a database without the functions yet, or no answer). */
export async function readMerchFor(acct: Session | null): Promise<{ merch: Merch | null; signedIn: boolean }> {
  if (acct) {
    const r = await rpcServer<unknown>("customer_merch", { p_id: acct.id, p_token: acct.token });
    if (r.status === 200 && r.data != null) {
      const m = readMerch(r.data);
      if (m) return { merch: m, signedIn: true };
    }
    if (r.status === 0 || r.status >= 500) return { merch: await readPublic(), signedIn: true };
  }
  return { merch: await readPublic(), signedIn: false };
}

async function readPublic(): Promise<Merch | null> {
  const r = await rpcServer<unknown>("merch_public", {});
  return r.status === 200 ? readMerch(r.data) : null;
}

/** Whether Home shows the collection's card and pop-up: orders open with something to sell. Read once a minute per
 *  Worker instance (lib/memo.ts); a database without the functions, or no answer, shows nothing. */
export async function merchHomeOn(): Promise<boolean> {
  const v = await memo<{ on: boolean }>("merch:home", { ttl: 60_000, read: async () => ({ on: merchOn(await readPublic()) }) });
  return !!v?.on;
}
