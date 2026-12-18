"use client";

import "./rating.css";
import "./emergency.css";
import "./shirt.css";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import TestimonialAskLoader from "./TestimonialAskLoader";
import { fixGateWords } from "./FixGate.words";
import { shirtWords } from "./Shirt.words";
import ShirtSizes from "./ShirtSizes";
import type { ShirtSize } from "@/lib/shirt";
import { BUSY, BUSY_RETRY_MS, FIX_QUIET, isQuiet, signOut } from "./quiet";
import { fixPageFor, onFixPage } from "@/lib/fix-pages";

// Details an account owes always open as a pop-up the rider cannot skip (the booking app's 3ebaf706, the user 2026-11-10:
// "any details or info requested from an account show it as an unskippable pop up, and when showing an error add a button
// that directs to the missing info"): what staff asked the rider to correct, and what the server asks for itself
// (customer_fix_fields through /api/account/pending-fix). The booking app's check-up asks every one of them, so the
// pop-up is the app's own for an ask a page has no box for (its _fixOldHtml): Account check-up, A few details for your
// account, Add details - the first owed detail's own page of My Account on this site (lib/fix-pages.ts), or, for a password
// an account lacks or a key this site does not know, the booking app signed in (/api/account/app-signin), where the
// check-up opens at once - and Log out, the only other way off. On an owed detail's own page it stays away, so the rider
// can put it right there; the next page asks again. No close, no backdrop, no Escape; the rest of the page is inert while it is up.
// It comes once no other pop-up waits (RatingGateLoader mounts it once no ride waits to be rated); nothing owed is kept
// ten minutes in this tab (quiet.ts), and with nothing owed the one-time ask about an old comment may follow.
// A T-shirt size owed (the ask 'shirt', 2026-12-18: a booked ride asks it, lib/shirt.ts; "force them to add the size it's
// not optional") is asked in the pop-up itself: the six sizes and Save (/api/account/shirt), then the check-up asks again.
const QUIET_MS = 10 * 60_000;

async function check(): Promise<string[] | typeof BUSY | null> {
  if (isQuiet(FIX_QUIET)) return [];
  try {
    const r = await fetch("/api/account/pending-fix", { cache: "no-store", credentials: "same-origin" });
    if (r.status === 429) return BUSY;
    if (!r.ok) return null;
    const b = (await r.json()) as { signedIn?: boolean; owed?: number; asks?: unknown };
    if (!b.signedIn) return [];
    const asks = Array.isArray(b.asks) ? b.asks.filter((k): k is string => typeof k === "string") : [];
    const n = asks.length || Number(b.owed) || 0;
    try { if (!n) sessionStorage.setItem(FIX_QUIET, String(Date.now() + QUIET_MS)); else sessionStorage.removeItem(FIX_QUIET); } catch { /* storage off */ }
    return n && !asks.length ? ["?"] : asks;
  } catch { return null; } // offline: the next page asks again
}

export default function FixGateLoader({ locale }: { locale: string }) {
  const path = usePathname();
  // the answer and the page it was asked on: one asked on an owed detail's own page is not trusted on the next page until
  // that page's own answer comes (bug hunt 2026-12-09: a detail just put right there flashed the gate up again)
  const [got, setGot] = useState<{ at: string; list: string[] } | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true, wait: ReturnType<typeof setTimeout> | undefined;
    check().then((n) => {
      if (!live) return;
      if (n === BUSY) { setGot(null); wait = setTimeout(() => setRetry((k) => k + 1), BUSY_RETRY_MS); }
      else setGot(n === null ? null : { at: path ?? "", list: n });
    });
    return () => { live = false; clearTimeout(wait); };
  }, [path, retry]);
  if (got === null) return null;
  const owed = got.list;
  if (owed.length && got.at !== (path ?? "") && onFixPage(got.at, owed)) return null;
  if (!owed.length) return <TestimonialAskLoader locale={locale} />;
  if (onFixPage(path ?? "", owed)) return null;
  return <FixGate locale={locale} to={fixPageFor(owed)} shirt={owed.includes("shirt")} onSaved={() => {
    try { sessionStorage.removeItem(FIX_QUIET); } catch { /* storage off */ }
    setRetry((k) => k + 1);
  }} />;
}

function FixGate({ locale, to, shirt, onSaved }: { locale: string; to: string | null; shirt: boolean; onSaved: () => void }) {
  const w = fixGateWords(locale);
  const sw = shirtWords(locale);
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
      setErr(b?.error === "refused" ? sw.pick : sw.failed);
    } catch {
      setErr(sw.failed);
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
            <button type="submit" className="rr-send fx-gate-go" disabled={busy} aria-busy={busy}>{sw.save}</button>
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
