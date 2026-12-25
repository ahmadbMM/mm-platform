import { sar } from "@/lib/store-core";
import { tabbyPart } from "@/lib/store-pdp";
import type { R2Text } from "./r2.text";

// "or 4 payments of 101.50 with tabby  Learn more" (F29, ST06): under every product's price and under the cart's total
// (2026-12-25: it was a bike's alone, and Tabby looks for both before it goes live). Our own words and Tabby's mark, and
// Learn more opens Tabby's own page with its plans for this price, in a tab of its own: what its guide gives a site that
// writes the line itself, as this one does because its security headers load no script of Tabby's. `more` is that page's
// address without the price (lib/store-api.ts tabbyLine), null while the line is off. The amount follows what is picked
// and what the cart holds.
export default function TabbyLine({ r, amount, more }: { r: R2Text; amount: number; more: string | null }) {
  if (!more || !(amount > 0)) return null;
  return (
    <p className="st-tabby">
      <span>{r.tabby(sar(tabbyPart(amount)))}</span>
      {/* Tabby's own mark, as Tabby draws it (owner: payment marks keep their original artwork) */}
      <img src="/site/payments/tabby.svg" alt="tabby" width={52} height={20} />
      <a href={`${more}&price=${amount.toFixed(2)}`} target="_blank" rel="noopener" aria-label={`${r.tabbyMore}: Tabby`}>{r.tabbyMore}</a>
    </p>
  );
}
