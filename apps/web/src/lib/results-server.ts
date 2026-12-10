import { rpcServer } from "./account";
import type { Session } from "./account-core";
import { cleanRows, fsKey, readGet, readList, readMyResults, readRowsPage, refusalOf, type MyResult, type ResultCard, type ResultPost, type ResultRefusal } from "./results";

// Race results' reads on the server (lib/results.ts; rentals migration 20261201130000). The account's session comes from
// its HttpOnly cookie and goes to the database only, never to the browser: with it a Community member also reads the
// members-only posts, and opening one marks it seen for the account (so it never pops up after). A database that could
// not answer, or has no such function yet, reads as "could not be loaded". Since the Results section (2026-12-08, rentals
// 20261208160000) the posts are for signed-in accounts only: results_list and result_get refuse anyone else
// ({ok: false, error: "signin"}), and the page then shows the site's sign-in.
const who = (s: Session | null) => ({ p_id: s?.id ?? null, p_token: s?.token ?? null });

/** Every post the account may read, newest first (each saying whether the account ran in it, `mine`); "signin" without a
 *  session or for one the database no longer takes; null when they could not be read. */
export async function readResults(s: Session | null, limit = 200): Promise<ResultCard[] | "signin" | null> {
  if (!s) return "signin";
  const r = await rpcServer<unknown>("results_list", { ...who(s), p_limit: limit });
  if (r.status !== 200) return null;
  return readList(r.data) ?? (refusalOf(r.data) === "signin" ? "signin" : null);
}

/** One post, or why it cannot be shown ("gone": deleted or unpublished, "members": a members-only post for someone who
 *  is not one, "generic": no answer). */
export async function readResult(id: number, s: Session | null): Promise<{ post: ResultPost } | { error: ResultRefusal }> {
  if (!s) return { error: "signin" };
  const r = await rpcServer<unknown>("result_get", { p_rid: id, ...who(s) });
  if (r.status !== 200) return { error: "generic" };
  return readGet(r.data);
}

/** The signed-in account's name, for its own row on a post's results board (lib/results.ts findMine): customer_profile,
 *  which checks the session. "" when there is none or it could not be read - the board then has no "Your result". Only the
 *  rows it matches reach the browser, never the name or the session. */
export async function accountName(s: Session | null): Promise<string> {
  if (!s) return "";
  const r = await rpcServer<{ name?: unknown }[]>("customer_profile", { p_id: s.id, p_token: s.token });
  const row = r.status === 200 && Array.isArray(r.data) ? r.data[0] : null;
  return row && typeof row.name === "string" ? row.name.trim().slice(0, 200) : "";
}

/** The account's own results, linked and waiting (my_results, rentals 20261207003000), newest race first; null when there
 *  is no session or they could not be read (a database before the links included): the page then shows the posts alone. */
export async function readMyResultsFor(s: Session | null): Promise<MyResult[] | null> {
  if (!s) return null;
  const r = await rpcServer<unknown>("my_results", { p_id: s.id, p_token: s.token });
  return r.status === 200 ? readMyResults(r.data) : null;
}

/** A big race's rows of the account's name, for "Is this you?" (result_rows' fs, rentals 20261208230000; the booking app's
 *  _rsbAskLoad): the name's words in order, asked only when it has two or more. As the database keeps them (lib/results.ts
 *  mergeRows reads them); [] when there is no session, no such name, or no answer. The name stays on the server. */
export async function readNameRows(id: number, s: Session | null, name: string): Promise<unknown[]> {
  const fs = fsKey(name);
  if (!s || !fs) return [];
  const r = await rpcServer<unknown>("result_rows", { p_rid: id, ...who(s), p: { fs } });
  const page = r.status === 200 ? readRowsPage(r.data) : null;
  return page?.ok ? cleanRows(page.rows) : [];
}

/** A big race's row by its id, for a board opened on it (?row=: a finisher the master search found, 2026-12-10): as the
 *  database keeps it (lib/results.ts mergeRows reads it); [] when there is no session or no answer. */
export async function readRowsById(id: number, s: Session | null, ids: string[]): Promise<unknown[]> {
  if (!s || !ids.length) return [];
  const r = await rpcServer<unknown>("result_rows", { p_rid: id, ...who(s), p: { ids } });
  const page = r.status === 200 ? readRowsPage(r.data) : null;
  return page?.ok ? cleanRows(page.rows) : [];
}
