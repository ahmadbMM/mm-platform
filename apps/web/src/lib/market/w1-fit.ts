import { sizeFor } from "../booking-manage";
import { MK_SIZES_MAX } from "./core";

// "Fits my height" (round 2, K15): a visitor types their height once (kept in this browser), the bike listings in
// their size say "Fits you", and a filter shows only those. The size is the owner's own chart, by bike type, as the
// booking app and the website's booking pages read it (lib/booking-manage.ts sizeFor: Road's chart, or Hybrid's for
// a Hybrid or a Mountain bike; 144 cm and under is a kids' bike, with no frame size). Browser-safe, no server.
//   A seller writes a frame size as they like ("M", "54", "54cm", "17 in"), so a size is matched by its letter and by
// the numbers that letter usually is: a road frame in centimetres, a mountain or city frame in inches.

export const W1_FIT_MIN = 100;
export const W1_FIT_MAX = 250;
/** Where this browser keeps the height (centimetres, as digits). */
export const W1_FIT_KEY = "mk-height";

/** A height as typed or as an address carries it: whole centimetres 100..250 (Arabic and Persian digits read as
 *  Western ones); null for anything else. */
export function w1Height(v: unknown): number | null {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
  const d = s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
  if (!/^\d{3}$/.test(d)) return null;
  const n = Number(d);
  return n >= W1_FIT_MIN && n <= W1_FIT_MAX ? n : null;
}

/** Which chart a bike's product type reads: "road" for road, gravel and time-trial bikes, "hybrid" for mountain, city
 *  and electric bikes (the booking app's Hybrid and Mountain), none for kids', folding and BMX bikes and anything that
 *  is not a bike. */
export type W1Chart = "road" | "hybrid";
export function w1ChartOf(category: string | null | undefined): W1Chart | null {
  const m = /^cycling-bike-([a-z]+)$/.exec(category ?? "");
  if (!m) return null;
  if (m[1] === "road" || m[1] === "gravel" || m[1] === "tt") return "road";
  if (m[1] === "mountain" || m[1] === "city" || m[1] === "electric") return "hybrid";
  return null;
}

// the numbers a frame letter usually is: a road frame in centimetres, a mountain or city frame in inches
const ROAD_CM: Record<string, number[]> = { XS: [47, 48, 49, 50], S: [51, 52, 53], M: [54, 55, 56], L: [57, 58], XL: [59, 60, 61] };
const HYBRID_IN: Record<string, number[]> = { XS: [13, 14], S: [15, 16], M: [17, 18], L: [19, 20, 21] };

/** The frame sizes that fit this height on one chart, lower case: the letter and its usual numbers. None for a kids'
 *  height (144 cm and under). */
export function w1FitSizes(height: number, chart: W1Chart): string[] {
  const letter = sizeFor(height, chart === "hybrid" ? "Hybrid" : "Road");
  if (!letter) return [];
  const nums = (chart === "road" ? ROAD_CM : HYBRID_IN)[letter] ?? [];
  return [letter.toLowerCase(), ...nums.map(String)];
}

/** What the filter sends market_browse as p.sizes: the chosen type's chart's sizes, else both charts' sizes for this
 *  height, none twice, MK_SIZES_MAX at most (the letter first). Empty for a kids' height: the filter then asks for nothing it cannot match. */
export function w1BrowseSizes(height: number, chart: W1Chart | null = null): string[] {
  // a chosen bike type reads its own chart alone, as its cards' "Fits you" does (w1Fits)
  if (chart) return w1FitSizes(height, chart).slice(0, MK_SIZES_MAX);
  const road = w1FitSizes(height, "road"), hybrid = w1FitSizes(height, "hybrid");
  const out = [...new Set([road[0], hybrid[0], ...road.slice(1), ...hybrid.slice(1)].filter((x): x is string => !!x))];
  return out.slice(0, MK_SIZES_MAX);
}

/** A frame size as a seller wrote it, the way it is matched: lower case, without a unit ("54 cm" is "54", "17in" and
 *  17" are "17"). */
export const w1SizeKey = (v: string | null | undefined): string => (v ?? "").trim().toLowerCase().replace(/\s*(?:cm|in|inch|inches|"|”)$/, "").trim();

/** Whether a bike listing fits this height: its type has a chart and its frame size is one of that chart's sizes for
 *  the height. False for anything else (no height, no size, not a charted bike). */
export function w1Fits(height: number | null, category: string | null | undefined, size: string | null | undefined): boolean {
  const chart = w1ChartOf(category);
  const key = w1SizeKey(size);
  if (height === null || !chart || !key) return false;
  return w1FitSizes(height, chart).includes(key);
}
