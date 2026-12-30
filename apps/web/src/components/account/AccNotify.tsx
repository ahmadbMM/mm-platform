"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Link } from "@/i18n/navigation";
import EmptyState from "@/components/site/EmptyState";
import type { UpdKind } from "@/lib/account-notify";
import type { NotifyWords } from "./Notify.words";
import type { AccWords } from "./AccountMenu.words";
import AccIcon, { type AccIconName } from "./AccIcon";
import { postAcc } from "./AccForm";
import { netSay } from "@/lib/net-words";

// My Account > Notifications and Updates, as the booking app has them (its Notifications page, 2026-11-13; rider-updates.js;
// lib/account-notify.ts): the way to Updates (its row with how many are unread), then Ride news - the rider's own yes or no
// to WhatsApp ride news, what it is now and the one button that changes it (customer_consents through
// /api/account/consents, the app's toggleRideNews), and the Privacy Notice. No push switches: push stays dormant.
// Updates: every message the app addressed to the rider, newest first, each with its glyph, its title (a dot while it was
// unread), its text, its day and where a tap leads; reading the list marked them read.

/** The Updates row on Notifications: its count of unread ones, when the database said it. */
export function UpdatesRow({ w, unread }: { w: NotifyWords; unread: number }) {
  return (
    <ul className="acm-list acm-notify-list">
      <li>
        <Link href="/account/updates" className="acm-row" data-row="updates">
          <span className="acm-row-ic"><AccIcon name="chat" /></span>
          <span className="acm-row-t">{w.updates}</span>
          {unread > 0 && <span className="acm-row-v acm-count"><bdi>{unread}</bdi></span>}
          <AccIcon name="go" size={16} className="acm-row-go" />
        </Link>
      </li>
    </ul>
  );
}

/** Ride news: never shown with a state that is not stored (the page draws it only once customer_consents answered). */
export function RideNews({ w, initial, errConn, errBusy }: { w: NotifyWords; initial: boolean; errConn: string; errBusy: string }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function flip() {
    if (busy) return;
    setBusy(true); setErr("");
    const b = await postAcc<{ rideNews?: boolean }>("/api/account/consents", { rideNews: !on });
    setBusy(false);
    if (b.ok && typeof b.rideNews === "boolean") { setOn(b.rideNews); router.refresh(); return; }
    if (b.error === "signin") { window.location.reload(); return; }
    setErr(b.error === "busy" ? errBusy : netSay(errConn, b.error));
  }
  return (
    <section className="acm-card acm-rn" aria-labelledby="acm-rn-h">
      <h2 className="acm-rn-h" id="acm-rn-h">{w.rideNews}</h2>
      <p className={`acm-rn-state${on ? " is-on" : ""}`} role="status">{on ? w.rnOnState : w.rnOffState}</p>
      {err && <p className="acm-err" role="alert">{err}</p>}
      <button type="button" className={`acm-btn${on ? " acm-btn-line" : ""}`} onClick={flip} aria-disabled={busy || undefined} aria-busy={busy || undefined}>{on ? w.rnOffBtn : w.rnOnBtn}</button>
      <p className="acm-rn-foot"><Link href="/privacy">{w.privacy}</Link></p>
    </section>
  );
}

/** A sign-in on a phone or computer the account was never used on (lib/device.ts), with Not me: once confirmed, every
 *  other device is signed out (/api/account/signin-news) and the new-password page opens, as in the booking app. */
export type NewsView = { id: number; title: string; day: string; time: string; unread: boolean };
function SignInRow({ m, w, acts }: { m: NewsView; w: NotifyWords; acts: SignInActs }) {
  const router = useRouter();
  const dlg = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    if (busy) return;
    setBusy(true); setErr("");
    const b = await postAcc("/api/account/signin-news", { id: m.id });
    if (b.ok) { router.push("/account/password"); router.refresh(); return; }
    if (b.error === "signin") { window.location.reload(); return; }
    setBusy(false);
    setErr(b.error === "busy" ? acts.errBusy : netSay(acts.errConn, b.error));
  }
  return (
    <li data-upd="signin">
      <div className={`acm-upd-row${m.unread ? " is-unread" : ""}`}>
        <span className="acm-upd-ic"><AccIcon name="lock" /></span>
        <span className="acm-upd-main">
          <strong className="acm-upd-t"><bdi>{m.title}</bdi>{m.unread && <span className="acm-upd-new"><span className="acm-sr">{w.isNew}</span></span>}</strong>
          <span className="acm-upd-m"><bdi>{m.day}</bdi>{m.time && <>{" · "}<bdi>{m.time}</bdi></>}</span>
        </span>
        <button type="button" className="acm-btn acm-btn-line acm-upd-no" onClick={() => dlg.current?.showModal()}>{w.notMe}</button>
      </div>
      <dialog ref={dlg} className="acm-dlg" aria-labelledby={`acm-no-${m.id}`} onClick={(e) => { if (e.target === e.currentTarget && !busy) dlg.current?.close(); }} onCancel={(e) => { if (busy) e.preventDefault(); }}>
        <h2 id={`acm-no-${m.id}`}>{w.notMe}</h2>
        <p className="acm-text">{w.notMeQ}</p>
        {err && <p className="acm-err" role="alert">{err}</p>}
        <div className="acm-dlg-btns">
          <button type="button" className="acm-btn acm-btn-red" onClick={go} aria-disabled={busy || undefined} aria-busy={busy || undefined}>{acts.logOut}</button>
          <button type="button" className="acm-btn acm-btn-line" onClick={() => { if (!busy) dlg.current?.close(); }}>{acts.cancel}</button>
        </div>
      </dialog>
    </li>
  );
}
export type SignInActs = Pick<AccWords, "logOut" | "cancel" | "errBusy" | "errConn">;

/** One message as the page lists it, with where a tap leads already worked out (lib/account-notify.ts updateWhere). */
export type UpdView = { id: number; kind: UpdKind; title: string; body: string; day: string; unread: boolean;
  to: { href: string; label: string; out: boolean } | null };
/** The two lists as one, newest first. */
export type UpdItem = { m: UpdView } | { s: NewsView };
const KIND_IC: Record<UpdKind, AccIconName> = { reminder: "clock", change: "again", waitlist: "ticket", challenge: "flag", recap: "people", note: "chat", info: "bell" };

export function AccUpdates({ rows, w, acts }: { rows: UpdItem[]; w: NotifyWords; acts: SignInActs }) {
  if (!rows.length) {
    return <EmptyState icon={<AccIcon name="bell" size={22} />} role="status">{w.empty}</EmptyState>;
  }
  return (
    <ul className="acm-card acm-card-list acm-upd">
      {rows.map((x) => {
        if ("s" in x) return <SignInRow key={`s${x.s.id}`} m={x.s} w={w} acts={acts} />;
        const m = x.m;
        const inner = (
          <>
            <span className="acm-upd-ic"><AccIcon name={KIND_IC[m.kind]} /></span>
            <span className="acm-upd-main">
              <strong className="acm-upd-t"><bdi>{m.title}</bdi>{m.unread && <span className="acm-upd-new"><span className="acm-sr">{w.isNew}</span></span>}</strong>
              {m.body && <span className="acm-upd-b"><bdi>{m.body}</bdi></span>}
              <span className="acm-upd-m">
                {m.day && <bdi>{m.day}</bdi>}{m.day && m.to ? " · " : ""}{m.to?.label}
                {m.to?.out && <span className="acm-sr">{w.newTab}</span>}
              </span>
            </span>
            {m.to && <AccIcon name="go" size={16} className="acm-row-go" />}
          </>
        );
        const cls = `acm-upd-row${m.unread ? " is-unread" : ""}`;
        return (
          <li key={m.id} data-upd={m.kind}>
            {!m.to ? <div className={cls}>{inner}</div>
              : m.to.out ? <a className={cls} href={m.to.href} target="_blank" rel="noopener noreferrer">{inner}</a>
              : <Link className={cls} href={m.to.href}>{inner}</Link>}
          </li>
        );
      })}
    </ul>
  );
}
