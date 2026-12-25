"use client";

import { useEffect, useSyncExternalStore } from "react";
import { mkGet, mkPost } from "@/lib/market/w3-client";
import { W1_FIT_KEY, w1Height } from "@/lib/market/w1-fit";

// What the Marketplace's pages share in the browser (round 2): the hearts (K02/K12: the listings this account saved,
// read once per page from /api/market/saved and changed in place by each heart), the height "Fits my height" keeps
// (K15) and the grid or rows view (K01) - the last two kept in this browser only. Each is a small store read with
// useSyncExternalStore, so a server-drawn page shows the plain state first (no heart filled, no "Fits you", the grid)
// and the browser's own after it starts.

/* ------------------------------------------------------------------ the hearts */

export type MkSavedState = { ready: boolean; signedIn: boolean; ids: ReadonlySet<number> };
const NONE: MkSavedState = { ready: false, signedIn: false, ids: new Set() };
let saved: MkSavedState = NONE;
const savedSubs = new Set<() => void>();
let asked = false;
/** The next try of a read that failed, and how many tries went by in a row (RETRIES at most: 3 s, then 6, 12, 24 and 48). */
let again: ReturnType<typeof setTimeout> | null = null;
let tries = 0;
const RETRIES = 5;
const setSaved = (next: MkSavedState) => { saved = next; for (const f of savedSubs) f(); };
/** The connection is back: hearts still waiting ask at once, their tries counted afresh. */
const onLine = () => { tries = 0; loadSaved(); };
const onSaved = (f: () => void) => {
  if (!savedSubs.size) { tries = 0; window.addEventListener("online", onLine); }
  savedSubs.add(f);
  return () => { savedSubs.delete(f); if (!savedSubs.size) window.removeEventListener("online", onLine); };
};

/** Read the account's saved listings once for the page (a visitor reads signedIn false, with no database call). */
export function loadSaved(force = false): void {
  if (asked && !force) return;
  asked = true;
  if (again !== null) { clearTimeout(again); again = null; }
  void mkGet<{ signedIn?: boolean; ids?: unknown }>("/api/market/saved?ids=1").then((r) => {
    // a read that merely failed (no connection, "busy") says nothing about the account: what was known stays, the
    // hearts wait, and it is asked again by itself while any of them is on the page (they were dead buttons until
    // another page, for a visitor with no account too)
    if (!r.ok && r.error !== "signin") {
      asked = false;
      if (!saved.ready && savedSubs.size && tries < RETRIES) again = setTimeout(() => { again = null; if (savedSubs.size) loadSaved(); }, 3000 * 2 ** tries++);
      return;
    }
    tries = 0;
    setSaved({ ready: true, signedIn: r.ok && r.signedIn === true, ids: new Set(r.ok ? savedIds(r.ids) : []) });
  });
}
const savedIds = (ids: unknown): number[] => (Array.isArray(ids) ? ids.filter((x): x is number => typeof x === "number" && Number.isSafeInteger(x)) : []);
/** The hearts' state from an answer of /api/market/saved a page already read (the Saved page): no second read. */
export function primeSaved(signedIn: boolean, ids: unknown): void {
  asked = true;
  setSaved({ ready: true, signedIn, ids: new Set(signedIn ? savedIds(ids) : []) });
}
/** The hearts' state; it asks for the account's saved listings the first time a page uses it. */
export function useMkSaved(): MkSavedState {
  const s = useSyncExternalStore(onSaved, () => saved, () => NONE);
  useEffect(() => { loadSaved(); }, []);
  return s;
}
/** A heart tapped: shown at once, then sent; put back as it was when the route refused. Answers the refusal's id, or
 *  null when it went through. */
export async function toggleSaved(id: number, on: boolean): Promise<string | null> {
  const ids = new Set(saved.ids);
  if (on) ids.add(id); else ids.delete(id);
  setSaved({ ...saved, ids });
  const r = await mkPost<{ saved: boolean }>("/api/market/saved", { listing: id, on });
  if (r.ok) return null;
  // only this heart is put back, on the state as it is now: another heart changed meanwhile keeps its change (bug hunt
  // 2026-12-09)
  const back = new Set(saved.ids);
  if (on) back.delete(id); else back.add(id);
  setSaved({ ...saved, ids: back, ...(r.error === "signin" ? { signedIn: false } : {}) });
  return r.error;
}

/* ------------------------------------------------------------------ kept in this browser: the height and the view */

const localSubs = new Set<() => void>();
const onLocal = (f: () => void) => {
  localSubs.add(f);
  const storage = (e: StorageEvent) => { if (e.key === W1_FIT_KEY || e.key === MK_VIEW_KEY) f(); };
  window.addEventListener("storage", storage);
  return () => { localSubs.delete(f); window.removeEventListener("storage", storage); };
};
const readLocal = (k: string): string | null => { try { return window.localStorage.getItem(k); } catch { return null; } };
const writeLocal = (k: string, v: string | null) => {
  try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* no storage: it lasts the page */ }
  for (const f of localSubs) f();
};

/** The height this browser keeps (cm), or null. */
export const useMkHeight = (): number | null => useSyncExternalStore(onLocal, () => w1Height(readLocal(W1_FIT_KEY)), () => null);
export const setMkHeight = (h: number | null): void => writeLocal(W1_FIT_KEY, h === null ? null : String(h));
/** The height kept, read once (outside a component's drawing). */
export const keptHeight = (): number | null => w1Height(readLocal(W1_FIT_KEY));

export const MK_VIEW_KEY = "mk-view";
export type MkView = "grid" | "rows";
/** The browse grid's view, per browser: the grid (the default) or rows. */
export const useMkView = (): MkView => useSyncExternalStore(onLocal, () => (readLocal(MK_VIEW_KEY) === "rows" ? "rows" : "grid"), () => "grid");
export const setMkView = (v: MkView): void => writeLocal(MK_VIEW_KEY, v === "rows" ? "rows" : null);
