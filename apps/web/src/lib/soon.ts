import { createElement, type ReactElement, type ReactNode } from "react";
import Later from "@/components/site/Later";

// A page that is one rider's own (My Account, Bookings; signed in, a date's page and its booking steps) is drawn for each
// visit, and used to be sent only when its last read was in: until then the phone showed the page before it, frozen
// (2026-12-25). Now what is ready within a second is sent as it is, and only what is not is streamed: the page goes out with
// grey blocks where the part will be, and the part follows in the same answer, in its place. The header and footer are never
// part of what waits: they are drawn around soon(), by the page or its layout (PageFrame), so they work from the start and stand still when the part
// comes (an open menu, words typed in the search).
//
// Not a loading.tsx, on purpose, for three reasons a page of this site meets:
//   - React writes a finished part bigger than 12.8 KB behind its fallback all the same, and then holds the fallback for
//     300 ms: a page that was ready would come later than before, with a flash of grey first;
//   - a page the edge keeps for everyone (lib/page-cache.ts) would be kept with the grey blocks in it;
//   - once a frame is out the answer is a 200: "not found" and "go there instead" must be decided before it. So the pages
//     decide first (/account/nope is a 404, a date that cannot be booked is sent on), and hand over here what is left.

/** How long a page waits for its body before it goes out without it (milliseconds). Longer than most of these pages take
 *  (0.3 to 0.9 s): grey blocks once shown stay for 300 ms, so a page ready just after them comes later than it would have
 *  without them. Set it from measured times (DEPLOY.md, "Time"). */
export const SOON_MS = 1000;
/** The same for a move that starts inside My Account: the card, the switch and the menu the rider is choosing from are on
 *  the screen already, and the blocks would take them away. */
export const STAY_MS = 3000;
/** How long a small part of a page may hold the rest of it, where nothing is lost by its coming later (the forecast). */
export const PART_MS = 250;
/** The wait of a part inside a page that is itself sent this way, the page begun at `began` (Date.now()): it gives up just
 *  before the page does, so the page goes out with all but that part, not as grey blocks alone. Past that moment the blocks
 *  may be out already, and what is ready is not held for the part any longer than a small one may. */
export function inside(began: number): number {
  const left = began + SOON_MS - 30 - Date.now();
  return left > 0 ? left : PART_MS;
}
/** Whether a request is a move inside the site (the router's fetch, not a page opened anew) from a page of My Account. Read
 *  from the referrer, which a browser sends whole within one site: Next takes its own next-url header away before a page can
 *  read it. It decides how long to wait and nothing else; without it the page waits as any other. */
export function movesInAccount(h: { get(name: string): string | null }): boolean {
  // A page opened anew through the offline helper (public/sw.js) comes as "empty" too, with its mode still navigate.
  if (h.get("sec-fetch-dest") !== "empty" || h.get("sec-fetch-mode") === "navigate") return false;
  try { return /^\/account(?:\/|$)/.test(new URL(h.get("referer") || "").pathname); } catch { return false; }
}

/** A read's answer when it is in within `ms`, else null, and the read goes on. A read that fails in that time fails
 *  here, as if it had been waited for. `ms` Infinity: waited for, however long. */
export async function inTime<T>(read: Promise<T>, ms: number = SOON_MS): Promise<{ got: T } | null> {
  if (ms === Infinity) return { got: await read };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => { timer = setTimeout(() => done(null), ms); });
  try {
    return await Promise.race([read.then((got) => ({ got })), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** A part of a page: itself when it is ready within `ms`, else `wait` in its place until it is (and the page's error
 *  boundary, app/[locale]/error.tsx, should it fail after that). Either way inside components/site/Later.tsx, which keeps
 *  the page on the screen when it is drawn again after a Save. */
export async function soon(part: Promise<ReactNode>, wait: ReactNode, ms: number = SOON_MS): Promise<ReactElement> {
  const now = await inTime(part, ms);
  return now ? createElement(Later, null, now.got) : createElement(Later, { wait }, part as Promise<Awaited<ReactNode>>);
}

/** A whole page, the same way, in one element of its own. A pop-up the rider cannot skip (the rating, a waiver, the details
 *  an account owes) makes everything beside it inert as it opens, once: a page that comes after that is still behind it. */
export async function soonPage(page: Promise<ReactNode>, wait: ReactNode, ms: number = SOON_MS): Promise<ReactElement> {
  return createElement("div", null, await soon(page, wait, ms));
}
