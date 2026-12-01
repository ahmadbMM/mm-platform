import { loadSiteContent } from "./site";
import { loadStore } from "./store";
import { storeOpen } from "./store-core";
import { riyadhToday } from "./store-delivery";
import { searchCount } from "./store-r2";
import { storeRules, withRules } from "./store-rules";

// For the site's shell (Store + Marketplace round 2, B09-A: "Also N results in the Store" on the Marketplace's search):
// how many of the store's products a search finds, by the store's own rules (lib/store-r2.ts searchCount: every word
// the start of a word of the product's name, brand or tags, as /store?q= lists them; never a Preview, never one without a photo).
// 0 while the store is closed, or when it could not be read. Server only: the products are read with the public key and
// kept a minute (lib/store.ts).
export async function storeSearchCount(q: string): Promise<number> {
  if (!q.trim()) return 0;
  const [content, store] = await Promise.all([loadSiteContent(), loadStore()]);
  if (!store || !storeOpen(content)) return 0;
  return searchCount(withRules(store.products, storeRules(content), riyadhToday(), Date.now()), q);
}
