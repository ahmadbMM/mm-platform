"use client";

import { useState } from "react";
import type { ManageCtx } from "@/lib/booking-manage-server";
import type { ManageWords } from "./Manage.words";
import ManageCancel from "./ManageCancel";
import ManageEdit, { FarmDrop } from "./ManageEdit";
import ManageAddons from "./ManageAddons";
import ManageMove from "./ManageMove";
import { LockerDialog } from "./LockerPick";
import type { BookingChange } from "./manage-client";
import type { Party, WhoWords } from "./WhoTicks";

// The dialogs a ticket's More opens (TicketManage.tsx): Cancel, Edit, the Farm House Night's family, Add-ons, Reschedule and
// Add a locker. Fetched when More is opened.

export type ManageOpen = null | "menu" | "cancel" | "edit" | "farm" | "addons" | "move" | "locker";

export default function TicketManageDialogs({ open, close, ctx, reload, w, sarWord, locale, typeNames, sessionId, day, title, who, booking, count, allWl, noBike, can, extras, lockerFor, onCancelled, onMoved, changed, party = null, moveLabel = "", reopen }: {
  open: ManageOpen; close: () => void; ctx: ManageCtx; reload: () => Promise<void>; w: ManageWords; sarWord: string; locale: string; typeNames: Record<string, string>;
  sessionId: string; day: string; title: string; who: string; booking: string; count: number; allWl: boolean; noBike: boolean;
  can: { edit: boolean; farm: boolean; move: boolean }; extras: boolean;
  /** The rows Add a locker is for; null where none is offered. */
  lockerFor: string[] | null;
  /** Who can't come, where one of the party may be cancelled alone; and the way to another night from the cancel dialog
   *  ("Wrong date"), which comes back to it when the list is closed (2026-12-25). */
  party?: { rows: readonly Party[]; t: WhoWords } | null; moveLabel?: string; reopen?: (which: "cancel" | "move") => void;
  onCancelled: () => void; onMoved: (wl: boolean) => void; changed: (action: BookingChange["action"]) => void;
}) {
  const [from, setFrom] = useState<{ ids?: string[] } | null>(null); // the move list opened from the cancel dialog
  const back = () => { if (from && reopen) { setFrom(null); reopen("cancel"); } else close(); };
  return (
    <>
      <ManageCancel open={open === "cancel"} onClose={close} booking={booking} count={count} allWl={allWl} noBike={noBike} what={title} who={who}
        reasons={ctx.reasons} w={w} onDone={onCancelled} onPartial={() => changed("cancel")}
        party={party} locale={locale} moveLabel={moveLabel} onMove={can.move && moveLabel && reopen ? (ids) => { setFrom({ ids }); reopen("move"); } : undefined} />
      {can.edit && <ManageEdit open={open === "edit"} onClose={close} ctx={ctx} reload={reload} w={w} typeNames={typeNames} sarWord={sarWord} locale={locale}
        onDone={() => { close(); changed("edit"); }} onPartial={() => changed("edit")} />}
      {can.farm && <FarmDrop open={open === "farm"} onClose={close} ctx={ctx} w={w} onDropped={() => changed("drop")} />}
      {extras && <ManageAddons open={open === "addons"} ctx={ctx} w={w} sarWord={sarWord} onClose={(c) => { close(); if (c) changed("addons"); }} />}
      {can.move && <ManageMove open={open === "move"} onClose={back} from={sessionId} ids={from?.ids} locale={locale} w={w} typeNames={typeNames} sarWord={sarWord}
        onMoved={(wl) => { const some = !!from?.ids; setFrom(null); if (some) { close(); changed("move"); } else onMoved(wl); }} onPartial={() => changed("move")} />}
      {lockerFor && <LockerDialog open={open === "locker"} onClose={close} onDone={() => changed("locker")} mode={{ kind: "add", ids: lockerFor }}
        sessionId={sessionId} day={day} locale={locale} words={w} sarWord={sarWord} />}
    </>
  );
}
