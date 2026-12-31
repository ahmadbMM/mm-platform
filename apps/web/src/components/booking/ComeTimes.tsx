"use client";

import { useState } from "react";
import { postTicket } from "./ticket-client";
import { netSay } from "@/lib/net-words";

// The times a circuit rider may say they will come (the owner's pick 23, 2026-12-25; the booking app's _comeBtns): on the
// booked screen under "When will you come?", and in the ticket's own pop-up. The time said is pressed; a tap on it takes the
// time back and leaves the yes. A database without the function takes them away; a time gone by, or a booking no longer
// seated, is the page's to draw again (`stale`).
export type ComeTime = { v: string; label: string };

export default function ComeTimes({ id, times, at: first, labelledBy, failed, onSaid, onAbsent, stale }: {
  id: string; times: readonly ComeTime[]; at: string | null; labelledBy: string; failed: string;
  onSaid?: (at: string | null) => void; onAbsent?: () => void; stale?: () => void;
}) {
  const [at, setAt] = useState(first);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  async function pick(v: string) {
    if (busy) return;
    const time = v === at ? null : v;
    setBusy(v); setErr("");
    const a = await postTicket<{ at: string | null }>({ do: "time", id, time });
    setBusy("");
    if (a.ok) { setAt(a.at); onSaid?.(a.at); return; }
    if (a.error === "absent") { onAbsent?.(); return; }
    if ((a.error === "gone" || a.error === "late" || a.error === "signin") && stale) { stale(); return; }
    setErr(a.error);
  }
  return (
    <>
      <div className="tk-rl-acts tk-come" role="group" aria-labelledby={labelledBy}>
        {times.map((t) => <button key={t.v} type="button" aria-pressed={at === t.v} disabled={!!busy} aria-busy={busy === t.v || undefined} onClick={() => pick(t.v)}><bdi>{t.label}</bdi></button>)}
      </div>
      {err && <p className="tk-brp-err" role="alert">{netSay(failed, err)}</p>}
    </>
  );
}

/** The booked screen's section: the question and its times, until the database turns out not to have them. */
export function ComeSection({ id, times, at, title, failed }: { id: string; times: readonly ComeTime[]; at: string | null; title: string; failed: string }) {
  const [gone, setGone] = useState(false);
  if (gone || !times.length) return null;
  return (
    <section className="xpb-come" aria-labelledby="xpb-come-h">
      <h2 id="xpb-come-h" className="xpb-come-h">{title}</h2>
      <ComeTimes id={id} times={times} at={at} labelledBy="xpb-come-h" failed={failed} onAbsent={() => setGone(true)} stale={() => setGone(true)} />
    </section>
  );
}
