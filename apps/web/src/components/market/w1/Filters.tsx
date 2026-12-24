"use client";

import { useId, useState, type FormEvent } from "react";
import { MK_CONDITIONS, isMkCondition, type MkCondition } from "@/lib/market/core";
import { W1_SELLERS, w1Digits, w1Key, w1Price, type W1Filters, type W1Seller } from "@/lib/market/w1";
import { w1Height } from "@/lib/market/w1-fit";
import { keptHeight, setMkHeight } from "../r2/store";
import type { MkWords } from "../Market.text";
import type { W1Words } from "../w1.text";

// The further filters of the browse page, behind its Filters button: who is selling (round 2, G07: moved here from
// the bar; private sellers or shops, never MicroMobility), the product type (of the sport picked), the condition, the
// price range, "Fits my height" (K15: the height is kept in this browser) and "Ships to my city" (K19). One form, drawn in two places by components/market/w1/Browse.tsx - inside the centred
// pop-up on a phone, in the side panel on a wide screen - so both behave the same: nothing changes until "Show
// results", and "Clear filters" empties these three and shows the results again.
//   filters   the page's filters; what the form shows when it opens, and again whenever the page's search changes
//   types     the product types offered (lib/market/w1.ts w1TypeOptions): none without a sport
//   onApply   the filters to show
//   popup     drawn inside the pop-up: its buttons are the pop-up's own row
type Draft = { seller: W1Seller | ""; type: string; condition: MkCondition | ""; min: string; max: string; height: string; fit: boolean; ships: boolean };
const draftOf = (f: W1Filters): Draft => ({
  seller: f.seller ?? "", type: f.type ?? "", condition: f.condition ?? "", min: f.min === null ? "" : String(f.min), max: f.max === null ? "" : String(f.max),
  height: f.fit !== null ? String(f.fit) : "", fit: f.fit !== null, ships: f.ships,
});

export default function Filters({ filters, types, onApply, popup = false, t, w }: {
  filters: W1Filters; types: { slug: string; name: string }[]; onApply: (next: W1Filters) => void; popup?: boolean; t: MkWords; w: W1Words;
}) {
  const id = useId();
  const key = w1Key(filters);
  const [seen, setSeen] = useState(key);
  const [d, setD] = useState<Draft>(() => {
    const x = draftOf(filters);
    const h = x.height ? null : keptHeight();
    return h === null ? x : { ...x, height: String(h) };
  });
  // the page's search changed under the form (a chip, the Back button): it shows that search again
  if (seen !== key) { setSeen(key); setD((was) => ({ ...draftOf(filters), height: filters.fit !== null ? String(filters.fit) : was.height })); }

  function submit(e: FormEvent) {
    e.preventDefault();
    let min = w1Price(d.min), max = w1Price(d.max);
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    const h = w1Height(d.height);
    if (h !== null) setMkHeight(h);
    else if (!d.height.trim()) setMkHeight(null); // an emptied field forgets the kept height
    onApply({
      ...filters, seller: d.seller || null, type: types.some((x) => x.slug === d.type) ? d.type : null, condition: isMkCondition(d.condition) ? d.condition : null,
      min, max, fit: d.fit && h !== null ? h : null, ships: d.ships,
    });
  }
  const clear = () => {
    const next: W1Filters = { ...filters, seller: null, type: null, condition: null, min: null, max: null, fit: null, ships: false };
    // the form empties too: in the side panel it stays on screen, and the page's search may not have changed
    setD((was) => ({ ...draftOf(next), height: was.height }));
    onApply(next);
  };

  return (
    <form className="mk-w1-form" onSubmit={submit} noValidate>
      <fieldset className="mk-set">
        <legend>{w.seller}</legend>
        <div className="mk-opts">
          {(["", ...W1_SELLERS] as const).map((k) => (
            <label key={k || "any"} className="mk-opt">
              <input type="radio" name={`${id}-seller`} value={k} checked={d.seller === k} onChange={() => setD({ ...d, seller: k })} />
              <span>{k ? w.sellers[k] : w.anySeller}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {types.length > 0 && (
        <div className="mk-field">
          <label htmlFor={`${id}-type`}>{w.type}</label>
          <select id={`${id}-type`} value={d.type} onChange={(e) => setD({ ...d, type: e.target.value })}>
            <option value="">{w.allTypes}</option>
            {types.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
          </select>
        </div>
      )}
      <fieldset className="mk-set">
        <legend>{w.condition}</legend>
        <div className="mk-opts">
          {(["", ...MK_CONDITIONS] as const).map((c) => (
            <label key={c || "any"} className="mk-opt">
              <input type="radio" name={`${id}-cond`} value={c} checked={d.condition === c} onChange={() => setD({ ...d, condition: c })} />
              <span>{c ? t[`cond_${c}`] : w.anyCondition}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="mk-set">
        <legend>{w.price}</legend>
        <div className="mk-w1-range">
          <div className="mk-field">
            <label htmlFor={`${id}-min`}>{w.priceMin}</label>
            <input id={`${id}-min`} type="text" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={6} value={d.min} onChange={(e) => setD({ ...d, min: w1Digits(e.target.value) })} />
          </div>
          <div className="mk-field">
            <label htmlFor={`${id}-max`}>{w.priceMax}</label>
            <input id={`${id}-max`} type="text" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={6} value={d.max} onChange={(e) => setD({ ...d, max: w1Digits(e.target.value) })} />
          </div>
        </div>
      </fieldset>
      <fieldset className="mk-set">
        <legend>{w.fitTitle}</legend>
        <div className="mk-w1-fit">
          <div className="mk-field">
            <label htmlFor={`${id}-h`}>{w.height}</label>
            <input id={`${id}-h`} type="text" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={3} value={d.height}
              onChange={(e) => { const v = w1Digits(e.target.value).slice(0, 3); setD({ ...d, height: v, fit: d.fit && w1Height(v) !== null }); }} />
          </div>
          <label className="mk-check">
            <input type="checkbox" checked={d.fit} disabled={w1Height(d.height) === null} onChange={(e) => setD({ ...d, fit: e.target.checked })} />
            <span>{w.fitOnly}</span>
          </label>
        </div>
      </fieldset>
      <label className="mk-check">
        <input type="checkbox" checked={d.ships} onChange={(e) => setD({ ...d, ships: e.target.checked })} />
        <span>{w.shipsMine}</span>
      </label>
      <div className={popup ? "mk-pop-acts" : "mk-w1-form-acts"}>
        <button type="button" className="mk-btn2" onClick={clear}>{w.clear}</button>
        <button type="submit" className="mk-btn">{w.apply}</button>
      </div>
    </form>
  );
}
