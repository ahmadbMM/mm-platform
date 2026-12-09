"use client";

import { useEffect, useRef, useState } from "react";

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

/** Renders the check and reports its token (empty when it expires). `resetKey` asks for a new
 *  check, after a failed sign-in used the last token. */
export default function Turnstile({ locale, onToken, resetKey }: { locale: string; onToken: (t: string) => void; resetKey: number }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  // A script that did not load is fetched again (bug hunt 2026-12-09: one failed load left sign-in and sign-up refusing every
  // try until a reload): a few times on its own, and again whenever the form asks for a new check.
  const [tries, setTries] = useState(0);
  const failed = useRef(false);
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !box.current) return;
    let gone = false, wait: ReturnType<typeof setTimeout> | undefined;
    failed.current = false;
    loadScript().then(() => {
      if (gone || !box.current || !window.turnstile) return;
      id.current = window.turnstile.render(box.current, {
        sitekey: TURNSTILE_SITE_KEY,
        language: TS_LANG[locale] ?? "auto",
        callback: (t: string) => onToken(t),
        "expired-callback": () => onToken(""),
        "error-callback": () => onToken(""),
      });
    }).catch(() => {
      onToken("");
      if (gone) return;
      failed.current = true;
      if (tries < 3) wait = setTimeout(() => setTries((n) => n + 1), 3000 * (tries + 1));
    });
    return () => { gone = true; clearTimeout(wait); if (id.current && window.turnstile) window.turnstile.remove(id.current); id.current = null; };
  }, [locale, onToken, tries]);
  useEffect(() => {
    if (!resetKey) return;
    if (id.current && window.turnstile) window.turnstile.reset(id.current);
    else if (failed.current) setTries((n) => n + 1);
  }, [resetKey]);
  return TURNSTILE_SITE_KEY ? <div ref={box} className="ac-check" /> : null;
}
