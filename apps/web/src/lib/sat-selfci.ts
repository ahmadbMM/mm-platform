// The Saturday ride's ticket, round three (the booking app's sr3, 2026-12-13; rentals migrations 20261213220000 and the
// ride's route and move columns): self check-in for a Community member, the ride called off or moved, and the route.
//
// Self check-in (the booking app's _sr3mTkHtml, _sr3mSelfOpen, _sr3mGo; the owner: "i want the customers to scan the qr
// code from a button on the booking card"): a member whose place is approved and who is not checked in sees Check in on
// the ride's ticket on the ride's day, while the window admins set is open (sat_selfci_window: the times, and whether a
// meeting point is set; none, or an older database, no button). The camera reads the poster's code, the phone gives its
// position, and customer_sat_selfci decides (own booking, member, approved, window, the code, the distance). Anything it
// refuses tells the rider to see the staff at the table; nothing else happens. A non-member never sees the button.
//
// Since 2026-12-24 (rentals migration 20261224235000; the owner: "checks them in based on location or by using camera and
// scanning the qr code") either way is enough: the pop-up offers Use my location (the position alone) and Scan the QR
// code (the poster's code alone), and a way that fails offers both again. sat_selfci_window's `pt` false (no meeting
// point set) leaves the scan as the only way.
import type { TicketRow, TicketSession } from "./tickets";

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The poster's code read from a QR: its link (…?satci=MM-SAT-XXXXXXXX) or the code alone; '' for anything else
 *  (the booking app's _sr3mCode). */
export function selfCiCode(txt: unknown): string {
  const s = String(txt ?? "").trim();
  const m = /[?&]satci=([A-Za-z0-9-]{4,40})/.exec(s);
  return m ? m[1] : /^MM-SAT-[A-Za-z0-9]{4,32}$/i.test(s) ? s : "";
}

/** A Riyadh time on a day as an instant (the booking app's _ksaAt), NaN when either is not one. */
export function ksaAt(day: string, hhmm: string): number {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && HHMM.test(hhmm) ? Date.parse(`${day}T${hhmm}:00+03:00`) : NaN;
}

export type SelfCiWindow = { from: number; to: number; f: string; t: string; pt: boolean };

/** sat_selfci_window's answer on the ride's day: the window as instants, with its two times, and whether a meeting point
 *  is set (`pt`; a database of before 20261224235000 does not say, and is on only with one); null when it is off, absent
 *  or not read. */
export function selfCiWindow(data: unknown, day: string, own?: readonly [string, string] | null): SelfCiWindow | null {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (!d || d.on !== true || typeof d.f !== "string" || typeof d.t !== "string") return null;
  const f = own ? own[0] : d.f, t = own ? own[1] : d.t; // the ride's own window first (ciwOf), the setting's otherwise
  const from = ksaAt(day, f), to = ksaAt(day, t);
  return Number.isFinite(from) && Number.isFinite(to) && from < to ? { from, to, f, t, pt: d.pt !== false } : null;
}

/** The ride's own self check-in window (bike_slots._ciw "HH:MM-HH:MM", set in the booking app's session forms,
 *  2026-12-25; its _ciwOf and customer_sat_selfci read the same): the two times, or null for a ride with none or with
 *  one that closes before it opens. */
export function ciwOf(slots: unknown): [string, string] | null {
  let o: unknown = slots;
  if (typeof o === "string") { try { o = JSON.parse(o); } catch { return null; } }
  const v = o && typeof o === "object" ? (o as { _ciw?: unknown })._ciw : null;
  const m = typeof v === "string" ? v.split("-") : [];
  return m.length === 2 && HHMM.test(m[0]) && HHMM.test(m[1]) && m[0] < m[1] ? [m[0], m[1]] : null;
}

/** The booking a Check in button stands for: a Saturday ride today, not called off, and a row of the account's with an
 *  approved place that is not checked in yet; else null. Membership and the window are asked apart. */
export function selfCiEntry(rows: Pick<TicketRow, "id" | "status" | "approval" | "date">[], s: Pick<TicketSession, "kind" | "rideCancelled"> | undefined, today: string, past = false): string | null {
  if (past || !s || s.kind !== "saturday" || s.rideCancelled) return null;
  const e = rows.find((r) => r.date === today && r.status === "waiting" && r.approval === "approved");
  return e ? e.id : null;
}

export type SelfCiBody = { booking: string; code: string | null; lat: number | null; lng: number | null; acc: number | null };

/** What the ticket posts, read safely: the booking's id and the poster's code, the position, or both (one of the two
 *  ways at least); else null. */
export function selfCiBody(body: unknown): SelfCiBody | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.booking !== "string" || !ID.test(b.booking)) return null;
  const none = (v: unknown) => v === undefined || v === null;
  if (!none(b.code) && (typeof b.code !== "string" || !/^[A-Za-z0-9-]{4,40}$/.test(b.code))) return null;
  const code = typeof b.code === "string" ? b.code : null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const lat = num(b.lat), lng = num(b.lng), acc = num(b.acc);
  if ((!none(b.lat) && lat === null) || (!none(b.lng) && lng === null) || (lat === null) !== (lng === null)) return null;
  if (lat !== null && lng !== null && (lat < -90 || lat > 90 || lng < -180 || lng > 180)) return null;
  if (code === null && lat === null) return null;
  return { booking: b.booking, code, lat, lng, acc: lat !== null && acc !== null && acc >= 0 ? acc : null };
}

export type SelfCiError = "denied" | "booking" | "member" | "place" | "window" | "code" | "point" | "location" | "far" | "generic";
export type SelfCiAnswer = { ok: true; at: string | null } | { ok: false; error: SelfCiError; f?: string; t?: string };
const ERRORS: SelfCiError[] = ["denied", "booking", "member", "place", "window", "code", "point", "location", "far"];

/** customer_sat_selfci's answer as the route says it: ok (already checked in counts), or its word, a window's two times
 *  with it. */
export function selfCiAnswer(data: unknown): SelfCiAnswer {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (d?.ok === true) return { ok: true, at: typeof d.at === "string" ? d.at : null };
  const e = ERRORS.find((x) => x === d?.error) ?? "generic";
  if (e === "window" && typeof d?.f === "string" && typeof d?.t === "string" && HHMM.test(d.f) && HHMM.test(d.t)) return { ok: false, error: e, f: d.f, t: d.t };
  return { ok: false, error: e };
}

/** Which of the pop-up's messages an answer says (the booking app's _sr3mGo): far, location, a wrong code and window
 *  their own, a connection failure its own, every other refusal "We couldn't check you in here". */
export function selfCiSay(a: SelfCiAnswer | null): "done" | "far" | "noLoc" | "badQr" | "win" | "conn" | "no" {
  if (!a) return "conn";
  if (a.ok) return "done";
  return a.error === "far" ? "far" : a.error === "location" ? "noLoc" : a.error === "code" ? "badQr" : a.error === "window" && a.f ? "win" : "no";
}

/** The chip on a Saturday ride's ticket (the booking app's _sr3wTk): called off (sessions.cancelled_at), or moved from
 *  another date (sessions.moved_from) to its day; null for neither. */
export function satTkChip(s: Pick<TicketSession, "kind" | "date" | "rideCancelled" | "movedFrom"> | undefined): { cancelled: true } | { moved: string } | null {
  if (!s || s.kind !== "saturday") return null;
  if (s.rideCancelled) return { cancelled: true };
  return s.movedFrom && s.movedFrom !== s.date ? { moved: s.date } : null;
}

/** The route line on a Saturday ride's ticket (the booking app's _sr3wTkRoute) once the breakfast spot is told and while
 *  the ride is on: the distance, the note in the page's language (Arabic's own in Arabic, else the English, else the
 *  Arabic) and the map's link, https only; null when none of them is set. */
export function satTkRoute(s: Pick<TicketSession, "kind" | "rideCancelled" | "satRoute"> | undefined, held: boolean, locale: string): { km: number; note: string; url: string | null } | null {
  if (!s || s.kind !== "saturday" || s.rideCancelled || held || !s.satRoute) return null;
  const r = s.satRoute;
  const url = r.url && /^https:\/\//i.test(r.url) ? r.url : null;
  const km = r.km !== null && r.km > 0 ? r.km : 0;
  const note = ((locale === "ar" && r.noteAr) || r.note || r.noteAr || "").trim();
  return url || km || note ? { km, note, url } : null;
}

/** sessions.route_url, route_km, route_note, route_note_ar as the ticket keeps them; null when the read had none. */
export function satRouteOf(r: Record<string, unknown>): TicketSession["satRoute"] {
  if (!("route_url" in r) && !("route_km" in r) && !("route_note" in r)) return undefined;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const n = typeof r.route_km === "number" ? r.route_km : typeof r.route_km === "string" && r.route_km.trim() ? Number(r.route_km) : NaN;
  const url = str(r.route_url);
  return { url: url && /^https:\/\//i.test(url) ? url : null, km: Number.isFinite(n) && n > 0 ? n : null, note: str(r.route_note), noteAr: str(r.route_note_ar) };
}
