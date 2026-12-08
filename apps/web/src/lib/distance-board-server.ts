import { rpcServer } from "./account";
import type { Session } from "./account-core";
import { isSigninRefusal, readBoard, readMine, readPlaces, type Board, type BoardAge, type BoardAnswer, type BoardGender, type BoardPlace, type MyDistances } from "./distance-board";

// The leaderboards' reads on the server (lib/distance-board.ts; rentals migrations 20261127180000 and 20261208160000): a
// board with the signed-in account's own place (distance_board, which answers a signed-in account only since the Results
// section, 2026-12-08), the account's own figures and distances (customer_distances) and its place on every board
// (my_board_places). "signin" when the database refused the session (signed out in the app, an old cookie); null when it
// could not answer or has no such function yet: the page then says it could not load the leaderboard.

export async function readDistanceBoard(b: Board, g: BoardGender, acct: Session | null, age: BoardAge | null = null, q: string | null = null): Promise<BoardAnswer | "signin" | null> {
  if (!acct) return "signin";
  const r = await rpcServer<unknown>("distance_board", { p_board: b, p_gender: g, p_id: acct.id, p_token: acct.token, p_age: age, p_q: q });
  if (r.status !== 200) return null;
  return readBoard(r.data) ?? (isSigninRefusal(r.data) ? "signin" : null);
}

export async function readMyDistances(acct: Session): Promise<MyDistances | null> {
  const r = await rpcServer<unknown>("customer_distances", { p_id: acct.id, p_token: acct.token });
  return r.status === 200 ? readMine(r.data) : null;
}

/** The account's place on each board (My results); null when it could not be read (or the database has none yet). */
export async function readBoardPlaces(acct: Session): Promise<{ member: boolean; places: BoardPlace[] } | null> {
  const r = await rpcServer<unknown>("my_board_places", { p_id: acct.id, p_token: acct.token });
  return r.status === 200 ? readPlaces(r.data) : null;
}
