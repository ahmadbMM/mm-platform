import { xpPublic, type XpSession } from "./session";

// A kind's dates as a calendar to follow (the owner's pick XF14, 2026-12-01): webcal://<host>/api/xp/cal/<kind> adds
// every listed date of a kind to the visitor's own calendar, which then keeps itself up to date. Public, and the same
// for everyone who asks: each date's name, its times, its place by name and its own address. Never a booking, a
// person, a price or a number of places; never a kind only some visitors see, nor a members' date of a kind everyone
// sees (xpPublic). Plain logic, so it can be tested; the address is app/api/xp/cal/[kind]/route.ts.
// Times are written as Riyadh's own with the zone's offset stated once (a VTIMEZONE of +03:00, no daylight saving), so
// a calendar anywhere shows the right hour. An event's id is the session's id at the site's own name, the same on
// every read and on every host, so a calendar updates an event it has and never doubles it.

/** The name every event id ends in: the site's, whatever host served the feed. */
export const XP_CAL_HOST = "micromobility.sa";
/** How long an event lasts when the session says no end. */
const DEFAULT_MIN = 120;

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** A line folded at 75 octets, as RFC 5545 asks. */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ""; }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** A Riyadh day and minutes into it (past midnight rolls to the next day) as a local stamp: 20261205T063000. */
function local(date: string, minutes: number): string {
  const d = new Date(Date.parse(`${date}T00:00:00Z`) + minutes * 60_000);
  return d.toISOString().slice(0, 19).replace(/[-:]/g, "");
}

export type XpCalItem = Pick<XpSession, "id" | "kind" | "members" | "date" | "name" | "start" | "end" | "gather" | "place" | "href">;

/** The sessions a kind's feed lists: its dates open to everyone, with a time. */
export const xpCalItems = <T extends XpCalItem>(dates: readonly T[]): T[] => dates.filter((s) => xpPublic(s) && !!s.start);

/** The feed. `origin` is where the dates' addresses are ("https://micromobility.sa"), `lang` the page's language when
 *  it is not English. An event runs from the gathering (where the date has one) to the end, two hours when no end is
 *  said. */
export function xpCalFeed(o: { name: string; origin: string; lang?: string; items: readonly XpCalItem[]; now?: number }): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MicroMobility//Experiences//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(o.name)}`, "X-WR-TIMEZONE:Asia/Riyadh", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H",
    "BEGIN:VTIMEZONE", "TZID:Asia/Riyadh", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0300", "TZOFFSETTO:+0300", "TZNAME:+03", "END:STANDARD", "END:VTIMEZONE",
  ];
  const stamp = utc(o.now ?? Date.now());
  for (const s of xpCalItems(o.items)) {
    const from = mins(s.gather ?? s.start!);
    let to = s.end ? mins(s.end) : mins(s.start!) + DEFAULT_MIN;
    if (to <= from) to += 1440; // ends after midnight
    const url = `${o.origin}${s.href}${o.lang && o.lang !== "en" ? `?lang=${o.lang}` : ""}`;
    lines.push(
      "BEGIN:VEVENT", `UID:${s.id}@${XP_CAL_HOST}`, `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Riyadh:${local(s.date, from)}`, `DTEND;TZID=Asia/Riyadh:${local(s.date, to)}`,
      `SUMMARY:${esc(s.name)}`, ...(s.place?.name ? [`LOCATION:${esc(s.place.name)}`] : []), `URL:${url}`, "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
