import { readMyResult, readPost, type MyResult, type ResultPost } from "./results";

// After a race: one pop-up for those who raced, a dot on Results for everybody else (the owner, 2026-12-25; card 53, the
// booking app's _rsfRacePop and _rslDot; rentals migration 20261227180000). customer_race_news says what to show now:
//   race  {why: result | post | medal | all, post, links, medal, rids, lids, slugs}, or null. result: a result linked to
//         the account; post: the post of a race they finished; medal: a race's medal; all: a post staff show to everyone.
//   dot   a post meant to pop up that the account has not opened, newer than its last visit to Results.
// What was shown is remembered on the account (customer_race_seen), so another phone does not show it again. Until the
// migration is applied the site asks results_popup as before. Plain logic, so it can be tested.

export type RaceMedal = { slug: string; icon: string; color: string; name: string; nameAr: string; note: string; at: string; given: boolean };
export type RaceNews = { why: "result" | "post" | "medal" | "all"; post: ResultPost | null; links: MyResult[]; medal: RaceMedal | null; rids: number[]; lids: number[]; slugs: string[] };
/** What the browser gets: the news, the medal named in the page's language, the next race to book and the rider's first name. */
export type RaceShow = RaceNews & { next: { href: string; label: string } | null; first: string };

/** A race's medals, which this pop-up shows and My Account's own (BadgeCelebrate) then leaves alone. */
export const RACE_MEDALS: ReadonlySet<string> = new Set(["t100", "t100_sprint", "t100_run", "kaust_triathlon", "defe_5k", "rm_buildup", "victory_lap", "victory_lap_2"]);
/** The kinds that are races, for the button to the next one (the booking app's RSF_RACES). */
export const RACE_KINDS: ReadonlySet<string> = new Set(["vlap", "arena", "defe5k", "rm10k", "ktri", "t100r"]);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const S = (v: unknown, n = 200) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const SLUG = /^[a-z][a-z0-9_]{1,63}$/;
const ids = (v: unknown, n: number) => [...new Set((Array.isArray(v) ? v : []).map(Number).filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, n);
const slugs = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && SLUG.test(x)))].slice(0, 5);

function readMedal(v: unknown): RaceMedal | null {
  if (!isObj(v) || !SLUG.test(S(v.slug))) return null;
  return { slug: S(v.slug), icon: S(v.icon, 40), color: S(v.color, 20), name: S(v.name), nameAr: S(v.name_ar), note: S(v.note, 600), at: S(v.at, 40), given: v.given === true };
}

/** customer_race_news' answer; null for anything but {ok: true}. */
export function readRaceNews(raw: unknown): { race: RaceNews | null; dot: boolean } | null {
  if (!isObj(raw) || raw.ok !== true) return null;
  const r = raw.race, dot = raw.dot === true;
  if (!isObj(r)) return { race: null, dot };
  const why = r.why === "result" || r.why === "post" || r.why === "medal" || r.why === "all" ? r.why : null;
  const post = readPost(r.post), medal = readMedal(r.medal);
  if (!why || (why === "medal" ? !medal : !post)) return { race: null, dot };
  return { race: { why, post, medal, links: (Array.isArray(r.links) ? r.links : []).slice(0, 3).map(readMyResult).filter((x): x is MyResult => x !== null), rids: ids(r.rids, 5), lids: ids(r.lids, 10), slugs: slugs(r.slugs) }, dot };
}

/** What the browser says was shown ({rids, links, medals, tab}), cleaned; null when it says nothing. */
export function raceSeen(body: unknown): { p_rids: number[]; p_links: number[]; p_medals: string[]; p_tab: boolean } | null {
  const b = isObj(body) && isObj(body.seen) ? body.seen : null;
  if (!b) return null;
  const out = { p_rids: ids(b.rids, 5), p_links: ids(b.links, 10), p_medals: slugs(b.medals), p_tab: b.tab === true };
  return out.p_rids.length || out.p_links.length || out.p_medals.length || out.p_tab ? out : null;
}

/** Where this browser noted that My Account's pop-up had shown a medal (lib/badge-cheer.ts pickCheer), and what it wrote. */
export const medalNote = (m: Pick<RaceMedal, "slug" | "at" | "given">, who: string): [string, string] =>
  m.given ? [`mm_bdg_seen_${who}`, String(Date.parse(m.at) || "")] : [`mm_bdg_${m.slug}_${who}`, "1"];

/** How a post was reached, as an address of this site carries it (?via=): the database counts each way once (result_open). */
export const VIAS = ["pop", "dot", "menu", "mine", "link"] as const;
export type Via = (typeof VIAS)[number];
export const viaOf = (v: unknown): Via => { const s = Array.isArray(v) ? v[0] : v; return (VIAS as readonly unknown[]).includes(s) ? (s as Via) : "link"; };
export const withVia = (href: string, via: Via): string => (via === "link" ? href : `${href}${href.includes("?") ? "&" : "?"}via=${via}`);
