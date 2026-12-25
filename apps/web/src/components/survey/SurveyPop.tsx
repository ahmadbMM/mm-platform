"use client";

import "@/components/account/rating.css";
import "./survey.css";
import { useEffect, useRef, useState } from "react";
import type { SurveyPopWords } from "./Survey.words";
import { markPopShown, onOtherGate, popShown, releasePage } from "@/lib/pop-once";
import { accentStyle, homeHref, popDue, popKey, readPopMark, tx, type Mark, type SurveyHomeData } from "@/lib/survey";

// The featured survey's pop-up (the user, 2026-12-07: "show a skippable pop up the first time it shows"): centred, once
// per person and survey - per device before sign-in, per account after (this browser's storage, lib/survey.ts popKey,
// together with the account's own count from the database, so another device does not show it again) - with the
// survey's title and line, how long it is, "Start" (to the survey; "Continue" on answers kept half way) and "Not now";
// the close button, Escape and a tap outside close it too. A survey may ask for it once more some days after the
// first time (pop_again_days: twice in all). It is marked shown the moment it shows, and for an account the showing (once
// it has been up four seconds, or answered) and the skip are told to the database (customer_survey_mark pop / skip). It never shows over another pop-up: it waits
// for any already up (a .rg-gate: the collection's, the rating, the waiver ...; an open dialog) and for the
// collection's, which goes first, and gives up for this page when one stays. One pop-up a visit: when the collection's
// was shown on this page load, this one is left, unmarked, for the next visit (lib/pop-once.ts). `when`: where this is drawn - Home, or the
// booked screen for a survey whose pop-up waits for a booking (pop_when after_booking; SurveyBooked.tsx). On Home it also
// tells the database, once a page, that the account saw the card (seen).
// A browser with storage switched off never sees it (it could not be kept to once).
// A gate that comes up after it (they mount after their own loads) takes its place: it closes without a skip told, and is
// back once no gate or dialog is up. One not yet told takes its mark back meanwhile, so a rider who leaves the page from
// the gate (the owed details' link) meets it on the next visit (review 2026-12-25: it was marked shown and never came back).
// `words`: its few words, picked by the server (Survey.words.ts surveyPopWords), so the table of every language stays there.

/** The drawn mark of a survey: a speech bubble with two ticked lines. */
export const SurveyMark = ({ size }: { size: number }) => (
  <svg className="svh-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 8h30a4 4 0 0 1 4 4v19a4 4 0 0 1-4 4H23l-9 7v-7H9a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4Z" /><path d="m13 17 2.5 2.5L20 15" /><path d="M25 17.5h10" /><path d="m13 26 2.5 2.5L20 24" /><path d="M25 26.5h7" />
  </svg>
);

const mark = (survey: number, what: Mark) => {
  void fetch("/api/account/survey", { method: "POST", credentials: "same-origin", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "mark", survey, what }) }).catch(() => { /* a mark is never an error */ });
};
// the collection's pop-up looks every 600 ms and goes first; this one looks a little later
const LOOK_MS = 900, TRIES = 40;
/** Up this long, it has been seen. */
const TELL_MS = 4_000;
/** Whether another pop-up is up: this one never shows over it. */
const othersUp = () => !!document.querySelector(".rg-gate, dialog[open]");

export default function SurveyPop({ locale, data, when = "home", words }: { locale: string; data: SurveyHomeData; when?: "home" | "booked"; words: SurveyPopWords }) {
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(false); // shown, and a gate took its place: it comes back once that is answered
  const told = useRef(false); // the showing counts: told to the database for an account, and never taken back
  const kept = useRef<{ key: string; raw: string | null; n: number } | null>(null); // this browser's mark as it was before
  const { id, who, signedIn, state, popup, popWhen, popAgainDays, popN, popAt } = data;
  const live = state === "new" || state === "partial";
  useEffect(() => {
    if (when === "home" && signedIn && live) mark(id, "seen");
  }, [when, signedIn, live, id]);
  useEffect(() => {
    if (!popup || !live || (popWhen === "after_booking") !== (when === "booked")) return;
    const key = popKey(id, who);
    let n = 0, raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
      const local = readPopMark(raw);
      if (!popDue(local, { popN, popAt }, popAgainDays, Date.now())) return;
      n = Math.max(local.n, popN);
    } catch { return; }
    let tries = 0;
    const t = window.setInterval(() => {
      tries++;
      if (othersUp()) { if (tries > TRIES) window.clearInterval(t); return; }
      window.clearInterval(t);
      if (popShown()) return; // one pop-up a visit: after the collection's, this one waits for the next visit (lib/pop-once.ts)
      try { localStorage.setItem(key, JSON.stringify({ n: n + 1, at: Date.now() })); } catch { return; }
      kept.current = { key, raw, n: n + 1 };
      markPopShown();
      setOpen(true);
    }, LOOK_MS);
    return () => window.clearInterval(t);
  }, [id, who, signedIn, live, popup, popWhen, popAgainDays, popN, popAt, when]);
  useEffect(() => {
    if (!held) return;
    let free = 0; // looks in a row with nothing up: one gate's answer may bring the next some seconds later
    const t = window.setInterval(() => {
      free = othersUp() ? 0 : free + 1;
      if (free < 4) return;
      window.clearInterval(t);
      const k = kept.current;
      if (k && !told.current) try { localStorage.setItem(k.key, JSON.stringify({ n: k.n, at: Date.now() })); } catch { /* storage off since */ }
      setHeld(false);
      setOpen(true);
    }, LOOK_MS);
    return () => window.clearInterval(t);
  }, [held]);
  useEffect(() => {
    if (!open || told.current) return;
    const t = window.setTimeout(() => { told.current = true; if (signedIn) mark(id, "pop"); }, TELL_MS);
    return () => window.clearTimeout(t);
  }, [open, signedIn, id]);
  if (!open) return null;
  const tell = () => { if (told.current) return; told.current = true; if (signedIn) mark(id, "pop"); };
  const skip = () => { tell(); setOpen(false); if (signedIn) mark(id, "skip"); };
  const gave = () => {
    const k = kept.current;
    if (k && !told.current) try { if (k.raw === null) localStorage.removeItem(k.key); else localStorage.setItem(k.key, k.raw); } catch { /* storage off since */ }
    setOpen(false); setHeld(true);
  };
  return <Pop locale={locale} data={data} w={words} onSkip={skip} onStart={tell} onGate={gave} />;
}

function Pop({ locale, data, w, onSkip, onStart, onGate }: { locale: string; data: SurveyHomeData; w: SurveyPopWords; onSkip: () => void; onStart: () => void; onGate: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onSkip), gate = useRef(onGate);
  useEffect(() => { close.current = onSkip; gate.current = onGate; });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // a gate that came up in the same moment goes first: made inert here, it could not be answered
    if (document.querySelectorAll(".rg-gate").length > 1) { gate.current(); return; }
    // a modal pop-up: everything else on the page is inert while it is up, as the other pop-ups' are
    const made: Element[] = [];
    for (let n: Element | null = el.closest(".rg-gate"); n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? [])) {
        if (sib !== n && !sib.hasAttribute("inert") && sib.tagName !== "SCRIPT") { sib.setAttribute("inert", ""); made.push(sib); }
      }
    }
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.documentElement.classList.add("rg-lock");
    el.querySelector<HTMLElement>(".svh-pop-go")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    document.addEventListener("keydown", onKey);
    const own = el.closest(".rg-gate");
    const stop = onOtherGate(own, () => gate.current());
    return () => {
      stop();
      document.removeEventListener("keydown", onKey);
      if (releasePage(own, made)) back?.focus({ preventScroll: true });
    };
  }, []);
  const title = tx(data.pop.title, locale) || tx(data.card.title, locale) || tx(data.title, locale, w.cardTitle);
  return (
    <div className="rg-gate" onClick={(e) => { if (e.target === e.currentTarget) onSkip(); }}>
      <div ref={box} className={`rg-box svh-pop${data.accent ? " svh-ac" : ""}`} style={accentStyle(data.accent)} role="dialog" aria-modal="true" aria-labelledby="svh-pop-h" aria-describedby="svh-pop-s" tabIndex={-1} data-survey-pop="">
        <button type="button" className="svh-x" aria-label={w.close} onClick={onSkip}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <span className="svh-pop-pic"><SurveyMark size={44} /></span>
        <h2 id="svh-pop-h" className="rg-title" dir="auto">{title}</h2>
        <p id="svh-pop-s" className="svh-pop-p" dir="auto">{tx(data.pop.text, locale, w.popText)}</p>
        <p className="svh-pop-m">{w.meta.replace("{0}", String(data.n)).replace("{1}", String(data.min))}</p>
        <div className="svh-pop-acts">
          <a className="rr-send fx-gate-go svh-pop-go" href={homeHref(data)} onClick={onStart}>{data.state === "partial" ? w.cont : w.start}</a>
          <button type="button" className="rg-out" onClick={onSkip}>{w.later}</button>
        </div>
      </div>
    </div>
  );
}
