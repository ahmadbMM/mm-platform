import { listingIdOf } from "@/lib/market/core";
import { marketGuard, mkAnswer, mkRefuse } from "@/lib/market/route";
import { mkThreads } from "@/lib/market/server";

// GET /api/market/thread/list: the account's inbox (market_threads): its threads as a buyer and as a seller, the
// newest first, each with the listing's photo and title, the name the other person chose (or a shop's trade name), the
// last message and how many are unread. Nothing else about the other person is in it.
// GET /api/market/thread/list?listing=<id>: only that listing's threads in which the account is the seller, all of them
// (Mark sold's "who bought it"; the inbox stops at its newest 200).
// Answers {ok: true, items}, or {ok: false, error}: "invalid" (a listing that is not a number), "signin", "busy",
// "absent", "generic".
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await marketGuard(req, { read: true });
  if (!g.ok) return g.res;
  const raw = new URL(req.url).searchParams.get("listing");
  const listing = raw === null || raw === "" ? null : listingIdOf(raw);
  if (raw !== null && raw !== "" && !listing) return mkRefuse("invalid", 400);
  return mkAnswer(await mkThreads(g.session, req, listing));
}
