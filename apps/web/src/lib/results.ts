import { intlOf } from "../i18n/locales";
import { toAsciiDigits } from "./digits";

// Race results (the user, 2026-12-01: "Add a feature to share race/competition results Like announce race arabia or
// victory lap results or masafat maybe as an announcement when they enter the website or login and they can find it in
// other places too"; the booking app's rider-results.js, rentals migration 20261201130000). Staff post a race's results
// in the staff app (People > Results): the event, a title and a text in English (Arabic optional), the event's date, a
// photo or poster, the organiser's full results link and a list of places with FULL names (the owner's pick). On this
// site:
//   - micromobility.sa/results, every post a visitor may read, newest first (results_list), and /results?id=7 one post
//     (result_get, which marks it seen for a signed-in account). A members-only post reaches Community members only;
//   - the pop-up (components/account/ResultsPopupLoader.tsx): a signed-in rider's newest post from the last 14 days that
//     the account has not seen, in the app or here (results_popup), once, marked seen the moment it shows (result_seen).
// A post may carry the race's whole results (the user, 2026-12-06, KAUST Triathlon: "extract all results and show them in
// our website even detailed results ... show original links for people ... allow people to search by name and by bib
// number"; rentals migration 20261206210000): every finisher of every contest, with the swim, bike and run splits, the
// places and the organiser's own page per contest. Such a post is "detailed" on its card, and /results?id=N draws it as
// the results board (components/results/ResultsBoard.tsx) with the search, the contests, the filters, the podium and each
// finisher's splits. Full names are shown there (the 2026-12-01 exception to "members see nobody").
// This file is the plain logic, the same on the server and in the browser, so it can be tested.

export const RESULTS_PATH = "/results";
/** A post's own address on this site (the booking app may link it). */
export const resultHref = (id: number) => `${RESULTS_PATH}?id=${id}`;

/** One place in a post's list: place, name, category, time (each as staff wrote it, "" when none). */
export type Standing = { p: string; n: string; c: string; t: string };
export type StandingCol = keyof Standing;
/** A post as the list shows it (results_list's card). */
export type ResultCard = {
  id: number; event: string; eventAr: string; title: string; titleAr: string;
  /** YYYY-MM-DD, or null when staff gave none */
  date: string | null;
  /** the organiser's full results: an https address, or null */
  link: string | null;
  photo: boolean; membersOnly: boolean; publishedAt: string | null;
  /** the post carries the race's whole results (its board) */
  detailed: boolean;
  /** the signed-in account ran in it: a linked or claimed row (results_list's `mine`, rentals 20261208160000) */
  ran: boolean;
  /** the Results rework (rentals 20261210220000): the race's sport (null: none said), its organiser and city in English
   *  and Arabic ("" when none), and a small picture for its row (a data: URL; null when none) */
  sport: Sport | null; organiser: string; organiserAr: string; city: string; cityAr: string; thumb: string | null;
  /** a favourite of the account's (results_list's `fav`); null when the database does not say (before that migration,
   *  or the pop-up's card): no star is drawn then. result_get's item says it too */
  fav: boolean | null;
  /** the database has the rework (its card names a `sport`, even an empty one): the menus, the finishers' search and a big
   *  race's further filters are drawn only then */
  rework: boolean;
};
/** The sports a race is filed under (race_results.sport's check). */
export const SPORTS = ["triathlon", "duathlon", "aquathlon", "running", "cycling", "swimming", "fitness", "other"] as const;
export type Sport = (typeof SPORTS)[number];
const sportOf = (v: unknown): Sport | null => (SPORTS as readonly string[]).includes(S(v).toLowerCase()) ? (S(v).toLowerCase() as Sport) : null;
/** A whole post (result_get, results_popup's item): the card with its text, its places and its photo, and the race's whole
 *  results when it has them (result_get's item only; null for a post without). */
export type ResultPost = ResultCard & {
  body: string; bodyAr: string; standings: Standing[]; photoUrl: string | null; detail: RaceDetail | null;
  /** the signed-in viewer's own rows on it (result_get's `mine`, rentals 20261207003000); null when the database does not
   *  answer one (before that migration, or the pop-up's item) */
  mine: ResultLink[] | null;
};
export type ResultRefusal = "gone" | "members" | "signin" | "generic";

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const S = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const cell = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "").slice(0, 120);
/** A whole number from JSON (a bigint may come as a string). */
const int = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,15}$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
/** A post id as an address carries it (?id=7); null for anything else. */
export function resultIdParam(v: unknown): number | null {
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" && /^\d{1,12}$/.test(s) ? int(s) : null;
}
/** Only an https address is ever a link. */
export const safeLink = (v: unknown): string | null => {
  const s = S(v);
  if (!/^https:\/\/[^\s"'<>]+$/i.test(s)) return null;
  try { return new URL(s).protocol === "https:" ? s : null; } catch { return null; }
};
/** Only a JPEG, PNG or WebP picture as a data: URL is ever drawn. */
export const safePhoto = (v: unknown): string | null => (typeof v === "string" && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null);

export function readCard(v: unknown): ResultCard | null {
  if (!isObj(v)) return null;
  const id = int(v.id);
  const title = S(v.title), titleAr = S(v.title_ar);
  if (id === null || (!title && !titleAr)) return null;
  const d = S(v.date).slice(0, 10);
  return {
    id, event: S(v.event), eventAr: S(v.event_ar), title, titleAr,
    date: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null,
    link: safeLink(v.link), photo: v.photo === true, membersOnly: v.members_only === true,
    publishedAt: S(v.published_at) || null,
    detailed: v.detailed === true,
    ran: v.mine === true,
    sport: sportOf(v.sport), organiser: cell(v.organiser).slice(0, 80), organiserAr: cell(v.organiser_ar).slice(0, 80),
    city: cell(v.city).slice(0, 60), cityAr: cell(v.city_ar).slice(0, 60),
    thumb: typeof v.thumb === "string" && v.thumb.length <= 8000 ? safePhoto(v.thumb) : null,
    fav: typeof v.fav === "boolean" ? v.fav : null,
    rework: "sport" in v,
  };
}

export function readStandings(v: unknown): Standing[] {
  return (Array.isArray(v) ? v : [])
    .filter(isObj)
    .map((r) => ({ p: cell(r.p), n: cell(r.n), c: cell(r.c), t: cell(r.t) }))
    .filter((r) => r.p || r.n);
}

export function readPost(v: unknown): ResultPost | null {
  const c = readCard(v);
  if (!c || !isObj(v)) return null;
  const photoUrl = safePhoto(v.photo_url);
  const detail = readDetail(v.detail);
  return { ...c, photo: !!photoUrl, body: S(v.body), bodyAr: S(v.body_ar), standings: readStandings(v.standings), photoUrl, detail, detailed: c.detailed || !!detail, mine: readMine(v.mine) };
}

/** results_list's answer: the cards, or null when it is not {ok: true}. */
export function readList(raw: unknown): ResultCard[] | null {
  if (!isObj(raw) || raw.ok !== true) return null;
  return (Array.isArray(raw.items) ? raw.items : []).map(readCard).filter((x): x is ResultCard => x !== null);
}

/** Races' search (Results > Races): the posts whose title or event, in either language, hold every word typed (letters
 *  folded as the board's search folds them); every post for an empty search. */
export function filterPosts<C extends Pick<ResultCard, "title" | "titleAr" | "event" | "eventAr"> & Partial<Pick<ResultCard, "organiser" | "organiserAr" | "city" | "cityAr" | "sport">>>(list: C[], q: string, sportNames: Partial<Record<Sport, string>> = {}): C[] {
  const want = fold(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!want.length) return list;
  // since the rework (2026-12-10) also the organiser, the city and the sport, in both languages (sportNames: each
  // sport's names as the page says them)
  return list.filter((c) => {
    const hay = fold([c.title, c.titleAr, c.event, c.eventAr, c.organiser, c.organiserAr, c.city, c.cityAr, c.sport, c.sport && sportNames[c.sport]].filter(Boolean).join(" "));
    return want.every((w) => hay.includes(w));
  });
}

/** Why a read was refused, in the words the page knows. */
export function refusalOf(raw: unknown): ResultRefusal {
  const e = isObj(raw) ? raw.error : null;
  return e === "gone" || e === "members" || e === "signin" ? e : "generic";
}

/** result_get's answer: the post, or why there is none. */
export function readGet(raw: unknown): { post: ResultPost } | { error: ResultRefusal } {
  if (isObj(raw) && raw.ok === true) {
    const post = readPost(raw.item);
    return post ? { post } : { error: "gone" };
  }
  return { error: refusalOf(raw) };
}

/** results_popup's answer: the post to pop up (null: none due), or null for anything but {ok: true}. */
export function readPopup(raw: unknown): { item: ResultPost | null; linked: MyResult | null } | null {
  if (!isObj(raw) || raw.ok !== true) return null;
  return { item: readPost(raw.item), linked: readMyResult(raw.linked) };
}

/** A post's own text in the page's language: the Arabic when the page is Arabic and staff wrote it, else the English
 *  (an Arabic-only text for every page rather than nothing). */
export function pick(locale: string, en: string, ar: string): string {
  return (locale === "ar" && ar) || en || ar;
}
export const titleOf = (c: Pick<ResultCard, "title" | "titleAr">, locale: string) => pick(locale, c.title, c.titleAr);
export const eventOf = (c: Pick<ResultCard, "event" | "eventAr">, locale: string) => pick(locale, c.event, c.eventAr);
export const bodyOf = (c: Pick<ResultPost, "body" | "bodyAr">, locale: string) => pick(locale, c.body, c.bodyAr);

/** The columns a post's list has: only the ones some place fills, in the order place, name, category, time. */
export function standingCols(rows: Standing[]): StandingCol[] {
  return (["p", "n", "c", "t"] as const).filter((k) => rows.some((r) => r[k]));
}

/** "26 Nov 2026": the event's day in the page's language, Latin digits (the locale's Intl tag carries them). */
export function resultDate(iso: string | null, locale: string): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}
/** A moment (a timestamptz, '2026-12-08T22:30:00+00:00') as its day in Riyadh, YYYY-MM-DD; null when it does not read. */
function riyadhDayOf(iso: string | null): string | null {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? new Date(ms + 3 * 3600_000).toISOString().slice(0, 10) : null;
}
/** The line under a title: the event and its date ("Race Arabia · 26 Nov 2026"); the publishing day when there is no event date. */
export function metaLine(c: ResultCard, locale: string): string {
  return [eventOf(c, locale), resultDate(c.date ?? riyadhDayOf(c.publishedAt), locale)].filter(Boolean).join(" · ");
}

/** result_seen's argument from what a page posts ({id}); null when it is not a post id. */
export function seenId(b: unknown): number | null {
  return isObj(b) ? int(b.id) : null;
}

// ---- The race's whole results: the board (components/results/ResultsBoard.tsx) ----
// result_get's item.detail, as the database keeps it (rentals migration 20261206210000):
//   {v: 1, source: "raceresult", contests: [{k, name, name_ar, team, link, legs, cert}], rows: [{id, x, k, b, n, ag, g, r, gr,
//   ar, t, legs}]}
// Groups and doubles (2026-12-07, Victory Lap's results, rentals migration 20261207200000; the booking app's _rsbRead): a
// contest may name its group (grp, grp_ar: the race, "Women's Singles") and its short name inside it (tab, tab_ar: the
// division, "Sprint Open · 4 km"): when every contest has a group and there are two or more, the groups are pills over the
// tabs (raceGroups). A contest with pair is a doubles race: a row per athlete, the two partners sharing the place and the
// time, each row naming its partner (w) and the team (tm); such a contest counts teams, and a team stands on each step of
// the podium. A row with no place and no time (DNF, DSQ in t) is listed last and is not a finisher.
// A contest's legs: the race's order of its legs (["swim", "bike", "run"]); cert: the organiser's certificate address with
// {x} for a row's x, the organiser's own id of the finisher (id: the row's own stable id). A contest's d / d_ar / book are
// the booking app's and are not read here.
// k: the contest; b: the bib; n: the full name (or the team's); ag: the age group ("" for a team); g: "F", "M" or "";
// r: the place in the contest; gr: among the same gender (none for a team); ar: in the age group (a team's is r); t: the
// finish time; legs: {swim: [time, pace or speed, place on the leg, age-group place on the leg], bike: [...], run: [...]}
// - whatever legs a race has, in their order, the transitions inside them. Every field is read as the rest of this file
// reads the database: anything it cannot use is left out.
// A run's own details (the user, 2026-12-07, on the Def'e 5K: "extract all possible results and details and info you can";
// the booking app's rider-results.js, rentals migration 20261207210000), each optional: a row's ct (the chip time; t is
// then the gun time the organiser ranks by), p (the pace as the organiser words it, "3:13 min/km"), nat (the country's two
// letters) and an (how many are in the row's age group, for a race that names no groups: ag is "" and ar is set); a
// contest's at is the gun's time of day ("19:15:00"), from which a row's start and finish on the clock are worked out.
// A race ranked by its chip time (2026-12-07, Masafat's 10K-JED): a row's gt is the gun time (t is then the chip time);
// the legs s1..s8 are a run's timing sections ("Split 1" ...), in the contest's own order.
// A lap race (2026-12-08, a cycling criterium: the 3rd Open cycling race at Jeddah Corniche Circuit; the booking app's
// rider-results.js, rentals migration 20261208210000), each optional: a row's lc (the laps it rode; a lapped rider is a DNF
// in t, with no place, and lc the laps done) and a contest's lc (the race's laps). lp is not these: another field, a leg's
// lap times. They add a Laps column, "5 of 7" in an opened row, and a lapped rider listed after one with more laps. Times
// may carry hundredths ("59:07.55", decided by them): read, sorted, and the gaps and averages said to the hundredth (".hh"
// only when it is not ".00", so a race in whole seconds reads as before).

/** One contest of a race (Individual Olympic, Team Sprint ...): its name in English and Arabic, and the organiser's page. */
export type RaceContest = {
  k: string; name: string; nameAr: string; team: boolean; link: string | null;
  /** the race's order of its legs, as the contest names it ([] when it names none: LEG_ORDER then) */
  legs: string[];
  /** the organiser's certificate address, with {x} for a finisher's x; null when it has none */
  cert: string | null;
  /** the distance, as staff name it for personal bests ("Olympic"), in English and Arabic ("" when none) */
  d: string; dAr: string;
  /** its group (the race) and its short name inside the group (the division), in English and Arabic ("" when none) */
  grp: string; grpAr: string; tab: string; tabAr: string;
  /** a doubles race: a row per athlete, partners sharing the place and the time (never with team) */
  pair: boolean;
  /** the gun's time of day, "19:15:00" or "19:15" ("" when none) */
  at: string;
  /** a lap race's laps (7); null when none */
  lc: number | null;
  /** a leg's lap length in metres ({run: 320}; the booking app's lpm, 2026-12-08); {} when none */
  lpm: Record<string, number>;
};
/** One finisher's leg: its time (and in seconds), its pace or speed as the organiser gives it, and the places on it. */
/** cum: the time at the end of the leg (a run's timing mat: the race's clock there), "" when the organiser gives none. */
export type RaceLeg = { k: string; time: string; secs: number | null; pace: string; place: number | null; agPlace: number | null; cum: string };
export type RaceGender = "F" | "M" | "";
/** One finisher (or team) of a contest; i is the row's own number in the post, its key on the page. */
export type RaceRow = {
  i: number; id: string; x: string; k: string; b: string; n: string; ag: string; g: RaceGender;
  r: number | null; gr: number | null; ar: number | null; t: string; secs: number | null; legs: RaceLeg[];
  /** in a doubles race: the partner's name and the team's label ("Team 43"); "" elsewhere */
  w: string; tm: string;
  /** the gun time of a race ranked by its chip time (t is then the chip time); "" when none */
  gt: string;
  /** a run's chip time (and in seconds); "" when the race gives none. With one, t is the gun time */
  ct: string; ctSecs: number | null;
  /** the pace as the organiser words it ("3:13 min/km"), "" when none */
  p: string;
  /** the country's two letters, upper case ("SA"), (countryCode: never IL); "" when none */
  nat: string;
  /** how many are in the row's age group, as the organiser counts them (a race that names no groups); null when none */
  an: number | null;
  /** in a lap race, the laps the row rode (a lapped rider's laps done); null when none */
  lc: number | null;
  /** a leg's laps, each lap's time ({run: ["01:07", "01:11"]}; the booking app's lp, 2026-12-08); {} when none */
  lp: Record<string, string[]>;
  /** the club the row rode or ran for, as the organiser names it; "" when none (the team or club filter, 2026-12-10) */
  cl: string;
  /** a big run's own (2026-12-08, the Riyadh Marathon): the speed as the organiser words it ("17.3 km/h"), the first and
   *  second half's times, and the time of day at the start and the finish ("06:25:43"); "" each when none */
  sp: string; h1: string; h2: string; st: string; ft: string;
};
/** A post's whole results. A big race (big; rentals 20261208230000, the Riyadh Marathon's 29,002 finishers) keeps its rows
 *  in the database: `rows` then holds only the viewer's own linked rows, `stats` each contest in numbers as the database
 *  counted them, and the board reads the rest a page at a time (result_rows; /api/account/results/rows). */
export type RaceDetail = { contests: RaceContest[]; rows: RaceRow[]; big?: boolean; stats?: Record<string, ContestStats> };

const KEY = /^[a-z0-9][a-z0-9_-]{0,23}$/i;
/** A leg's key: a contest's key, or a kilometre mark with its decimal point ("km21.1"). */
const LEG_KEY = /^[a-z0-9][a-z0-9_.-]{0,23}$/i;
/** The most legs a row is read with (a marathon's timing mats). */
const MAX_LEGS = 16;
const txt = (v: unknown, max: number) => cell(v).slice(0, max);
/** A place (1, 2 ...): a whole number above 0, or null. */
const placeOf = (v: unknown): number | null => { const n = int(v); return n !== null && n < 100000 ? n : null; };

/** A race time's seconds: "1:58:16", "23:18", "0:59", with or without tenths or hundredths (kept: "59:07.55" is
 *  3547.55); null for anything else. */
export function timeSecs(v: unknown): number | null {
  const m = /^(?:(\d{1,3}):)?([0-5]?\d):([0-5]\d)(?:[.,](\d+))?$/.exec(S(v));
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number(`0.${m[4]}`) : 0) : null;
}

/** A finisher's country as the organiser lists it: two Latin letters, in capitals; "" for anything else (and for IL, which
 *  is never shown: the owner's rule). */
export function countryCode(v: unknown): string {
  const c = S(v).toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== "IL" ? c : "";
}
/** A country's name in the page's language ("SA" is "Saudi Arabia"); the code itself where it cannot be said. */
export function countryName(code: string, locale: string): string {
  try { return new Intl.DisplayNames([intlOf(locale)], { type: "region" }).of(code) || code; } catch { return code; }
}
/** A run's timing section among the legs: s1..s8 give 1..8 ("Split 1"); 0 for any other leg. */
export const splitNo = (k: string): number => (/^s[1-8]$/.test(k) ? Number(k.slice(1)) : 0);
/** A kilometre mark among the legs (a run's timing mat): "km3.4", "km21.1", "km10" give "3.4", "21.1", "10"; "" for any
 *  other leg. Such a leg's place is the race's place at that point, so it is never the strongest leg. */
export const kmMark = (k: string): string => (/^km\d+(\.\d+)?$/.test(k) ? k.slice(2) : "");

/** The order a race's legs are drawn in; a leg of another name follows them, as it came. */
export const LEG_ORDER = ["swim", "t1", "bike", "t2", "run"];
function readLegs(v: unknown, order: string[] = []): RaceLeg[] {
  if (!isObj(v)) return [];
  const out: RaceLeg[] = [];
  for (const [k, a] of Object.entries(v)) {
    if (out.length >= MAX_LEGS || !LEG_KEY.test(k) || !Array.isArray(a)) continue;
    const time = txt(a[0], 16);
    if (!time) continue;
    out.push({ k: k.toLowerCase(), time, secs: timeSecs(time), pace: txt(a[1], 24), place: placeOf(a[2]), agPlace: placeOf(a[3]), cum: txt(a[4], 20) });
  }
  // The database hands an object's keys back in its own order (run, bike, swim): a race's order is put back here - the
  // contest's own when it names one, else LEG_ORDER, and any other leg after them as it came.
  const at = (k: string) => legAt(order, k);
  return out.map((l, i) => ({ l, i })).sort((x, y) => at(x.l.k) - at(y.l.k) || x.i - y.i).map((x) => x.l);
}

/** Where a leg goes among a contest's legs: the contest's own order first, then LEG_ORDER's, then the rest. */
function legAt(order: string[], k: string): number {
  const i = order.indexOf(k);
  if (i >= 0) return i;
  const j = LEG_ORDER.indexOf(k);
  return 100 + (j < 0 ? LEG_ORDER.length : j);
}

/** A post's whole results, or null when it has none (or none that can be drawn: no contest, no finisher). */
const AT = /^\d{1,2}:\d\d(:\d\d)?$/;
/** One contest as the database keeps it; null when it has no key or no name. */
function readContest(c: unknown): RaceContest | null {
  if (!isObj(c)) return null;
  const k = S(c.k), name = txt(c.name, 80), nameAr = txt(c.name_ar, 80);
  if (!KEY.test(k) || (!name && !nameAr)) return null;
  const legs = (Array.isArray(c.legs) ? c.legs : []).map((x) => S(x).toLowerCase()).filter((x) => LEG_KEY.test(x)).slice(0, MAX_LEGS);
  const cert = safeLink(typeof c.cert === "string" ? c.cert.slice(0, 500) : null);
  return { k, name, nameAr, team: c.team === true, link: safeLink(c.link), legs: [...new Set(legs)], cert: cert && cert.includes("{x}") ? cert : null,
    d: txt(c.d, 60), dAr: txt(c.d_ar, 60),
    grp: txt(c.grp, 80), grpAr: txt(c.grp_ar, 80), tab: txt(c.tab, 80), tabAr: txt(c.tab_ar, 80), pair: c.pair === true && c.team !== true,
    at: AT.test(S(c.at)) ? S(c.at) : "", lc: placeOf(c.lc), lpm: readLapLengths(c.lpm) };
}
/** A contest's lap lengths ({leg: metres}): whole metres from 10 to 100,000, at most 8 legs. */
function readLapLengths(v: unknown): Record<string, number> {
  const o: Record<string, number> = {};
  if (!isObj(v)) return o;
  for (const k of Object.keys(v).slice(0, 8)) {
    const m = Number(v[k]);
    if (KEY.test(k) && typeof v[k] === "number" && Number.isFinite(m) && m >= 10 && m <= 100000) o[k.toLowerCase()] = Math.round(m);
  }
  return o;
}
/** A row's laps ({leg: [lap time, ...]}): at most 8 legs of 30 laps, a leg kept when one of its laps is a time. */
function readLaps(v: unknown): Record<string, string[]> {
  const o: Record<string, string[]> = {};
  if (!isObj(v)) return o;
  for (const k of Object.keys(v).slice(0, 8)) {
    const a = v[k];
    if (!KEY.test(k) || !Array.isArray(a)) continue;
    const laps = a.slice(0, 30).map((t) => txt(t, 20));
    if (laps.some((t) => timeSecs(t) !== null)) o[k.toLowerCase()] = laps;
  }
  return o;
}
/** One finisher as the database keeps it, in its contest (i: its number in the post); null without a name. */
function readRow(r: unknown, c: RaceContest, i: number): RaceRow | null {
  if (!isObj(r)) return null;
  const n = txt(r.n, 120);
  if (!n) return null;
  const g = S(r.g).toUpperCase();
  const t = txt(r.t, 16), ct = txt(r.ct, 20);
  return {
    i, id: txt(r.id, 40), x: txt(r.x, 40), k: c.k, b: txt(r.b, 12), n, ag: txt(r.ag, 24), g: g === "F" || g === "M" ? g : "",
    r: placeOf(r.r), gr: placeOf(r.gr), ar: placeOf(r.ar), t, secs: timeSecs(t), legs: readLegs(r.legs, c.legs),
    // the partner and the team: a doubles race (pair), or pairs timed and placed one by one (Hybrid One Bahar)
    w: c.team ? "" : txt(r.w, 120), tm: c.team ? "" : txt(r.tm, 40), cl: txt(r.cl, 60),
    gt: txt(r.gt, 20),
    ct, ctSecs: timeSecs(ct), p: txt(r.p, 30), nat: countryCode(r.nat), an: placeOf(r.an), lc: placeOf(r.lc), lp: readLaps(r.lp),
    sp: txt(r.sp, 20), h1: txt(r.h1, 20), h2: txt(r.h2, 20), st: AT.test(S(r.st)) ? S(r.st) : "", ft: AT.test(S(r.ft)) ? S(r.ft) : "",
  };
}

export function readDetail(v: unknown): RaceDetail | null {
  if (!isObj(v) || !Array.isArray(v.contests) || !Array.isArray(v.rows)) return null;
  const contests: RaceContest[] = [];
  for (const x of v.contests) {
    if (contests.length >= 20) break;
    const c = readContest(x);
    if (c && !contests.some((y) => y.k === c.k)) contests.push(c);
  }
  const rows: RaceRow[] = [];
  for (const r of v.rows) {
    if (rows.length >= 5000) break;
    const c = isObj(r) ? contests.find((x) => x.k === S(r.k)) : undefined;
    const row = c ? readRow(r, c, rows.length) : null;
    if (row) rows.push(row);
  }
  // a big race: its rows are in the database (only the viewer's own are here), its numbers come counted
  if (typeof v.big === "number") return contests.length ? { contests, rows, big: true, stats: readBigStats(v.stats, contests) } : null;
  const used = contests.filter((c) => rows.some((r) => r.k === c.k));
  return used.length && rows.length ? { contests: used, rows } : null;
}

/** A big race's numbers as the database counted them (detail.stats; the booking app's _rsbBigStats), every value checked:
 *  per contest {n, g: {F, M}, nat: {CODE: n}, ag: {name: {n, win}}, ct, gt, p, b, legKs, legs: {key: {n, avg, t, by}},
 *  win: {t, n}, avg, of, gof: {F, M}}. avg and an age group's win are seconds; a leg's t is its fastest time and by who ran it. IL is never
 *  read. */
export function readBigStats(v: unknown, contests: Pick<RaceContest, "k">[]): Record<string, ContestStats> {
  const o = (x: unknown): Record<string, unknown> => (isObj(x) ? x : {});
  const counts = (m: unknown, max: number) => {
    const out: Record<string, number> = {};
    for (const [k, n] of Object.entries(o(m)).slice(0, max)) { const x = int(n); if (x !== null && txt(k, 30)) out[txt(k, 30)] = x; }
    return out;
  };
  const all: Record<string, ContestStats> = {};
  for (const c of contests) {
    const s = o(o(v)[c.k]);
    const legKs = [...new Set((Array.isArray(s.legKs) ? s.legKs : []).map((k) => S(k).toLowerCase()).filter((k) => LEG_KEY.test(k)))].slice(0, MAX_LEGS);
    const ag: Record<string, number> = {}, agFirst: Record<string, number> = {};
    for (const [k, a] of Object.entries(o(s.ag)).slice(0, 60)) {
      const n = int(o(a).n), name = txt(k, 30), first = int(o(a).win);
      if (n === null || !name) continue;
      ag[name] = n;
      if (first !== null) agFirst[name] = first;
    }
    const legs: Record<string, LegStats> = {};
    for (const k of legKs) {
      const L = o(o(s.legs)[k]), n = int(L.n);
      if (n !== null) legs[k] = { n, best: { name: txt(L.by, 120), time: txt(L.t, 20) }, avg: int(L.avg) ?? 0 };
    }
    const nats: Record<string, number> = {};
    for (const [k, n] of Object.entries(counts(s.nat, 400))) if (countryCode(k)) nats[countryCode(k)] = n;
    const g = counts(s.g, 4), winT = txt(o(s.win).t, 20);
    all[c.k] = {
      n: int(s.n) ?? 0, g: { ...(g.F ? { F: g.F } : {}), ...(g.M ? { M: g.M } : {}) }, ag, agFirst,
      first: timeSecs(winT), win: winT ? { t: winT, n: txt(o(s.win).n, 120) } : null, avg: int(s.avg), legKs, legs,
      nats, ct: s.ct === true, gt: s.gt === true, p: s.p === true, b: s.b === true, lc: false, laps: {}, // a big race is a run: no laps
      of: int(s.of), gof: (({ F, M }) => ({ ...(F ? { F } : {}), ...(M ? { M } : {}) }))(counts(s.gof, 4)),
    };
  }
  return all;
}

/** A contest's name in the page's language. */
export const contestName = (c: Pick<RaceContest, "name" | "nameAr">, locale: string) => pick(locale, c.name, c.nameAr);

/** The groups of a race's contests (Victory Lap: a race, then its divisions), in their order: only when every contest names
 *  its group and there are two or more; [] else (the contests are the tabs, as before). */
export function raceGroups(d: Pick<RaceDetail, "contests">): string[] {
  const out = d.contests.every((c) => c.grp) ? [...new Set(d.contests.map((c) => c.grp))] : [];
  return out.length < 2 ? [] : out;
}
/** A group's name in the page's language (the pill over the tabs). */
export const groupName = (c: Pick<RaceContest, "grp" | "grpAr">, locale: string) => (locale === "ar" && c.grpAr) || c.grp;
/** A contest's tab: in groups its short name (the division), else its name. */
export const contestTab = (c: RaceContest, locale: string, grouped: boolean) => (grouped && ((locale === "ar" && c.tabAr) || c.tab)) || contestName(c, locale);
/** The contest another group opens on: the one with the same short name as the current one, else the group's first. */
export function groupContest(d: Pick<RaceDetail, "contests">, grp: string, cur: Pick<RaceContest, "tab"> | undefined): RaceContest | undefined {
  return d.contests.find((c) => c.grp === grp && !!c.tab && c.tab === cur?.tab) ?? d.contests.find((c) => c.grp === grp);
}

/** Did this row finish? A place or a real time (a DNF or DSQ row has neither). */
export const isFinisher = (r: Pick<RaceRow, "r" | "secs">) => r.r !== null || r.secs !== null;
/** A doubles row's team: its label, else the row alone. */
export const teamKey = (r: Pick<RaceRow, "tm" | "i">) => r.tm || `r${r.i}`;
/** How many teams some doubles rows make (partners count once). */
export const teamCount = (rows: Pick<RaceRow, "tm" | "i">[]) => new Set(rows.map(teamKey)).size;
/** The podium's steps from a view's rows, finishers only: its first three, or in a doubles race sorted by finish its first
 *  three teams, the partners together on a step (and only when three teams stand). */
export function podiumSteps(shown: ShownRow[], asTeams: boolean): ShownRow[][] {
  const ranked = shown.filter((x) => isFinisher(x.row));
  if (!asTeams) return ranked.slice(0, 3).map((x) => [x]);
  const keys = [...new Set(ranked.map((x) => teamKey(x.row)))].slice(0, 3);
  return keys.length < 3 ? [] : keys.map((k) => ranked.filter((x) => teamKey(x.row) === k));
}

/** Text as a search reads it: lower case, no accents, the digits of any keyboard (Arabic, Persian, Hindi, Nepali, Bengali) as Latin ones. */
const plain = (s: string): string => toAsciiDigits(s.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase());
/** `plain`, and Arabic whichever way it is spelled (the booking app's _dkXF, 2026-12-25): the alefs are one letter, a ta
 *  marbuta reads as a ha, an alef maqsura (and a hamza's seat) as a ya, and the tatweel is gone. "احمد" finds "أحمد". */
export function fold(s: string): string {
  return plain(s).replace(/ـ/g, "").replace(/ٱ/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
}
const wordsOf = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Does a finisher answer a search? Every word typed starts a word of the name ("feh mou" finds "Feher Moussa"), or the
 *  search is the bib or its start ("5" finds 5 and 57). */
export function rowMatches(row: Pick<RaceRow, "n" | "b">, q: string): boolean {
  const words = wordsOf(q);
  if (!words.length) return false;
  const bib = fold(row.b);
  if (words.length === 1 && bib && bib.startsWith(words[0])) return true;
  const name = wordsOf(row.n);
  return words.every((w) => name.some((x) => x.startsWith(w)));
}

/** The finishers a search finds, in every contest: the bib typed exactly first, then by contest and place. */
export function searchRows(d: RaceDetail, q: string): RaceRow[] {
  const at = new Map(d.contests.map((c, i) => [c.k, i]));
  const exact = fold(q.trim());
  return d.rows.filter((r) => rowMatches(r, q)).sort((a, b) =>
    Number(fold(b.b) === exact) - Number(fold(a.b) === exact) || (at.get(a.k) ?? 0) - (at.get(b.k) ?? 0) || byPlace(a, b));
}

/** A name as the account and the results are matched: lower case, no accents, the words in any order, dashes as spaces
 *  and other marks dropped ("Al-Zahrani, Sara" and "Sara Al Zahrani" are the same rider). As the database matches them: the Arabic
 *  spelling is not folded here. */
export function nameKey(s: string): string {
  return [...new Set(plain(s).replace(/[\s‐-―-]+/g, " ").replace(/[^\p{L}\s]+/gu, "").split(" ").filter(Boolean))].sort().join(" ");
}
/** The signed-in rider's own rows: the ones whose name has the same words as the account's. */
export function findMine(d: RaceDetail, accountName: string): RaceRow[] {
  const me = nameKey(accountName);
  return me ? d.rows.filter((r) => nameKey(r.n) === me) : [];
}

/** A name as a big race's rows are searched and ordered: marks off, lower case, letters and digits, one space between words
 *  (the database's _rr_fold, the booking app's _rsbFold). */
const fsKeyless = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** The same with its words in order: how a big race finds the rows of the account's name ("Is this you?"; the database's
 *  _rr_fsort, result_rows' fs). "" unless the name has two words or more: one word alone finds too many. */
export function fsKey(name: string): string {
  const words = fsKeyless(name).split(" ").filter(Boolean).sort();
  return words.length > 1 ? words.join(" ") : "";
}

const big = (n: number | null) => n ?? Number.MAX_SAFE_INTEGER;
// the place first; then, without one, the most laps (a lap race's lapped riders) and the time
const byPlace = (a: RaceRow, b: RaceRow) => big(a.r) - big(b.r) || (b.lc ?? 0) - (a.lc ?? 0) || big(a.secs) - big(b.secs) || a.i - b.i;

/** What the board is showing: a contest, the gender, age group and country it is filtered to, what it is sorted by (a
 *  sort key: boardSorts) and which way round ("asc" when none is given). */
export type SortDir = "asc" | "desc";
export type BoardView = { k: string; g: RaceGender; ag: string; sort: string; nat?: string; dir?: SortDir } & BoardMore;
/** The further filters of a race (the rework, 2026-12-10; result_rows' tmin, tmax, pmin, pmax, st, tm): the finish time
 *  and the pace between two numbers of seconds, who finished or did not, and a team or club's words. */
export type BoardMore = { tmin?: number | null; tmax?: number | null; pmin?: number | null; pmax?: number | null; st?: "" | "fin" | "dnf"; tm?: string };
/** A pace's seconds ("3:13 min/km" is 193); null when the row has none. */
export const paceSecs = (row: Pick<RaceRow, "p">): number | null => timeSecs(row.p.split(" ")[0]);
/** How many of the further filters are set, each value counted (a From and a To are two), as the booking app's badge. */
export const moreOn = (v: BoardMore): number =>
  [v.tmin, v.tmax, v.pmin, v.pmax].filter((x) => x != null).length + Number(!!v.st) + Number(!!fold(v.tm ?? "").trim());
/** Does a row pass the further filters? A row without a time (or a pace) never passes a filter on it; a team or club is
 *  found by its words anywhere in either, folded as a search is. */
export function rowPasses(row: Pick<RaceRow, "r" | "secs" | "p" | "tm" | "cl">, v: BoardMore): boolean {
  if (v.tmin != null || v.tmax != null) {
    if (row.secs === null || (v.tmin != null && row.secs < v.tmin) || (v.tmax != null && row.secs > v.tmax)) return false;
  }
  if (v.pmin != null || v.pmax != null) {
    const p = paceSecs(row);
    if (p === null || (v.pmin != null && p < v.pmin) || (v.pmax != null && p > v.pmax)) return false;
  }
  if (v.st && isFinisher(row) !== (v.st === "fin")) return false;
  const tm = fold(v.tm ?? "").trim();
  return !tm || fold(`${row.tm} ${row.cl}`).includes(tm);
}
/** A time as a rider types it into a filter: "1:02:09", "45:00", or minutes alone ("45"); null when it does not read. */
export function clockIn(s: string): number | null {
  const x = fold(s).trim();
  if (/^\d{1,4}$/.test(x)) return Number(x) * 60;
  const n = timeSecs(x);
  return n === null ? null : Math.floor(n);
}
/** Which further filters a contest's data has (data driven: one shows only when the race has it). A small race: its own
 *  rows say. A big race (its rows are in the database): only with the rework there; the finish time and the pace by its
 *  numbers, a team or club when a row read so far names one. A relay (team) contest is never offered the team or club. */
export function moreFilters(rows: RaceRow[], c: Pick<RaceContest, "k" | "team">, st: ContestStats | undefined, big: boolean, rework: boolean): { time: boolean; pace: boolean; st: boolean; tm: boolean } {
  const own = rows.filter((r) => r.k === c.k);
  const tm = !c.team && own.some((r) => !!r.tm || !!r.cl);
  if (big) return { time: rework && st?.avg != null, pace: rework && !!st?.p, st: rework, tm: rework && tm };
  const done = own.filter(isFinisher).length;
  return { time: own.filter((r) => r.secs !== null).length > 1, pace: !!st?.p, st: done > 0 && done < own.length, tm };
}
/** The sort by a run's chip time. */
export const CHIP_SORT = "ct";
/** A row as the list draws it, with the place that fits the view. */
export type ShownRow = { row: RaceRow; place: number | null };
/** How many rows the board draws at a time (Show more adds as many), and a page of a big race. */
export const BOARD_PAGE = 100;

/** What a contest's rows can be sorted by: every column its data has (the user, 2026-12-08: "add sorts on all columns
 *  available"; the booking app's _rsbSorts, and the database's result_rows for a big race). "finish" is the place, "t" the
 *  finish time, "ct" / "gt" the chip and the gun time beside it, "p" the pace, then each leg's key. */
export function boardSorts(c: Pick<RaceContest, "team">, st: ContestStats | undefined): string[] {
  const out = ["finish", "name"];
  if (!st) return [...out, "t"];
  if (st.b) out.push("bib");
  if (!c.team && st.g.F && st.g.M) out.push("g");
  if (!c.team && Object.keys(st.ag).length > 1) out.push("ag");
  if (!c.team && Object.keys(st.nats).length > 1) out.push("nat");
  out.push("t");
  if (st.ct) out.push("ct");
  if (st.gt) out.push("gt");
  if (st.p) out.push("p");
  if (st.lc) out.push("lc");
  for (const k of st.legKs) if (!out.includes(k)) out.push(k);
  return out;
}
/** A row's value under a sort: seconds or a bib's number, or text (the name folded, the gender, age group or country);
 *  null when the row has none, and such a row sorts last whichever way round. */
export function sortValue(row: RaceRow, k: string): number | string | null {
  if (k === "finish") return row.r;
  if (k === "name") return fsKeyless(row.n) || null;
  if (k === "bib") { const d = row.b.replace(/\D/g, ""); return d ? Number(d) : null; }
  if (k === "g") return row.g || null;
  if (k === "ag") return row.ag || null;
  if (k === "nat") return row.nat || null;
  if (k === "t") return row.secs;
  if (k === "ct") return row.ctSecs;
  if (k === "gt") return timeSecs(row.gt);
  if (k === "p") return timeSecs(row.p.split(" ")[0]);
  if (k === "lc") return row.lc;
  return row.legs.find((l) => l.k === k)?.secs ?? null;
}
/** The place a row shows at index n of a view of `total` rows (the booking app's _rsbPlace). By place: the age group's
 *  when one is picked, else the gender's, else the contest's own (the list's count where the row has none; a country's
 *  places are always the list's count). By a leg: the place on that leg, or the list's count when the view is filtered or
 *  turned round - and always for a kilometre mark, whose place is the race's place at that point. By a time or the pace:
 *  the list's count. By a name, a bib, a gender, an age group or a country: the row's own place in the contest. */
export function placeAt(v: BoardView, row: RaceRow, n: number, total: number): number | null {
  if (row.r === null && row.secs === null) return null; // DNF, DSQ: no place in any view (the booking app's _rsbPlace)
  const filtered = !!(v.g || v.ag || v.nat) || moreOn(v) > 0, asc = v.dir !== "desc", at = asc ? n + 1 : total - n;
  const sort = v.sort || "finish";
  if (sort === "finish") return v.nat ? at : v.ag ? row.ar ?? at : v.g ? row.gr ?? at : row.r;
  const leg = row.legs.find((l) => l.k === sort);
  if (leg && !kmMark(leg.k)) return filtered || !asc ? at : leg.place ?? at;
  return sort === "t" || sort === "ct" || sort === "gt" || sort === "p" || leg ? at : row.r;
}

/** The rows of a view, in its order, each with the place the view shows (placeAt). Sorted by place, the other way round
 *  is the same list reversed; by anything else, the rows without that value come last either way, and equal values keep
 *  the order of the places. Text is compared as the page's language orders it. */
export function viewRows(d: RaceDetail, v: BoardView, locale = "en"): ShownRow[] {
  const rows = d.rows.filter((r) => r.k === v.k && (!v.g || r.g === v.g) && (!v.ag || r.ag === v.ag) && (!v.nat || countryOf(r) === v.nat) && rowPasses(r, v));
  const sort = v.sort || "finish", desc = v.dir === "desc";
  if (sort === "finish") {
    rows.sort(byPlace);
    if (desc) rows.reverse();
  } else {
    let text: (a: string, b: string) => number;
    try { text = new Intl.Collator([intlOf(locale), "en"]).compare; } catch { text = (a, b) => (a < b ? -1 : a > b ? 1 : 0); }
    const val = new Map(rows.map((r) => [r, sortValue(r, sort)]));
    rows.sort((a, b) => {
      const x = val.get(a) ?? null, y = val.get(b) ?? null;
      if (x === null || y === null) return x === y ? byPlace(a, b) : x === null ? 1 : -1;
      const c = typeof x === "number" && typeof y === "number" ? x - y : text(String(x), String(y));
      return (desc ? -c : c) || byPlace(a, b);
    });
  }
  // counted from the list's own number: the rows that have the sorted value alone, since those without it come last either
  // way (turned round, the slowest with a time is the last of them, not of everyone); a row without it shows no count
  const timed = sort === "t" || sort === "ct" || sort === "gt" || sort === "p";
  if (sort === "finish" || !(timed || rows.some((r) => r.legs.some((l) => l.k === sort)))) return rows.map((row, n) => ({ row, place: placeAt(v, row, n, rows.length) }));
  const has = rows.filter((r) => sortValue(r, sort) !== null).length;
  if (!has) return rows.map((row, n) => ({ row, place: placeAt(v, row, n, rows.length) })); // nobody has it: the order of the places, counted
  return rows.map((row, n) => ({ row, place: n < has ? placeAt(v, row, n, has) : timed || row.legs.some((l) => l.k === sort) ? null : placeAt(v, row, n, rows.length) }));
}
/** The time a row shows for a sort that is not the place: the finish, a leg's, the chip or the gun time ("" when it has
 *  none). */
export function sortTime(row: RaceRow, sort: string): string {
  return sort === "t" ? row.t : sort === CHIP_SORT ? row.ct : sort === "gt" ? row.gt : row.legs.find((l) => l.k === sort)?.time ?? "";
}

/** The legs a contest's finishers have, in the race's order (swim, bike, run ...). */
export function legKeys(rows: RaceRow[]): string[] {
  const out: string[] = [];
  for (const r of rows) for (const l of r.legs) if (!out.includes(l.k)) out.push(l.k);
  return out;
}

/** A contest's age groups, women's before men's and youngest first (F16-44, F45-55, F56+, M16-44 ...). */
export function ageGroups(rows: RaceRow[]): string[] {
  return [...new Set(rows.map((r) => r.ag).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
}

/** A leg in a contest's numbers: how many have a time on it, the fastest (its row and time) and the average, in seconds. */
export type LegStats = { n: number; best: { name: string; time: string }; avg: number };
/** A contest in numbers: how many finished (a place or a time; a doubles race: how many teams), per gender and per age group (agFirst: each age group's fastest finish), the
 *  winner's time (first) and row (win: the first place, else the fastest), the average finish, its legs in the race's order
 *  and each leg's numbers. A run's: how many finished per country (nats: a row's nat), and whether any row has a chip time (ct) or a pace (p);
 *  a lap race's: whether any row has its laps (lc). */
export type ContestStats = {
  n: number; g: Record<string, number>; ag: Record<string, number>; agFirst: Record<string, number>;
  first: number | null; win: Pick<RaceRow, "t" | "n"> | null; avg: number | null; legKs: string[]; legs: Record<string, LegStats>;
  nats: Record<string, number>; ct: boolean; p: boolean; lc: boolean;
  /** each leg's laps across the field: laps[leg][j] the seconds of every finisher's lap j + 1 */
  laps: Record<string, number[][]>;
  /** some row has a gun time beside a finish that is the chip time (gt), a bib (b): what the rows can be sorted by */
  gt: boolean; b: boolean;
  /** a big race: the organiser's own field, in all (of) and per gender (gof), as the database gives it; never shown (no
   *  head counts for customers, 2026-12-08) */
  of?: number | null; gof?: Record<string, number>;
};
export function contestStats(d: RaceDetail): Map<string, ContestStats> {
  const out = new Map<string, ContestStats>();
  // a big race: the database counted (the rows are not here to count)
  if (d.big) { for (const c of d.contests) if (d.stats?.[c.k]) out.set(c.k, d.stats[c.k]); return out; }
  for (const c of d.contests) {
    const rows = d.rows.filter((r) => r.k === c.k);
    // who finished: a place or a time (a DNF or DSQ row has neither); partners of a doubles race count once, as their team
    const done = rows.filter(isFinisher);
    const s: ContestStats = { n: c.pair ? teamCount(done) : done.length, g: {}, ag: {}, agFirst: {}, first: null, win: null, avg: null, legKs: [], legs: {},
      nats: {}, ct: rows.some((r) => r.ctSecs !== null), p: rows.some((r) => !!r.p), lc: rows.some((r) => r.lc !== null), laps: {},
      gt: rows.some((r) => timeSecs(r.gt) !== null), b: rows.some((r) => !!r.b) };
    for (const r of rows) for (const [leg, laps] of Object.entries(r.lp)) {
      const A = (s.laps[leg] ??= []);
      laps.forEach((t, j) => { const x = timeSecs(t); if (x !== null) (A[j] ??= []).push(x); });
    }
    for (const r of done) {
      if (r.g) s.g[r.g] = (s.g[r.g] ?? 0) + 1;
      const co = countryOf(r);
      if (co) s.nats[co] = (s.nats[co] ?? 0) + 1;
      if (r.ag) {
        s.ag[r.ag] = (s.ag[r.ag] ?? 0) + 1;
        if (r.secs !== null && (s.agFirst[r.ag] === undefined || r.secs < s.agFirst[r.ag])) s.agFirst[r.ag] = r.secs;
      }
    }
    const timed = rows.filter((r) => r.secs !== null);
    const win = timed.find((r) => r.r === 1) ?? [...timed].sort((a, b) => big(a.secs) - big(b.secs))[0] ?? null;
    s.win = win;
    s.first = win?.secs ?? null;
    s.avg = average(timed.map((r) => r.secs as number));
    s.legKs = legKeys(rows).sort((a, b) => legAt(c.legs, a) - legAt(c.legs, b));
    for (const k of s.legKs) {
      const xs = rows.flatMap((row) => row.legs.filter((l) => l.k === k && l.secs !== null).map((l) => ({ row, time: l.time, secs: l.secs as number })));
      if (!xs.length) continue;
      const best = xs.reduce((a, x) => (x.secs < a.secs ? x : a));
      s.legs[k] = { n: xs.length, best: { name: best.row.n, time: best.time }, avg: average(xs.map((x) => x.secs)) as number };
    }
    out.set(c.k, s);
  }
  return out;
}
/** One lap of a finisher's leg, opened: its number, time, pace (when the contest gives a lap's length), its place on that lap
 *  among the contest's laps of the same number (never "of how many": no head counts; null with one), the fastest of the finisher's laps (when one
 *  alone is) and the bar's width (the fastest lap's seconds over this one's: 1 is the fastest). */
export type LapLine = { n: number; time: string; secs: number; pace: string; place: number | null; fastest: boolean; w: number };
export function lapLines(row: RaceRow, contest: RaceContest | null | undefined, stats: ContestStats | null | undefined, leg: string, paceWord: (clock: string) => string = (c) => `${c} min/km`): LapLine[] {
  const laps = row.lp[leg];
  if (!laps || !laps.length) return [];
  const m = contest?.lpm[leg] ?? 0;
  const secs = laps.map((t) => timeSecs(t));
  const ok = secs.filter((s): s is number => s !== null);
  const min = ok.length ? Math.min(...ok) : 0;
  const fast = ok.length > 1 && ok.filter((s) => s === min).length === 1 ? secs.indexOf(min) : -1;
  const out: LapLine[] = [];
  laps.forEach((time, j) => {
    const s = secs[j];
    if (s === null) return;
    const all = stats?.laps[leg]?.[j] ?? [];
    out.push({ n: j + 1, time, secs: s, pace: m ? paceWord(clockText(Math.round((s * 1000) / m))) : "", place: all.length > 1 ? 1 + all.filter((x) => x < s).length : null,
      fastest: j === fast, w: min && s ? Math.round((min / s) * 100) / 100 : 0 });
  });
  return out;
}
/** "5 × 320 m", "3 × 1.2 km": a leg's laps and their length ("" without a length), the units as the page's language
 *  writes them (`u`; English without). */
export function lapsText(count: number, metres: number, u: { km: (n: number | string) => string; m: (n: number | string) => string } = { km: (n) => `${n} km`, m: (n) => `${n} m` }): string {
  if (!metres) return "";
  return `${count} × ${metres >= 1000 ? u.km(+(metres / 1000).toFixed(2)) : u.m(metres)}`;
}
/** The rounded average of some seconds; null for none. */
export function average(xs: number[]): number | null {
  return xs.length ? Math.round(xs.reduce((a, x) => a + x, 0) / xs.length) : null;
}

/** "1:02:09", "4:05" or "59:07.55": a number of seconds as a race time, to the hundredth (".hh" only when it is not
 *  ".00"). */
export function clockText(secs: number): string {
  const c = Math.round(Math.max(0, secs) * 100), s = Math.floor(c / 100), f = c % 100, h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, "0"), x = two(s % 60) + (f ? `.${two(f)}` : "");
  return h ? `${h}:${two(m)}:${x}` : `${m}:${x}`;
}
/** A time against the field's average: how many seconds faster (below 0) or slower (above 0); null when it cannot be told
 *  (no time, no average, or a field of one). */
export function vsAverage(secs: number | null, avg: number | null, n: number): number | null {
  return secs === null || avg === null || n < 2 || secs === avg ? null : secs - avg;
}
/** A finisher's gap to the fastest of their age group, when the group has more than one: "—" for that fastest, "" else. */
export function behindAgeFirst(row: RaceRow, s: ContestStats | undefined): string {
  if (!s || !row.ag || (s.ag[row.ag] ?? 0) < 2 || row.secs === null) return "";
  const first = s.agFirst[row.ag];
  if (first === undefined) return "";
  return row.secs <= first ? "—" : gapText(row.secs - first);
}
/** A finisher's strongest leg: the one leg with the best overall place on it, when at least two legs have places and one
 *  is strictly best; "" else. */
export function strongestLeg(row: RaceRow): string {
  // a transition (t1, t2) is not a leg one is strong on (2026-12-08, the S3F U20 Series aquathlons)
  // nor is a kilometre mark: its place is the race's place at that point (2026-12-08, the Riyadh Marathon)
  const placed = row.legs.filter((l) => l.place !== null && !/^t[12]$/.test(l.k) && !kmMark(l.k));
  if (placed.length < 2) return "";
  const best = Math.min(...placed.map((l) => l.place as number));
  const at = placed.filter((l) => l.place === best);
  return at.length === 1 ? at[0].k : "";
}
/** The organiser's certificate for a finisher: the contest's address with the row's x in it; null without either. */
export function certUrl(c: Pick<RaceContest, "cert"> | undefined, row: Pick<RaceRow, "x">): string | null {
  return c?.cert && row.x ? safeLink(c.cert.replace("{x}", encodeURIComponent(row.x))) : null;
}

/** A row's country: its nat. */
export const countryOf = (r: Pick<RaceRow, "nat">): string => r.nat;
/** A contest's countries for its filter: each with its name (never how many finished), by name in the page's language. */
export function countryList(s: ContestStats | undefined, locale: string): { k: string; name: string }[] {
  if (!s) return [];
  let by: (a: string, b: string) => number;
  try { by = new Intl.Collator([intlOf(locale), "en"]).compare; } catch { by = (a, b) => (a < b ? -1 : a > b ? 1 : 0); }
  return Object.keys(s.nats).map((k) => ({ k, name: countryName(k, locale) })).sort((a, b) => by(a.name, b.name) || (a.k < b.k ? -1 : 1));
}
/** A time of day (a contest's at, "19:15:00" or "19:15") moved on by so many seconds, as "19:38:06"; "" when it cannot be
 *  told. */
export function clockAt(at: string, add: number | null): string {
  const base = timeSecs(at.split(":").length === 2 ? `${at}:00` : at);
  if (base === null || add === null || !Number.isFinite(add) || add < 0) return "";
  const s = Math.floor(base + add) % 86400, two = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}
/** When a finisher crossed the start and the finish line, on the clock: the gun's time of day and the gun time for the
 *  finish; the start is the gun time less the chip time after the gun (only with a chip time no longer than the gun time).
 *  "" for each that cannot be told (a contest without the gun's time of day, a time that does not read). */
export function rowClock(row: Pick<RaceRow, "secs" | "ctSecs"> & { gt?: string | null }, c: Pick<RaceContest, "at"> | undefined): { start: string; finish: string } {
  if (!c?.at || row.secs === null) return { start: "", finish: "" };
  // a race ranked by chip time (gt set): t is the chip time, gt the gun time, so the finish is the gun time on the clock
  const gun = row.gt ? timeSecs(row.gt) : null;
  if (gun !== null && row.ctSecs === null) return { start: gun >= row.secs ? clockAt(c.at, gun - row.secs) : "", finish: clockAt(c.at, gun) };
  return { start: row.ctSecs !== null && row.ctSecs <= row.secs ? clockAt(c.at, row.secs - row.ctSecs) : "", finish: clockAt(c.at, row.secs) };
}
/** A finisher's place in their age group, "2" (never "of N": no head counts, 2026-12-08): when the race names the group, or
 *  the organiser counted an unnamed one (an); "" without a place, or without either. */
export function ageRank(row: Pick<RaceRow, "ag" | "ar" | "an">): string {
  return row.ar === null || (!row.ag && !row.an) ? "" : String(row.ar);
}

/** "+4:05", "+1:02:09" or "+0:00.66": how far a time is behind another (to the hundredth, as clockText). */
export function gapText(secs: number): string {
  return `+${clockText(secs)}`;
}
/** A finisher's gap to the contest's winner: "—" for the winner, "" when it cannot be told. */
export function behindFirst(row: RaceRow, s: ContestStats | undefined): string {
  if (row.r === 1) return "—";
  if (row.secs === null || !s || s.first === null) return "";
  return gapText(row.secs - s.first);
}

/** A lap race's laps for an opened row: "5 of 7" (of: the words) when the contest has its laps, else the laps alone; ""
 *  without any. */
export function lapCountText(row: Pick<RaceRow, "lc">, c: Pick<RaceContest, "lc"> | undefined, of: (n: number, m: number) => string): string {
  if (row.lc === null) return "";
  return c?.lc ? of(row.lc, c.lc) : String(row.lc);
}

/** Each leg's share of a finisher's time (the bar), the legs with a time only; [] when none has one. */
export function legShares(row: RaceRow): { k: string; share: number }[] {
  const legs = row.legs.filter((l) => l.secs !== null && l.secs > 0);
  const sum = legs.reduce((a, l) => a + (l.secs ?? 0), 0);
  return sum > 0 ? legs.map((l) => ({ k: l.k, share: (l.secs ?? 0) / sum })) : [];
}

// ---- Results linked to the account (the user, 2026-12-06: "add a way to link each account with he's/she's ranking and
// record from the list ... people can see their rankings and previous participations from their account page"; rentals
// migration 20261207003000, the booking app's rider-results.js _rsm*, _rsbClaim) ----
// Staff link a finisher's row to an account (a relay's row to each of its people, with their own legs), or a rider asks for
// one with "This is me" and it waits for staff ("claimed"). result_get's `mine`: the viewer's links on a post; my_results:
// every one of the account's, each with its post, contest, row and how many finished (n); results_popup's `linked`: the
// newest linked one the account has not been shown.

export type LinkStatus = "linked" | "claimed";
/** The viewer's own row on a post: its link's id, the row's id, a relay's legs that are theirs, and whether staff linked it
 *  or it waits for them. */
export type ResultLink = { link: number; row: string; legs: string[]; status: LinkStatus };
const ROW_ID = /^[A-Za-z0-9_-]{1,40}$/;
const legList = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map((x) => S(x).toLowerCase()).filter((x) => KEY.test(x)))].slice(0, 8);
const statusOf = (v: unknown): LinkStatus | null => (v === "linked" || v === "claimed" ? v : null);

/** result_get's `mine`; null when the answer has none (a database before the links). */
export function readMine(v: unknown): ResultLink[] | null {
  if (!Array.isArray(v)) return null;
  const out: ResultLink[] = [];
  for (const m of v) {
    if (!isObj(m)) continue;
    const link = int(m.link), row = S(m.row), status = statusOf(m.status);
    if (link === null || !ROW_ID.test(row) || !status || out.some((x) => x.row === row)) continue;
    out.push({ link, row, legs: legList(m.legs), status });
  }
  return out;
}

/** One of the account's results (my_results' item, results_popup's `linked`): the link, the post, the contest and the
 *  row. How many finished the contest (the answer's n, ng, nag) is not read (2026-12-25): never a count of others for
 *  riders, the owner's rule. */
export type MyResult = ResultLink & {
  result: { id: number; event: string; eventAr: string; title: string; titleAr: string; date: string | null };
  contest: RaceContest; rowData: RaceRow;
};
export function readMyResult(v: unknown): MyResult | null {
  if (!isObj(v) || !isObj(v.result) || !isObj(v.row)) return null;
  const link = int(v.link), status = statusOf(v.status), id = int(v.result.id), contest = readContest(v.contest);
  if (link === null || !status || id === null || !contest) return null;
  const rowData = readRow(v.row, contest, 0);
  if (!rowData || !ROW_ID.test(rowData.id)) return null;
  const d = S(v.result.date).slice(0, 10);
  return {
    link, row: rowData.id, legs: legList(v.legs).filter((k) => rowData.legs.some((l) => l.k === k)), status,
    result: { id, event: S(v.result.event), eventAr: S(v.result.event_ar), title: S(v.result.title), titleAr: S(v.result.title_ar), date: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null },
    contest, rowData,
  };
}
/** my_results' answer: the account's results (linked and waiting), or null when it is not {ok: true}. */
export function readMyResults(raw: unknown): MyResult[] | null {
  if (!isObj(raw) || raw.ok !== true) return null;
  return (Array.isArray(raw.items) ? raw.items : []).slice(0, 200).map(readMyResult).filter((x): x is MyResult => x !== null);
}

/** The legs that are the rider's: a relay's own legs (as linked), every leg of an individual's row; in the race's order. */
export function myLegs(x: Pick<MyResult, "contest" | "rowData" | "legs">): RaceLeg[] {
  return x.contest.team ? x.rowData.legs.filter((l) => x.legs.includes(l.k)) : x.rowData.legs;
}
/** What a result's card shows: the place (never out of how many) and the time; a relay with one leg of the rider's shows that
 *  leg's place and time (the legs: the relay's own legs of the rider, [] for an individual). */
export function myFigures(x: MyResult): { place: number | null; time: string; legs: RaceLeg[] } {
  const legs = x.contest.team ? myLegs(x) : [];
  const one = legs.length === 1 ? legs[0] : null;
  return { place: one ? one.place : x.rowData.r, time: one ? one.time : x.rowData.t, legs };
}
/** A distance's name for personal bests: the contest's own (d / d_ar), else its name. */
export const distanceOf = (c: RaceContest, locale: string) => pick(locale, c.d, c.dAr) || contestName(c, locale);
export type PersonalBest = { time: string; secs: number; event: string; rid: number };
/** Personal bests, per distance: the best finish among the account's own races (not a relay's team time) and the best of
 *  each leg (a relay's own legs counted), from the linked results only; each with its event. */
export function personalBests(items: MyResult[], locale: string): { name: string; fin: PersonalBest | null; legs: { k: string; best: PersonalBest }[] }[] {
  // grouped by the distance's English name (the Arabic only where it has no other), so one distance is one group on an
  // Arabic page too when only some of its contests carry an Arabic name; shown by the page's name, an Arabic one first
  const G = new Map<string, { name: string; fin: PersonalBest | null; legs: Map<string, PersonalBest> }>();
  for (const x of items) {
    if (x.status !== "linked") continue;
    const name = distanceOf(x.contest, locale), ev = pick(locale, x.result.event, x.result.eventAr);
    const en = distanceOf(x.contest, "en"), key = (en || name).trim().toLowerCase();
    const g = G.get(key) ?? { name, fin: null, legs: new Map() };
    G.set(key, g);
    if (name !== en) g.name = name; // this contest names the distance in the page's own language
    if (!x.contest.team && x.rowData.secs !== null && (!g.fin || x.rowData.secs < g.fin.secs)) g.fin = { time: x.rowData.t, secs: x.rowData.secs, event: ev, rid: x.result.id };
    for (const l of myLegs(x)) {
      const b = g.legs.get(l.k);
      if (l.secs !== null && (!b || l.secs < b.secs)) g.legs.set(l.k, { time: l.time, secs: l.secs, event: ev, rid: x.result.id });
    }
  }
  return [...G.values()].map((g) => ({ name: g.name, fin: g.fin, legs: [...g.legs].map(([k, best]) => ({ k, best })).sort((a, b) => legAt([], a.k) - legAt([], b.k)) }))
    .filter((x) => x.fin || x.legs.length);
}

/** Account > My results' year (2026-12-08): this year's races (the account's results dated in it), the best overall place
 *  among them (null: none carries one) and the kilometres ridden this year (the This year board's figure, given; null
 *  when the account is not on it). Just the account's own numbers: never a count of anyone else. */
export function resultsYear(items: Pick<MyResult, "result" | "rowData" | "status">[], year: number, km: number | null): { year: number; races: number; best: number | null; km: number | null } {
  // the linked results only (as personalBests): a 'This is me' staff have not approved yet is not counted
  const mine = items.filter((x) => x.status === "linked" && x.result.date?.startsWith(`${year}-`));
  const places = mine.map((x) => x.rowData.r).filter((r): r is number => r !== null && r > 0);
  return { year, races: mine.length, best: places.length ? Math.min(...places) : null, km };
}

/** A post's address opened on a row of it (My results, the linked pop-up). */
export const resultRowHref = (id: number, row: string) => `${resultHref(id)}&row=${encodeURIComponent(row)}`;
/** A row's id as an address carries it (&row=); null for anything else. */
export function rowParam(v: unknown): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" && ROW_ID.test(s) ? s : null;
}

/** Does the viewer already hold a row in a contest of individuals (where one row at most is theirs)? */
export function holdsIn(d: RaceDetail, links: ResultLink[], k: string): boolean {
  const c = d.contests.find((x) => x.k === k);
  return !!c && !c.team && links.some((m) => d.rows.find((r) => r.id === m.row)?.k === k);
}
/** May the viewer ask for this row ("This is me")? Not their own already, not in a contest of individuals where they hold
 *  one, only a row with an id, and never a relay's row with no leg times (its legs are what is asked for: result_claim
 *  refuses it with "legs", and there is nothing to pick). */
export function mayClaim(d: RaceDetail, links: ResultLink[], row: RaceRow): boolean {
  if (!row.legs.length && d.contests.find((x) => x.k === row.k)?.team) return false;
  return !!row.id && !links.some((m) => m.row === row.id) && !holdsIn(d, links, row.k);
}
/** "Is this you?": the rows of the account's name that the viewer may ask for. */
export function askRows(d: RaceDetail, links: ResultLink[], accountName: string): RaceRow[] {
  return findMine(d, accountName).filter((r) => mayClaim(d, links, r));
}

export type ClaimError = "signin" | "gone" | "members" | "legs" | "taken" | "declined" | "limit" | "one" | "generic";
/** result_claim's answer: {ok, status, link} or why not ("one", 2026-12-25: the account already has a row, linked or
 *  waiting, in that contest of individuals; rentals 20261225200200). */
export function readClaim(raw: unknown): { ok: true; status: LinkStatus; link: number } | { ok: false; error: ClaimError } {
  if (isObj(raw) && raw.ok === true) {
    const link = int(raw.link);
    if (link !== null) return { ok: true, status: statusOf(raw.status) ?? "claimed", link };
  }
  const e = isObj(raw) ? raw.error : null;
  return { ok: false, error: e === "signin" || e === "gone" || e === "members" || e === "legs" || e === "taken" || e === "declined" || e === "limit" || e === "one" ? e : "generic" };
}
/** What a page posts to /api/account/results/links: {do: "claim", rid, row, legs} | {do: "cancel" | "seen", link}; null
 *  for anything else. */
export type LinkAsk = { do: "claim"; rid: number; row: string; legs: string[] } | { do: "cancel" | "seen"; link: number };
export function linkAsk(b: unknown): LinkAsk | null {
  if (!isObj(b)) return null;
  if (b.do === "claim") {
    const rid = int(b.rid), row = S(b.row);
    return rid !== null && ROW_ID.test(row) ? { do: "claim", rid, row, legs: legList(b.legs) } : null;
  }
  if (b.do === "cancel" || b.do === "seen") {
    const link = int(b.link);
    return link !== null ? { do: b.do, link } : null;
  }
  return null;
}

// ---- A big race's rows, a page at a time (the user, 2026-12-08, on the Riyadh Marathon's 29,002 finishers: "this is a
// major race make sure to add sorts on all columns available and to add all filters possible but under a filter button,
// apply this to this race and all races uploaded before are uploading and will be uploaded in the future"; rentals
// migration 20261208230000, the booking app's _rsbBigView, _rsbFetch, _rsbAdd) ----
// result_rows(p_rid, p_id, p_token, p) answers {ok, total, off, rows} or {ok: false, error: signin | gone | members |
// contest}. p is {k, g, ag, nat, sort, dir, off, lim} for a contest's page, {q, off, lim} for a search in every contest,
// {ids} for rows by id, {fs} for the rows of a name (fsKey: the server asks that one, the name never reaches the browser).

/** What the board posts to /api/account/results/rows: {rid, k, g, ag, nat, sort, dir, off} | {rid, q, off} | {rid, ids}.
 *  Gives the post and result_rows' p (a page of BOARD_PAGE rows); null for anything else. A country is two letters and
 *  never IL. */
export function rowsAsk(b: unknown): { rid: number; p: Record<string, unknown> } | null {
  if (!isObj(b)) return null;
  const rid = int(b.rid);
  if (rid === null) return null;
  const off = b.off === undefined || b.off === 0 ? 0 : int(b.off);
  if (off === null || off > 1000000) return null;
  if (Array.isArray(b.ids)) {
    const ids = [...new Set(b.ids.map((x) => S(x)).filter((x) => ROW_ID.test(x)))].slice(0, 50);
    return ids.length ? { rid, p: { ids } } : null;
  }
  if (b.q !== undefined) {
    const q = toAsciiDigits(S(b.q)).slice(0, 60);
    return q ? { rid, p: { q, off, lim: BOARD_PAGE } } : null;
  }
  const k = S(b.k), g = S(b.g).toUpperCase(), ag = S(b.ag), natRaw = S(b.nat), sort = S(b.sort) || "finish", dir = S(b.dir) || "asc";
  if (!KEY.test(k) || !(g === "" || g === "F" || g === "M") || ag.length > 30 || !LEG_KEY.test(sort) || !(dir === "asc" || dir === "desc")) return null;
  if (natRaw && !countryCode(natRaw)) return null;
  // the further filters (2026-12-10): only the ones asked for go to the database
  const more: Record<string, unknown> = {};
  for (const key of ["tmin", "tmax", "pmin", "pmax"] as const) {
    const x = b[key];
    if (x === undefined || x === null) continue;
    if (typeof x !== "number" || !Number.isInteger(x) || x < 0 || x > 1000000) return null;
    more[key] = x;
  }
  const st = S(b.st), tm = toAsciiDigits(S(b.tm)).slice(0, 60);
  if (!(st === "" || st === "fin" || st === "dnf")) return null;
  if (st) more.st = st;
  if (tm) more.tm = tm;
  return { rid, p: { k, g, ag, nat: countryCode(natRaw), sort: sort.toLowerCase(), dir, off, lim: BOARD_PAGE, ...more } };
}
/** result_rows' answer: how many rows the view has and this page's rows as the database keeps them (read by mergeRows);
 *  or why there is none. */
export function readRowsPage(raw: unknown): { ok: true; total: number; rows: unknown[] } | { ok: false; error: ResultRefusal | "contest" } {
  if (isObj(raw) && raw.ok === true && Array.isArray(raw.rows)) return { ok: true, total: int(raw.total) ?? 0, rows: raw.rows.slice(0, 200) };
  const e = isObj(raw) ? raw.error : null;
  return { ok: false, error: e === "contest" ? "contest" : refusalOf(raw) };
}
/** A page's rows as they leave the server: a row of a country that is never shown (IL) goes without its country. */
export function cleanRows(rows: unknown[]): unknown[] {
  return rows.map((r) => (isObj(r) && typeof r.nat === "string" && r.nat.trim().toUpperCase() === "IL" ? { ...r, nat: "" } : r));
}
/** The database's rows joined to the board's own (the booking app's _rsbAdd): a row already there (by its id) is the same
 *  one, so an opened row stays open; a new one takes the next number. `rows` is the board's rows after (the same list when
 *  nothing was new), `got` the page's rows in the database's order. */
export function mergeRows(have: RaceRow[], contests: RaceContest[], raw: unknown[]): { rows: RaceRow[]; got: RaceRow[] } {
  const byId = new Map(have.filter((r) => r.id).map((r) => [r.id, r]));
  let rows = have;
  const got: RaceRow[] = [];
  for (const x of raw) {
    const c = isObj(x) ? contests.find((y) => y.k === S(x.k)) : undefined;
    const row = c ? readRow(x, c, rows.length) : null;
    if (!row) continue;
    const was = row.id ? byId.get(row.id) : undefined;
    if (was) { if (!got.includes(was)) got.push(was); continue; }
    if (rows === have) rows = [...have];
    rows.push(row);
    if (row.id) byId.set(row.id, row);
    got.push(row);
  }
  return { rows, got };
}

// ---- The rework (the user, 2026-12-10: "make all results searchable by a master search and an inner search inside each
// race, add more filters and categorizations ... a massive rework and enhacement on this page and the results page that
// shows to the customers too"; rentals migration 20261210220000; the booking app's rider-results.js) ----
// The races as compact rows under their years with the favourites on top, four menus (Sport, Year, Organiser, City), a
// master search of races and finishers (results_search), favourites (result_fav), a race's further filters, and two
// finishers compared. No count of people anywhere.

/** The year a race is filed under: its event's date's; null without one. */
export const postYear = (c: Pick<ResultCard, "date">): number | null => (c.date ? Number(c.date.slice(0, 4)) : null);
const byDay = (a: Pick<ResultCard, "id" | "date">, b: Pick<ResultCard, "id" | "date">) =>
  Number(!a.date) - Number(!b.date) || (b.date ?? "").localeCompare(a.date ?? "") || b.id - a.id;
/** The races as the list groups them: the favourites first (never again under their year), then a group a year, the
 *  newest first, the races without a date last (year: null). Inside a group the newest race first. */
export function groupPosts<C extends Pick<ResultCard, "id" | "date">>(list: C[], favs: ReadonlySet<number>): { fav: C[]; years: { year: number | null; items: C[] }[] } {
  const sorted = [...list].sort(byDay);
  const years: { year: number | null; items: C[] }[] = [];
  for (const c of sorted) {
    if (favs.has(c.id)) continue;
    const year = postYear(c), g = years.find((x) => x.year === year);
    if (g) g.items.push(c); else years.push({ year, items: [c] });
  }
  return { fav: sorted.filter((c) => favs.has(c.id)), years };
}
/** What the four menus are set to ("" each: All). An organiser and a city by their folded name (menuKey). */
export type PostMenus = { sport: string; year: string; organiser: string; city: string };
export const NO_MENUS: PostMenus = { sport: "", year: "", organiser: "", city: "" };
/** A menu's value for an organiser or a city: its English name in lower case with no accents, else its Arabic as it is spelled. */
export const menuKey = (en: string, ar: string): string => plain(en || ar).replace(/\s+/g, " ").trim();
type MenuCard = Pick<ResultCard, "date" | "sport" | "organiser" | "organiserAr" | "city" | "cityAr">;
/** The menus' choices, from the races present: the sports in their own order, the years newest first, the organisers and
 *  the cities by name in the page's language. */
export function menuOptions(list: MenuCard[], locale: string): { sports: Sport[]; years: number[]; organisers: { k: string; name: string }[]; cities: { k: string; name: string }[] } {
  const named = (get: (c: MenuCard) => [string, string]) => {
    const m = new Map<string, string>();
    for (const c of list) { const [en, ar] = get(c), k = menuKey(en, ar); if (k && !m.has(k)) m.set(k, pick(locale, en, ar)); }
    return [...m].map(([k, name]) => ({ k, name })).sort((a, b) => a.name.localeCompare(b.name, locale === "ar" ? "ar" : "en"));
  };
  return {
    sports: SPORTS.filter((s) => list.some((c) => c.sport === s)),
    years: [...new Set(list.map(postYear).filter((y): y is number => y !== null))].sort((a, b) => b - a),
    organisers: named((c) => [c.organiser, c.organiserAr]),
    cities: named((c) => [c.city, c.cityAr]),
  };
}
/** The races the menus keep: every menu that is set must hold (they combine). */
export function menuPosts<C extends MenuCard>(list: C[], m: PostMenus): C[] {
  return list.filter((c) => (!m.sport || c.sport === m.sport) && (!m.year || String(postYear(c)) === m.year)
    && (!m.organiser || menuKey(c.organiser, c.organiserAr) === m.organiser) && (!m.city || menuKey(c.city, c.cityAr) === m.city));
}

/** What the master search may ask the database for: two letters or more, or digits alone (a bib), at most sixty
 *  characters; "" for less. Digits go in Latin. */
export function searchText(q: unknown): string {
  const s = toAsciiDigits(S(q)).slice(0, 60), f = fold(s);
  if (/^\d+$/.test(f)) return f;
  return [...f.replace(/[^\p{L}\p{N}]+/gu, "")].length >= 2 ? s : "";
}
/** A finisher the master search found: the race, the row (its id, contest, place, bib, name and time). */
export type FinisherHit = {
  rid: number; title: string; titleAr: string; event: string; eventAr: string; date: string | null;
  row: string; k: string; kn: string; knAr: string; pos: number | null; b: string; n: string; t: string;
};
/** results_search's answer (and /api/account/results/search's): the finishers, and whether there are others (`more`:
 *  never how many); or why there is none. */
export function readSearch(raw: unknown): { ok: true; rows: FinisherHit[]; more: boolean } | { ok: false; error: "signin" | "generic" } {
  if (!isObj(raw) || raw.ok !== true || !Array.isArray(raw.rows)) return { ok: false, error: isObj(raw) && raw.error === "signin" ? "signin" : "generic" };
  const rows: FinisherHit[] = [];
  for (const x of raw.rows.slice(0, 100)) {
    if (!isObj(x)) continue;
    const rid = int(x.rid), row = S(x.row), n = txt(x.n, 120), title = txt(x.title, 200), titleAr = txt(x.title_ar, 200);
    if (rid === null || !ROW_ID.test(row) || !n || (!title && !titleAr)) continue;
    const d = S(x.date).slice(0, 10);
    rows.push({ rid, title, titleAr, event: txt(x.event, 200), eventAr: txt(x.event_ar, 200), date: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null,
      row, k: S(x.k).slice(0, 24), kn: txt(x.kn, 80), knAr: txt(x.kn_ar, 80), pos: placeOf(x.pos), b: txt(x.b, 12), n, t: txt(x.t, 20) });
  }
  return { ok: true, rows, more: raw.more === true };
}
/** What a page posts to /api/account/results/fav ({rid, on}); null for anything else. */
export function favAsk(b: unknown): { rid: number; on: boolean } | null {
  if (!isObj(b) || typeof b.on !== "boolean") return null;
  const rid = int(b.rid);
  return rid === null ? null : { rid, on: b.on };
}
/** result_fav's answer: the race is a favourite or not; or why not (many: two hundred favourites already). */
export type FavError = "signin" | "gone" | "many" | "generic";
export function readFav(raw: unknown): { ok: true; fav: boolean } | { ok: false; error: FavError } {
  if (isObj(raw) && raw.ok === true && typeof raw.fav === "boolean") return { ok: true, fav: raw.fav };
  const e = isObj(raw) ? raw.error : null;
  return { ok: false, error: e === "signin" || e === "gone" || e === "many" ? e : "generic" };
}

/** One line of two finishers compared (the finish, or a leg): each one's time, the gap between them in seconds and who
 *  was faster (null: one has no time, or the same time), and each one's bar from 0 to 1 - the faster one's is full and
 *  the slower one's is shorter by as much as it was slower (a longer bar is a faster time). A side without the leg: null. */
export type CompareSide = { time: string; secs: number | null };
export type CompareLine = { k: string; a: CompareSide | null; b: CompareSide | null; gap: number | null; faster: "a" | "b" | null; wa: number; wb: number };
function compareLine(k: string, a: CompareSide | null, b: CompareSide | null): CompareLine {
  const x = a?.secs ?? null, y = b?.secs ?? null;
  if (x === null || y === null) return { k, a, b, gap: null, faster: null, wa: a ? 1 : 0, wb: b ? 1 : 0 };
  const best = Math.min(x, y), w = (s: number) => (s > 0 ? best / s : 1);
  return { k, a, b, gap: Math.round(Math.abs(x - y) * 100) / 100, faster: x < y ? "a" : y < x ? "b" : null, wa: w(x), wb: w(y) };
}
/** Two finishers side by side: the finish, then every leg either has, matched by its key (the first one's order, then
 *  the other's own legs); a leg only one has is that one's alone. */
export function compareRows(a: Pick<RaceRow, "t" | "secs" | "legs">, b: Pick<RaceRow, "t" | "secs" | "legs">): { total: CompareLine; legs: CompareLine[] } {
  const side = (r: Pick<RaceRow, "legs">, k: string): CompareSide | null => { const l = r.legs.find((x) => x.k === k); return l ? { time: l.time, secs: l.secs } : null; };
  const keys = [...new Set([...a.legs.map((l) => l.k), ...b.legs.map((l) => l.k)])];
  return {
    total: compareLine("finish", a.t ? { time: a.t, secs: a.secs } : null, b.t ? { time: b.t, secs: b.secs } : null),
    legs: keys.map((k) => compareLine(k, side(a, k), side(b, k))),
  };
}
