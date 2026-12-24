"use client";

import { useEffect } from "react";
import { Link } from "@/i18n/navigation";
import { useLocalize } from "@/i18n/TxProvider";
import { MAX_SAVED } from "@/lib/store-lists";
import { bySlugs } from "@/lib/store-listing";
import type { ListProps } from "./list-data";
import ProductCard from "./ProductCard";
import { T } from "./Store.text";
import { useHydrated } from "./useCart";
import { savedKeep, useSaved } from "./useLists";
import { T as W } from "./w2.text";
import { T as SPM } from "./spm.text";
import { T as R2 } from "./r2.text";
import { inBlocks } from "@/lib/store-r2";
import { isWideCard } from "@/lib/sx-B1-list";

// /store/saved (F07): the products this browser saved with a card's heart, newest first, as the store's cards (a heart
// tapped again takes one out). No account: the list is kept in this browser alone. Drawn once the page runs in the
// browser, which is where the list is. A list a friend shared (N01, the "do all" build of 2026-11-18:
// /store/saved?list=...) shows those products instead, each with its own heart.
export default function SavedList({ locale, products, licence, today, whens, added, shared = null }: ListProps & { locale: string; shared?: string[] | null }) {
  const t = useLocalize(T);
  const r = useLocalize(R2);
  const w = useLocalize(W);
  const x = useLocalize(SPM);
  const own = useSaved();
  const slugs = shared ?? own;
  const ready = useHydrated();
  // a saved product that left the shelf (unpublished, renamed) leaves this browser's list, so the header's heart counts
  // what this page lists; never while the shelf came back empty (a failed read must not wipe the list)
  useEffect(() => {
    if (ready && shared == null && products.length && own.length) savedKeep(products.map((p) => p.slug));
  }, [ready, shared, products, own]);
  if (!ready) return <div className="st-cart-wait" />;
  const list = bySlugs(products, slugs, MAX_SAVED);
  const blocks = inBlocks(list, isWideCard);
  if (!list.length) {
    return (
      <div className="st-empty">
        <p>{w.savedEmpty}</p>
        <Link href="/store" className="bk-btn">{t.browse}</Link>
      </div>
    );
  }
  return (
    <>
      <p className="st-count" aria-live="polite">{list.length === 1 ? t.count1 : t.countN(list.length)}</p>
      {/* round 2 (G03): the bikes in a block of their own, so a row never mixes the two card sizes */}
      {[blocks.wide, blocks.rest].filter((b) => b.length).map((b, n) => (
        <div key={n} className="st-grid">
          {b.map((p, i) => <ProductCard key={p.id} p={p} locale={locale} t={t} w={w} x={x} r={r} licence={licence} today={today} whens={whens} eager={n === 0 && i === 0} added={added} />)}
        </div>
      ))}
    </>
  );
}
