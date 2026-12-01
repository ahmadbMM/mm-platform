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
};
/** A whole post (result_get, results_popup's item): the card with its text, its places and its photo. */
export type ResultPost = ResultCard & { body: string; bodyAr: string; standings: Standing[]; photoUrl: string | null };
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
  return { ...c, photo: !!photoUrl, body: S(v.body), bodyAr: S(v.body_ar), standings: readStandings(v.standings), photoUrl };
}

/** results_list's answer: the cards, or null when it is not {ok: true}. */
export function readList(raw: unknown): ResultCard[] | null {
  if (!isObj(raw) || raw.ok !== true) return null;
  return (Array.isArray(raw.items) ? raw.items : []).map(readCard).filter((x): x is ResultCard => x !== null);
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
export function readPopup(raw: unknown): { item: ResultPost | null } | null {
  if (!isObj(raw) || raw.ok !== true) return null;
  return { item: readPost(raw.item) };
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
