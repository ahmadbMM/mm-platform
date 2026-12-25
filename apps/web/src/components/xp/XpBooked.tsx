"use client";

import "./xp-book.css";
import type { ReactNode } from "react";
import WalletButton from "@/components/account/WalletButton";
import { TicketDir } from "@/components/booking/TicketParts";
import { Ic } from "@/components/experiences/BookIcons";

// The booked screen (the owner's pick XA01-B, 2026-12-01): the heading as it always was ("You're booked", "Reservation
// received", "Added to the waitlist"), then what happens next as labelled rows - Pay (the amount, at the booth; never
// on a free booking), when bikes go out or when to gather, where it is with its map - then Calendar, Wallet and
// Directions, which are the ticket's own controls (the calendar file lib/tickets.ts writes, the Google Wallet button
// the site already offers on a device that is not Apple's, the ticket's Directions with the iPhone's choice of maps),
// then the ticket itself, which carries the number once, then My Bookings and Book another. No sentence explains
// anything: every fact is a row. The ticket's own row of the same three controls is left out here (xp-book.css), so
// each is on the screen once.
const Cal = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <rect x="4" y="5.5" width="16" height="14.5" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
  </svg>
);
const Pin = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" />
  </svg>
);

export type XpBookedRow = { key: string; label: string; value: ReactNode };
export type XpBookedProps = {
  title: string;
  /** A place is held: the heading wears its tick. */
  tick: boolean;
  /** Short lines for what did not save with the booking (the add-ons, a locker, the note), and each of several dates that
   *  was not booked. */
  warns: ReactNode[];
  /** Of several dates, the ones that can be booked again as they are: their booking, named with their days. */
  again?: { href: string; label: string; aria: string } | null;
  /** Several dates booked at once: each ticket keeps its own Calendar, Directions and Wallet. */
  each?: boolean;
  /** A line under the heading when the tickets could not be read back. */
  sub?: string | null;
  rows: XpBookedRow[];
  calendar?: { href: string; file: string; label: string } | null;
  /** `apple`: the booth's Apple Maps link, offered beside Google Maps on an iPhone. */
  directions?: { href: string; apple: string | null; label: string; words: { title: string; apple: string; google: string; close: string } } | null;
  wallet?: { bookingId: string; groupIds: string[] } | null;
  /** A ride booked for today: its number and code (XpBookedFace), first under the heading (the owner's pick 17,
   *  2026-12-25); Directions and Wallet then stand side by side, the calendar under them, and Book another is a quiet link. */
  face?: ReactNode;
  /** "When will you come?" on a circuit night (2026-12-25; ComeTimes.tsx). */
  come?: ReactNode;
  /** The ticket cards. */
  children?: ReactNode;
  bookings: { href: string; label: string };
  another: { href: string; label: string };
};

export default function XpBooked({ title, tick, warns, again, each, sub, rows, calendar, directions, wallet, face, come, children, bookings, another }: XpBookedProps) {
  const cal = calendar && <a className="tk-btn tk-cal" href={calendar.href} download={calendar.file}><Cal />{calendar.label}</a>;
  return (
    <section className="xpb-booked" aria-labelledby="bk-done-h">
      <div className="bk-head">
        <h1 id="bk-done-h" className="bk-title sx6-done-h" tabIndex={-1} data-step-title>
          {tick && <span className="sx6-done-tick" aria-hidden="true"><Ic name="tick" size={18} /></span>}{title}
        </h1>
        {sub && <p className="bk-sub">{sub}</p>}
      </div>
      {warns.map((w, i) => <p key={i} className="bk-warn" role="status">{w}</p>)}
      {again && <p className="xpb-again"><a className="bk-btn2" href={again.href} aria-label={again.aria}>{again.label}</a></p>}
      {face}
      {rows.length > 0 && (
        <dl className="xpb-next">
          {rows.map((r) => <div key={r.key} className="xpb-next-r" data-row={r.key}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
        </dl>
      )}
      {((calendar && !face) || directions || wallet) && (
        <div className="xpb-acts">
          {!face && cal}
          {directions && <TicketDir href={directions.href} apple={directions.apple} words={directions.words}><Pin />{directions.label}</TicketDir>}
          {wallet && <WalletButton bookingId={wallet.bookingId} groupIds={wallet.groupIds} />}
        </div>
      )}
      {face && cal && <div className="xpb-acts cal">{cal}</div>}
      {come}
      <div className={`tk-grid bk-tickets${each ? "" : " xpb-tickets"}`}>{children}</div>
      <div className="xpb-end">
        <a className="bk-btn2" href={bookings.href}>{bookings.label}</a>
        <a className={face ? "bk-link" : "bk-btn"} href={another.href}>{another.label}</a>
      </div>
    </section>
  );
}
