"use client";

import { useState } from "react";

// "Who can't come?" (the owner's pick 20, 2026-12-25; the booking app's _crWhoHtml): the party's names as real tick boxes and
// "Everyone" last, none ticked. Used by the ticket's Can't come (TicketCant) and by Cancel (ManageCancel).
export type Party = { id: string; name: string };
export type WhoWords = { who: string; pick: string; everyone: string; free: Record<"one" | "two" | "few" | "many" | "other", string>; move: string };

/** The rows ticked, and what ticking one does: Everyone ticks every name and stands ticked while all are. */
export function useWho(rows: readonly Party[]) {
  const [on, setOn] = useState<readonly string[]>([]);
  const ids = rows.filter((r) => on.includes(r.id)).map((r) => r.id), all = ids.length === rows.length;
  const flip = (id: string | null) => setOn(id === null ? (all ? [] : rows.map((r) => r.id)) : on.includes(id) ? on.filter((x) => x !== id) : [...on, id]);
  return { ids, all, flip, clear: () => setOn([]) };
}

export function WhoTicks({ rows, who, everyone, label, onFlip }: { rows: readonly Party[]; who: ReturnType<typeof useWho>; everyone: string; label: string; onFlip?: () => void }) {
  const row = (key: string, on: boolean, id: string | null, name: React.ReactNode) => (
    <label key={key} className="mg-cr-opt mg-who-t">
      <input type="checkbox" checked={on} onChange={() => { who.flip(id); onFlip?.(); }} />
      <span className="mg-tick" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg></span>
      <span className="mg-cr-txt">{name}</span>
    </label>
  );
  return (
    <div className="mg-cr-opts" role="group" aria-label={label}>
      {rows.map((r) => row(r.id, who.ids.includes(r.id), r.id, <bdi>{r.name}</bdi>))}
      {row("all", who.all, null, everyone)}
    </div>
  );
}
