import { fmtClock } from "./clock";
import { toAsciiDigits } from "./digits";

// When the tech support number answers, on the Forgot password page (the owner's pick of 2026-12-30). One setting, in the
// staff panel's Website > Whole site > Contact and hours: "16:00-23:00", every day, Jeddah's time. Empty until staff
// fill it, and then nothing is said of hours at all; so it is for a value that cannot be read. The booking app reads the
// same setting (site_content "site.contact.supportHours").

/** The meta tag the page's frame carries it in (components/site/PageShell.tsx), for a sign-in opened anywhere on the site. */
export const SUPPORT_HOURS_META = "mm-support-hours";

/** Minutes after midnight; `to` before `from` is a night that ends the next day. */
export type SupportHours = { from: number; to: number };

export function parseSupportHours(raw: string): SupportHours | null {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?$/i.exec(toAsciiDigits(raw).trim());
  if (!m) return null;
  const at = (h: string, min: string | undefined) => {
    const n = Number(h) * 60 + Number(min ?? 0);
    return Number(min ?? 0) < 60 && n <= 1440 ? n % 1440 : -1;
  };
  const from = at(m[1], m[2]), to = at(m[3], m[4]);
  return from < 0 || to < 0 || from === to ? null : { from, to };
}

/** Whether it answers at that moment, and if not, on which day the next answer comes. */
export function supportNext(h: SupportHours, now: number): "open" | "today" | "tomorrow" {
  const min = Math.floor(now / 60_000 + 180) % 1440; // Jeddah, UTC+3 all year
  if (h.from < h.to ? min >= h.from && min < h.to : min >= h.from || min < h.to) return "open";
  return min < h.from ? "today" : "tomorrow";
}

/** The words that follow the page's sentence: the hours and, outside them, when the next answer comes. "" with no hours. */
export function supportSaid(raw: string, now: number, locale: string, w: { answer: string; today: string; tomorrow: string }): string {
  const h = parseSupportHours(raw);
  if (!h) return "";
  const clock = (n: number) => fmtClock(`${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`, locale).replace(/ /g, "\u00a0"); // "11 PM" stays on one line
  const next = supportNext(h, now);
  return (next === "open" ? w.answer : `${w.answer} ${w[next]}`).replaceAll("{0}", clock(h.from)).replaceAll("{1}", clock(h.to));
}
