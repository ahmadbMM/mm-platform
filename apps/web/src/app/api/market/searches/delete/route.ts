import { bodyId, marketGuard, mkJson, mkRefuse } from "@/lib/market/route";
import { mkSearchDelete } from "@/lib/market/server";

// POST /api/market/searches/delete {id}: a saved search let go (market_search_delete). Answers {ok: true} or a refusal.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await marketGuard(req, { max: 1_000 });
  if (!g.ok) return g.res;
  const id = bodyId(g.body.id);
  if (!id) return mkRefuse("invalid", 400);
  const r = await mkSearchDelete(g.session, id, req);
  return r.ok ? mkJson({ ok: true }) : mkRefuse(r.error, r.status, r.detail);
}
