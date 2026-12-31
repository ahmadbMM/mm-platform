"use client";

import "@/components/account/pop-styles";
import "@/components/account/form-styles";
import { useEffect, useRef, useState } from "react";
import { useL } from "@/i18n/TxProvider";
import { fixGateWords } from "./FixGate.words";
import { shirtWords } from "./Shirt.words";
import ShirtSizes from "./ShirtSizes";
import type { ShirtSize } from "@/lib/shirt";
import { signOut } from "./quiet";
import { netSay } from "@/lib/net-words";

// The pop-up for details an account owes (FixGateLoader.tsx says when it comes and why): in a file of its own so its
// code, words and styles are fetched only when it must show (full review 2026-12-24).
export type FixGateProps = { locale: string; to: string | null; shirt: boolean; onSaved: () => void };

export default function FixGate({ locale, to, shirt, onSaved }: FixGateProps) {
  const w = fixGateWords(locale);
  const sw = shirtWords(locale);
  const tx = useL();
  const box = useRef<HTMLDivElement>(null);
  const [out, setOut] = useState(false);
  const [size, setSize] = useState<ShirtSize | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function saveShirt(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!size) return setErr(sw.pick);
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/account/shirt", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ size }) });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (b?.ok) { onSaved(); return; }
      if (b?.error === "signin") { window.location.reload(); return; }
      setErr(b?.error === "refused" ? sw.pick : b?.error === "busy" ? tx("Too many tries. Please wait a few minutes and try again.", "محاولات كثيرة. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.") : sw.failed);
    } catch (e) {
      setErr(netSay(sw.failed, e));
    }
    setBusy(false);
  }
  useEffect(() => {
    const el = box.current;
    if (!el) return;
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
  return (
    <div className="rg-gate">
      <div ref={box} className="rg-box fx-gate" role="dialog" aria-modal="true" aria-labelledby="fx-gate-h" tabIndex={-1}>
        <p className="rg-kicker">
          <span className="rg-flag" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5.4 21V3.8M5.4 4.4h11.8l-2.4 4 2.4 4H5.4" /></svg>
          </span>
          {w.kicker}
        </p>
        {shirt ? (
          <form className="sh-gate-form" onSubmit={saveShirt} noValidate>
            <h2 id="fx-gate-h" className="rg-title">{sw.ask}</h2>
            <p className="sh-why">{sw.gateText}</p>
            <ShirtSizes value={size} labelledBy="fx-gate-h" disabled={busy} bad={!!err && !size} onPick={(s) => { setSize(s); setErr(""); }} />
            {err && <p className="eg-err" role="alert">{err}</p>}
            <button type="submit" className="rr-send fx-gate-go" disabled={busy} aria-busy={busy || undefined}>{sw.save}</button>
          </form>
        ) : (
          <>
            <h2 id="fx-gate-h" className="rg-title">{w.title}</h2>
            <a className="rr-send fx-gate-go" href={to ?? `/api/account/app-signin?lang=${encodeURIComponent(locale)}`}>{w.add}</a>
          </>
        )}
        <button type="button" className="rg-out" onClick={() => { setOut(true); signOut(); }} disabled={out}>{w.logOut}</button>
      </div>
    </div>
  );
}
