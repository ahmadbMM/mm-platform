// Victory Lap by Fitness Empire (the booking app, 2026-10-17; rentals migration 20261017210000): a hybrid
// fitness race at the Jeddah Corniche Circuit on 26 October 2026, run by Kamin Sports and booked in the
// booking app (ride_kind 'vlap', event_kind 'community', a paid ride at the session's own price, 150 SAR
// per athlete, VAT included). Its card shows to everyone; only Community members and Victory Lap tag
// holders may book it (vlap_member), and only they are told the price. Five races (Women's / Men's
// Singles, Women's / Men's / Mixed Doubles), four divisions (Sprint Open and Sprint Elite: 4 km; Open and
// Elite: 6.1 km; the 2nd edition's three are below). Every account books only itself: a Doubles team is two bookings joined by a team code
// (VL-XXXX). One Singles and one Doubles place per account at most, each its own ticket. Every athlete
// agrees that their details go to Kamin Sports (lib/share.ts), and a finished race (status done) earns the
// lap ring (victory_lap, lib/ride-record.ts). The plain rules, as the booking app's VL_* and _vl*, so they
// can be tested; the database (_vl_entry_guard) holds every rule that matters.
//
// The 2nd edition (the booking app, 2026-12-27; Kamin Sports' page: Saturday 2 January 2027): the same kind, look
// and machinery. The date says which edition it is (sessions.vl.ed, 2), and vlEdOf reads it off the session's
// settings or the session's id (VL_ED2_IDS names that date for a reader that holds no session row). Its divisions
// keep the entry's codes under the edition's own list, names and distances: so "Sprint" 4 km, op "Open" 6 km,
// el "Elite" 6 km (no Sprint Elite). Its finisher's badge is victory_lap_2 (lib/ride-record.ts).

export const VL_RACES = ["ws", "ms", "wd", "md", "xd"] as const;
export type VlRace = (typeof VL_RACES)[number];
export const VL_DIVS = ["so", "se", "op", "el"] as const;
export type VlDiv = (typeof VL_DIVS)[number];
export const VL_SHIRTS = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const VL_T5K = ["u20", "m2030", "o30"] as const;
export type VlT5k = (typeof VL_T5K)[number];
/** The Doubles races (VL_DBL): a team of two, joined by a code. */
const VL_DBL: readonly string[] = ["wd", "md", "xd"];
/** Each division's distance in km (VL_DIV_KM). */
export const VL_DIV_KM: Record<VlDiv, number> = { so: 4, se: 4, op: 6.1, el: 6.1 };
/** The 2nd edition's divisions (VL_DIVS2) and their distances (VL_DIV_KM2). */
export const VL_DIVS2: readonly VlDiv[] = ["so", "op", "el"];
const VL_DIV_KM2: Partial<Record<VlDiv, number>> = { so: 4, op: 6, el: 6 };
/** The 2nd edition's date (VL_ED2_IDS), for a reader without its session row. */
export const VL_ED2_IDS: readonly string[] = ["2027-01-02-vl"];
export type VlEd = 1 | 2;
/** The divisions' names, Kamin Sports' own: the booking app keeps them in English in every language but
 *  Arabic (vlDiv_*), so they are not translated here either - and "Elite" and "Open" would otherwise take
 *  the dictionaries' words for the Club's Elite tier and an open door. */
const VL_DIV_NAME: Record<"en" | "ar", Record<VlDiv, string>> = {
  en: { so: "Sprint Open", se: "Sprint Elite", op: "Open", el: "Elite" },
  ar: { so: "سبرنت مفتوح", se: "سبرنت النخبة", op: "مفتوح", el: "النخبة" },
};
/** The 2nd edition's own name for a division (vlDiv_sp): its Sprint is one division, not Open and Elite. */
const VL_DIV_NAME2: Record<"en" | "ar", Partial<Record<VlDiv, string>>> = { en: { so: "Sprint" }, ar: { so: "سبرنت" } };
/** A division's name in an edition (_vlDivTxt); the first edition's when none is given, which Arena Heros' two
 *  divisions read too (lib/arena.ts). */
export const vlDivNames = (locale: string, ed: VlEd = 1): Record<VlDiv, string> => {
  const l = locale === "ar" ? "ar" : "en";
  return ed === 2 ? { ...VL_DIV_NAME[l], ...VL_DIV_NAME2[l] } : VL_DIV_NAME[l];
};
export const vlDivName = (d: VlDiv, locale: string, ed: VlEd = 1): string => vlDivNames(locale, ed)[d];
/** A division's distance in km in an edition (_vlKmTxt): the 2nd edition's own, else the first's. */
export const vlDivKm = (d: VlDiv, ed: VlEd = 1): number => (ed === 2 ? VL_DIV_KM2[d] : undefined) ?? VL_DIV_KM[d];

const has = <T extends string>(all: readonly T[], v: unknown): v is T => typeof v === "string" && (all as readonly string[]).includes(v);
const obj = (v: unknown): Record<string, unknown> | null => {
  let o = v;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch { return null; } }
  return o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : null;
};

/** Which edition a date is (_vlEdOf): 2 when its settings say so (sessions.vl.ed, the raw value or vlConfig's
 *  answer) or its id is the 2nd edition's (VL_ED2_IDS), else 1. */
export function vlEdOf(vl: unknown, sessionId?: string | null): VlEd {
  return Number(obj(vl)?.ed) === 2 || (!!sessionId && VL_ED2_IDS.includes(sessionId)) ? 2 : 1;
}

/** A Doubles race (_vlIsDbl). */
export const vlIsDbl = (race: string | null | undefined): boolean => !!race && VL_DBL.includes(race);

/** An athlete's place (queue_entries.vl): the race, the division, the T-shirt, the 5 km time, the team
 *  code (Doubles) and whether they asked our team for a partner. */
export type VlEntry = { race: VlRace | null; div: VlDiv | null; shirt: string | null; t5k: VlT5k | null; team: string | null; pair: boolean };

/** queue_entries.vl as the ticket reads it (_vlOf): an object (or its JSON text), else null. A value the
 *  booking app would not take reads as none; a team code only on a Doubles race. */
export function vlEntry(v: unknown): VlEntry | null {
  const o = obj(v);
  if (!o) return null;
  const race = has(VL_RACES, o.race) ? o.race : null;
  const team = typeof o.team === "string" && /^VL-[A-Z0-9]{1,12}$/.test(o.team.trim().toUpperCase()) ? o.team.trim().toUpperCase() : null;
  const shirt = typeof o.shirt === "string" && has(VL_SHIRTS, o.shirt.trim().toUpperCase()) ? o.shirt.trim().toUpperCase() : null;
  return {
    race,
    div: has(VL_DIVS, o.div) ? o.div : null,
    shirt,
    t5k: has(VL_T5K, o.t5k) ? o.t5k : null,
    team: vlIsDbl(race) ? team : null,
    pair: vlIsDbl(race) && !team && (o.pair === true || o.pair === "true"),
  };
}

/** Which of an account's two places a booking is (_vlCat): 'd' Doubles, 's' Singles (a booking with no
 *  race yet counts as Singles). A Singles and a Doubles place on the same session are two tickets. */
export const vlCat = (e: Pick<VlEntry, "race"> | null | undefined): "s" | "d" => (e && vlIsDbl(e.race) ? "d" : "s");

/** Staff's words in a language ({en, ar, ...}), as sessions.vl holds them. */
export type VlWords = Record<string, string>;
/** The race's settings (sessions.vl, staff's; _vlCfg): the races and divisions open to book (all when
 *  unset), whether an athlete may ask for a partner, how to pay, and what goes to Kamin Sports. */
export type VlConfig = { races: VlRace[]; divs: VlDiv[]; pair: boolean; pay: VlWords; share: VlWords;
  /** 2 on a date of the 2nd edition; absent on the first. */
  ed?: 2;
  /** Where the race is registered and paid, on the organiser's own website (sessions.vl.pay_url, vlPayUrl); absent
   *  when the date holds no such link. */
  payUrl?: string };

const words = (v: unknown): VlWords => {
  const o = obj(v);
  return o ? Object.fromEntries(Object.entries(o).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
};

/** Paid on the organiser's own website (the booking app's _vlPayUrl, _vlKamin; Victory Lap 2nd Edition, 2026-12-28): a
 *  Victory Lap date whose settings hold an https link (sessions.vl.pay_url) asks for no ticket, transfer or receipt.
 *  Its last step is that link, to register and pay there, and MicroMobility takes no money for it: no price of ours,
 *  no "Free" and no total is said for it anywhere. Anything but an https address reads as no link, and the date
 *  behaves as the first edition. The members' discount code is in no row and no file: the database answers it to a
 *  signed-in Community member alone (customer_vl_code; lib/vl-ticket.ts vlCodeOf). */
export function vlPayUrl(vl: unknown): string {
  const o = obj(vl), u = o && typeof o.pay_url === "string" ? o.pay_url.trim() : o && typeof o.payUrl === "string" ? o.payUrl.trim() : "";
  return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : "";
}
/** Whether a date is paid on the organiser's website (_vlKamin): Victory Lap, with that link. */
export const vlKamin = (s: { kind: string; vl?: unknown } | null | undefined): boolean => !!s && s.kind === "vlap" && !!vlPayUrl(s.vl);

/** `sessionId` tells the edition when the settings do not (vlEdOf); a date with no divisions set has its
 *  edition's own. */
export function vlConfig(v: unknown, sessionId?: string | null): VlConfig {
  const o = obj(v) ?? {}, ed = vlEdOf(o, sessionId);
  const pick = <T extends string>(a: unknown, all: readonly T[]): T[] => (Array.isArray(a) ? all.filter((x) => a.includes(x)) : [...all]);
  return { races: pick(o.races, VL_RACES), divs: pick(o.divs, ed === 2 ? VL_DIVS2 : VL_DIVS), pair: o.pair !== false, pay: words(o.pay), share: words(o.share), ...(ed === 2 ? { ed } : {}), ...((u) => (u ? { payUrl: u } : {}))(vlPayUrl(o)) };
}

/** Staff's words in the reader's language (_vlWords): theirs in it, else their English, else "". */
export function vlWords(o: VlWords | null | undefined, locale: string): string {
  const v = o && (o[locale] || o.en);
  return typeof v === "string" ? v.trim() : "";
}

/** How to pay, as the booking step says it under the price (_vlPayLine): staff's words, else the page's
 *  own `fallback` ("Once booked, tell us whether you already have a ticket or buy one by bank transfer.";
 *  the ticket itself asks the question since 2026-10-23: lib/vl-ticket.ts). */
export const vlPayLine = (cfg: VlConfig | null | undefined, locale: string, fallback: string): string => vlWords(cfg?.pay, locale) || fallback;

/** What the share pop-up lists for Victory Lap (_vlShareItems): staff's exact list (sessions.vl.share,
 *  one item a line) once Kamin Sports gives it (`set`), else `fallback`, what the booking holds. Arena Heros'
 *  settings (lib/arena.ts) hold the same list the same way. */
export function vlShareItems(cfg: Pick<VlConfig, "share"> | null | undefined, locale: string, fallback: string[]): { items: string[]; set: boolean } {
  const own = vlWords(cfg?.share, locale);
  if (own) {
    const items = own.split(/\n+/).map((x) => x.replace(/^[\s\-•·*]+/, "").trim()).filter(Boolean);
    if (items.length) return { items, set: true };
  }
  return { items: fallback, set: false };
}
