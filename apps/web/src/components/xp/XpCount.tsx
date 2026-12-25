"use client";

import { useEffect } from "react";
import { visit, visitIn } from "@/lib/funnel";

// Experiences' front page in the nameless count of visits (lib/funnel.ts): seen by somebody signed in, and the first card
// tapped there with its kind of ride. Draws nothing.
const CARDS: [string, string][] = [
  [".xh-next", "ticket"], [".xh-i", "info"], [".xh-hero-w", "night"], [".xh-d", "soon"], [".xh-x", "row"], [".svh-card", "survey"], [".xh-bu", "race"], [".xh-t1", "t100"], [".xh-mch", "shop"],
];
/** The word a tap on the front page is counted as: "row swim"; null for anything that is no card. */
export function cardWord(el: Element): string | null {
  if (!el.closest("a, button")) return null;
  for (const [at, word] of CARDS) {
    const box = el.closest(at), kind = box && /(?:^|\s)ev-([a-z0-9]{1,16})(?:\s|$)/.exec(box.className)?.[1];
    if (box) return kind ? `${word} ${kind}` : word;
  }
  return null;
}

export default function XpCount({ signedIn }: { signedIn: boolean }) {
  useEffect(() => {
    if (!signedIn) return;
    visitIn("here"); // nothing when this visit has already said how
    visit("v_home");
  }, [signedIn]);
  useEffect(() => {
    const tap = (e: MouseEvent) => {
      const el = e.target instanceof Element && e.target.closest(".xh") ? e.target : null, w = el && cardWord(el);
      if (w) visit("v_card", w);
    };
    document.addEventListener("click", tap, true);
    return () => document.removeEventListener("click", tap, true);
  }, []);
  return null;
}
