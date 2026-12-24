import { useEffect, type RefObject } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** A modal dialog (aria-modal) keeps the keyboard inside it while `open`: `first` - else its first
 *  control - takes the focus when it opens, Tab and Shift+Tab go round its own controls, and when it
 *  closes (Escape, a tap outside, its close button) the focus goes back to `back` - else to what had
 *  it before - so the visitor carries on where they were. */
export function useDialogFocus(box: RefObject<HTMLElement | null>, open: boolean, opts: { first?: RefObject<HTMLElement | null>; back?: RefObject<HTMLElement | null> } = {}) {
  const { first, back } = opts;
  useEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const to = back?.current ?? (document.activeElement as HTMLElement | null); // where the focus goes back to
    (first?.current ?? el.querySelector<HTMLElement>(FOCUSABLE))?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      // a pop-up opened on top of this one (the country search, drawn on the page's body) keeps its own keyboard
      const over = document.activeElement?.closest('[aria-modal="true"]');
      if (over && !el.contains(over) && !over.contains(el)) return;
      const all = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.getClientRects().length > 0);
      if (!all.length) { e.preventDefault(); return; }
      const at = document.activeElement, a = all[0], z = all[all.length - 1];
      if (e.shiftKey ? at === a || !el.contains(at) : at === z || !el.contains(at)) {
        e.preventDefault();
        (e.shiftKey ? z : a).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (to && to.isConnected) to.focus({ preventScroll: true });
    };
  }, [box, open, first, back]);
}

/** The Tab loop alone, for a pop-up that moves the focus in and back itself (the booking steps' pop-ups): Tab and
 *  Shift+Tab go round the box's own controls and never out to the page under the backdrop. Keys pressed outside the box
 *  (a pop-up of its own above it, as the country search) are left alone. */
export function useTabLoop(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const all = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.getClientRects().length > 0);
      if (!all.length) { e.preventDefault(); return; }
      const at = document.activeElement;
      if (at === (e.shiftKey ? all[0] : all[all.length - 1]) || at === el) {
        e.preventDefault();
        (e.shiftKey ? all[all.length - 1] : all[0]).focus();
      }
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, [box]);
}
