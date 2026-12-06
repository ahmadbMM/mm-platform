import { rpcServer } from "./account";
import { riderScoreOf, type RiderScore } from "./care";
import { edgeScope, memo } from "./memo";

// The live rider score on Experiences (Care, 2026-12-03; W04): public_rider_score (rentals 20261203160000) - last
// month's share of ratings that were 9 or 10, and how many - read at most once an hour per Worker instance (lib/memo.ts;
// a month's figure moves slowly). Null hides the line: staff switched it off (score_public), fewer than 30 ratings, a
// database without the function, or no answer.
const HOUR = 60 * 60_000;

export async function riderScore(): Promise<RiderScore | null> {
  const v = await memo<{ score: RiderScore | null }>(`care:score:${edgeScope()}`, {
    ttl: HOUR,
    read: async () => {
      const r = await rpcServer<unknown>("public_rider_score", {});
      if (r.status === 200) return { score: riderScoreOf(r.data) };
      return r.status >= 400 && r.status < 500 ? { score: null } : null; // no answer: the copy held, else nothing
    },
  });
  return v?.score ?? null;
}
