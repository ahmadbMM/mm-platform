import { marketGuard, mkAnswer, mkRefuse } from "@/lib/market/route";
import { mkOfferMake } from "@/lib/market/server";
import { offerBody } from "@/lib/market/w3";

// POST /api/market/offer {listing, amount, nameMode?}: a buyer's offer on a listing (round 2, K07; market_offer_make),
// a card in the thread with Accept / Counter / Decline for 24 hours. It opens the thread when there is none yet
// (`nameMode`: how the buyer is named there, "short" or "none", the default). Not binding: it reserves and sells
// nothing; the deal still happens off the site. Answers {ok: true, thread_id, message}, or the same refusals a first
// message has ("own", "blocked", "state", "limit", "birth", "adult", "suspended", ...).
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await marketGuard(req, { max: 1_000 });
  if (!g.ok) return g.res;
  const b = offerBody(g.body);
  if (!b) return mkRefuse("invalid", 400);
  return mkAnswer(await mkOfferMake(g.session, b.listing, b.amount, b.nameMode, req));
}
