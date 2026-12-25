// "Add to calendar" for a confirmed breakfast: the Worker serves GET /cal/<booking>.ics (one date) and
// GET /cal/<booking>.ics?series=1 (every confirmed date still ahead in that booking's series) as text/calendar, which a
// phone opens straight into its calendar. Built as the volunteer portal's file is (apps/volunteers/src/client/ics.ts):
// the same escaping and line folding, Riyadh's one offset all year (UTC+3). Each date carries the riders' expected
// arrival window, the ride's times and MicroMobility's number, with reminders two days and one day before. Pure (tested).

import { arrivalWindow, clockText, rideTimes, type CalDay } from "../client/model";
import { fmt, type Lang } from "../client/strings";

export type BreakfastEvent = { id: number; day: string; ride_time?: string | null };

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const at = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+03:00`);

// RFC 5545: no line longer than 75 octets; a longer one goes on with a space at the start of the next.
const enc = new TextEncoder();
function fold(line: string): string {
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "", size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 75) { out.push(cur); cur = " "; size = 1; }
    cur += ch; size += n;
  }
  out.push(cur);
  return out.join("\r\n");
}

const nextDay = (ymd: string) => new Date(Date.parse(`${ymd}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);

/** The confirmed breakfasts the file holds: the booking's own date, or with series every confirmed date of its series
 *  from today on. Nothing when the booking is not a confirmed one of this venue's. */
export function breakfastsOf(days: CalDay[], booking: number, series: boolean): BreakfastEvent[] {
  const live = days.filter((d) => d.mine?.status === "confirmed");
  const own = live.find((d) => d.mine!.id === booking);
  if (!own) return [];
  const sid = own.mine!.series_id;
  const picked = series && sid != null ? live.filter((d) => d.mine!.series_id === sid) : [own];
  return picked.map((d) => ({ id: d.mine!.id, day: d.day, ride_time: d.ride_time }));
}

/** The file's text, in the portal's language. phone: MicroMobility's number, as written; map: the venue's own link. */
export function breakfastIcs(events: BreakfastEvent[], o: { lang: Lang; venue: string; map: string; phone: string; url: string }, now = new Date()): string {
  const L = o.lang;
  const title = fmt(L, "calTitle", { venue: o.venue });
  // Two days and one day before the riders are expected; before a whole day (the ride's times not set yet), at 9 am on
  // those two days rather than at midnight.
  const alarms = (timed: boolean) => (timed ? ["-P2D", "-P1D"] : ["-P1DT15H", "-PT15H"])
    .flatMap((tr) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, `TRIGGER:${tr}`, "END:VALARM"]);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MicroMobility//Vendors//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const e of events) {
    const times = rideTimes(e.ride_time);
    const win = times ? arrivalWindow(times.start) : null;
    const when = win
      ? [`DTSTART:${stamp(at(e.day, win[0]))}`, `DTEND:${stamp(at(e.day, win[1]))}`]
      : [`DTSTART;VALUE=DATE:${e.day.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${nextDay(e.day).replace(/-/g, "")}`];
    const note = [
      times ? fmt(L, "briefTimes", { gather: clockText(L, times.gather), start: clockText(L, times.start) }) : fmt(L, "briefNoTime"),
      win ? fmt(L, "briefArrive", { from: clockText(L, win[0]), to: clockText(L, win[1]) }) : "",
      `${fmt(L, "briefContact")} ${o.phone}`,
      o.map,
      o.url,
    ].filter(Boolean).join("\n");
    lines.push("BEGIN:VEVENT", `UID:breakfast-${e.id}@vendors.micromobility.sa`, `DTSTAMP:${stamp(now)}`, ...when,
      `SUMMARY:${esc(title)}`, ...(o.venue ? [`LOCATION:${esc(o.venue)}`] : []), `DESCRIPTION:${esc(note)}`, `URL:${o.url}`,
      ...alarms(!!win), "END:VEVENT");
  }
  lines.push("END:VCALENDAR", "");
  return lines.map(fold).join("\r\n");
}
