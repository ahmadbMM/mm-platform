"use client";

import type { MouseEvent, ReactNode } from "react";
import { movePass } from "@/lib/moves";

// The box of a later booking's row (TicketFold.tsx). It is the browser's own <details>: opened with a tap, Enter or Space,
// and shut again, with no script. With one, in a browser that can and for a visitor who has not asked for less motion, the
// row grows into its ticket and the ticket goes back into its row (lib/moves.ts) in place of a hard cut.

export default function TicketFoldBox({ sessionId, open, children }: { sessionId: string; open: boolean; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLDetailsElement>) => {
    const row = (e.target as HTMLElement).closest("summary");
    // only the row's own tap: a Details row inside the ticket opens by itself
    if (e.defaultPrevented || !row || row.parentElement !== e.currentTarget) return;
    if (movePass(e.currentTarget)) e.preventDefault();
  };
  return <details className="xpt-fold" data-session={sessionId} open={open} onClick={onClick}>{children}</details>;
}
