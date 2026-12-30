"use client";

import "./goal.css";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fill } from "@/i18n/tx";
import { TickIcon } from "@/components/site/Icons";
import { onBackdrop } from "@/lib/backdrop";
import { hubDay } from "@/lib/hub-feed";
import { netSay } from "@/lib/net-words";
import { GOAL_MAX, goalEnds, type Goal } from "@/lib/goal";
import { postAcc, reloadSignedOut } from "./AccForm";
import type { GoalWords } from "./Goal.words";

// My goal on My Account's Stats, before Your rides (lib/goal.ts; the booking app's _glPaint and _glPop; the owner's pick 65,
// 2026-12-30): one tile, "5 of 8" sessions over a thin bar and the last day. With no goal the tile is its name and Set a
// goal; a goal reached says so and offers a new one; one not reached by its day is gone, nothing said. The centred pop-up
// takes the number (minus, a box to type in, plus) and the last day, the season's end first (goalEnds), and posts to
// /api/account/goal; the database counts the sessions. A new goal opens with neither picked; Remove goal asks first. While
// a request is out the pop-up stays as it was sent. A goal that could not be read (`failed`) says so with Try again, never
// that there is none; one already on the screen stays. The rider's alone: nothing of it is drawn anywhere else.
type Words = GoalWords & { change: string; save: string; saved: string; cancel: string; errBusy: string; errConn: string; retry: string };
type Props = { locale: string; first: Goal | null; season: string; failed?: boolean; today: string; w: Words };
type Form = { n: string; to: string; low: number; asked?: boolean };

const Sign = ({ plus }: { plus?: boolean }) => (
  <svg className="mm-ic" viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={plus ? "M5 12h14M12 5v14" : "M5 12h14"} /></svg>
);

export default function GoalCard({ locale, first, season, failed, today, w }: Props) {
  const router = useRouter(), id = useId();
  const dlg = useRef<HTMLDialogElement>(null);
  const [goal, setGoal] = useState(first);
  const [f, setF] = useState<Form | null>(null); // the pop-up's fields; null while it is closed
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [said, setSaid] = useState("");
  // the season as last read; null until a read has come in, whose goal then takes the place of the failed one's nothing
  const [sea, setSea] = useState(failed ? null : season);
  if (!failed && sea !== season) { if (sea === null) setGoal(first); setSea(season); }

  const running = goal && !goal.reached ? goal : null;
  const num = Number(f?.n || 0);

  function open() {
    if (busy) return; // closed by the browser itself while a request is out: its answer comes first
    // a running goal stays above the sessions already done
    setF(running ? { n: String(running.target), to: running.to, low: Math.min(GOAL_MAX, running.done + 1) } : { n: "", to: "", low: 1 });
    setErr(""); setSaid("");
    requestAnimationFrame(() => { if (!dlg.current?.open) dlg.current?.showModal(); });
  }
  const close = () => { if (!busy) dlg.current?.close(); };
  const edit = (x: Partial<Form>) => { if (busy) return; setF((o) => o && { ...o, ...x }); setErr(""); };
  const step = (d: number) => f && edit({ n: String(Math.min(GOAL_MAX, Math.max(f.low, num + d))) });

  async function send(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true); setErr("");
    const a = await postAcc<{ goal?: Goal | null; done?: number }>("/api/account/goal", body);
    if (a.error === "signin") { reloadSignedOut(); return; } // the account's session has ended: the page drawn again is signed out
    setBusy(false);
    if (a.ok) {
      setGoal(a.goal ?? null); setSaid(w.saved);
      dlg.current?.close();
      router.refresh(); // the page gone back to shows the goal as it is now
      return;
    }
    if (a.error === "low") setF((o) => o && { ...o, low: Math.min(GOAL_MAX, (a.done ?? 0) + 1) }); // a session was finished meanwhile
    setErr(a.error === "low" ? w.low : a.error === "refused" ? w.pick : a.error === "busy" ? w.errBusy : netSay(w.errConn, a.error));
  }
  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f || busy) return;
    if (num < f.low || !f.to) return setErr(num && num < f.low ? w.low : w.pick);
    void send({ target: num, ends: f.to });
  }

  const line = goal ? fill(w.of, goal.done, goal.target) : "";
  return (
    <div className="myr goal" id="my-goal">
      <div className="goal-top">
        <p className="goal-h" id={`${id}h`}>{w.title}</p>
        {sea === null ? <button type="button" className="goal-btn" onClick={() => window.location.reload()}>{w.retry}</button>
          : <button type="button" className="goal-btn" aria-haspopup="dialog" onClick={open}>{!goal ? w.set : goal.reached ? w.next : w.change}</button>}
      </div>
      {sea === null && <p className="goal-l">{w.errConn}</p>}
      {/* the day as the server wrote it: a browser without Nepali dates writes them in English */}
      {goal && (
        <>
          <p className="goal-n"><bdi className="rec-n">{line}</bdi> <span className="rec-l">{w.sessions}</span></p>
          <div className="goal-bar" aria-hidden="true"><span style={{ width: `${Math.round((goal.done / goal.target) * 100)}%` }} /></div>
          {goal.reached ? <p className="goal-l goal-ok"><TickIcon size={16} /> {w.reached}</p> : <p className="goal-l" suppressHydrationWarning>{fill(w.until, hubDay(goal.to, locale))}</p>}
        </>
      )}
      <p className="acm-sr" role="status">{said}</p>
      <dialog ref={dlg} className="acm-dlg goal-dlg" aria-labelledby={`${id}t`} onClose={() => { setF(null); setErr(""); }}
        onCancel={(e) => { if (busy) e.preventDefault(); }} onClick={(e) => { if (onBackdrop(e)) close(); }}>
        {f?.asked ? (
          <>
            <h2 id={`${id}t`}>{w.removeQ}</h2>
            {err && <p className="acm-err goal-err" role="alert">{err}</p>}
            <div className="acm-dlg-btns">
              <button type="button" className="acm-btn acm-btn-red" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void send({ remove: true })}>{w.remove}</button>
              <button type="button" className="acm-btn acm-btn-line" autoFocus aria-disabled={busy || undefined} onClick={close}>{w.cancel}</button>
            </div>
          </>
        ) : f && (
          <form onSubmit={save} noValidate>
            <h2 id={`${id}t`}>{w.title}</h2>
            <div className="goal-row">
              <label htmlFor={`${id}n`}>{w.sessions}</label>
              <div className="goal-step">
                <button type="button" aria-label={w.fewer} disabled={num <= f.low} onClick={() => step(-1)}><Sign /></button>
                <input id={`${id}n`} type="text" inputMode="numeric" autoComplete="off" maxLength={2} dir="ltr" value={f.n}
                  onChange={(e) => edit({ n: e.target.value.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15)).replace(/\D/g, "").replace(/^0+/, "") })} />
                <button type="button" aria-label={w.more} disabled={num >= GOAL_MAX} onClick={() => step(1)}><Sign plus /></button>
              </div>
            </div>
            <p className="goal-k" id={`${id}d`}>{w.ends}</p>
            <div className="goal-ends" role="group" aria-labelledby={`${id}d`}>
              {goalEnds(today, sea ?? "", running?.to).map((e) => (
                <button key={e.d} type="button" className={e.season ? "goal-sea" : undefined} aria-pressed={f.to === e.d} onClick={() => edit({ to: e.d })}>
                  {e.season && <span>{w.season}</span>}<bdi>{hubDay(e.d, locale)}</bdi>
                </button>
              ))}
            </div>
            {err && <p className="acm-err goal-err" role="alert">{err}</p>}
            <div className="acm-dlg-btns">
              <button type="submit" className="acm-btn" aria-disabled={busy || undefined} aria-busy={busy || undefined}>{w.save}</button>
              <button type="button" className="acm-btn acm-btn-line" aria-disabled={busy || undefined} onClick={close}>{w.cancel}</button>
            </div>
            {running && <button type="button" className="goal-rm" onClick={() => edit({ asked: true })}>{w.remove}</button>}
          </form>
        )}
      </dialog>
    </div>
  );
}
