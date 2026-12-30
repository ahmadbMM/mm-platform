// What this phone keeps for the day of a shift (2026-12-30), and nothing else of the account:
//
// - the next shift, as it was last read: its day, time, meeting point and map, the staff contact, the role, the briefing
//   and what staff wrote for the place, with when it was saved. It is drawn when the portal opens without a connection.
//   Written again by every read that worked; gone once the shift is over, and at every sign-out.
// - one "I have arrived" that did not get through, with the time it was tapped. It is sent by itself once there is a
//   connection, and counts for up to two hours: the database is told how long ago it was tapped, by this phone's clock
//   both times, so a clock that is set wrong moves nothing.
//
// Both belong to one account: whoever signs in next on a shared phone never sees or sends them.

import { rpc, type Err } from "./api";
import { t, timeLabel } from "./i18n";
import { isAhead, shiftDay, shiftStart } from "./shift";
import { markWrite, myShift, S, say, sessionEnded, unsent, type Mine } from "./state";

const NEXT_KEY = "mm_vol_next", TAP_KEY = "mm_vol_arrived";
/** How long a kept tap counts for. */
export const KEPT_MS = 2 * 3600000;

const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? "null") as unknown; } catch { return null; } };
const write = (key: string, v: unknown): boolean => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };
const drop = (key: string): void => { try { localStorage.removeItem(key); } catch { /* blocked storage: nothing was kept */ } };

// ── the next shift ──
type Saved = { who: string; at: string; x: Mine };
const FIELDS = ["id", "title", "ride_kind", "event_kind", "date", "time", "location", "status", "role", "lead", "slots", "clock_in", "clock_out", "opens_at", "starts_at", "ends_at", "closes_at",
  "briefing", "children", "meet_point", "meet_map", "bring", "contact_name", "contact_phone", "place", "role_says"] as const;
/** The next shift, as the page has just read it, or nothing when none is ahead. */
export function keepNext(): void {
  if (!S.me) { forgetKept(); return; }
  const x = S.me.mine.filter(isAhead).sort((a, b) => shiftDay(a).localeCompare(shiftDay(b)) || (shiftStart(a) || 0) - (shiftStart(b) || 0))[0];
  if (!x) { drop(NEXT_KEY); return; }
  write(NEXT_KEY, { who: S.me.id, at: new Date().toISOString(), x: Object.fromEntries(FIELDS.filter((k) => k in x).map((k) => [k, x[k]])) });
}
/** The shift kept, while it is not over. */
export function savedNext(): Saved | null {
  const v = read(NEXT_KEY) as Partial<Saved> | null;
  if (!v?.who || !v.x?.id) return null;
  if (!(Date.parse(v.x.closes_at) > Date.now())) { drop(NEXT_KEY); return null; }
  return { who: v.who, at: v.at ?? "", x: { ...v.x, can_work: false } };
}
/** A sign-out, a session that ended, or another account: nothing of this one stays on the phone. */
export function forgetKept(): void { window.clearTimeout(timer); drop(NEXT_KEY); drop(TAP_KEY); mem = null; }

// ── "I have arrived" without a connection ──
type Tap = { who: string; session: string; at: number; code?: boolean };
let mem: Tap | null = null; // where storage is blocked: this visit only
let timer = 0;
const tap = (): Tap | null => {
  const v = read(TAP_KEY) as Partial<Tap> | null;
  return v?.who && v.session && typeof v.at === "number" ? v as Tap : mem;
};
const setTap = (v: Tap | null): void => { mem = v; if (!v) drop(TAP_KEY); else write(TAP_KEY, v); };
/** Whose phone this is now: the account signed in, or without a connection the one the kept shift belongs to. */
const holder = (): string | null => S.me?.id ?? savedNext()?.who ?? null;
/** When "I have arrived" was tapped on this shift and not sent yet; null when nothing waits. */
export function tappedAt(session: string): number | null {
  const v = tap();
  return v && v.session === session && v.who === holder() ? v.at : null;
}
/** The event wants its arrival code with it: the volunteer is asked, the time tapped stays. */
export const tapNeedsCode = (session: string): boolean => tappedAt(session) !== null && !!tap()?.code;
/** The tap waiting for a connection, whichever shift it is for (a sign-out asks). */
export const tapWaiting = (): { session: string; at: number } | null => { const v = tap(); return v && v.who === holder() ? v : null; };
export function keepTap(session: string): void {
  const who = holder();
  if (who && tappedAt(session) === null) setTap({ who, session, at: Date.now() });
  arm();
}
function arm(): void {
  window.clearTimeout(timer);
  if (tap() && S.me) timer = window.setTimeout(() => void sendTap(), 15000);
}
/** What became of the kept tap: in, with the time the database has, or why not. */
export type TapSaid = { session: string; clockIn?: string | null; why?: string };
const hears: ((x: TapSaid) => void)[] = [];
export const onTap = (fn: (x: TapSaid) => void): void => { hears.push(fn); };
const tell = (x: TapSaid): void => { for (const fn of hears) fn(x); };

let going: Promise<Err | null> | null = null;
/** Sends the kept tap, one try at a time. Null once nothing waits any more; what went wrong otherwise. */
export function sendTap(code: string | null = null): Promise<Err | null> {
  if (going && code) return going.then(() => sendTap(code));
  return going ??= send(code).finally(() => { going = null; });
}
async function send(code: string | null): Promise<Err | null> {
  const v = tap();
  if (!v || !S.me) return null;
  if (v.who !== S.me.id) { setTap(null); return null; } // somebody else's, on a shared phone
  const ago = Math.max(0, Date.now() - v.at);
  const late = (): null => { setTap(null); tell({ session: v.session, why: t("arrOld", timeLabel(new Date(v.at).toISOString())) }); return null; };
  if (ago > KEPT_MS) return late();
  if (v.code && !code) return null; // waits for its code
  const more = code ? { p_code: code } : {};
  let r = await rpc<{ clock_in: string | null }>("volunteer_arrive_kept", { p_session: v.session, p_ago: Math.round(ago / 1000), ...more });
  // a database from before 20261231171800: they are in from now, which staff can put right
  if (!r.ok && r.code === "NOT_BUILT") r = await rpc<{ clock_in: string | null }>("volunteer_arrive", { p_session: v.session, ...more });
  const now = tap();
  if (!now || now.at !== v.at || now.session !== v.session || S.me?.id !== v.who) return null; // signed out meanwhile
  if (r.ok) {
    setTap(null);
    const at = r.data?.clock_in ?? new Date(v.at).toISOString(), sh = myShift(v.session);
    if (sh) { sh.clock_in = at; sh.clock_out = null; }
    markWrite();
    tell({ session: v.session, clockIn: at });
    return null;
  }
  if (unsent(r)) { arm(); return r; }
  if (sessionEnded(r)) return r; // main.ts forgets it with the rest
  if (r.code === "VOL_KEPT_OLD") return late();
  if (r.code === "VOL_ARRIVAL_CODE") { setTap({ ...v, code: true }); tell({ session: v.session }); return r; }
  if (code && r.status === 429) return r; // too many codes tried: the time tapped stays for the next one
  setTap(null);
  tell({ session: v.session, why: say(r) });
  return r;
}
window.addEventListener("online", () => { if (S.me) void sendTap(); });
