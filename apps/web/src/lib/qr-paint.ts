// The ticket's code as a bitmap (components/booking/QrCanvas.tsx), in a plain module so the tests
// and the canvas share it. Samsung Internet's dark mode recolours an svg - its rects as background,
// darkened, and its paths as foreground, lightened - which turned the code's white tile dark and its
// modules light, and the desk's scanner could not read it (the owner, 2026-10-05: "the dark qr codes
// arent getting scanned properly"). A page cannot opt out; a canvas's pixels are left alone.

/** A rectangle of whole device pixels: x, y, width, height. */
export type QrRect = [x: number, y: number, w: number, h: number];

export const QR_LIGHT = "#fff";
export const QR_DARK = "#1a1919";
/** The code's ink once paid (the action green) and once checked in with a fare still owed (orange): the booking app's
 *  _QR_INK (the owner, 2026-11-12). Both keep about 5:1 on the white tile, which the desk's scanner reads. */
export const QR_INK = { paid: "#077a4b", due: "#c2410c" } as const;
export type QrTone = keyof typeof QR_INK;

/** Where module edge k (0 to n) falls on a tile px pixels wide, in whole pixels. The tile is the
 *  svg's viewBox: the code's n modules and a margin of n/20 modules each side (6px of the 132px
 *  tile), so edge k sits (n/20 + k) / (1.1n) of the way across - (n + 20k) / 22n, exactly. */
export function qrEdge(n: number, k: number, px: number): number {
  return Math.round(((n + 20 * k) * px) / (22 * n));
}

/** The dark modules of an n-by-n code (bits: n*n of "0" and "1", row by row) on a px-by-px tile,
 *  a row's run of dark modules as one rectangle. Every edge is a whole pixel and two neighbouring
 *  modules share theirs, so no hairline of the tile shows between them. */
export function qrRects(n: number, bits: string, px: number): QrRect[] {
  if (!Number.isInteger(n) || n < 1 || bits.length !== n * n || !Number.isInteger(px) || px < 1) return [];
  const e: number[] = [];
  for (let k = 0; k <= n; k++) e.push(qrEdge(n, k, px));
  const out: QrRect[] = [];
  for (let r = 0; r < n; r++) {
    const h = e[r + 1] - e[r];
    for (let c = 0; c < n; ) {
      if (bits.charCodeAt(r * n + c) !== 49) { c++; continue; }
      let end = c + 1;
      while (end < n && bits.charCodeAt(r * n + end) === 49) end++;
      if (h > 0 && e[end] > e[c]) out.push([e[c], e[r], e[end] - e[c], h]);
      c = end;
    }
  }
  return out;
}

/** Paints the code on a canvas px device pixels square: the whole tile white, then the dark modules.
 *  Setting the canvas's size clears it and its pen, so the pen is set after. */
export function paintQr(
  canvas: { width: number; height: number },
  pen: Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect">,
  n: number,
  bits: string,
  px: number,
  ink: string = QR_DARK,
): boolean {
  const rects = qrRects(n, bits, px);
  if (!rects.length) return false;
  canvas.width = px;
  canvas.height = px;
  pen.fillStyle = QR_LIGHT;
  pen.fillRect(0, 0, px, px);
  pen.fillStyle = ink;
  for (const [x, y, w, h] of rects) pen.fillRect(x, y, w, h);
  return true;
}

// ── The ticket's code as the booking app draws it (its QR.svg and QR.paint, 2026-12-20: "make sure even booking cards ...
// look exactly the same"): a white tile with a 6px pad, a quiet zone of four modules inside it, the modules in the
// code's ink (#0b2018 unless paid or owed) and the three finder eyes as rounded squares (corners 1.8, 1.2 and 0.8 of a module).
export const QR_TICKET_DARK = "#0b2018";
/** The quiet zone, in modules, inside the 6px pad (the booking app's margin: 4). */
export const QR_TICKET_Q = 4;
const inFinder = (n: number, r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
/** Where module edge k (0 to n) falls on a tile px wide with a pad of pad, both in the same unit; whole units when round. */
export function qrTicketEdge(n: number, k: number, px: number, pad: number, round = true): number {
  const v = pad + ((k + QR_TICKET_Q) * (px - 2 * pad)) / (n + 2 * QR_TICKET_Q);
  return round ? Math.round(v) : v;
}
/** The dark modules outside the finder eyes, a row's run as one rectangle, on whole units (round) or exact ones. */
export function qrTicketRects(n: number, bits: string, px: number, pad: number, round = true): QrRect[] {
  if (!Number.isInteger(n) || n < 21 || bits.length !== n * n || !(px > 0)) return [];
  const e = (k: number) => qrTicketEdge(n, k, px, pad, round);
  const out: QrRect[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; ) {
      if (bits.charCodeAt(r * n + c) !== 49 || inFinder(n, r, c)) { c++; continue; }
      let end = c + 1;
      while (end < n && bits.charCodeAt(r * n + end) === 49 && !inFinder(n, r, end)) end++;
      out.push([e(c), e(r), e(end) - e(c), e(r + 1) - e(r)]);
      c = end;
    }
  }
  return out;
}
/** The three eyes: for each, the outer dark square, the light ring's inside and the dark centre, as [x, y, size, radius, dark]. */
export function qrTicketEyes(n: number, px: number, pad: number, round = true): [number, number, number, number, boolean][] {
  const e = (k: number) => qrTicketEdge(n, k, px, pad, round), cell = (px - 2 * pad) / (n + 2 * QR_TICKET_Q);
  const out: [number, number, number, number, boolean][] = [];
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    for (const [d, span, rad, dark] of [[0, 7, 1.8, true], [1, 5, 1.2, false], [2, 3, 0.8, true]] as const) {
      out.push([e(c + d), e(r + d), e(c + d + span) - e(c + d), rad * cell, dark]);
    }
  }
  return out;
}
type TicketPen = Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect"> & Partial<Pick<CanvasRenderingContext2D, "beginPath" | "roundRect" | "fill">>;
/** Paints the ticket's code on a canvas px device pixels square with a pad of pad device pixels. */
export function paintTicketQr(canvas: { width: number; height: number }, pen: TicketPen, n: number, bits: string, px: number, pad: number, ink: string = QR_TICKET_DARK): boolean {
  const rects = qrTicketRects(n, bits, px, pad);
  if (!rects.length) return false;
  canvas.width = px;
  canvas.height = px;
  pen.fillStyle = QR_LIGHT;
  pen.fillRect(0, 0, px, px);
  pen.fillStyle = ink;
  for (const [x, y, w, h] of rects) pen.fillRect(x, y, w, h);
  for (const [x, y, s, rad, dark] of qrTicketEyes(n, px, pad)) {
    pen.fillStyle = dark ? ink : QR_LIGHT;
    if (pen.beginPath && pen.roundRect && pen.fill) { pen.beginPath(); pen.roundRect(x, y, s, s, rad); pen.fill(); } else pen.fillRect(x, y, s, s);
  }
  return true;
}
