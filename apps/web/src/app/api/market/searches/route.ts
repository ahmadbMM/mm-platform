import { MK_SEARCH_LABEL_MAX, mkClean } from "@/lib/market/core";
import { marketGuard, mkAnswer, mkRefuse } from "@/lib/market/route";
import { loadMarketCategories, mkSearchSave, mkSearches } from "@/lib/market/server";
import { w1FiltersFrom, w1SearchQuery } from "@/lib/market/w1";

// Saved searches (round 2, K12).
// GET /api/market/searches: the account's saved searches (market_searches_list): {ok: true, items: [{id, label, query,
// new_count}]}.
// POST /api/market/searches {filters, label}: "Save this search" on the browse page (market_search_save). `filters`
// is the page's filters as it holds them; they are checked exactly as the page checks its own address and kept as the
// market_browse query they ask for (lib/market/w1.ts w1SearchQuery), never as sent. `label` is the name the page made
// of them (80 characters at most). Answers {ok: true, search}; "limit" with detail "searches" past 20.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await marketGuard(req, { read: true });
  if (!g.ok) return g.res;
  return mkAnswer(await mkSearches(g.session, req));
}

export async function POST(req: Request) {
  const g = await marketGuard(req, { max: 4_000 });
  if (!g.ok) return g.res;
  const label = typeof g.body.label === "string" ? mkClean(g.body.label).slice(0, MK_SEARCH_LABEL_MAX) : "";
  const raw = g.body.filters;
  if (!label || !raw || typeof raw !== "object" || Array.isArray(raw)) return mkRefuse("invalid", 400);
  const query = w1SearchQuery(w1FiltersFrom(raw, await loadMarketCategories()));
  return mkAnswer(await mkSearchSave(g.session, query, label, req));
}
