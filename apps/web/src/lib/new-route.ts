import { pointAt, routeCum, type RoutePoint, type RouteTrack } from "./route-track";

// A Saturday ride on a new route (the owner, 2026-12-25; the booking app's _newRt, _nrMark and _nrIn). Staff tick it on the
// date once a route is picked (sessions.bike_slots._nrt). Such a date is marked "New route", and nothing on it names the
// usual turns: not the two usual routes' drawing, not the usual Details text, not the turn pictures. It shows the picked
// route's own stored line instead (lib/route-track.ts), each group's distance and where that group turns back. While the
// route is held back until its announce time the mark is all there is. Plain logic, so it can be tested.

/** Whether a date is a Saturday ride staff marked as a new route. */
export function newRouteOf(kind: string, slots: unknown): boolean {
  if (kind !== "saturday") return false;
  let o: unknown = slots;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch { o = null; } }
  return !!o && typeof o === "object" && !!(o as Record<string, unknown>)._nrt;
}

const kmText = (km: number) => String(Math.round(km * 100) / 100); // lib/tickets.ts kmText, whose file reads this one
type Turn = RouteTrack["turns"][number];
/** Each group's turn (_nrTurns): the stored turn point nearest half its distance, within 2 km or a tenth of the distance;
 *  one point is never both groups': the nearer keeps it. Null where none is. */
export function groupTurns(turns: readonly Turn[], kms: readonly number[]): (Turn | null)[] {
  const off = (t: Turn, i: number) => Math.abs(t.km - kms[i] / 2);
  const out: (Turn | null)[] = kms.map((km, i) => turns.filter((t) => off(t, i) <= Math.max(2, km * .1)).sort((a, b) => off(a, i) - off(b, i))[0] ?? null);
  if (out[0] && out[0] === out[1]) out[off(out[0], 0) <= off(out[0], 1) ? 1 : 0] = null;
  return out;
}

/** The route on a flat sheet 320 wide and 132 high, north up in every language (_nrIn): its line, its start, and each
 *  turn with the place of its distance's pill, on whichever side of the turn is free. Null for a route with no line. */
export type NewRouteDraw = { d: string; start: [number, number]; marks: { at: [number, number]; pill: number; i: number }[] };
export function newRouteDraw(pts: readonly RoutePoint[], turns: readonly (Turn | null)[]): NewRouteDraw | null {
  if (pts.length < 2) return null;
  const k = Math.cos((pts[0][0] * Math.PI) / 180), xs = pts.map((p) => p[1] * k), ys = pts.map((p) => -p[0]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const u = Math.min(272 / (w || 1e-9), 104 / (h || 1e-9)), r = (n: number) => Math.round(n * 10) / 10;
  const xy = (p: RoutePoint): [number, number] => [r(160 + (p[1] * k - x0 - w / 2) * u), r(66 + (-p[0] - y0 - h / 2) * u)];
  const cum = routeCum([...pts]), marks: NewRouteDraw["marks"] = [];
  let last: { y: number; right: boolean } | null = null;
  turns.forEach((t, i) => {
    const p = t && pointAt([...pts], cum, t.km * 1000);
    if (!p) return;
    const at = xy(p);
    let right = at[0] <= 160;
    if (last && Math.abs(last.y - at[1]) < 18 && last.right === right) right = !right;
    last = { y: at[1], right };
    marks.push({ at, pill: at[0] + (right ? 32 : -32), i });
  });
  return { d: `M${pts.map((p) => xy(p).join(" ")).join("L")}`, start: xy(pts[0]), marks };
}

/** What a page draws of it, in its own language: plain data, so a server part can hand it to the browser. */
export type NewRouteView = { draw: NewRouteDraw | null; groups: { name: string; km: string; turn: string | null }[] };
export function newRouteView(track: RouteTrack | null, km: { beg: number; int: number }, w: { beg: string; int: string; km: string; turn: string }, locale: string): NewRouteView {
  const kms = [km.beg, km.int], turns = groupTurns(track?.turns ?? [], kms);
  const place = (t: Turn | null) => (t ? (locale === "ar" ? t.ar || t.en : t.en || t.ar) : "");
  return {
    draw: track ? newRouteDraw(track.pts, turns) : null,
    groups: [w.beg, w.int].map((name, i) => ({ name, km: w.km.replace("{0}", kmText(kms[i])), turn: place(turns[i]) ? w.turn.replace("{0}", () => place(turns[i])) : null })),
  };
}