import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { serverLocalize } from "@/i18n/dicts";
import { pickBi, sar, type StoreProduct, type StoreReview } from "@/lib/store-core";
import { warrantyMonths, warrantyParts } from "@/lib/store-policy";
import { cmText, type SpecGroup } from "@/lib/store-sections";
import { marketLine } from "@/lib/store-market";
import { marketQuery, preOwnedRecord } from "@/lib/store-r2";
import { T } from "./r2.text";
import { T as W3B } from "./w3b.text";
import { T as B2 } from "./sx-B2.text";
import { FitPanel, InTheBox, SpecTable } from "./pdp";
import ReviewList from "./pdp/ReviewList";
import { Ic } from "./bits";
import { StIcon } from "./icons";
import { B2Icon } from "./sx-B2-icons";
import "./r2.css";

// A product page's round 2 parts (owner picks 2026-12-01), drawn by the server.

/** B05-C: "3 used from SAR 2,900 in the Marketplace", one fact row under Buy now, while the Marketplace is on and it has
 *  live listings matching the product's brand and model words (lib/store-market.ts, cheapest first). Streamed in after
 *  the page; nothing when there are none or the answer is slow. The row links to the Marketplace's search for the same
 *  words. */
export async function MarketFact({ p, locale, on }: { p: StoreProduct; locale: string; on: boolean }) {
  const q = on ? marketQuery(p) : "";
  if (!q) return null;
  const m = await marketLine(q);
  if (!m) return null;
  const t = serverLocalize(T, locale);
  return (
    <li className="st-b2-fact st-r2-market">
      <B2Icon name="history" />
      <span><Link href={`/marketplace?q=${encodeURIComponent(q)}`}>{t.marketLine(m.more ? `${m.n}+` : String(m.n), sar(m.from))}</Link></span>
    </li>
  );
}

/** One folding row (ST05-A): its title, open and shut by a tap (a native <details>). */
function Fold({ id, title, open = false, children }: { id: string; title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="st-r2-fold" id={id} open={open || undefined}>
      <summary>{title}</summary>
      <div className="st-r2-fold-body">{children}</div>
    </details>
  );
}

/** ST05-A: the product page's lower half as folding rows: Details (the description and the specifications), Size and
 *  geometry (each size's rider height, the fit), In the box and assembly, Warranty and service (the warranty, a pre-owned
 *  product's grade, record and workshop checklist, G02, and the free first check-up) and Reviews. A row only with
 *  something in it; Details opens by itself. */
export function FoldRows({ p, locale, desc, specs, reviews, checkup, serviced }: {
  p: StoreProduct; locale: string; desc: string[]; specs: SpecGroup[]; reviews: readonly StoreReview[]; checkup: number | null; serviced: string | null;
}) {
  const t = serverLocalize(T, locale);
  const w = serverLocalize(W3B, locale);
  const b = serverLocalize(B2, locale);
  const sizes = p.sizes.filter((s) => s.height);
  const hasFit = !!p.fit && !!(p.fit.fit || p.fit.size || p.fit.best);
  const months = warrantyMonths(p);
  const { years, months: rest } = warrantyParts(months);
  const pre = p.condition === "certified";
  const rec = preOwnedRecord(p, t, () => serviced ?? "");
  return (
    <div className="st-r2-folds">
      {(desc.length > 0 || specs.length > 0) && (
        <Fold id="st-r2-details" title={t.foldDetails} open>
          {desc.map((d, i) => <p key={i} className="st-r2-plain">{d}</p>)}
          <SpecTable groups={specs} locale={locale} />
        </Fold>
      )}
      {(sizes.length > 0 || hasFit) && (
        <Fold id="st-r2-size" title={t.foldSize}>
          {sizes.length > 0 && (
            <table className="st-r2-sizes">
              <thead><tr><th scope="col">{t.sizeCol}</th><th scope="col">{t.heightCol}</th></tr></thead>
              <tbody>{sizes.map((s) => <tr key={s.size}><td><bdi>{s.size}</bdi></td><td>{s.height ? cmText(s.height, w) : ""}</td></tr>)}</tbody>
            </table>
          )}
          <FitPanel p={p} locale={locale} />
        </Fold>
      )}
      {p.box.length > 0 && <Fold id="st-r2-box" title={t.foldBox}><InTheBox p={p} locale={locale} /></Fold>}
      <Fold id="st-r2-warranty" title={t.foldWarranty}>
        <p className="st-r2-plain"><StIcon name="shield" size={18} /> {rest ? t.warrantyMonths(months) : t.warrantyYears(years)}</p>
        {pre && (p.grade || rec) && (
          <p className="st-r2-pre">
            <span className="st-mark st-r2-grade">{p.grade ? t.gradeOf(t.grade[p.grade]) : t.preOwned}</span>
            {rec && <span className="st-r2-pre-rec">{rec}</span>}
          </p>
        )}
        {pre && p.checklist.length > 0 && (
          <>
            <h3 className="st-pd-h3">{t.checklistH}</h3>
            <ul className="st-r2-check">
              {p.checklist.map((c, i) => <li key={i}><Ic name="tick" size={16} /><bdi>{pickBi(locale, c)}</bdi></li>)}
            </ul>
          </>
        )}
        {checkup !== null && <p className="st-r2-plain"><StIcon name="spanner" size={18} /> {b.checkup(checkup)}</p>}
      </Fold>
      {reviews.length > 0 && <Fold id="st-r2-reviews" title={t.foldReviews}><ReviewList reviews={reviews} locale={locale} /></Fold>}
    </div>
  );
}
