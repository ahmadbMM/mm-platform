import { rpcServer } from "@/lib/account";
import { bodyOf, json, meteredSession, unreachable } from "@/lib/account-route";
import { emAbsent } from "@/lib/emergency";
import { goalAsked, goalOf } from "@/lib/goal";
import { riyadhClock } from "@/lib/workshop-days";

// POST /api/account/goal {target, ends} or {remove: true}: the rider's own goal on Stats (components/account/GoalCard.tsx,
// lib/goal.ts), kept through customer_goal_set or taken away through customer_goal_clear with the account cookie's id and
// token. Answers {ok: true, goal} (null once taken away), or {ok: false, error}: "refused" for a number or a day it does not
// take, "low" when the number is not above the sessions already done (`done`), "signin" when the account's session has ended,
// "absent" when the database has no such function, "generic" when it could not be done. Only this site's pages may call it.
export async function POST(req: Request) {
  const w = await meteredSession(req);
  if ("refuse" in w) return w.refuse;
  const b = await bodyOf(req), me = { p_id: w.session.id, p_token: w.session.token }, today = riyadhClock(new Date()).slice(0, 10);
  const ask = b.remove === true ? null : goalAsked(b, today);
  if (!ask && b.remove !== true) return json({ ok: false, error: "refused" }, 400);
  const r = ask ? await rpcServer<unknown>("customer_goal_set", { ...me, p_target: ask.target, p_ends: ask.ends }) : await rpcServer<unknown>("customer_goal_clear", me);
  if (unreachable(r)) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) return emAbsent(r) ? json({ ok: false, error: "absent" }, 404) : json({ ok: false, error: "generic" }, 502);
  const now = goalOf(r, today);
  if (now) return json({ ok: true, goal: now.goal });
  const d = r.data && typeof r.data === "object" ? (r.data as Record<string, unknown>) : null;
  if (d?.error === "auth") return json({ ok: false, error: "signin" }, 401);
  if (d?.error === "low") return json({ ok: false, error: "low", done: Number(d.done) || 0 }, 409);
  if (d?.error === "target" || d?.error === "date") return json({ ok: false, error: "refused" }, 400);
  return json({ ok: false, error: "generic" }, 502);
}
