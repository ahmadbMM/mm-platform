"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import { isAskScreen } from "@/lib/ask-screen";
import { riyadhDay } from "@/lib/birthday";
import { BDAY_SEEN, authGen, isQuiet } from "./quiet";

// The birthday week on every page (the user, 2026-11-15: "in birthday week of the customer make the screen throw
// confetti from the top to the bottom of the page everytime he opens the website"; the booking app's _bdfx does the
// same). Confetti falls from the top of the screen out past the bottom, with a "Happy birthday, {name}!" line in the
// middle, for a signed-in account in the three days either side of its birthday (lib/birthday.ts). It plays once each
// time the site is opened - a page loaded, a sign-in (the page reloads), and the site brought back after half an hour
// away - not on every page of a visit, and never on the Ask big screen (a projector). It asks /api/account/birthday,
// which reads the account on the server: the answer is kept for the day in this tab (BDAY_SEEN, which every sign-in
// and sign-out forgets, ./quiet.ts), so the database is read once a day. Taps go through it and it is gone in a few
// seconds; with reduced motion on, the line comes alone. What draws them (BirthdayPlay.tsx) is fetched only when it plays.
const BirthdayPlay = dynamic<{ first: string; onEnd: () => void }>(() => import("./BirthdayPlay").catch(() => ({ default: () => null })), { ssr: false });
const AWAY_MS = 30 * 60_000;
type Seen = { day: string; on: boolean; first: string; gen?: string };

function kept(): Seen | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(BDAY_SEEN) || "null") as Seen | null;
    // kept under another sign-in (a sign-out or sign-in in another tab): not this account's answer
    return v && typeof v.day === "string" && v.gen === authGen() ? v : null;
  } catch { return null; }
}

/** The first name to wish, or "" for nothing to play. */
async function look(): Promise<string> {
  isQuiet(BDAY_SEEN); // a booking-app hand-over (?handoff=done) forgets every kept answer first, as a sign-in does
  const day = riyadhDay(), k = kept();
  if (k && k.day === day) return k.on ? k.first : "";
  try {
    const r = await fetch("/api/account/birthday", { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) return "";
    const b = (await r.json()) as { signedIn?: boolean; on?: boolean; day?: string; first?: string; error?: string };
    try {
      if (b.signedIn && !b.error) sessionStorage.setItem(BDAY_SEEN, JSON.stringify({ day: b.day || day, on: !!b.on, first: b.first || "", gen: authGen() }));
      else sessionStorage.removeItem(BDAY_SEEN);
    } catch { /* storage off: asked again next time */ }
    return b.signedIn && b.on && b.first ? b.first : "";
  } catch { return ""; } // offline: the next open asks again
}

export default function BirthdayConfetti() {
  const bare = isAskScreen(usePathname());
  const [play, setPlay] = useState<{ first: string; at: number } | null>(null);

  useEffect(() => {
    if (bare) return;
    let live = true, away = 0;
    const go = () => look().then((first) => { if (live && first) setPlay({ first, at: Date.now() }); });
    go();
    const vis = () => {
      if (document.visibilityState === "hidden") { away = Date.now(); return; }
      if (away && Date.now() - away >= AWAY_MS) go();
      away = 0;
    };
    document.addEventListener("visibilitychange", vis);
    return () => { live = false; document.removeEventListener("visibilitychange", vis); };
  }, [bare]);

  if (!play || bare) return null;
  return <BirthdayPlay key={play.at} first={play.first} onEnd={() => setPlay(null)} />;
}
