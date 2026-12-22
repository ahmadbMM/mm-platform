"use client";

import { useEffect, useState } from "react";
import Qr from "./Qr";
import { liveTicketCode, ticketWindow, TICKET_STEP_MS } from "@/lib/ticket-code";
import type { QrTone } from "@/lib/qr-paint";

// The ticket's live code (lib/ticket-code.ts; the booking app's _tcdQR, 2026-12-22): drawn first for the moment the page
// was made (at, the server's clock, so the browser's first paint matches the server's), then again whenever the clock
// crosses a 30-second window, while the page is in view. The tile, its moving line and its name stay: only the code
// changes, and the name says the plain ref the desk can type.
export default function LiveQr({ ticketRef, bookingId, secret, at, size, label, tone, look }: {
  ticketRef: string; bookingId: string; secret: string; at: number; size?: number; label: string; tone?: QrTone | null; look?: "plain" | "ticket";
}) {
  const [w, setW] = useState(() => ticketWindow(at));
  useEffect(() => {
    const tick = () => { if (!document.hidden) setW(ticketWindow(Date.now())); };
    tick();
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return <Qr payload={liveTicketCode(ticketRef, bookingId, secret, w * TICKET_STEP_MS)} size={size} label={label} tone={tone} look={look} />;
}
