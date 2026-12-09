import { listingIdOf } from "@/lib/market/core";
import { marketGuard, mkAnswer, mkRefuse } from "@/lib/market/route";
import { mkMyListing, mkMyListings } from "@/lib/market/server";

// GET /api/market/listing/mine: the signed-in account's listings but the deleted ones, 300 at a time (the open ones
// first, then sold and expired ones, each the newest change first), and the account's limits (market_my_listings). My
// listings and the selling form read it again after a change; `next` is the cursor of the next page, which
// ?before=<next> reads ("Show more"). ?id=<listing> reads one of the account's own listings instead (market_my_listing),
// for the edit page. Answers {ok: true, items, limits, next} or {ok: true, listing}, or {ok: false, error}: "invalid",
// "gone" (with ?id=, not a listing of this account), "signin", "busy", "absent", "generic".
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await marketGuard(req, { read: true });
  if (!g.ok) return g.res;
  const q = new URL(req.url).searchParams;
  const rawId = q.get("id");
  if (rawId !== null && rawId !== "") {
    const id = listingIdOf(rawId);
    if (!id) return mkRefuse("invalid", 400);
    return mkAnswer(await mkMyListing(g.session, id, req));
  }
  const before = q.get("before");
  if (before !== null && before !== "" && !/^[01]\.\d{1,18}\.\d{1,18}$/.test(before)) return mkRefuse("invalid", 400);
  return mkAnswer(await mkMyListings(g.session, req, before || null));
}
