"use client";

import { useEffect, useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { sar } from "@/lib/pay/money";
import { tabbyQuarter } from "@/lib/store-checkout";
import { T as W } from "@/components/store/w4.text";

// Tabby's "Pay in 4" on the payment page (F84), under Moyasar's form and behind the same tick: Tabby's mark, what each
// payment is, and the way to Tabby's own page. Whether Tabby takes this buyer and amount is asked by the server as the page
// opens (lib/pay/tabby.ts tabbyRefusal) and streamed into the tile, so a slow answer holds up nothing else on the page:
// only this button waits for it. The answer rides on the page's own response, which a dropped connection cuts: the tile
// reads it after it is drawn and never suspends on it, so a cut answer neither stops the page nor leaves the button dead
// (tabbyAnswer). Refused then, or when the press opened the checkout, the tile says why in Tabby's own
// words in place of the amounts and the button, readable whether or not the tick is given.
type Tile = { amount: number; agreed: boolean; busy: boolean; onGo: () => void };

export function TabbyDrawn({ amount, agreed, busy, onGo, no, pressed = false }: Tile & { no: string | null; pressed?: boolean }) {
  const w = useLocalize(W);
  const why = useRef<HTMLParagraphElement>(null);
  // the press Tabby refused takes its own button away: the keyboard and a screen reader go to why, not to the page's top
  useEffect(() => { if (pressed) why.current?.focus(); }, [pressed]);
  const mark = <img src="/site/payments/tabby.svg" alt="Tabby" width={58} height={37} />;
  if (no) {
    return (
      <div className="py-tb no">
        {mark}
        <span><b>{w.tabby}</b></span>
        <p ref={why} tabIndex={-1}>{w.tabbyErr[no] ?? w.tabbyErr.not_available}</p>
      </div>
    );
  }
  return (
    <div className={`py-tb${agreed ? "" : " off"}`} inert={!agreed}>
      {mark}
      <span><b>{w.tabby}</b><small><bdi className="tk-amt">{w.tabbyParts(sar(tabbyQuarter(amount)))}</bdi></small></span>
      <button type="button" className="bk-btn2" onClick={onGo} disabled={busy} aria-busy={busy}>{w.tabbyGo}</button>
    </div>
  );
}

type Asked = Tile & {
  /** Tabby's background answer: why it will not take this order, null when it will (or never answered). */
  check: Promise<string | null>;
  /** Why Tabby refused the checkout the shopper's press opened, null until it does. */
  refused: string | null;
};
/** How long the button waits for the answer: the server stops asking Tabby after 5 seconds, and the way here takes some. */
const ANSWER_MS = 7000;
/** Tabby's background answer, or null, which offers Tabby, when it is lost on the way or late: no answer never hides it
 *  (lib/pay/tabby.ts tabbyRefusal says the same of Tabby's own silence). Never rejects. The streamed promise's `then`
 *  gives nothing back, so it is only ever listened to, never chained. */
export function tabbyAnswer(check: Promise<string | null>, ms: number = ANSWER_MS): Promise<string | null> {
  return new Promise((told) => {
    const late = setTimeout(() => told(null), ms);
    const say = (no: string | null) => { clearTimeout(late); told(no); };
    check.then(say, () => say(null));
  });
}

export default function TabbyTile({ check, refused, ...t }: Asked) {
  const [no, setNo] = useState<string | null | undefined>(undefined); // undefined until the answer is here
  useEffect(() => {
    let live = true;
    void tabbyAnswer(check).then((x) => { if (live) setNo(x); });
    return () => { live = false; };
  }, [check]);
  return <TabbyDrawn {...t} busy={t.busy || no === undefined} no={refused ?? no ?? null} pressed={refused !== null} />;
}
