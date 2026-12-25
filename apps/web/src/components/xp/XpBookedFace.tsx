"use client";

import "./xp-book.css";
import LiveQr from "@/components/booking/LiveQr";
import Qr from "@/components/booking/Qr";
import type { T as Words } from "@/components/booking/tickets.text";
import { bookingRef, qrTone, queueNumbers, satNumOk, type TicketRow, type TicketSession } from "@/lib/tickets";

// The number and the code of a ride booked for today, first on the booked screen (the owner's pick 17, 2026-12-25; the
// booking app's _bkFaceHtml): the rider shows it at the booth within the hour. A party's numbers stand on one line over the
// first one's code, as the booth opens the whole booking from any of them; a rider who waits has no number, which could
// read as a place in line. The full ticket stays in My Bookings. Fetched with the tickets while the review is read.

export default function XpBookedFace({ rows, session, now, bikes, t }: { rows: TicketRow[]; session: TicketSession; now: number; bikes: boolean; t: (typeof Words)["en"] }) {
  const all = [...rows].sort((a, b) => (a.queueNum ?? 0) - (b.queueNum ?? 0));
  const held = all.filter((r) => r.status !== "waitlist"), first = held[0] ?? all[0], n = held.length;
  if (!first) return null;
  const ref = bookingRef(first, session), shown = n ? ref : bookingRef({ id: first.id, queueNum: null }, session);
  const label = !n ? t.wlOnList : n === 1 ? (satNumOk(held, session) ? t.bookingNumber : t.queueNumber) : n === 2 ? (bikes ? t.bikes2 : t.party2) : (bikes ? t.bikesN : t.partyN)(String(n));
  const num = queueNumbers(held), code = { size: 148, label: `${t.qrLabel} ${shown}`, tone: qrTone(all, !!session.free, session.kind === "saturday" ? { member: false } : null), look: "ticket" as const };
  return (
    <div className={`xpb-face${n ? "" : " wl"}`}>
      {first.ticketKey ? <LiveQr ticketRef={ref} bookingId={first.id} secret={first.ticketKey} at={now} {...code} /> : <Qr payload={ref} {...code} />}
      <div className="xpb-face-t">
        <p className="xpb-face-k">{label}</p>
        {num && <p className={`xpb-face-n${num.length > 4 ? " long" : ""}`}><bdi dir="ltr">{num}</bdi></p>}
      </div>
    </div>
  );
}
