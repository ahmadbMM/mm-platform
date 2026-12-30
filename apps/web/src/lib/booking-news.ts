import { isNonBike } from "./bike-kinds";
import { hereWindow, newSeats } from "./ticket-plus";
import type { OffReason } from "./ticket-plus-read";
import { clockSpan } from "./clock";
import { fmtClock, type TicketRow, type TicketSession, venueOf } from "./tickets";

// The two pop-ups that tell a rider what happened since they last looked (the owner's picks 18 and 21, 2026-12-25; the booking
// app's _wtPlaceOpen and _newsOf): "You have a place", where the waitlist gave a booking its place and the rider has not
// answered, and what staff changed on a ride they are booked on, or that it is off. Plain logic, so it can be tested;
// app/api/account/booking-news reads and words it, components/booking/BookingNews.tsx draws it. Nobody else's name, no count.

type Row = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
type Side = { time: string; collect: string; date: string; status: string; place: string; placeAr: string; pin: boolean };
const side = (v: unknown): Side => {
  const o = obj(v), d = S(o.date).slice(0, 10);
  return { time: S(o.time), collect: S(o.collect), date: /^\d{4}-\d\d-\d\d$/.test(d) ? d : "", status: S(o.status), place: S(o.place), placeAr: S(o.place_ar), pin: !!o.pin };
};
export type NewsRow = { session: string; was: Side; now: Side; off: boolean; again: boolean; reason: OffReason | ""; at: string };

/** customer_session_news' answer; nothing for a database without it or a refusal. */
export function newsRows(data: unknown): NewsRow[] {
  const d = obj(data);
  return (d.ok === true && Array.isArray(d.rows) ? d.rows : []).map(obj).flatMap((r) => {
    const session = S(r.session_id), at = S(r.at), why = S(r.reason);
    return /^[A-Za-z0-9_-]{1,64}$/.test(session) && Number.isFinite(Date.parse(at))
      ? [{ session, was: side(r.was), now: side(r.now), off: r.off === true, again: r.again === true, reason: (["wind", "dust", "rain", "heat", "venue"].includes(why) ? why : "") as NewsRow["reason"], at }] : [];
  }).slice(0, 10);
}

export type NewsWords = Record<"newsChg" | "newsChgSess" | "newsOff" | "newsCx" | "newsPin" | "offWind" | "offDust" | "offRain" | "offHeat" | "offVenue" | "caFixWas" | "dateLabel" | "timeLabel" | "sessGatherTime" | "sessStartTime"
  | "sessCollectTime" | "meetPointLbl" | "filterStatus" | "rsOn" | "rsMoved" | "rsShortened" | "rsCancelled" | "tkShowTicket" | "tkShowBooking", string>;
/** One ride's news as it is said: its title, the ride and its day ("" where the day is what changed), why it is off, what is
 *  new and what it was, and the word of the button to the booking ("" for none). `off`: the next date may be offered. */
export type NewsSaid = { title: string; day: string; why: string; rows: { label: string; now: string; was: string }[]; ticket: string; off: boolean };

/** The news of a ride in the rider's words, or null for a change a rider would read nothing in. `venue` says a place the way the
 *  ticket does. */
export function newsSaid(n: NewsRow, s: TicketSession, rows: readonly TicketRow[], w: NewsWords, o: { locale: string; ar: boolean; day: (d: string) => string; venue: (name: string) => string; now: number }): NewsSaid | null {
  const day = o.day(n.now.date || s.date);
  if (n.off) {
    const why = { wind: w.offWind, dust: w.offDust, rain: w.offRain, heat: w.offHeat, venue: w.offVenue, "": "" }[n.reason];
    return { title: n.again ? w.newsCx : w.newsOff, day, why: n.again ? "" : why, rows: [], ticket: "", off: true };
  }
  const was = (x: string) => (x ? w.caFixWas.replace("{0}", x) : "");
  const out: NewsSaid["rows"] = [], add = (label: string, a: string, z: string) => { if (a) out.push({ label, now: a, was: was(z) }); };
  const hm = (v: string) => v.split("-").map((x) => x.trim()).filter((x) => /^\d{1,2}:\d{2}$/.test(x)), f = (l: string[]) => l.map((x) => fmtClock(x, o.locale)).reduce((a, z) => (a ? clockSpan(a, z) : z), "");
  if (n.now.date) add(w.dateLabel, o.day(n.now.date), n.was.date ? o.day(n.was.date) : "");
  if (n.now.time) {
    const A = hm(n.now.time), Z = hm(n.was.time);
    if (s.gathers && A.length === 2 && Z.length === 2) {
      if (A[0] !== Z[0]) add(w.sessGatherTime, f([A[0]]), f([Z[0]]));
      if (A[1] !== Z[1]) add(w.sessStartTime, f([A[1]]), f([Z[1]]));
    } else add(w.timeLabel, f(A), f(Z));
  }
  if (n.now.collect && s.bikes) add(w.sessCollectTime, f(hm(n.now.collect)), f(hm(n.was.collect)));
  if (n.now.place || n.now.pin) {
    const name = (x: Side) => { const p = (o.ar && x.placeAr) || x.place; return p ? o.venue(p) : ""; };
    const a = name(n.now) || o.venue(""), z = name(n.was);
    out.push({ label: w.meetPointLbl, now: a, was: z && z !== a ? was(z) : w.newsPin });
  }
  const said: Record<string, string> = { moved: w.rsMoved, shortened: w.rsShortened, cancelled: w.rsCancelled }, st = n.now.status;
  const live = rows.filter((r) => r.sessionId === s.id && r.status !== "done"), ticket = !live.length ? "" : live.every((r) => r.status === "waitlist") ? w.tkShowBooking : w.tkShowTicket;
  const back = !!st && st !== "moved" && st !== "shortened" && Object.hasOwn(said, n.was.status);
  if (!out.length && (back || st === "on")) return { title: w.rsOn, day, why: "", rows: [], ticket, off: false };
  if (Object.hasOwn(said, st) && !(st === "moved" && n.now.time)) out.push({ label: w.filterStatus, now: said[st], was: "" });
  if (!out.length) return null;
  return { title: isNonBike(s.kind, s.id) ? w.newsChgSess : w.newsChg, day: n.now.date ? "" : day, why: "", rows: out, ticket, off: false };
}

/** A place named in the news, said as a ticket says its venue. */
export const newsVenue = (s: TicketSession, name: string) => venueOf({ ...s, ...(name ? { location: name, approval: false } : {}) });

/** The rides whose waitlist gave this account a place it has not answered, soonest first; one at a time is told. `whole`: no
 *  other live rider on the booking, so Can't come cancels all of it. */
export function placeNews(rows: readonly TicketRow[], sessions: ReadonlyMap<string, TicketSession>, now: number): { session: TicketSession; rows: TicketRow[]; whole: boolean; here: boolean }[] {
  const by = new Map<string, TicketRow[]>();
  for (const r of rows) if (r.status !== "done") by.set(r.sessionId, [...(by.get(r.sessionId) ?? []), r]);
  return [...by].flatMap(([id, all]) => {
    const s = sessions.get(id), L = newSeats(all, s, now).sort((a, b) => (a.queueNum ?? 0) - (b.queueNum ?? 0));
    if (!s || !L.length) return [];
    return [{ session: s, rows: L, whole: !all.some((r) => (r.status === "waiting" || r.status === "waitlist") && !L.includes(r)), here: L.some((r) => r.hereAt) && hereWindow(s, now) }];
  }).sort((a, b) => a.session.date.localeCompare(b.session.date) || (a.session.times?.[0] ?? "").localeCompare(b.session.times?.[0] ?? ""));
}
