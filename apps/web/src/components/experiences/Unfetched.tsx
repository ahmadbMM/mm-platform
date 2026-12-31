"use client";

import { useL, useLocalize } from "@/i18n/TxProvider";
import { T } from "./Booking.text";
import { netSay } from "@/lib/net-words";

// While a piece of the booking steps is fetched, and when it could not be (BookingFlow.tsx, components/xp/XpRunner.tsx).

/** On its way: the steps' own spinner. */
export const Waiting = () => <p className="bk-wait" role="status"><span className="mm-ring" aria-hidden="true" /></p>;

/** The steps cannot go on without it: said, with the page once more (its address names the date). */
export function Unfetched() {
  const t = useLocalize(T), tx = useL();
  return (
    <div className="bk-wait"><p className="bk-err" role="alert">{netSay(t.err.generic)}</p>
      <button type="button" className="bk-btn" onClick={() => window.location.reload()}>{tx("Try again", "إعادة المحاولة")}</button></div>
  );
}
