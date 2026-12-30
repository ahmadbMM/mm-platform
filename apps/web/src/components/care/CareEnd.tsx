"use client";

import { useTxLocale } from "@/i18n/TxProvider";
import { careWaHref } from "@/lib/care";
import { careWords } from "./Care.words";

// The end of a rating (Care, 2026-12-03; lib/care.ts): after a low score "Thank you." and one main button, Message us on
// WhatsApp (the owner, 2026-12-25: no promise of a message; the booking app's A04), whose message is typed for the rider
// and sent only by them (`tell`, lib/care.ts careWaHref), and under it, when "Bike problem" was ticked, Tell us what
// happened, the safety form with this ride filled in (the owner's pick, 2026-12-30); else the thank-you itself when there is one; the
// Google review line while staff have set the link (A06: the same for every score, no reward); and Done. Used by
// RatingGate (the pop-up) and RateRide (a card); the feedback page (FeedbackForm) ends the same way.
type Props = {
  /** A low rating. */
  low?: boolean;
  /** What the WhatsApp message says after a low rating, a line each: never the rider's name nor what they typed. */
  tell?: string[];
  /** After a low rating with "Bike problem" ticked: the booking app's safety form for this ride (api/account/rate). */
  safety?: string | null;
  /** The thank-you to show when it is not low; none, no line. */
  text?: string;
  google?: string | null;
  onDone?: () => void;
};

export default function CareEnd({ low = false, tell, safety, text, google, onDone }: Props) {
  const w = careWords(useTxLocale());
  const say = low ? w.lowThanks : text;
  return (
    <div className="ce">
      {say && <p className={`rr-thanks${low ? " ce-low" : ""}`} role="status">{say}</p>}
      {low && <a className="rr-send ce-wa" href={careWaHref(tell ?? [])} target="_blank" rel="noopener noreferrer">{w.waBtn}</a>}
      {low && safety && <a className="rr-send ce-wa ce-sfy" href={safety}>{w.sfyBtn}</a>}
      {google && (
        <a className="ce-google" href={google} target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2.8l2.75 5.6 6.15.9-4.45 4.33 1.05 6.12L12 16.86l-5.5 2.9 1.05-6.13L3.1 9.3l6.15-.9z" fill="currentColor" /></svg>
          <span>{w.google}</span>
        </a>
      )}
      {onDone && <button type="button" className={low ? "rg-out ce-done" : "rr-send ce-done"} onClick={onDone}>{w.done}</button>}
    </div>
  );
}
