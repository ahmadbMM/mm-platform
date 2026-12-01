import { NextResponse } from "next/server";
import { alsoShown } from "@/lib/shell-r2";
import { loadSiteContent, marketplaceOn } from "@/lib/site";
import { MK_SEARCH_COUNT_MAX, mkSearchCount } from "@/lib/market/server";

// B09-A for the header's search (a client): how many Marketplace listings the typed words find, for its line "Also N
// results in the Marketplace". Nothing while the Marketplace's switch is off. The same words give the same answer for a
// minute at the edge.
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  let n = 0;
  if (q.length >= 2 && marketplaceOn(await loadSiteContent())) {
    const c = await mkSearchCount(q).catch(() => 0);
    n = alsoShown(q, c) ? c : 0;
  }
  return NextResponse.json({ market: n, more: n >= MK_SEARCH_COUNT_MAX }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });
}
