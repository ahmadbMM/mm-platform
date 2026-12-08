import { intlOf } from "../i18n/locales";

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
};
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
export function filterPosts<C extends Pick<ResultCard, "title" | "titleAr" | "event" | "eventAr">>(list: C[], q: string): C[] {
  const want = fold(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!want.length) return list;
  return list.filter((c) => { const hay = fold(`${c.title} ${c.titleAr} ${c.event} ${c.eventAr}`); return want.every((w) => hay.includes(w)); });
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
/** The line under a title: the event and its date ("Race Arabia · 26 Nov 2026"); the publishing day when there is no event date. */
export function metaLine(c: ResultCard, locale: string): string {
  return [eventOf(c, locale), resultDate(c.date ?? c.publishedAt, locale)].filter(Boolean).join(" · ");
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
export type RaceLeg = { k: string; time: string; secs: number | null; pace: string; place: number | null; agPlace: number | null };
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
};
export type RaceDetail = { contests: RaceContest[]; rows: RaceRow[] };

const KEY = /^[a-z0-9][a-z0-9_-]{0,23}$/i;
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

/** The order a race's legs are drawn in; a leg of another name follows them, as it came. */
export const LEG_ORDER = ["swim", "t1", "bike", "t2", "run"];
function readLegs(v: unknown, order: string[] = []): RaceLeg[] {
  if (!isObj(v)) return [];
  const out: RaceLeg[] = [];
  for (const [k, a] of Object.entries(v)) {
    if (out.length >= 8 || !KEY.test(k) || !Array.isArray(a)) continue;
    const time = txt(a[0], 16);
    if (!time) continue;
    out.push({ k: k.toLowerCase(), time, secs: timeSecs(time), pace: txt(a[1], 24), place: placeOf(a[2]), agPlace: placeOf(a[3]) });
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
  const legs = (Array.isArray(c.legs) ? c.legs : []).map((x) => S(x).toLowerCase()).filter((x) => KEY.test(x)).slice(0, 8);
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
    w: c.team ? "" : txt(r.w, 120), tm: c.team ? "" : txt(r.tm, 40),
    gt: txt(r.gt, 20),
    ct, ctSecs: timeSecs(ct), p: txt(r.p, 30), nat: countryCode(r.nat), an: placeOf(r.an), lc: placeOf(r.lc), lp: readLaps(r.lp),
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
  const used = contests.filter((c) => rows.some((r) => r.k === c.k));
  return used.length && rows.length ? { contests: used, rows } : null;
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

/** Text as a search reads it: lower case, no accents, Arabic-Indic digits as Latin ones. */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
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
 *  and other marks dropped ("Al-Zahrani, Sara" and "Sara Al Zahrani" are the same rider). */
export function nameKey(s: string): string {
  return [...new Set(fold(s).replace(/[\s‐-―-]+/g, " ").replace(/[^\p{L}\s]+/gu, "").split(" ").filter(Boolean))].sort().join(" ");
}
/** The signed-in rider's own rows: the ones whose name has the same words as the account's. */
export function findMine(d: RaceDetail, accountName: string): RaceRow[] {
  const me = nameKey(accountName);
  return me ? d.rows.filter((r) => nameKey(r.n) === me) : [];
}

const big = (n: number | null) => n ?? Number.MAX_SAFE_INTEGER;
// the place first; then, without one, the most laps (a lap race's lapped riders) and the time
const byPlace = (a: RaceRow, b: RaceRow) => big(a.r) - big(b.r) || (b.lc ?? 0) - (a.lc ?? 0) || big(a.secs) - big(b.secs) || a.i - b.i;

/** What the board is showing: a contest, the gender, age group and country it is filtered to, and what it is sorted by
 *  ("finish", a leg's key, or "ct": a run's chip time). */
export type BoardView = { k: string; g: RaceGender; ag: string; sort: string; nat?: string };
/** The sort by a run's chip time. */
export const CHIP_SORT = "ct";
/** A row as the list draws it, with the place that fits the view. */
export type ShownRow = { row: RaceRow; place: number | null };

/** The rows of a view, in its order, each with the place the view shows: sorted by finish, the place in the age group when
 *  one is picked, else among the gender when one is picked, else in the contest; sorted by a leg, by its time (fastest
 *  first) with the place on that leg. Sorted by the chip time, or with a country picked, the places are 1, 2, 3 ... in the
 *  list's own order. */
export function viewRows(d: RaceDetail, v: BoardView): ShownRow[] {
  const rows = d.rows.filter((r) => r.k === v.k && (!v.g || r.g === v.g) && (!v.ag || r.ag === v.ag) && (!v.nat || countryOf(r) === v.nat));
  if (v.sort === "finish" || !v.sort) {
    return rows.sort(byPlace).map((row, n) => ({ row, place: v.nat ? n + 1 : v.ag ? row.ar : v.g ? row.gr : row.r }));
  }
  if (v.sort === CHIP_SORT) {
    return rows.sort((a, b) => big(a.ctSecs) - big(b.ctSecs) || byPlace(a, b)).map((row, n) => ({ row, place: n + 1 }));
  }
  const leg = (r: RaceRow) => r.legs.find((l) => l.k === v.sort) ?? null;
  return rows
    .sort((a, b) => big(leg(a)?.secs ?? null) - big(leg(b)?.secs ?? null) || big(leg(a)?.place ?? null) - big(leg(b)?.place ?? null) || byPlace(a, b))
    .map((row, n) => ({ row, place: v.nat ? n + 1 : leg(row)?.place ?? null }));
}
/** The time a row shows for a sort that is not the finish: a leg's, or the chip time ("" when it has none). */
export function sortTime(row: RaceRow, sort: string): string {
  return sort === CHIP_SORT ? row.ct : row.legs.find((l) => l.k === sort)?.time ?? "";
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
export type LegStats = { n: number; best: { row: RaceRow; time: string; secs: number }; avg: number };
/** A contest in numbers: how many finished (a place or a time; a doubles race: how many teams), per gender and per age group (agFirst: each age group's fastest finish), the
 *  winner's time (first) and row (win: the first place, else the fastest), the average finish, its legs in the race's order
 *  and each leg's numbers. A run's: how many finished per country (nats: a row's nat), and whether any row has a chip time (ct) or a pace (p);
 *  a lap race's: whether any row has its laps (lc). */
export type ContestStats = {
  n: number; g: Record<string, number>; ag: Record<string, number>; agFirst: Record<string, number>;
  first: number | null; win: RaceRow | null; avg: number | null; legKs: string[]; legs: Record<string, LegStats>;
  nats: Record<string, number>; ct: boolean; p: boolean; lc: boolean;
  /** each leg's laps across the field: laps[leg][j] the seconds of every finisher's lap j + 1 */
  laps: Record<string, number[][]>;
};
export function contestStats(d: RaceDetail): Map<string, ContestStats> {
  const out = new Map<string, ContestStats>();
  for (const c of d.contests) {
    const rows = d.rows.filter((r) => r.k === c.k);
    // who finished: a place or a time (a DNF or DSQ row has neither); partners of a doubles race count once, as their team
    const done = rows.filter(isFinisher);
    const s: ContestStats = { n: c.pair ? teamCount(done) : done.length, g: {}, ag: {}, agFirst: {}, first: null, win: null, avg: null, legKs: [], legs: {},
      nats: {}, ct: rows.some((r) => r.ctSecs !== null), p: rows.some((r) => !!r.p), lc: rows.some((r) => r.lc !== null), laps: {} };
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
    s.win = timed.find((r) => r.r === 1) ?? [...timed].sort((a, b) => big(a.secs) - big(b.secs))[0] ?? null;
    s.first = s.win?.secs ?? null;
    s.avg = average(timed.map((r) => r.secs as number));
    s.legKs = legKeys(rows).sort((a, b) => legAt(c.legs, a) - legAt(c.legs, b));
    for (const k of s.legKs) {
      const xs = rows.flatMap((row) => row.legs.filter((l) => l.k === k && l.secs !== null).map((l) => ({ row, time: l.time, secs: l.secs as number })));
      if (!xs.length) continue;
      const best = xs.reduce((a, x) => (x.secs < a.secs ? x : a));
      s.legs[k] = { n: xs.length, best, avg: average(xs.map((x) => x.secs)) as number };
    }
    out.set(c.k, s);
  }
  return out;
}
/** One lap of a finisher's leg, opened: its number, time, pace (when the contest gives a lap's length), its place on that lap
 *  among the contest's laps of the same number (of how many; null with one), the fastest of the finisher's laps (when one
 *  alone is) and the bar's width (the fastest lap's seconds over this one's: 1 is the fastest). */
export type LapLine = { n: number; time: string; secs: number; pace: string; place: number | null; of: number; fastest: boolean; w: number };
export function lapLines(row: RaceRow, contest: RaceContest | null | undefined, stats: ContestStats | null | undefined, leg: string): LapLine[] {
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
    out.push({ n: j + 1, time, secs: s, pace: m ? `${clockText(Math.round((s * 1000) / m))} min/km` : "", place: all.length > 1 ? 1 + all.filter((x) => x < s).length : null,
      of: all.length, fastest: j === fast, w: min && s ? Math.round((min / s) * 100) / 100 : 0 });
  });
  return out;
}
/** "5 × 320 m", "3 × 1.2 km": a leg's laps and their length ("" without a length). */
export function lapsText(count: number, metres: number): string {
  if (!metres) return "";
  return `${count} × ${metres >= 1000 ? `${+(metres / 1000).toFixed(2)} km` : `${metres} m`}`;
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
/** "Top 12%": a place's share of the field, rounded up, at least 1; 0 when it cannot be told (no place, a field of one). */
export function topPercent(place: number | null, n: number): number {
  return place && n > 1 ? Math.max(1, Math.min(100, Math.ceil((place / n) * 100))) : 0;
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
  const placed = row.legs.filter((l) => l.place !== null && !/^t[12]$/.test(l.k));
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
/** A contest's countries for its filter: each with its name and how many finished, by name in the page's language. */
export function countryList(s: ContestStats | undefined, locale: string): { k: string; name: string; n: number }[] {
  if (!s) return [];
  let by: (a: string, b: string) => number;
  try { by = new Intl.Collator([intlOf(locale), "en"]).compare; } catch { by = (a, b) => (a < b ? -1 : a > b ? 1 : 0); }
  return Object.entries(s.nats).map(([k, n]) => ({ k, name: countryName(k, locale), n })).sort((a, b) => by(a.name, b.name) || (a.k < b.k ? -1 : 1));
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
export function rowClock(row: Pick<RaceRow, "secs" | "ctSecs">, c: Pick<RaceContest, "at"> | undefined): { start: string; finish: string } {
  if (!c?.at || row.secs === null) return { start: "", finish: "" };
  return { start: row.ctSecs !== null && row.ctSecs <= row.secs ? clockAt(c.at, row.secs - row.ctSecs) : "", finish: clockAt(c.at, row.secs) };
}
/** A finisher's place in their age group, "2/40": out of the group's finishers when the race names the group, else out of
 *  the organiser's own count (an); "" without a place, or without a group or a count. */
export function ageRank(row: Pick<RaceRow, "ag" | "ar" | "an">, s: ContestStats | undefined): string {
  if (row.ar === null || (!row.ag && !row.an)) return "";
  const n = (row.ag ? s?.ag[row.ag] : 0) || row.an;
  return `${row.ar}/${n || "?"}`;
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

/** One of the account's results (my_results' item, results_popup's `linked`): the link, the post, the contest, the row,
 *  and how many finished the contest (n; ng, nag: of the row's gender, of its age group). */
export type MyResult = ResultLink & {
  result: { id: number; event: string; eventAr: string; title: string; titleAr: string; date: string | null };
  contest: RaceContest; rowData: RaceRow; n: number | null; ng: number | null; nag: number | null;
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
    contest, rowData, n: placeOf(v.n), ng: placeOf(v.ng), nag: placeOf(v.nag),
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
/** What a result's card shows: the place, out of how many, and the time; a relay with one leg of the rider's shows that
 *  leg's place and time (the legs: the relay's own legs of the rider, [] for an individual). */
export function myFigures(x: MyResult): { place: number | null; n: number | null; time: string; legs: RaceLeg[] } {
  const legs = x.contest.team ? myLegs(x) : [];
  const one = legs.length === 1 ? legs[0] : null;
  return { place: one ? one.place : x.rowData.r, n: x.n, time: one ? one.time : x.rowData.t, legs };
}
/** A distance's name for personal bests: the contest's own (d / d_ar), else its name. */
export const distanceOf = (c: RaceContest, locale: string) => pick(locale, c.d, c.dAr) || contestName(c, locale);
export type PersonalBest = { time: string; secs: number; event: string; rid: number };
/** Personal bests, per distance: the best finish among the account's own races (not a relay's team time) and the best of
 *  each leg (a relay's own legs counted), from the linked results only; each with its event. */
export function personalBests(items: MyResult[], locale: string): { name: string; fin: PersonalBest | null; legs: { k: string; best: PersonalBest }[] }[] {
  const G = new Map<string, { fin: PersonalBest | null; legs: Map<string, PersonalBest> }>();
  for (const x of items) {
    if (x.status !== "linked") continue;
    const name = distanceOf(x.contest, locale), ev = pick(locale, x.result.event, x.result.eventAr);
    const g = G.get(name) ?? { fin: null, legs: new Map() };
    G.set(name, g);
    if (!x.contest.team && x.rowData.secs !== null && (!g.fin || x.rowData.secs < g.fin.secs)) g.fin = { time: x.rowData.t, secs: x.rowData.secs, event: ev, rid: x.result.id };
    for (const l of myLegs(x)) {
      const b = g.legs.get(l.k);
      if (l.secs !== null && (!b || l.secs < b.secs)) g.legs.set(l.k, { time: l.time, secs: l.secs, event: ev, rid: x.result.id });
    }
  }
  return [...G].map(([name, g]) => ({ name, fin: g.fin, legs: [...g.legs].map(([k, best]) => ({ k, best })).sort((a, b) => legAt([], a.k) - legAt([], b.k)) }))
    .filter((x) => x.fin || x.legs.length);
}

/** Account > My results' year (2026-12-08): this year's races (the account's results dated in it), the best overall place
 *  among them (null: none carries one) and the kilometres ridden this year (the This year board's figure, given; null
 *  when the account is not on it). Just the account's own numbers: never a count of anyone else. */
export function resultsYear(items: Pick<MyResult, "result" | "rowData">[], year: number, km: number | null): { year: number; races: number; best: number | null; km: number | null } {
  const mine = items.filter((x) => x.result.date?.startsWith(`${year}-`));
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
 *  one, and only a row with an id. */
export function mayClaim(d: RaceDetail, links: ResultLink[], row: RaceRow): boolean {
  return !!row.id && !links.some((m) => m.row === row.id) && !holdsIn(d, links, row.k);
}
/** "Is this you?": the rows of the account's name that the viewer may ask for. */
export function askRows(d: RaceDetail, links: ResultLink[], accountName: string): RaceRow[] {
  return findMine(d, accountName).filter((r) => mayClaim(d, links, r));
}

export type ClaimError = "signin" | "gone" | "members" | "legs" | "taken" | "declined" | "limit" | "generic";
/** result_claim's answer: {ok, status, link} or why not. */
export function readClaim(raw: unknown): { ok: true; status: LinkStatus; link: number } | { ok: false; error: ClaimError } {
  if (isObj(raw) && raw.ok === true) {
    const link = int(raw.link);
    if (link !== null) return { ok: true, status: statusOf(raw.status) ?? "claimed", link };
  }
  const e = isObj(raw) ? raw.error : null;
  return { ok: false, error: e === "signin" || e === "gone" || e === "members" || e === "legs" || e === "taken" || e === "declined" || e === "limit" ? e : "generic" };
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
