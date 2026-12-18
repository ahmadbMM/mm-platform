import { BOOKING_URL } from "./links";

// Where a Learn to ride sign-up is (the user, 2026-12-17; the community form's "track your application"):
// /experiences/learn?track=<token> shows it in place of the form. learn_track(token, cid, ctoken) answers it (anon,
// metered per network); the changes staff asked for and their link come only to the sign-up's own account, signed in
// (cid, ctoken). customer_learn_track(id, token) lists an account's newest sign-ups (5 at most) with their tokens.
// Both since the booking app's migration 20261217120000.

export const TRACK_TOKEN = /^[0-9a-f]{48}$/;
/** A change link's token (learn_applications.fix_token: 18 random bytes as hex). */
const FIX_TOKEN = /^[0-9a-f]{36}$/;
export const isTrackToken = (v: unknown): v is string => typeof v === "string" && TRACK_TOKEN.test(v);

export type LearnStatus = "pending" | "scheduled" | "done" | "cancelled";
const STATUSES: readonly string[] = ["pending", "scheduled", "done", "cancelled"];

export type LearnTrack = {
  first: string;
  status: LearnStatus;
  sentAt: string;
  updatedAt: string | null;
  lesson: { at: string; place: string } | null;
  /** What staff asked to change, the owner's alone; `token` opens the change form in the booking app. */
  fix: { fields: string[]; note: string; token: string } | null;
  fixDoneAt: string | null;
};
export type TrackError = "gone" | "throttled" | "network";

const str = (v: unknown) => (typeof v === "string" ? v : "");
const when = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

/** learn_track()'s answer as the page reads it; anything it cannot read is "network" (could not reach the server). */
export function readLearnTrack(data: unknown): LearnTrack | { error: TrackError } {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (!d) return { error: "network" };
  if (d.ok !== true) return { error: d.error === "gone" || d.error === "throttled" ? d.error : "network" };
  const status = STATUSES.includes(str(d.status)) ? (d.status as LearnStatus) : "pending";
  const sentAt = when(d.sent_at);
  if (!sentAt) return { error: "network" };
  const l = d.lesson && typeof d.lesson === "object" ? (d.lesson as Record<string, unknown>) : null;
  const lessonAt = l ? when(l.at) : null;
  const f = d.fix && typeof d.fix === "object" ? (d.fix as Record<string, unknown>) : null;
  const fixToken = f ? str(f.token) : "";
  return {
    first: str(d.first).trim(),
    status,
    sentAt,
    updatedAt: when(d.updated_at),
    lesson: lessonAt ? { at: lessonAt, place: str(l!.place).trim() } : null,
    // asked changes are made while the sign-up waits; a link that is not one is left out
    fix: f && status === "pending" && FIX_TOKEN.test(fixToken)
      ? { fields: Array.isArray(f.fields) ? f.fields.filter((x): x is string => typeof x === "string" && /^[a-z_]{1,30}$/.test(x)) : [], note: str(f.note).trim(), token: fixToken }
      : null,
    fixDoneAt: when(d.fix_done_at),
  };
}

export type TrackItem = { track: string; status: LearnStatus; sentAt: string };

/** customer_learn_track()'s sign-ups, newest first, those with a token only; null when it refused or did not answer. */
export function trackItems(data: unknown): TrackItem[] | null {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (!d || d.ok !== true || !Array.isArray(d.items)) return null;
  return d.items
    .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
    .filter((x) => isTrackToken(x.track) && STATUSES.includes(str(x.status)) && when(x.sent_at))
    .map((x) => ({ track: x.track as string, status: x.status as LearnStatus, sentAt: x.sent_at as string }))
    .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));
}

/** The newest sign-up still open (waiting, or its lesson booked): the one a signed-in visitor is pointed to. */
export const openItem = (items: readonly TrackItem[] | null) => items?.find((x) => x.status === "pending" || x.status === "scheduled") ?? null;

/** The status page's address on this site, in the page's language. */
export const trackPath = (token: string, lang: string) => `/experiences/learn?track=${token}&lang=${/^[a-z]{2}$/.test(lang) ? lang : "en"}`;

/** The booking app's change form for a sign-up (/?learnfix=, the booking app's _readAppFixParam). `base` is the
 *  booking app this site's database belongs to (NEXT_PUBLIC_BOOKING_URL on staging), else the live one. */
export function learnFixUrl(token: string, lang: string, base: string = BOOKING_URL): string {
  let b = BOOKING_URL;
  try { const u = new URL(base); if (u.protocol === "https:") b = `${u.origin}/`; } catch { /* the live one */ }
  return `${b}?learnfix=${encodeURIComponent(token)}&lang=${/^[a-z]{2}$/.test(lang) ? lang : "en"}`;
}

/** A moment as Riyadh's day (YYYY-MM-DD) and clock (HH:MM): Riyadh is UTC+3 all year. */
export function riyadhParts(iso: string): { day: string; hm: string } {
  const s = new Date(Date.parse(iso) + 3 * 3600e3).toISOString();
  return { day: s.slice(0, 10), hm: s.slice(11, 16) };
}
