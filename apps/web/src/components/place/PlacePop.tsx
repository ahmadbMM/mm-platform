"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import "./place.css";
import PlaceIcon from "./PlaceIcon";

// The place before the map (the owner's picks 28 and 60, 2026-12-25; the booking app's _plOpen): where staff wrote a place up,
// Directions opens a centred pop-up with its photo, its note and what is there, then Google Maps, Apple Maps on an iPhone or
// iPad, Parking, and Send. A place with nothing more to say keeps its plain link: the caller draws this only for one that has
// (lib/ticket-plus.ts richPlace). A photo that does not load leaves; it is asked for as the pop-up opens. The words and the
// addresses come ready from the page. Without the browser's help (no script) the button is still the way to the map.
export type PlaceView = {
  name: string; note: string; photo: string; ticks: { k: string; label: string }[];
  /** Google Maps, Apple Maps, where to park, and what Send shares. */
  map: string; apple: string | null; park: string | null; send: string;
};
export type PlaceWords = { google: string; apple: string; parking: string; send: string; copied: string; close: string };

const appleTouch = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const Pin = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M12 21.2s-6.6-5.7-6.6-11.1a6.6 6.6 0 0 1 13.2 0c0 5.4-6.6 11.1-6.6 11.1z" /><circle cx="12" cy="10.1" r="2.3" /></svg>
);

export default function PlacePop({ p, w, className, children }: { p: PlaceView; w: PlaceWords; className: string; children: ReactNode }) {
  const dlg = useRef<HTMLDialogElement>(null), down = useRef(false);
  const id = useId();
  const [on, setOn] = useState(false), [apple, setApple] = useState(false), [noPhoto, setNoPhoto] = useState(false), [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const open = () => { setApple(!!p.apple && appleTouch()); setOn(true); dlg.current?.showModal(); };
  const picked = () => setTimeout(() => dlg.current?.close(), 0); // a link taken out of the page in its own click goes nowhere
  async function send() {
    if (navigator.share) { try { await navigator.share({ text: p.name, url: p.send }); } catch { /* the sheet was closed */ } return; }
    try { await navigator.clipboard.writeText(`${p.name}\n${p.send}`); setCopied(true); } catch { /* nothing was copied, and nothing says so */ }
  }
  const photo = on && !noPhoto && p.photo;
  return (
    <>
      <a className={className} href={p.map} target="_blank" rel="noopener" aria-haspopup="dialog" onClick={(e) => { if (!dlg.current) return; e.preventDefault(); open(); }}>{children}</a>
      <dialog ref={dlg} className={`pl-dlg${photo ? " has-ph" : ""}`} aria-labelledby={`${id}-t`} onPointerDown={(e) => { down.current = e.target === e.currentTarget; }}
        onClick={(e) => { const out = down.current && e.target === e.currentTarget; down.current = false; if (out) e.currentTarget.close(); }}>
        <div className="pl-in">
          {photo && <div className="pl-ph"><img src={photo} alt="" decoding="async" onError={() => setNoPhoto(true)} /></div>}
          <div className="pl-b">
            <h2 id={`${id}-t`} className="pl-t"><bdi>{p.name}</bdi></h2>
            {p.note && <p className="pl-note" dir="auto">{p.note}</p>}
            {p.ticks.length > 0 && <ul className="pl-ticks">{p.ticks.map((t) => <li key={t.k}><PlaceIcon k={t.k} />{t.label}</li>)}</ul>}
            <div className="pl-acts">
              <a className="pl-a go" href={p.map} target="_blank" rel="noopener" onClick={picked}><Pin />{w.google}</a>
              {apple && p.apple && <a className="pl-a" href={p.apple} target="_blank" rel="noopener" onClick={picked}><Pin />{w.apple}</a>}
              {p.park && <a className="pl-a" href={p.park} target="_blank" rel="noopener" onClick={picked}><PlaceIcon k="parking" />{w.parking}</a>}
              <button type="button" className="pl-a" onClick={send}><span role={copied ? "status" : undefined}>{copied ? w.copied : w.send}</span></button>
            </div>
          </div>
          <button type="button" className="pl-x" aria-label={w.close} onClick={() => dlg.current?.close()}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
      </dialog>
    </>
  );
}
