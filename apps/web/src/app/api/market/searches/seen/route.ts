import { bodyId, marketGuard, mkJson, mkRefuse } from "@/lib/market/route";
import { mkSearchSeen } from "@/lib/market/server";

// POST /api/market/searches/seen {id}: a saved search was opened from Saved, so its count of new listings starts
// again (market_search_seen). Answers {ok: true} or a refusal.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await marketGuard(req, { max: 1_000 });
  if (!g.ok) return g.res;
  const id = bodyId(g.body.id);
  if (!id) return mkRefuse("invalid", 400);
  const r = await mkSearchSeen(g.session, id, req);
  return r.ok ? mkJson({ ok: true }) : mkRefuse(r.error, r.status, r.detail);
}
