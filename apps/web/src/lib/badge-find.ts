import { fold, wordsOf } from "./fold";

// The search over the badges on My Account (the user, 2027-01-01: "to search for the name of the badge or the description
// too"), as the booking app's _mrBdgHit: every word typed is in the badge's name or in how it is earned, a ladder's levels too.
type Said = { name: string; how: string };
export function badgeHit(b: Said & { levels: Said[] | null }, q: string): boolean {
  const text = fold([b, ...(b.levels ?? [])].map((x) => `${x.name} ${x.how}`).join(" "));
  return wordsOf(q).every((w) => text.includes(w));
}
