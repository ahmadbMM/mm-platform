import { toAsciiDigits } from "./digits";
import { VL_DIVS, VL_RACES, VL_SHIRTS, VL_T5K, vlIsDbl, type VlConfig, type VlDiv, type VlEd, type VlRace, type VlT5k } from "./vlap";

// Victory Lap's athlete step of the booking (the owner's pick 36, 2026-12-30): the plain rules, as the booking app's own
// (_vlPanelHtml, _vlPeek, _vlStepNext, _vlEntryVl), shared by the step (components/xp/XpVlap.tsx) and the booking route so
// both read every answer the same way. The database holds every rule (_vl_entry_guard): nothing here lets a place through.

export type VlGender = "male" | "female";
/** Athletes are 16 and over on race day. */
export const VL_MIN_AGE = 16;
/** Whose a race is; Mixed Doubles is anyone's. */
export const VL_RACE_G: Record<VlRace, VlGender | null> = { ws: "female", wd: "female", ms: "male", md: "male", xd: null };

/** What each division asks at each station, as Kamin Sports publishes it (VL_WORK, VL_WORK2): the station, metres or reps,
 *  the women's weight and the men's. */
type Work = readonly (readonly ["ski" | "bbj" | "wb" | "carry" | "row", number, number?, number?])[];
const VL_WORK: Record<VlEd, Partial<Record<VlDiv, Work>>> = {
  1: {
    so: [["ski", 500], ["wb", 50, 3, 6], ["bbj", 50]], se: [["ski", 1000], ["wb", 100, 6, 9], ["bbj", 100]],
    op: [["ski", 500], ["wb", 100, 3, 6], ["bbj", 50], ["carry", 200, 6, 12], ["row", 500]],
    el: [["ski", 1000], ["wb", 100, 6, 9], ["bbj", 100], ["carry", 200, 12, 20], ["row", 1000]],
  },
  2: {
    so: [["ski", 500], ["bbj", 50], ["wb", 50, 4, 6]],
    op: [["ski", 500], ["bbj", 50], ["carry", 200, 9, 18], ["row", 500], ["wb", 100, 4, 6]],
    el: [["ski", 1000], ["bbj", 100], ["carry", 200, 18, 25], ["row", 1000], ["wb", 100, 6, 9]],
  },
};
/** The stations in a line (_vlWorkTxt): the athlete's own weights, or both while the gender is not known. */
export function vlWorkText(d: VlDiv, ed: VlEd, g: VlGender | null, w: Record<"ski" | "bbj" | "wb" | "carry" | "row" | "reps" | "metres" | "kg" | "women" | "men", string>): string {
  const of = (tpl: string, n: number) => tpl.replace("{0}", n >= 1000 ? n.toLocaleString("en-US") : String(n));
  return (VL_WORK[ed][d] ?? []).map(([k, n, f, m]) => {
    const kg = f === undefined || m === undefined ? "" : g ? ` · ${of(w.kg, g === "female" ? f : m)}` : ` (${w.women} ${of(w.kg, f)} / ${w.men} ${of(w.kg, m)})`;
    return `${w[k]} ${of(k === "wb" ? w.reps : w.metres, n)}${kg}`;
  }).join(" · ");
}

/** A team code as typed, as the database reads it (_vlCode, _race_code_norm): "vl 4k7q", "4K7Q" and "VL-4K7Q" are one. */
export function vlCodeNorm(v: string): string {
  const x = toAsciiDigits(v).toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^VL/, "").slice(0, 8);
  return x ? `VL-${x}` : "";
}
export const vlCodeOk = (v: string): boolean => /^VL-[A-Z0-9]{4,8}$/.test(v);

/** A team's code, read before joining it (vl_team_peek): its race and division, the partner's first name, whom it needs. */
export type VlPeek = { code: string; race: VlRace; div: VlDiv; partner: string; need: VlGender | null };
export type VlForm = { gender: VlGender | null; race: VlRace | null; mode: "new" | "join" | "pair"; code: string; peek: VlPeek | null; div: VlDiv | null; shirt: string | null; t5k: VlT5k | null };
export const VL_EMPTY: VlForm = { gender: null, race: null, mode: "new", code: "", peek: null, div: null, shirt: null, t5k: null };
export const vlJoining = (f: VlForm): boolean => vlIsDbl(f.race) && f.mode === "join";
/** The races the athlete may pick: the date's own, less the other gender's. */
export const vlRacesFor = (cfg: Pick<VlConfig, "races">, g: VlGender | null): VlRace[] => cfg.races.filter((r) => !g || !VL_RACE_G[r] || VL_RACE_G[r] === g);

export type VlMissing = "gender" | "race" | "join" | "need" | "div" | "shirt" | "other";
/** The first thing missing on the race's part of the step, in the booking app's order (_vlStepNext), or null. `gender`: the
 *  account's, else the one picked. */
export function vlMissing(f: VlForm, gender: VlGender | null): VlMissing | null {
  if (!gender) return "gender";
  if (!f.race) return "race";
  if (vlJoining(f)) {
    if (!f.peek) return "join";
    if (f.peek.need && f.peek.need !== gender) return "need";
  } else if (!f.div) return "div";
  if (!f.shirt) return "shirt";
  const g = VL_RACE_G[f.race];
  return g && g !== gender ? "other" : null;
}

/** What the booking sends for the place (_vlEntryVl): a join takes the team's race and division, and the database fills in a
 *  new team's code. */
export type VlSend = { race: VlRace; div: VlDiv; shirt: string; t5k?: VlT5k; join?: string; pair?: true };
export function vlSend(f: VlForm): VlSend | null {
  const p = vlJoining(f) ? f.peek : null, race = p?.race ?? f.race, div = p?.div ?? f.div;
  if (!race || !div || !f.shirt || (vlJoining(f) && !p)) return null;
  return { race, div, shirt: f.shirt, ...(f.t5k ? { t5k: f.t5k } : {}), ...(p ? { join: p.code } : vlIsDbl(race) && f.mode === "pair" ? { pair: true as const } : {}) };
}
/** The request's `kind.vl`, cleaned: null for anything the step would not send. */
export function readVlSend(v: unknown): VlSend | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const one = <T extends string>(all: readonly T[], x: unknown): T | null => all.find((k) => k === x) ?? null;
  const race = one(VL_RACES, o.race), div = one(VL_DIVS, o.div), shirt = one(VL_SHIRTS, o.shirt), t5k = one(VL_T5K, o.t5k);
  const join = typeof o.join === "string" ? vlCodeNorm(o.join) : "";
  if (!race || !div || !shirt || (o.join !== undefined && (!vlCodeOk(join) || !vlIsDbl(race)))) return null;
  return { race, div, shirt, ...(t5k ? { t5k } : {}), ...(join ? { join } : vlIsDbl(race) && o.pair === true ? { pair: true as const } : {}) };
}
