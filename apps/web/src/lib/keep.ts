import { getCloudflareContext } from "@opennextjs/cloudflare";
import { IN_COOKIE, KEEP_COOKIE, KEEP_MAX_AGE, OFF_COOKIE, decodeSession, encodeSession, type Session } from "./account-core";
import { rpcServer } from "./account";

// The sign-in this site's server keeps (2026-12-27, the booking app's functions/api/keep.js for this address): a random
// key in a cookie no script reads. The database holds only its SHA-256, tied to the account's present session token
// (customer_keeps), so a new password, "Log out of all devices", a staff sign-out or a deletion ends it. Every use gives
// another key, and the one before still answers for two minutes, with the same new key (two tabs, an answer lost).
//
// Only answers under /api may set these cookies, never a page: the edge keeps pages for everyone (lib/page-cache.ts).
// lib/__tests__/keep.test.ts holds the code to that. The key is never logged, sent on or put in an address.
//
// The live address alone: staging is under micromobility.sa too, and its letters would speak for the live site.
// A database without the functions yet, or one that does not answer: signing in and out goes on as it did without them.

/** The booking app, which may ask api/account/keep for a one-time code and tell it of a Log out. */
export const APP_ORIGIN = "https://experiences.micromobility.sa";
const HOST = "micromobility.sa";
export const keepsHere = (req: Request): boolean => new URL(req.url).hostname === HOST;

const isKey = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
/** Every value a cookie of exactly this name has in the request. Only spaces and tabs around a name are dropped: a name
 *  that begins with another kind of space can be set by any host, and trim() would read it as ours (lib/cookie-names.ts). */
const valuesOf = (header: string | null, name: string): string[] =>
  (header ?? "").split(";").map((p) => p.replace(/^[ \t]+|[ \t]+$/g, "")).filter((p) => p.startsWith(`${name}=`)).map((p) => p.slice(name.length + 1));
/** The key this browser holds: null for none, "" for one that cannot be read, or two of them. */
function keyIn(header: string | null): string | null {
  const all = valuesOf(header, KEEP_COOKIE);
  return !all.length ? null : all.length === 1 && isKey(all[0]) ? all[0] : "";
}
const offIn = (header: string | null) => valuesOf(header, OFF_COOKIE).length > 0;

const keyLine = (key: string) => `${KEEP_COOKIE}=${key}; Path=/; Max-Age=${key ? KEEP_MAX_AGE : 0}; HttpOnly; Secure; SameSite=Lax`;
/** The letters as the browser sent them, with this site's own put in or taken out: the booking app's is not ours to change. */
function lettersLine(header: string | null, on: boolean): string {
  const now = new Set(valuesOf(header, IN_COOKIE).join("").replace(/[^bw]/g, ""));
  if (on) now.add("w"); else now.delete("w");
  return `${IN_COOKIE}=${[...now].sort().join("")}; Domain=.${HOST}; Path=/; Max-Age=${now.size ? KEEP_MAX_AGE : 0}; Secure; SameSite=Lax`;
}
const holds = (header: string | null, key: string) => [keyLine(key), lettersLine(header, true)];
/** This browser holds no key of this site's any more. */
const holdsNone = (header: string | null) => [keyLine(""), lettersLine(header, false)];
/** Logged out in the booking app, for this site's pages to read (components/account/keep.ts). */
export const OFF_LINE = `${OFF_COOKIE}=1; Path=/; Max-Age=${KEEP_MAX_AGE}; Secure; SameSite=Lax`;
const OFF_GONE = `${OFF_COOKIE}=; Path=/; Max-Age=0; Secure; SameSite=Lax`;

/** Goes on behind the answer. */
function later(p: Promise<unknown>): void {
  const quiet = p.catch(() => undefined);
  try { getCloudflareContext().ctx.waitUntil(quiet); } catch { /* not on Cloudflare: it runs on */ }
}
const dropped = async (key: string) => (await rpcServer<{ ok?: unknown }>("customer_keep_drop", { p_key: key }, 2500)).status === 200;
/** The key's row goes; one the database did not answer about is asked once more behind the answer. */
async function drop(key: string | null): Promise<void> {
  if (!key || (await dropped(key))) return;
  later(new Promise((r) => setTimeout(r, 1500)).then(() => dropped(key)));
}

/** A key for a session, or null: refused, no answer, or a database without the function. */
async function create(s: Session): Promise<string | null> {
  const r = await rpcServer<{ ok?: unknown; key?: unknown }>("customer_keep_create", { p_id: s.id, p_token: s.token, p_site: "w" }, 2500);
  return r.data?.ok === true && isKey(r.data.key) ? r.data.key : null;
}

/** The Set-Cookie lines beside the account cookie of a sign-in that has just happened: a key of its own, and "logged out
 *  in the booking app" is over. Without a key the sign-in stands as it always did, and the key this browser had goes
 *  all the same: it may be the last rider's. */
export async function keepSignIn(req: Request, s: Session): Promise<string[]> {
  if (!keepsHere(req)) return [];
  const h = req.headers.get("cookie"), old = keyIn(h), key = await create(s);
  if (old) later(drop(old));
  const lines = key ? holds(h, key) : old !== null || valuesOf(h, IN_COOKIE).some((v) => v.includes("w")) ? holdsNone(h) : [];
  return offIn(h) ? [...lines, OFF_GONE] : lines;
}

/** A key for a rider signed in before there were any (api/account/keep `save`): no sign-in, so a log out in the booking
 *  app still counts, and without a key nothing changes. */
export async function keepSession(req: Request, s: Session): Promise<string[] | null> {
  const h = req.headers.get("cookie"), old = keyIn(h);
  if (!keepsHere(req) || offIn(h)) return null;
  const key = await create(s);
  if (key && old) later(drop(old));
  return key ? holds(h, key) : null;
}

export type Opened = { session: Session; name: string; cookies: string[] };
/** The sign-in this browser's key opens, with the Set-Cookie lines of the key that takes its place: they must go out with
 *  the answer, whatever it says. "none": it holds no key. "gone": the key opens nothing any more, or the rider logged out
 *  in the booking app (holdsNone says so to the browser: keepGone). "busy": the database did not answer; change nothing. */
export async function openKeep(req: Request): Promise<Opened | "none" | "gone" | "busy"> {
  if (!keepsHere(req)) return "none";
  const h = req.headers.get("cookie"), key = keyIn(h);
  if (key === null) return "none";
  if (offIn(h)) { later(drop(key)); return "gone"; }
  if (!key) return "gone";
  const r = await rpcServer<{ ok?: unknown; id?: unknown; name?: unknown; token?: unknown; key?: unknown }>("customer_keep_open", { p_key: key }, 3000);
  const d = r.data;
  if (r.status !== 200 || !d || typeof d.ok !== "boolean") return "busy";
  const session = d.ok && typeof d.id === "string" && typeof d.token === "string" ? decodeSession(encodeSession({ id: d.id, token: d.token })) : null;
  return session && isKey(d.key) ? { session, name: typeof d.name === "string" ? d.name : "", cookies: holds(h, d.key) } : "gone";
}
export const keepGone = (req: Request): string[] => holdsNone(req.headers.get("cookie"));

/** Log out: the key goes whatever the database says, also when its letter is lost and the key is not. */
export async function keepDrop(req: Request): Promise<string[]> {
  if (!keepsHere(req)) return [];
  await drop(keyIn(req.headers.get("cookie")));
  return keepGone(req);
}
