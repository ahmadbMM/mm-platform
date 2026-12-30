// Which days and times a customer can ask the workshop for. Everything starts from the clock in
// Riyadh when the page was made ("YYYY-MM-DDTHH:MM"), passed down from the server, so the server
// and the browser draw the same list and tests can pin the time.

import { hoursOn, type Hours } from "./store-hours";

// Made once: every page asks for the clock (the footer's opening hours), and a formatter costs
// several times more to make than to use - CPU the Worker is short of (DEPLOY.md, "Limits").
let riyadh: Intl.DateTimeFormat | null = null;

export function riyadhClock(d: Date): string {
  riyadh ??= new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(riyadh.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/** The times still open on a day: every time on a later day; today, only those an hour or more ahead. On a holiday with
 *  hours of its own, only those within them. */
export function timesFor(day: string, now: string, all: string[], hours: Hours): string[] {
  const own = hours.holidays.some((h) => h.from <= day && day <= h.until) ? hoursOn(hours, day).at : null;
  const times = own ? all.filter((t) => { const m = toMin(t); return m >= own[0] * 60 && (own[1] <= own[0] || m < own[1] * 60); }) : all;
  if (day !== now.slice(0, 10)) return times;
  const soonest = toMin(now.slice(11, 16)) + 60;
  return times.filter((t) => toMin(t) >= soonest);
}

/** The next `days` open days as YYYY-MM-DD. Fridays are left out when the shop closes on Friday, a
 *  holiday's days when it is shut or none of the times falls in its hours, and today only while a time (or, with no times listed, an hour before closing) is still ahead. */
export function dayOptions(now: string, days: number, hours: Hours, times: string[]): string[] {
  const [y, m, d] = now.slice(0, 10).split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; out.length < days && i < days + 40; i++) {
    const day = new Date(Date.UTC(y, m - 1, d + i));
    const iso = day.toISOString().slice(0, 10), { at } = hoursOn(hours, iso);
    if (!at) continue;
    if (times.length ? timesFor(iso, now, times, hours).length === 0 : i === 0 && toMin(now.slice(11, 16)) + 60 > (at[1] <= at[0] ? 24 : at[1]) * 60) continue;
    out.push(iso);
  }
  return out;
}
