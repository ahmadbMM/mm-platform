import { rpcServer } from "./account";
import { memo } from "./memo";
import { marketSummary } from "./store-r2";

// The store's own window on the Marketplace (Store + Marketplace round 2, B05-C: "N used from SAR X in the Marketplace"
// on a product's page). It asks the database's public market_browse (rentals migration 20261121300000) directly, as any
// visitor may: no Marketplace code is used here, and none of the Marketplace's code uses the store's. Live and reserved
// listings only (market_browse's own rule), cheapest first, by the product's brand and model words (lib/store-r2.ts
// marketQuery). Kept five minutes per query; a failed read says nothing (the line is not drawn).
const TTL_MS = 5 * 60_000;
const FAIL_MS = 30_000;

export type MarketLine = { n: number; more: boolean; from: number };

export async function marketLine(q: string, now: number = Date.now()): Promise<MarketLine | null> {
  const query = q.trim().slice(0, 80);
  if (!query) return null;
  return memo<MarketLine>(`store-mkt:${query.toLowerCase()}`, {
    ttl: TTL_MS, failTtl: FAIL_MS, now,
    read: async () => {
      const r = await rpcServer<unknown>("market_browse", { p: { q: query, sort: "price_asc", limit: 24 } }, 2500);
      return r.status === 200 ? marketSummary(r.data) : null;
    },
  });
}
