"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CloseIcon, TickIcon } from "@/components/site/Icons";
import { fmtClock } from "@/lib/tickets";
import { selfCiCode, selfCiSay, type SelfCiAnswer } from "@/lib/sat-selfci";
import type { SatRideWords } from "./SatRide.words";

// Self check-in on a Saturday ride's ticket (lib/sat-selfci.ts; the booking app's _sr3mTkHtml and its rider part selfci,
// 2026-12-13). Drawn by the server only for a Community member's approved place on the ride's day while the window is set;
// here it shows Check in from the window's start to its end (a ticket opened before it appears on time). The button opens
// a centred pop-up (a native dialog: Escape and a tap outside close it, and the camera with it): the camera reads the
// poster's code (BarcodeDetector, else jsQR, the booking app's own copy at /vendor, loaded only then), the phone gives
// its position, and /api/account/sat-selfci asks customer_sat_selfci. A wrong code keeps the camera reading; anything
// the database refuses is said in the pop-up, each ending with seeing the staff at the table. Checked in, Done (or
// closing the pop-up) draws the page again, where the ticket reads as checked in.
type Props = {
  booking: string;
  /** The window's start and end on the ride's day (ms), and the server's clock when it drew the page. */
  from: number; to: number; now: number;
  locale: string;
  words: SatRideWords;
};
type Scan = { run: number; stream: MediaStream | null; tm: ReturnType<typeof setTimeout> | null; busy: boolean };
type JsQr = (data: Uint8ClampedArray, w: number, h: number) => { data: string } | null;
type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

const JSQR_SRC = "/vendor/jsqr-1.4.0.min.js";
const JSQR_SRI = "sha384-jW6HkhGozLcJlboEMZuStC3JDpyW7Nkfcj8ToNXIKFN+qnDq+kyllL5UHXKjQopC";
const HALF_DAY = 432e5;

function loadJsQr(): Promise<JsQr> {
  const w = window as unknown as { jsQR?: JsQr };
  if (w.jsQR) return Promise.resolve(w.jsQR);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = JSQR_SRC; s.integrity = JSQR_SRI; s.crossOrigin = "anonymous";
    s.onload = () => (w.jsQR ? res(w.jsQR) : rej(new Error("jsqr")));
    s.onerror = rej;
    document.head.appendChild(s);
  });
}

function stopScan(sc: Scan, end: boolean) {
  if (sc.tm) { clearTimeout(sc.tm); sc.tm = null; }
  if (sc.stream) { try { sc.stream.getTracks().forEach((x) => x.stop()); } catch { /* gone */ } sc.stream = null; }
  if (end) sc.run++;
}

function position(): Promise<GeolocationCoordinates | null> {
  return new Promise((res) => {
    if (!navigator.geolocation) { res(null); return; }
    navigator.geolocation.getCurrentPosition((p) => res(p?.coords ?? null), () => res(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}

export default function TicketSelfCheckIn({ booking, from, to, now, locale, words: w }: Props) {
  const [clock, setClock] = useState(now);
  const [msg, setMsg] = useState("");
  const [tone, setTone] = useState<"" | "ok" | "bad">("");
  const [stopped, setStopped] = useState(false); // the pop-up's last word: Done or Close, no camera
  const [done, setDone] = useState(false);
  const [opened, setOpened] = useState(false); // the pop-up stays while open, even past the window's end
  const dlg = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const scan = useRef<Scan>({ run: 0, stream: null, tm: null, busy: false });
  const id = useId();

  // the button appears at the window's start and goes at its end, on the phone's clock (first set to it, then woken at
  // the next edge within half a day)
  useEffect(() => {
    const t = Date.now();
    if (Math.abs(t - clock) > 1000) { const h = setTimeout(() => setClock(t), 0); return () => clearTimeout(h); }
    const next = clock < from ? from - clock : clock <= to ? to - clock + 1 : -1;
    if (next < 0 || next > HALF_DAY) return;
    const h = setTimeout(() => setClock(Date.now()), next + 500);
    return () => clearTimeout(h);
  }, [clock, from, to]);

  // the camera goes with the ticket
  useEffect(() => { const sc = scan.current; return () => stopScan(sc, true); }, []);
  const stopCam = (end = false) => stopScan(scan.current, end);

  function say(text: string, end?: "ok" | "bad") {
    setMsg(text);
    setTone(end ?? "");
    if (end) { setStopped(true); stopCam(); }
  }

  async function camera(run: number) {
    const sc = scan.current, v = video.current;
    if (!v) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch { if (sc.run === run) say(w.noCam, "bad"); return; }
    if (sc.run !== run) { stream.getTracks().forEach((x) => x.stop()); return; }
    sc.stream = stream; v.srcObject = stream;
    try { await v.play(); } catch { /* it plays once it can */ }
    let det: Detector | null = null;
    try {
      const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      if (BD) det = new BD({ formats: ["qr_code"] });
    } catch { det = null; }
    let jq: JsQr | null = null;
    if (!det) { try { jq = await loadJsQr(); } catch { if (sc.run === run) say(w.noCam, "bad"); return; } }
    const cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true });
    const tick = async () => {
      if (sc.run !== run || sc.busy) return;
      let txt = "";
      try {
        if (det) { const r = await det.detect(v); txt = r?.[0]?.rawValue ?? ""; }
        else if (jq && cx && v.videoWidth) {
          const vw = Math.min(640, v.videoWidth), vh = Math.round(v.videoHeight * vw / v.videoWidth);
          cv.width = vw; cv.height = vh; cx.drawImage(v, 0, 0, vw, vh);
          txt = jq(cx.getImageData(0, 0, vw, vh).data, vw, vh)?.data ?? "";
        }
      } catch { /* the next frame */ }
      if (sc.run !== run) return;
      if (txt) {
        const code = selfCiCode(txt);
        if (code) { void go(code, run); return; }
        say(w.badQr);
      }
      sc.tm = setTimeout(tick, 200);
    };
    void tick();
  }

  async function go(code: string, run: number) {
    const sc = scan.current;
    if (sc.busy) return;
    sc.busy = true;
    stopCam();
    say(w.loc);
    const p = await position();
    if (sc.run !== run) return;
    if (!p) { say(w.noLoc, "bad"); return; }
    let a: SelfCiAnswer | null = null;
    try {
      const r = await fetch("/api/account/sat-selfci", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ booking, code, lat: p.latitude, lng: p.longitude, acc: Number.isFinite(p.accuracy) ? p.accuracy : null }),
      });
      const b = (await r.json().catch(() => null)) as (SelfCiAnswer & { error?: string }) | null;
      a = b && typeof b === "object" && (b.ok === true || typeof b.error === "string") ? b : null;
      if (!a && r.status < 500) a = { ok: false, error: "generic" };
    } catch { a = null; }
    const k = selfCiSay(a);
    // checked in, though the pop-up was closed while the answer was on its way: the ticket is drawn again
    if (k === "done" && sc.run !== run) { setDone(true); window.location.reload(); return; }
    if (sc.run !== run) return;
    if (k === "done") { setDone(true); say(w.done, "ok"); return; }
    const f = a && !a.ok ? a : null;
    say(k === "win" && f ? w.win.replace("{0}", fmtClock(f.f ?? "", locale)).replace("{1}", fmtClock(f.t ?? "", locale))
      : k === "far" ? w.far : k === "noLoc" ? w.noLoc : k === "conn" ? w.conn : w.no, "bad");
  }

  function open() {
    stopCam(true);
    const sc = scan.current;
    sc.busy = false;
    setMsg(""); setTone(""); setStopped(false); setOpened(true);
    dlg.current?.showModal();
    void camera(sc.run);
  }
  const close = () => dlg.current?.close();
  function closed() {
    stopCam(true);
    setOpened(false);
    if (done) window.location.reload();
  }

  if (!done && !opened && (clock < from || clock > to)) return null;
  return (
    <div className="tk-sci">
      {!done && (
        <button type="button" className="tk-btn solid tk-sci-go" aria-haspopup="dialog" onClick={open}>
          <TickIcon size={16} /><span>{w.checkIn}</span>
        </button>
      )}
      <dialog ref={dlg} className="tk-dlg tk-sci-dlg" aria-labelledby={`${id}-t`} onClose={closed}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className="tk-dlg-in">
          <h2 id={`${id}-t`} className="tk-dlg-t">{w.scanT}</h2>
          <div className="tk-sci-cam" hidden={stopped}><video ref={video} playsInline muted aria-label={w.scanT} /></div>
          <p className={`tk-sci-msg${tone ? ` ${tone}` : ""}`} role="status" aria-live="polite">{msg}</p>
          {stopped && <button type="button" className="tk-sci-end" onClick={close}>{tone === "ok" ? w.doneBtn : w.close}</button>}
          <button type="button" className="tk-dlg-x" aria-label={w.close} onClick={close}><CloseIcon size={20} /></button>
        </div>
      </dialog>
    </div>
  );
}
