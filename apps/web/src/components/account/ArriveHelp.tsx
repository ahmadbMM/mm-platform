"use client";

import "./arrive-help.css";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { onBackdrop } from "@/lib/backdrop";
import { helpShown, readHelp, type ArriveHelp as Help, type HelpKind } from "@/lib/arrive-help";
import { FORGOT_WA } from "@/lib/signup";
import { postAcc } from "./AccForm";
import AccIcon from "./AccIcon";
import type { ArriveWords } from "./ArriveHelp.words";
import { netSay } from "@/lib/net-words";

// Help when I arrive, on My Account > Riding (card 64, the owner, 2026-12-25; lib/arrive-help.ts): a row that opens a centred
// pop-up with four ticks, WhatsApp for anything else (no text filled in), the rider's yes, asked at every save and never
// ticked beforehand, and Remove, which clears everything and asks no yes. The ticks are the account holder's own, which
// the pop-up says. Health information: it is asked for by the browser once the page is open and kept in this component
// alone, so it is in no page, no storage and no address, and goes with the page; a page brought back by Back asks again.
// No row while the database has no such function, or offers nothing and holds nothing.
type Props = { name: string; w: ArriveWords; t: { save: string; saved: string; remove: string; close: string; conn: string; busy: string } };

export default function ArriveHelp({ name, w, t }: Props) {
  const [help, setHelp] = useState<Help | null>(null);
  const [sel, setSel] = useState<HelpKind[]>([]);
  const [yes, setYes] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const yesBox = useRef<HTMLInputElement>(null);
  const id = useId();

  const load = useCallback(async (): Promise<Help | null> => {
    try {
      const r = await fetch("/api/account/help", { cache: "no-store", credentials: "same-origin" });
      const b = r.ok ? ((await r.json()) as { help?: unknown }) : null;
      return b?.help ? readHelp({ ok: true, ...(b.help as object) }) : null;
    } catch { return null; }
  }, []);
  useEffect(() => {
    let live = true;
    const ask = () => void load().then((h) => { if (live) setHelp(h); });
    ask();
    // a page the browser kept while the rider was away (or signed out) shows nothing of the last answer
    const hide = () => { setHelp(null); setSel([]); dlg.current?.close(); };
    const back = (e: PageTransitionEvent) => { if (e.persisted) ask(); };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", back);
    return () => { live = false; window.removeEventListener("pagehide", hide); window.removeEventListener("pageshow", back); };
  }, [load]);

  if (!help || !helpShown(help).length) return null;
  const open = () => { setSel(help.kinds); setYes(false); setErr(""); dlg.current?.showModal(); };
  const close = () => { if (!busy) dlg.current?.close(); };
  const tick = (k: HelpKind, on: boolean) => { setErr(""); setSel((s) => (on ? [...s, k] : s.filter((x) => x !== k))); };

  async function save(kinds: HelpKind[]) {
    if (busy || !help) return;
    if (!kinds.length && !help.kinds.length) { close(); return; } // nothing ticked, nothing kept
    if (kinds.length && !yes) { setErr(w.needYes); yesBox.current?.focus(); return; }
    setBusy(true); setErr("");
    const b = await postAcc<{ kinds?: unknown }>("/api/account/help", { kinds, yes: kinds.length > 0 });
    setBusy(false);
    const now = b.ok ? readHelp({ ok: true, kinds: b.kinds, on: help.on }) : null;
    if (now) { setHelp(now); dlg.current?.close(); return; }
    if (b.error === "signin") { window.location.reload(); return; }
    if (b.error === "gone") {
      // a kind switched off since the page opened: what is offered now, the rest kept as ticked
      const h = await load();
      if (h) { setHelp(h); setSel((s) => s.filter((k) => helpShown(h).includes(k))); setErr(w.gone); return; }
    }
    setErr(b.error === "busy" ? t.busy : netSay(t.conn, b.error));
  }

  const [a, z = ""] = w.only.split("{0}");
  return (
    <div className="acm-list ah-list">
      <button type="button" className="acm-row" aria-haspopup="dialog" onClick={open}>
        <span className="acm-row-ic"><AccIcon name="help" /></span>
        <span className="ah-t">{w.title}</span>
        {help.kinds.length > 0 && <span className="ah-v">{t.saved}</span>}
        <AccIcon name="go" size={16} className="acm-row-go" />
      </button>
      <dialog ref={dlg} className="ah-dlg" aria-labelledby={`${id}t`} onCancel={(e) => { if (busy) e.preventDefault(); }} onClick={(e) => { if (onBackdrop(e)) close(); }}>
        <div className="ah-in">
          <div className="ah-h">
            <h2 id={`${id}t`}>{w.title}</h2>
            <button type="button" className="ah-x" aria-label={t.close} disabled={busy} onClick={close}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <p className="ah-for">{a}<bdi>{name}</bdi>{z}</p>
          <div className="ah-ks" role="group" aria-labelledby={`${id}t`}>
            {helpShown(help).map((k) => (
              <label key={k} className="ah-tick"><input type="checkbox" checked={sel.includes(k)} disabled={busy} onChange={(e) => tick(k, e.target.checked)} /><span>{w[k]}</span></label>
            ))}
          </div>
          <a className="ah-wa" href={`https://wa.me/${FORGOT_WA}`} target="_blank" rel="noopener noreferrer"><AccIcon name="chat" size={18} /><span>{w.other}</span></a>
          <label className="ah-tick ah-yes"><input ref={yesBox} type="checkbox" checked={yes} disabled={busy} aria-invalid={err === w.needYes || undefined} onChange={(e) => { setYes(e.target.checked); setErr(""); }} /><span>{w.yes}</span></label>
          <p className="ah-err" role="alert">{err}</p>
          <div className="ah-acts">
            {help.kinds.length > 0 && <button type="button" className="ah-btn" disabled={busy} onClick={() => void save([])}>{t.remove}</button>}
            <button type="button" className="ah-btn go" disabled={busy} aria-busy={busy || undefined} onClick={() => void save(sel)}>{t.save}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
