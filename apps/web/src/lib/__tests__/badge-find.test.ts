import { describe, expect, it } from "vitest";
import { badgeHit } from "@/lib/badge-find";
import { BADGE_FIND_WORDS } from "@/components/account/BadgeFind.words";
import { LOCALE_CODES } from "@/i18n/locales";

const lap = { name: "First Lap", how: "Completed your first circuit ride", levels: [
  { name: "First Lap", how: "Completed your first circuit ride" }, { name: "Podium Regular", how: "Completed 10 rides" }] };
const ar = { name: "أحمد", how: "أكملت أول جولة", levels: null };

describe("the search over the badges", () => {
  it("finds a badge by its name, by how it is earned, and by a level of its ladder", () => {
    for (const q of ["first lap", "LAP", "circuit", "lap circuit", "podium", "10 rides", "", "  "]) expect(badgeHit(lap, q), q).toBe(true);
    for (const q of ["marshal", "lap marshal"]) expect(badgeHit(lap, q), q).toBe(false);
  });
  it("reads Arabic whichever way it is spelled", () => {
    for (const q of ["احمد", "اول جوله"]) expect(badgeHit(ar, q), q).toBe(true);
  });
  it("has its words in every language", () => {
    for (const l of LOCALE_CODES) { expect(BADGE_FIND_WORDS[l].ph, l).toBeTruthy(); expect(BADGE_FIND_WORDS[l].none, l).toBeTruthy(); }
  });
});
