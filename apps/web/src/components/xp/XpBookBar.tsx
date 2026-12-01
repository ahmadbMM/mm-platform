"use client";

import "./xp-book.css";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { keyboardUp } from "@/lib/booking-xp";

// The booking's one bar (the owner's pick XB04-C, 2026-12-01): Back and the step's button, with the running total
// between them. On a phone it is fixed to the bottom of the screen ONLY while the step has something to continue
// (`fix`: the riders once every answer is in, and the Review), above the phone's own bottom edge (the safe area), and it
// steps aside while the keyboard is up, so it never covers the box being typed in. Whenever it is fixed, a gap of its
// own height stands where it would have sat in the page, so nothing - the waiver's tick least of all - is ever under
// it, and a box that takes the focus scrolls clear of it. From 900 px it is never fixed: the summary beside the steps
// stays in view there (booking-flow.css .bk-side). With nothing to continue it is a plain row in the page.

const FIELD = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"]';

// Whether the phone's keyboard is up (staging's useKeyboardUp, 2026-11-18): iOS shrinks only the visual viewport when
// the keyboard opens, so the gap between the two viewports says it; a text box must hold the focus too, as a pinch zoom
// shrinks the visual viewport as well.
function read(): boolean {
  if (typeof window === "undefined") return false;
  const vv = window.visualViewport;
  const el = document.activeElement;
  return keyboardUp(window.innerHeight, vv ? vv.height : window.innerHeight, !!el && el instanceof HTMLElement && el.matches(FIELD));
}
function subscribe(cb: () => void) {
  const vv = window.visualViewport;
  vv?.addEventListener("resize", cb);
  document.addEventListener("focusin", cb);
  document.addEventListener("focusout", cb);
  return () => {
    vv?.removeEventListener("resize", cb);
    document.removeEventListener("focusin", cb);
    document.removeEventListener("focusout", cb);
  };
}
export function useKeyboardUp(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}

/** Below this width the bar may be fixed (the summary beside the steps starts here: booking-flow.css). */
const PHONE = "(max-width: 899px)";

export default function XpBookBar({ fix, children }: { fix: boolean; children: ReactNode }) {
  const kb = useKeyboardUp();
  const bar = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = bar.current;
    if (!el || !fix) return;
    // hidden for the keyboard it measures nothing: the gap keeps the height it had
    const measure = () => { if (el.offsetHeight) setH(el.offsetHeight); };
    measure();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [fix]);
  // a box that takes the focus, or an error brought into view, stops above the bar
  useEffect(() => {
    if (!fix || !h || !window.matchMedia(PHONE).matches) return;
    const root = document.documentElement;
    const before = root.style.scrollPaddingBottom;
    root.style.scrollPaddingBottom = `${h + 12}px`;
    return () => { root.style.scrollPaddingBottom = before; };
  }, [fix, h]);
  return (
    <>
      <div ref={bar} className={`xpb-bar${fix ? " fix" : ""}${fix && kb ? " kb" : ""}`}>{children}</div>
      {fix && <div className="xpb-bar-gap" style={{ height: h }} aria-hidden="true" />}
    </>
  );
}
