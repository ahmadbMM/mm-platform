// One sign-in for this site and the booking app, the browser's part that sends the requests (the server's is lib/keep.ts;
// when to ask is ./keep.ts). Apart from ./quiet.ts, which every page has, only so neither file needs the other.
//
// A request that changes a sign-in cookie waits for the one before it, in this tab and in every other tab of the site
// (keepTurn): an answer that comes late would put its cookie over a newer one. The live address alone, as on the server:
// anywhere else every function here does what the site did before there were keys.
import { IN_COOKIE, OFF_COOKIE } from "@/lib/account-core";

const HOST = "micromobility.sa";
export const OWN_KEEP = "/api/account/keep";
export const APP_KEEP = `https://experiences.${HOST}/api/keep`;
/** A Log out that has not reached a server yet: "w" this site's, "b" the booking app's (localStorage). */
const OWED = "mm_out";
const WAIT_MS = 8_000;

export const keepOn = (): boolean => typeof window !== "undefined" && window.location?.hostname === HOST;

function cookieOf(name: string): string {
  try {
    // spaces and tabs alone around a name, as the server reads them; the letters may be there twice, set for two hosts
    return document.cookie.split(";").map((p) => p.replace(/^[ \t]+/, "")).filter((p) => p.startsWith(`${name}=`)).map((p) => p.slice(name.length + 1)).join("");
  } catch { return ""; }
}
/** Which of the two servers says it holds a key: "b" the booking app, "w" this site. */
export const letters = (): string => ["b", "w"].filter((x) => cookieOf(IN_COOKIE).includes(x)).join("");
/** Logged out in the booking app, or here with no signal, and not signed in since. */
export const isOff = (): boolean => cookieOf(OFF_COOKIE) !== "";

export function owed(): string {
  try { return (localStorage.getItem(OWED) || "").replace(/[^bw]/g, ""); } catch { return ""; }
}
export function owe(what: string): void {
  try { if (what) localStorage.setItem(OWED, what); else localStorage.removeItem(OWED); } catch { /* storage off */ }
}
export const paid = (letter: "b" | "w"): void => { if (owed()) owe(owed().replace(letter, "")); };

let gen = 0;
/** Changes at every sign-in and Log out by hand in this tab: an answer asked for before one says nothing any more. */
export const turnOf = (): number => gen;

let tail: Promise<unknown> = Promise.resolve();
async function locked<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks?.request) return fn();
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), WAIT_MS);
  let ran = false;
  try {
    return await locks.request("mm-keep", { signal: stop.signal }, () => { ran = true; clearTimeout(t); return fn(); }) as T;
  } catch (e) {
    if (ran) throw e;
    return fn(); // another tab holds it and does not let go: nobody is kept from signing in or out by that
  } finally { clearTimeout(t); }
}
/** Runs `fn` once every request before it has its answer. */
export function keepTurn<T>(fn: () => Promise<T>): Promise<T> {
  if (!keepOn()) return fn();
  const run = tail.then(() => locked(fn));
  tail = run.catch(() => undefined);
  return run;
}
/** The request of a sign-in or a new account made by hand. */
export function signInFetch(url: string, init: RequestInit): Promise<Response> {
  gen++;
  return keepTurn(() => fetch(url, init));
}

export type KeepAnswer = { ok?: boolean; error?: string; code?: unknown };
/** One question to a keep address; null when no answer came. */
export async function keepPost(url: string, body: Record<string, string>, ms = 4_000): Promise<KeepAnswer | null> {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(url, { method: "POST", credentials: "include", cache: "no-store", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: stop.signal });
    const b = (await r.json()) as KeepAnswer | null;
    return b && typeof b === "object" ? b : null;
  } catch { return null; } finally { clearTimeout(t); }
}

/** This site's Log out reaching its server; false when it did not. */
export async function endOwn(): Promise<boolean> {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), WAIT_MS);
  try { return (await fetch("/api/account", { method: "DELETE", keepalive: true, signal: stop.signal })).ok; } catch { return false; } finally { clearTimeout(t); }
}

/** Log out here and in the booking app, one after the other (both answers write the letters). This browser is signed out
 *  from this moment, with or without a signal: the mark set here makes the edge read every page's request as nobody's
 *  (lib/cookie-names.ts). What did not arrive is owed, and sent by the next page (./keep.ts). */
export async function keepOut(): Promise<void> {
  gen++;
  try {
    owe(letters().includes("b") ? "bw" : "w");
    document.cookie = `${OFF_COOKIE}=1; Path=/; Max-Age=34560000; Secure; SameSite=Lax`;
    document.cookie = `${IN_COOKIE}=; Domain=.${HOST}; Path=/; Max-Age=0; Secure; SameSite=Lax`;
  } catch { /* no cookies to be had: the server's answer clears them */ }
  await keepTurn(async () => {
    if (!(await endOwn())) return;
    paid("w");
    // also with no letter "b": the app may be signed in for this visit only
    const app = keepPost(APP_KEEP, { do: "drop" }).then((b) => { if (b?.ok) paid("b"); });
    await Promise.race([app, new Promise((r) => setTimeout(r, 2_000))]);
  });
}
