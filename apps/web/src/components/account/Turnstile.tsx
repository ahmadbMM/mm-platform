"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { CheckAction } from "@/lib/sign-in-guard";

// Cloudflare Turnstile, the sign-in's "are you a person" check - only when the site key is set
// (NEXT_PUBLIC_TURNSTILE_SITE_KEY at build). Usually invisible; it asks for a tap only when
// Cloudflare is unsure. The token it hands back goes with the sign-in (lib/sign-in-guard.ts).
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

type TurnstileApi = { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id?: string): void; remove(id: string): void };
declare global { interface Window { turnstile?: TurnstileApi } }

// The site's languages Turnstile speaks (its supported list; Chinese as zh-cn). Urdu, Nepali and
// Bengali are not on it: those pages ask for "auto" (the browser's language), never a code the
// widget may refuse to draw - with no widget there is no token, and the sign-in could never be sent.
const TS_LANG: Record<string, string> = { en: "en", ar: "ar", id: "id", ms: "ms", de: "de", es: "es", fr: "fr", pt: "pt", tl: "tl", ru: "ru", hi: "hi", zh: "zh-cn", ja: "ja" };

let loading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error("turnstile")); };
    document.head.appendChild(s);
  });
  return loading;
}

/** How long a submit waits for a check that has not answered yet before the form says so. */
export const CHECK_WAIT_MS = 8000;

/** The form's side of the check: its token, and a submit made before the token came. Such a submit used to be refused
 *  at once with "Please complete the check below" although the check is usually invisible and a second from done (a
 *  password manager fills both boxes and the rider taps straight away): now it waits (`hold`), is sent by itself the
 *  moment the token arrives, and only a check that stays silent for CHECK_WAIT_MS is said (`onLate`). */
export function useCheckToken(form: RefObject<HTMLFormElement | null>, onLate: () => void) {
  const [waiting, setWaiting] = useState(false);
  const tok = useRef("");
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const late = useRef(onLate);
  useEffect(() => { late.current = onLate; });
  useEffect(() => () => clearTimeout(wait.current), []);
  const onToken = useCallback((v: string) => {
    tok.current = v;
    if (!v || !wait.current) return;
    clearTimeout(wait.current);
    wait.current = undefined;
    setWaiting(false);
    setTimeout(() => {
      const f = form.current;
      if (!f) return;
      if (typeof f.requestSubmit === "function") f.requestSubmit();
      else f.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    }, 0);
  }, [form]);
  /** The token held now ("" for none). */
  const token = useCallback(() => tok.current, []);
  /** The token went with a try: a token is good for one. */
  const clear = useCallback(() => { tok.current = ""; }, []);
  /** Whether a submit is waiting for its token. */
  const held = useCallback(() => wait.current !== undefined, []);
  const hold = useCallback(() => {
    if (wait.current !== undefined) return;
    setWaiting(true);
    wait.current = setTimeout(() => { wait.current = undefined; setWaiting(false); late.current(); }, CHECK_WAIT_MS);
  }, []);
  return { waiting, onToken, token, clear, held, hold };
}

/** Renders the check and reports its token (empty when it expires). `action` names the form it is on, which the server
 *  asks of the token (lib/sign-in-guard.ts). `resetKey` asks for a new check, after a failed sign-in used the last token. */
export default function Turnstile({ locale, action, onToken, resetKey }: { locale: string; action: CheckAction; onToken: (t: string) => void; resetKey: number }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  // A script that did not load is fetched again (bug hunt 2026-12-09: one failed load left sign-in and sign-up refusing every
  // try until a reload): a few times on its own, and again whenever the form asks for a new check.
  const [tries, setTries] = useState(0);
  const failed = useRef(false);
  // A check still being worked out (drawn or reset, no answer yet) is left alone when the form asks for a new one: a
  // submit a second before the token came used to restart it, and every quick tap restarted it again.
  const solving = useRef(false);
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !box.current) return;
    let gone = false, wait: ReturnType<typeof setTimeout> | undefined;
    failed.current = false;
    loadScript().then(() => {
      if (gone || !box.current || !window.turnstile) return;
      solving.current = true;
      id.current = window.turnstile.render(box.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action,
        language: TS_LANG[locale] ?? "auto",
        callback: (t: string) => { solving.current = false; onToken(t); },
        "expired-callback": () => { solving.current = false; onToken(""); },
        "error-callback": () => { solving.current = false; onToken(""); },
      });
    }).catch(() => {
      onToken("");
      if (gone) return;
      failed.current = true;
      if (tries < 3) wait = setTimeout(() => setTries((n) => n + 1), 3000 * (tries + 1));
    });
    return () => { gone = true; clearTimeout(wait); if (id.current && window.turnstile) window.turnstile.remove(id.current); id.current = null; solving.current = false; };
  }, [locale, action, onToken, tries]);
  useEffect(() => {
    if (!resetKey) return;
    if (id.current && window.turnstile) { if (!solving.current) { solving.current = true; window.turnstile.reset(id.current); } }
    else if (failed.current) setTries((n) => n + 1);
  }, [resetKey]);
  return TURNSTILE_SITE_KEY ? <div ref={box} className="ac-check" /> : null;
}
