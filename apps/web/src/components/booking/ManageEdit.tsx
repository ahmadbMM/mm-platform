"use client";

import { bookStopRefused } from "@/components/experiences/BookStop.words";
import { useEffect, useId, useState } from "react";
import { Link } from "@/i18n/navigation";
import { agreeTo, capNoted, changeFacts, checkEdit, cleanRiderName, KIDS_MAX_CM, nameLocked, type Agreed, type ChangeFacts, type EditError, type EditRider, type EditType } from "@/lib/booking-manage";
import type { ManageCtx } from "@/lib/booking-manage-server";
import type { ManageWords } from "./Manage.words";
import { askTitle, ChangeAsk, ManageDialog, mfWhen, sayError } from "./ManageDialog";
import { fillN, postManage, type Answer } from "./manage-client";
import { Sar } from "./Sar";

// Edit on a ticket (the booking app's Edit: its Reserve form in modify mode, submitModifyBooking): the party as it stands,
// rider by rider, each rider's height and bike type, with the number of bikes (or places) where the ride takes a party.
// A rider already on the booking keeps their name, read-only (_modNameLocked); a rider added types theirs, and the
// waiver is agreed for them right above the button, as on the review (an edit that adds nobody asks nothing). The bike
// types are the session's own for this account (Any never; a type closed there greyed and saying so, kept for the rider
// who holds it), each with what it costs, none on a free ride. Update booking saves it (POST /api/booking/update), all of
// it or none. Since 2026-12-30 a rider with a place may pick a type with no place left (its pill says Waitlist), and where
// the edit would put a rider on the waitlist or cost more the server answers "confirm" and saves nothing: the dialog says
// what it would do (ManageDialog.tsx ChangeAsk) with the yes over Keep booking, which goes back to the form as it stood.
//
// The Farm House Night's Edit (FarmDrop, the booking app's _fhDropOpen): who is on the booking by name, the holder
// marked You, and each family member taken off one at a time with a Yes, remove / Keep; nobody is added here.

const Minus = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M6 12h12" /></svg>;
const Plus = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M12 6v12M6 12h12" /></svg>;

type Waiver = { title: string; body: string; agree: string; version: string | null };

type Props = {
  open: boolean; onClose: () => void; onDone: () => void;
  /** The booking is not as the ticket behind the dialog shows it (saved for some riders only, or changed elsewhere). */
  onPartial: () => void;
  ctx: ManageCtx; reload: () => Promise<void>; w: ManageWords;
  typeNames: Record<string, string>; sarWord: string; locale: string;
};

export default function ManageEdit(p: Props) {
  // the form is filled from the booking each time it opens, and again when its rows changed underneath, which it says
  // (modifyChangedMsg)
  const [note, setNote] = useState("");
  // what the edit would do, asked before it is saved (the server's "confirm"); the form keeps what was typed behind it
  const [ask, setAsk] = useState<ChangeFacts | null>(null);
  const close = () => { setNote(""); setAsk(null); p.onClose(); };
  return (
    <ManageDialog open={p.open} onClose={close} title={ask ? askTitle(ask, false, p.w) : p.w.update} closeLabel={p.w.close} className="mg-ed-dlg">
      <EditBody key={p.ctx.rows.map((r) => r.id).join(",")} {...p} onClose={close} note={note} onNote={setNote} ask={ask} setAsk={setAsk} />
    </ManageDialog>
  );
}

/** A new row's id, made here so that what the rider says yes to can name a rider added (the database takes it as the row's). */
const newId = () => { try { return crypto.randomUUID().replace(/-/g, ""); } catch { return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; } };

function EditBody({ onClose, onDone, onPartial, ctx, reload, w, typeNames, sarWord, locale, note, onNote, ask, setAsk }: Props & { note: string; onNote: (s: string) => void; ask: ChangeFacts | null; setAsk: (f: ChangeFacts | null) => void }) {
  const id = useId();
  const [riders, setRiders] = useState<EditRider[]>(() => ctx.rows.map((r) => ({ name: r.name, height: r.height ? String(r.height) : "", type: r.type === "Any" || r.type === "None" ? "" : r.type })));
  const [capNote, setCapNote] = useState(false);
  const [agree, setAgree] = useState(false);
  const [waiver, setWaiver] = useState<Waiver | null>(null);
  // the waiver's read refused or lost: said, and Update booking reads it again (bug hunt 2026-12-09: the button stayed
  // greyed with no checkbox and no word)
  const [wvFail, setWvFail] = useState<Extract<Answer, { ok: false }> | null>(null);
  const [err, setErr] = useState<{ msg: string; i?: number; field?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const bike = ctx.session.bike, existing = ctx.rows.length;
  const nb = !bike;
  const adding = riders.length > existing;
  // the waiver's words, read when a rider is first added (the session's own, in the page's language)
  useEffect(() => {
    if (!adding || waiver || wvFail) return;
    let gone = false;
    void postManage<{ waiver: Waiver }>("/api/booking/manage", { session: ctx.session.id, locale, waiver: true }).then((a) => {
      if (gone) return;
      if (!a.ok) setWvFail(a);
      else if (a.waiver) setWaiver(a.waiver);
      else setWvFail({ ok: false, error: "generic" });
    });
    return () => { gone = true; };
  }, [adding, waiver, wvFail, ctx.session.id, locale]);
  const wvAgain = adding && !waiver && !!wvFail;

  const set = (i: number, k: keyof EditRider, v: string) => { setRiders((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r))); setErr(null); onNote(""); };
  function step(d: 1 | -1) {
    setErr(null); onNote("");
    if (d > 0 && riders.length >= ctx.cap) { setCapNote(capNoted(ctx.session.kind)); return; }
    setCapNote(false);
    if (d < 0 && riders.length <= 1) return;
    setRiders((rs) => (d > 0 ? [...rs, { name: "", height: "", type: "", id: newId() }] : rs.slice(0, -1)));
  }
  const fare = (t: string) => ctx.types.find((x) => x.type === t)?.price ?? (ctx.session.free || t === "Own" ? 0 : null);
  const errText = (e: EditError) =>
    e.field === "height" ? w.errHeight : e.field === "type" ? w.errType : e.field === "kids" ? fillN(w.errKids, KIDS_MAX_CM) : e.field === "name" ? w.errName
      : e.field === "paid" ? w.errPaidType : e.field === "closed" ? w.typeClosed : e.field === "full" ? w.typeFull : e.field === "cap" ? fillN(w.capNote, ctx.acctCap) : "";

  async function save(agreed?: Agreed) {
    if (busy) return;
    if (wvAgain) { setWvFail(null); return; } // the waiver is read again
    // a rider with a place may pick a type with no place left: the server asks before they would wait for it (wait)
    const bad = checkEdit({ existing: ctx.rows, riders, bike, cap: ctx.cap, types: ctx.types, fare, waiver: agree, wait: true });
    if (bad) {
      if (bad.field === "waiver") return; // the button waits for the tick
      setErr({ msg: errText(bad), i: bad.i, field: bad.field });
      if (bad.i >= 0) document.getElementById(`${id}-${bad.field === "name" ? "n" : bad.field === "height" ? "h" : "t"}-${bad.i}`)?.focus();
      return;
    }
    setBusy(true); setErr(null); onNote("");
    const a = await postManage("/api/booking/update", { session: ctx.session.id, key: ctx.rows.map((r) => r.id), riders: riders.map((r, i) => ({ ...r, name: nameLocked(i, existing) ? "" : cleanRiderName(r.name) })), waiver: agree, ...(agreed ? { agreed } : {}) });
    setBusy(false);
    if (a.ok) { setAsk(null); setAgree(false); onDone(); return; }
    // nothing saved: the rider is asked first (again, when a place went between the question and the yes)
    if (a.error === "confirm") { setAsk(changeFacts(a.facts)); return; }
    setAsk(null);
    if (a.error === "changed") { onNote(w.changed); setErr({ msg: w.changed }); onPartial(); await reload(); return; }
    const msg = sayError(w, a, { members: mfWhen(a.detail, locale), ...(a.error === "book_stopped" ? { stop: bookStopRefused(a.detail, locale) } : {}) });
    if (a.moved) {
      // some riders' changes were saved before the refusal: the form reads the booking as it is now, and the ticket behind
      // is drawn again. A rider already taken off fills the form again, which still says why it stopped
      if (riders.length < existing) onNote(msg);
      onPartial(); await reload();
    }
    if (a.error === "waiver_outdated") setTimeout(() => { try { window.location.reload(); } catch { /* none */ } }, 2500);
    setErr({ msg, i: a.i, field: a.error === "paid_type" || a.error === "own_full" || a.error === "type_closed" ? "t" : undefined });
  }

  const typePill = (i: number, t: EditType) => {
    const on = riders[i].type === t.type, kept = i < existing && ctx.rows[i].type === t.type, taken = t.left != null && t.left - riders.slice(0, i).filter((r, j) => r.type === t.type && !(j < existing && ctx.rows[j].type === t.type)).length <= 0;
    // a full type: a rider added waits for it, and since 2026-12-30 so does a rider with a place, who gives it up (asked
    // first: the pill says Waitlist for both); a rider already waiting changes what they wait for. On a Petromin night a
    // full type stays shut to everyone.
    const petro = ctx.session.kind === "petromin", waits = i < existing && ctx.rows[i].status === "waitlist";
    const wl = taken && !kept && !petro && !waits, full = taken && !kept && petro, shut = (t.closed && !kept) || full;
    return (
      <label key={t.type} className={`mg-ty${shut ? " shut" : ""}`}>
        <input type="radio" name={`${id}-ty-${i}`} value={t.type} checked={on} disabled={shut} onChange={() => set(i, "type", t.type)} />
        <span className="mg-ty-n">{typeNames[t.type] ?? t.type}</span>
        {shut ? <span className="mg-ty-p">{t.closed ? w.tyClosed : w.rsFull}</span> : wl ? <span className="mg-ty-p">{w.wl}</span> : t.price != null && t.price > 0 && <Sar n={t.price} word={sarWord} className="mg-ty-p" />}
      </label>
    );
  };

  if (ask) return <ChangeAsk facts={ask} moved={false} w={w} typeNames={typeNames} sarWord={sarWord} busy={busy} onYes={() => save(agreeTo(ask))} onNo={() => setAsk(null)} />;
  return (
    <>
      {ctx.party && (
        <div className="mg-qty">
          <span className="mg-qty-l" id={`${id}-q`}>{bike ? w.numBikes : w.numPlaces}</span>
          <div className="mg-step" role="group" aria-labelledby={`${id}-q`}>
            <button type="button" aria-label={bike ? w.qtyDec : w.qtyDecS} disabled={riders.length <= 1} onClick={() => step(-1)}><Minus /></button>
            <span aria-live="polite">{riders.length}</span>
            <button type="button" aria-label={bike ? w.qtyInc : w.qtyIncS} onClick={() => step(1)}><Plus /></button>
          </div>
          {capNote && <p className="mg-note" role="status">{fillN(w.capNote, ctx.acctCap)}</p>}
        </div>
      )}
      <div className="mg-riders">
        {riders.map((r, i) => {
          const locked = nameLocked(i, existing);
          const mine = err?.i === i;
          return (
            <fieldset key={i} className="mg-rider">
              {riders.length > 1 && <legend className="mg-rider-h"><span className="mg-rider-n">{i + 1}</span>{nb ? w.place : w.rider}</legend>}
              {riders.length > 1 && (
                <div className="mg-f">
                  <label htmlFor={`${id}-n-${i}`}>{nb ? w.partName : w.riderName}</label>
                  <input id={`${id}-n-${i}`} type="text" dir="auto" autoComplete="off" autoCapitalize="words" maxLength={60} value={r.name}
                    placeholder={locked ? undefined : w.namePh} readOnly={locked} aria-readonly={locked || undefined} className={locked ? "locked" : undefined}
                    aria-invalid={mine && err?.field === "name" ? true : undefined}
                    onChange={(e) => !locked && set(i, "name", e.target.value.replace(/[-‐-―_]/g, " "))} />
                </div>
              )}
              {bike && (
                <div className="mg-f">
                  <label htmlFor={`${id}-h-${i}`}>{w.height}</label>
                  <div className="mg-unit">
                    <input id={`${id}-h-${i}`} type="text" inputMode="numeric" maxLength={3} autoComplete="off" placeholder={w.heightPh} value={r.height}
                      aria-invalid={mine && err?.field === "height" ? true : undefined} onChange={(e) => set(i, "height", e.target.value)} />
                    <span aria-hidden="true">{w.cm}</span>
                  </div>
                </div>
              )}
              {bike && (
                <div className="mg-f">
                  <span className="mg-f-l" id={`${id}-tl-${i}`}>{w.bikeType}</span>
                  <div id={`${id}-t-${i}`} tabIndex={-1} className="mg-tys" role="radiogroup" aria-labelledby={`${id}-tl-${i}`}>
                    {ctx.types.map((t) => typePill(i, t))}
                  </div>
                </div>
              )}
              {mine && err && <p className="tk-brp-err" role="alert">{err.msg}</p>}
            </fieldset>
          );
        })}
      </div>
      {adding && waiver && (
        <div className="mg-wv">
          <p className="mg-wv-t">{waiver.title}</p>
          <div className="mg-wv-b" tabIndex={0}>{waiver.body}</div>
          <label className="mg-wv-ok"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{waiver.agree}</span></label>
        </div>
      )}
      {wvAgain && wvFail && <p className="tk-brp-err" role="alert">{sayError(w, wvFail)}</p>}
      {!err && note && <p className="tk-brp-err" role="alert">{note}</p>}
      {err && err.i == null && (
        <p className="tk-brp-err" role="alert">{err.msg}{" "}{err.msg === w.fixOwn && <Link href="/account/personal">{w.fixAdd}</Link>}</p>
      )}
      <div className="tk-dlg-acts">
        <button type="button" className="mg-btn mg-go" disabled={busy || (adding && !agree && !wvAgain)} aria-busy={busy || undefined} onClick={() => save()}>{w.update}</button>
        <button type="button" className="mg-btn" onClick={onClose}>{w.close}</button>
      </div>
    </>
  );
}

/** The Farm House Night's Edit: who is on the booking, a family member taken off one at a time (POST /api/booking/update
 *  {session, drop}). */
export function FarmDrop({ open, onClose, onDropped, ctx, w }: { open: boolean; onClose: () => void; onDropped: () => void; ctx: ManageCtx; w: ManageWords }) {
  const [ask, setAsk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const close = () => { setAsk(null); setErr(""); onClose(); };
  async function drop(row: string) {
    if (busy) return;
    setBusy(true); setErr("");
    const a = await postManage("/api/booking/update", { session: ctx.session.id, drop: row });
    setBusy(false); setAsk(null);
    if (a.ok) { onDropped(); return; }
    setErr(sayError(w, a));
  }
  return (
    <ManageDialog open={open} onClose={close} title={w.fhTitle} closeLabel={w.close} className="mg-fh-dlg">
      <ul className="mg-fh">
        {ctx.rows.map((r) => (
          <li key={r.id} className="mg-fh-row">
            <span className="mg-fh-n" dir="auto">{r.name}</span>
            {r.id === ctx.holder ? <span className="mg-fh-you">{w.fhYou}</span>
              : ask === r.id ? (
                <span className="mg-fh-ask">
                  <button type="button" className="mg-sm mg-red" disabled={busy} aria-busy={busy || undefined} onClick={() => drop(r.id)}>{w.fhYes}</button>
                  <button type="button" className="mg-sm" onClick={() => setAsk(null)}>{w.fhNo}</button>
                </span>
              ) : <button type="button" className="mg-sm" onClick={() => setAsk(r.id)}>{w.fhDrop}</button>}
          </li>
        ))}
      </ul>
      {err && <p className="tk-brp-err" role="alert">{err}</p>}
      <div className="tk-dlg-acts"><button type="button" className="mg-btn mg-go" onClick={close}>{w.done}</button></div>
    </ManageDialog>
  );
}
