import { rpc } from "./rpc-client";

// The names a rider is steered to while typing a profession or a company or school: the database's
// answer_suggestions (the agreed names staff set on the booking app's Tidy answers page first, then common
// answers, at most 400, in the order shown). Asked once per field per page load (again after a read that failed or brought nothing) and kept on the device for a
// day (localStorage mm-ans-sugg-<field>). Any failure (the function not there yet, no network) gives [], so
// the box is the plain box it always was.

export type AnswerField = "profession" | "workplace";

export const ANSWER_SUGG_TTL = 24 * 60 * 60 * 1000;
const MAX = 400;
const keyOf = (field: AnswerField) => `mm-ans-sugg-${field}`;
const asked = new Map<AnswerField, Promise<string[]>>();

/** Strings only, trimmed, no empties or repeats, at most 400, in the order given. */
export function cleanSuggestions(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of v) {
    if (typeof s !== "string") continue;
    const t = s.trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= MAX) break;
  }
  return out;
}

function readKept(field: AnswerField, now: number): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(field)) || "null") as { at?: unknown; list?: unknown } | null;
    if (!v || typeof v.at !== "number" || !Array.isArray(v.list) || now - v.at >= ANSWER_SUGG_TTL || v.at > now) return null;
    return cleanSuggestions(v.list);
  } catch {
    return null;
  }
}

function keep(field: AnswerField, list: string[], now: number) {
  try { localStorage.setItem(keyOf(field), JSON.stringify({ at: now, list })); } catch { /* storage refused: asked again next load */ }
}

/** The field's suggestions: the device's copy under a day old, or the database's answer; [] on any failure. */
export function answerSuggestions(field: AnswerField): Promise<string[]> {
  let p = asked.get(field);
  if (!p) {
    p = (async () => {
      const kept = readKept(field, Date.now());
      if (kept) return kept;
      try {
        const list = cleanSuggestions(await rpc<unknown>("answer_suggestions", { p_field: field }));
        if (list.length) keep(field, list, Date.now());
        return list;
      } catch {
        return [];
      }
    })();
    asked.set(field, p);
    // a read that failed or brought nothing is not remembered for the visit: the next box that opens asks again
    const mine = p;
    void mine.then((list) => { if (!list.length && asked.get(field) === mine) asked.delete(field); });
  }
  return p;
}

/** For tests: forget what this page load asked. */
export function resetAnswerSuggestions() {
  asked.clear();
}
