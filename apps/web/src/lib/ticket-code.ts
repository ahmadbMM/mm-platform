// The live ticket code (the booking app's _tcdCode, its scanning and check-in round, L07, 2026-12-22; the owner: riders
// share screenshots of their tickets). A booking with its own secret (queue_entries.ticket_key, rentals 20261222232000,
// which my_bookings gives the booking's owner) shows "<ref>.<window>.<mac>" in place of the ref alone: the window is the
// 30-second step of the clock in base 36, the mac the first 8 hex of HMAC-SHA256(secret, "<booking id>.<window>"). The
// code turns every 30 s, so a picture of it goes stale; the desk's scanner checks it on the phone, three minutes either
// way for a phone's clock. A booking without a secret keeps its plain ref, read as before. Synchronous, so the server
// draws the code of the moment and the browser the next ones with the same function.

export const TICKET_STEP_MS = 30_000;

let consts: { k: number[]; h: number[] } | null = null;
function shaConsts() {
  const k: number[] = [], h: number[] = [];
  const prime = (n: number) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
  for (let n = 2; k.length < 64; n++) if (prime(n)) { if (h.length < 8) h.push((Math.pow(n, 0.5) * 4294967296) | 0); k.push((Math.pow(n, 1 / 3) * 4294967296) | 0); }
  return { k, h };
}

/** SHA-256 of a list of bytes, as 32 bytes. */
export function sha256(m: number[]): number[] {
  const C = consts ?? (consts = shaConsts()), k = C.k, H = C.h.slice(), bits = m.length * 8, b = m.slice(), w = new Array<number>(64);
  b.push(128);
  while (b.length % 64 !== 56) b.push(0);
  b.push(0, 0, 0, 0, (bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
  const r = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let j = 0; j < b.length; j += 64) {
    for (let i = 0; i < 16; i++) w[i] = (b[j + 4 * i] << 24) | (b[j + 4 * i + 1] << 16) | (b[j + 4 * i + 2] << 8) | b[j + 4 * i + 3];
    for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = (w[i - 16] + (r(x, 7) ^ r(x, 18) ^ (x >>> 3)) + w[i - 7] + (r(y, 17) ^ r(y, 19) ^ (y >>> 10))) | 0; }
    let [a, bb, c, d, e, f, g, hh] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + k[i] + w[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    [a, bb, c, d, e, f, g, hh].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  const out: number[] = [];
  H.forEach((x) => out.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255));
  return out;
}

const bytes = (s: string) => Array.from(new TextEncoder().encode(s));

/** HMAC-SHA256 of a text under a text key, in hex. */
export function hmacSha256Hex(key: string, msg: string): string {
  let kb = bytes(key);
  if (kb.length > 64) kb = sha256(kb);
  while (kb.length < 64) kb.push(0);
  const inner = sha256(kb.map((x) => x ^ 54).concat(bytes(msg)));
  return sha256(kb.map((x) => x ^ 92).concat(inner)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** A ticket's secret as my_bookings gives it (32 hex), else null. */
export function ticketKeyOf(v: unknown): string | null {
  return typeof v === "string" && /^[0-9a-f]{32}$/.test(v) ? v : null;
}

/** The 30-second window of a moment. */
export const ticketWindow = (ms: number) => Math.floor(ms / TICKET_STEP_MS);

/** The code a ticket shows at a moment: the ref with its live tail when the booking has a secret, the ref alone otherwise. */
export function liveTicketCode(ref: string, bookingId: string, key: string | null | undefined, ms: number): string {
  if (!ticketKeyOf(key)) return ref;
  const w = ticketWindow(ms).toString(36);
  return `${ref}.${w}.${hmacSha256Hex(key as string, `${bookingId}.${w}`).slice(0, 8)}`;
}
