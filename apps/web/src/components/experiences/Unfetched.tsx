"use client";

import { useL, useLocalize } from "@/i18n/TxProvider";
import { T } from "./Booking.text";

// While a piece of the booking steps is fetched, and when it could not be (BookingFlow.tsx, components/xp/XpRunner.tsx).

/** On its way: the steps' own spinner. */
export const Waiting = () => <p className="bk-wait" role="status"><span className="bk-spin" aria-hidden="true" /></p>;

/** The steps cannot go on without it: said, with the page once more (its address names the date). */
export function Unfetched() {
  const t = useLocalize(T), tx = useL();
  return (
    <div className="bk-wait"><p className="bk-err" role="alert">{t.err.offline}</p>
      <button type="button" className="bk-btn" onClick={() => window.location.reload()}>{tx("Try again", "إعادة المحاولة")}</button></div>
  );
}
