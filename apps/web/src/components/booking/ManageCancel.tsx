"use client";

import { useId, useState } from "react";
import { CANCEL_OTHER, NOTE_MAX, type Reason } from "@/lib/booking-manage";
import { freeN } from "@/lib/ticket-plus";
import type { ManageWords } from "./Manage.words";
import { ManageDialog, sayError } from "./ManageDialog";
import { fillN, postManage } from "./manage-client";
import { useWho, WhoTicks, type Party, type WhoWords } from "./WhoTicks";

// Cancel on a ticket (the booking app's showCancelReasonModal and confirmCancelWithReason): why, as one list of real radios
// with nothing picked until the rider picks; Other opens a box for the rider's own words; a party is told the cancel takes
// all of it ("This cancels the booking for all 3 riders"); the two answers stacked at full width, the cancel first (Cancel
// booking, Cancel the booking for all 3, or Leave waitlist when nothing is held), then Keep booking. What is missing is
// said by the buttons. The whole booking is cancelled (POST /api/booking/cancel), each row with the reason's code.
// Since 2026-12-25 (the owner's pick 20; the booking app's _crSplit, _crMvBtn) a party whose places stand apart ticks who
// cannot come first (`party`), and on a circuit night "Wrong date" makes the way to another night the main button (`onMove`).

const REASON_KEY: Record<string, keyof ManageWords> = {
  plans: "r_plans", work: "r_work", unwell: "r_unwell", weather: "r_weather", wrong_date: "r_wrong_date", transport: "r_transport", group: "r_group", price: "r_price", other: "r_other",
};
export const reasonLabel = (r: Reason, w: ManageWords) => r.label ?? (REASON_KEY[r.code] ? w[REASON_KEY[r.code]] : r.code);

export default function ManageCancel({ open, onClose, onDone, onPartial, booking, count, allWl, noBike, reasons, w, what = "", who = "", party = null, onMove, moveLabel = "", locale = "en" }: {
  open: boolean; onClose: () => void; onDone: () => void; /** Some riders were cancelled and some not, or none is live any more: the booking is read again. */ onPartial?: () => void; booking: string; count: number; allWl: boolean; noBike: boolean; reasons: Reason[]; w: ManageWords;
  /** Which booking (the booking app's #cr-bk, bk9 2026-12-09): the event with its date and time, and the party's names. */
  what?: string; who?: string;
  /** Who can't come: the riders, when one of them may be cancelled alone. */
  party?: { rows: readonly Party[]; t: WhoWords } | null;
  /** To the other nights, with the riders ticked (all of them: undefined); absent where the booking is not moved. */
  onMove?: (ids?: string[]) => void; moveLabel?: string; locale?: string;
}) {
  const id = useId();
  const ticks = useWho(party?.rows ?? []);
  const k = party ? ticks.ids.length : count, some = party && !ticks.all ? ticks.ids : undefined;
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // while the cancel is on its way the dialog stays: its answer is acted on, and a refusal has to be seen
  const close = () => { if (busy) return; setPick(null); setNote(""); setErr(""); ticks.clear(); onClose(); };

  async function go() {
    if (busy) return;
    if (party && !k) { setErr(party.t.pick); return; }
    if (!pick) { setErr(w.crPick); return; }
    const words = note.trim();
    if (pick === CANCEL_OTHER && !words) { setErr(w.crWrite); document.getElementById(`${id}-o`)?.focus(); return; }
    setBusy(true); setErr("");
    const a = await postManage("/api/booking/cancel", { booking: some?.[0] ?? booking, reason: pick, note: pick === CANCEL_OTHER ? words.slice(0, NOTE_MAX) : null, ...(some ? { ids: some } : {}) });
    setBusy(false);
    if (a.ok) { setPick(null); setNote(""); ticks.clear(); if (some) onPartial?.(); else onDone(); if (some) onClose(); return; }
    setErr(sayError(w, a));
    if (a.moved || a.error === "gone") onPartial?.();
  }

  return (
    <ManageDialog open={open} onClose={close} title={w.crTitle} closeLabel={w.close} className="mg-cr-dlg" lock={busy}
      sub={<>
        {what && <p className="mg-cr-bk"><bdi>{what}</bdi>{who && <><br /><bdi className="mg-cr-who">{who}</bdi></>}</p>}
        {!party && count > 1 && <p className="mg-sub">{fillN(noBike ? w.crPartySess : w.crParty, count)}</p>}
      </>}>
      {party && <><p className="tk-brp-lbl">{party.t.who}</p><WhoTicks rows={party.rows} who={ticks} everyone={party.t.everyone} label={party.t.who} onFlip={() => setErr("")} /></>}
      <div className="mg-cr-opts" role="radiogroup" aria-label={w.crTitle}>
        {reasons.map((r) => (
          <label key={r.code} className="mg-cr-opt">
            <input type="radio" name={`${id}-r`} value={r.code} checked={pick === r.code} onChange={() => { setPick(r.code); setErr(""); }} />
            <span className="mg-cr-dot" aria-hidden="true" /><span className="mg-cr-txt">{reasonLabel(r, w)}</span>
          </label>
        ))}
      </div>
      {pick === CANCEL_OTHER && (
        <textarea dir="auto" id={`${id}-o`} className="tk-brp-ta" rows={3} maxLength={NOTE_MAX} placeholder={w.crOtherPh} aria-label={w.crOtherPh}
          value={note} onChange={(e) => { setNote(e.target.value); setErr(""); }} />
      )}
      {err && <p className="tk-brp-err" role="alert">{err}</p>}
      <div className="tk-dlg-acts">
        {onMove && pick === "wrong_date" && <button type="button" className="mg-btn mg-go" disabled={busy} onClick={() => { if (party && !k) { setErr(party.t.pick); return; } onMove(some); }}>{moveLabel}</button>}
        <button type="button" className="mg-btn mg-red" disabled={busy} aria-busy={busy || undefined} onClick={go}>
          {allWl ? w.leaveWl : party && k > 0 && k < count ? freeN({ crFree_one: party.t.free.one, crFree_two: party.t.free.two, crFree_few: party.t.free.few, crFree_many: party.t.free.many, crFree_other: party.t.free.other }, k, locale) : count > 1 ? fillN(w.cancelAll, count) : w.cancelOne}
        </button>
        <button type="button" className="mg-btn" disabled={busy} onClick={close}>{w.keep}</button>
      </div>
    </ManageDialog>
  );
}
