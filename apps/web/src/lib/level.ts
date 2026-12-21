/**
 * Who a ride suits (the booking app's _lvl*, 2026-12-21; the user: "add a suitable for, experience level tiers on ride cards
 * such as open sports day and friday ride and saturday ride ... choose difficulty/experience level for beginners separately
 * than for intermediates"). Staff set it in the booking app; it is kept in the session's bike_slots:
 *   _lvl  {<group>: {t, d, p, ce, ca, en, ar}}  one entry per group on the Saturday ride (beg, int) and the Friday Ride
 *         (f60, f80), else one entry "all". t: tiers from LVL_TIERS; d: difficulty 1-5; p: average pace km/h; ce/ca: the
 *         card's own words (said on the cards instead of tiers and difficulty); en/ar: a note for Details. All optional.
 *   _lvlh 1 keeps it off the cards (Details only).
 * A Friday Ride date that is one ride (_one, lib/more.ts, 2026-12-21) has no options: its one entry is "all".
 * The words are given by the caller (the page's tx), so this file stays pure.
 */
import { isOneRide } from "./more";

export const LVL_TIERS = ["first", "beg", "int", "adv", "exp"] as const;
export type LvlTier = (typeof LVL_TIERS)[number];
export type Lvl = { t: LvlTier[]; d: number; p: number; ce: string; ca: string; en: string; ar: string };
export type LvlWords = {
  tiers: Record<LvlTier, string>;
  /** Easy .. Very hard, index 1-5 (0 unused). */
  diff: string[];
  /** "{0} to {1}" */
  range: string;
  /** "About {0} km/h" */
  pace: string;
  suits: string; difficulty: string; paceK: string; note: string;
  /** Intl locale for the list of tiers that are not one run. */
  intl: string;
  ar: boolean;
};
export type LvlView = {
  /** The cards' line, or null (none set, or Details only). */
  card: string | null;
  /** The hardest group's difficulty for the meter (0: none). */
  max: number;
  /** Details rows: k, the meter's difficulty, the line and the note. */
  facts: { k: string; d: number; v: string; note: string | null }[];
  /** What each group's pill adds after its distance. */
  pills: Record<string, string>;
};

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

export function lvlClean(o: unknown): Lvl | null {
  if (!o || typeof o !== "object") return null;
  const x = o as Record<string, unknown>;
  const d = Math.round(Number(x.d)), p = Number(String(x.p ?? "").replace(",", "."));
  const r: Lvl = {
    t: Array.isArray(x.t) ? LVL_TIERS.filter((y) => (x.t as unknown[]).includes(y)) : [],
    d: d >= 1 && d <= 5 ? d : 0,
    p: p >= 3 && p <= 80 ? Math.round(p * 10) / 10 : 0,
    ce: str(x.ce, 60), ca: str(x.ca, 60), en: str(x.en, 200), ar: str(x.ar, 200),
  };
  return r.t.length || r.d || r.p || r.ce || r.ca || r.en || r.ar ? r : null;
}

function slotsOf(slots: unknown): Record<string, unknown> {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  return o && typeof o === "object" ? (o as Record<string, unknown>) : {};
}

/** A session's groups for its levels: the ride's own, else the one "all" (a one-ride Friday date's too). */
export function lvlGroups(kind: string, slots?: unknown): string[] {
  return kind === "saturday" ? ["beg", "int"] : kind === "fri" && !isOneRide(kind, slots) ? ["f60", "f80"] : ["all"];
}

/** The entries staff set, in the ride's group order. */
export function lvlList(kind: string, slots: unknown): [string, Lvl][] {
  const L = slotsOf(slots)._lvl;
  if (!L || typeof L !== "object") return [];
  return lvlGroups(kind, slots).map((g) => [g, lvlClean((L as Record<string, unknown>)[g])] as [string, Lvl | null]).filter((x): x is [string, Lvl] => !!x[1]);
}

const pick = (w: LvlWords, en: string, ar: string) => (w.ar ? ar || en : en || ar);
const fill = (s: string, ...a: string[]) => s.replace(/\{(\d+)\}/g, (m, i) => a[Number(i)] ?? m);

/** A run of two or more tiers as "Beginners to Advanced", else a list. */
export function lvlTiersText(ts: LvlTier[], w: LvlWords): string {
  const ix = ts.map((x) => LVL_TIERS.indexOf(x)).filter((i) => i >= 0).sort((a, b) => a - b);
  if (!ix.length) return "";
  if (ix.length > 1 && ix[ix.length - 1] - ix[0] === ix.length - 1) return fill(w.range, w.tiers[LVL_TIERS[ix[0]]], w.tiers[LVL_TIERS[ix[ix.length - 1]]]);
  const names = ix.map((i) => w.tiers[LVL_TIERS[i]]);
  try { return new Intl.ListFormat(w.intl, { type: "conjunction" }).format(names); } catch { return names.join(", "); }
}

function diffText(lo: number, hi: number, w: LvlWords): string {
  if (!lo) return "";
  return lo === hi ? w.diff[lo] : fill(w.range, w.diff[lo], w.diff[hi]);
}

/** Everything a page says about a session's level, or null when staff set none. groupNames names each group for Details. */
export function lvlView(kind: string, slots: unknown, w: LvlWords, groupNames: Record<string, string> = {}): LvlView | null {
  const l = lvlList(kind, slots);
  if (!l.length) return null;
  const ds = l.map(([, L]) => L.d).filter(Boolean), max = ds.length ? Math.max(...ds) : 0;
  let card: string | null = null;
  if (!slotsOf(slots)._lvlh) {
    const own = l.map(([, L]) => pick(w, L.ce, L.ca)).filter(Boolean);
    card = own.length === l.length
      ? [...new Set(own)].join(" · ")
      : [lvlTiersText([...new Set(l.flatMap(([, L]) => L.t))], w), ds.length ? diffText(Math.min(...ds), max, w) : ""].filter(Boolean).join(" · ") || null;
  }
  const facts: LvlView["facts"] = [];
  const pace = (p: number) => (p ? fill(w.pace, String(p)) : "");
  if (lvlGroups(kind, slots).length > 1) {
    for (const [g, L] of l) {
      const parts = [lvlTiersText(L.t, w), L.d ? w.diff[L.d] : "", pace(L.p)].filter(Boolean);
      const v = parts.length ? parts.join(" · ") : pick(w, L.ce, L.ca), note = pick(w, L.en, L.ar) || null;
      if (v || note) facts.push({ k: groupNames[g] ?? g, d: parts.length ? L.d : 0, v, note });
    }
  } else {
    const L = l[0][1];
    const s = lvlTiersText(L.t, w) || pick(w, L.ce, L.ca);
    if (s) facts.push({ k: w.suits, d: 0, v: s, note: null });
    if (L.d) facts.push({ k: w.difficulty, d: L.d, v: w.diff[L.d], note: null });
    if (L.p) facts.push({ k: w.paceK, d: 0, v: pace(L.p), note: null });
    const n = pick(w, L.en, L.ar);
    if (n) facts.push({ k: w.note, d: 0, v: n, note: null });
  }
  const pills: Record<string, string> = {};
  for (const [g, L] of l) {
    const v = L.d ? w.diff[L.d] : lvlTiersText(L.t, w);
    if (v) pills[g] = v;
  }
  return { card, max, facts, pills };
}

/** The keys a session keeps for its level, for a page to read later (lib/rides.ts): with _one on a one-ride Friday date, so
 *  its one entry is read; null when staff set none. */
export function lvlSlotsOf(kind: string, slots: unknown): { _lvl: unknown; _lvlh?: number; _one?: number } | null {
  if (!lvlList(kind, slots).length) return null;
  const o = slotsOf(slots);
  return { _lvl: o._lvl, ...(o._lvlh ? { _lvlh: 1 } : {}), ...(isOneRide(kind, slots) ? { _one: 1 } : {}) };
}
