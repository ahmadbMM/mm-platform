"use client";

import { useId, useState } from "react";
import { CANT_COME } from "@/lib/booking-manage";
import { freeN } from "@/lib/ticket-plus";
import type { ManageWords } from "./Manage.words";
import { ManageDialog, sayError } from "./ManageDialog";
import ManageMove from "./ManageMove";
import { announce, fillN, postManage, useRefresh } from "./manage-client";
import { useWho, WhoTicks, type Party, type WhoWords } from "./WhoTicks";

// "Can't come" on "Still coming?" (the owner's pick 20, 2026-12-25; the booking app's _stcNo): the ticket's own box, in place of
// the booking app's page. A party ticks who cannot come and the others keep their places; on a circuit night the way to
// another night stands first; the red button says what it does. The whole booking of a ride whose places go together is
// cancelled as one. Nothing is said to be cancelled before the server said so: then the page is drawn again.
export type CantText = WhoWords & { title: string; body: string };

export default function TicketCant({ open, onClose, booking, rows, split, move, allWl, noBike, sessionId, locale, w, t }: {
  open: boolean; onClose: () => void; booking: string; rows: readonly Party[]; split: boolean; move: boolean; allWl: boolean; noBike: boolean;
  sessionId: string; locale: string; w: ManageWords; t: CantText;
}) {
  const id = useId(), router = useRefresh();
  const who = useWho(rows);
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const n = rows.length, k = split ? who.ids.length : n;
  const some = split && !who.all ? who.ids : undefined;
  const close = () => { if (busy) return; setErr(""); who.clear(); onClose(); };
  const done = () => { announce({ action: "cancel", session: sessionId, ids: some ?? rows.map((r) => r.id) }); router?.refresh(); };

  async function go() {
    if (busy) return;
    if (split && !k) { setErr(t.pick); return; }
    setBusy(true); setErr("");
    const a = await postManage("/api/booking/cancel", { booking: some?.[0] ?? booking, reason: CANT_COME, ...(some ? { ids: some } : {}) });
    setBusy(false);
    if (a.ok) { onClose(); done(); return; }
    setErr(sayError(w, a));
    if (a.moved || a.error === "gone") done();
  }
  const label = allWl ? w.leaveWl : split && k > 0 && k < n ? freeN({ crFree_one: t.free.one, crFree_two: t.free.two, crFree_few: t.free.few, crFree_many: t.free.many, crFree_other: t.free.other }, k, locale)
    : !split && n > 1 ? fillN(w.cancelAll, n) : w.cancelOne;

  return (
    <>
      <ManageDialog open={open && !moving} onClose={close} title={split ? t.who : t.title} closeLabel={w.close} className="mg-cr-dlg" lock={busy}
        sub={split ? undefined : <p className="mg-sub">{t.body}{n > 1 && <> {fillN(noBike ? w.crPartySess : w.crParty, n)}</>}</p>}>
        {split && <WhoTicks rows={rows} who={who} everyone={t.everyone} label={t.who} onFlip={() => setErr("")} />}
        {err && <p className="tk-brp-err" role="alert" id={`${id}-e`}>{err}</p>}
        <div className="tk-dlg-acts">
          {move && <button type="button" className="mg-btn" disabled={busy} onClick={() => { if (split && !k) { setErr(t.pick); return; } setErr(""); setMoving(true); }}>{w.rsTitle}</button>}
          <button type="button" className="mg-btn mg-red" disabled={busy} aria-busy={busy || undefined} onClick={go}>{label}</button>
          <button type="button" className="mg-btn" disabled={busy} onClick={close}>{w.keep}</button>
        </div>
      </ManageDialog>
      {move && <ManageMove open={open && moving} onClose={() => setMoving(false)} from={sessionId} ids={some} locale={locale} w={w}
        onMoved={() => { setMoving(false); onClose(); announce({ action: "move", session: sessionId, ids: some ?? rows.map((r) => r.id) }); router?.refresh(); }} onPartial={done} />}
    </>
  );
}
