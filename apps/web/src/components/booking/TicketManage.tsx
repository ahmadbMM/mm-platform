"use client";

import { useRef, useState } from "react";
import { TickIcon } from "@/components/site/Icons";
import { moreDrawn, moreOffers, moreRow } from "@/lib/booking-manage";
import type { ManageWords } from "./Manage.words";
import type { ManageOpen as Open } from "./TicketManageDialogs";
import { ManageDialog } from "./ManageDialog";
import { TicketShare } from "./TicketParts";
import type { WhoWords } from "./WhoTicks";
import { announce, loadManage, manageNow, useCode, useManage, useRefresh, type BookingChange } from "./manage-client";
import NotFetched from "./NotFetched";
import { netSay } from "@/lib/net-words";

// The ticket's own changes, made on the website (the user, 2026-11-19: "make sure all customers can do everything they want
// in the booking app to do it on the main website"): the booking app's ticket actions (renderBookingTicket's cu-tk-actions)
// as real actions here, no longer links that hand the rider over to it. Edit (the party: heights, bike types, riders added
// or removed; the Farm House Night's family by name), Move to another date (another circuit night), Add-ons, Add a locker, and
// Cancel - Leave waitlist when nothing is held - each in a centred dialog with the app's own words. Victory Lap's and
// Arena Heros' Change details stays the booking app's (`vlEdit`: the race, division, shirt and partner are its own steps).
// What the dialogs need is read once for the booking (lib/booking-manage-server.ts manageContext) and every change goes
// through the booking app's token-checked functions (app/api/booking/*). After a change the page is drawn again
// (router.refresh) and a page that drew the ticket itself hears of it ("mm:booking-changed"); the ticket says what happened
// in its own place: a cancelled booking turns into one Cancelled chip with nothing to press.
// After the booking app's Bookings research (bk9, 2026-12-09, the owner's Q2): the ticket's face keeps Directions (and the
// Live map, and the Wallet where it is offered) and one More button; More opens a centred pop-up titled with the booking's
// event and date holding Calendar (not on a waitlist), Share, then the changes above under the rules they had, Help (since
// 2026-12-30), Cancel (or Leave waitlist) last. A tap on a change closes the pop-up and opens its own dialog; Share stays and says Copied. The cancel
// dialog names the booking it cancels (event, date and time, the party's names).
// The dialogs themselves (TicketManageDialogs.tsx) are fetched as More is opened, beside the booking's read (2026-12-25).

export type ManageText = { edit: string; cancel: string; leaveWl: string; vlEdit: string; cancelled: string; sarWord: string;
  more: string; calendar: string; share: string; copied: string; close: string };

const Dots = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="5.5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="18.5" cy="12" r="1.8" /></svg>
);
const CalIc = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <rect x="4" y="5.5" width="16" height="14.5" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
  </svg>
);
const HelpIc = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 3.4a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2zM9.6 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8v.4M12 16.5v.1" />
  </svg>
);
const Again = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />
  </svg>
);

const dialogs = () => import("./TicketManageDialogs");

export default function TicketManage({ sessionId, day, ids, locale, allWl, noBike, can, likely = { addons: false, locker: false }, vlEdit, t, w, typeNames, change = true, title, who = "", cal = null, share = null, split = null, moveFirst = false, plan = null, help = null, cancel = null }: {
  sessionId: string; day: string; ids: string[]; locale: string; allWl: boolean; noBike: boolean;
  /** Whether the booking can still be changed (a seat or a waitlist place ahead): the changes and Cancel in the pop-up. */
  change?: boolean;
  /** The pop-up's title and the cancel dialog's first line: the event, its date and time. */
  title: string;
  /** The party's names, for the cancel dialog. */
  who?: string;
  /** Calendar: the .ics as a data link and its file name; none on a waitlist. */
  cal?: { href: string; download: string } | null;
  /** Share: what is said and the link sent; none for no Share. */
  share?: { text: string; url: string } | null;
  /** One of the party may be cancelled alone (lib/ticket-plus.ts splitable), with its words; whether the cancel dialog
   *  offers the other circuit nights first (2026-12-30); and the plan a party's organiser sends the others (2026-12-25), none for one rider. */
  split?: WhoWords | null; moveFirst?: boolean; plan?: { text: string; label: string } | null;
  /** Help on any day (the owner's pick 56, 2026-12-30): the Help page, the ride and its date already in its message box. */
  help?: { href: string; label: string } | null;
  /** What this ticket offers (TicketCard decides it by the kind, as the booking app's ticket does). */
  can: { edit: boolean; farm: boolean; move: boolean; extras: boolean };
  /** The rows the booking's read decides, as the ticket expects them (lib/tickets.ts moreLikely): each keeps its place in the
   *  pop-up while the read is on its way. */
  likely?: { addons: boolean; locker: boolean };
  vlEdit: string | null; t: ManageText; w: ManageWords; typeNames: Record<string, string>;
  /** Staging: a place paid online is cancelled by its own button (components/pay/TicketPay.tsx TicketPayCancel), drawn in
   *  place of the plain Cancel. */
  cancel?: React.ReactNode;
}) {
  const router = useRefresh();
  const box = useRef<HTMLDivElement>(null);
  // read as More is pressed or reached by the keyboard, not when the ticket is drawn: most visits never open it (show()
  // waits for a late read)
  const { ctx, error, reading, reload } = useManage(sessionId, false);
  const read = () => { if (change) { void loadManage(sessionId); void getCode(); } };
  const [open, setOpen] = useState<Open>(null);
  const [wait, setWait] = useState<Open>(null);
  // the row pressed last in More, while its dialog waits for the read: closing More takes the press back
  const want = useRef<Open>(null);
  // the rows the read decides, as they stood when More was opened: kept until it closes, so none moves another
  const [stand, setStand] = useState({ edit: false, addons: false, locker: false });
  // why the read failed for the row pressed, said under the button until More is opened again
  const [missed, setMissed] = useState<string | null>(null);
  const [done, setDone] = useState<null | "cancelled" | "moved" | "movedWl">(null);
  // a locker was added from here: its dialog stays, though no row may be left to take another, so that it still says which
  // door was held in place of the one picked, and closing it gives the focus back as any dialog's does
  const [added, setAdded] = useState(false);
  const [code, getCode, missing] = useCode(dialogs); // not fetched: said where a read that failed is, and the next tap asks again

  const changed = (action: BookingChange["action"]) => {
    announce({ action, session: sessionId, ids });
    router?.refresh();
    void reload();
  };
  /** Opens a dialog once the booking's read and the dialogs' code are in (a tap before they land waits for them). More closed meanwhile, or another row
   *  pressed: nothing opens by itself. A row the read does not offer after all leaves More open. */
  async function show(which: Exclude<Open, null>) {
    want.current = which;
    let c = ctx;
    if (!c || !code) {
      setWait(which);
      await Promise.all([c ? null : reload(), getCode()]);
      if (want.current !== which) return;
      setWait(null);
    }
    if (!c) {
      const got = manageNow(sessionId);
      if (!got.ctx) { setMissed(got.error ?? "generic"); setOpen(null); return; }
      c = got.ctx;
    }
    const o = moreOffers(c, ids, can);
    const off = which === "addons" ? !o.addons : which === "locker" ? !o.locker : (which === "edit" || which === "farm") && !o.edit;
    if (!off) setOpen(which);
  }
  const mark = (state: string) => box.current?.closest(".tk-card")?.setAttribute("data-state", state);

  if (done === "cancelled") return <div className="tk-manage" ref={box}><span className="tk-cx-chip you" role="status">{t.cancelled}</span></div>;
  if (done) return <div className="tk-manage" ref={box}><span className="tk-stc-ok" role="status"><TickIcon size={16} />{done === "movedWl" ? w.rsWl : w.rsDone}</span></div>;

  // the session's live rows that are this ticket's (a Victory Lap Singles and Doubles place on one session are two tickets)
  const all = ctx?.rows ?? [], mine = all.filter((r) => ids.includes(r.id));
  // none of this ticket's rows live any more: never the session's other ticket's (the cancel then asks for this ticket's own id)
  const rows = mine;
  // the change covers every rider on the ticket: one of a party already out on the bike keeps the ticket as it is
  const whole = rows.length === ids.length;
  // Edit, Add-ons and Add a locker, by the read (lib/booking-manage.ts moreOffers); Edit by the ticket alone until it is in
  const offers = ctx ? moreOffers(ctx, ids, can) : null;
  const editOn = offers ? offers.edit : can.farm ? ids.length > 1 : can.edit;
  const extras = !!offers?.addons, lkOn = !!offers?.locker, free = offers?.free ?? [];
  const drawn = open === "menu" ? stand : { edit: editOn, addons: extras, locker: lkOn };
  const more = () => {
    setStand({ edit: editOn, addons: moreDrawn(offers && offers.addons, can.extras && likely.addons, reading), locker: moreDrawn(offers && offers.locker, likely.locker, reading) });
    setMissed(null); setOpen("menu"); read();
  };
  // why the booking could not be read: for the row pressed, or for the dialog that was open as it went
  const lost = open === "menu" ? null : missed ?? (open && !ctx ? error : null);
  const busy = (x: Open) => (wait === x ? { "aria-busy": true as const } : {});
  /** A row the read decides: greyed while the read is on its way, or once it turned out not to be offered. */
  const byRead = (x: Open, offered: boolean | null) => {
    const s = moreRow(offered, reading);
    return { ...(s === "on" ? busy(x) : { disabled: true }), ...(s === "wait" ? { "aria-busy": true as const } : {}) };
  };

  const Dialogs = code?.default;

  if (!change && !cal && !share && !plan && !help) return null;
  return (
    <div className="tk-manage" ref={box}>
      <button type="button" className="tk-btn tk-acts-btn" aria-haspopup="dialog" onPointerDown={read} onFocus={read} onClick={more}><Dots />{t.more}</button>
      {/* the booking (or the dialogs) could not be read: said under the button (nothing of it is live any more, or no answer) */}
      {lost && <p className="tk-stc-err" role="alert">{lost === "gone" ? w.notLive : lost === "signin" ? w.signin : lost === "busy" ? w.busy : netSay(w.failed, lost)}</p>}
      {!lost && open && open !== "menu" && missing && <NotFetched why={missing} className="tk-stc-err" />}
      <ManageDialog open={open === "menu"} onClose={() => { want.current = null; setWait(null); setOpen((o) => (o === "menu" ? null : o)); }} title={title} closeLabel={t.close} className="tk-acts-dlg" keep>
        <div className="tk-acts-list">
          {cal && <a className="tk-act" href={cal.href} download={cal.download} onClick={() => setTimeout(() => setOpen(null), 0)}><CalIc /><span>{t.calendar}</span></a>}
          {share && <TicketShare wide text={share.text} url={share.url} label={t.share} copied={t.copied} />}
          {plan && <TicketShare wide text={plan.text} label={plan.label} copied={t.copied} />}
          {change && vlEdit && <a className="tk-act" href={vlEdit}><span>{t.vlEdit}</span></a>}
          {change && drawn.edit && <button type="button" className="tk-act" {...byRead(can.farm ? "farm" : "edit", editOn)} onClick={() => show(can.farm ? "farm" : "edit")}><span>{t.edit}</span></button>}
          {change && can.move && <button type="button" className="tk-act" {...busy("move")} onClick={() => show("move")}><Again /><span>{w.rsTitle}</span></button>}
          {change && drawn.addons && <button type="button" className="tk-act" {...byRead("addons", offers && offers.addons)} onClick={() => show("addons")}><span>{w.adBtn}</span></button>}
          {change && drawn.locker && <button type="button" className="tk-act" {...byRead("locker", offers && offers.locker)} onClick={() => show("locker")}><span>{w.lkAdd}</span></button>}
          {help && <a className="tk-act" href={help.href} onClick={() => setTimeout(() => setOpen(null), 0)}><HelpIc /><span>{help.label}</span></a>}
          {/* staging: a place paid online is cancelled by its own button (TicketPayCancel) */}
          {change && (cancel ?? <button type="button" className="tk-act tk-act-red" {...busy("cancel")} onClick={() => show("cancel")}><span>{allWl ? t.leaveWl : t.cancel}</span></button>)}
        </div>
      </ManageDialog>
      {ctx && change && Dialogs && (
        <Dialogs open={open} close={() => setOpen(null)} ctx={ctx} reload={reload} w={w} sarWord={t.sarWord} locale={locale} typeNames={typeNames} sessionId={sessionId} day={day}
          title={title} who={whole || !rows.length ? who : rows.map((r) => r.name).join(", ")} booking={rows[0]?.id ?? ids[0]} count={rows.length || ids.length} allWl={allWl} noBike={noBike} can={can} extras={extras} lockerFor={lkOn || added ? free : null}
          party={split && rows.length > 1 ? { rows: rows.map((r) => ({ id: r.id, name: r.name })), t: split } : null} moveFirst={moveFirst}
          onCancelled={() => { setOpen(null); if (whole) { setDone("cancelled"); mark("cancelled"); } changed("cancel"); }}
          onMoved={(wl) => { setOpen(null); if (whole) { setDone(wl ? "movedWl" : "moved"); mark("moved"); } changed("move"); }} changed={(a) => { if (a === "locker") setAdded(true); changed(a); }} />
      )}
    </div>
  );
}
