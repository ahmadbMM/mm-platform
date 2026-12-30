"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { intlOf } from "@/i18n/locales";
import { changeSay, type ChangeFacts, type ChangeLine } from "@/lib/booking-manage";
import type { ManageWords } from "./Manage.words";
import { fillN, type Answer } from "./manage-client";
import { Sar } from "./Sar";

// The ticket's change dialogs share one frame (TicketManage.tsx): a native dialog, centred on the page as every pop-up is
// (the owner, 2026-09-30), its title, a close button, and what is inside. It closes on Esc, on its close button and on a
// tap outside it, as TicketDir's and the bike report's do.

const XIc = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" /></svg>
);

export function ManageDialog({ open, onClose, title, className = "", closeLabel, sub, children, keep = false, lock = false }: {
  open: boolean; onClose: () => void; title: string; className?: string; closeLabel: string; sub?: ReactNode; children: ReactNode;
  /** Drawn while closed too (a closed dialog is not shown): the ticket's More pop-up, whose links are the page's own. */
  keep?: boolean;
  /** A request is on its way: Esc does not close the dialog (its buttons are the caller's to turn off). */
  lock?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // a tap outside closes it only when it began outside too: a drag from a field out onto the backdrop is no tap outside
  const down = useRef(false);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    // a dialog inside this one (the locker terms) closing is not this one closing: React passes its close event up the tree
    <dialog ref={ref} className={`tk-dlg mg-dlg ${className}`} aria-labelledby={`${id}-t`} onCancel={(e) => { if (lock && e.target === e.currentTarget) e.preventDefault(); }}
      onClose={(e) => { if (e.target !== e.currentTarget) return; if (lock && open) { e.currentTarget.showModal(); return; } onClose(); }}
      onPointerDown={(e) => { down.current = e.target === e.currentTarget; }}
      onClick={(e) => { const out = down.current && e.target === e.currentTarget; down.current = false; if (out) onClose(); }}>
      {(open || keep) && (
        <div className="tk-dlg-in">
          <h2 id={`${id}-t`} className="tk-dlg-t">{title}</h2>
          <button type="button" className="tk-dlg-x" aria-label={closeLabel} onClick={onClose}><XIc /></button>
          {sub}
          {children}
        </div>
      )}
    </dialog>
  );
}

// ── A change said first (2026-12-30; the booking app's _chgAsk, _chgWords) ─────────────────────────────────────────
// The user: "if modifying or editing their booking would make them have to pay more or move them to the waitlist make them
// confirm it while telling them clearly what will happen especially the waitlist and that they would need to wait". The
// move and the edit post their change; where a rider would wait, the booking would cost more or a locker could not come
// along, nothing is saved and the dialog shows this in place of its list or its form: why, who, the place given up, the
// wait itself in the strong ink, what more there is to pay. The yes posts the same change with what was agreed to; Keep
// booking, which has the keyboard first, goes back to the list or the form as it stood.

/** The question's title, for the dialog's own heading: everyone waits, some do, or it only costs more. */
export const askTitle = (f: ChangeFacts, moved: boolean, w: ManageWords): string => {
  const k = changeSay(f, moved).title;
  return k === "all" ? w.bkcWlT : k === "some" ? w.bkcWlSomeT : w.bkcT;
};

export function ChangeAsk({ facts, moved, day = "", w, typeNames, sarWord, busy, onYes, onNo }: {
  facts: ChangeFacts; /** A move to another session (`day` names it), or a change on the same one. */ moved: boolean; day?: string;
  w: ManageWords; typeNames: Record<string, string>; sarWord: string; busy: boolean; onYes: () => void; onNo: () => void;
}) {
  const say = changeSay(facts, moved);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => { keep.current?.focus(); }, []);
  const line = (l: ChangeLine): ReactNode => {
    switch (l.k) {
      case "date": { const [a, b = ""] = w.bkcWlDate.split("{0}"); return <>{a}<bdi>{day}</bdi>{b}</>; }
      case "full": return w.bkcWlFull;
      case "type": return fillN(w.bkcWlType, l.types.map((t) => typeNames[t] ?? t).join(", "));
      case "who": { const [a, b = ""] = w.bkcWlWho.split("{0}"); return <>{a}<bdi translate="no">{l.names.join(", ")}</bdi>{b}</>; }
      case "give": return w.bkcWlGive;
      case "giveSome": return w.bkcWlGiveSome;
      case "wait": return <strong>{w.bkcWlWait}</strong>;
      case "pay": { const [a, b = ""] = w.bkcPay.split("{0}"); return <>{a}<Sar n={l.more} word={sarWord} />{b}</>; }
      case "locker": return w.bkcLk;
    }
  };
  return (
    <div className="mg-ask" role="group">
      <div className="mg-ask-b">{say.lines.map((l, i) => <p key={i}>{line(l)}</p>)}</div>
      <div className="tk-dlg-acts">
        <button type="button" className="mg-btn mg-go" disabled={busy} aria-busy={busy || undefined} onClick={onYes}>{say.go === "join" ? w.bkcJoin : w.bkcYes}</button>
        <button type="button" ref={keep} className="mg-btn" disabled={busy} onClick={onNo}>{w.keep}</button>
      </div>
    </div>
  );
}

/** A refusal in the booking app's words (its toasts, said here in the dialog by its buttons). `extra` gives the time
 *  members book first until and the like, when the answer has one. */
export function sayError(w: ManageWords, a: Extract<Answer, { ok: false }>, extra: { members?: string; group?: string } = {}): string {
  switch (a.error) {
    case "signin": return w.signin;
    case "busy": return w.busy;
    case "closed": case "over": return w.closed;
    case "gone": return w.notLive;
    case "changed": return w.changed;
    case "waitlist_full": return w.wlFull;
    case "type_closed": return w.typeClosed;
    case "type_full": return w.typeFull;
    case "paid_type": return w.errPaidType;
    case "own_full": return w.errOwnFull;
    case "cap": return a.detail && /^\d+$/.test(a.detail) ? fillN(w.groupCap, a.detail) : extra.group ?? w.failed;
    case "waiver_outdated": return w.waiverOld;
    case "fix_first": return w.fixOwn;
    case "members_first": return extra.members ? fillN(w.mfRefused, extra.members) : w.rsNotOpen;
    case "not_open": return w.rsNotOpen;
    case "members": return w.members;
    case "fri_tag": return w.friLock;
    case "paid_move": return w.rsPaid;
    case "no_room": return w.rsNoRoom;
    case "handed": return w.adHanded;
    case "out": return w.adOut;
    case "lk_full": return w.lkErrFull;
    case "lk_ended": return w.lkErrEnded;
    case "lk_not_open": return w.lkErrNotOpen;
    default: return w.failed;
  }
}

/** The moment members book first until, in the page's language ("Sun 23 Nov, 6 PM"), from a refusal's detail. */
export function mfWhen(iso: string | undefined, locale: string): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ms)) return "";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : intlOf(locale), { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh", numberingSystem: "latn" }).format(new Date(ms));
  } catch { return ""; }
}
