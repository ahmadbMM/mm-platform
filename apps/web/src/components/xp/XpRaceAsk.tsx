"use client";

import { useEffect, useState } from "react";
// @ts-expect-error -- react-dom ships without type declarations here
import { createPortal } from "react-dom";
import RaceGate, { type PendingRaceReg } from "@/components/account/RaceGate";
import { RACE_QUIET } from "@/components/account/quiet";

// "Have you registered for the race?" the moment a DEFE 5KM Run or KAUST Triathlon place is booked in the steps (the
// booking app opens its race gate as the booked page draws: _pendingRaceReg). The site's own pop-up asks as a page
// loads (RaceGateLoader), and a booking made in place loads none, so the booked screen asks here, once: the same
// question from the same route (/api/account/pending-race-reg), in the same pop-up, for the place just booked. Yes, or
// Done after No, takes it down; the next page load asks again as it always does until the answer is Yes.
// It is drawn straight in the body, as the pop-ups every page asks are: inside the booked screen it came up in a part a
// survey's pop-up had made inert, and could not be answered (review 2026-12-25).
export default function XpRaceAsk({ locale, ids }: { locale: string; ids: string[] }) {
  const [pending, setPending] = useState<PendingRaceReg | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    let live = true;
    try { sessionStorage.removeItem(RACE_QUIET); } catch { /* storage off */ }
    fetch(`/api/account/pending-race-reg?locale=${encodeURIComponent(locale)}`, { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { pending?: PendingRaceReg | null } | null) => { if (live && b?.pending && key.split(",").includes(b.pending.entryId)) setPending(b.pending); })
      .catch(() => { /* the next page asks */ });
    return () => { live = false; };
  }, [key, locale]);
  return pending ? createPortal(<RaceGate {...pending} onDone={() => setPending(null)} />, document.body) : null;
}
