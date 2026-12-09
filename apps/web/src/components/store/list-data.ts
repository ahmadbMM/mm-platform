import { intlOf } from "@/i18n/locales";
import { serverLocalize } from "@/i18n/dicts";
import { cardWhens, listProducts, listQueryOf, type CardWhens, type FilterKey, type ListFilters, type WhenWords } from "@/lib/store-listing";
import type { StoreProduct, StoreSort } from "@/lib/store-core";
import { catFilters, type StoreCat } from "@/lib/store-cats";
import type { StoreState } from "./store-data";
import { T as W } from "./w2.text";
import { T as ST } from "./Store.text";
import { T as B1 } from "./sx-B1.text";
import { addedSets, priceMap, type AddedSet, type PriceMap } from "@/lib/store-r2";

/** What the Added pop-up (ST07) totals the cart with and the free-delivery line (ST09) it may say. */
export type AddedCtx = { prices: PriceMap; freeOver: number | null; sets?: AddedSet[] };
export const addedCtx = (s: StoreState): AddedCtx => ({ prices: priceMap(s.store.products), freeOver: s.freeOver, sets: addedSets(s.store.products, s.licence) });

// What a list page (/store, a category's page, Saved) hands its cards (chain w2): the products without their long texts,
// whether a former price may show (the discount licence), today in Riyadh, and the delivery chip each kind of card says
// (F05), written here because the server has every language's dates.
//   The product-management build (2026-11-19): the filter groups the list offers (`groups`: the category's own, else the
// store's) and the store's own order (`dflt`, store.sort).
export type ListProps = { products: StoreProduct[]; licence: boolean; today: string; whens: CardWhens; groups?: readonly FilterKey[]; dflt?: StoreSort; added?: AddedCtx };
//   Round 2 (2026-12-01): the lists show the shelf (G04: products with a photo) and hand the cards what the Added pop-up
// says (ST07, ST09: every variant's price for the cart's total, and the free-delivery mark).
export function listProps(s: StoreState, locale: string, products: readonly StoreProduct[] = s.shelf.products, cat: StoreCat | null = null): ListProps {
  return {
    added: addedCtx(s),
    products: listProducts(products),
    licence: !!s.licence,
    today: s.today,
    whens: cardWhens(s.settings, s.today, intlOf(locale), wordsOf(locale)),
    groups: catFilters(s.cats, cat),
    dflt: s.rules.sort,
  };
}

/** The delivery chip's words: the days, and each way's own name for a way staff gave no days (SM04-B). */
function wordsOf(locale: string): WhenWords {
  const st = serverLocalize(ST, locale);
  return { ...serverLocalize(W, locale), ways: { pickup: serverLocalize(B1, locale).collectJeddah, jeddah: st.jeddah, ksa: st.ksa } };
}

/** The order and filters a list page's address asks for (no order asked for: the store's own, `dflt`). */
export const listStart = (q: Record<string, string | string[] | undefined>, dflt: StoreSort = "featured"): { sort: StoreSort; filters: ListFilters } => listQueryOf(q, dflt);
