"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CloseIcon, TickIcon } from "@/components/site/Icons";
import { fmtClock } from "@/lib/tickets";
import { selfCiCode, selfCiSay, type SelfCiAnswer } from "@/lib/sat-selfci";
import type { SatRideWords } from "./SatRide.words";
import { netSay } from "@/lib/net-words";

// Self check-in on a Saturday ride's ticket (lib/sat-selfci.ts; the booking app's _sr3mTkHtml and its rider part selfci,
// 2026-12-13). Drawn by the server only for a Community member's approved place on the ride's day while the window is set;
// here it shows Check in from the window's start (a ticket opened before it appears on time). A page drawn after the
// window's end has none; one drawn before keeps it, as the booking app's open page does: staff may have moved the ride's
// closing time since, and customer_sat_selfci decides (2026-12-25). The button opens
// a centred pop-up (a native dialog: Escape and a tap outside close it, and the camera with it) that offers two ways
// (2026-12-24, the booking app's _sr3mWays; either one is enough): Use my location (the phone's position alone; not
// offered when no meeting point is set, `point` false) or Scan the QR code (the camera reads the poster's code:
// BarcodeDetector, else jsQR, the booking app's own copy at /vendor, loaded only then; no position asked).
// /api/account/sat-selfci asks customer_sat_selfci. A wrong QR keeps the camera reading; a way that fails (too far, no
// position, no camera) says so and offers both again; anything else the database refuses is said in the pop-up, ending
// with heading to the staff; a lost connection has Try again, which goes the same way once more (2027-01-01). Checked in, Done (or closing the pop-up) draws the page again, where the ticket
// reads as checked in.
type Props = {
  booking: string;
  /** The window's start and end on the ride's day (ms), and the server's clock when it drew the page. */
  from: number; to: number; now: number;
  /** A meeting point is set, so the location way can work. */
  point: boolean;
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

export default function TicketSelfCheckIn({ booking, from, to, now, point, locale, words: w }: Props) {
  const [clock, setClock] = useState(now);
  const [msg, setMsg] = useState("");
  const [tone, setTone] = useState<"" | "ok" | "bad">("");
  // ask: the two ways; cam: the camera reads; work: the position and the answer; end: the last word, Done or Close
  const [mode, setMode] = useState<"ask" | "cam" | "work" | "end">("ask");
  const [done, setDone] = useState(false);
  const [lostWay, setLostWay] = useState<{ code: string | null } | null>(null); // the way a lost connection stopped
  const [opened, setOpened] = useState(false); // the pop-up stays while open
  const dlg = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const scan = useRef<Scan>({ run: 0, stream: null, tm: null, busy: false });
  const id = useId();

  // the button appears at the window's start, on the phone's clock (first set to it, then woken at the start when that is
  // within half a day)
  useEffect(() => {
    const t = Date.now();
    if (Math.abs(t - clock) > 1000) { const h = setTimeout(() => setClock(t), 0); return () => clearTimeout(h); }
    const next = from - clock;
    if (next <= 0 || next > HALF_DAY) return;
    const h = setTimeout(() => setClock(Date.now()), next + 500);
    return () => clearTimeout(h);
  }, [clock, from]);

  // the camera goes with the ticket
  useEffect(() => { const sc = scan.current; return () => stopScan(sc, true); }, []);
  const stopCam = (end = false) => stopScan(scan.current, end);

  function say(text: string, end?: "ok" | "bad") {
    setMsg(text);
    setTone(end ?? "");
    if (end) { setMode("end"); stopCam(); }
  }
  /** A way that did not work: said, and both ways offered again. */
  function again(text: string) {
    stopCam();
    scan.current.busy = false;
    setMsg(text); setTone("bad"); setMode("ask");
  }

  async function camera(run: number) {
    const sc = scan.current, v = video.current;
    if (!v) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch { if (sc.run === run) again(w.noCam); return; }
    if (sc.run !== run) { stream.getTracks().forEach((x) => x.stop()); return; }
    sc.stream = stream; v.srcObject = stream;
    try { await v.play(); } catch { /* it plays once it can */ }
    let det: Detector | null = null;
    try {
      const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      if (BD) det = new BD({ formats: ["qr_code"] });
    } catch { det = null; }
    let jq: JsQr | null = null;
    if (!det) { try { jq = await loadJsQr(); } catch { if (sc.run === run) again(w.noCam); return; } }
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

  // the poster's code is enough by itself: the position is asked only without one
  async function go(code: string | null, run: number) {
    const sc = scan.current;
    if (sc.busy) return;
    sc.busy = true;
    stopCam();
    setMode("work");
    setLostWay(null);
    say(code ? "" : w.loc);
    let p: GeolocationCoordinates | null = null;
    if (!code) {
      p = await position();
      if (sc.run !== run) return;
      if (!p) { again(w.noLoc); return; }
    }
    let a: SelfCiAnswer | null = null, lost: unknown;
    try {
      const r = await fetch("/api/account/sat-selfci", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify(p ? { booking, lat: p.latitude, lng: p.longitude, acc: Number.isFinite(p.accuracy) ? p.accuracy : null } : { booking, code }),
      });
      const b = (await r.json().catch(() => null)) as (SelfCiAnswer & { error?: string }) | null;
      a = b && typeof b === "object" && (b.ok === true || typeof b.error === "string") ? b : null;
      if (!a && r.status < 500) a = { ok: false, error: "generic" };
    } catch (e) { a = null; lost = e; }
    const k = selfCiSay(a);
    // checked in, though the pop-up was closed while the answer was on its way: the ticket is drawn again
    if (k === "done" && sc.run !== run) { setDone(true); window.location.reload(); return; }
    if (sc.run !== run) return;
    if (k === "done") { setDone(true); say(w.done, "ok"); return; }
    if (k === "far" || k === "noLoc" || k === "badQr") { again(k === "far" ? w.far : k === "noLoc" ? w.noLoc : w.badQr); return; }
    if (k === "conn") setLostWay({ code });
    const f = a && !a.ok ? a : null;
    say(k === "win" && f ? w.win.replace("{0}", fmtClock(f.f ?? "", locale)).replace("{1}", fmtClock(f.t ?? "", locale))
      : k === "conn" ? netSay(w.conn, lost) : w.no, "bad");
  }
  function way(cam: boolean) {
    stopCam(true);
    const sc = scan.current;
    sc.busy = false;
    setMsg(""); setTone("");
    if (cam) { setMode("cam"); void camera(sc.run); } else void go(null, sc.run);
  }

  function retry(code: string | null) {
    stopCam(true);
    scan.current.busy = false;
    void go(code, scan.current.run);
  }

  function open() {
    stopCam(true);
    setLostWay(null);
    const sc = scan.current;
    sc.busy = false;
    setMsg(""); setTone(""); setMode("ask"); setOpened(true);
    dlg.current?.showModal();
  }
  const close = () => dlg.current?.close();
  function closed() {
    stopCam(true);
    setOpened(false);
    if (done) window.location.reload();
  }

  if (!done && !opened && (clock < from || now > to)) return null;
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
          <h2 id={`${id}-t`} className="tk-dlg-t">{w.checkIn}</h2>
          <div className="tk-sci-cam" hidden={mode !== "cam"}><video ref={video} playsInline muted aria-label={w.scanT} /></div>
          <p className={`tk-sci-msg${tone ? ` ${tone}` : ""}`} role="status" aria-live="polite">{msg}</p>
          {mode === "ask" && (
            <div className="tk-sci-ways">
              {point && <button type="button" className="tk-sci-end tk-sci-loc" onClick={() => way(false)}>{w.byLoc}</button>}
              <button type="button" className={`tk-sci-end tk-sci-scan${point ? " tk-sci-alt" : ""}`} onClick={() => way(true)}>{w.byCam}</button>
            </div>
          )}
          {mode === "end" && (lostWay
            ? <button type="button" className="tk-sci-end" onClick={() => retry(lostWay.code)}>{w.retry}</button>
            : <button type="button" className="tk-sci-end" onClick={close}>{tone === "ok" ? w.doneBtn : w.close}</button>)}
          <button type="button" className="tk-dlg-x" aria-label={w.close} onClick={close}><CloseIcon size={20} /></button>
        </div>
      </dialog>
    </div>
  );
}
