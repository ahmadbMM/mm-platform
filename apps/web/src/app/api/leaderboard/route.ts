import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { asAge, asBoard, asGender, boardQuery } from "@/lib/distance-board";
import { readDistanceBoard } from "@/lib/distance-board-server";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";

// GET /api/leaderboard?b=<board>&g=all|male|female&a=u30|30s|40s|50p&q=<name>: one leaderboard for Results > Leaderboards'
// switches, age pills and search (components/leaderboard/Leaderboard.tsx), through distance_board (rentals migrations
// 20261127180000, 20261208160000) with the account cookie's id and token, as the booking app's page asks it: the answer
// marks the rider's own row and carries their own place (`me`), the rows around them (`near`) and a search's matches
// (`hits`, q of two letters or more). Signed-in accounts only (the user's pick, 2026-12-08): {ok: true, board}, or
// {ok: false, error: "signin" (401) | "busy" | "generic"}. A connection asks 30 a minute at most (an account its own 30).
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  const board = await readDistanceBoard(asBoard(q.get("b")), asGender(q.get("g")), acct, asAge(q.get("a")), boardQuery(q.get("q")));
  if (board === "signin") return json({ ok: false, error: "signin" }, 401);
  return board ? json({ ok: true, board }) : json({ ok: false, error: "generic" }, 502);
}
