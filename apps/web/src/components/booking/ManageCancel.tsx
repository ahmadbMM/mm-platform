"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CANCEL_OTHER, NOTE_MAX, type Reason } from "@/lib/booking-manage";
import { freeN } from "@/lib/ticket-plus";
import type { ManageWords } from "./Manage.words";
import { askTitle, ManageDialog, sayError } from "./ManageDialog";
import { MoveBody, type MoveAsk } from "./ManageMove";
import { fillN, postManage } from "./manage-client";
import { useWho, WhoTicks, type Party, type WhoWords } from "./WhoTicks";

// Cancel on a ticket (the booking app's showCancelReasonModal and confirmCancelWithReason): why, as one list of real radios
// with nothing picked until the rider picks; Other opens a box for the rider's own words; a party is told the cancel takes
// all of it ("This cancels the booking for all 3 riders"); the two answers stacked at full width, the cancel first (Cancel
// booking, Cancel the booking for all 3, or Leave waitlist when nothing is held), then Keep booking. What is missing is
// said by the buttons. The whole booking is cancelled (POST /api/booking/cancel), each row with the reason's code.
// Since 2026-12-25 (the owner's pick 20; the booking app's _crSplit) a party whose places stand apart ticks who cannot come
// first (`party`). Since 2026-12-30 (option 46), where another circuit night stands open (`move`), the dialog opens on the two
// choices: the dates to move to, the ones with a place for these riders first, and Cancel booking; why is asked only after
// that. A date tapped is moved to as the move dialog does it (ManageMove.tsx MoveBody): said first where the riders would wait
// or pay more.

const REASON_KEY: Record<string, keyof ManageWords> = {
  plans: "r_plans", work: "r_work", unwell: "r_unwell", weather: "r_weather", wrong_date: "r_wrong_date", transport: "r_transport", group: "r_group", price: "r_price", other: "r_other",
};
export const reasonLabel = (r: Reason, w: ManageWords) => r.label ?? (REASON_KEY[r.code] ? w[REASON_KEY[r.code]] : r.code);

export default function ManageCancel({ open, onClose, onDone, onPartial, booking, count, allWl, noBike, reasons, w, what = "", who = "", party = null, move, locale = "en" }: {
  open: boolean; onClose: () => void; onDone: () => void; /** Some riders were cancelled and some not, or none is live any more: the booking is read again. */ onPartial?: () => void; booking: string; count: number; allWl: boolean; noBike: boolean; reasons: Reason[]; w: ManageWords;
  /** Which booking (the booking app's #cr-bk, bk9 2026-12-09): the event with its date and time, and the party's names. */
  what?: string; who?: string;
  /** Who can't come: the riders, when one of them may be cancelled alone. */
  party?: { rows: readonly Party[]; t: WhoWords } | null;
  /** The other dates it may move to, offered first; absent where the booking is not moved. `onMoved`: whether it landed on a
   *  waitlist, and whether only some of the party went. */
  move?: { from: string; typeNames: Record<string, string>; sarWord: string; onMoved: (waitlisted: boolean, some: boolean) => void; onPartial: () => void }; locale?: string;
}) {
  const id = useId();
  const ticks = useWho(party?.rows ?? []);
  const k = party ? ticks.ids.length : count, some = party && !ticks.all && k > 0 ? ticks.ids : undefined;
  const names = some ? (party?.rows ?? []).filter((r) => some.includes(r.id)).map((r) => r.name).join(", ") : who;
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState(false); // Cancel booking was chosen over another date
  const [ask, setAsk] = useState<MoveAsk | null>(null);
  const [none, setNone] = useState(false); // no other date after all: the dialog is then as where none is offered, ticks over reasons
  const [moving, setMoving] = useState(false); // a date was tapped and its answer is awaited: nothing else is pressed meanwhile
  const mv = none ? undefined : move;
  const choosing = !!mv && !why;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (why) list.current?.focus({ preventScroll: true }); }, [why]); // the button pressed is gone: the question has the focus
  const reset = () => { setPick(null); setNote(""); setErr(""); setWhy(false); setNone(false); setAsk(null); ticks.clear(); };
  // while the cancel, or a move, is on its way the dialog stays: its answer is acted on, and a refusal has to be seen
  const close = () => { if (busy || moving) return; reset(); onClose(); };
  /** Somebody of the party is ticked, or it says to. */
  const ticked = () => { if (party && !k) { setErr(party.t.pick); return false; } return true; };

  async function go() {
    if (busy || moving) return;
    if (!ticked()) return;
    if (choosing) { setErr(""); setWhy(true); return; }
    if (!pick) { setErr(w.crPick); return; }
    const words = note.trim();
    if (pick === CANCEL_OTHER && !words) { setErr(w.crWrite); document.getElementById(`${id}-o`)?.focus(); return; }
    setBusy(true); setErr("");
    const a = await postManage("/api/booking/cancel", { booking: some?.[0] ?? booking, reason: pick, note: pick === CANCEL_OTHER ? words.slice(0, NOTE_MAX) : null, ...(some ? { ids: some } : {}) });
    setBusy(false);
    if (a.ok) { reset(); if (some) onPartial?.(); else onDone(); if (some) onClose(); return; }
    setErr(sayError(w, a));
    if (a.moved || a.error === "gone") onPartial?.();
  }

  return (
    <ManageDialog open={open} onClose={close} title={ask ? askTitle(ask.facts, true, w) : !choosing ? w.crTitle : allWl ? w.leaveWl : w.cancelOne} closeLabel={w.close} className="mg-cr-dlg" lock={busy || moving}
      sub={ask ? undefined : <>
        {what && <p className="mg-cr-bk"><bdi>{what}</bdi>{names && <><br /><bdi className="mg-cr-who">{names}</bdi></>}</p>}
        {!party && !choosing && count > 1 && <p className="mg-sub">{fillN(noBike ? w.crPartySess : w.crParty, count)}</p>}
      </>}>
      {party && (choosing || !mv) && !ask && <><p className="tk-brp-lbl">{party.t.who}</p><WhoTicks rows={party.rows} who={ticks} everyone={party.t.everyone} label={party.t.who} onFlip={() => setErr("")} /></>}
      {mv && choosing && (
        <section className="mg-cr-mv" aria-label={w.rsTitle}>
          {!ask && <h3 className="tk-brp-lbl">{w.rsTitle}</h3>}
          <MoveBody first from={mv.from} ids={some} locale={locale} w={w} typeNames={mv.typeNames} sarWord={mv.sarWord} ask={ask} setAsk={setAsk} may={ticked} onNone={() => setNone(true)} onBusy={setMoving}
            onMoved={(wl) => { const part = !!some; reset(); mv.onMoved(wl, part); }} onPartial={mv.onPartial} />
        </section>
      )}
      {!choosing && <div ref={list} tabIndex={-1} className="mg-cr-opts" role="radiogroup" aria-label={w.crTitle}>
        {reasons.map((r) => (
          <label key={r.code} className="mg-cr-opt">
            <input type="radio" name={`${id}-r`} value={r.code} checked={pick === r.code} onChange={() => { setPick(r.code); setErr(""); }} />
            <span className="mg-cr-dot" aria-hidden="true" /><span className="mg-cr-txt">{reasonLabel(r, w)}</span>
          </label>
        ))}
      </div>}
      {!choosing && pick === CANCEL_OTHER && (
        <textarea dir="auto" id={`${id}-o`} className="tk-brp-ta" rows={3} maxLength={NOTE_MAX} placeholder={w.crOtherPh} aria-label={w.crOtherPh}
          value={note} onChange={(e) => { setNote(e.target.value); setErr(""); }} />
      )}
      {err && <p className="tk-brp-err" role="alert">{err}</p>}
      {!ask && <div className="tk-dlg-acts">
        <button type="button" className={`mg-btn ${choosing ? "mg-red-l" : "mg-red"}`} disabled={busy || moving} aria-busy={busy || undefined} onClick={go}>
          {allWl ? w.leaveWl : party && k > 0 && k < count ? freeN({ crFree_one: party.t.free.one, crFree_two: party.t.free.two, crFree_few: party.t.free.few, crFree_many: party.t.free.many, crFree_other: party.t.free.other }, k, locale) : count > 1 ? fillN(w.cancelAll, count) : w.cancelOne}
        </button>
        <button type="button" className="mg-btn" disabled={busy || moving} onClick={close}>{w.keep}</button>
      </div>}
    </ManageDialog>
  );
}
