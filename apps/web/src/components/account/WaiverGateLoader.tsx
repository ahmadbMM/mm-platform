"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import ShareGateLoader from "./ShareGateLoader";
import type { PendingWaiver, WaiverDone } from "./WaiverGate";
import { nothingWaits } from "./pending-any";
import { WAIVER_QUIET, BUSY, BUSY_RETRY_MS, isQuiet } from "./quiet";

// A desk-added booking's waiver on every page (the owner, 2026-10-04), before the post-ride rating:
// the booking app asks for every waiver first and the rating after (_forceRatingPrompt), so this
// loader holds the next pop-ups - a Run for Her runner's agreement to share their details
// (ShareGateLoader, 2026-10-06), which holds the rating's (RatingGateLoader) in turn - until it has
// asked and nothing waits, and takes them down again while a waiver is up. As the rating does, it
// asks /api/account/pending-waiver, which answers a signed-out visitor from the cookie alone: a
// signed-out answer is asked again on the next page, a signed-in "nothing to agree" is kept for two
// minutes in this tab (shorter than the rating's ten: staff add a rider at the desk while they stand
// there), and a ride waiting puts up the pop-up the rider cannot skip. Once it is agreed, the next
// ride (or nothing) is asked for at once.
// The two quiet minutes are the signed-in account's: every sign-in and sign-out forgets them (./quiet.ts).
// The pop-up's own code, words and styles are fetched only when it must show (EmergencyGateLoader.tsx says why).
const WaiverGate = dynamic<PendingWaiver & { onDone: (r: WaiverDone) => void }>(() => import("./WaiverGate").catch(() => import("./WaiverGate")).catch(() => ({ default: () => null })), { ssr: false });
const KEY = WAIVER_QUIET;
const QUIET_MS = 2 * 60_000;
// For this page load: the rides agreed to (never asked again, even if the database did not stamp
// them), and whether the database cannot record an answer yet (the function is missing until the
// migration is applied): then nobody is held, and the gate stays down until the page is loaded again.
const agreed = new Set<string>();
let off = false;

async function check(locale: string): Promise<PendingWaiver | typeof BUSY | null> {
  if (off) return null;
  if (isQuiet(KEY)) return null;
  // one read of the bookings for the five pop-ups: its own route is asked only when something could wait (./pending-any.ts)
  if (await nothingWaits("waiver", KEY, QUIET_MS)) return null;
  try {
    const skip = agreed.size ? `&skip=${encodeURIComponent([...agreed].join(","))}` : "";
    const r = await fetch(`/api/account/pending-waiver?locale=${encodeURIComponent(locale)}${skip}`, { cache: "no-store", credentials: "same-origin" });
    if (r.status === 429) return BUSY; // the meter is full: not an answer, asked again shortly
    if (!r.ok) return null;
    const b = (await r.json()) as { signedIn?: boolean; pending?: PendingWaiver | null };
    try {
      if (b.signedIn && !b.pending) sessionStorage.setItem(KEY, String(Date.now() + QUIET_MS));
      else sessionStorage.removeItem(KEY);
    } catch { /* */ }
    return b.pending ?? null;
  } catch { return null; } // offline: the next page asks again
}

export default function WaiverGateLoader({ locale }: { locale: string }) {
  const path = usePathname();
  const [pending, setPending] = useState<PendingWaiver | null>(null);
  const [clear, setClear] = useState(false); // asked, and no waiver waits: the next pop-ups may ask now
  const [retry, setRetry] = useState(0); // bumped to ask again after the meter turned a check away
  const [round, setRound] = useState(0); // bumped once a waiver lands, to ask for the next ride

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

  const done = (sessionId: string, r: WaiverDone) => {
    if (r !== "stale") agreed.add(sessionId);
    if (r === "absent") off = true;
    try { sessionStorage.removeItem(KEY); } catch { /* */ }
    setPending(null);
    setClear(false); // the next pop-ups wait until the next ride's waiver has been asked for
    setRound((n) => n + 1);
  };

  // a Blood Donation event's donor and visitor rows are agreed one after the other: each role is skipped on its own
  if (pending) return <WaiverGate key={`${pending.sessionId}-${round}`} {...pending} onDone={(r) => done(pending.role ? `${pending.sessionId}.${pending.role}` : pending.sessionId, r)} />;
  return clear ? <ShareGateLoader locale={locale} /> : null;
}
