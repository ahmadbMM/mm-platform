// The Saudi Arabia T100 race registration (the booking app, 2026-12-09): the T100 Triathlon World Tour's Jeddah race,
// 23-24 April 2027 (a week on from 16-17 April; the user, 2026-12-24: "now it's on 23 april 24 april").
// ride_kind 't100r', event_kind 'community', session id '<date>-t1', open_to_all false with no
// required tag, so the sessions read gives it to everyone. The KAUST Triathlon's sibling (lib/ktri.ts): a date inside
// MicroMobility Experiences that every visitor sees; since 2026-12-10 anyone registers with MicroMobility in the booking
// app (the user: "allow everyone to be able to register in the t100 race in the website"; the database's gate lets anyone
// onto a t100r date, t100_member is no longer asked), which asks the race and the bike, then enters and pays for the race
// itself on T100's own registration website with the community's discount code, said to everyone who registers. Since
// 2026-12-30 the website books it too, with the same step (components/xp/XpT100.tsx, the rules at the foot of this file).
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
/** What the countdown shows: days and hours until the last day, then hours and minutes, none below zero. Never seconds (the
 *  owner's pick 77, 2026-12-30: a box that moved all the time, unasked). */
export function t100Parts(at: number, now: number): { u: "d" | "h" | "m"; n: number }[] {
  const m = Math.max(0, Math.floor((at - now) / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? [{ u: "d", n: d }, { u: "h", n: h }] : [{ u: "h", n: h }, { u: "m", n: m % 60 }];
}
/** What the slim row on Home says of the time left: the days, as the countdown counts them; on the last one the day's word
 *  (Riyadh's own days), and "now" once the moment has come. */
export function t100Days(at: number, now: number): number | "tomorrow" | "today" | "now" {
  if (now >= at) return "now";
  const d = Math.floor((at - now) / 864e5), day = (ms: number) => Math.floor((ms + 3 * 3600e3) / 864e5);
  return d || (day(at) > day(now) ? "tomorrow" : "today");
}

// ── The bike, asked later on the ticket (card 61; rentals migration 20261227230000, the booking app's _t1BikeOpen) ───────
/** Whether the bike prices are out: an admin's switch. Off, unset and unread are the same: the prices come later. */
export const T100_BIKES_KEY = "t100.bikes", T100_PRICES_KEY = "t100.prices", T100_TRAIN_KEY = "t100.train";
export const t100BikesOut = (content: Record<string, unknown> | null | undefined): boolean => content?.[T100_BIKES_KEY] === true;
/** The types a T100 rider may ask of us, in the booking app's order, each with its price: the race's own (t100.prices), else
 *  the type's usual fare, else none said. */
export const T100_BIKE_TYPES = ["Road", "Hybrid", "Mountain", "Kids", "Road Carbon"] as const;
export function t100BikePrice(content: Record<string, unknown> | null | undefined, type: string, fares: Record<string, number>): number | null {
  const o = content?.[T100_PRICES_KEY], raw = o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>)[type] : null;
  const v = raw === null || raw === undefined || raw === "" ? NaN : Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : fares[type] ?? null;
}
/** What a T100 row says of the bike: ours with its type, ours with none chosen yet ('Any'), their own, or none. */
export const t100Bike = (type: string | null | undefined): "rent" | "any" | "own" | null =>
  !type || type === "None" ? null : type === "Any" ? "any" : type === "Own" ? "own" : "rent";
/** Whether the race has a bike leg for this rider: a relay racer on the bike leg, or with no legs picked yet. */
export const t100Cycles = (race: unknown, legs: readonly string[] | null | undefined): boolean => {
  const k = t100RaceOf(race);
  return k === "t100" || k === "sprint" || (isT100Relay(k) && (!legs?.length || legs.includes("bike")));
};
/** Whether the ticket offers to choose or change the bike: the prices are out, the place waits, and no bike is handed over.
 *  The database asks the same again (customer_t100_bike). */
export const t100BikeOpen = (r: { type?: string | null; status: string; bikeId?: string | null; t1Race?: unknown; triLegs?: readonly string[] | null }, out: boolean): boolean =>
  out && !!t100Bike(r.type) && (r.status === "waiting" || r.status === "waitlist") && !r.bikeId && t100Cycles(r.t1Race, r.triLegs);
/** What the ticket asks to save, or null for anything the database would refuse outright. */
export function t100BikeAsk(b: unknown): { entryId: string; type: string; height: number | null } | null {
  const { entryId, type, height } = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
  if (typeof entryId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(entryId)) return null;
  if (type === "Own") return { entryId, type, height: null };
  if (typeof type !== "string" || !(T100_BIKE_TYPES as readonly string[]).includes(type)) return null;
  return Number.isInteger(height) && (height as number) >= 100 && (height as number) <= 250 ? { entryId, type, height: height as number } : null;
}

// ── A registered rider's card on Home (the booking app's _t1Mine, _t1TrNext) ─────────────────────────────────────────────
/** The race's first day: nobody trains for it after. */
export const T100_DAY = "2027-04-23";
const T100_TRAIN = ["swim", "jcc", "saturday"];
/** The kinds of session staff count as training (t100.train), or the three it is made with. */
export const t100Train = (content: Record<string, unknown> | null | undefined): string[] => {
  const v = content?.[T100_TRAIN_KEY];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : T100_TRAIN;
};
type TrainDate = { kind: string; date: string; held?: string; bookable: boolean; status: string; members: boolean; gender?: string; out?: string; byCode?: true };
/** The next date a rider may book of those kinds, soonest first: open with places, before the race, one they hold nothing on
 *  and one their membership and the pool's own rule let them take (a women's or a men's date never to an account with no
 *  gender on file, which the database refuses). Never the Friday Ride, whose tag is not read here, nor a ride taken by code. */
export const t100Next = <T extends TrainDate>(dates: readonly T[], kinds: readonly string[], v: { member: boolean; gender: string | null }): T | null =>
  dates.find((s) => kinds.includes(s.kind) && s.kind !== "fri" && s.date < T100_DAY && !s.held && s.bookable && (s.status === "open" || s.status === "few")
    && !s.out && !s.byCode && (v.member || !s.members) && (s.gender !== "male" && s.gender !== "female" ? true : s.gender === v.gender)) ?? null;
/** A registered rider's part of the card: their race, and the next date to train at in the page's words. */
export type T100Mine = { train: { href: string; name: string; when: string } | null };

// ── Registering here: the race step (the booking app's _t1Short: _ktPanelHtml, _ktStepErr, _ktBikeOf) ────────────────────
/** Whether a bike of ours is needed: yes ("rent"), the rider's own, or on a relay a teammate's leg ("mate"). The type and
 *  the height wait for the prices, on the ticket. */
export type T100Need = "rent" | "own" | "mate";
export type T100Form = { race: T100Race | null; bike: T100Need | null; must: boolean };
export const T100_EMPTY: T100Form = { race: null, bike: null, must: false };
/** The answers to the bike's question for a race: none for a run, and a teammate's leg on a relay alone. */
export const t100Needs = (race: T100Race | null): readonly T100Need[] =>
  !race || race === "run5k" || race === "run1k" ? [] : isT100Relay(race) ? ["rent", "own", "mate"] : ["rent", "own"];
/** The race picked, with a bike's answer the new race does not have taken back (_ktPick). */
export const t100Pick = (f: T100Form, race: T100Race): T100Form => ({ ...f, race, bike: f.bike && t100Needs(race).includes(f.bike) ? f.bike : null });
/** The first thing missing, in the booking app's order, or null: the race, the bike where the race has one, and the tick
 *  that they will register and pay on T100's own website. */
export function t100Missing(f: T100Form): "race" | "bike" | "must" | null {
  if (!f.race) return "race";
  const needs = t100Needs(f.race);
  if (needs.length && !(f.bike && needs.includes(f.bike))) return "bike";
  return f.must ? null : "must";
}
/** What the booking's row carries for the bike: 'Any' is one of ours with its type still to choose (20261227230000). */
export const t100TypeOf = (f: T100Form): "Any" | "Own" | "None" =>
  !f.bike || f.bike === "mate" || !t100Needs(f.race).includes(f.bike) ? "None" : f.bike === "rent" ? "Any" : "Own";
/** The request's `kind.t100`, cleaned: anything malformed reads as not answered. */
export function readT100(v: unknown): T100Form | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  return { race: t100RaceOf(o.race), bike: o.bike === "rent" || o.bike === "own" || o.bike === "mate" ? o.bike : null, must: o.must === true };
}
