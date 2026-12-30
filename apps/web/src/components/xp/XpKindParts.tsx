"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Ic } from "@/components/experiences/BookIcons";
import { useTabLoop } from "@/components/site/use-dialog-focus";

// The pieces the kinds' own steps of the booking share (the owner's pick XB02-A, 2026-12-01): what a kind's step hands
// the booking steps (XpKindApi), a centred pop-up in the booking's own look (never a bottom sheet), a birth date as
// three pickers (the profile pop-up's own), and a row of labelled facts.

/** What a kind's own step gives the booking steps (components/experiences/BookingFlow.tsx draws it as its second step). */
export type XpKindApi = {
  /** The step's name: its heading and its place in the list of steps. */
  name: string;
  /** The step itself, inside the booking's card. */
  panel: ReactNode;
  /** Every answer is in, so the step has something to continue (XB04-C: only then is its bar fixed on a phone). */
  ready: boolean;
  busy: boolean;
  /** Continue: checks the answers, saves what the account lacked, asks what must be agreed, then calls `go`. */
  next: (go: () => void) => void;
  /** What the booking carries for this kind (the request's `kind`). */
  payload: Record<string, unknown>;
  /** The answers as the review says them: labelled rows. */
  rows: { key: string; label: string; value: ReactNode }[];
  /** The step's own pop-ups, and how the browser's Back closes the open one. */
  pop: ReactNode;
  shut?: () => void;
  /** A question the kind asks last, on the review right before the booking is sent (KAUST Triathlon Transport's gate
   *  access, 2026-12-02), and whether it is answered: until it is, Book rests. */
  last?: ReactNode;
  lastReady?: boolean;
  /** A refusal of the booking that this step words or puts right; true when it took it. `back` returns to the step. */
  refused: (error: string, back: () => void) => boolean;
};

/** A centred pop-up in the booking steps' look (booking-flow.css .bk-backdrop, .bk-pop). Escape and the backdrop close
 *  it when `close` is given; the focus goes to its first control and back where it was, and Tab stays inside it (it
 *  says aria-modal: the steps behind are not to be reached while it is open). */
export function KindPop({ title, close, closeLabel, children, alert = false }: { title: string; close?: () => void; closeLabel?: string; children: ReactNode; alert?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("input, button:not(.bk-x), select, a[href]")?.focus());
    const tab = (e: KeyboardEvent) => {
      const el = box.current;
      if (e.key !== "Tab" || !el) return;
      const all = Array.from(el.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'))
        .filter((x) => !x.hasAttribute("disabled") && x.tabIndex >= 0 && x.getClientRects().length > 0);
      const at = all.indexOf(document.activeElement as HTMLElement);
      if (!all.length) { e.preventDefault(); return; }
      // from the last round to the first (and back), and from anywhere outside the pop-up into it
      if (e.shiftKey ? at <= 0 : at < 0 || at === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
    };
    document.addEventListener("keydown", tab);
    return () => { document.removeEventListener("keydown", tab); try { from?.focus(); } catch { /* gone */ } };
  }, []);
  useTabLoop(box);
  useEffect(() => {
    if (!close) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [close]);
  return (
    <div className="bk-backdrop" onClick={(e) => { if (close && e.target === e.currentTarget) close(); }}>
      <div ref={box} className="bk-pop xpb-kpop" role={alert ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby="xpb-kpop-t">
        <div className="bk-pop-body">
          <div className="bk-pop-head">
            <h2 id="xpb-kpop-t" className="bk-pop-title">{title}</h2>
            {close && <button type="button" className="bk-x" onClick={close} aria-label={closeLabel}><Ic name="close" size={18} /></button>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Labelled facts, one a row (the review's own two rows draw the same). */
export function KindFacts({ rows }: { rows: { key: string; label: string; value: ReactNode }[] }) {
  if (!rows.length) return null;
  return (
    <dl className="xpb-facts xpb-kfacts">
      {rows.map((r) => <div key={r.key} data-row={r.key}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
    </dl>
  );
}
