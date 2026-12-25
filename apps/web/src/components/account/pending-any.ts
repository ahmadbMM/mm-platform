import type { PendingAny, PendingGate } from "@/lib/pending-any";
import { authGen } from "./quiet";

// One question for the five pop-ups every page asks for (the waiver, the agreement to share, the club question, the
// race registration, the rating): /api/account/pending reads the account's bookings once and says which could have
// something waiting, and the loaders, which ask one after the other, share that answer - where each asked its own
// route and every one of those downloaded the whole booking history again (full review 2026-12-24). A pop-up whose
// answer is "nothing" keeps its quiet window as its own route's answer did; one that could have something asks its
// own route as before, and so does every pop-up when this gave no answer (offline, the meter, an older deploy).
// The answer is kept a few seconds only - long enough for the chain of loaders on one page - and never across a
// sign-in or a sign-out (./quiet.ts authGen).
// The same answer carries how many of the account's updates are unread (customer_updates_unread, as the account
// menu's Notifications row reads it), so the header's account button can show its dot without a request of its own:
// the header only listens (onUnread, unreadNow) and never asks. The dot goes by what was read, never by which page is
// open: a page that read the updates itself says what it was told (UnreadSeen.tsx) - My Account its own count, none
// once Updates has listed them and nothing at all when that read failed; The Club that the Community's part of them
// (`comm`) is read, as opening it marks them.
type Answer = { signedIn?: boolean; booked?: boolean; any?: Partial<PendingAny>; unread?: number | null; comm?: number };
type Unread = { gen: string; n: number; comm: number };
const ears = new Set<() => void>();
// The last count is kept in the tab, with the sign-in it belongs to: inside the pop-ups' quiet windows a page asks
// nothing, and the dot would be gone after a reload with the updates still unread. `last` is the same count for a
// browser with storage off, from page to page inside the site.
const UNREAD_KEPT = "mm_upd_unread";
let last: Unread | null = null;
let saidAt = 0; // when a page last said the count, or that nobody is signed in: an answer asked for before is out of date
let clubAt = 0; // when The Club last opened: the Community's part of an answer asked for before has been read since
let drawn = 0; // the server's time on the newest page that spoke: an older one that Back brings again says nothing
function tellHeader(): void { for (const tell of ears) tell(); }
function keepUnread(n: number, comm: number): void {
  last = { gen: authGen(), n, comm: Math.min(n, comm) };
  try { sessionStorage.setItem(UNREAD_KEPT, JSON.stringify(last)); } catch { /* storage off: `last` alone */ }
  tellHeader();
}
function keptUnread(): Unread | null {
  const gen = authGen();
  let k: Unread | null = null;
  try { k = JSON.parse(sessionStorage.getItem(UNREAD_KEPT) || "null") as Unread | null; } catch { /* storage off */ }
  if (k?.gen !== gen || typeof k.n !== "number") k = last;
  return k?.gen === gen ? k : null;
}

/** How many unread updates an answer says: a count above 0, else 0; signed out 0; null when it says nothing (no
 *  answer, or an older deploy without the count) - the header then keeps what it had. */
export function unreadIn(a: Answer | null): number | null {
  if (!a || typeof a.signedIn !== "boolean") return null;
  if (!a.signedIn) return 0;
  const n = Number(a.unread);
  return a.unread == null || !Number.isFinite(n) ? null : Math.max(0, Math.floor(n));
}

/** The header's account button listens here: it is told whenever the count may have changed, and looks again
 *  (unreadNow). Returns the way to stop listening. */
export function onUnread(tell: () => void): () => void {
  ears.add(tell);
  return () => { ears.delete(tell); };
}

/** The last count this tab heard for the account signed in; 0 when there is none (never one from before a sign-in or
 *  a sign-out). Known at once, so a header drawn by a move inside the site has its dot in the first paint. */
export function unreadNow(): number { return keptUnread()?.n ?? 0; }

/** My Account's own count, read as the page was drawn at `at` (the server's time), and the Community's part of it. */
export function unreadSaid(n: number, comm: number, at: number): void {
  if (at <= drawn) return;
  drawn = at;
  saidAt = Date.now();
  keepUnread(n, comm);
}

/** The Club opened, drawn at `at`: the database marked the Community's updates read as it gave the page its news
 *  (hub_feed), so they leave the count, as the booking app's dot leaves them out. */
export function clubSeen(at: number): void {
  if (at <= drawn) return;
  drawn = at;
  clubAt = Date.now();
  const k = keptUnread();
  if (k && k.comm > 0) keepUnread(k.n - k.comm, 0);
}

/** Nobody is signed in: the last rider's count goes, and the header hears it. Said where that is known - the emergency
 *  check's answer, after which no pop-up asks for the count again, and the sign-in form. */
export function forgetUnread(): void {
  saidAt = Date.now();
  last = null;
  try { sessionStorage.removeItem(UNREAD_KEPT); } catch { /* storage off: nothing kept */ }
  tellHeader();
}
const LIFE_MS = 5_000;
let kept: { at: number; gen: string; p: Promise<Answer | null> } | null = null;

function ask(): Promise<Answer | null> {
  const gen = authGen();
  if (kept && kept.gen === gen && Date.now() - kept.at < LIFE_MS) return kept.p;
  const p: Promise<Answer | null> = fetch("/api/account/pending", { cache: "no-store", credentials: "same-origin" })
    .then(async (r) => (r.ok ? ((await r.json()) as Answer | null) : null))
    .catch(() => null);
  const mine = { at: Date.now(), gen, p };
  kept = mine;
  void p.then((a) => {
    if (!a && kept === mine) kept = null; // no answer is not kept
    const n = unreadIn(a);
    if (n === null || gen !== authGen() || mine.at <= saidAt) return;
    const comm = Math.min(n, Math.max(0, Math.floor(Number(a?.comm) || 0)));
    if (mine.at > clubAt) keepUnread(n, comm);
    else keepUnread(n - comm, 0);
  });
  return p;
}

/** Whether the account signed in has ever booked a place it did not cancel; false when nothing said so. */
export const everBooked = async (): Promise<boolean> => (await ask())?.booked === true;

/** For tests: forget the answer kept. */
export function forgetPendingAny(): void { kept = null; last = null; saidAt = clubAt = drawn = 0; ears.clear(); }

/** True when the shared answer already says this pop-up has nothing to ask - signed out, or signed in with nothing
 *  waiting (its quiet window is then written, as its own route's answer would have) - so its own route need not be
 *  asked. False when it could have something, or when there was no answer: the pop-up then asks its own route. */
export async function nothingWaits(gate: PendingGate, key: string, quietMs: number): Promise<boolean> {
  const a = await ask();
  if (!a || typeof a.signedIn !== "boolean") return false;
  if (!a.signedIn) {
    try { sessionStorage.removeItem(key); } catch { /* */ }
    return true;
  }
  if (!a.any || a.any[gate] !== false) return false;
  try { sessionStorage.setItem(key, String(Date.now() + quietMs)); } catch { /* */ }
  return true;
}
