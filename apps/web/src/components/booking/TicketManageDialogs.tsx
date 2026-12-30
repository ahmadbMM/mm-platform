"use client";

import type { ManageCtx } from "@/lib/booking-manage-server";
import type { ManageWords } from "./Manage.words";
import ManageCancel from "./ManageCancel";
import ManageEdit, { FarmDrop } from "./ManageEdit";
import ManageAddons from "./ManageAddons";
import ManageMove from "./ManageMove";
import { LockerDialog } from "./LockerPick";
import type { BookingChange } from "./manage-client";
import type { Party, WhoWords } from "./WhoTicks";

// The dialogs a ticket's More opens (TicketManage.tsx): Cancel, Edit, the Farm House Night's family, Add-ons, Move to
// another date and Add a locker. Fetched when More is opened.

export type ManageOpen = null | "menu" | "cancel" | "edit" | "farm" | "addons" | "move" | "locker";

export default function TicketManageDialogs({ open, close, ctx, reload, w, sarWord, locale, typeNames, sessionId, day, title, who, booking, count, allWl, noBike, can, extras, lockerFor, onCancelled, onMoved, changed, party = null, moveFirst = false }: {
  open: ManageOpen; close: () => void; ctx: ManageCtx; reload: () => Promise<void>; w: ManageWords; sarWord: string; locale: string; typeNames: Record<string, string>;
  sessionId: string; day: string; title: string; who: string; booking: string; count: number; allWl: boolean; noBike: boolean;
  can: { edit: boolean; farm: boolean; move: boolean }; extras: boolean;
  /** The rows Add a locker is for; null where none is offered. */
  lockerFor: string[] | null;
  /** Who can't come, where one of the party may be cancelled alone; and whether the cancel dialog offers the other dates
   *  first (another circuit night stands open; 2026-12-30). */
  party?: { rows: readonly Party[]; t: WhoWords } | null; moveFirst?: boolean;
  onCancelled: () => void; onMoved: (wl: boolean) => void; changed: (action: BookingChange["action"]) => void;
}) {
  return (
    <>
      <ManageCancel open={open === "cancel"} onClose={close} booking={booking} count={count} allWl={allWl} noBike={noBike} what={title} who={who}
        reasons={ctx.reasons} w={w} onDone={onCancelled} onPartial={() => changed("cancel")}
        party={party} locale={locale} move={can.move && moveFirst ? { from: sessionId, typeNames, sarWord, onPartial: () => changed("move"),
          onMoved: (wl, some) => { if (some) { close(); changed("move"); } else onMoved(wl); } } : undefined} />
      {can.edit && <ManageEdit open={open === "edit"} onClose={close} ctx={ctx} reload={reload} w={w} typeNames={typeNames} sarWord={sarWord} locale={locale}
        onDone={() => { close(); changed("edit"); }} onPartial={() => changed("edit")} />}
      {can.farm && <FarmDrop open={open === "farm"} onClose={close} ctx={ctx} w={w} onDropped={() => changed("drop")} />}
      {extras && <ManageAddons open={open === "addons"} ctx={ctx} w={w} sarWord={sarWord} onClose={(c) => { close(); if (c) changed("addons"); }} />}
      {can.move && <ManageMove open={open === "move"} onClose={close} from={sessionId} locale={locale} w={w} typeNames={typeNames} sarWord={sarWord}
        onMoved={onMoved} onPartial={() => changed("move")} />}
      {lockerFor && <LockerDialog open={open === "locker"} onClose={close} onDone={() => changed("locker")} mode={{ kind: "add", ids: lockerFor }}
        sessionId={sessionId} day={day} locale={locale} words={w} sarWord={sarWord} />}
    </>
  );
}
