"use client";

import { useEffect } from "react";
import { EM_QUIET, isQuiet, signMark } from "@/components/account/quiet";
import { keepTickets, type KeptTicket } from "@/lib/offline";

// My Bookings' tickets ahead, kept on this phone for a gate with no signal (lib/offline.ts). Each ticket hands over its own
// (KeepTicket, drawn by TicketCard) and the page says it was read (KeepTickets); what is on the page a moment later is what
// is kept, so a booking cancelled or changed here is gone or changed in the copy too, and a page with no ticket ahead keeps
// none. A page whose bookings could not be read draws no KeepTickets, and the last copy stays.
const here = new Map<string, KeptTicket>();
let page: { locale: string; heading: string; at: string } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function soon() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!page) return;
    isQuiet(EM_QUIET); // an account handed over by the booking app is noted first (it drops the last one's copy)
    keepTickets([...here.values()], { who: signMark(), ...page });
  }, 300);
}

export function KeepTicket({ ticket }: { ticket: KeptTicket }) {
  const said = JSON.stringify(ticket);
  useEffect(() => {
    const t = JSON.parse(said) as KeptTicket;
    here.set(t.id, t); soon();
    return () => { here.delete(t.id); soon(); };
  }, [said]);
  return null;
}

/** `at`: when the bookings were read, as the page says a day and a time. */
export default function KeepTickets({ locale, heading, at }: { locale: string; heading: string; at: string }) {
  useEffect(() => {
    page = { locale, heading, at }; soon();
    return () => { page = null; };
  }, [locale, heading, at]);
  return null;
}
