"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { EmDone } from "./EmergencyGate";
import { useGateCode } from "./gate-code";
import { sayOut } from "@/lib/ahead";
import { releasePage } from "@/lib/pop-once";
import { keepIn, keepSave } from "./keep";
import { EM_QUIET, BUSY, BUSY_RETRY_MS, isQuiet, saidSignedOut, signMark } from "./quiet";
import { forgetUnread } from "./pending-any";
import { isAskScreen } from "@/lib/ask-screen";

// The account's emergency contact on every page (the owner, 2026-10-07: required and unskippable for
// every customer; the booking app's check-up), before every other pop-up: this loader holds a
// Community member's sport question (SportGateLoader, 2026-11-10), which holds the waivers
// (WaiverGateLoader, which holds Run for Her's agreement and the post-ride rating in turn) - until it
// has asked and the account has its contact, and takes them down again while its pop-up is
// up. As the waiver does, it asks /api/account/emergency, which answers a signed-out visitor from the
// cookie alone: a signed-out answer is asked again on the next page, a signed-in "has one" is kept
// for ten minutes in this tab (a contact is not taken off an account on its own), and an account
// without one puts up the pop-up the rider cannot skip. A database that cannot store a contact yet
// (the function is missing until the migration is applied) holds nobody until the page is loaded
// again. The ten quiet minutes are the signed-in account's: every sign-in and sign-out forgets them
// (./quiet.ts).
// A signed-out answer ends the asking for this page (full review 2026-12-24): the pop-ups after this one are all the
// signed-in account's, and each used to ask its own route on every page of every visitor only to hear "signed out" ten
// times over. The next page asks this one route again, and a sign-in loads the page anew.
// The pop-up's own code, words and styles come only when it must show (./gate-code.ts, the same in every loader after this
// one): they were in every page's download for visitors who never sign in. Code that cannot be fetched (offline) shows
// nothing yet: it is asked for again shortly and on the next page, and the pop-ups after this one keep waiting.
const loadGate = () => import("./EmergencyGate");
// So do the loaders after this one, with all they read (2026-12-25): SportGateLoader and the eight behind it are a
// signed-in account's alone, and rode in every page of every visitor, whose asking ends here when nobody is signed in.
const loadNext = () => import("./SportGateLoader");
const KEY = EM_QUIET;
const QUIET_MS = 10 * 60_000;
let off = false;
let opening = true; // no answer yet on this page load

type Need = { two: boolean };
const OUT = "out" as const; // nobody is signed in: nothing after this pop-up asks either
async function check(): Promise<Need | typeof BUSY | typeof OUT | null> {
  if (off) return null;
  if (isQuiet(KEY)) { opening = false; return null; }
  const asked = signMark();
  try {
    const r = await fetch("/api/account/emergency", { cache: "no-store", credentials: "same-origin" });
    if (r.status === 429) return BUSY; // the meter is full: not an answer, asked again shortly
    if (!r.ok) return null;
    const b = (await r.json()) as { signedIn?: boolean; need?: boolean; two?: boolean; absent?: boolean; out?: boolean };
    sayOut(b.out === true); // the links may fetch ahead what the edge keeps for everyone (lib/ahead.ts)
    if (b.absent) off = true;
    try {
      if (b.signedIn && !b.need) sessionStorage.setItem(KEY, String(Date.now() + QUIET_MS));
      else sessionStorage.removeItem(KEY);
    } catch { /* */ }
    const first = opening;
    opening = false;
    if (b.signedIn === false) { saidSignedOut(asked, first); keepIn(); return OUT; } // a sign-in that ran out by itself (quiet.ts); one kept, here or in the booking app, is opened again (keep.ts)
    if (b.signedIn) keepSave();
    return b.signedIn && b.need ? { two: b.two !== false } : null;
  } catch { return null; } // offline: the next page asks again
}

export default function EmergencyGateLoader({ locale }: { locale: string }) {
  const path = usePathname();
  const [need, setNeed] = useState<Need | null>(null);
  const [clear, setClear] = useState(false); // asked, and the account has its contact: the next pop-ups may ask now
  const [retry, setRetry] = useState(0); // bumped to ask again after the meter turned a check away

  // the Ask big screen is a projector, not an account page: it never asks, whoever's browser shows it
  const bare = isAskScreen(path);
  const gate = useGateCode(loadGate, !!need && !bare), next = useGateCode(loadNext, clear && !need && !bare);
  useEffect(() => {
    if (need || bare) return;
    let live = true;
    let wait: ReturnType<typeof setTimeout> | undefined;
    check().then((n) => {
      if (!live) return;
      if (n === BUSY) { wait = setTimeout(() => setRetry((k) => k + 1), BUSY_RETRY_MS); return; } // the next pop-ups keep waiting
      if (n === OUT) { forgetUnread(); setClear(false); return; } // nothing after this asks for the header's dot: it goes here
      if (n) setNeed(n);
      setClear(!n);
    });
    return () => { live = false; clearTimeout(wait); };
  }, [path, need, bare, retry]);

  // The page changed under a pop-up that cannot be skipped (Back, or a link tapped just before it came up): each pop-up made
  // the page of its own moment inert, so the new one is made so here, or Tab went on behind it. It is given back once the
  // last pop-up closes. The country search and dialogs open over a pop-up: they are left alone.
  useEffect(() => {
    const all = Array.from(document.body?.children ?? []);
    if (!all.some((el) => el.matches(".rg-gate"))) return;
    const made = all.filter((el) => !el.matches(".rg-gate, .cpk-back, dialog, script") && !el.hasAttribute("inert"));
    for (const el of made) el.setAttribute("inert", "");
    releasePage(null, made);
  }, [path]);

  const done = (r: EmDone) => {
    if (r === "absent") off = true;
    try { sessionStorage.setItem(KEY, String(Date.now() + QUIET_MS)); } catch { /* */ }
    setNeed(null);
    setClear(true);
  };

  if (bare) return null;
  if (need) return gate && <gate.default two={need.two} onDone={done} />;
  return clear && next ? <next.default locale={locale} /> : null;
}
