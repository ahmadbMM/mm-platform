"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import TestimonialAskLoader from "./TestimonialAskLoader";
import type { FixGateProps } from "./FixGate";
import { BUSY, BUSY_RETRY_MS, FIX_QUIET, isQuiet } from "./quiet";
import { fixPageFor, onFixPage } from "@/lib/fix-pages";

// Details an account owes always open as a pop-up the rider cannot skip (the booking app's 3ebaf706, the user 2026-11-10:
// "any details or info requested from an account show it as an unskippable pop up, and when showing an error add a button
// that directs to the missing info"): what staff asked the rider to correct, and what the server asks for itself
// (customer_fix_fields through /api/account/pending-fix). The booking app's check-up asks every one of them, so the
// pop-up is the app's own for an ask a page has no box for (its _fixOldHtml): Account check-up, A few details for your
// account, Add details - the first owed detail's own page of My Account on this site (lib/fix-pages.ts), or, for a password
// an account lacks or a key this site does not know, the booking app signed in (/api/account/app-signin), where the
// check-up opens at once - and Log out, the only other way off. On an owed detail's own page it stays away, so the rider
// can put it right there; the next page asks again. No close, no backdrop, no Escape; the rest of the page is inert while it is up.
// It comes once no other pop-up waits (RatingGateLoader mounts it once no ride waits to be rated); nothing owed is kept
// ten minutes in this tab (quiet.ts), and with nothing owed the one-time ask about an old comment may follow.
// A T-shirt size owed (the ask 'shirt', 2026-12-18: a booked ride asks it, lib/shirt.ts; "force them to add the size it's
// not optional") is asked in the pop-up itself: the six sizes and Save (/api/account/shirt), then the check-up asks again.
// The pop-up's own code, words and styles are fetched only when it must show (EmergencyGateLoader.tsx says why).
const FixGate = dynamic<FixGateProps>(() => import("./FixGate").catch(() => import("./FixGate")).catch(() => ({ default: () => null })), { ssr: false });
const QUIET_MS = 10 * 60_000;

async function check(): Promise<string[] | typeof BUSY | null> {
  if (isQuiet(FIX_QUIET)) return [];
  try {
    const r = await fetch("/api/account/pending-fix", { cache: "no-store", credentials: "same-origin" });
    if (r.status === 429) return BUSY;
    if (!r.ok) return null;
    const b = (await r.json()) as { signedIn?: boolean; owed?: number; asks?: unknown };
    if (!b.signedIn) return [];
    const asks = Array.isArray(b.asks) ? b.asks.filter((k): k is string => typeof k === "string") : [];
    const n = asks.length || Number(b.owed) || 0;
    try { if (!n) sessionStorage.setItem(FIX_QUIET, String(Date.now() + QUIET_MS)); else sessionStorage.removeItem(FIX_QUIET); } catch { /* storage off */ }
    return n && !asks.length ? ["?"] : asks;
  } catch { return null; } // offline: the next page asks again
}

export default function FixGateLoader({ locale }: { locale: string }) {
  const path = usePathname();
  // the answer and the page it was asked on: one asked on an owed detail's own page is not trusted on the next page until
  // that page's own answer comes (bug hunt 2026-12-09: a detail just put right there flashed the gate up again)
  const [got, setGot] = useState<{ at: string; list: string[] } | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true, wait: ReturnType<typeof setTimeout> | undefined;
    check().then((n) => {
      if (!live) return;
      if (n === BUSY) { setGot(null); wait = setTimeout(() => setRetry((k) => k + 1), BUSY_RETRY_MS); }
      else setGot(n === null ? null : { at: path ?? "", list: n });
    });
    return () => { live = false; clearTimeout(wait); };
  }, [path, retry]);
  if (got === null) return null;
  const owed = got.list;
  if (owed.length && got.at !== (path ?? "") && onFixPage(got.at, owed)) return null;
  if (!owed.length) return <TestimonialAskLoader locale={locale} />;
  if (onFixPage(path ?? "", owed)) return null;
  return <FixGate locale={locale} to={fixPageFor(owed)} shirt={owed.includes("shirt")} onSaved={() => {
    try { sessionStorage.removeItem(FIX_QUIET); } catch { /* storage off */ }
    setRetry((k) => k + 1);
  }} />;
}
