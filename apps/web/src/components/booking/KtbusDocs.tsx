"use client";

import { useEffect, useRef, useState } from "react";
import type { KtbDoc } from "@/lib/ktbus";
import type { KtbusWords } from "@/components/xp/Ktbus.words";
import { netSay } from "@/lib/net-words";

// "KAUST gate pass" on a bus or bus + van ticket of KAUST Triathlon Transport, and its booked screen (the user, 2026-12-02
// night: "show these for people reserving the bus"): the line on applying through the hotel with one's own and the driver's
// details, then the driver's and the bus's documents, read when the box is drawn (/api/account/kt-bus-docs,
// customer_kt_bus_docs; never cached, never stored in the browser), each opened full size in a centred viewer that pinch-zooms.
// None uploaded yet: "The driver's details will appear here soon."
export default function KtbusDocs({ w, failed }: { w: KtbusWords; failed: string }) {
  const [docs, setDocs] = useState<KtbDoc[] | null>(null);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState<KtbDoc | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/account/kt-bus-docs", { credentials: "same-origin", cache: "no-store" })
      .then((r) => r.json())
      .then((b: { ok?: boolean; docs?: KtbDoc[]; error?: string }) => {
        if (!live) return;
        if (b?.ok) setDocs(Array.isArray(b.docs) ? b.docs : []);
        else if (b?.error === "absent") setDocs([]);
        else setErr(true);
      })
      .catch(() => { if (live) setErr(true); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <div className="tk-kt-know tk-ktb-docs" data-ktb-docs>
      <p className="tk-ktb-q">{w.docsT}</p>
      <p>{w.docsLine}</p>
      {err ? <p className="tk-ktb-err" role="alert">{netSay(failed)}</p>
        : docs && docs.length === 0 ? <p className="tk-ktb-soon">{w.docsSoon}</p>
        : docs ? (
          <div className="tk-ktb-docs-l">
            {docs.map((d, i) => (
              <button key={i} type="button" className="tk-ktb-doc" aria-label={`${w.docsOpen}${d.label ? `: ${d.label}` : ""}`} onClick={() => setOpen(d)}>
                <img src={d.img} alt={d.label} decoding="async" />
                {d.label && <span>{d.label}</span>}
              </button>
            ))}
          </div>
        ) : <p className="tk-ktb-soon" aria-busy="true">…</p>}
      <dialog ref={dlg} className="ktb-viewer" aria-label={open?.label || w.docsOpen} onCancel={(e) => { e.preventDefault(); setOpen(null); }}
        onClose={() => setOpen(null)}
        onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
        {open && (
          <div className="ktb-viewer-in">
            <button type="button" className="ktb-viewer-x" onClick={() => setOpen(null)}>{w.docsClose}</button>
            <img src={open.img} alt={open.label} />
          </div>
        )}
      </dialog>
    </div>
  );
}
