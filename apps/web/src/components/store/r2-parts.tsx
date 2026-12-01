import { sar } from "@/lib/store-core";
import { RETURN_DAYS } from "@/lib/store-policy";
import { listProducts } from "@/lib/store-listing";
import type { StoreProduct } from "@/lib/store-core";
import type { ListProps } from "./list-data";
import ProductCard from "./ProductCard";
import type { StoreText } from "./Store.text";
import type { W2Text } from "./w2.text";
import type { SpmText } from "./spm.text";
import type { R2Text } from "./r2.text";
import { Ic } from "./bits";
import { StIcon } from "./icons";
import "./r2.css";

// The store page's round 2 pieces (owner picks 2026-12-01), drawn by the server.

/** ST01-A: one thin strip under the Store's title: pickup in Jeddah (while staff offer it), free delivery over the amount
 *  staff set (store.delivery.freeOver, what checkout charges by: lib/store-r2.ts freeDeliveryOver), the return window
 *  (lib/store-policy.ts RETURN_DAYS), then the payment marks checkout takes: mada and Apple Pay, and Tabby only while it
 *  is on. The brands' own artwork, never redrawn (as PayMarks). */
export function PromiseStrip({ r, pickup, freeOver, tabby }: { r: R2Text; pickup: boolean; freeOver: number | null; tabby: boolean }) {
  return (
    <ul className="st-r2-promise" aria-label={r.promises}>
      {pickup && <li><StIcon name="spanner" size={18} /><span>{r.promisePickup}</span></li>}
      {freeOver !== null && <li><Ic name="truck" size={18} /><span>{r.promiseFree(sar(freeOver))}</span></li>}
      <li><StIcon name="shield" size={18} /><span>{r.promiseReturns(RETURN_DAYS)}</span></li>
      <li className="st-r2-marks" aria-label={r.payWays}>
        <img src="/site/payments/mada-color.svg" alt="mada" width={100} height={34} />
        <img src="/site/payments/applepay.svg" alt="Apple Pay" width={166} height={106} />
        {tabby && <img src="/site/payments/tabby.svg" alt="tabby" width={52} height={20} />}
      </li>
    </ul>
  );
}

/** ST13: the ride-ready kits staff flag (store_products.kit), one row of their cards (each with its "Kit" mark) that swipes
 *  sideways, as a collection's row; nothing without a kit. */
export function KitsRow({ kits, locale, list, t, w, x, r }: {
  kits: StoreProduct[]; locale: string; list: Omit<ListProps, "products">; t: StoreText; w: W2Text; x: SpmText; r: R2Text;
}) {
  if (!kits.length) return null;
  return (
    <section className="st-coll st-r2-kits" aria-labelledby="st-r2-kits-h">
      <div className="st-coll-head"><h2 id="st-r2-kits-h" className="st-h2">{r.kitsH}</h2></div>
      <ul className="st-coll-row">
        {listProducts(kits).map((p) => (
          <li key={p.id}>
            <ProductCard p={p} locale={locale} t={t} w={w} x={x} r={r} licence={list.licence} today={list.today} whens={list.whens} added={list.added} />
          </li>
        ))}
      </ul>
    </section>
  );
}
