// The booking steps' draft (BookingFlow.tsx): what a rider has answered on one date, kept in this tab's sessionStorage
// so a reload or a Back swipe does not lose it (WCAG 2.2 SC 3.3.7, Redundant Entry). One draft per account and date,
// under a key that names neither: a short hash of the account's id, made on the server (/api/booking/account `who`), so
// it stays the account's own when its name, birth date or nationality is filled in on the way, and the session id. Never
// the waiver's tick, which is given again each time. Forgotten once the booking is made, on every sign-out
// (components/account/quiet.ts signOut), and when another account (or nobody) is signed in on this tab (the shared-phone
// rule). Plain logic, so it can be tested.

import { isRiderType, type BikeType } from "./booking";

export const DRAFT_PREFIX = "mm-bk-draft:";

export type DraftRider = { name: string; height: string; type: string; you?: true; sid?: string; fresh?: true; child?: boolean; also?: BikeType[] };
export type BookDraft = {
  riders: DraftRider[];
  group: string | null;
  addons: { id: string; qty: number }[];
  /** The code applied, or the one typed and not applied yet (`promoOn` false). */
  promo: string;
  promoOn: boolean;
  note: string;
  shirt: string | null;
};

/** A short, stable hash of the account's id (djb2, base 36): the page and the key never carry the id. */
export function draftWho(id: string): string {
  let h = 5381;
  for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export const draftKey = (who: string, sessionId: string): string => `${DRAFT_PREFIX}${who}:${sessionId}`;

const S = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** A stored draft read back, every field checked; null for anything else. */
export function parseDraft(raw: string | null): BookDraft | null {
  if (!raw) return null;
  let o: unknown;
  try { o = JSON.parse(raw); } catch { return null; }
  if (!o || typeof o !== "object") return null;
  const d = o as Record<string, unknown>;
  if (!Array.isArray(d.riders) || d.riders.length < 1 || d.riders.length > 10) return null;
  const riders: DraftRider[] = [];
  for (const x of d.riders) {
    if (!x || typeof x !== "object") return null;
    const r = x as Record<string, unknown>;
    riders.push({
      name: S(r.name, 60), height: S(r.height, 3).replace(/\D/g, ""), type: S(r.type, 20),
      ...(r.you === true ? { you: true as const } : {}), ...(typeof r.sid === "string" && r.sid ? { sid: r.sid.slice(0, 64) } : {}),
      ...(r.fresh === true ? { fresh: true as const } : {}), ...(r.child === true ? { child: true as const } : {}),
      ...(Array.isArray(r.also) && r.also.length ? { also: r.also.filter(isRiderType).slice(0, 2) } : {}),
    });
  }
  const addons = Array.isArray(d.addons)
    ? d.addons.slice(0, 20).flatMap((a) => {
      const id = S((a as Record<string, unknown>)?.id, 64), qty = Number((a as Record<string, unknown>)?.qty);
      return id && Number.isInteger(qty) && qty >= 1 && qty <= 20 ? [{ id, qty }] : [];
    })
    : [];
  return {
    riders, group: typeof d.group === "string" && d.group ? d.group.slice(0, 20) : null, addons,
    promo: S(d.promo, 40), promoOn: d.promoOn === true, note: S(d.note, 200), shirt: typeof d.shirt === "string" && d.shirt ? d.shirt.slice(0, 8) : null,
  };
}

/** Whether a draft holds anything typed or picked (an untouched first step is not kept). */
export function draftWorth(d: BookDraft): boolean {
  return d.riders.length > 1 || d.riders.some((r) => r.name.trim() || r.type || r.height) || !!d.group || d.addons.length > 0 || !!d.promo || !!d.note.trim() || !!d.shirt;
}

type Store = Pick<Storage, "length" | "key" | "removeItem">;
/** Forgets every booking draft in the store but the ones of `keep` (an account's hash); all of them without it. */
export function forgetDrafts(store: Store, keep?: string): void {
  const gone: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && k.startsWith(DRAFT_PREFIX) && (!keep || !k.startsWith(`${DRAFT_PREFIX}${keep}:`))) gone.push(k);
  }
  for (const k of gone) store.removeItem(k);
}

/** The step a history entry the booking steps pushed names (history.state.bkStep), null for any other entry. */
export function stepOfState(state: unknown): 1 | 2 | 3 | null {
  const n = state && typeof state === "object" ? (state as Record<string, unknown>).bkStep : null;
  return n === 1 || n === 2 || n === 3 ? n : null;
}
/** The step the entry before it named, on an entry the steps pushed (history.state.bkPrev). */
export const prevOfState = (state: unknown): 1 | 2 | 3 | null =>
  stepOfState(state && typeof state === "object" ? { bkStep: (state as Record<string, unknown>).bkPrev } : null);
/** How many entries the steps had pushed when they made this one (history.state.bkAt); 0 for the one they opened on. */
export function atOfState(state: unknown): number {
  const n = state && typeof state === "object" ? (state as Record<string, unknown>).bkAt : 0;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : 0;
}
/** What the browser's Back or Forward does once it stands on `state`: the step to show; "shut", the pop-up closes and
 *  nothing else (an open one has an entry of its own over its step's); `by`, on through the history, for an entry that
 *  would change nothing on the screen (its step stands already, or cannot be shown); "leave", once booked, off the steps to
 *  the date's page, so a review that was sent never comes back; null, nothing. `steps`: the ones that can be shown now,
 *  none while the account is not in or a gate stands. */
export function popMove(state: unknown, now: { at: number; step: number; pop: boolean; done: boolean; steps: readonly number[] }): 1 | 2 | 3 | "shut" | "leave" | { by: number } | null {
  const n = stepOfState(state), at = atOfState(state);
  if (!n) return null; // an entry that is not a step's (a link within the page)
  if (now.done) return at ? { by: -at } : "leave";
  if (n !== now.step && now.steps.includes(n)) return n;
  return at >= now.at ? null : now.pop ? "shut" : { by: -1 };
}
/** Whether the steps were opened from the very page they leave for (`referrer`: document.referrer; `exit`): its entry stands
 *  right before theirs, so leaving is one more step back, where a second copy of it would take a press that shows nothing. */
export function cameFrom(referrer: string, exit: string, here: string): boolean {
  try { const from = new URL(referrer), to = new URL(exit, here); return from.origin === to.origin && from.pathname === to.pathname; } catch { return false; }
}

// ── Several dates (the booking app's _mdt, its "Several dates" switch on a circuit night's dates) ─────────────────────
/** At most this many dates in one booking, as the app's MDT_MAX. */
export const MDT_MAX = 8;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
/** The other dates a request names (the address' ?more=, the booking's body): ids only, distinct, never `first`, at most
 *  MDT_MAX with it. With no first ("": the kind's page's ?pick=), every ticked date. */
export function mdtIdsOf(v: unknown, first: string): string[] {
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [];
  const out: string[] = [];
  for (const x of list) {
    const id = typeof x === "string" ? x.trim() : "";
    if (ID.test(id) && id !== first && !out.includes(id)) out.push(id);
    if (out.length >= (first ? MDT_MAX - 1 : MDT_MAX)) break;
  }
  return out;
}
/** Whether a date can be one of several booked at once, as the app's _mdtOk: a circuit night, open with places left (never
 *  a waitlist or a full one), its booking window open to this visitor, for everyone (no gender of its own), not a members'
 *  date, and not one the visitor holds already. */
export function mdtOk(s: { kind: string; status: string; bookable: boolean; gender?: string | null; members: boolean; held?: unknown; out?: string; byCode?: true }): boolean {
  return s.kind === "jcc" && s.bookable && (s.status === "open" || s.status === "few") && !s.gender && !s.members && !s.held && !s.out && !s.byCode;
}
/** A date's booking with the other ticked dates in its address (?more=), as its page reads them with mdtIdsOf; the kind's
 *  page with every ticked date (?pick=), where Change and Back find them ticked. */
export function mdtHref(href: string, ids: readonly string[], key: "more" | "pick" = "more"): string {
  return ids.length ? `${href}${href.includes("?") ? "&" : "?"}${key}=${ids.map(encodeURIComponent).join(",")}` : href;
}
/** Where a booking of several dates opens once the date its address names can no longer be one of them: the booking of the
 *  first of `ids` that still can, with the others that can; null when none is left. `dates`: the kind's, soonest first. */
export function mdtOnward(dates: readonly (Parameters<typeof mdtOk>[0] & { id: string; bookHref: string })[], ids: readonly string[]): string | null {
  const on = dates.filter((d) => ids.includes(d.id) && mdtOk(d));
  return on.length ? mdtHref(on[0].bookHref, on.slice(1).map((d) => d.id)) : null;
}
