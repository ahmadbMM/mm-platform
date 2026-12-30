"use client";

import "./rating.css";
import "./waiver.css";
import "./race-gate.css";
import { useEffect, useRef, useState } from "react";
import { useL } from "@/i18n/TxProvider";
import { DEFE_RACE_CODE, raceRegLink } from "@/lib/tickets";
import { BU_RACE_URL } from "@/lib/rm10k";
import { T100_CODE } from "@/lib/t100";
import type { RaceRegAnswer } from "@/lib/race-reg";
import { signOut } from "./quiet";
import Ltr from "@/components/site/Ltr";
import { netCode, netSay } from "@/lib/net-words";

// "Have you registered for the race?" on a DEFE 5KM Run place, as a pop-up the runner cannot skip (the
// owner, 2026-10-18: "i want it as an unskippable pop up"; the booking app's renderRaceGate): the run -
// what, when and where - then Yes or No. Yes saves and lets the runner through; No saves and shows the
// members' code and the way to Defe's registration page, then Done lets them through for this visit (the
// next visit asks again until Yes). No close, no backdrop, no Escape; signing out is the only other way
// off, and the rest of the page is inert while it is up. The answer goes through /api/account/race-reg. A KAUST Triathlon
// place (2026-11-22) is asked the same in its own words: No shows the race's registration website, with no code.
export type PendingRaceReg = {
  entryId: string;
  /** The answer so far: null before any, or "no" (asked again until Yes). */
  answer: RaceRegAnswer | null;
  name: string; when: string; time: string; venue: string;
  /** Where the race itself is entered (Defe's page, or the KAUST Triathlon's registration website); Defe's when absent. */
  url?: string;
  /** The question's words in the page's language (tickets.text.ts); `code` "" for a race without a discount code. `must`
   *  (the KAUST Triathlon, 2026-11-22: "make sure to force them to register through kaust and pay the triathlon fees from
   *  there"): that registering and paying there is required, said with the link at once; No then keeps the pop-up up (no
   *  Done), Yes alone closes it, and it asks again on every visit until Yes. */
  t: { q: string; sub: string; noNote: string; code: string; link: string; yes: string; no: string; failed: string; must?: string;
    /** The Saudi Arabia T100 race (2026-12-09; lib/t100.ts): the discount code under its label `k`, its note and the way
     *  to T100's registration, said at once before Yes or No; No is then passed with Done for this visit. */
    lead?: { k: string; note: string } };
};
/** yes: answered Yes · later: No, passed with Done for this visit · stale: the place no longer asks (ask again). */
export type RaceRegDone = "yes" | "later" | "stale";

const Ic = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const CAL = "M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z";
const CLOCK = "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z";
const PIN = "M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z";

export default function RaceGate({ onDone, ...w }: PendingRaceReg & { onDone: (r: RaceRegDone) => void }) {
  const tx = useL();
  const box = useRef<HTMLDivElement>(null);
  const [answer, setAnswer] = useState<RaceRegAnswer | null>(w.answer);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  const [out, setOut] = useState(false);
  const id = `rr-${w.entryId}`;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Everything but this pop-up, at every level up to <body>, is made inert: no focus, no clicks.
    const made: Element[] = [];
    for (let n: Element | null = el.closest(".rr-gate"); n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? [])) {
        if (sib !== n && !sib.hasAttribute("inert") && sib.tagName !== "SCRIPT") { sib.setAttribute("inert", ""); made.push(sib); }
      }
    }
    document.documentElement.classList.add("wg-lock");
    el.focus({ preventScroll: true });
    return () => {
      for (const sib of made) sib.removeAttribute("inert");
      document.documentElement.classList.remove("wg-lock");
    };
  }, []);

  async function set(v: RaceRegAnswer) {
    if (busy) return;
    const was = answer;
    setAnswer(v); setFail(""); setBusy(true);
    let said = "network";
    try {
      const r = await fetch("/api/account/race-reg", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ entryId: w.entryId, answer: v }),
      });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (b?.ok) { setBusy(false); if (v === "yes") onDone("yes"); return; }
      // the place no longer asks (cancelled, or not a Defe place any more): ask for the next, if any
      if (b?.error === "refused") return onDone("stale");
      // the account's session has ended: the page drawn again asks with whatever the cookie holds now
      if (b?.error === "signin") return window.location.reload();
    } catch (e) { said = netCode(e); }
    setAnswer(was); setFail(said); setBusy(false);
  }

  const leave = () => { setOut(true); signOut(); };
  const btn = (v: RaceRegAnswer, label: string) => (
    <button type="button" aria-pressed={answer === v} disabled={busy} aria-busy={(busy && answer === v) || undefined} onClick={() => set(v)}>{label}</button>
  );
  const code = w.t.code ? w.t.code.split("{0}") : null;
  // only the addresses the site knows are ever linked: the organiser's page the server named, else Defe's
  const url = raceRegLink(w.url);
  const bu = url === BU_RACE_URL; // the Riyadh Marathon Build Up Race: the race's orange (2026-12-24)
  const lead = w.t.lead;

  return (
    <div className={`rg-gate rr-gate${lead ? " rr-t100" : ""}${bu ? " rr-bu" : ""}`}>
      <div ref={box} className="rg-box rr-box" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-sub`} tabIndex={-1}>
        <h2 id={`${id}-title`} className="rg-title">{w.t.q}</h2>
        <div className="wg-sess">
          <p className="wg-ev"><bdi>{w.name}</bdi></p>
          <p className="wg-ln"><Ic d={CAL} /><span>{w.when}</span></p>
          {w.time && <p className="wg-ln"><Ic d={CLOCK} /><Ltr>{w.time}</Ltr></p>}
          <p className="wg-ln"><Ic d={PIN} /><span>{w.venue}</span></p>
        </div>
        <p id={`${id}-sub`} className="wg-sub">{w.t.sub}</p>
        {w.t.must && (
          <div className="rr-no">
            <p className="rr-note rr-must">{w.t.must}</p>
            <a className="rr-link" href={url} target="_blank" rel="noopener">{w.t.link}</a>
          </div>
        )}
        {lead && (
          <div className="rr-no rr-lead">
            <img className="tk-t1-logo" src="/site/t100-logo.svg" alt="" aria-hidden="true" width={200} height={61} decoding="async" />
            <p className="rr-code">{lead.k} <strong dir="ltr">{T100_CODE}</strong></p>
            <p className="rr-note">{lead.note}</p>
            <a className="rr-link" href={url} target="_blank" rel="noopener">{w.t.link}</a>
          </div>
        )}
        <div className="rr-yn">{btn("yes", w.t.yes)}{btn("no", w.t.no)}</div>
        {answer === "no" && !w.t.must && !lead && (
          <div className="rr-no">
            <p className="rr-note">{w.t.noNote}</p>
            {/* the discount code, bold and left to right in every language (none on the KAUST Triathlon) */}
            {code && <p className="rr-code">{code[0]}<strong dir="ltr">{DEFE_RACE_CODE}</strong>{code[1] ?? ""}</p>}
            <a className="rr-link" href={url} target="_blank" rel="noopener">{w.t.link}</a>
          </div>
        )}
        {fail && <p className="wg-err" role="alert">{netSay(w.t.failed, fail)}</p>}
        {answer === "no" && !w.t.must && <button type="button" className="wg-btn" disabled={busy} onClick={() => onDone("later")}>{tx("Done", "تم")}</button>}
        <button type="button" className="wg-out" onClick={leave} disabled={out || busy}>{tx("Sign out", "تسجيل الخروج")}</button>
      </div>
    </div>
  );
}
