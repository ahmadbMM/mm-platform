"use client";

import { useState } from "react";
import { sarText } from "./Sar";
import { KTB_OPTS, KTB_PRICE, type KtbOpt } from "@/lib/ktbus";
import type { KtbusWords } from "@/components/xp/Ktbus.words";

// A KAUST Triathlon Transport ticket's facts (2026-12-02; lib/ktbus.ts), in the KAUST Triathlon's "Red Sea Dawn" box
// (booking.css .tk-kt-know): the option with its price (Change while the place is not paid yet), the meeting point with its
// map, the gathering time or "To be announced", and the round trip. A booking whose option did not save (the database
// prices the row from it: customer_set_kt_trans) asks "Choose your transport" with the three, here. A pick goes through
// /api/account/kt-trans; the page is drawn again after it, so the amount to transfer is the database's new one.
type Props = {
  entryId: string;
  opt: KtbOpt | null;
  /** Staff confirmed the transfer: the option stays as it is (the database refuses PAID). */
  paid: boolean;
  /** The meeting point's map, the gathering time in the page's clock ("" until staff set it). */
  meetMap: string | null; gather: string;
  w: KtbusWords;
  t: { change: string; failed: string; map: string };
};

export default function KtbusKnow({ entryId, opt: initial, paid, meetMap, gather, w, t }: Props) {
  const [opt, setOpt] = useState<KtbOpt | null>(initial);
  const [open, setOpen] = useState(!initial);
  const [pick, setPick] = useState<KtbOpt | null>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const name: Record<KtbOpt, string> = { bus: w.bus, van: w.van, both: w.both };
  const line: Record<KtbOpt, string> = { bus: w.busD, van: w.vanD, both: w.bothD };

  async function save() {
    if (!pick || busy) return;
    if (pick === opt) { setOpen(false); return; }
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/account/kt-trans", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ entryId, opt: pick }) });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (b?.ok || b?.error === "signin" || b?.error === "refused") { setOpt(pick); window.location.reload(); return; }
      // staff confirmed the transfer meanwhile: the option stays (the booking app's ktbErrPaid)
      if (b?.error === "paid") { setBusy(false); setErr(w.errPaid); return; }
    } catch { /* offline: said below */ }
    setBusy(false);
    setErr(t.failed);
  }

  return (
    <div className="tk-kt-know tk-ktb-know" data-ktb-know>
      {opt && !open ? (
        <p>
          <span className="tk-kt-k">{w.optK}</span>
          <span className="tk-kt-v">{name[opt]} · <bdi className="tk-amt" dir="ltr">{sarText(KTB_PRICE[opt])}</bdi></span>
          {!paid && <button type="button" className="tk-kt-chg" onClick={() => { setPick(opt); setOpen(true); }}>{t.change}</button>}
        </p>
      ) : (
        <div className="tk-ktb-pick" role="radiogroup" aria-labelledby={`ktb-q-${entryId}`}>
          <p className="tk-ktb-q" id={`ktb-q-${entryId}`}>{w.pickOpt}</p>
          {KTB_OPTS.map((o) => (
            <button key={o} type="button" role="radio" aria-checked={pick === o} data-opt={o} className={`tk-ktb-opt${pick === o ? " on" : ""}`} disabled={busy} onClick={() => setPick(o)}>
              <span className="tk-ktb-n">{name[o]}</span>
              <span className="tk-ktb-d">{line[o]}</span>
              <bdi className="tk-amt" dir="ltr">{sarText(KTB_PRICE[o])}</bdi>
            </button>
          ))}
          <button type="button" className="tk-btn solid tk-ktb-save" disabled={busy || !pick} onClick={save}>{w.saveOpt}</button>
          {err && <p className="tk-ktb-err" role="alert">{err}</p>}
        </div>
      )}
      <p>
        <span className="tk-kt-k">{w.meetK}</span>
        <span className="tk-kt-v">{w.meetV}{meetMap && <> · <a href={meetMap} target="_blank" rel="noopener noreferrer">{t.map}</a></>}</span>
      </p>
      <p><span className="tk-kt-k">{w.gatherK}</span><span className="tk-kt-v">{gather ? <bdi>{gather}</bdi> : w.tba}</span></p>
      <p><span className="tk-kt-k">{w.tripK}</span><span className="tk-kt-v">{w.tripV}</span></p>
    </div>
  );
}
