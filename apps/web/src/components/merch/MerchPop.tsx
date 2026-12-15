"use client";

import "@/components/account/rating.css";
import "./merch.css";
import { useEffect, useRef, useState } from "react";
import { merchWords } from "./Merch.words";
import { markPopShown, popShown } from "@/lib/pop-once";
import { MERCH_ART, MERCH_PATH, NO_LOOK, POP_QUIET_COOKIE, accentStyle, lookText, popKey, type MerchLook } from "@/lib/merch";

// The MMC x KAUST pop-up on Home (the owner, 2026-12-02): centred, once per person - per device before sign-in, per
// account after (this browser's storage, lib/merch.ts popKey) - with the collection's picture, its line, "Shop the
// collection" (to /merch) and "Not now"; Escape and a tap outside close it too. It is marked shown the moment it shows.
// It waits for any other pop-up already up (a .rg-gate: the rating, the waiver ...) and gives up when one stays; a
// browser with storage switched off never sees it (it could not be kept to once). A browser test that is not about it
// carries the cookie POP_QUIET_COOKIE (e2e/site/xp-state.ts).
const SHOWN = "1";

export default function MerchPop({ locale, who, look = NO_LOOK }: { locale: string; who: string | null; look?: MerchLook }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = popKey(who);
    try {
      if (localStorage.getItem(key) === SHOWN) return;
      if (document.cookie.split(/;\s*/).includes(`${POP_QUIET_COOKIE}=${SHOWN}`)) return;
    } catch { return; }
    let tries = 0;
    const t = window.setInterval(() => {
      tries++;
      if (document.querySelector(".rg-gate")) { if (tries > 20) window.clearInterval(t); return; }
      window.clearInterval(t);
      if (popShown()) return; // one pop-up a visit: a survey's was shown on this load (lib/pop-once.ts)
      try { localStorage.setItem(key, SHOWN); } catch { return; }
      markPopShown();
      setOpen(true);
    }, 600);
    return () => window.clearInterval(t);
  }, [who]);
  if (!open) return null;
  return <Pop locale={locale} look={look} onClose={() => setOpen(false)} />;
}

function Pop({ locale, look, onClose }: { locale: string; look: MerchLook; onClose: () => void }) {
  const w = merchWords(locale);
  const title = lookText(look.text.popup_title, locale);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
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
    return () => {
      document.removeEventListener("keydown", onKey);
      for (const sib of made) sib.removeAttribute("inert");
      document.documentElement.classList.remove("rg-lock");
      back?.focus({ preventScroll: true });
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
