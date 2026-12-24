import type { PendingAny, PendingGate } from "@/lib/pending-any";
import { authGen } from "./quiet";

// One question for the five pop-ups every page asks for (the waiver, the agreement to share, the club question, the
// race registration, the rating): /api/account/pending reads the account's bookings once and says which could have
// something waiting, and the loaders, which ask one after the other, share that answer - where each asked its own
// route and every one of those downloaded the whole booking history again (full review 2026-12-24). A pop-up whose
// answer is "nothing" keeps its quiet window as its own route's answer did; one that could have something asks its
// own route as before, and so does every pop-up when this gave no answer (offline, the meter, an older deploy).
// The answer is kept a few seconds only - long enough for the chain of loaders on one page - and never across a
// sign-in or a sign-out (./quiet.ts authGen).
type Answer = { signedIn?: boolean; any?: Partial<PendingAny> };
const LIFE_MS = 5_000;
let kept: { at: number; gen: string; p: Promise<Answer | null> } | null = null;

function ask(): Promise<Answer | null> {
  const gen = authGen();
  if (kept && kept.gen === gen && Date.now() - kept.at < LIFE_MS) return kept.p;
  const p: Promise<Answer | null> = fetch("/api/account/pending", { cache: "no-store", credentials: "same-origin" })
    .then(async (r) => (r.ok ? ((await r.json()) as Answer | null) : null))
    .catch(() => null);
  const mine = { at: Date.now(), gen, p };
  kept = mine;
  void p.then((a) => { if (!a && kept === mine) kept = null; }); // no answer is not kept
  return p;
}

/** For tests: forget the answer kept. */
export function forgetPendingAny(): void { kept = null; }

/** True when the shared answer already says this pop-up has nothing to ask - signed out, or signed in with nothing
 *  waiting (its quiet window is then written, as its own route's answer would have) - so its own route need not be
 *  asked. False when it could have something, or when there was no answer: the pop-up then asks its own route. */
export async function nothingWaits(gate: PendingGate, key: string, quietMs: number): Promise<boolean> {
  const a = await ask();
  if (!a || typeof a.signedIn !== "boolean") return false;
  if (!a.signedIn) {
    try { sessionStorage.removeItem(key); } catch { /* */ }
    return true;
  }
  if (!a.any || a.any[gate] !== false) return false;
  try { sessionStorage.setItem(key, String(Date.now() + quietMs)); } catch { /* */ }
  return true;
}
