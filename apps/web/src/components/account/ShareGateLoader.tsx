"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import ClubGateLoader from "./ClubGateLoader";
import type { PendingShare, ShareDone } from "./ShareGate";
import { nothingWaits } from "./pending-any";
import { SHARE_QUIET, BUSY, BUSY_RETRY_MS, isQuiet } from "./quiet";

// A Run for Her runner's agreement to share their details with Sela and JYC on every page (the owner,
// 2026-10-06; the booking app's _pendingShare), between the waivers and the post-ride rating:
// WaiverGateLoader mounts this once no waiver waits, and this holds the Defe race question's and the rating's (RaceGateLoader, then RatingGateLoader)
// until it has asked and no run waits, and takes it down again while the pop-up is up. As the waiver
// does, it asks /api/account/pending-share, which answers a signed-out visitor from the cookie alone:
// a signed-out answer is asked again on the next page, a signed-in "nothing to agree" is kept for two
// minutes in this tab (as the waiver's: staff add a runner at the desk while they stand there), and a
// run waiting puts up the pop-up the runner cannot skip. Once it is agreed, the next run (or nothing)
// is asked for at once. The two quiet minutes are the signed-in account's: every sign-in and sign-out
// forgets them (./quiet.ts).
// The pop-up's own code, words and styles are fetched only when it must show (EmergencyGateLoader.tsx says why).
const ShareGate = dynamic<PendingShare & { onDone: (r: ShareDone) => void }>(() => import("./ShareGate").catch(() => import("./ShareGate")).catch(() => ({ default: () => null })), { ssr: false });
const KEY = SHARE_QUIET;
const QUIET_MS = 2 * 60_000;
// For this page load: the runs agreed to (never asked again, even if the database did not stamp
// them), and whether the database cannot record an answer yet (the function is missing until the
// migration is applied): then nobody is held, and the gate stays down until the page is loaded again.
const agreed = new Set<string>();
let off = false;

async function check(locale: string): Promise<PendingShare | typeof BUSY | null> {
  if (off) return null;
  if (isQuiet(KEY)) return null;
  // one read of the bookings for the five pop-ups: its own route is asked only when something could wait (./pending-any.ts)
  if (await nothingWaits("share", KEY, QUIET_MS)) return null;
  try {
    const skip = agreed.size ? `&skip=${encodeURIComponent([...agreed].join(","))}` : "";
    const r = await fetch(`/api/account/pending-share?locale=${encodeURIComponent(locale)}${skip}`, { cache: "no-store", credentials: "same-origin" });
    if (r.status === 429) return BUSY; // the meter is full: not an answer, asked again shortly
    if (!r.ok) return null;
    const b = (await r.json()) as { signedIn?: boolean; pending?: PendingShare | null };
    try {
      if (b.signedIn && !b.pending) sessionStorage.setItem(KEY, String(Date.now() + QUIET_MS));
      else sessionStorage.removeItem(KEY);
    } catch { /* */ }
    return b.pending ?? null;
  } catch { return null; } // offline: the next page asks again
}

export default function ShareGateLoader({ locale }: { locale: string }) {
  const path = usePathname();
  const [pending, setPending] = useState<PendingShare | null>(null);
  const [clear, setClear] = useState(false); // asked, and no run waits: the rating may ask now
  const [retry, setRetry] = useState(0); // bumped to ask again after the meter turned a check away
  const [round, setRound] = useState(0); // bumped once an agreement lands, to ask for the next run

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

  const done = (sessionId: string, r: ShareDone) => {
    if (r !== "stale") agreed.add(sessionId);
    if (r === "absent") off = true;
    try { sessionStorage.removeItem(KEY); } catch { /* */ }
    setPending(null);
    setClear(false); // the rating waits until the next run has been asked for
    setRound((n) => n + 1);
  };

  if (pending) return <ShareGate key={`${pending.sessionId}-${round}`} {...pending} onDone={(r) => done(pending.sessionId, r)} />;
  return clear ? <ClubGateLoader locale={locale} /> : null; // the club or community question, then the Defe race question's and the rating's
}
