"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { agreeTo, changeFacts, type Agreed, type ChangeFacts } from "@/lib/booking-manage";
import type { MoveTarget } from "@/lib/booking-manage-server";
import type { ManageWords } from "./Manage.words";
import { askTitle, ChangeAsk, ManageDialog, mfWhen, sayError } from "./ManageDialog";
import { fillN, postManage } from "./manage-client";
import Ltr from "@/components/site/Ltr";
import EmptyState from "@/components/site/EmptyState";
import { Sk } from "@/components/site/Sk";

// "Move to another date" on a ticket (the booking app's showRescheduleModal and rescheduleBooking; one name for it since
// 2026-12-30, the owner's option 47: More's row, this dialog, Cancel and Can't come all say w.rsTitle): "Pick another
// session to move all your riders to.", and the sessions it may move to (_rsTarget: another circuit night, read on the
// server), each its day and time with Available, or Waitlist when it has no place for every rider (a full night, too few
// places, a rider's bike type all taken there); "No other open sessions available." when there are none. A tap moves the
// whole booking there (POST /api/booking/move), all of it or none. Since 2026-12-30 a full night can be picked: the server
// then answers "confirm" and moves nothing, and the dialog says what the move would do (ManageDialog.tsx ChangeAsk: the
// waitlist, the place given up, the wait, what more there is to pay) with Join waitlist over Keep booking, which goes back
// to the list. A refusal is said in the app's words by the list, which stays open for another date.
// The same list stands first in the cancel dialog (MoveBody in ManageCancel.tsx; option 46).

// `ids` (2026-12-25): the riders ticked in "Who can't come?" alone.
type Props = { ids?: readonly string[]; open: boolean; onClose: () => void; onMoved: (waitlisted: boolean) => void; onPartial: () => void; from: string; locale: string; w: ManageWords;
  typeNames?: Record<string, string>; sarWord?: string };
/** What the rider is asked before the move is made: the night picked, and what the server said the move would do. */
export type MoveAsk = { to: MoveTarget; facts: ChangeFacts };

export default function ManageMove(p: Props) {
  const [ask, setAsk] = useState<MoveAsk | null>(null);
  const close = () => { setAsk(null); p.onClose(); };
  return (
    <ManageDialog open={p.open} onClose={close} title={ask ? askTitle(ask.facts, true, p.w) : p.w.rsTitle} closeLabel={p.w.close} className="mg-rs-dlg" sub={ask ? undefined : <p className="mg-sub">{p.w.rsSub}</p>}>
      <MoveBody {...p} ask={ask} setAsk={setAsk} />
    </ManageDialog>
  );
}

/** The list, read each time the dialog opens. In the cancel dialog (`first`) the dates with a place for these riders lead and
 *  the full ones follow, `may` stops a tap while nobody is ticked, `onNone` hears that there is no other date,
 *  and `onBusy` that a move is on its way and when its answer came. */
export function MoveBody({ onMoved, onPartial, from, ids, locale, w, typeNames = {}, sarWord = "", ask, setAsk, first = false, may, onNone, onBusy }: Omit<Props, "open" | "onClose"> & { ask: MoveAsk | null; setAsk: (a: MoveAsk | null) => void; first?: boolean; may?: () => boolean; onNone?: () => void; onBusy?: (on: boolean) => void }) {
  const some = ids?.join(",") ?? "";
  const [list, setList] = useState<MoveTarget[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const none = useEffectEvent(() => onNone?.());
  useEffect(() => {
    let gone = false;
    void postManage<{ targets: MoveTarget[] }>("/api/booking/move", { from, list: true, locale, ...(some ? { ids: some.split(",") } : {}) }).then((a) => {
      if (gone) return;
      if (a.ok) { setErr(""); setList(a.targets); if (!a.targets.length) none(); } else { setList([]); setErr(sayError(w, a)); }
    });
    return () => { gone = true; };
  }, [from, some, locale, w]);

  async function move(to: MoveTarget, agreed?: Agreed) {
    if (busy || (may && !may())) return;
    setBusy(to.id); onBusy?.(true); setErr("");
    const a = await postManage<{ waitlisted: boolean }>("/api/booking/move", { from, to: to.id, ...(some ? { ids: some.split(",") } : {}), ...(agreed ? { agreed } : {}) });
    setBusy(null); onBusy?.(false);
    if (a.ok) { setAsk(null); onMoved(!!a.waitlisted); return; }
    // nothing moved: the rider is asked first (again, when a place went between the question and the yes)
    if (a.error === "confirm") { setAsk({ to, facts: changeFacts(a.facts) }); return; }
    setAsk(null);
    const why = a.error === "type_closed" ? w.rsTyClosed : a.error === "type_full" ? w.rsTyFull : sayError(w, a, { members: mfWhen(a.detail, locale) });
    // on a database that moves rider by rider, the riders who did move are said (the booking is now on two dates)
    setErr(a.moved && a.of ? `${why} ${fillN(w.rsSplit, a.moved, a.of)}` : why);
    if (a.moved) onPartial(); // the ticket is drawn again behind the dialog, which stays open with what was said
  }

  if (ask) return <ChangeAsk facts={ask.facts} moved day={ask.to.day} w={w} typeNames={typeNames} sarWord={sarWord} busy={!!busy} onYes={() => move(ask.to, agreeTo(ask.facts))} onNo={() => setAsk(null)} />;
  return (
    <>
      {list === null ? <div aria-busy="true"><Sk h={first ? 206 : 96} kind="tile" /></div> : list.length === 0 && !err ? <EmptyState bare>{w.rsNone}</EmptyState> : (
        <ul className="mg-rs">
          {(first ? [...list.filter((s) => !s.full), ...list.filter((s) => s.full)] : list).map((s) => (
            <li key={s.id}>
              <button type="button" className={`mg-rs-o${s.full ? " wl" : ""}`} disabled={!!busy} aria-busy={busy === s.id || undefined} onClick={() => move(s)}>
                <span className="mg-rs-d"><bdi>{s.day}</bdi>{s.time && <> · <Ltr>{s.time}</Ltr></>}</span>
                <span className="mg-rs-st">{s.full ? w.wl : w.rsAvail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {err && <p className="tk-brp-err" role="alert">{err}</p>}
    </>
  );
}
