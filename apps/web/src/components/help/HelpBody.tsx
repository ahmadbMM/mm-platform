"use client";

import { useEffect, useId, useState } from "react";
import MessageForm from "@/components/site/MessageForm";
import { LinkIcon, TickIcon } from "@/components/site/Icons";
import { useL } from "@/i18n/TxProvider";
import { helpAt } from "@/lib/help-links";
import { answerParts } from "@/lib/help-answer";
import { helpAbout } from "@/lib/help-about";

// The answer tabs (only those with questions), the accordion, and the message form, which notes
// the tab the visitor was reading. #rides, #delivery, #returns, #warranty open that tab (footer links),
// and #rides/<answer> opens that answer: the link sign beside a question copies its address, which names no language, so
// whoever opens it reads it in their own; an answer's own name
// (#service) opens its tab on it; Help on a ticket (#about=, lib/help-about.ts) opens Rides with the ride and its date already written in
// the message box.
export type HelpTab = { id: string; label: string; items: { id: string; q: string; a: string; anchor?: string }[] };
type Props = {
  locale: string;
  tabs: HelpTab[];
  /** What a map's address in an answer is called ("Map"). */
  mapWord: string;
  form: { title: string; text: string; button: string; doneTitle: string; doneText: string };
};

export default function HelpBody(p: Props) {
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(0);
  const [about, setAbout] = useState("");
  const [goTo, setGoTo] = useState<{ name: string } | null>(null); // the answer the address named, a new one each time
  const [copied, setCopied] = useState(-1);
  const tx = useL();
  const uid = useId();
  // After the first paint (the server cannot see the hash), and whenever the hash changes.
  useEffect(() => {
    const fromHash = () => {
      const ride = helpAbout(window.location.hash);
      if (ride) setAbout(ride);
      const name = ride ? "rides" : window.location.hash.slice(1), at = helpAt(p.tabs, ride ? "#rides" : window.location.hash);
      if (at) { setTab(at.tab); setOpen(at.item); setCopied(-1); if (at.named) setGoTo({ name: p.tabs[at.tab].items[at.item].anchor ?? `${uid}q${at.item}` }); return; }
      const t = name ? p.tabs.findIndex((x) => x.items.some((it) => it.anchor === name)) : -1;
      if (t < 0) return;
      setTab(t); setOpen(p.tabs[t].items.findIndex((it) => it.anchor === name)); setCopied(-1); setGoTo({ name });
    };
    const t = setTimeout(fromHash, 0);
    window.addEventListener("hashchange", fromHash);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", fromHash); };
  }, [p.tabs, uid]);
  // Scrolled to once its tab is drawn, however long that takes.
  useEffect(() => { if (goTo) document.getElementById(goTo.name)?.scrollIntoView({ block: "center" }); }, [goTo]);
  const cur = p.tabs[tab] || p.tabs[0];
  async function copyLink(i: number) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/help#${cur.id}/${cur.items[i].id}`);
      setCopied(i);
    } catch { /* a browser that will not copy: the sign stays as it was */ }
  }
  // The tabs as a tab list is worked: one stop for Tab, the arrow keys (mirrored right to left),
  // Home and End move between them.
  function onTabKey(e: React.KeyboardEvent<HTMLDivElement>) {
    const n = p.tabs.length, rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : step ? (tab + step + n) % n : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(to); setOpen(0); setCopied(-1);
    e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[to]?.focus();
  }
  return (
    <>
      {p.tabs.length > 1 && (
        <div className="hp-tabs" role="tablist" onKeyDown={onTabKey}>
          {p.tabs.map((x, i) => (
            <button key={x.id} id={`${uid}t${i}`} type="button" role="tab" aria-selected={i === tab} aria-controls={`${uid}p`} tabIndex={i === tab ? 0 : -1}
              onClick={() => { setTab(i); setOpen(0); setCopied(-1); }}>{x.label}</button>
          ))}
        </div>
      )}
      {cur && (
        <div className="hp-list" role="tabpanel" id={`${uid}p`} aria-labelledby={p.tabs.length > 1 ? `${uid}t${p.tabs.indexOf(cur)}` : undefined}>
          {cur.items.map((it, i) => (
            <div key={i} id={it.anchor ?? `${uid}q${i}`} className={`hp-q${open === i ? " open" : ""}`}>
              <div className="hp-q-row">
                <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                  <strong dir="auto">{it.q}</strong><span className="hp-chip" aria-hidden="true">{open === i ? "−" : "+"}</span>
                </button>
                <button type="button" className="hp-link" onClick={() => copyLink(i)} aria-label={copied === i ? tx("Copied", "تم النسخ") : `${tx("Copy link", "نسخ الرابط")}: ${it.q}`} aria-live="polite">
                  {copied === i ? <TickIcon size={18} /> : <LinkIcon size={18} />}
                </button>
              </div>
              {open === i && (
                <p dir="auto">{answerParts(it.a).map((x, k) => ("href" in x
                  ? <a key={k} href={x.href} target="_blank" rel="noopener noreferrer" dir={x.kind === "map" ? undefined : "ltr"}>{x.text || p.mapWord}</a>
                  : x.text))}</p>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="hp-ask" id="message">
        <h2>{p.form.title}</h2>
        {p.form.text && <p>{p.form.text}</p>}
        <MessageForm key={about} start={about} locale={p.locale} kind="help" topic={cur ? cur.id : "other"} sendLabel={p.form.button} doneTitle={p.form.doneTitle} doneText={p.form.doneText} />
      </div>
    </>
  );
}
