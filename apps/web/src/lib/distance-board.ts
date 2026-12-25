// The distance leaderboards (the booking app's distance-board.js, rentals migration 20261127180000; the user, 2026-11-27:
// a leaderboard of the longest single ride with badges that move to whoever rides further, shared on social media, then
// lifetime and this year, with distances riders add with a picture or a PDF as proof for staff to approve). Four boards
// (Longest ride, This month, Lifetime, This year), men and women apart; only members are ranked, and a row names a rider
// only by their full name (the user, 2026-11-28: "show all full names on the leaderboard", rentals 20261128150000; "Member"
// only when a name is missing). What the database answers, read safely,
// and what a claim may be, in a plain module the page, its routes and the tests share. Nothing about anyone else but the
// place, the distance and the name; no count of riders.
// A proof is what a badge request takes (lib/badge-request.ts proofKind): a JPEG, PNG or WebP picture or a PDF as a
// data: URL, 3 MB at most.
import { NAME_MAX, PROOF_MAX, proofKind } from "./badge-request";
import { fill } from "@/i18n/tx";
import { ltrNum, type ShareSubject } from "./share-picture";
import { arFew } from "@/lib/ar-count";
import { toAsciiDigits } from "./digits";

/** The boards (the Results section, 2026-12-08, rentals migration 20261208160000): the four distance boards, then Most rides
 *  this month and this year (finished bike sessions) and the Saturday streak (Saturday rides in a row). */
export const BOARDS = ["longest", "month", "lifetime", "year", "rides_month", "rides_year", "streak"] as const;
export type Board = (typeof BOARDS)[number];
/** The four boards counted in kilometres (Add a distance, the medal, kilometres and miles). */
export const KM_BOARDS = ["longest", "month", "lifetime", "year"] as const;
export type KmBoard = (typeof KM_BOARDS)[number];
export const isKmBoard = (b: Board): b is KmBoard => (KM_BOARDS as readonly string[]).includes(b);
/** The boards' groups as the pills show them: Distance, Rides, Streak. */
export const BOARD_GROUPS: { g: "dist" | "rides" | "streak"; boards: Board[] }[] = [
  { g: "dist", boards: ["longest", "month", "year", "lifetime"] }, { g: "rides", boards: ["rides_month", "rides_year"] }, { g: "streak", boards: ["streak"] },
];
/** What a board counts in: kilometres, rides, Saturdays. */
export type BoardUnit = "km" | "rides" | "sat";
export const unitOf = (b: Board): BoardUnit => (isKmBoard(b) ? "km" : b === "streak" ? "sat" : "rides");
/** Men, women, or everyone ranked together ("all", the user, 2026-11-28: "add a all genders leaderboard"; rentals
 *  20261128170000; the podium medals stay per gender). */
export type BoardGender = "male" | "female" | "all";
/** The age filter (p_age): every age (null), under 30, 30-39, 40-49, 50 and over. */
export const AGES = ["u30", "30s", "40s", "50p"] as const;
export type BoardAge = (typeof AGES)[number];
export const isBoard = (v: unknown): v is Board => typeof v === "string" && (BOARDS as readonly string[]).includes(v);
export const asBoard = (v: unknown): Board => (isBoard(v) ? v : "longest");
export const asGender = (v: unknown): BoardGender => (v === "female" || v === "all" ? v : "male");
export const asAge = (v: unknown): BoardAge | null => (typeof v === "string" && (AGES as readonly string[]).includes(v) ? (v as BoardAge) : null);
/** A search on a board (p_q): two letters at least, 60 at most; null for none. */
export function boardQuery(v: unknown): string | null {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) : "";
  return [...s].length >= 2 ? s : null;
}
/** The board a visitor opens on without ?g=: a signed-in rider their own gender's, anyone else (or an account with none on
 *  file) everyone together (the booking app's _dbdOpen). */
export const startGender = (accountGender: unknown): BoardGender => (accountGender === "female" || accountGender === "male" ? accountGender : "all");

/** The page's own address, and the address a share picture prints at its foot (the website's, as every picture the site
 *  draws prints micromobility.sa where the booking app prints its own). */
export const BOARD_PATH = "/results?part=leaderboards";
export const BOARD_LINK = "micromobility.sa/leaderboard";
/** The old address (/leaderboard), which goes on to the Leaderboards part keeping its ?b= and ?g=. */
export const OLD_BOARD_PATH = "/leaderboard";
/** The Leaderboards part of Results on a board, a gender and an age group (each left out when not given). */
export function boardHref(o: { b?: Board | null; g?: BoardGender | null; a?: BoardAge | null } = {}): string {
  return BOARD_PATH + (o.b ? `&b=${o.b}` : "") + (o.g ? `&g=${o.g}` : "") + (o.a ? `&a=${o.a}` : "");
}

/** One row of a board: its rank (equal figures share one), the figure (v: km, rides or Saturdays; km on the distance
 *  boards), the rider's full name (null: "Member"), the Longest ride medal 1-3, whether it is the signed-in rider's own, and
 *  the place it held when the week began (pr; null: none to compare, as with an age group or All). */
export type BoardRow = { r: number; v: number; km: number | null; name: string | null; medal: 1 | 2 | 3 | null; mine: boolean; pr: number | null };
/** The signed-in rider on a board: their place and figure when ranked (r null: not on it), the gap to the next higher
 *  figure (null at the top), the place at the week's start, whether they are a member, their gender and age group. */
export type BoardMe = { r: number | null; v: number | null; km: number | null; next: number | null; pr: number | null; member: boolean; gender: "male" | "female" | null; age: BoardAge | null };
/** distance_board's answer: the first rows (50), the rows around the rider (past the top 10), the search's matches (null:
 *  no search), and the rider's own. No count of riders. */
export type BoardAnswer = { board: Board; gender: BoardGender; age: BoardAge | null; unit: BoardUnit; rows: BoardRow[]; near: BoardRow[]; hits: BoardRow[] | null; me: BoardMe | null };

export type Claim = {
  id: number; kind: "ride" | "total"; km: number; /** null: entered by staff with no date (2026-11-28) */ d: string | null; from: string | null;
  status: "pending" | "approved" | "declined"; source: "claim" | "staff"; reply: string | null; at: string;
};
/** customer_distances: the rider's best single ride, lifetime and this year's kilometres, the switch, membership, the
 *  medal they hold, and their own distances (waiting, entered by staff, or answered in the last 90 days). */
export type MyDistances = { best: number | null; at: string | null; lifetime: number; year: number; member: boolean; medal: 1 | 2 | 3 | null; claims: Claim[];
  /** the database reads a GPX file as a proof (rentals 20261228110000); absent before that */
  gpx?: true };

/** The Longest ride medals: [the medal's drawing, its colour] (the booking app's DBD_MEDAL; Medal.tsx RACE lr1-3). */
export const BOARD_MEDAL: Record<1 | 2 | 3, [string, string]> = { 1: ["lr1", "gold"], 2: ["lr2", "silver"], 3: ["lr3", "orange"] };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const medalOf = (v: unknown): 1 | 2 | 3 | null => (v === 1 || v === 2 || v === 3 ? v : null);
const day = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : null);
/** A name as a row shows it: never with dashes or underscores (the owner's rule: names without dashes), 80 letters at most. */
export function boardName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/[-_‐-―]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return s || null;
}

function readRows(v: unknown, max: number): BoardRow[] {
  const rows: BoardRow[] = [];
  for (const x of (Array.isArray(v) ? v : []).slice(0, max) as Record<string, unknown>[]) {
    const r = num(x?.r), km = num(x?.km), v0 = num(x?.v) ?? km, pr = num(x?.pr);
    if (r == null || v0 == null || r < 1) continue;
    rows.push({ r: Math.round(r), v: v0, km, name: boardName(x.name), medal: medalOf(x.medal), mine: x.mine === true, pr: pr != null && pr >= 1 ? Math.round(pr) : null });
  }
  return rows;
}
/** distance_board's answer; null for anything but {ok: true, rows: [...]}. */
export function readBoard(v: unknown): BoardAnswer | null {
  const a = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!a || a.ok !== true || !Array.isArray(a.rows)) return null;
  const board = asBoard(a.board);
  const m = a.me && typeof a.me === "object" ? (a.me as Record<string, unknown>) : null;
  const pos = (x: unknown) => { const n = num(x); return n != null && n >= 1 ? Math.round(n) : null; };
  const r = m ? pos(m.r) : null;
  const me: BoardMe | null = m ? {
    r, v: r != null ? num(m.v) ?? num(m.km) : null, km: r != null ? num(m.km) : null,
    next: r != null && num(m.next) != null && (num(m.next) as number) > 0 ? num(m.next) : null, pr: r != null ? pos(m.pr) : null,
    member: m.member !== false, gender: m.gender === "female" || m.gender === "male" ? m.gender : null, age: asAge(m.age),
  } : null;
  const unit: BoardUnit = a.unit === "km" || a.unit === "rides" || a.unit === "sat" ? a.unit : unitOf(board);
  return { board, gender: asGender(a.gender), age: asAge(a.age), unit, rows: readRows(a.rows, 50), near: readRows(a.near, 20), hits: Array.isArray(a.hits) ? readRows(a.hits, 20) : null, me };
}
/** Whether an answer is the database's sign-in refusal ({ok: false, error: "signin"}, or the older "token"). */
export function isSigninRefusal(v: unknown): boolean {
  const e = v && typeof v === "object" ? (v as Record<string, unknown>).error : null;
  return e === "signin" || e === "token";
}

/** The movement since the week began (pr, the place then; r, now): up (a positive number of places), down (negative), or
 *  nothing (null: the same place, or no place to compare). */
export function moveOf(r: number, pr: number | null): number | null {
  if (pr == null) return null;
  const d = pr - r;
  return d === 0 ? null : d;
}

/** The board's own figure in its unit: "90 km · 55.9 mi", "17 rides" ("1 ride"), "9 Saturdays" ("1 Saturday"). */
export function figureText(unit: BoardUnit, v: number, w: { km: string; mi: string; ride1: string; rides: string; sat1: string; sats: string }, wrap: (s: string) => string = (s) => s): string {
  if (unit === "km") return kmMi(v, w, wrap);
  const n = Math.round(v);
  // a language that counts in two forms writes both, "many|3 to 10" (Arabic: "11 رحلة", "5 رحلات")
  const form = (tpl: string) => { const [many, few] = tpl.split("|"); return few && arFew(n) ? few : many; };
  return unit === "rides" ? (n === 1 ? fill(w.ride1, wrap("1")) : fill(form(w.rides), wrap(String(n)))) : n === 1 ? fill(w.sat1, wrap("1")) : fill(form(w.sats), wrap(String(n)));
}

/** The place the rider passes next: the rank of the nearest higher figure (their own + next) among the rows read; null when
 *  they lead, have no gap, or that row is not among them. */
export function nextPlace(me: BoardMe | null, rows: BoardRow[]): number | null {
  if (!me || me.r == null || me.v == null || me.next == null) return null;
  const want = me.v + me.next;
  const hit = rows.find((x) => Math.abs(x.v - want) < 1e-6 && x.r < (me.r as number));
  return hit ? hit.r : null;
}
/** "12 km more to pass #25", "1 more ride to pass #4", "3 more Saturdays to pass #2"; null when there is nothing to pass. */
export function nextLine(unit: BoardUnit, me: BoardMe | null, rows: BoardRow[], w: { nextKm: string; nextRide1: string; nextRides: string; nextSat1: string; nextSats: string }): string | null {
  const at = nextPlace(me, rows);
  if (at == null || !me?.next) return null;
  const n = me.next;
  if (unit === "km") return fill(w.nextKm, kmNum(n), String(at));
  const k = Math.round(n);
  return unit === "rides" ? fill(k === 1 ? w.nextRide1 : w.nextRides, String(k), String(at)) : fill(k === 1 ? w.nextSat1 : w.nextSats, String(k), String(at));
}

/** The podium (ranks 1-3 among the first three rows) and the rows after it up to the 10th: what the board shows first. */
export function boardTop(rows: BoardRow[]): { podium: BoardRow[]; rest: BoardRow[] } {
  const podium = rows.slice(0, 3).filter((x) => x.r <= 3);
  return { podium, rest: rows.slice(podium.length, 10) };
}

/** my_board_places' answer: the account's place and figure on each board it is on (its own gender's); null for anything
 *  but {ok: true}. */
export type BoardPlace = { board: Board; r: number; v: number; unit: BoardUnit };
export function readPlaces(v: unknown): { member: boolean; gender: "male" | "female" | null; places: BoardPlace[] } | null {
  const a = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!a || a.ok !== true) return null;
  const places: BoardPlace[] = [];
  for (const x of (Array.isArray(a.places) ? a.places : []).slice(0, 20) as Record<string, unknown>[]) {
    const r = num(x?.r), val = num(x?.v);
    if (!isBoard(x?.board) || r == null || r < 1 || val == null || places.some((p) => p.board === x.board)) continue;
    places.push({ board: x.board, r: Math.round(r), v: val, unit: x.unit === "km" || x.unit === "rides" || x.unit === "sat" ? x.unit : unitOf(x.board) });
  }
  places.sort((p, q) => BOARDS.indexOf(p.board) - BOARDS.indexOf(q.board));
  return { member: a.member !== false, gender: a.gender === "female" || a.gender === "male" ? a.gender : null, places };
}

const KIND = new Set(["ride", "total"]), STATUS = new Set(["pending", "approved", "declined"]), SOURCE = new Set(["claim", "staff"]);
/** customer_distances' answer; null for a refusal or anything else. */
export function readMine(v: unknown): MyDistances | null {
  const a = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!a || a.ok !== true) return null;
  const claims: Claim[] = [];
  for (const x of (Array.isArray(a.claims) ? a.claims : []) as Record<string, unknown>[]) {
    const id = num(x?.id), km = num(x?.km), d = day(x?.d);
    if (id == null || km == null || !KIND.has(String(x.kind)) || !STATUS.has(String(x.status)) || !SOURCE.has(String(x.source))) continue;
    claims.push({
      id, kind: x.kind as Claim["kind"], km, d, from: day(x.from), status: x.status as Claim["status"], source: x.source as Claim["source"],
      reply: typeof x.reply === "string" && x.reply.trim() ? x.reply.trim() : null, at: typeof x.at === "string" ? x.at : "",
    });
  }
  return {
    best: num(a.best), at: day(a.at), lifetime: num(a.lifetime) ?? 0, year: num(a.year) ?? 0,
    member: a.member !== false, medal: medalOf(a.medal), claims, ...(a.gpx === true ? { gpx: true as const } : {}),
  };
}

/** A distance as the page writes it: a whole number without its point, else one decimal; Latin digits in every language
 *  (the booking app's _dbdNum). */
export function kmNum(v: unknown): string {
  const n = Math.round((Number(v) || 0) * 10) / 10;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
/** Kilometres to miles (the booking app's DBD_MI). */
export const MI_PER_KM = 0.621371;
/** A distance in kilometres and miles, "90 km · 55.9 mi" (the user, 2026-11-28: "show the mileage in miles and km in the
 *  leaderboard"; the booking app's _dbdKm): each to one decimal, a whole number without its point. `num` wraps each number
 *  (ltrNum on the share picture, to keep its order in a right-to-left line). */
export function kmMi(v: unknown, w: { km: string; mi: string }, num: (s: string) => string = (s) => s): string {
  const k = Number(v) || 0;
  return `${fill(w.km, num(kmNum(k)))} · ${fill(w.mi, num(kmNum(k * MI_PER_KM)))}`;
}
/** A typed number: Arabic, Persian, Hindi, Nepali and Bengali digits and a comma or the Arabic point for the point are read too (_dbdRead); a
 *  thousands grouping ("1,500", the Arabic "١٬٥٠٠") is read as the whole number, not as a point. */
export function readKm(v: unknown): number {
  let s = toAsciiDigits(String(v == null ? "" : v)).trim();
  s = /^\d{1,3}([,٬]\d{3})+$/.test(s) ? s.replace(/[,٬]/g, "") : s.replace(/[٫,]/g, ".");
  return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}

/** No maximum for a ride or a total (the user, 2026-11-28: "dont put a maximum limit for kms per one ride"): 99,999 km is
 *  only the column's own room. */
export const CLAIM_MAX = 99_999;
export const NOTE_MAX = 300;
const YMD = /^\d{4}-\d\d-\d\d$/;
export type ClaimForm = { kind: "ride" | "total"; km: string; d: string; from: string; proof: string | null };
/** What the claim's form says before it sends (the booking app's _dbdClaimSend): the distance, the dates (none after today;
 *  a total's start not after its end), then the proof. Null when it may go. */
export function claimProblem(f: ClaimForm, today: string): "eKm" | "eDate" | "eProof" | null {
  const km = readKm(f.km);
  if (!(km >= 1 && km <= CLAIM_MAX)) return "eKm";
  if (!YMD.test(f.d) || f.d > today || (f.kind === "total" && (!YMD.test(f.from) || f.from > f.d))) return "eDate";
  if (!f.proof) return "eProof";
  return null;
}

/** A claim's proof: what a badge request takes, or a GPX file (rentals 20261228110000; a database before it refuses one as
 *  "proof", and the form offers it only when customer_distances says the database reads it). */
export const claimProof = (v: unknown): boolean =>
  !!proofKind(v) || (typeof v === "string" && v.length <= PROOF_MAX && /^data:application\/gpx\+xml;base64,[A-Za-z0-9+/]+=*$/.test(v));

export type ClaimArgs = { p_kind: "ride" | "total"; p_km: number; p_date: string; p_from: string | null; p_note: string | null; p_proof: string; p_proof_name: string | null };
/** The claim a page posts, read safely ({kind, km, date, from?, note?, proof, proofName?}); null when it cannot be one.
 *  The database checks the rest again (customer_distance_claim). */
export function claimBody(body: unknown): ClaimArgs | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b || (b.kind !== "ride" && b.kind !== "total")) return null;
  const km = typeof b.km === "number" ? b.km : readKm(b.km);
  if (!Number.isFinite(km) || km <= 0 || km > CLAIM_MAX) return null;
  if (typeof b.date !== "string" || !YMD.test(b.date)) return null;
  const from = b.kind === "total" ? (typeof b.from === "string" && YMD.test(b.from) ? b.from : null) : null;
  if (b.kind === "total" && !from) return null;
  if (!claimProof(b.proof)) return null;
  const note = typeof b.note === "string" ? b.note.trim().slice(0, NOTE_MAX) || null : null;
  const name = typeof b.proofName === "string" ? b.proofName.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(-NAME_MAX) : "";
  return { p_kind: b.kind, p_km: Math.round(km * 10) / 10, p_date: b.date, p_from: from, p_note: note, p_proof: b.proof as string, p_proof_name: name || null };
}

/** customer_distance_claim's refusal, as the route says it; "generic" for anything it does not name. */
export function claimRefusal(v: unknown): "signin" | "km" | "date" | "proof" | "limit" | "generic" {
  const e = v && typeof v === "object" ? (v as Record<string, unknown>).error : null;
  return e === "token" ? "signin" : e === "km" || e === "date" || e === "proof" || e === "limit" ? e : "generic";
}
/** The claim's refusal as the form words it (the booking app's: the same four, else Something went wrong); a
 *  GPX file refused is one no ride could be read in. */
export const refusalWord = (e: unknown, gpx = false): "eKm" | "eDate" | "eProof" | "eGpx" | "eLimit" | "eNet" =>
  e === "km" ? "eKm" : e === "date" ? "eDate" : e === "proof" || e === "invalid" ? (gpx ? "eGpx" : "eProof") : e === "limit" ? "eLimit" : "eNet";

/** The share picture of the rider's place (the booking app's _dbdShare, drawn as its badge-share.js kind 'dist'): the
 *  board's name, the figure (kilometres and miles, rides or Saturdays), the place with the board's men or women, the
 *  Longest ride medal held (else the road), and the leaderboard's address at its foot. Its numbers keep their order inside
 *  a right-to-left line. */
export function boardSubject(b: Board, g: BoardGender, r: number, v: number, medal: 1 | 2 | 3 | null,
  w: Record<"longest" | "monthP" | "lifetimeP" | "yearP" | "km" | "mi" | "men" | "women", string> & Partial<Record<"rides_month" | "rides_year" | "streak" | "ride1" | "rides" | "sat1" | "sats", string>>): ShareSubject {
  const m = b === "longest" && medal ? BOARD_MEDAL[medal] : null;
  const unit = unitOf(b);
  const label = b === "month" ? w.monthP : b === "lifetime" ? w.lifetimeP : b === "year" ? w.yearP : b === "longest" ? w.longest : w[b] ?? w.longest;
  const name = unit === "km" ? kmMi(v, w, ltrNum)
    : figureText(unit, v, { km: w.km, mi: w.mi, ride1: w.ride1 ?? "{0}", rides: w.rides ?? "{0}", sat1: w.sat1 ?? "{0}", sats: w.sats ?? "{0}" }, ltrNum);
  return {
    label, name, level: g === "all" ? ltrNum(`#${r}`) : `${ltrNum(`#${r}`)} · ${g === "female" ? w.women : w.men}`, date: "",
    medal: m ? { icon: m[0], color: m[1] } : { icon: "road", color: "green" }, chip: null, file: `micromobility-${b.replace("_", "-")}`, foot: BOARD_LINK,
  };
}
