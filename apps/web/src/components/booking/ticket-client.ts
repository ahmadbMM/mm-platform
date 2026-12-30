"use client";

import type { TicketAsk } from "@/lib/ticket-plus";
import { netCode } from "@/lib/net-words";

// The browser's half of the ticket's enhancements of 2026-12-25: one post to /api/account/ticket, its answer read whatever the
// status ("network" when none came, "offline" when the request never left). "absent" is a database without the function: the part that asked goes away.
export type TicketAnswer<T = Record<string, unknown>> = ({ ok: true } & T) | { ok: false; error: string };
export async function postTicket<T = Record<string, unknown>>(ask: TicketAsk): Promise<TicketAnswer<T>> {
  try {
    const r = await fetch("/api/account/ticket", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(ask) });
    const b = (await r.json().catch(() => null)) as TicketAnswer<T> | null;
    return b && typeof b === "object" && "ok" in b ? b : { ok: false, error: "generic" };
  } catch (e) { return { ok: false, error: netCode(e) }; }
}

/** A time keeps its AM/PM beside it when the line wraps ("10 م", never "م" alone on the next line). */
export const hourKept = (s: string) => s.replace(/(\d) (?=[AP]M\b|[صم](?:\s|$))/g, "$1\u00a0");
