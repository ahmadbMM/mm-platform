// placeholder: replaced by WT
import { loadStore } from "@/lib/store";
import { holds } from "@/lib/sx-B1-search";

/** How many of the store's products a search's words find (B09-A's "Also N results in the Store"). The Store builder's
 *  real count replaces this file at integration. */
export async function storeSearchCount(q: string): Promise<number> {
  const words = q.trim();
  if (words.length < 2) return 0;
  const store = await loadStore();
  return (store?.products ?? []).filter((p) => holds(`${p.name_en} ${p.name_ar ?? ""}`, words)).length;
}
