import type { XpKindFacts } from "@/lib/xp/facts";
import type { XpSession } from "@/lib/xp/session";

// A kind's facts first (the owner's pick XD02-A: when, how long, where, price; included and bring): the kind page's
// builder owns this file. This first draft says the two lists staff filled, and nothing for an empty one.

export type XpFactsProps = { facts: XpKindFacts; session?: XpSession | null };

export default function XpFacts({ facts, session }: XpFactsProps) {
  const lines = [...facts.included, ...facts.bring];
  if (!lines.length) return null;
  return <ul className="xp-facts" data-session={session?.id}>{lines.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}
