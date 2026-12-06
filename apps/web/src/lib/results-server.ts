import { rpcServer } from "./account";
import type { Session } from "./account-core";
import { readGet, readList, type ResultCard, type ResultPost, type ResultRefusal } from "./results";

// Race results' reads on the server (lib/results.ts; rentals migration 20261201130000). The account's session comes from
// its HttpOnly cookie and goes to the database only, never to the browser: with it a Community member also reads the
// members-only posts, and opening one marks it seen for the account (so it never pops up after). A database that could
// not answer, or has no such function yet, reads as "could not be loaded".
const who = (s: Session | null) => ({ p_id: s?.id ?? null, p_token: s?.token ?? null });

/** Every post the visitor may read, newest first; null when they could not be read. */
export async function readResults(s: Session | null, limit = 50): Promise<ResultCard[] | null> {
  const r = await rpcServer<unknown>("results_list", { ...who(s), p_limit: limit });
  if (r.status !== 200) return null;
  const items = readList(r.data);
  // a session the database no longer takes (signed out in the app, an old cookie) reads what everyone reads
  return items === null && s ? readResults(null, limit) : items;
}

/** One post, or why it cannot be shown ("gone": deleted or unpublished, "members": a members-only post for someone who
 *  is not one, "generic": no answer). */
export async function readResult(id: number, s: Session | null): Promise<{ post: ResultPost } | { error: ResultRefusal }> {
  const r = await rpcServer<unknown>("result_get", { p_rid: id, ...who(s) });
  if (r.status !== 200) return { error: "generic" };
  const a = readGet(r.data);
  return "error" in a && a.error === "signin" && s ? readResult(id, null) : a;
}
