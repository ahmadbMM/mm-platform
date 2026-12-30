"use client";

import { useState } from "react";
import { KTB_GATE_URL } from "@/lib/ktbus";
import type { KtbusWords } from "@/components/xp/Ktbus.words";
import { netSay } from "@/lib/net-words";

// A KAUST Triathlon Transport ticket's gate-access box (2026-12-02; lib/ktbus.ts ktbGateAsk): while the rider has said No,
// or has not answered, it says they need KAUST gate access to enter KAUST, links where to book it (KTB_GATE_URL, a new
// tab), and takes "I have it now" (customer_set_kt_gate through /api/account/kt-gate). Once answered Yes it goes.
export default function KtbusGate({ entryId, w, failed }: { entryId: string; w: KtbusWords; failed: string }) {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (done) return null;
  async function have() {
    if (busy) return;
    setBusy(true); setErr("");
    let lost: unknown;
    try {
      const r = await fetch("/api/account/kt-gate", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ entryId, yes: true }) });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (b?.ok) { setDone(true); return; }
      if (b?.error === "signin" || b?.error === "refused") { window.location.reload(); return; }
    } catch (e) { lost = e; }
    setBusy(false);
    setErr(netSay(failed, lost));
  }
  return (
    <div className="tk-kt-know tk-ktb-gate" data-ktb-gate>
      <p className="tk-ktb-q">{w.gateK}</p>
      <p>{w.gateNo}</p>
      <p><a className="tk-ktb-gate-a" href={KTB_GATE_URL} target="_blank" rel="noopener noreferrer">{w.gateLink}</a></p>
      <button type="button" className="tk-btn tk-ktb-save" disabled={busy} aria-busy={busy || undefined} onClick={have}>{w.gateHave}</button>
      {err && <p className="tk-ktb-err" role="alert">{err}</p>}
    </div>
  );
}
