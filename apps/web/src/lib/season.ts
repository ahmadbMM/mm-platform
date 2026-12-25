// Ramadan and Eid for a signed-in rider (the owner, 2026-12-25; the booking app's _sea and _seas): the first and the last day
// staff keep for this year's Ramadan, given to every signed-in rider by customer_season(p_id, p_token): {ok, starts_on,
// ends_on}, both null when none is set. Days are Riyadh's and Gregorian. A database without the function, or a refusal: no
// season, and everything stands as it does the rest of the year. Plain logic, so it can be tested; lib/season-server.ts
// reads it. (The members' area on /club has its own reader, lib/hub-season.ts, for members alone.)

export type Season = { from: string; to: string };

const DAY = /^\d{4}-\d\d-\d\d/;
const ymd = (v: unknown) => (typeof v === "string" && DAY.test(v) ? v.slice(0, 10) : "");

/** customer_season's answer (rpcServer's shape), or null. */
export function seasonOf(r: { status: number; data: unknown }): Season | null {
  const d = r.status === 200 && r.data && typeof r.data === "object" ? (r.data as Record<string, unknown>) : null;
  const from = ymd(d?.starts_on), to = ymd(d?.ends_on);
  return d?.ok === true && from && to && from <= to ? { from, to } : null;
}

/** The month where staff made it public (site_content 'biz.public', its `season`: the same {starts_on, ends_on}), or null: no
 *  such setting is written yet (2026-12-25), and until it is a visitor who is not signed in reads nothing of the month. */
export function publicSeason(v: unknown): Season | null {
  const d = v && typeof v === "object" ? (v as Record<string, unknown>) : null, from = ymd(d?.starts_on), to = ymd(d?.ends_on);
  return from && to && from <= to ? { from, to } : null;
}

/** Whether a day falls in the month. */
export const inRamadan = (s: Season | null, day: string): boolean => !!s && day >= s.from && day <= s.to;

/** Today's greeting: Ramadan from its first day to its last, Eid on the three days after it, else "". */
export function seasonNow(s: Season | null, today: string): "ramadan" | "eid" | "" {
  if (!s) return "";
  if (inRamadan(s, today)) return "ramadan";
  const eid = new Date(Date.parse(`${s.to}T12:00:00Z`) + 3 * 864e5).toISOString().slice(0, 10);
  return today > s.to && today <= eid ? "eid" : "";
}
