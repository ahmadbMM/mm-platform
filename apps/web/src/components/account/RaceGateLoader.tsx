"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import RatingGateLoader from "./RatingGateLoader";
import type { PendingRaceReg, RaceRegDone } from "./RaceGate";
import { nothingWaits } from "./pending-any";
import { RACE_QUIET, BUSY, BUSY_RETRY_MS, isQuiet } from "./quiet";

// A DEFE 5KM Run runner's "Have you registered for the race?" on every page (the owner, 2026-10-18; the
// booking app's _forceRaceRegPrompt), between the run agreement and the post-ride rating: ShareGateLoader
// mounts this once no run waits for agreement, and this holds the rating's (RatingGateLoader) until it
// has asked and no place waits. It asks /api/account/pending-race-reg, which answers a signed-out visitor
// from the cookie alone; a signed-in "nothing to answer" is kept two minutes in this tab (./quiet.ts), and
// a place waiting puts up the pop-up the runner cannot skip. Yes, or Done after No, asks for the next
// place (or nothing) at once; a place passed with Done is not asked again until the page is loaded again.
// The pop-up's own code, words and styles are fetched only when it must show (EmergencyGateLoader.tsx says why).
const RaceGate = dynamic<PendingRaceReg & { onDone: (r: RaceRegDone) => void }>(() => import("./RaceGate").catch(() => import("./RaceGate")).catch(() => ({ default: () => null })), { ssr: false });
const KEY = RACE_QUIET;
const QUIET_MS = 2 * 60_000;
const passed = new Set<string>();

async function check(locale: string): Promise<PendingRaceReg | typeof BUSY | null> {
  if (isQuiet(KEY)) return null;
  // one read of the bookings for the five pop-ups: its own route is asked only when something could wait (./pending-any.ts)
  if (await nothingWaits("race", KEY, QUIET_MS)) return null;
  try {
    const skip = passed.size ? `&skip=${encodeURIComponent([...passed].join(","))}` : "";
    const r = await fetch(`/api/account/pending-race-reg?locale=${encodeURIComponent(locale)}${skip}`, { cache: "no-store", credentials: "same-origin" });
    if (r.status === 429) return BUSY; // the meter is full: not an answer, asked again shortly
    if (!r.ok) return null;
    const b = (await r.json()) as { signedIn?: boolean; pending?: PendingRaceReg | null };
    try {
      if (b.signedIn && !b.pending) sessionStorage.setItem(KEY, String(Date.now() + QUIET_MS));
      else sessionStorage.removeItem(KEY);
    } catch { /* */ }
    return b.pending ?? null;
  } catch { return null; } // offline: the next page asks again
}

export default function RaceGateLoader({ locale }: { locale: string }) {
  const path = usePathname();
  const [pending, setPending] = useState<PendingRaceReg | null>(null);
  const [clear, setClear] = useState(false); // asked, and no place waits: the rating may ask now
  const [retry, setRetry] = useState(0); // bumped to ask again after the meter turned a check away
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (pending) return;
    let live = true;
    let wait: ReturnType<typeof setTimeout> | undefined;
    check(locale).then((p) => {
      if (!live) return;
      if (p === BUSY) { wait = setTimeout(() => setRetry((k) => k + 1), BUSY_RETRY_MS); return; } // the next pop-ups keep waiting
      if (p) setPending(p);
      setClear(!p);
    });
    return () => { live = false; clearTimeout(wait); };
  }, [path, locale, pending, round, retry]);

  const done = (entryId: string, r: RaceRegDone) => {
    if (r !== "stale") passed.add(entryId);
    try { sessionStorage.removeItem(KEY); } catch { /* */ }
    setPending(null);
    setClear(false);
    setRound((n) => n + 1);
  };

  if (pending) return <RaceGate key={`${pending.entryId}-${round}`} {...pending} onDone={(r) => done(pending.entryId, r)} />;
  return clear ? <RatingGateLoader locale={locale} /> : null;
}
