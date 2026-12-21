/**
 * More about a ride (the booking app's _more and _one, 2026-12-21; the user, for the Friday Ride of 25 December: "modify next
 * friday ride to include following details ... and add new fields based on the message here"). Staff set it in the booking
 * app; it is kept in the session's bike_slots, beside _time, _km and _lvl:
 *   _one  1 on a Friday Ride: the date is one ride, no options to pick (no f60/f80; its bookings carry no ride group), over
 *         its one distance, _km.all. Future Friday dates without it keep the two options.
 *   _more {el, hr, be, ba, me, ma, ie, ia}, every part optional: el the elevation gain in metres (1-9000), hr the ride time
 *         in hours (0.5-24, in halves), be/ba what to bring, me/ma a note on the meeting point, ie/ia what is important,
 *         each in English and Arabic.
 * An Arabic page reads the Arabic, else the English; every other language the English, else the Arabic (as lib/level.ts).
 * The words are given by the caller (the page's tx), so this file stays pure.
 */
export type More = { el: number; hr: number; be: string; ba: string; me: string; ma: string; ie: string; ia: string };

export type MoreWords = {
  /** "{0} km" */
  km: string;
  /** "{0} m elevation gain", said after the distance on a ride without groups */
  elevGain: string;
  /** "Elevation gain", its own row on a ride with groups, and "{0} m" its value */
  elevK: string; metres: string;
  /** "Ride time", "About 1 hour", "About {0} hours" */
  timeK: string; hour1: string; hours: string;
  /** Arabic's own forms: two hours, and a whole 3 to 10 hours ("{0} ساعات"); absent in every other language. */
  hour2?: string; hoursFew?: string;
  bring: string; important: string;
  ar: boolean;
};

export type MoreView = {
  /** The meeting point's note, a second line under where it is; null when none. */
  meet: string | null;
  /** The Distance row's value: the one distance and the elevation gain on a ride without groups, else the distance given. */
  distance: string | null;
  /** Rows before the level's: the elevation gain on a ride with groups, the ride time. */
  facts: { k: string; v: string }[];
  /** Rows after the level's: what to bring, and what is important (said strong). */
  after: { k: string; v: string; strong?: boolean }[];
};

export function slotsOf(slots: unknown): Record<string, unknown> {
  let o: unknown = slots;
  if (typeof o === "string") {
    try { o = JSON.parse(o); } catch { o = null; }
  }
  return o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : {};
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");

export function moreClean(o: unknown): More | null {
  if (!o || typeof o !== "object") return null;
  const x = o as Record<string, unknown>;
  const el = Number(x.el), h = Number(x.hr), hr = h >= 0.5 && h <= 24 ? Math.round(h * 2) / 2 : 0; // the range as given, then to the half hour
  const r: More = {
    el: Number.isInteger(el) && el >= 1 && el <= 9000 ? el : 0,
    hr,
    be: str(x.be, 200), ba: str(x.ba, 200), me: str(x.me, 120), ma: str(x.ma, 120), ie: str(x.ie, 200), ia: str(x.ia, 200),
  };
  return r.el || r.hr || r.be || r.ba || r.me || r.ma || r.ie || r.ia ? r : null;
}

/** A session's _more, cleaned; null when it carries none. */
export const moreOf = (slots: unknown): More | null => moreClean(slotsOf(slots)._more);

/** A Friday Ride date that is one ride (_one), with no options to pick. */
export function isOneRide(kind: string | null | undefined, slots: unknown): boolean {
  if (kind !== "fri") return false;
  const v = slotsOf(slots)._one;
  return v === 1 || v === true || v === "1";
}

/** The one distance staff gave a ride (_km.all), from just above 0 to 500 km; null when none. */
export function kmAllOf(slots: unknown): number | null {
  const k = slotsOf(slots)._km;
  const v = k && typeof k === "object" ? Number((k as Record<string, unknown>).all) : NaN;
  return v > 0 && v <= 500 ? v : null;
}

const pick = (w: Pick<MoreWords, "ar">, en: string, ar: string) => (w.ar ? ar || en : en || ar);
const fill = (s: string, ...a: string[]) => s.replace(/\{(\d+)\}/g, (m, i) => a[Number(i)] ?? m);
const num = (n: number) => String(Math.round(n * 100) / 100);

/** "About 3 hours"; on an Arabic page its own forms for one, two and a whole 3 to 10. */
export function hoursText(h: number, w: MoreWords): string {
  if (h === 1) return w.hour1;
  if (h === 2 && w.hour2) return w.hour2;
  if (Number.isInteger(h) && h >= 3 && h <= 10 && w.hoursFew) return fill(w.hoursFew, num(h));
  return fill(w.hours, num(h));
}

/** What Details say from _more. `groups`: the ride has groups (the Saturday ride, a two-option Friday Ride); `km`: its one
 *  distance (_km.all); `distance`: a distance the page already says (a run's), kept as it is. */
export function moreView(more: More | null, o: { groups: boolean; km: number | null; distance?: string | null }, w: MoreWords): MoreView {
  const m = more ?? { el: 0, hr: 0, be: "", ba: "", me: "", ma: "", ie: "", ia: "" };
  const facts: MoreView["facts"] = [], after: MoreView["after"] = [];
  let distance = o.distance ?? null;
  if (o.groups) {
    if (m.el) facts.push({ k: w.elevK, v: fill(w.metres, num(m.el)) });
  } else {
    distance = [distance ?? (o.km ? fill(w.km, num(o.km)) : ""), m.el ? fill(w.elevGain, num(m.el)) : ""].filter(Boolean).join(" · ") || null;
  }
  if (m.hr) facts.push({ k: w.timeK, v: hoursText(m.hr, w) });
  const bring = pick(w, m.be, m.ba), imp = pick(w, m.ie, m.ia);
  if (bring) after.push({ k: w.bring, v: bring });
  if (imp) after.push({ k: w.important, v: imp, strong: true });
  return { meet: pick(w, m.me, m.ma) || null, distance, facts, after };
}
