"use client";

import { useId, useRef, type ReactNode } from "react";
import { CloseIcon } from "@/components/site/Icons";

// Directions to a meeting point, as the ticket gives them (components/booking/TicketParts.tsx TicketDir): a link to the
// place in Google Maps, which a phone opens in its maps app; on an iPhone or iPad, where Apple Maps is the phone's own,
// a tap offers Apple Maps or Google Maps first, in a small centred pop-up (a native dialog: Escape and a tap outside
// close it, and it is never a sheet at the screen's foot). Written here and not shared with the ticket: the ticket's
// own control carries the ticket's button and dialog styles, which a kind's page does not load.

/** An iPhone or iPad (an iPad says Macintosh, with a touch screen). */
const appleTouch = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export default function XpKindDir({ href, apple, words, children }: {
  /** The place in Google Maps (or the date's own map link). */
  href: string;
  /** The same place in Apple Maps; absent when only one link is known, and then no choice is offered. */
  apple?: string | null;
  words: { title: string; apple: string; google: string; close: string };
  children: ReactNode;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const id = useId();
  // closed a tick after a link is followed: a link taken out of the page inside its own click goes nowhere
  const picked = () => setTimeout(() => dlg.current?.close(), 0);
  return (
    <>
      <a className="xpk-btn2 xpk-dir" href={href} target="_blank" rel="noopener"
        onClick={(e) => { if (!apple || !dlg.current || !appleTouch()) return; e.preventDefault(); dlg.current.showModal(); }}>{children}</a>
      {apple && (
        <dialog ref={dlg} className="xpk-dlg" aria-labelledby={`${id}-t`} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
          <div className="xpk-dlg-in">
            <h2 id={`${id}-t`} className="xpk-dlg-t">{words.title}</h2>
            <button type="button" className="xpk-dlg-x" aria-label={words.close} onClick={() => dlg.current?.close()}><CloseIcon size={18} /></button>
            <div className="xpk-dlg-acts">
              <a className="xpk-btn2" href={apple} target="_blank" rel="noopener" onClick={picked}>{words.apple}</a>
              <a className="xpk-btn2" href={href} target="_blank" rel="noopener" onClick={picked}>{words.google}</a>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
