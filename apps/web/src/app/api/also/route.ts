import { NextResponse } from "next/server";
import { alsoShown } from "@/lib/shell-r2";
import { loadSiteContent, marketplaceOn } from "@/lib/site";
import { MK_SEARCH_COUNT_MAX, mkSearchCount } from "@/lib/market/server";
import { withinLimit } from "@/lib/rate-limit";

// B09-A for the header's search (a client): how many Marketplace listings the typed words find, for its line "Also N
// results in the Marketplace". Nothing while the Marketplace's switch is off. The same words give the same answer for a
// minute: the front Worker keeps nothing under /api (lib/page-cache.ts), so the answer is kept here, in this Worker's
// own cache, by the words alone; and a connection's searches are counted like the Marketplace's other requests (full
// review 2026-12-24: each new set of words was an uncounted search of the database).
const HEADERS = { "Cache-Control": "public, max-age=60, s-maxage=60" };
type EdgeCache = { match(key: string): Promise<Response | undefined>; put(key: string, res: Response): Promise<void> };
const edge = (): EdgeCache | null => {
  try { return (globalThis as { caches?: { default?: EdgeCache } }).caches?.default ?? null; } catch { return null; }
};

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ market: 0, more: false }, { headers: HEADERS });
  const key = `${new URL(req.url).origin}/api/also?q=${encodeURIComponent(q.toLowerCase())}`;
  const cache = edge();
  try { const hit = await cache?.match(key); if (hit) return hit; } catch { /* no cache here: asked afresh */ }
  if (!(await withinLimit(req, "market"))) return NextResponse.json({ market: 0, more: false }, { status: 429, headers: { "Cache-Control": "no-store" } });
  let n = 0;
  if (marketplaceOn(await loadSiteContent())) {
    const c = await mkSearchCount(q).catch(() => 0);
    n = alsoShown(q, c) ? c : 0;
  }
  const res = NextResponse.json({ market: n, more: n >= MK_SEARCH_COUNT_MAX }, { headers: HEADERS });
  try { await cache?.put(key, res.clone()); } catch { /* not kept: the next one asks again */ }
  return res;
}
