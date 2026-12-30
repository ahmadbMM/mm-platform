"use client";

import "@/components/account/pop-styles";
import "@/components/testimonials/testimonials.css";
import "./testimonial-ask.css";
import { useEffect, useRef, useState } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { T } from "@/components/testimonials/Testimonials.text";
import { ConsentTick, NameChoice, firstChoice } from "@/components/testimonials/TestimonialFields";
import type { TmMine, TmNameMode } from "@/lib/testimonials";
import { tmAskWords } from "./TestimonialAsk.words";
import { netCode, netSay } from "@/lib/net-words";

// The one-time ask about an old comment, the pop-up itself (TestimonialAskLoader.tsx says when it comes): in a file of
// its own so its code, words and styles are fetched only when it must show (full review 2026-12-24).
export type Ask = { who: string; entry: string; body: string; meta: string; mine: TmMine };
export type TestimonialAskProps = { ask: Ask; onDone: (ended: boolean) => void };

export default function TestimonialAsk({ ask, onDone }: TestimonialAskProps) {
  const t = useLocalize(T);
  const w = tmAskWords(useTxLocale());
  const box = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<TmNameMode>(() => firstChoice(ask.mine.names));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"" | "yes" | "no">(""); // which of the two answers is on its way
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const later = useRef(0);
  useEffect(() => () => window.clearTimeout(later.current), []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // a modal pop-up: everything else on the page is made inert while it is up, as the rating's is
    const made: Element[] = [];
    for (let n: Element | null = el.closest(".rg-gate"); n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? [])) {
        if (sib !== n && !sib.hasAttribute("inert") && sib.tagName !== "SCRIPT") { sib.setAttribute("inert", ""); made.push(sib); }
      }
    }
    document.documentElement.classList.add("rg-lock");
    el.focus({ preventScroll: true });
    return () => { for (const sib of made) sib.removeAttribute("inert"); document.documentElement.classList.remove("rg-lock"); };
  }, []);

  async function answer(yes: boolean) {
    if (busy || sent) return;
    if (yes && !consent) { setErr("consent"); return; }
    setBusy(yes ? "yes" : "no");
    setErr(null);
    let b: { ok?: boolean; error?: string } | null = null, lost = "generic";
    try {
      const r = await fetch("/api/account/testimonial-ask", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ entry: ask.entry, yes, nameMode: mode, consent: yes && consent }),
      });
      b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    } catch (e) { b = null; lost = netCode(e); }
    setBusy("");
    if (b?.ok) {
      if (!yes) { onDone(true); return; }
      setSent(true);
      later.current = window.setTimeout(() => onDone(true), 1600);
      return;
    }
    if (!yes && (!b || b.error === "signin" || b.error === "generic")) { onDone(false); return; } // asked again another day
    setErr(b?.error === "name" || b?.error === "consent" || b?.error === "signin" ? b.error : lost);
  }

  const edit = <V,>(set: (v: V) => void) => (v: V) => { set(v); if (err) setErr(null); };
  return (
    <div className="rg-gate">
      <div ref={box} className="rg-box tm-old" role="dialog" aria-modal="true" aria-labelledby="tm-old-h" tabIndex={-1}>
        <h2 id="tm-old-h" className="rg-title">{w.askT}</h2>
        {ask.meta && <p className="rg-meta"><bdi>{ask.meta}</bdi></p>}
        <blockquote className="tm-old-q" dir="auto">{ask.body}</blockquote>
        {sent ? <p className="rr-thanks" role="status">{t.sent}</p> : (
          <div className="tm-ask">
            <NameChoice mine={ask.mine} value={mode} onChange={edit(setMode)} w={t} disabled={!!busy} />
            <ConsentTick checked={consent} onChange={edit(setConsent)} w={t} disabled={!!busy} invalid={err === "consent"} />
            {err && <p className="ac-err" role="alert">{t.errors[err] ?? netSay(t.errors.generic, err)}</p>}
            <button type="button" className="rr-send" disabled={!!busy} aria-busy={busy === "yes" || undefined} onClick={() => answer(true)}>{w.askYes}</button>
            <button type="button" className="rg-fin-done" disabled={!!busy} aria-busy={busy === "no" || undefined} onClick={() => answer(false)}>{w.askNo}</button>
          </div>
        )}
      </div>
    </div>
  );
}
