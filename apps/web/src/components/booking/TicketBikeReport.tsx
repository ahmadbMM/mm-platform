"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ClockIcon, CloseIcon, TickIcon } from "@/components/site/Icons";
import { brpFaults, BRP_NOTE_MAX, brpChipUntil, swapArea, type BikeAsk, type BrpFault } from "@/lib/bike-report";
import { useRefresh } from "./manage-client";
import type { BikeReportWords } from "./BikeReport.words";
import { netSay } from "@/lib/net-words";

// "Report a bike problem" on My Account's ticket (lib/bike-report.ts; the booking app's _brpHtml and bike-report.js,
// 2026-11-13): one button, which opens a centred pop-up (a native dialog, as TicketDir's): which bike when the booking
// holds more than one (the account's own riders only), the faults as real radios, an optional note of 300 characters, Send
// report and Close. A report taken, or one the database's limits refuse, closes it and leaves one quiet "Problem reported"
// chip where the button was until every bike's booking may report again (ten minutes); nothing is said either way (the
// owner: no bar after an action). A booking no longer checked in, a bike gone from it, or the time to report over draws
// the page again; a database without the function takes the button away. Its words come ready in the page's language
// from the ticket (BikeReport.words.ts).
// Since 2026-12-25 (the owner's pick 27; the booking app's _brpHtml) the same button asks for another bike where the booking
// carries the request (`swap`): with several riders "Whose bike?", nobody chosen; too small and too big among the faults. The
// request then stands in the button's place with where to bring the bike, and opens what was sent with Call us, until the
// crew hand another (asked every half a minute while the page is in view) or the session is over (`until`). Nothing sent for
// want of a signal says so, with Call us.
export type BrpPick = { booking: string; bike: string; name: string; who: string; type?: string; area?: string | null };
export type BrpSwap = { asks: (BikeAsk & { typeName: string })[]; until: number; tel: string };
const POLL_MS = 30_000;

export default function TicketBikeReport({ options, reported: first, now: drawn, words, swap = null }: { options: BrpPick[]; reported: Record<string, number>; now: number; words: BikeReportWords; swap?: BrpSwap | null }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const [reported, setReported] = useState(first);
  const [now, setNow] = useState(drawn); // the server's clock first, so the page draws the same here as there
  // ...and the server's clock after: how far this phone's clock is off it, kept from the first draw
  const [skew] = useState(() => drawn - Date.now());
  const down = useRef(false);
  const [gone, setGone] = useState(false);
  const riders = new Set(options.map((o) => o.booking)).size > 1; // whose bike is asked, never guessed, for another one
  const [pick, setPick] = useState(swap && riders ? -1 : 0);
  const [fault, setFault] = useState<BrpFault | "">("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [lost, setLost] = useState(false); // the last try had no signal: Call us stands under what it says
  const [mine, setMine] = useState<BrpSwap["asks"]>([]); // sent from here, until the page says them itself
  const [shown, setShown] = useState<string | null>(null);
  const detail = useRef<HTMLDialogElement>(null);
  const router = useRefresh();
  const asks = swap && now < swap.until ? [...swap.asks, ...mine.filter((m) => !swap.asks.some((x) => x.booking === m.booking))] : [];
  const waiting = asks.length > 0, over = swap?.until ?? 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => { if (document.hidden) return; setNow(Date.now() + skew); router?.refresh(); }, POLL_MS);
    return () => clearInterval(t);
  }, [waiting, over, skew, router]);
  const until = brpChipUntil(options.map((o) => o.booking), reported, now);
  // the chip gives way to the button once its ten minutes are over
  useEffect(() => {
    if (until === null) return;
    const t = setTimeout(() => setNow(Date.now() + skew), Math.max(0, until - (Date.now() + skew)) + 50);
    return () => clearTimeout(t);
  }, [until, skew]);

  function open() {
    setPick(swap && riders ? -1 : 0); setFault(""); setErr(""); setLost(false); setBusy(false);
    if (ta.current) ta.current.value = "";
    dlg.current?.showModal();
  }
  const close = () => dlg.current?.close();

  async function send() {
    if (busy) return;
    if (pick < 0) { setErr(words.who); return; }
    if (!fault) { setErr(words.pick); return; }
    const o = options[pick] ?? options[0];
    const note = (ta.current?.value ?? "").trim().slice(0, BRP_NOTE_MAX);
    setBusy(true); setErr(""); setLost(false);
    try {
      const r = await fetch("/api/account/bike-report", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ booking: o.booking, bike: o.bike || null, fault, note: note || null, ...(swap ? { swap: true } : {}) }),
      });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; on?: boolean } | null;
      if (b?.ok || b?.error === "limit") { // refused by the limits: the same chip, without a word
        const at = Date.now() + skew;
        if (swap && b.on) setMine((x) => [...x.filter((m) => m.booking !== o.booking), { booking: o.booking, who: o.who, type: o.type ?? "", typeName: o.name, fault, at, area: swapArea(o.type ?? "", o.area) }]);
        close(); setReported((x) => ({ ...x, [o.booking]: at })); setNow(at);
        return;
      }
      if (b?.error === "absent") { close(); setGone(true); return; }
      if (b?.error === "none" || b?.error === "closed" || b?.error === "signin") { close(); window.location.reload(); return; }
      setErr(words.err);
    } catch (e) {
      setErr(netSay(words.err, e)); setLost(!!swap);
    } finally { setBusy(false); }
  }

  if (gone) return null;
  if (asks.length) {
    const d = asks.find((x) => x.booking === shown);
    return (
      <div className="tk-brp tk-swap">
        {asks.map((x) => (
          <button key={x.booking} type="button" className="tk-btn tk-swap-b" aria-haspopup="dialog" onClick={() => { setShown(x.booking); detail.current?.showModal(); }}>
            <ClockIcon size={18} /><span><strong>{words[x.area]}</strong><span>{words.see}{asks.length > 1 && x.who && <> · <bdi>{x.who}</bdi></>}</span></span>
          </button>
        ))}
        <dialog ref={detail} className="tk-dlg tk-brp-dlg" aria-labelledby={`${id}-d`} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
          <div className="tk-dlg-in">
            <h2 id={`${id}-d`} className="tk-dlg-t">{words.btn}</h2>
            <button type="button" className="tk-dlg-x" aria-label={words.close} onClick={() => detail.current?.close()}><CloseIcon size={20} /></button>
            {d && <p className="tk-swap-d"><strong>{[d.typeName, words[d.fault as BrpFault]].filter(Boolean).join(" · ")}</strong><span>{words[d.area]}</span><span>{words.see}</span></p>}
            <div className="tk-dlg-acts"><a className="tk-dlg-a" href={swap?.tel}>{words.call}</a></div>
          </div>
        </dialog>
      </div>
    );
  }
  if (until !== null) return <div className="tk-brp"><span className="tk-brp-ok"><TickIcon size={16} />{words.sent}</span></div>;
  const several = new Set(options.map((o) => o.booking)).size > 1;
  const radio = (name: string, key: string, on: boolean, change: () => void, label: ReactNode) => (
    <label key={key} className="tk-brp-opt"><input type="radio" name={name} value={key} checked={on} onChange={change} /><span>{label}</span></label>
  );
  return (
    <div className="tk-brp">
      <button type="button" className="tk-btn" onClick={open}>{words.btn}</button>
      <dialog ref={dlg} className="tk-dlg tk-brp-dlg" aria-labelledby={`${id}-t`} onPointerDown={(e) => { down.current = e.target === e.currentTarget; }}
        onClick={(e) => { const out = down.current && e.target === e.currentTarget; down.current = false; if (out) e.currentTarget.close(); }}>
        <div className="tk-dlg-in">
          <h2 id={`${id}-t`} className="tk-dlg-t">{words.btn}</h2>
          {options.length > 1 && (
            <div className="tk-brp-sec">
              <p className="tk-brp-lbl" id={`${id}-b`}>{swap && riders ? words.whose : words.bike}</p>
              <div className="tk-brp-opts" role="radiogroup" aria-labelledby={`${id}-b`}>
                {options.map((o, i) => radio(`${id}-bike`, String(i), pick === i, () => { setPick(i); setErr(""); }, swap && several && o.who ? <><bdi>{o.who}</bdi>{o.name && <> · <bdi>{o.name}</bdi></>}</> : <><bdi>{o.name}</bdi>{several && o.who && <> · <bdi>{o.who}</bdi></>}</>))}
              </div>
            </div>
          )}
          <div className="tk-brp-opts" role="radiogroup" aria-labelledby={`${id}-t`}>
            {brpFaults(!!swap).map((k) => radio(`${id}-fault`, k, fault === k, () => { setFault(k); setErr(""); }, words[k]))}
          </div>
          <div className="tk-brp-sec">
            <label className="tk-brp-lbl" htmlFor={`${id}-n`}>{words.note}</label>
            <textarea dir="auto" placeholder=" " ref={ta} id={`${id}-n`} className="tk-brp-ta" maxLength={BRP_NOTE_MAX} rows={2} />
          </div>
          {err && <p className="tk-brp-err" role="alert">{err}</p>}
          <div className="tk-dlg-acts">
            {lost && swap && <a className="tk-dlg-a" href={swap.tel}>{words.call}</a>}
            <button type="button" className="tk-brp-send" disabled={busy} aria-busy={busy || undefined} onClick={send}>{words.send}</button>
            <button type="button" className="tk-brp-close" onClick={close}>{words.close}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
