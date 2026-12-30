"use client";

import { useState } from "react";
import { TickIcon } from "@/components/site/Icons";
import type { ManageWords } from "./Manage.words";
import { announce, loadManage, manageNow, useCode, useManage, useRefresh, type BookingChange } from "./manage-client";
import NotFetched from "./NotFetched";

// "Hybrid has run out tonight" (the owner's option 57, 2026-12-30): staff closed a bike type on the night and a rider booked on
// it has not checked in yet (lib/ticket-plus.ts typesOut). Said on the ticket alone, with the two ways on: another bike type,
// which opens the ticket's own Edit, and another date, which opens its own move. Both go through customer_booking_change, so a
// change that would wait or cost more is said first. A type is named; never how many bikes are left, nor who else waits.
type Which = "edit" | "move";
const dialogs = () => import("./TicketManageDialogs");

export default function TicketTypeOut({ sessionId, day, ids, locale, lines, pick, move, title, who, w, typeNames, sarWord }: {
  sessionId: string; day: string; ids: string[]; locale: string;
  /** What ran out, a line for each type. */
  lines: string[];
  /** The button to another bike type, "" where none is open; whether another date may be offered. */
  pick: string; move: boolean;
  title: string; who: string; w: ManageWords; typeNames: Record<string, string>; sarWord: string;
}) {
  const router = useRefresh();
  const { ctx, reload } = useManage(sessionId, false);
  const [code, getCode, missing] = useCode(dialogs);
  const [open, setOpen] = useState<Which | null>(null);
  const [wait, setWait] = useState<Which | null>(null);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  async function show(which: Which) {
    if (wait) return;
    setErr(""); setWait(which);
    await Promise.all([loadManage(sessionId), getCode()]);
    setWait(null);
    const got = manageNow(sessionId);
    if (!got.ctx) { setErr(got.error === "gone" ? w.notLive : got.error === "signin" ? w.signin : got.error === "busy" ? w.busy : w.failed); return; }
    setOpen(which);
  }
  const changed = (action: BookingChange["action"]) => { announce({ action, session: sessionId, ids }); router?.refresh(); void reload(); };
  const Dialogs = code?.default;
  const rows = (ctx?.rows ?? []).filter((r) => ids.includes(r.id));
  const button = (which: Which, label: string) => (
    <button type="button" className="tk-btn" aria-haspopup="dialog" disabled={!!wait && wait !== which} aria-busy={wait === which || undefined} onClick={() => void show(which)}>{label}</button>
  );
  return (
    <div className="tk-out" role="group" aria-label={lines.join(" · ")}>
      {lines.map((x) => <p key={x} className="tk-out-t">{x}</p>)}
      {done ? <span className="tk-stc-ok" role="status"><TickIcon size={16} />{done}</span> : (pick || move) && (
        <div className="tk-stc rl-one">{pick && button("edit", pick)}{move && button("move", w.rsTitle)}</div>
      )}
      {err && <p className="tk-stc-err" role="alert">{err}</p>}
      {open && !Dialogs && missing && <NotFetched why={missing} offline={w.failed} className="tk-stc-err" />}
      {/* drawn while closed too, so that a dialog closes itself and gives the focus back to its button */}
      {ctx && Dialogs && (
        <Dialogs open={open} close={() => setOpen(null)} ctx={ctx} reload={reload} w={w} sarWord={sarWord} locale={locale} typeNames={typeNames} sessionId={sessionId} day={day}
          title={title} who={who} booking={rows[0]?.id ?? ids[0]} count={rows.length || ids.length} allWl={false} noBike={false} can={{ edit: true, farm: false, move: true }} extras={false} lockerFor={null}
          onCancelled={() => setOpen(null)} onMoved={(wl) => { setOpen(null); setDone(wl ? w.rsWl : w.rsDone); changed("move"); }} changed={changed} />
      )}
    </div>
  );
}
