"use client";

import { useEffect } from "react";
import { EM_QUIET, isQuiet, signMark } from "@/components/account/quiet";
import { keepTickets, type KeptTicket } from "@/lib/offline";

// My Bookings' tickets ahead, kept on this phone for a gate with no signal (lib/offline.ts). Each ticket hands over its own
// (KeepTicket, drawn by TicketCard) and the page says it was read (KeepTickets); what is on the page a moment later is what
// is kept, so a booking cancelled or changed here is gone or changed in the copy too, and a page with no ticket ahead keeps
// none. A page whose bookings could not be read draws no KeepTickets, and the last copy stays.
const here = new Map<string, KeptTicket>();
let page: { locale: string; heading: string; at: string; read: number } | null = null;
// The sign-in each reading of the bookings first came under. Back can draw one again from the router's memory after another
// account signed in from another tab: it is the last account's, and is not kept for this one.
const under = new Map<number, string>();
let timer: ReturnType<typeof setTimeout> | undefined;

function soon() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!page) return;
    const { read, ...of } = page, who = signMark();
    if (under.get(read) === who) keepTickets([...here.values()], { who, ...of });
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

/** `read`: when the bookings were read; `at`: the same as the page says a day and a time. */
export default function KeepTickets({ locale, heading, at, read }: { locale: string; heading: string; at: string; read: number }) {
  useEffect(() => {
    isQuiet(EM_QUIET); // an account handed over by the booking app is noted first (it drops the last one's copy)
    if (!under.has(read)) under.set(read, signMark());
    page = { locale, heading, at, read }; soon();
    return () => { page = null; };
  }, [locale, heading, at, read]);
  return null;
}
