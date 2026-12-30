// What MicroMobility answered since My bookings was last opened on this device: the dot on its tab and the word New on
// the cards. The moment is kept on the device, for each login; an older database sends no moment, and nothing shows.

import { app } from "./app";

/** A device that never opened the page counts the answers of these last days as new. */
const FIRST_DAYS = 14;
const key = () => `mm_vendor_seen_${app.me?.user.id ?? 0}`;
/** Kept here too, for a browser that keeps nothing. */
const memory = new Map<string, number>();
let visit: { key: string; since: number } | null = null;
let changed: () => void = () => {};
export const onSeen = (fn: () => void): void => { changed = fn; };

function seen(): number {
  let v = memory.get(key()) ?? 0;
  try { v = Math.max(v, Number(localStorage.getItem(key())) || 0); } catch { /* private mode */ }
  return v || Date.now() - FIRST_DAYS * 86400_000;
}

const at = (iso: string | null | undefined): number => (iso ? Date.parse(iso) || 0 : 0);

export const hasNews = (): boolean => at(app.me?.answered_at) > seen();
/** During one visit to the page the cards keep the word New, though the dot is already gone. */
export const isNews = (iso: string | null | undefined): boolean => at(iso) > (visit?.key === key() ? visit.since : seen());

/** The page has shown these answers. */
export function markSeen(answered: (string | null | undefined)[]): void {
  if (visit?.key !== key()) visit = { key: key(), since: seen() };
  // the tab's own moment too: an answer on a request a later one took the place of has no card
  const last = Math.max(at(app.me?.answered_at), ...answered.map(at));
  if (last <= seen()) return;
  memory.set(key(), last);
  try { localStorage.setItem(key(), String(last)); } catch { /* private mode: the visit only */ }
  changed();
}
export const endVisit = (): void => { visit = null; };
