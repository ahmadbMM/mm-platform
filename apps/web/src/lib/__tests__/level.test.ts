import { describe, expect, it } from "vitest";
import { lvlClean, lvlSlotsOf, lvlTiersText, lvlView, type LvlWords } from "../level";

const W: LvlWords = {
  tiers: { first: "First-timers", beg: "Beginners", int: "Intermediates", adv: "Advanced", exp: "Experts" },
  diff: ["", "Easy", "Moderate", "Challenging", "Hard", "Very hard"],
  range: "{0} to {1}", pace: "About {0} km/h", suits: "Suitable for", difficulty: "Difficulty", paceK: "Pace", note: "Good to know",
  intl: "en-GB", ar: false,
};
const LVL = { beg: { t: ["first", "beg"], d: 1, p: 20, en: "No clip-in pedals needed.", ar: "لا حاجة لدواسات التثبيت." }, int: { t: ["int", "adv"], d: 3, p: 26 } };
const SAT = JSON.stringify({ _time: "05:45 - 06:15", _lvl: LVL });
const NAMES = { beg: "Beginners’ group", int: "Intermediates’ group" };

describe("who a ride suits (bike_slots._lvl, the booking app's _lvl*)", () => {
  it("keeps only good values, and an empty entry is none", () => {
    expect(lvlClean({ t: ["beg", "nope"], d: 9, p: "200", en: "  a   b " })).toEqual({ t: ["beg"], d: 0, p: 0, ce: "", ca: "", en: "a b", ar: "" });
    expect(lvlClean({ t: [], d: 0 })).toBeNull();
    expect(lvlSlotsOf("jcc", '{"_time":"17:00 - 19:00"}')).toBeNull();
    expect(lvlSlotsOf("saturday", SAT)).toEqual({ _lvl: LVL });
  });

  it("says a run of tiers as a range, else a list", () => {
    expect(lvlTiersText(["int", "beg", "first"], W)).toBe("First-timers to Intermediates");
    expect(lvlTiersText(["beg", "adv"], W)).toBe("Beginners and Advanced");
    expect(lvlTiersText(["int"], W)).toBe("Intermediates");
  });

  it("gives the card one line across the groups, each group its Details row and its pill", () => {
    const v = lvlView("saturday", SAT, W, NAMES)!;
    expect(v.card).toBe("First-timers to Advanced · Easy to Challenging");
    expect(v.max).toBe(3);
    expect(v.facts).toEqual([
      { k: "Beginners’ group", d: 1, v: "First-timers to Beginners · Easy · About 20 km/h", note: "No clip-in pedals needed." },
      { k: "Intermediates’ group", d: 3, v: "Intermediates to Advanced · Challenging · About 26 km/h", note: null },
    ]);
    expect(v.pills).toEqual({ beg: "Easy", int: "Challenging" });
  });

  it("says the card's own words only when every group has them, in the page's language", () => {
    const all = { _lvl: { beg: { ce: "Relaxed", ca: "هادئة" }, int: { ce: "Steady", d: 3 } } };
    expect(lvlView("saturday", all, W)!.card).toBe("Relaxed · Steady");
    expect(lvlView("saturday", all, { ...W, ar: true })!.card).toBe("هادئة · Steady");
    expect(lvlView("saturday", { _lvl: { beg: { ce: "Relaxed", t: ["beg"] }, int: { d: 3 } } }, W)!.card).toBe("Beginners · Challenging");
  });

  it("keeps it off the cards with _lvlh, never off Details; a ride without groups reads 'all'", () => {
    const v = lvlView("jcc", { _lvl: { all: { t: ["first", "beg", "int"], d: 2, p: 15, en: "Bring water" } }, _lvlh: 1 }, W)!;
    expect(v.card).toBeNull();
    expect(v.facts.map((f) => [f.k, f.v])).toEqual([["Suitable for", "First-timers to Intermediates"], ["Difficulty", "Moderate"], ["Pace", "About 15 km/h"], ["Good to know", "Bring water"]]);
    expect(lvlView("jcc", { _lvl: { beg: { d: 2 } } }, W)).toBeNull(); // another ride's groups are not this one's
  });
});
