// Reading a ticket's QR code with the phone's camera. The browser's own reader where it has one
// (BarcodeDetector), else jsQR, fetched the first time and only then (iPhones). The booking app's
// ticket reads MMC-<number>-<ref>, or MMC-<ref> without a number; the live ticket (2026-12-22) adds .<window>.<mac>,
// which the portal does not check (the desk does) and drops.

import { latin } from "./digits";
import { qrCanvas } from "./qr";
import { ownScript } from "./trusted";

type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };
type JsQr = (d: Uint8ClampedArray, w: number, h: number, o?: { inversionAttempts?: string }) => { data: string } | null;
declare global {
  interface Window { jsQR?: JsQr; BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } }
}

/** A ticket's reference and number, or null for anything else. */
export function parseTicket(txt: string): { ref: string; num: number | null } | null {
  const m = /^MMC-(?:(\d+)-)?([0-9a-zA-Z][0-9a-zA-Z-]{3,7})(?:\.[0-9a-z]+\.[0-9a-f]{8})?$/i.exec(txt.trim());
  return m ? { ref: m[2].toLowerCase(), num: m[1] == null ? null : Number(m[1]) } : null;
}

/** The event's arrival code (portals-3): staff show it as a QR on their phone or print it at the meeting point, reading
 *  MMV-ARRIVE-<code>; typed, the code alone, in the digits of any of our languages. 4 to 12 letters and digits, in
 *  capitals; null for anything else (a ticket). */
export function parseArrival(txt: string): string | null {
  const m = /^(?:MMV-ARRIVE-)?([0-9A-Za-z]{4,12})$/i.exec(latin(txt).replace(/\s+/g, ""));
  return m ? m[1].toUpperCase() : null;
}

function loadJsQr(): Promise<JsQr> {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = ownScript("/vendor/jsqr-1.4.0.min.js");
    s.onload = () => (window.jsQR ? res(window.jsQR) : rej(new Error("jsQR")));
    s.onerror = () => rej(new Error("jsQR"));
    document.head.appendChild(s);
  });
}

/** torch: present only where the camera says it has a light (a phone's back camera on Android, mostly); it answers
 *  whether the light did what was asked. */
export type Scanner = { stop(): void; torch?: (on: boolean) => Promise<boolean> };

/** Why the camera did not start: not allowed on this phone, no camera or one in use, or the reader did not load. */
export type CamFail = "denied" | "none" | "reader";
/** The browser's own reader, only where it says it reads QR codes: an Android phone without Google's services has the
 *  reader but nothing behind it, and read nothing at all without a word. */
async function ownReader(): Promise<Detector | null> {
  try {
    const BD = window.BarcodeDetector;
    const formats = BD && typeof BD.getSupportedFormats === "function" ? await BD.getSupportedFormats().catch(() => [] as string[]) : null;
    return BD && (!formats || formats.includes("qr_code")) ? new BD({ formats: ["qr_code"] }) : null;
  } catch { return null; }
}
/** Reads a code drawn here with the reader a scan uses ("Try the scanner"): the browser's own, else jsQR, which this
 *  fetches ahead of the shift. */
export async function readsSample(): Promise<boolean> {
  const want = "MMC-1-sample", code = await qrCanvas(want, 330);
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!code || !ctx) return false;
  canvas.width = canvas.height = 450;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 450, 450);
  ctx.drawImage(code, 60, 60);
  const own = await ownReader();
  if (own) { try { if ((await own.detect(canvas))[0]?.rawValue === want) return true; } catch { /* jsQR reads it */ } }
  try { return (await loadJsQr())(ctx.getImageData(0, 0, 450, 450).data, 450, 450)?.data === want; } catch { return false; }
}

/** Starts the camera in this video element. Calls onText for every code it reads, and onFail, with why, when it cannot. */
export async function startScanner(video: HTMLVideoElement, onText: (txt: string) => void, onFail: (why: CamFail) => void): Promise<Scanner> {
  let stopped = false;
  let stream: MediaStream | null = null;
  const stop = () => {
    stopped = true;
    stream?.getTracks().forEach((tr) => tr.stop());
    video.srcObject = null;
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    if (stopped) { stop(); return { stop }; }
    video.srcObject = stream;
    await video.play();
  } catch (e) {
    stop();
    onFail(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "none");
    return { stop };
  }
  let detector: Detector | null = await ownReader();
  let jsqr: JsQr | null = null;
  if (!detector) {
    try { jsqr = await loadJsQr(); } catch { stop(); onFail("reader"); return { stop }; }
  }
  // A reader that fails frame after frame gives way to jsQR.
  let misses = 0;
  const toJsQr = async () => {
    detector = null;
    try { jsqr = await loadJsQr(); } catch { if (!stopped) { stop(); onFail("reader"); } }
  };
  // the camera's light, if the track says it has one (MediaTrackCapabilities.torch)
  const track: MediaStreamTrack | undefined = stream.getVideoTracks()[0];
  let torch: Scanner["torch"];
  try {
    const caps = (typeof track?.getCapabilities === "function" ? track.getCapabilities() : {}) as Record<string, unknown>;
    if (track && caps.torch === true) {
      torch = async (on: boolean) => {
        try { await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); return true; } catch { return false; }
      };
    }
  } catch { torch = undefined; }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const tick = async () => {
    if (stopped) return;
    try {
      if (video.readyState >= 2 && video.videoWidth) {
        if (detector) {
          let hits: { rawValue: string }[] = [];
          try { hits = await detector.detect(video); misses = 0; } catch { if (++misses >= 5) await toJsQr(); }
          if (hits[0]?.rawValue) onText(hits[0].rawValue);
        } else if (jsqr && ctx) {
          const scale = Math.min(1, 640 / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const hit = jsqr(px.data, px.width, px.height, { inversionAttempts: "attemptBoth" });
          if (hit?.data) onText(hit.data);
        }
      }
    } catch { /* a frame that could not be read: the next one */ }
    if (!stopped) window.setTimeout(() => void tick(), 180);
  };
  void tick();
  return { stop, torch };
}
