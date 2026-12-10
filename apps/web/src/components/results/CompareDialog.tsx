"use client";

import { useEffect, useId, useRef } from "react";
import "@/components/account/rating.css";
import { clockText, compareRows, contestName, type CompareLine, type RaceContest, type RaceRow } from "@/lib/results";
import { CrossIcon } from "./RaceBits";
import { legName, type ResultsWords } from "./Results.text";
import type { RrWords } from "./ResultsRework.words";

// Two finishers compared (the Results rework, 2026-12-10, the owner's pick: "side by side bars in addition to the gap"; the
// booking app's rider-results.js): a centred pop-up with the two names and, for the finish and then every leg either
// has, both times as bars side by side and the gap between them. The faster one reads as the better: its bar is the
// full one (the slower one's is shorter by as much as it was slower: "A longer bar is faster"), its time is marked
// Faster, and the slower side carries the gap ("+1:24"). A leg only one of them has shows for that one alone. Times stay
// left to right in an Arabic page; the bars grow from the page's own start.
type Props = { a: RaceRow; b: RaceRow; contests: Map<string, RaceContest>; w: ResultsWords; rw: RrWords; locale: string; onClose: () => void };

export default function CompareDialog({ a, b, contests, w, rw, locale, onClose }: Props) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // a modal pop-up: everything else on the page is inert while it is up, as the site's other pop-ups are
    const made: Element[] = [];
    for (let n: Element | null = el.closest(".rg-gate"); n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? [])) {
        if (sib !== n && !sib.hasAttribute("inert") && sib.tagName !== "SCRIPT") { sib.setAttribute("inert", ""); made.push(sib); }
      }
    }
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.documentElement.classList.add("rg-lock");
    el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      for (const sib of made) sib.removeAttribute("inert");
      document.documentElement.classList.remove("rg-lock");
      back?.focus({ preventScroll: true });
    };
  }, []);

  const c = compareRows(a, b);
  const who = (r: RaceRow, side: "a" | "b") => {
    const ct = contests.get(r.k);
    return (
      <div className={`rs-cmp-who rs-cmp-${side}`}>
        <span className="rs-cmp-sw" aria-hidden="true" />
        <strong><bdi>{r.n}</bdi></strong>
        {ct && <span className="rs-cmp-ct"><bdi>{contestName(ct, locale)}</bdi></span>}
      </div>
    );
  };
  const side = (l: CompareLine, s: "a" | "b") => {
    const x = l[s], width = s === "a" ? l.wa : l.wb;
    const fast = l.faster === s, slow = l.faster !== null && !fast;
    return (
      <div className={`rs-cmp-side rs-cmp-${s}${fast ? " fast" : ""}`}>
        <span className="rs-cmp-bar" aria-hidden="true">{x && <i style={{ inlineSize: `${(width * 100).toFixed(1)}%` }} />}</span>
        <span className="rs-cmp-val">
          <bdi className="rs-time" dir="ltr">{x ? x.time : "—"}</bdi>
          {fast && <em className="rs-best">{rw.faster}</em>}
          {slow && l.gap !== null && <bdi className="rs-down" dir="ltr">+{clockText(l.gap)}</bdi>}
        </span>
      </div>
    );
  };
  const line = (l: CompareLine, name: string) => (
    <li key={l.k} className="rs-cmp-leg">
      <span className="rs-cmp-k">{name}</span>
      {side(l, "a")}
      {side(l, "b")}
    </li>
  );
  return (
    <div className="rg-gate" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="rg-box rs-cmp-box" role="dialog" aria-modal="true" aria-labelledby={`${id}h`} tabIndex={-1}>
        <div className="rs-cmp-top">
          <h2 id={`${id}h`}>{rw.compare}</h2>
          <button type="button" className="rs-cmp-x" aria-label={w.close} onClick={onClose}><CrossIcon size={18} /></button>
        </div>
        <div className="rs-cmp-head">{who(a, "a")}{who(b, "b")}</div>
        {c.total.gap !== null && (
          <p className="rs-cmp-gap">{rw.gap} <bdi className="rs-time" dir="ltr">{c.total.gap ? `+${clockText(c.total.gap)}` : clockText(0)}</bdi></p>
        )}
        <ul className="rs-cmp-legs">
          {line(c.total, w.finish)}
          {c.legs.map((l) => line(l, legName(l.k, w)))}
        </ul>
        <p className="rs-cmp-note">{rw.barNote}</p>
        <button type="button" className="rs-claim rs-cmp-close" onClick={onClose}>{w.close}</button>
      </div>
    </div>
  );
}
