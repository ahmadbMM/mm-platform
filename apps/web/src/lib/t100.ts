// The Saudi Arabia T100 race registration (the booking app, 2026-12-09): the T100 Triathlon World Tour's Jeddah race,
// 23-24 April 2027 (a week on from 16-17 April; the user, 2026-12-24: "now it's on 23 april 24 april").
// ride_kind 't100r', event_kind 'community', session id '<date>-t1', open_to_all false with no
// required tag, so the sessions read gives it to everyone. The KAUST Triathlon's sibling (lib/ktri.ts): a date inside
// MicroMobility Experiences that every visitor sees; since 2026-12-10 anyone registers with MicroMobility in the booking
// app (the user: "allow everyone to be able to register in the t100 race in the website"; the database's gate lets anyone
// onto a t100r date, t100_member is no longer asked), which asks the race and the bike, then enters and pays for the race
// itself on T100's own registration website with the community's discount code, said to everyone who registers. The
// website has no booking step for it: its date hands over to the booking app, for everyone.
//
// HIDDEN UNTIL STAFF SWITCH IT ON. site_content 't100.on' (an admin's switch in the booking app's Sessions > T100 race;
// false as made). While it is not an explicit true the website shows nothing of this kind to anyone: every sessions read
// drops its rows on the server (lib/rides.ts sessionRows, and loadRides for a copy already kept), so no list, page,
// sitemap, feed, reminder or pop-up can hold one, and My Account leaves out a booking staff made on it
// (app/[locale]/bookings/page.tsx). The switch is read with the site's content (lib/site.ts loadSiteContent, kept a
// minute), never at build time. Its words are the server's (content/t100-words.ts), handed on only with a date or a
// booking the page shows.
//
// Six races, names and distances only: T100 has published no start times or fees. No relay team codes, no visitor, no
// wallet pass. Its look is T100's own colours (navy, aqua, cyan) with the name in the site's own type and a row of fine
// aqua lines along the foot, with T100's own logo (the file the user gave, lib/t100-logo.ts) and Archivo standing in for
// T100's licensed typeface. Plain logic, so it can be tested.

/** Where the race itself is entered and paid (the booking app's T1_REG_URL, word for word). */
export const T100_REG_URL = "https://in.registrations.protriathletes.org/saudi-arabia-t100-2027";
/** The community's discount code on T100's registration (the booking app's T1_CODE). */
export const T100_CODE = "MICROMOBILITY15";
/** Where it is when staff named no place: T100 has not announced the venue (the booking app's t1WhereV). */
export const T100_VENUE = "Jeddah";
/** The switch's key in site_content. */
export const T100_ON_KEY = "t100.on";

/** A T100 race date, by the session's kind. */
export const isT100 = (s: { kind?: string | null } | null | undefined): boolean => s?.kind === "t100r";

const T100_ID = /^\d{4}-\d\d-\d\d-t1(?:-|$)/;
/** A T100 race date by its id ('<date>-t1'), for a row read without its kind and a booking whose session did not load. */
export const isT100Id = (sessionId: unknown): boolean => typeof sessionId === "string" && T100_ID.test(sessionId);

/** A sessions row (as the database gives it) of this kind: by ride_kind, else by its id. */
export const isT100Row = (r: unknown): boolean =>
  !!r && typeof r === "object" && ((r as { ride_kind?: unknown }).ride_kind === "t100r" || isT100Id((r as { id?: unknown }).id));

/** Whether staff have switched the T100 race on: an explicit true in the site's content, anything else (unset, false, a
 *  content that could not be read) is off. */
export const t100On = (content: Record<string, unknown> | null | undefined): boolean => content?.[T100_ON_KEY] === true;

/** The races (queue_entries.tri_race; the booking app's T1_RACES) and which distances each says: a relay team swims,
 *  rides and runs its race's. */
export const T100_RACES = ["t100", "t100_relay", "sprint", "sprint_relay", "run5k", "run1k"] as const;
export type T100Race = (typeof T100_RACES)[number];
export type T100Dist = "t100" | "sprint" | "run5k" | "run1k";
export const t100RaceOf = (v: unknown): T100Race | null => (typeof v === "string" && (T100_RACES as readonly string[]).includes(v) ? (v as T100Race) : null);
/** Whether a race is a relay team's (the booking app's _t1Rel): its teammates group by a team code, as the KAUST Triathlon's. */
export const isT100Relay = (k: unknown): boolean => k === "t100_relay" || k === "sprint_relay";
export const t100DistKey = (k: T100Race): T100Dist => (k === "t100" || k === "t100_relay" ? "t100" : k === "sprint" || k === "sprint_relay" ? "sprint" : k);

/** A booking's race as its ticket says it: the name and the distances, or null for a row with no race of this kind. */
export function t100RaceText(race: unknown, w: { races: Record<T100Race, string>; dist: Record<T100Dist, string> }): { name: string; dist: string } | null {
  const k = t100RaceOf(race);
  return k ? { name: w.races[k], dist: w.dist[t100DistKey(k)] } : null;
}

/** The rows of a sessions read with this kind's left out (isT100Row), for a read made while the switch is off. */
export const withoutT100Rows = <T>(rows: readonly T[]): T[] => rows.filter((r) => !isT100Row(r));
/** The same for sessions and bookings already read: by `kind`, or by the session's id. */
export const withoutT100 = <T extends { kind?: string | null; id?: string | null }>(sessions: readonly T[]): T[] =>
  sessions.filter((s) => s.kind !== "t100r" && !isT100Id(s.id));

// ── The countdown on Home (the booking app's _t1Cd, _t1At, _t1LandOn) ────────────────────────────────────────────────────
/** T100's own page of the race (the booking app's T1_INFO_URL). */
export const T100_INFO_URL = "https://t100triathlon.com/saudi-arabia/participate/";
/** The countdown's own switch, and the moment it counts to, as staff set them (Sessions > T100 race). */
export const T100_CD_KEY = "t100.countdown", T100_AT_KEY = "t100.at";
const T100_AT = "2027-04-23T00:00:00+03:00"; // the first race day, Jeddah time (the booking app's T1_AT)
export type T100HomeData = { at: number; now: number; open: boolean };
/** What Home's card is drawn from, or null: shown while the countdown or the race is switched on, until two days past the
 *  moment it counts to. `open`: registration is on. */
export function t100Home(content: Record<string, unknown> | null | undefined, now: number): T100HomeData | null {
  const open = t100On(content);
  if (!open && content?.[T100_CD_KEY] !== true) return null;
  const v = content?.[T100_AT_KEY], set = typeof v === "string" ? Date.parse(v) : NaN;
  const at = Number.isNaN(set) ? Date.parse(T100_AT) : set;
  return now < at + 2 * 864e5 ? { at, now, open } : null;
}
/** Days, hours, minutes and seconds left, none below zero. */
export function t100Parts(at: number, now: number): [number, number, number, number] {
  const s = Math.max(0, Math.floor((at - now) / 1000));
  return [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
}
