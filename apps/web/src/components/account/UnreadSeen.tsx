"use client";

import { useEffect } from "react";
import { clubSeen, unreadSaid } from "./pending-any";

// Tells the header's dot (./pending-any.ts) what this page was told of the account's unread updates; it draws nothing.
// My Account hands on the count it read, `n`, and the Community's part of it, `comm`; where that read failed the page
// leaves this out, and the dot stays as it was. The Club gives no count: opening it marks the Community's part read.
// `at` is the server's time as the page was drawn: Back brings a page again as it was then, and what it says is older
// than what the header has heard since.
export default function UnreadSeen({ at, n, comm = 0 }: { at: number; n?: number; comm?: number }) {
  useEffect(() => { if (n === undefined) clubSeen(at); else unreadSaid(n, comm, at); }, [at, n, comm]);
  return null;
}
