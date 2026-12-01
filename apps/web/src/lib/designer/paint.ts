// The designer's preview: a studio photo of the white DA54, repainted. Each angle has four layer files cut from the
// photo (scripts/designer): the photo itself; `a` (red: where the paint is, green: which part of the frame - 0 frame,
// 100 fork, 200 rear stays, blue: the paint's own light and shade with the logos painted out); `b` (the black logos:
// red down tube, green fork, blue the DA54 marks); `c` (red the saddle, green the bar tape, blue their light).
// A colour is multiplied by the photo's shading, so the tubes keep their form; logos, stripes and patterns go on top.
// Pure arithmetic on pixel arrays: the page draws the result on a canvas and the tests run it without one.
import { colorOf, type Angle } from "./config";
import type { Design } from "./design";

export type Layers = {
  w: number; h: number;
  base: Uint8ClampedArray; a: Uint8ClampedArray; b: Uint8ClampedArray; c: Uint8ClampedArray;
  /** The pixels anything is drawn on, and the paint's left and right ends. */
  idx: Uint32Array; minX: number; maxX: number;
  patterns: Map<string, Float32Array>;
};

/** The four layers of one angle, ready to paint: which pixels matter, found once. */
export function prepare(w: number, h: number, base: Uint8ClampedArray, a: Uint8ClampedArray, b: Uint8ClampedArray, c: Uint8ClampedArray): Layers {
  const hit: number[] = [];
  let minX = w, maxX = 0;
  for (let i = 0, n = w * h; i < n; i++) {
    const k = i * 4;
    if (a[k] > 0) { const x = i % w; if (x < minX) minX = x; if (x > maxX) maxX = x; hit.push(i); }
    else if (b[k] | b[k + 1] | b[k + 2] | c[k] | c[k + 1]) hit.push(i);
  }
  return { w, h, base, a, b, c, idx: Uint32Array.from(hit), minX, maxX: Math.max(maxX, minX + 1), patterns: new Map() };
}

type RGB = [number, number, number];
export const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ── Patterns: 0 is the paint's own colour, 1 the pattern's colour ──
function hash(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const p = hash(ix, iy, seed), q = hash(ix + 1, iy, seed), r = hash(ix, iy + 1, seed), s = hash(ix + 1, iy + 1, seed);
  return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v;
}
const fbm = (x: number, y: number, seed: number) => (noise(x, y, seed) + 0.5 * noise(x * 2, y * 2, seed + 1) + 0.25 * noise(x * 4, y * 4, seed + 2)) / 1.75;
/** Distances to the nearest and the second nearest of a scatter of points, one per cell. */
function cells(x: number, y: number, seed: number): [number, number] {
  const ix = Math.floor(x), iy = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i + hash(ix + i, iy + j, seed), cy = iy + j + hash(ix + i, iy + j, seed + 7);
    const d = Math.hypot(cx - x, cy - y);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return [f1, f2];
}
export function patternAt(pattern: string, x: number, y: number, along: number): number {
  switch (pattern) {
    case "ice": { const [f1, f2] = cells(x / 30, y / 30, 11); return f2 - f1 < 0.07 ? 0.95 : 0.3 * fbm(x / 22, y / 22, 3); }
    case "camo": return fbm(x / 62, y / 62, 21) > 0.56 ? 1 : fbm(x / 44 + 40, y / 44 + 9, 34) > 0.58 ? 0.5 : 0;
    case "marble": return Math.pow(1 - Math.abs(Math.sin(x * 0.03 + y * 0.011 + 5.5 * fbm(x / 85, y / 85, 5))), 7);
    case "splatter": return cells(x / 21, y / 21, 41)[0] < 0.2 || cells(x / 9, y / 9, 43)[0] < 0.13 ? 1 : 0;
    case "fade": return smooth(0.12, 0.88, along);
    case "carbon": return ((Math.floor((x + y) / 3) + (Math.floor((x - y) / 3) >> 1)) & 1) ? 0.5 : 0.12;
    default: return 0;
  }
}
function patternFor(L: Layers, angle: Angle, pattern: string): Float32Array | null {
  if (pattern === "none") return null;
  const key = `${angle.id}:${pattern}`;
  let p = L.patterns.get(key);
  if (!p) {
    p = new Float32Array(L.idx.length);
    const span = L.maxX - L.minX;
    for (let j = 0; j < L.idx.length; j++) {
      const i = L.idx[j], x = i % L.w, y = (i - x) / L.w;
      const t = (x - L.minX) / span;
      p[j] = patternAt(pattern, x, y, angle.frontRight ? 1 - t : t);
    }
    L.patterns.set(key, p);
  }
  return p;
}

// ── Finishes: how the photo's shading becomes the paint's ──
type Finish = { gamma: number; lift: number; spec: number; sparkle: number };
const FINISH: Record<string, Finish> = {
  gloss: { gamma: 1.25, lift: 0, spec: 34, sparkle: 0 },
  satin: { gamma: 1.05, lift: 0.05, spec: 15, sparkle: 0 },
  matte: { gamma: 0.8, lift: 0.14, spec: 4, sparkle: 0 },
  metallic: { gamma: 1.35, lift: 0, spec: 46, sparkle: 16 },
};
const WHITE = 246; // the white frame's brightest paint in the photos

/** How far into a stripe a pixel is (0 outside, 1 inside), across the bands of this angle. */
function stripeAt(angle: Angle, stripes: string, x: number, y: number): number {
  if (stripes === "none") return 0;
  let cov = 0;
  for (const b of angle.bands) {
    const px = x - b.x, py = y - b.y;
    if (Math.abs(px * -b.dy + py * b.dx) > 64) continue; // across the tube: only this tube's own width
    const t = px * b.dx + py * b.dy;
    const band = (c: number, half: number) => clamp01(half - Math.abs(t - c) + 0.5);
    const v = stripes === "one" ? band(0, 9) : stripes === "two" ? Math.max(band(-10, 5.5), band(10, 5.5)) : Math.max(band(-13, 3.5), band(0, 3.5), band(13, 3.5));
    if (v > cov) cov = v;
  }
  return cov;
}

/** Paints `d` on one angle's photo into `out` (RGBA, the layers' size). */
export function render(L: Layers, d: Design, angle: Angle, out: Uint8ClampedArray): void {
  out.set(L.base);
  const { a, b, c, idx, w } = L;
  const zone: RGB[] = [rgb(colorOf(d.c1).hex), rgb(colorOf(d.scheme === "one" ? d.c1 : d.c2).hex), rgb(colorOf(d.scheme === "one" ? d.c1 : d.scheme === "two" ? d.c2 : d.c3).hex)];
  const pc = rgb(colorOf(d.pc).hex), sc = rgb(colorOf(d.sc).hex), la = rgb(colorOf(d.la).hex), ld = rgb(colorOf(d.ld).hex);
  const saddle = d.saddleColor === "blk" ? null : rgb(colorOf(d.saddleColor).hex);
  const tape = d.tape === "blk" ? null : rgb(colorOf(d.tape).hex);
  const fin = FINISH[d.finish] ?? FINISH.gloss;
  const shade = new Float32Array(256), spec = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    const s = Math.min(v / WHITE, 1.06);
    shade[v] = fin.lift + (1 - fin.lift) * Math.pow(s, fin.gamma);
    spec[v] = fin.spec * Math.pow(Math.min(s, 1), 8);
  }
  const pat = patternFor(L, angle, d.pattern);
  const striped = d.stripes !== "none";
  for (let j = 0; j < idx.length; j++) {
    const i = idx[j], k = i * 4;
    let r = out[k], g = out[k + 1], bl = out[k + 2];
    const alpha = a[k] / 255;
    if (alpha > 0) {
      const z = a[k + 1] >= 150 ? 2 : a[k + 1] >= 50 ? 1 : 0;
      let cr = zone[z][0], cg = zone[z][1], cb = zone[z][2];
      if (pat) { const p = pat[j]; if (p > 0) { cr += (pc[0] - cr) * p; cg += (pc[1] - cg) * p; cb += (pc[2] - cb) * p; } }
      if (striped) {
        const x = i % w, cov = stripeAt(angle, d.stripes, x, (i - x) / w);
        if (cov > 0) { cr += (sc[0] - cr) * cov; cg += (sc[1] - cg) * cov; cb += (sc[2] - cb) * cov; }
      }
      const cl = a[k + 2], v = shade[cl];
      // a dark paint shows its highlights; a light one already carries them in its shading
      let hl = spec[cl] * (1 - 0.6 * ((0.299 * cr + 0.587 * cg + 0.114 * cb) / 255));
      if (fin.sparkle) { const x = i % w; if (hash(x, (i - x) / w, 97) > 0.9) hl += fin.sparkle * v; }
      r += (cr * v + hl - r) * alpha; g += (cg * v + hl - g) * alpha; bl += (cb * v + hl - bl) * alpha;
    }
    const l1 = d.lDown ? b[k] : 0, l2 = d.lFork ? b[k + 1] : 0;
    if (l1 | l2) { const t = Math.max(l1, l2) / 255; r += (la[0] - r) * t; g += (la[1] - g) * t; bl += (la[2] - bl) * t; }
    if (d.lModel && b[k + 2]) { const t = b[k + 2] / 255; r += (ld[0] - r) * t; g += (ld[1] - g) * t; bl += (ld[2] - bl) * t; }
    if (saddle && c[k]) { const t = c[k] / 255, s = 0.5 + 0.7 * Math.min(1, c[k + 2] / 120); r += (saddle[0] * s - r) * t; g += (saddle[1] * s - g) * t; bl += (saddle[2] * s - bl) * t; }
    if (tape && c[k + 1]) { const t = c[k + 1] / 255, s = 0.5 + 0.7 * Math.min(1, c[k + 2] / 120); r += (tape[0] * s - r) * t; g += (tape[1] * s - g) * t; bl += (tape[2] * s - bl) * t; }
    out[k] = r; out[k + 1] = g; out[k + 2] = bl;
  }
}

/** Whether a colour is dark enough that light text or marks read on it (for swatches and the name). */
export const isDark = (hex: string) => { const [r, g, b] = rgb(hex); return 0.299 * r + 0.587 * g + 0.114 * b < 140; };
