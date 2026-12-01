"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useLocalize } from "@/i18n/TxProvider";
import { inboxHref, listingHref, mkErrorKey, type MkMe, type MkNameMode } from "@/lib/market/core";
import { nameModes, offerAmount, signInHref, writeRefusal } from "@/lib/market/w3";
import { mkGet, mkPost } from "@/lib/market/w3-client";
import MkIcon from "../MkIcon";
import MkModal from "../MkModal";
import "../r2.css";
import "../w2.css";
import { T as S, mkErrorText } from "../Market.text";
import { T as W3 } from "../w3.text";

// "Make offer" on a listing's page, beside Message (round 2, K07-A): a centred pop-up with the amount (the asking
// price to start from) and, when no conversation exists yet, how the buyer is named; sending puts an offer card in
// the conversation ("Offer 2,900 · Accept / Counter / Decline · ends in 24 h") and goes there. Not binding: the deal
// still happens off the site, and an accepted offer reserves nothing by itself. A visitor with no account is sent to
// sign in and comes back with the pop-up open.
export const MK_OFFER_HASH = "#mk-offer";

export default function Offer({ listingId, title, price, signedIn, threadId, className = "" }: {
  listingId: number; title: string; price: number; signedIn: boolean; threadId: number | null; className?: string;
}) {
  const w = useLocalize(W3);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!signedIn || window.location.hash !== MK_OFFER_HASH) return;
    const id = requestAnimationFrame(() => {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      setOpen(true);
    });
    return () => cancelAnimationFrame(id);
  }, [signedIn]);
  const cls = `mk-btn2${className ? ` ${className}` : ""}`;
  if (!signedIn) return <a className={cls} href={signInHref(listingHref(listingId) + MK_OFFER_HASH)}><MkIcon name="tag" size={18} />{w.offerTitle}</a>;
  return (
    <>
      <button type="button" className={cls} onClick={() => setOpen(true)} aria-haspopup="dialog"><MkIcon name="tag" size={18} />{w.offerTitle}</button>
      {open && <OfferPop listingId={listingId} title={title} price={price} threadId={threadId} onClose={() => setOpen(false)} />}
    </>
  );
}

function OfferPop({ listingId, title, price, threadId, onClose }: { listingId: number; title: string; price: number; threadId: number | null; onClose: () => void }) {
  const s = useLocalize(S);
  const w = useLocalize(W3);
  const router = useRouter();
  const uid = useId();
  const [me, setMe] = useState<MkMe | null>(null);
  const [fail, setFail] = useState("");
  const [amount, setAmount] = useState(String(price));
  const [mode, setMode] = useState<MkNameMode>("none");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    void mkGet<{ signedIn: boolean; me?: MkMe }>("/api/market/me").then((r) => {
      if (!live) return;
      if (r.ok && r.me) setMe(r.me); else setFail(r.ok ? "signin" : mkErrorKey(r.error, r.detail));
    });
    return () => { live = false; };
  }, []);

  async function send() {
    const n = offerAmount(amount);
    if (n === null) { setErr("input"); return; }
    setBusy(true);
    setErr("");
    const r = await mkPost<{ thread_id: number }>("/api/market/offer", { listing: listingId, amount: n, nameMode: mode });
    if (r.ok && typeof r.thread_id === "number") { router.push(inboxHref(r.thread_id)); return; }
    setBusy(false);
    setErr(r.ok ? "generic" : mkErrorKey(r.error, r.detail));
  }

  const refused = me ? writeRefusal(me) : null;
  return (
    <MkModal title={w.offerTitle} onClose={onClose} busy={busy}>
      <p className="mk-w3-about mk-user" dir="auto">{title}</p>
      {!me && !fail && <p className="mk-w3-wait" role="status" aria-busy="true">{w.loading}</p>}
      {(fail || refused) && (
        <>
          <p className="mk-err" role="alert">{mkErrorText(s, fail || refused || "generic")}</p>
          <div className="mk-pop-acts"><button type="button" className="mk-btn2" onClick={onClose}>{s.close}</button></div>
        </>
      )}
      {me && !refused && (
        <form className="mk-w3-first" onSubmit={(e) => { e.preventDefault(); if (!busy) void send(); }} noValidate>
          <div className="mk-field">
            <label htmlFor={`${uid}-a`}>{w.offerAmount}</label>
            <span className="mk-w2-money">
              <span className="mk-amt" aria-hidden="true">{"⃁"}</span>
              <input id={`${uid}-a`} type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={9} value={amount}
                onChange={(e) => { setAmount(e.target.value); setErr(""); }} aria-invalid={err ? true : undefined} />
            </span>
          </div>
          {!threadId && nameModes(me.names?.short).length > 1 && (
            <fieldset className="mk-set">
              <legend>{w.nameLabel}</legend>
              <div className="mk-opts">
                <label className="mk-opt">
                  <input type="radio" name={`${uid}-n`} checked={mode === "short"} onChange={() => setMode("short")} disabled={busy} />
                  <span className="mk-user" dir="auto">{me.names.short}</span>
                </label>
                <label className="mk-opt">
                  <input type="radio" name={`${uid}-n`} checked={mode === "none"} onChange={() => setMode("none")} disabled={busy} />
                  <span>{w.buyer}</span>
                </label>
              </div>
            </fieldset>
          )}
          {err && <p className="mk-err" role="alert">{mkErrorText(s, err)}</p>}
          <div className="mk-pop-acts">
            <button type="button" className="mk-btn2" onClick={onClose} disabled={busy}>{s.cancel}</button>
            <button type="submit" className="mk-btn" disabled={busy} aria-busy={busy || undefined}>{w.offerSend}</button>
          </div>
        </form>
      )}
    </MkModal>
  );
}
