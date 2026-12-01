import AlsoLine from "@/components/site/AlsoLine";
import { T as SHOP } from "@/components/site/shop.text";
import { serverLocalize } from "@/i18n/dicts";
import { alsoCount, alsoShown } from "@/lib/shell-r2";
import { loadSiteContent } from "@/lib/site";
import { storeOpen } from "@/lib/store-core";
import { marketplaceOn } from "@/lib/site";
import { MK_SEARCH_COUNT_MAX, mkSearchCount } from "@/lib/market/server";
import { storeSearchCount } from "@/lib/store-search-count";

/** B09-A on a page: the line for a search's words when the other part matches. `where` is the part the line leads to:
 *  "store" on the Marketplace's search (only while the site's own store is open), "market" on the Store's (only while
 *  the Marketplace's switch is on). Nothing for no words, nothing found, or a count that could not be read. */
export default async function AlsoIn({ locale, q, where }: { locale: string; q: string; where: "store" | "market" }) {
  if (q.trim().length < 2) return null;
  const content = await loadSiteContent();
  if (where === "store" ? !storeOpen(content) : !marketplaceOn(content)) return null;
  const n = await (where === "store" ? storeSearchCount(q) : mkSearchCount(q)).catch(() => null);
  if (!alsoShown(q, n)) return null;
  const t = serverLocalize(SHOP, locale);
  return <AlsoLine where={where} q={q} label={where === "store" ? t.alsoStore(n) : t.alsoMarket(alsoCount(n, n >= MK_SEARCH_COUNT_MAX))} />;
}
