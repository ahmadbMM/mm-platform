"use client";

import "@/components/account/rating.css";
import "./merch.css";
import { useEffect, useRef, useState } from "react";
import type { MerchPopWords } from "./Merch.words";
import { markPopShown, onOtherGate, popShown, releasePage } from "@/lib/pop-once";
import { everBooked } from "@/components/account/pending-any";
import { MERCH_ART, MERCH_PATH, NO_LOOK, POP_QUIET_COOKIE, accentStyle, lookText, popKey, type MerchLook } from "@/lib/merch";

// The MMC x KAUST pop-up on Home (the owner, 2026-12-02): centred, once per person (this browser's storage,
// lib/merch.ts popKey), never to a visitor who is signed out nor before the rider's first booking (2026-12-27: a new rider
// met it before a ride; the card on the page is there for everyone) - with the collection's picture, its line, "Shop the
// collection" (to /merch) and "Not now"; Escape and a tap outside close it too. It is marked shown the moment it shows.
// It waits for any other pop-up already up (a .rg-gate: the rating, the waiver ...) and gives up when one stays; a
// browser with storage switched off never sees it (it could not be kept to once). A browser test that is not about it
// carries the cookie POP_QUIET_COOKIE (e2e/site/xp-state.ts). A gate that comes up after it (they mount after their own
// loads) takes its place: it closes, unmarked, and shows on the next visit (lib/pop-once.ts).
// `words`: its few words, picked by the server (Merch.words.ts merchPopWords), so the table of every language stays there.
const SHOWN = "1";

export default function MerchPop({ locale, who, look = NO_LOOK, words }: { locale: string; who: string | null; look?: MerchLook; words: MerchPopWords }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!who) return;
    const key = popKey(who);
    try {
      // the second key: shown on this device while signed out, as it was until 2026-12-27
      if (localStorage.getItem(key) === SHOWN || localStorage.getItem(popKey(null)) === SHOWN) return;
      if (document.cookie.split(/;\s*/).includes(`${POP_QUIET_COOKIE}=${SHOWN}`)) return;
    } catch { return; }
    let tries = 0, live = true, t: number | undefined;
    const watch = () => { t = window.setInterval(() => {
      tries++;
      if (document.querySelector(".rg-gate")) { if (tries > 20) window.clearInterval(t); return; }
      window.clearInterval(t);
      if (popShown()) return; // one pop-up a visit: a survey's was shown on this load (lib/pop-once.ts)
      try { localStorage.setItem(key, SHOWN); } catch { return; }
      markPopShown();
      setOpen(true);
    }, 600); };
    void everBooked().then((yes) => { if (yes && live) watch(); });
    return () => { live = false; window.clearInterval(t); };
  }, [who]);
  if (!open) return null;
  const giveWay = () => { try { localStorage.removeItem(popKey(who)); } catch { /* it stays marked */ } setOpen(false); };
  return <Pop locale={locale} look={look} w={words} onClose={() => setOpen(false)} onGate={giveWay} />;
}

function Pop({ locale, look, w, onClose, onGate }: { locale: string; look: MerchLook; w: MerchPopWords; onClose: () => void; onGate: () => void }) {
  const title = lookText(look.text.popup_title, locale);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose), gate = useRef(onGate);
  useEffect(() => { close.current = onClose; gate.current = onGate; });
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
    el.querySelector<HTMLElement>(".mch-pop-go")?.focus({ preventScroll: true });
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
  return (
    <div className="rg-gate" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={`rg-box mch-pop mch-pop-box${look.accent ? " mch-ac" : ""}`} style={accentStyle(look.accent)} role="dialog" aria-modal="true" aria-labelledby="mch-pop-h" aria-describedby="mch-pop-s" tabIndex={-1}>
        <img className="mch-pop-art" src={MERCH_ART} alt="" width={823} height={600} />
        <button type="button" className="mch-x" aria-label={w.close} onClick={onClose}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <div className="mch-pop-in">
          <p className="rg-kicker">{lookText(look.text.badge, locale) ?? w.hmKicker}</p>
          <h2 id="mch-pop-h" className="rg-title">{title ? <bdi>{title}</bdi> : <bdi dir="ltr">MMC x KAUST</bdi>}</h2>
          <p id="mch-pop-s">{lookText(look.text.popup_text, locale) ?? w.hmText}</p>
          <div className="mch-pop-acts">
            <a className="rr-send mch-pop-go fx-gate-go" href={MERCH_PATH}>{w.hmGo}</a>
            <button type="button" className="rg-out" onClick={onClose}>{w.notNow}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
