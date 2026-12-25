"use client";

import { useEffect, useId, useState } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { MK_PRICE_MAX, MK_PRICE_MIN, mkAmtText, mkPick, type MkCommission, type MkListingMine, type MkThreadRow } from "@/lib/market/core";
import { otherName } from "@/lib/market/w3";
import { mkGet } from "@/lib/market/w3-client";
import { w2Whole } from "@/lib/market/w2";
import MkAmt from "../MkAmt";
import MkIcon from "../MkIcon";
import MkModal from "../MkModal";
import "../r2.css";
import "../w2.css";
import { T as M } from "../Market.text";
import RulesLink from "../w4/RulesLink";
import { w2Post } from "../w2/api";
import { w2RefusalText } from "../w2/say";
import { T as W2 } from "../w2.text";
import { T as W3 } from "../w3.text";
import { Sk } from "@/components/site/Sk";

// "Mark sold" (round 2, K13): the seller picks the buyer from the conversations about this listing (or "Someone
// else"), says the price it sold for, and then a centred pop-up says "Sold! If the Marketplace helped, you can pay 1%
// (SAR N)" with how staff ask for it to be paid (marketplace.commission_how). Voluntary, for private sellers and shops
// alike, and never taken from the buyer: nothing is collected here. From a conversation ("Mark sold to this buyer")
// the buyer is already known, so the first question is skipped.
//   listing   the listing (its number, title and asking price)
//   thread    the buyer's conversation when it is already known; else they are asked for
//   onSold    the listing as the database answered it, once it is marked sold
//   onClose   the pop-up is put away (also after the commission pop-up)
type Step = { kind: "who" } | { kind: "price" } | { kind: "done"; price: number; c: MkCommission };

export default function SoldFlow({ listing, thread = null, onSold, onClose }: {
  listing: Pick<MkListingMine, "id" | "title" | "price">; thread?: number | null; onSold: (l: MkListingMine) => void; onClose: () => void;
}) {
  const t = useLocalize(M);
  const m = useLocalize(W2);
  const w3 = useLocalize(W3);
  const locale = useTxLocale();
  const uid = useId();
  const [step, setStep] = useState<Step>(thread ? { kind: "price" } : { kind: "who" });
  const [buyers, setBuyers] = useState<MkThreadRow[] | null>(null);
  const [buyer, setBuyer] = useState<number | null>(thread);
  const [price, setPrice] = useState(listing.price ? String(listing.price) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // the buyers could not be read: said, with Try again - never taken for "no conversations"
  const [readErr, setReadErr] = useState<{ error: string; detail: string } | null>(null);
  const [tries, setTries] = useState(0);

  // the conversations about this listing in which the account is the seller
  useEffect(() => {
    if (thread) return;
    let live = true;
    // this listing's threads only, all of them (the whole inbox stops at its newest 200); a database without that
    // read answers with a refusal, and then the inbox is read as before
    void mkGet<{ items: MkThreadRow[] }>(`/api/market/thread/list?listing=${listing.id}`)
      .then((r) => (r.ok ? r : mkGet<{ items: MkThreadRow[] }>("/api/market/thread/list")))
      .then((r) => {
        if (!live) return;
        if (!r.ok) { setReadErr({ error: r.error, detail: r.detail }); return; }
        const all = Array.isArray(r.items) ? r.items : [];
        const mine = all.filter((x) => x?.role === "seller" && x.listing?.id === listing.id);
        setBuyers(mine);
        if (!mine.length) setStep((s) => (s.kind === "who" ? { kind: "price" } : s));
      });
    return () => { live = false; };
  }, [thread, listing.id, tries]);

  async function sell() {
    const n = w2Whole(price);
    if (n === null || n < MK_PRICE_MIN || n > MK_PRICE_MAX) { setErr(m.need.price); return; }
    setBusy(true);
    setErr(null);
    const r = await w2Post<{ listing: MkListingMine; commission: MkCommission | null }>("/api/market/listing/state", { id: listing.id, action: "sold", price: n, thread: buyer });
    setBusy(false);
    if (!r.ok) { setErr(w2RefusalText(t, m, r.error, r.detail)); return; }
    onSold(r.listing);
    if (r.commission && r.commission.pct > 0) setStep({ kind: "done", price: n, c: r.commission });
    else onClose();
  }

  if (step.kind === "done") {
    const how = mkPick(locale, step.c.how_en, step.c.how_ar).trim();
    return (
      <MkModal title={m.soldYay} onClose={onClose}>
        <p className="mk-r2-soldhelp">{m.soldHelp(String(step.c.pct), mkAmtText(step.c.due))}</p>
        <p className="mk-w2-due"><MkAmt n={step.c.due} word={t.sar} /></p>
        {how && <p className="mk-w2-how mk-user" dir="auto">{how}</p>}
        <RulesLink t={t} anchor="commission" className="mk-w2-poprules" />
        <div className="mk-pop-acts"><button type="button" className="mk-btn" onClick={onClose}>{t.done}</button></div>
      </MkModal>
    );
  }
  if (step.kind === "who") {
    return (
      <MkModal title={m.soldTitle} onClose={onClose}>
        <p className="mk-w2-about"><bdi dir="auto">{listing.title?.trim() || m.untitled}</bdi></p>
        {buyers === null && readErr ? (
          <>
            <p className="mk-err mk-w2-poperr" role="alert">{w2RefusalText(t, m, readErr.error, readErr.detail)}</p>
            <div><button type="button" className="mk-btn2" onClick={() => { setReadErr(null); setTries((n) => n + 1); }}><MkIcon name="again" size={18} />{t.retry}</button></div>
          </>
        ) : buyers === null ? <div className="mk-skel" role="status" aria-busy="true"><Sk /></div> : (
          <fieldset className="mk-set mk-w2-fs">
            <legend>{m.soldWho}</legend>
            <div className="mk-w2-opts">
              {buyers.map((b) => (
                <label key={b.id} className="mk-w2-opt">
                  <input className="mk-radio" type="radio" name={`${uid}-who`} checked={buyer === b.id} onChange={() => setBuyer(b.id)} />
                  <span><b className="mk-user" dir="auto">{otherName(b.other, locale, { buyer: w3.buyer, seller: t.seller_private })}</b></span>
                </label>
              ))}
              <label className="mk-w2-opt">
                <input className="mk-radio" type="radio" name={`${uid}-who`} checked={buyer === null} onChange={() => setBuyer(null)} />
                <span><b>{m.someoneElse}</b></span>
              </label>
            </div>
          </fieldset>
        )}
        <div className="mk-pop-acts">
          <button type="button" className="mk-btn2" onClick={onClose}>{t.cancel}</button>
          <button type="button" className="mk-btn" disabled={buyers === null} onClick={() => setStep({ kind: "price" })}>{m.next}</button>
        </div>
      </MkModal>
    );
  }
  return (
    <MkModal title={m.soldTitle} onClose={onClose} busy={busy}>
      <form className="mk-w2-soldform" onSubmit={(e) => { e.preventDefault(); if (!busy) void sell(); }} noValidate>
        <p className="mk-w2-about"><bdi dir="auto">{listing.title?.trim() || m.untitled}</bdi></p>
        <div className="mk-field">
          <label htmlFor={`${uid}-sold`}>{m.soldPrice}</label>
          <span className="mk-w2-money">
            <span className="mk-amt" aria-hidden="true">{"⃁"}</span>
            <input id={`${uid}-sold`} type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={12} value={price} onChange={(e) => { setPrice(e.target.value); setErr(null); }} aria-invalid={err ? true : undefined} />
          </span>
        </div>
        {err && <p className="mk-err mk-w2-poperr" role="alert">{err}</p>}
        <div className="mk-pop-acts">
          <button type="button" className="mk-btn2" onClick={onClose} disabled={busy}>{t.cancel}</button>
          <button type="submit" className="mk-btn" disabled={busy} aria-busy={busy || undefined}>{m.act.sold}</button>
        </div>
      </form>
    </MkModal>
  );
}
