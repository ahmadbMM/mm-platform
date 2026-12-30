import { LEVELS, WHO, type Gender, type Level, type Who } from "./learn";
import { BOOKING_URL } from "./links";
import { BOOTH_DIR, icsAlarms, icsFold } from "./tickets";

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

/** A learner on the sign-up, to its own account alone. `lessons`: how many finished lessons they have had. */
export type TrackKid = { i: number; who: Who; name: string; age: number; height: number; level: Level; lessons: number };

export type LearnTrack = {
  first: string;
  status: LearnStatus;
  sentAt: string;
  updatedAt: string | null;
  lesson: { at: string; place: string } | null;
  /** What staff asked to change, the owner's alone; `token` opens the change form in the booking app. */
  fix: { fields: string[]; note: string; token: string } | null;
  fixDoneAt: string | null;
  /** Whether the visitor is the sign-up's own account; null from a database that does not say. */
  own: boolean | null;
  /** Who is learning, "Me" among them; null for anybody else, and for a sign-up staff joined with another. */
  kids: TrackKid[] | null;
};
export type TrackError = "gone" | "throttled" | "network";

const str = (v: unknown) => (typeof v === "string" ? v : "");
const when = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

function kidOf(x: unknown): TrackKid | null {
  const k = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
  const who = WHO.find((w) => w === k.who), level = LEVELS.find((l) => l === k.level);
  if (!who || !level || typeof k.i !== "number") return null;
  return { i: k.i, who, name: str(k.name).trim(), age: Number(k.age) || 0, height: Number(k.height) || 0, level, lessons: Number(k.lessons) || 0 };
}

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
    own: typeof d.own === "boolean" ? d.own : null,
    kids: d.own === true && Array.isArray(d.kids) ? d.kids.map(kidOf).filter((k) => k !== null) : null,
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

/** A learner put right, or a child added, while the lesson is not booked yet: what the page posts and the database reads
 *  (customer_learn_child). `was` is the name the page showed, so a list that changed meanwhile is never written over. */
export type KidChange =
  | { op: "set"; i: number; was: string; name: string; age: number; height: number; level: Level }
  | { op: "add"; name: string; age: number; height: number; level: Level; gender: Gender };
/** The change in a posted body, its own fields and nothing else; null when it carries none. The database checks each. */
export function kidChange(b: Record<string, unknown>): KidChange | null {
  if (b.op !== "set" && b.op !== "add") return null;
  const base = { name: str(b.name).slice(0, 80), age: Number(b.age), height: Number(b.height), level: str(b.level).slice(0, 10) as Level };
  if (!Number.isInteger(base.age) || !Number.isInteger(base.height)) return null;
  if (b.op === "add") return { op: "add", ...base, gender: str(b.gender).slice(0, 10) as Gender };
  return Number.isInteger(b.i) ? { op: "set", i: b.i as number, was: str(b.was).slice(0, 80), ...base } : null;
}

/** Where a lesson is: the circuit's own link for a lesson there, a map search of the place's name for any other, none
 *  while staff have not written a place. */
export function lessonMap(place: string, circuit: string): string | null {
  const p = place.trim();
  if (!p) return null;
  if (/\bjcc\b|corniche circuit|حلبة/i.test(p)) return /^https:\/\//.test(circuit) ? circuit : BOOTH_DIR;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p)}`;
}

/** The number to call on the day as a phone dials it, null when what staff wrote is not one. */
export function dayTel(phone: string): string | null {
  const d = phone.replace(/[^\d+]/g, "");
  return /^\+?\d{6,15}$/.test(d) ? `tel:${d}` : null;
}

/** Who is ready for the circuit after a finished lesson: old enough, and with lessons enough. Both numbers are the
 *  owner's, and while either is 0 nobody is told so. */
export const circuitReady = (kids: readonly TrackKid[] | null, age: number, lessons: number): TrackKid[] =>
  age > 0 && lessons > 0 ? (kids ?? []).filter((k) => k.age >= age && k.lessons >= lessons) : [];

const icsStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
const icsEsc = (v: string) => v.replace(/[\\,;]/g, (x) => `\\${x}`).replace(/\r?\n/g, "\\n");
/** A lesson's calendar file. It has a start and no end, as nobody has said how long a lesson takes. */
export function lessonIcs(o: { id: string; at: string; place: string; title: string; note: string }, now: number): string {
  const at = Date.parse(o.at), p = riyadhParts(o.at), ti = icsEsc(o.title);
  const sMin = Number(p.hm.slice(0, 2)) * 60 + Number(p.hm.slice(3, 5));
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MicroMobility//Bookings//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:lesson-${o.id.replace(/[^\w-]/g, "")}@micromobility.sa`, `SEQUENCE:${Math.floor(now / 1000)}`, `DTSTAMP:${icsStamp(now)}`, `DTSTART:${icsStamp(at)}`,
    `SUMMARY:${ti}`, ...(o.place.trim() ? [`LOCATION:${icsEsc(o.place.trim())}`] : []), ...(o.note.trim() ? [`DESCRIPTION:${icsEsc(o.note.trim())}`] : []),
    ...icsAlarms(p.day, sMin, now).flatMap((x) => ["BEGIN:VALARM", `TRIGGER:${x}`, "ACTION:DISPLAY", `DESCRIPTION:${ti}`, "END:VALARM"]),
    "END:VEVENT", "END:VCALENDAR",
  ].map(icsFold).join("\r\n") + "\r\n";
}
/** A lesson's calendar file on this site (app/api/account/learn-track): the sign-up's own by its link, or the signed-in
 *  account's lesson at that moment. */
export const lessonIcsHref = (of: { track: string } | { at: string }, lang: string): string =>
  `/api/account/learn-track?ics=${"track" in of ? of.track : `mine&at=${encodeURIComponent(of.at)}`}&lang=${/^[a-z]{2}$/.test(lang) ? lang : "en"}`;
