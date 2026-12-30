// Each kind of session's drawn mark, and the Saturday ride's two routes, as the booking app draws them (app.src.html
// KIND_IC and its _CU glyphs, _satRouteSvg; the owner's picks on its theming page, 2026-11-13). Drawn, never a picture or
// a character: the marks take the colour they sit in (the kind's ink on its tint), and the route turns round for Arabic.

/** The booking app's glyph for each kind (KIND_IC): people for the Saturday ride, the water for the pool, a lotus for yoga, a runner for the runs, and so on; a bike for anything else. */
const GLYPH: Record<string, string> = {
  people: "M3.4 19.4c.6-3.2 2.8-5 5.6-5s5 1.8 5.6 5M15.2 5.9a3 3 0 0 1 0 5.6M17.6 14.6c1.7.6 2.8 2.2 3.1 4.8",
  wave: "M2.8 9.2c1.5-1.3 3.1-1.3 4.6 0s3.1 1.3 4.6 0 3.1-1.3 4.6 0 3.1 1.3 4.6 0M2.8 14.8c1.5-1.3 3.1-1.3 4.6 0s3.1 1.3 4.6 0 3.1-1.3 4.6 0 3.1 1.3 4.6 0",
  flag: "M5.4 21V3.8M5.4 4.4h11.8l-2.4 4 2.4 4H5.4",
  run: "M13.9 8.1l-2.5 4.9 3 2.4-.9 4.9M11.4 13l-3 1.6-2.6-1.2M13.6 8.6l-3.1.7-1.6 2.1M13.6 8.6l2.6 2.4 2.6-.6",
  lotus: "M12 4.6c-2.1 2.8-2.1 7 0 10.4 2.1-3.4 2.1-7.6 0-10.4zM12 15c-1.5-3.3-4.4-5.1-7.8-5.1.2 3.7 3.4 5.6 7.8 5.1zM12 15c1.5-3.3 4.4-5.1 7.8-5.1-.2 3.7-3.4 5.6-7.8 5.1zM4.6 18.6h14.8",
  bike: "M5.9 15.6L9.4 8.7l2.3 6.9zM9.4 8.7h6.4l-4.1 6.9M15.8 8.7l2.3 6.9M9.4 8.7L8.9 6.6M7.5 6.6h3M15.8 8.7l-.7-2.5h2.7",
  // the booking app's _CU.barn: a gabled barn on the ground, its door crossed
  barn: "M3.5 20.5V10L12 4l8.5 6v10.5M2.5 20.5h19M9 20.5v-6h6v6M9 14.5l6 6M15 14.5l-6 6",
  // the booking app's glyphs since 2026-12-30: the Jeddah fountain, a workshop's list, AlUla's rocks, a drop, a star, a brush
  fount: "M12 18V5M12 8C9 6 6.5 8.5 6.5 13M12 8c3-2 5.5.5 5.5 5M4 19.5h16",
  plan: "M7 5h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM9 3v4M15 3v4M9 13l2 2 4-4",
  hill: "M3 19L10 7l4 6 2-3 5 9z",
  drop: "M12 3.4s-6.1 6.7-6.1 11a6.1 6.1 0 0 0 12.2 0c0-4.3-6.1-11-6.1-11z",
  // the Saturday ride's (2026-12-30): two speech bubbles
  talk: "M4 5h11v7H9l-3 2.5V12H4zM18 9h2v7h-2v2.5L15 16h-4v-1.5",
  star: "M12 2.6 14.47 9.2 21.51 9.51 15.99 13.9 17.88 20.69 12 16.8 6.12 20.69 8.01 13.9 2.49 9.51 9.53 9.2Z",
  brush: "M19.4 3.4a1.9 1.9 0 0 1 2.7 2.7l-8.6 8.6-2.7-2.7z M10.2 12.6c-2.1-.2-3.9 1.4-4.1 3.5-.1 1.4-.8 2.4-2.3 2.9 1.2 1.1 2.7 1.6 4.3 1.5 2.6-.2 4.6-2.4 4.5-5z",
  // KAUST Triathlon Transport's (2026-12-02): a bus from the front
  bus: "M5 17.5V6.2A2.2 2.2 0 0 1 7.2 4h9.6A2.2 2.2 0 0 1 19 6.2v11.3M5 17.5h14M5 11.5h14M8.5 4v7.5M15.5 4v7.5M7 17.5v2M17 17.5v2M8 14.6h.1M16 14.6h.1",
};
/** The circles some glyphs have, beside their paths. */
const DOTS: Record<string, [number, number, number][]> = {
  people: [[9, 8.6, 3.1]], run: [[14.9, 4.6, 1.9]], bike: [[5.9, 15.6, 3.9], [18.1, 15.6, 3.9]],
};
/** One symbol a kind, the same on every screen (the owner, 2026-12-30; the booking app's KIND_IC). */
const KIND_GLYPH: Record<string, string> = {
  saturday: "talk", wed: "fount", fri: "flag", jcc: "bike", swim: "wave", workshop: "plan", yoga: "lotus", farm: "barn", paint: "brush", blood: "drop",
  event: "star", testride: "bike", tyouth: "star", petromin: "drop", vlap: "flag", t100r: "flag", alula: "hill", ktri: "wave", ktbus: "bus",
  runher: "run", defe5k: "run", rm10k: "run", snd96: "flag", arena: "flag",
};

export function KindIcon({ kind, size = 16, className = "" }: { kind: string; size?: number; className?: string }) {
  const g = KIND_GLYPH[kind] ?? "bike";
  return (
    <svg className={`mm-ic k-ic${className ? ` ${className}` : ""}`} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {(DOTS[g] ?? []).map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} />)}
      <path d={GLYPH[g]} />
    </svg>
  );
}

/** The route's words, ready in the page's language: the two groups' distances ("20 km", "40 km") and the three places. */
export type RouteWords = { beg: string; int: string; start: string; begPlace: string; intPlace: string };

/** The Saturday ride's two routes as one line (the booking app's _satRouteSvg, the owner's pick D1): the start, the
 *  beginners' turn at the Jeddah Yacht Club, the intermediates' turn before the Marine Sciences roundabout, and the way
 *  back dotted. It turns round for Arabic and Urdu; the place names sit on two rows so the longest never meet. The date's
 *  text says the same in words, so the drawing is hidden from a screen reader. */
export function SatRoute({ w, rtl }: { w: RouteWords; rtl: boolean }) {
  const X = (x: number) => (rtl ? 320 - x : x);
  const A = (a: "start" | "middle" | "end") => (rtl ? (a === "start" ? "end" : a === "end" ? "start" : a) : a);
  const pill = (x: number, y: number, txt: string) => (
    <g className="sr-pill"><rect x={X(x) - 22} y={y} width="44" height="15" rx="7.5" /><text x={X(x)} y={y + 10.8} textAnchor="middle">{txt}</text></g>
  );
  const lb = (x: number, y: number, a: "start" | "middle" | "end", txt: string) => <text className="sr-lb" x={X(x)} y={y} textAnchor={A(a)}>{txt}</text>;
  return (
    <svg className="sr-route" viewBox="0 0 320 86" direction="ltr" aria-hidden="true" focusable="false">
      <path className="sr-back" d={`M${X(16)} 52 C${X(70)} 52 ${X(110)} 58 ${X(150)} 56 S${X(250)} 50 ${X(296)} 50`} />
      <path className="sr-ln" d={`M${X(16)} 42 C${X(70)} 42 ${X(110)} 34 ${X(150)} 36 S${X(250)} 44 ${X(296)} 38`} />
      <circle className="sr-st" cx={X(16)} cy="42" r="5" /><circle className="sr-tn" cx={X(150)} cy="36" r="4.2" /><circle className="sr-tn" cx={X(296)} cy="38" r="4.2" />
      {pill(150, 10, w.beg)}{pill(296, 12, w.int)}
      {lb(150, 71, "middle", w.begPlace)}{lb(6, 84, "start", w.start)}{lb(314, 84, "end", w.intPlace)}
    </svg>
  );
}
