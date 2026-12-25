"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { useDialogFocus } from "@/components/site/use-dialog-focus";
import { Link } from "@/i18n/navigation";
import { payElsewhere } from "@/lib/pay/checking";
import { useApplePay } from "@/components/store/useCode";
import { T as W } from "@/components/store/w4.text";
import { T } from "./Pay.text";
import TabbyTile from "./TabbyTile";
import { T as SX6 } from "@/components/experiences/sx-B6.text";
import { declineCause } from "@/lib/sx-b6";
import { PAY_SAID } from "@/lib/booking-xp";

/** A signal that aborts after `ms`: AbortSignal.timeout is missing on Safari before 16 (as market/w4/api.ts notes), so a
 *  controller and a timer stand in for it. */
function timeoutSignal(ms: number): AbortSignal {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

// The payment page's live part (micromobility.sa/pay/<id>): the hold's countdown and Moyasar's own form
// (moyasar-payment-form, pinned in lib/pay/config.ts by its version and by a hash of each of its two files: the
// browser takes nothing else in their place, and the page then says the form could not be loaded). The form posts the
// card straight to Moyasar with the publishable key - the card never reaches this site - and carries our payment's id
// in its metadata and a fresh given_id per page load (Moyasar's idempotency key: a retried request never charges twice). The
// amount it shows is the database's; whatever it charges, the server checks it against ours before
// anything counts as paid (lib/pay/server.ts). After 3-D Secure (or at once for Apple Pay and STC Pay)
// Moyasar sends the rider to /api/pay/return, which settles it and brings them back here.
// A minute before a held payment lets go (WCAG 2.2.1 Timing Adjustable, 2026-11-11) a centred pop-up asks "Still
// paying?" with the time left running down, and Keep my place asks for more (/api/pay/extend, rentals pay_hold_extend):
// the hold starts again from then, up to twice its length from when the payment began, after which Keep my place goes
// and the countdown stays. Close leaves the hold as it is, and the warning comes back only for a hold kept again.
// A payment that did not go through (store build 2026-11-15, F87) says so in a banner with two ways on: Try Apple Pay (on a
// device that has it: Moyasar's form is drawn again with Apple Pay alone) and Use another card (the whole form again, the
// keyboard on the card number). A store order may also be paid in 4 with Tabby (F84) while staff switch it on and the
// Worker holds Tabby's keys: a tile under the form, behind the same tick, that opens Tabby's own page (TabbyTile.tsx), or
// says in Tabby's words why it cannot take this order.

type MoyasarInit = (cfg: Record<string, unknown>) => void;
declare global { interface Window { Moyasar?: { init: MoyasarInit } } }

export type PayScreenProps = {
  locale: string;
  /** leftMs: the hold's time left when the server drew the page (its clock, not the phone's). */
  pay: { id: string; kind: string; ref: string; amount: number; description: string; hold: boolean; leftMs: number };
  publishableKey: string;
  testMode: boolean;
  formJs: string;
  formCss: string;
  /** What is in those two files, by hash (Subresource Integrity). */
  formJsSri: string;
  formCssSri: string;
  declined: string | null;
  tried: boolean;
  /** Where Start again goes when the hold runs out, when the page knows better than the kind (a store order's own page). */
  againHref?: string | null;
  /** The Terms' address for the agreement's link; null while staff have the Terms page switched off. */
  termsHref?: string | null;
  /** Apple Pay can be taken here (its domain file is in place): Try Apple Pay after a decline, on a device that has it. */
  applePay?: boolean;
  /** Tabby's "Pay in 4" for a store order (F84), only while it is switched on and its keys are there: its background
   *  answer about this buyer and amount (lib/pay/tabby.ts tabbyRefusal), streamed in after the page; null for none. */
  tabby?: Promise<string | null> | null;
  /** Back from Tabby without paying: "cancel" or "fail". */
  tabbyBack?: string | null;
};

const ALL_METHODS = ["applepay", "creditcard", "stcpay"];

// What did not save with the booking this payment is for (the add-ons, a locker, the note, a relay team), kept by the
// booking's page as it left for this one (components/experiences/BookingFlow.tsx; full review 2026-12-24): read in the
// browser only, so the server's drawing and the first one here agree.
const never = () => () => {};
function saidOf(raw: string): string[] {
  try { const v: unknown = JSON.parse(raw || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, 4).map((x) => x.slice(0, 300)) : []; } catch { return []; }
}

/** How long before the hold lets go the warning opens: a minute, well over the 20 seconds WCAG 2.2.1 asks for. */
const WARN_MS = 60000;

const isUuid4 = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
function uuid4(): string {
  try { const u = crypto.randomUUID(); if (isUuid4(u)) return u; } catch { /* old browser */ }
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export default function PayScreen({ locale, pay, publishableKey, testMode, formJs, formCss, formJsSri, formCssSri, declined, tried, againHref = null, termsHref = null, applePay = false, tabby = null, tabbyBack = null }: PayScreenProps) {
  const t = useLocalize(T);
  const w = useLocalize(W);
  const s6 = useLocalize(SX6);
  const appleHere = useApplePay(applePay);
  const said = saidOf(useSyncExternalStore(never, () => { try { return window.sessionStorage.getItem(`${PAY_SAID}${pay.id}`) ?? ""; } catch { return ""; } }, () => ""));
  // the ways Moyasar's form offers (F87: Apple Pay alone after Try Apple Pay), and whether the card number takes the keyboard once drawn
  const [methods, setMethods] = useState<string[]>(ALL_METHODS);
  const toCard = useRef(false);
  const agreeBox = useRef<HTMLInputElement>(null);
  const [tabbyBusy, setTabbyBusy] = useState(false);
  const [tabbyErr, setTabbyErr] = useState(tabbyBack ? w.tabbyErr[tabbyBack] ?? w.tabbyErr.generic : "");
  const [tabbyNo, setTabbyNo] = useState<string | null>(null); // why Tabby refused the checkout the press opened
  const el = useRef<HTMLDivElement>(null);
  // The refund policy is accepted with a tick before paying (2026-11-14, the card schemes' click-to-accept): until it is
  // ticked Moyasar's form is drawn but inert, so neither a card, STC Pay nor Apple Pay can be used. A disabled form says
  // nothing more (owner, 2026-11-08: no why-disabled lines); the tick sits right above it.
  const [agreed, setAgreed] = useState(false);
  // The time left starts as the server counted it, so the first drawing in the browser says what the server's did
  // (no hydration mismatch), and runs down by the time that passes here (a difference of two readings of the phone's
  // clock, which counts a phone asleep too): a phone clock set wrong changes nothing.
  // `hold` is the time left as the server last counted it (the page's, then each Keep my place's answer) and which hold
  // that is (n: 0 the page's, then one more for each one kept).
  const [hold, setHold] = useState({ ms: pay.leftMs, n: 0 });
  const [left, setLeft] = useState(pay.leftMs);
  const [failed, setFailed] = useState(false);
  const over = pay.hold && left <= 0;
  // the warning: the hold it was closed for, whether the hold can be kept no longer (PAY_HOLD_MAX), the request, its error
  const [shut, setShut] = useState(-1);
  const [maxed, setMaxed] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [keepErr, setKeepErr] = useState("");
  const warn = pay.hold && !over && left <= WARN_MS && shut !== hold.n;
  const box = useRef<HTMLDivElement>(null);
  const keepBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  useDialogFocus(box, warn, { first: keepBtn });

  // the hold's countdown
  useEffect(() => {
    if (!pay.hold) return;
    const t0 = Date.now();
    const tick = () => setLeft(hold.ms - (Date.now() - t0));
    const h = window.setInterval(tick, 1000);
    return () => window.clearInterval(h);
  }, [pay.hold, hold]);

  // Escape closes the warning; once the hold can be kept no longer, the focus goes to Close (Keep my place is gone)
  useEffect(() => {
    if (!warn) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setShut(hold.n); setKeepErr(""); } };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [warn, hold.n]);
  useEffect(() => { if (maxed) closeBtn.current?.focus({ preventScroll: true }); }, [maxed]);

  async function keep() {
    if (keeping) return;
    setKeeping(true); setKeepErr("");
    try {
      const r = await fetch("/api/pay/extend", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: pay.id }), signal: timeoutSignal(10000),
      });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; leftMs?: unknown; error?: string } | null;
      if (b?.ok && typeof b.leftMs === "number" && Number.isFinite(b.leftMs)) {
        const ms = b.leftMs;
        setHold((x) => ({ ms, n: x.n + 1 }));
        setLeft(ms);
      } else if (b?.error === "hold_max") setMaxed(true);
      else setKeepErr(t.ticket.failed); // the route or the database function not there yet too
    } catch { setKeepErr(t.ticket.failed); }
    setKeeping(false);
  }

  // Moyasar's form, once
  useEffect(() => {
    if (over) return;
    let gone = false;
    if (!document.querySelector(`link[href="${formCss}"]`)) {
      const l = document.createElement("link"); l.rel = "stylesheet"; l.integrity = formCssSri; l.crossOrigin = "anonymous"; l.href = formCss;
      l.addEventListener("error", () => { l.remove(); setFailed(true); }); // not the file that was pinned (or not reached): a tag that failed is not kept, so the form drawn again asks once more
      document.head.appendChild(l);
    }
    const start = () => {
      if (gone || !el.current || !window.Moyasar) return;
      el.current.innerHTML = "";
      try {
        window.Moyasar.init({
          element: el.current,
          amount: Math.round(pay.amount * 100),
          currency: "SAR",
          description: pay.description,
          publishable_api_key: publishableKey,
          callback_url: `${window.location.origin}/api/pay/return?pay=${pay.id}`,
          methods,
          supported_networks: ["mada", "visa", "mastercard"],
          language: locale === "ar" ? "ar" : "en",
          metadata: { pay_id: pay.id, kind: pay.kind, ref: pay.ref.slice(0, 80) },
          given_id: uuid4(),
          apply_coupon: false,
          fixed_width: false,
          apple_pay: { country: "SA", label: "MicroMobility", validate_merchant_url: "https://api.moyasar.com/v1/applepay/initiate" },
          // A ride's bill can change while this page stands open (a locker added from its ticket in another tab), and a
          // payment short of it is refunded whole, the ride left unpaid: asked as Pay is tapped, before anything is
          // charged, and the page moves to the payment for what is owed now (/api/pay/booking). No answer in time: it goes
          // on as the page stands. The form takes only an async function here, and only true or false from it.
          ...(pay.kind === "booking" ? {
            on_initiating: async () => {
              try {
                const r = await fetch("/api/pay/booking", {
                  method: "POST", headers: { "content-type": "application/json" },
                  body: JSON.stringify({ pay: pay.id, lang: locale }), signal: timeoutSignal(8000),
                });
                const to = payElsewhere(pay.id, await r.json());
                if (to) { if (!gone) window.location.replace(to); return false; }
              } catch { /* as the page stands */ }
              return true;
            },
          } : {}),
          on_completed: async (p: { id?: string }) => {
            if (!p?.id) return;
            try {
              await fetch("/api/pay/attach", {
                method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
                body: JSON.stringify({ pay: pay.id, id: p.id }), signal: timeoutSignal(4000),
              });
            } catch { /* the return page and the webhook settle it anyway */ }
          },
        });
        if (toCard.current) {
          toCard.current = false;
          requestAnimationFrame(() => el.current?.querySelector<HTMLInputElement>("#mysr-cc-number")?.focus());
        }
      } catch { setFailed(true); }
    };
    if (window.Moyasar) start();
    else {
      let s = document.querySelector<HTMLScriptElement>(`script[src="${formJs}"]`);
      if (!s) { s = document.createElement("script"); s.integrity = formJsSri; s.crossOrigin = "anonymous"; s.src = formJs; s.async = true; document.head.appendChild(s); }
      s.addEventListener("load", start);
      s.addEventListener("error", () => { s?.remove(); setFailed(true); });
      const late = window.setTimeout(() => { if (!window.Moyasar) setFailed(true); }, 15000);
      return () => { gone = true; window.clearTimeout(late); s?.removeEventListener("load", start); };
    }
    return () => { gone = true; };
  }, [over, methods]); // eslint-disable-line react-hooks/exhaustive-deps -- drawn once per page and per change of ways; the props never change

  // F87: the ways on after a payment that did not go through. Until the refund policy is ticked the form takes nothing,
  // so the tick gets the keyboard first.
  const later = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));
  function tryApple() {
    setMethods(["applepay"]);
    later(() => { if (!agreed) agreeBox.current?.focus(); el.current?.scrollIntoView({ block: "center", behavior: "smooth" }); });
  }
  function otherCard() {
    const narrowed = methods.length !== ALL_METHODS.length;
    if (!agreed) agreeBox.current?.focus();
    else if (narrowed) toCard.current = true; // once the whole form is drawn again
    else el.current?.querySelector<HTMLInputElement>("#mysr-cc-number")?.focus();
    if (narrowed) setMethods(ALL_METHODS);
    later(() => el.current?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }
  async function goTabby() {
    if (tabbyBusy || !agreed) return;
    setTabbyBusy(true); setTabbyErr("");
    try {
      const r = await fetch("/api/pay/tabby", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pay: pay.id, lang: locale }), signal: timeoutSignal(15000) });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string; reason?: string } | null;
      if (b?.ok && b.url && /^https:\/\//.test(b.url)) { window.location.assign(b.url); return; } // busy while Tabby's page opens
      if (b?.error === "tabby_rejected") setTabbyNo(b.reason ?? "not_available"); // the tile says why
      else setTabbyErr(w.tabbyErr[b?.error ?? ""] ?? w.tabbyErr.generic);
    } catch { setTabbyErr(w.tabbyErr.generic); }
    setTabbyBusy(false);
  }

  const mmss = (ms: number) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  // "We're holding this for you for 0:42": the clock stands where the language puts {0} in the sentence
  const holding = () => {
    const [before, after = ""] = t.holding.split("{0}");
    return <span>{before}<bdi className="py-clock">{mmss(left)}</bdi>{after}</span>;
  };
  // "I agree to the refund policy and the {0}.": the Terms' name stands where the language puts {0}, as a link that opens
  // beside this page, so reading them never loses the hold
  const agreeLine = () => {
    const [before, after = ""] = t.agree.split("{0}");
    return <>{before}{termsHref ? <a href={termsHref} target="_blank" rel="noopener">{t.termsFull}</a> : t.termsFull}{after}</>;
  };

  if (over) {
    return (
      <div className="py-box" role="status">
        <p className="py-msg">{t.timeUp}</p>
        <Link className="bk-btn wide" href={againHref ?? (pay.kind === "order" ? "/store/cart" : pay.kind === "locker" ? "/lockers" : "/experiences")}>{t.startAgain}</Link>
      </div>
    );
  }
  return (
    <div className="py-live">
      {pay.hold && <p className="py-hold" aria-live="off">{holding()}</p>}
      {said.map((line) => <p key={line} className="py-err" role="status">{line}</p>)}
      {(declined || tried || tabbyErr) && (
        <div className="py-err py-recover" role="alert">
          {/* the cause in plain words, from the gateway's message (EF13, 2026-11-18), then that nothing was taken; every
              entry stays (the booking or order is still held) and the ways on follow: Apple Pay first where the device has it */}
          <p>{tabbyErr || `${s6.decline[declineCause(declined)] ?? s6.decline.generic} ${s6.nothingTaken}`}</p>
          <div className="py-recover-acts">
            {appleHere && <button type="button" className="bk-btn2" onClick={tryApple}>{w.tryApple}</button>}
            <button type="button" className="bk-btn2" onClick={otherCard}>{w.otherCard}</button>
          </div>
        </div>
      )}
      {testMode && <p className="py-test">{t.testMode}</p>}
      <label className="py-agree">
        <input ref={agreeBox} type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>{agreeLine()}</span>
      </label>
      <p className="py-note">{t.payNote}</p>
      <div ref={el} className={`py-form${agreed ? "" : " off"}${methods.length < ALL_METHODS.length ? " one" : ""}`} dir={locale === "ar" ? "rtl" : "ltr"} inert={!agreed} />
      {tabby && pay.kind === "order" && <TabbyTile check={tabby} refused={tabbyNo} amount={pay.amount} agreed={agreed} busy={tabbyBusy} onGo={() => void goTabby()} />}
      {failed && (
        <div className="py-box" role="alert">
          <p className="py-msg">{t.loadError}</p>
          <button type="button" className="bk-btn2" onClick={() => window.location.reload()}>{t.reload}</button>
        </div>
      )}
      <p className="py-secure">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        <span>{t.secure}</span>
      </p>
      {warn && (
        // centred, as every pop-up on the site; an alert dialog, so it is read out when it opens and keeps the keyboard
        <div className="bk-backdrop">
          <div ref={box} className="bk-pop" role="alertdialog" aria-modal="true" aria-labelledby="py-warn-h" aria-describedby="py-warn-d">
            <div className="bk-pop-body">
              <div className="bk-pop-head"><h2 id="py-warn-h" className="bk-pop-title">{t.stillPaying}</h2></div>
              <p id="py-warn-d" className="py-hold" aria-live="off">{holding()}</p>
              {keepErr && <p className="bk-err" role="alert">{keepErr}</p>}
              <div className="bk-pop-foot">
                <button ref={closeBtn} type="button" className="bk-btn2" onClick={() => { setShut(hold.n); setKeepErr(""); }}>{t.close}</button>
                {!maxed && <button ref={keepBtn} type="button" className="bk-btn" disabled={keeping} aria-busy={keeping} onClick={() => void keep()}>{t.keepPlace}</button>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
