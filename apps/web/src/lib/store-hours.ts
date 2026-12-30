import { intlOf } from "@/i18n/locales";
import { fmtClock } from "./clock";

// The store's day as staff set it (Website > Whole site > Contact and hours): the everyday hours, Friday shut or not, and
// the holidays, a date or a few days when it is shut or keeps other hours. Days are "YYYY-MM-DD" and clocks
// "YYYY-MM-DDTHH:MM", both Jeddah's.
export type Holiday = { from: string; until: string; closed: boolean; openHour: number; closeHour: number; name: string };
export type Hours = { openHour: number; closeHour: number; fridayClosed: boolean; holidays: Holiday[] };
export type OpenState = { open: boolean; name: string } & (
  | { next: "closes" | "opens"; hour: number }
  | { next: "tomorrow" | "saturday" | "none" }
  | { next: "day"; day: string });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const S = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/** The holidays staff listed, soonest first. One without a date is not one yet; without a last day it is one day. */
export function holidaysOf(contact: Record<string, unknown> | undefined): Holiday[] {
  const all = Array.isArray(contact?.holidays) ? (contact.holidays as Record<string, unknown>[]) : [];
  return all.filter((h) => h && DAY.test(S(h.from))).map((h) => {
    const from = S(h.from), until = S(h.until);
    return { from, until: DAY.test(until) && until > from ? until : from, closed: h.closed !== false, openHour: Number(h.openHour), closeHour: Number(h.closeHour), name: S(h.name) };
  }).sort((a, b) => a.from.localeCompare(b.from));
}

export function hoursOf(contact: Record<string, unknown> | undefined): Hours {
  return { openHour: Number(contact?.openHour), closeHour: Number(contact?.closeHour), fridayClosed: contact?.fridayClosed === true, holidays: holidaysOf(contact) };
}

/** One day's hours: null when the store is shut. The holiday's name goes with it. */
export function hoursOn(h: Hours, day: string): { at: [number, number] | null; name: string } {
  const x = h.holidays.find((d) => d.from <= day && day <= d.until);
  if (x) return { at: x.closed ? null : [x.openHour, x.closeHour], name: x.name };
  return { at: h.fridayClosed && weekday(day) === 5 ? null : [h.openHour, h.closeHour], name: "" };
}

/** Whether the store is open at a moment, and what comes next. A closing hour at or before the opening one runs past
 *  midnight: the hours after midnight belong to the day before. */
export function openState(h: Hours, now: string): OpenState {
  const day = now.slice(0, 10), t = Number(now.slice(11, 13)) + Number(now.slice(14, 16)) / 60;
  const before = hoursOn(h, addDays(day, -1)), today = hoursOn(h, day);
  if (before.at && before.at[1] <= before.at[0] && t < before.at[1]) return { open: true, name: before.name, next: "closes", hour: before.at[1] };
  if (today.at && t >= today.at[0] && (today.at[1] <= today.at[0] || t < today.at[1])) return { open: true, name: today.name, next: "closes", hour: today.at[1] };
  if (today.at && t < today.at[0]) return { open: false, name: today.name, next: "opens", hour: today.at[0] };
  for (let i = 1; i <= 60; i++) {
    const d = addDays(day, i);
    if (!hoursOn(h, d).at) continue;
    if (i === 1) return { open: false, name: today.name, next: "tomorrow" };
    if (i === 2 && weekday(d) === 6) return { open: false, name: today.name, next: "saturday" };
    return { open: false, name: today.name, next: "day", day: d };
  }
  return { open: false, name: today.name, next: "none" };
}

/** The holidays to say beside the everyday hours: the one that is on, and those that start within two weeks. */
export const holidaysNear = (all: Holiday[], today: string) => all.filter((h) => h.until >= today && h.from <= addDays(today, 14));

/** A holiday's days as the page's language writes them: "Wed 23 Sept" or "20–23 Mar" (server side: lib/date-pattern). */
export function holidayDays(h: Holiday, locale: string): string {
  const at = (d: string) => new Date(`${d}T00:00:00Z`);
  const f = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return h.from === h.until ? f.format(at(h.from)) : f.formatRange(at(h.from), at(h.until));
}
const hh = (n: number) => `${Math.floor(n) % 24}:${String(Math.round((n % 1) * 60)).padStart(2, "0")}`;
export const hourText = (n: number, locale: string) => fmtClock(hh(n), locale);
