"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AccWords } from "./AccountMenu.words";
import type { RidersWords } from "./Riders.words";
import { reloadSignedOut } from "./AccForm";

// My Account's "Riders I book for" (the owner's pick, 2026-12-30; the booking app's _abfPaint): the riders the account
// saved while booking, a plain list - name, usual bike type, height - each with Remove, asked once in a centred pop-up.
// Removed through api/booking/riders, the booking steps' own route; a booking already made keeps its riders.
export type AccRider = { id: string; name: string; what: string };

export default function AccRiders({ w, rw, initial }: { w: AccWords; rw: RidersWords; initial: AccRider[] }) {
  const router = useRouter();
  const [gone, setGone] = useState<string[]>([]);
  const [ask, setAsk] = useState<AccRider | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const dlg = useRef<HTMLDialogElement>(null), box = useRef<HTMLUListElement>(null);
  const rows = initial.filter((r) => !gone.includes(r.id));

  // the row after it takes the focus, else the one before, else the page's heading
  const focusAt = (i: number) => requestAnimationFrame(() => {
    const b = box.current?.querySelectorAll<HTMLElement>(".acm-rd-x");
    (b?.[i] ?? b?.[i - 1] ?? document.getElementById("acm-pg-h"))?.focus({ preventScroll: true });
  });
  async function remove(r: AccRider) {
    const at = rows.findIndex((x) => x.id === r.id);
    dlg.current?.close();
    if (busy || at < 0) return;
    setErr(""); setBusy(r.id);
    let status = 0, ok = false;
    try {
      const res = await fetch("/api/booking/riders", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: r.id }) });
      status = res.status;
      ok = ((await res.json().catch(() => ({}))) as { ok?: boolean }).ok === true;
    } catch { /* no signal */ }
    setBusy("");
    if (ok) { setGone((g) => [...g, r.id]); router.refresh(); } else if (status === 401) { reloadSignedOut(); return; } else setErr(status === 429 ? w.errBusy : w.errConn);
    focusAt(at);
  }

  return (
    <>
      {rows.length ? (
        <ul ref={box} className="acm-card acm-card-list acm-rd">
          {rows.map((r) => (
            <li key={r.id}>
              <span className="acm-rd-w"><span className="acm-rd-n"><bdi translate="no">{r.name}</bdi></span>{r.what && <span className="acm-rd-d">{r.what}</span>}</span>
              <button type="button" className="acm-rd-x" aria-label={`${w.remove} · ${r.name}`} aria-disabled={!!busy || undefined} aria-busy={busy === r.id || undefined}
                onClick={() => { if (busy) return; setAsk(r); dlg.current?.showModal(); }}>{w.remove}</button>
            </li>
          ))}
        </ul>
      ) : <div className="acm-card"><p className="acm-text acm-rd-none">{rw.none}</p></div>}
      {err && <p className="acm-err" role="alert">{err}</p>}
      <dialog ref={dlg} className="acm-dlg" aria-labelledby="acm-rd-dh" onClick={(e) => { if (e.target === e.currentTarget) dlg.current?.close(); }}>
        <h2 id="acm-rd-dh">{rw.ask.split("{0}")[0]}<bdi translate="no">{ask?.name}</bdi>{rw.ask.split("{0}")[1]}</h2>
        <div className="acm-dlg-btns">
          <button type="button" className="acm-btn acm-btn-red" onClick={() => { if (ask) void remove(ask); }}>{w.remove}</button>
          <button type="button" className="acm-btn acm-btn-line" onClick={() => dlg.current?.close()}>{w.cancel}</button>
        </div>
      </dialog>
    </>
  );
}
