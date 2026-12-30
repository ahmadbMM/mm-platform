"use client";

import { useState } from "react";
import { announce, postManage, useRefresh } from "./manage-client";
import { netSay } from "@/lib/net-words";

// Book again on a booking the rider cancelled (the owner's pick 20, 2026-12-25; the booking app's _cxBack): the riders of that
// cancel come back, each with a place or on the waitlist, and the page is drawn again with the ticket. "Join waitlist" where the
// ride has only that. Refused, the row says it cannot be brought back; no answer, that there was no connection.
export default function TicketAgain({ ids, session, label, name, no, failed }: { ids: string[]; session: string; label: string; name: string; no: string; failed: string }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const router = useRefresh();
  async function back() {
    if (busy) return;
    setBusy(true); setErr("");
    const a = await postManage("/api/booking/restore", { ids });
    if (a.ok || a.moved) { announce({ action: "edit", session, ids }); router?.refresh(); }
    if (a.ok) return; // the page is on its way with the ticket: pressed until then
    setBusy(false);
    setErr(a.error === "network" || a.error === "offline" ? netSay(failed, a.error) : no);
  }
  return (
    <>
      <button type="button" className="tk-btn tk-cx-again" disabled={busy} aria-busy={busy || undefined} aria-label={`${label} · ${name}`} onClick={back}>{label}</button>
      {err && <p className="tk-stc-err" role="alert">{err}</p>}
    </>
  );
}
