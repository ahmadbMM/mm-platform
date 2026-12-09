import { useId } from "react";
import { Sar } from "@/components/booking/Sar";
import { KTB_OPTS, KTB_PRICE } from "@/lib/ktbus";
import { ktbusWords } from "./Ktbus.words";
import { xpWords } from "./xp.words";

// "Need a ride to KAUST?" (2026-12-02; lib/ktbus.ts ktbOffer): a card inside the KAUST Triathlon's booked screen and its
// ticket, while the account holds no live KAUST Triathlon Transport booking and a transport date is open to book - never a
// pop-up, never a bar. The three options with their prices, and Book transport to the transport date's own booking steps.
export default function KtbusOffer({ locale, href, className = "" }: { locale: string; href: string; className?: string }) {
  const w = ktbusWords(locale);
  const tid = `${useId()}-ktb-offer-t`; // its own: a bookings list may show the card on several tickets
  const name = { bus: w.bus, van: w.van, both: w.both };
  return (
    <section className={`ktb-offer${className ? ` ${className}` : ""}`} aria-labelledby={tid} data-ktb-offer>
      <svg className="ktb-offer-ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M5 17.5V6.2A2.2 2.2 0 0 1 7.2 4h9.6A2.2 2.2 0 0 1 19 6.2v11.3M5 17.5h14M5 11.5h14M8.5 4v7.5M15.5 4v7.5M7 17.5v2M17 17.5v2M8 14.6h.1M16 14.6h.1" />
      </svg>
      <div className="ktb-offer-b">
        <h3 id={tid} className="ktb-offer-t">{w.offerTitle}</h3>
        <p className="ktb-offer-s">{w.offerSub}</p>
        <ul className="ktb-offer-l">
          {KTB_OPTS.map((o) => <li key={o} data-opt={o}><span>{name[o]}</span><Sar n={KTB_PRICE[o]} word={xpWords(locale).sar} className="tk-amt" /></li>)}
        </ul>
        <a className="ktb-offer-go" href={href}>{w.offerBtn}</a>
      </div>
    </section>
  );
}
