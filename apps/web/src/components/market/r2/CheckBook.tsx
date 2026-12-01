"use client";

import { useId, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { MK_NOTE_MAX, mkAmtText, type MkCheck, type MkListingMine } from "@/lib/market/core";
import { checkDate, checkLastDay, riyadhToday } from "@/lib/market/r2";
import MkModal from "../MkModal";
import "../r2.css";
import "../w2.css";
import { T as M } from "../Market.text";
import { w2Post } from "../w2/api";
import { w2RefusalText } from "../w2/say";
import { T as W2 } from "../w2.text";

// "Book a workshop check" (round 2, B06), from My listings: the seller picks the day they would like and may add a
// note; staff see the request in the staff app (Marketplace > Checks), book it and then do it. A done check marks the
// listing "Checked by our team" with its list on the listing's page. Paid at the workshop (the price staff set); no
// online payment, and nothing about the sale changes.
export default function CheckBook({ listing, price, onBooked, onClose }: {
  listing: MkListingMine; price: number; onBooked: (l: MkListingMine) => void; onClose: () => void;
}) {
  const t = useLocalize(M);
  const m = useLocalize(W2);
  const uid = useId();
  const [now] = useState(() => Date.now());
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function book() {
    const day = checkDate(date, Date.now());
    if (!day) { setErr(t.errors.input); return; }
    setBusy(true);
    setErr(null);
    const r = await w2Post<{ request: MkCheck }>("/api/market/check", { listing: listing.id, date: day, note: note.trim() || null });
    setBusy(false);
    if (!r.ok) { setErr(w2RefusalText(t, m, r.error, r.detail)); return; }
    onBooked({ ...listing, check: r.request });
    onClose();
  }

  return (
    <MkModal title={m.checkTitle} onClose={onClose} busy={busy}>
      <form className="mk-w2-soldform" onSubmit={(e) => { e.preventDefault(); if (!busy) void book(); }} noValidate>
        <p className="mk-w2-about"><bdi dir="auto">{listing.title?.trim() || m.untitled}</bdi></p>
        <p>{m.checkPay(mkAmtText(price))}</p>
        <div className="mk-field">
          <label htmlFor={`${uid}-d`}>{m.checkDate}</label>
          <input id={`${uid}-d`} type="date" dir="ltr" min={riyadhToday(now)} max={checkLastDay(now)} value={date} onChange={(e) => { setDate(e.target.value); setErr(null); }} aria-invalid={err ? true : undefined} />
        </div>
        <div className="mk-field">
          <label htmlFor={`${uid}-n`}>{m.checkNote}</label>
          <textarea id={`${uid}-n`} className="mk-w2-short" dir="auto" rows={3} maxLength={MK_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {err && <p className="mk-err mk-w2-poperr" role="alert">{err}</p>}
        <div className="mk-pop-acts">
          <button type="button" className="mk-btn2" onClick={onClose} disabled={busy}>{t.cancel}</button>
          <button type="submit" className="mk-btn" disabled={busy} aria-busy={busy || undefined}>{m.checkSend}</button>
        </div>
      </form>
    </MkModal>
  );
}
