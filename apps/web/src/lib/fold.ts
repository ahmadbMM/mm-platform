import { toAsciiDigits } from "./digits";

// Text as this site's searches read it: the race results' (lib/results.ts) and the header's
// (components/site/SiteSearch.tsx). On its own, since the header is on every page and the results are not.

/** Lower case, no accents, the digits of any keyboard (Arabic, Persian, Hindi, Nepali, Bengali) as Latin ones. */
export const plain = (s: string): string => toAsciiDigits(s.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase());
/** `plain`, and Arabic whichever way it is spelled (the booking app's _dkXF, 2026-12-25): the alefs are one letter, a ta
 *  marbuta reads as a ha, an alef maqsura (and a hamza's seat) as a ya, and the tatweel is gone. "احمد" finds "أحمد". */
export function fold(s: string): string {
  return plain(s).replace(/ـ/g, "").replace(/ٱ/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
}
export const wordsOf = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** What someone typed in the header's search: all of it, and its words. */
export type Asked = { all: string; words: string[] };
/** Arabic's "the" and an English plural's s are dropped, so "الخزائن" finds "خزائن" and "lockers" a locker. */
const stem = (w: string) => /^ال.{3}/u.test(w) ? w.slice(2) : /^[a-z]{2,}[a-rt-z]s$/.test(w) ? w.slice(0, -1) : w;
/** Words of one or two letters are looked for only when nothing longer was typed ("cancel a ride" is cancel and ride). */
export function askedFor(q: string): Asked {
  const words = wordsOf(q).map(stem);
  const long = words.filter((w) => w.length > 2);
  return { all: fold(q).replace(/\s+/g, " ").trim(), words: long.length ? long : words };
}
/** One or two letters have to start a word: "ic" is no part of "price". */
const holds = (text: string, w: string) => w.length > 2 ? text.includes(w) : wordsOf(text).some((x) => x.startsWith(w));
/** How well a title and what goes with it (both folded) answer what was typed: 4 the title holds all that was typed, 3 every word of it,
 *  2 and 1 the same with the rest, and below that the share of its words found. */
export function matchScore(a: Asked, title: string, rest = ""): number {
  if (!a.words.length) return 0;
  if (holds(title, a.all)) return 4;
  if (a.words.every((w) => holds(title, w))) return 3;
  const both = `${title} ${rest}`;
  return holds(both, a.all) ? 2 : a.words.filter((w) => holds(both, w)).length / a.words.length;
}
/** The rows that answer, best first: those with every word typed or, when none has, those with the most of them (over half). */
export function bestOf<T>(rows: T[], score: (row: T) => number): T[] {
  const scored = rows.map((row) => ({ row, n: score(row) }));
  const top = scored.reduce((m, x) => Math.max(m, x.n), 0);
  return top <= 0.5 ? [] : scored.filter((x) => x.n >= Math.min(top, 1)).sort((x, y) => y.n - x.n).map((x) => x.row);
}
/** Where in a text what was typed first stands, counted in the text's own letters (folding drops some); -1 when it is not there. */
export function foundAt(text: string, a: Asked): number {
  let flat = "", i = 0;
  const at: number[] = [];
  for (const c of text) {
    const f = fold(c);
    for (let k = 0; k < f.length; k++) at.push(i);
    flat += f;
    i += c.length;
  }
  const whole = a.all ? flat.indexOf(a.all) : -1;
  const hits = whole >= 0 ? [whole] : a.words.map((w) => flat.indexOf(w)).filter((x) => x >= 0);
  return hits.length ? at[Math.min(...hits)] : -1;
}
