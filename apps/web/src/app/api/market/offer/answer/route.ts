import { marketGuard, mkAnswer, mkRefuse } from "@/lib/market/route";
import { mkOfferAnswer } from "@/lib/market/server";
import { offerAnswerBody } from "@/lib/market/w3";

// POST /api/market/offer/answer {message, action: "accept" | "decline" | "counter", amount?}: the side that did not
// make an offer answers it (round 2, K07; market_offer_answer); a counter carries its own amount and becomes the new
// open offer. Accepting reserves and sells nothing by itself. Answers {ok: true, message}; "state" for an offer no
// longer open, "own" for one's own offer.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await marketGuard(req, { max: 1_000 });
  if (!g.ok) return g.res;
  const b = offerAnswerBody(g.body);
  if (!b) return mkRefuse("invalid", 400);
  return mkAnswer(await mkOfferAnswer(g.session, b.message, b.action, b.amount, req));
}
