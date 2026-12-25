"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocalize } from "@/i18n/TxProvider";
import { STORE_SORTS, type StoreProduct, type StoreSort } from "@/lib/store-core";
import { BASE_GROUPS, cleanFilters, facetsOf, filterCount, listOf, listQueryOf, listQueryText, noFilters, type CardWhens, type FilterKey, type ListFilters } from "@/lib/store-listing";
import { activeFilters, withoutFilter } from "@/lib/sx-B1-list";
import { T } from "./Store.text";
import { T as W } from "./w2.text";
import FilterPanel from "./FilterPanel";
import Modal from "./Modal";
import ProductCard from "./ProductCard";
import { StIcon } from "./icons";
import { FilterPills, SortMark } from "./sx-B1-parts";
import { T as SPM } from "./spm.text";
import "./sx-B1.css";
import { T as R2 } from "./r2.text";
import { inBlocks, productMatches, searchWords } from "@/lib/store-r2";
import { Ic } from "./bits";
import { isWideCard } from "@/lib/sx-B1-list";
import type { AddedCtx } from "./list-data";

// A list of products: on /store every product under the category tiles (F01), on a category's page that category's
// (O01-E). The order (O04-A, the Sort select) and the filters (O05-C: a panel beside the list on a wide screen, a
// Filters button opening a centred pop-up on a phone) stay in the address (?sort=price-asc&size=M), so a shared link
// opens the same list. The certified pre-owned products sit apart under the new ones, in their own section with its
// drawn badge (F53). On every screen (SM13-B, P11, P18): Filters and Sort are two equal buttons on one row, the order a
// native menu at 16px drawn as a button (iOS does not zoom it); the filters that are on show as pills above the list,
// each taking itself off, and Filters counts them. Bikes take a wider card (SM03-B, ProductCard).
//   The product-management build (2026-11-19): the filter groups are the list's own (`groups`: staff's pick for the
// category, lib/store-cats.ts catFilters), and the order before the visitor picks one is the store's (`dflt`, store.sort),
// left out of the address as Featured was.
//   Round 2 (2026-12-01, G03 + G06): the bikes of a section in a block of their own above the rest, so a row on a computer
// never mixes the bikes' wider card with the others (on a phone and a tablet every card is one cell, two to a row on a
// phone); the cards' green Add opens the Added pop-up (`added`).
//   The Store's own search (B09-A: the Marketplace's "Also N results in the Store" opens /store?q=<words>): the list keeps
// the products whose name, brand or tags start with every word, said as one removable chip above the list (`search`: only
// /store answers ?q=).
//   The address is the list's only state: the search, the order and the filters are read from it (useSearchParams) and a
// pick only rewrites it. A link inside the site to the same page keeps this component mounted, so a list that kept its own
// copy stayed filtered under a clean address (pick a brand, then "All" or the header's Store), and lost the picks on Back.
export default function StoreGrid({ locale, products: all, licence, today, whens, groups = BASE_GROUPS, dflt = "featured", added, search = false }: {
  locale: string; products: StoreProduct[]; licence: boolean; today: string; whens: CardWhens;
  groups?: readonly FilterKey[]; dflt?: StoreSort; added?: AddedCtx; search?: boolean;
}) {
  const sp = useSearchParams();
  const asked = useMemo(() => listQueryOf(sp, dflt), [sp, dflt]);
  const q = search ? (sp.get("q") ?? "").trim().slice(0, 80) : "";
  const products = useMemo(() => { const words = searchWords(q); return words.length ? all.filter((p) => productMatches(p, words)) : all; }, [all, q]);
  const r = useLocalize(R2);
  const t = useLocalize(T);
  const w = useLocalize(W);
  const x = useLocalize(SPM);
  const ctx = useMemo(() => ({ licence, today }), [licence, today]);
  const facets = useMemo(() => facetsOf(products, groups, ctx), [products, groups, ctx]);
  const sort = asked.sort;
  const f = useMemo(() => cleanFilters(asked.filters, facets), [asked, facets]);
  const [open, setOpen] = useState(false);
  const { fresh, certified } = useMemo(() => listOf(products, f, sort, ctx), [products, f, sort, ctx]);
  const shown = fresh.length + certified.length;
  const active = filterCount(f);
  const on = useMemo(() => activeFilters(f, facets), [f, facets]);

  /** The page's address with this query. The state handed over is null, not history.state: Next then takes the new address
   *  up (useSearchParams follows it) without asking the server again, so the list redraws in place, the Filters pop-up stays
   *  open and nothing scrolls. Given its own state back it leaves the address alone. */
  const go = (query: string) => window.history.replaceState(null, "", `${window.location.pathname}${query}${window.location.hash}`);
  const pickSort = (s: StoreSort) => go(listQueryText(window.location.search, f, s, dflt));
  const pickFilters = (nf: ListFilters) => go(listQueryText(window.location.search, nf, sort, dflt));
  const clear = () => pickFilters(noFilters());
  const dropQ = () => {
    const u = new URLSearchParams(window.location.search);
    u.delete("q");
    const s = u.toString();
    go(s ? `?${s}` : "");
  };

  if (!all.length) return <p className="st-empty">{t.emptyStore}</p>;
  const card = (p: StoreProduct, i: number) => <ProductCard key={p.id} p={p} locale={locale} t={t} w={w} x={x} r={r} licence={licence} today={today} whens={whens} eager={i === 0} added={added} />;
  /** A section's cards as their blocks (G03): the bikes, then the rest; `at` counts the cards before it (the first loads first). */
  const grids = (list: StoreProduct[], at: number) => {
    const b = inBlocks(list, isWideCard);
    return (
      <>
        {b.wide.length > 0 && <div className="st-grid st-r2-bikes">{b.wide.map((p, i) => card(p, at + i))}</div>}
        {b.rest.length > 0 && <div className="st-grid">{b.rest.map((p, i) => card(p, at + b.wide.length + i))}</div>}
      </>
    );
  };
  return (
    <div className={`st-list${facets.length ? " has-side" : ""}`}>
      {facets.length > 0 && (
        <aside className="st-side" aria-label={w.filters}>
          <div className="st-side-head">
            <h2>{w.filters}</h2>
            {active > 0 && <button type="button" className="st-clear" onClick={clear}>{w.clearAll}</button>}
          </div>
          <FilterPanel facets={facets} f={f} onChange={pickFilters} locale={locale} t={t} w={w} idp="st-side" />
        </aside>
      )}
      <div className="st-list-main">
        <div className="st-tools">
          {facets.length > 0 && (
            <button type="button" className={`st-filter-btn${active ? " on" : ""}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
              <StIcon name="filter" size={18} />{active ? w.filtersN(String(active)) : w.filters}
            </button>
          )}
          <label className="st-sort">
            <span>{t.sortLabel}</span>
            <SortMark />
            <select value={sort} onChange={(e) => pickSort(e.target.value as StoreSort)}>
              {STORE_SORTS.map((s) => <option key={s} value={s}>{t.sorts[s]}</option>)}
            </select>
          </label>
        </div>
        {q && (
          <div className="st-fpills" role="group" aria-label={r.searchFor}>
            <button type="button" className="st-fpill" onClick={dropQ}>
              <span className="mm-sr">{t.remove} </span><span>{r.searchChip(q)}</span><Ic name="close" size={14} />
            </button>
          </div>
        )}
        <FilterPills on={on} locale={locale} t={t} w={w} onRemove={(k, v) => pickFilters(withoutFilter(f, k, v))} onClear={clear} />
        <p className="st-count" aria-live="polite">{shown === 1 ? t.count1 : t.countN(shown)}</p>
        {shown === 0 ? (
          <div className="st-empty">
            <p>{active || q ? w.noMatch : t.emptyCat}</p>
            {active > 0 && <button type="button" className="bk-btn2" onClick={clear}>{w.clearFilters}</button>}
            {q && !active && <button type="button" className="bk-btn2" onClick={dropQ}>{w.clearFilters}</button>}
          </div>
        ) : (
          <>
            {fresh.length > 0 && grids(fresh, 0)}
            {certified.length > 0 && (
              <section className="st-cert" aria-labelledby="st-cert-h">
                <h2 id="st-cert-h" className="st-h2"><StIcon name="badge" size={24} />{w.certified}</h2>
                {grids(certified, fresh.length)}
              </section>
            )}
          </>
        )}
      </div>
      {open && (
        <Modal title={w.filters} onClose={() => setOpen(false)} closeLabel={t.close}>
          <FilterPanel facets={facets} f={f} onChange={pickFilters} locale={locale} t={t} w={w} idp="st-pop" />
          <div className="st-pop-acts">
            <button type="button" className="bk-btn2" onClick={clear} disabled={!active}>{w.clearAll}</button>
            <button type="button" className="bk-btn grow" onClick={() => setOpen(false)}>{shown === 1 ? w.show1 : w.showN(String(shown))}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
