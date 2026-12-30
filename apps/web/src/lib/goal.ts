// My goal on My Account's Stats (the owner's pick 65, 2026-12-30; the booking app's _glDraw and rentals 20261231161000): a
// number of sessions and a last day the rider sets for themselves. Theirs alone: it is drawn on Stats and nowhere else,
// nothing is sent, and one not reached by its last day is simply gone. The database keeps it and counts it, each call for
// the signed-in account's own:
//   customer_goal(p_id, p_token)                       -> {ok, goal: {target, starts_on, ends_on, done, reached} | null, season_end, today, new_badge}
//   customer_goal_set(p_id, p_token, p_target, p_ends) -> the same, or {ok: false, error: auth | target | date | low (with done)}
//   customer_goal_clear(p_id, p_token)                 -> the same, without a goal
// done: the finished sessions of any kind from the day the goal was set that are paid, free or on the rider's own bike, one
// a session however many riders. A change to a goal still running keeps the day it began; one found reached by that very
// call is answered as reached and not changed. The read that finds the number reached gives the Goal reached badge
// (goal_reached) and says so once in new_badge. A database without the functions: Stats has no goal at all. Plain logic, so
// it can be tested.

export type Goal = { target: number; done: number; to: string; reached: boolean };
export type GoalRead = {
  goal: Goal | null;
  /** The last day of the season staff run (the season challenge's), offered first; "" for none. */
  season: string;
  /** The badge was given by this very read. */
  fresh: boolean;
};

export const GOAL_MAX = 99;
/** The badge a reached goal gives. */
export const GOAL_BADGE = "goal_reached";

const plus = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const day = (v: unknown) => { const d = String(v ?? "").slice(0, 10), t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d ? d : ""; };

/** What customer_goal and its two writes answer (rpcServer's shape), or null when the database has no such function (Stats
 *  then has no goal tile) or it could not be read (goalDown). */
export function goalOf(r: { status: number; data: unknown } | null, today: string): GoalRead | null {
  const d = r?.status === 200 && r.data && typeof r.data === "object" ? (r.data as Record<string, unknown>) : null;
  if (d?.ok !== true) return null;
  const g = d.goal && typeof d.goal === "object" ? (d.goal as Record<string, unknown>) : null;
  const target = Number(g?.target), to = day(g?.ends_on), done = Math.min(target, Math.max(0, Number(g?.done) || 0));
  return {
    goal: g && target >= 1 && to && (g.reached === true || today <= to) ? { target, done, to, reached: g.reached === true } : null,
    season: day(d.season_end), fresh: d.new_badge === true,
  };
}

/** The read did not answer (timed out, or the database failed): the tile then says so, as a missing one means the goal ended. */
export const goalDown = (r: { status: number } | null) => !!r && (r.status === 0 || r.status >= 500);

/** The last days offered (the app's _glEnds): the season's first, then the ends of the coming months, three of them (this
 *  month's too while it is a week or more away). A running goal's own day (`own`) is always among them. */
export function goalEnds(today: string, season: string, own = ""): { d: string; season: boolean }[] {
  const out = season > today ? [{ d: season, season: true }] : [], y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), min = plus(today, 7);
  for (let i = 0, n = 0; n < 3 && i < 5; i++) {
    const d = new Date(Date.UTC(y, m + i, 0)).toISOString().slice(0, 10);
    if (d >= min && !out.some((e) => e.d === d)) { out.push({ d, season: false }); n++; }
  }
  if (own > today && !out.some((e) => e.d === own)) out.push({ d: own, season: false });
  return out;
}

/** What the page asks to keep, checked: the number and the day, or null when one of the two is not one (1 to 99; from
 *  tomorrow to 366 days ahead). */
export function goalAsked(b: Record<string, unknown>, today: string): { target: number; ends: string } | null {
  const { target } = b, ends = day(b.ends);
  if (typeof target !== "number" || !Number.isInteger(target) || target < 1 || target > GOAL_MAX) return null;
  return ends > today && ends <= plus(today, 366) ? { target, ends } : null;
}
