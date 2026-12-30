"use client";

import type { BookSession } from "@/lib/booking";
import type { XpKindApi } from "./XpKindParts";
import type { Prices } from "@/lib/booking";
import type { FlowWords } from "@/components/experiences/flow-words";
import { useRunner } from "./XpRunner";
import { useTri } from "./XpTri";
import { useKtbus } from "./XpKtbus";
import { useT100 } from "./XpT100";
import { useVlap } from "./XpVlap";

// The step a kind with questions of its own adds to the booking (the owner's pick XB02-A, 2026-12-01), or null for a
// kind that asks none (lib/booking-kinds.ts kindStep). One hook, so the booking steps wire a kind's step once: its
// name, its panel, whether it is answered, its Continue, what the booking carries, the review's rows and its pop-ups.
export type XpKindOpts = {
  /** The steps stand on this date with a signed-in account: a kind's step may read what it needs. */
  on: boolean; sel: BookSession | null; locale: string; today: string;
  /** How the page says the date: its name, its day, its time and its place. */
  sess: { name: string; day: string; time: string; place: string };
  /** The account's name changed on a kind's step. */
  onName: (name: string) => void;
  /** The account: a Community member or not, and its height; and the bike types' prices (a triathlon's rental). */
  member: boolean; height: number | null; prices: Prices;
  /** The steps' words in the page's language, read on the server (components/experiences/flow-words.ts): a kind's own
   *  tables hold every language, and the browser is never given them. */
  words: FlowWords;
};

export function useXpKind(o: XpKindOpts): XpKindApi | null {
  const runner = useRunner(o);
  const tri = useTri(o);
  const ktbus = useKtbus(o);
  const t100 = useT100(o);
  const vlap = useVlap(o);
  return runner ?? tri ?? ktbus ?? t100 ?? vlap;
}
