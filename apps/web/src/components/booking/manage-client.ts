"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { ManageError } from "@/lib/booking-manage";
import type { ManageCtx } from "@/lib/booking-manage-server";
import { netCode } from "@/lib/net-words";

// The browser's half of changing a booking on a ticket (TicketManage.tsx, TicketLockers.tsx, LockerPick.tsx): one read of
// what the dialogs need per booking (POST /api/booking/manage), shared by every part of the ticket that asks for it, and
// the one way they post a change. A change tells the page twice: router.refresh() draws a server-drawn page again, and a
// "mm:booking-changed" event ({detail: {action, session, ids}}) on window tells a page that drew the ticket itself (the
// booking flow's confirmation) to read its tickets again.

export type Answer<T = Record<string, unknown>> = ({ ok: true } & T)
  | { ok: false; error: ManageError | NetCode; detail?: string; i?: number; field?: string; moved?: number; of?: number;
      /** With "confirm": what the change would do, for the dialog to ask before it posts the change again (2026-12-30). */ facts?: unknown };

export type NetCode = "network" | "offline";
/** A change posted to one of the booking routes, its answer read whatever the status: "network" when none came, "offline" when the request never left the phone. */
export async function postManage<T = Record<string, unknown>>(path: string, body: unknown): Promise<Answer<T>> {
  try {
    const r = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = (await r.json().catch(() => null)) as Answer<T> | null;
    return b && typeof b === "object" && "ok" in b ? b : { ok: false, error: "generic" };
  } catch (e) {
    return { ok: false, error: netCode(e) };
  }
}

export type BookingChange = { action: "cancel" | "edit" | "drop" | "addons" | "move" | "locker"; session: string; ids: string[] };
/** Says a booking changed: the event for a page that drew its tickets itself. */
export function announce(change: BookingChange) {
  try { window.dispatchEvent(new CustomEvent<BookingChange>("mm:booking-changed", { detail: change })); } catch { /* no window */ }
}

/** The booking's read as it stands: what came last, why the last one failed, and whether one is on its way. */
type Snap = { ctx: ManageCtx | null; error: string | null; reading: boolean };
const NONE: Snap = { ctx: null, error: null, reading: false };
type Entry = { snap: Snap; busy: Promise<void> | null; subs: Set<() => void> };
const store = new Map<string, Entry>();
const entryOf = (id: string): Entry => {
  let e = store.get(id);
  if (!e) { e = { snap: NONE, busy: null, subs: new Set() }; store.set(id, e); }
  return e;
};
const tell = (e: Entry) => { for (const f of e.subs) f(); };

/** Reads (again, with `force`) what the dialogs need for the account's booking on `session`. */
export function loadManage(session: string, force = false): Promise<void> {
  const e = entryOf(session);
  if (e.busy) return e.busy;
  if (e.snap.ctx && !force) return Promise.resolve();
  e.busy = (async () => {
    const a = await postManage<Omit<ManageCtx, "ok">>("/api/booking/manage", { session });
    // a new snapshot each time, so the store's readers see the change
    e.snap = a.ok ? { ctx: a as unknown as ManageCtx, error: null, reading: false } : { ctx: a.error === "gone" ? null : e.snap.ctx, error: a.error, reading: false };
    e.busy = null;
    tell(e);
  })();
  e.snap = { ...e.snap, reading: true };
  tell(e);
  return e.busy;
}
/** The booking's read now, for a tap that waited for it (what it was drawn with is older). */
export const manageNow = (session: string): Snap => store.get(session)?.snap ?? NONE;

/** The booking's read as it stands (null until it lands), read once when `on` (a ticket with something to change). */
export function useManage(session: string, on: boolean): Snap & { reload: () => Promise<void> } {
  const sub = useCallback((f: () => void) => { const e = entryOf(session); e.subs.add(f); return () => { e.subs.delete(f); }; }, [session]);
  const snap = useCallback(() => manageNow(session), [session]);
  const e = useSyncExternalStore(sub, snap, () => NONE);
  useEffect(() => { if (on) void loadManage(session); }, [session, on]);
  const reload = useCallback(() => loadManage(session, true), [session]);
  return { ...e, reload };
}

/** A part of the ticket whose code is fetched when it is asked for (its dialogs, 2026-12-25: most visits open none): the
 *  code, null until it is here; what fetches it, twice at most (asked again, it tries again); and why it is not here, null
 *  while it may still come. "offline": the phone has no signal, and a later tap finds it. "gone": it has one, and the files
 *  this page names are no longer there, as after a deploy on a tab left open: only the page opened anew has it. */
export type Missing = null | "offline" | "gone";
export function useCode<M extends object>(load: () => Promise<M>): [M | null, () => Promise<void>, Missing] {
  const [code, setCode] = useState<M | null>(null);
  const [missing, setMissing] = useState<Missing>(null);
  const get = async () => {
    if (code) return;
    const got = await load().catch(load).catch(() => null);
    if (got) setCode(got);
    setMissing(got ? null : whyMissing());
  };
  return [code, get, missing];
}
/** Why a piece did not come, by what the browser says of its signal. */
export const whyMissing = (): "offline" | "gone" => (typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "gone");

/** {0}, {1}... filled in order (the booking app's .replace('{0}', ...)). */
export const fillN = (s: string, ...v: (string | number)[]) => v.reduce<string>((o, x, i) => o.split(`{${i}}`).join(String(x)), s);

/** The app router, when the ticket is drawn under one (a ticket drawn alone, in a test, has none: nothing to refresh). */
export function useRefresh(): ReturnType<typeof useRouter> | null {
  try { return useRouter(); } catch { return null; }
}
