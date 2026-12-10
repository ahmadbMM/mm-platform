import type { ReactNode } from "react";
import { readFav, type Sport } from "@/lib/results";

// The Results rework's small parts (2026-12-10; the booking app's rider-results.js): a sport's icon, a favourite's star, a
// race's picture on its row, and the ask that stars a race. The icons are the site's own drawings (no emoji anywhere).

const SPORT_PATHS: Record<Sport, ReactNode> = {
  // three rings in a row: swim, bike, run
  triathlon: <><circle cx="5.5" cy="12" r="3" /><circle cx="12" cy="12" r="3" /><circle cx="18.5" cy="12" r="3" /></>,
  duathlon: <><circle cx="8" cy="12" r="3.6" /><circle cx="16" cy="12" r="3.6" /></>,
  // a wave, and a ring over it
  aquathlon: <><circle cx="12" cy="8" r="3.2" /><path d="M3 17c2 0 2-1.6 4.5-1.6S10 17 12 17s2-1.6 4.5-1.6S19 17 21 17" /></>,
  running: <><circle cx="15" cy="4.6" r="1.8" /><path d="M13.2 8.4l-3.6 1.8-.9 3.2M13.2 8.4l2.6 3 3.2.6M12.8 8.8l-1.2 5 3 2.8.4 4.4M11.6 13.8l-2.4 3.4-3.6.4" /></>,
  cycling: <><circle cx="6" cy="16" r="3.5" /><circle cx="18" cy="16" r="3.5" /><path d="M6 16l4-7h5l3 7M10 9l4 7M8.5 6.5H11M15 9l-1-3h2.2" /></>,
  swimming: <><circle cx="16.5" cy="7" r="1.8" /><path d="M4 12.5l5-3 3.6 3M3 18c2 0 2-1.6 4.5-1.6S10 18 12 18s2-1.6 4.5-1.6S19 18 21 18" /></>,
  fitness: <path d="M4 9.5v5M7 7v10M17 7v10M20 9.5v5M7 12h10" />,
  other: <path d="M5.4 21V3.8M5.4 4.4h11.8l-2.4 4 2.4 4H5.4" />,
};
/** A sport's icon; a race that names no sport has the results' flag. */
export const SportIcon = ({ sport, size = 20 }: { sport: Sport | null; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {SPORT_PATHS[sport ?? "other"]}
  </svg>
);
/** A favourite's star: filled when the race is one. */
export const StarIcon = ({ on, size = 20 }: { on: boolean; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  </svg>
);
/** A cross (cancel, close). */
export const CrossIcon = ({ size = 16 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
);
/** A race's picture on its row: its small picture, else its sport's icon on a tile. */
export const RaceThumb = ({ thumb, sport }: { thumb: string | null; sport: Sport | null }) => (thumb
  ? <img className="rs-thumb" src={thumb} alt="" decoding="async" />
  : <span className="rs-thumb rs-thumb-ic"><SportIcon sport={sport} /></span>);

/** Stars a race, or takes the star back (/api/account/results/fav): "ok", "absent" (a database without favourites: no
 *  star is drawn again), "signin" (the session ended) or "fail". */
export async function postFav(rid: number, on: boolean): Promise<"ok" | "absent" | "signin" | "fail"> {
  try {
    const res = await fetch("/api/account/results/fav", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ rid, on }) });
    const body: unknown = await res.json().catch(() => null);
    if (body && typeof body === "object" && (body as { error?: unknown }).error === "absent") return "absent";
    const a = readFav(body);
    return a.ok && a.fav === on ? "ok" : !a.ok && a.error === "signin" ? "signin" : "fail";
  } catch { return "fail"; }
}
