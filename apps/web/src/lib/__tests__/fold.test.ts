import { describe, expect, it } from "vitest";
import { askedFor, bestOf, fold, foundAt, matchScore } from "../fold";

// The header's search (2026-12-30): it looked for the letters exactly as typed, so "الغاء" missed "إلغاء", "cancel a ride" missed
// "Can I cancel my booking?" and an article was listed above the answer named after the word.
const rows = [
  { t: "Our coffee stop", x: "Where the ride ends, with lockers beside it." },
  { t: "Can I cancel my booking?", x: "Yes, up to two hours before the ride starts." },
  { t: "كيف يمكنني إلغاء الحجز؟", x: "من صفحة حجوزاتي قبل بدء الجلسة." },
  { t: "Lockers", x: "Rent one for a night or a month. متوفّرة في الكشك" },
  { t: "What is the refund policy?", x: "A cancelled booking is refunded to the card." },
];
const find = (q: string) => {
  const a = askedFor(q);
  return bestOf(rows, (r) => matchScore(a, fold(r.t), fold(r.x))).map((r) => r.t);
};

describe("the header's search", () => {
  it("finds the words typed, in any order and anywhere in an entry", () => {
    expect(find("cancel a ride")).toEqual(["Can I cancel my booking?"]);
    expect(find("booking cancel")).toEqual(["Can I cancel my booking?", "What is the refund policy?"]);
  });
  it("reads Arabic whichever way it is spelled, with or without its article", () => {
    expect(find("الغاء")).toEqual(["كيف يمكنني إلغاء الحجز؟"]);
    expect(find("الغاء حجز")).toEqual(["كيف يمكنني إلغاء الحجز؟"]);
    expect(find("متوفره")).toEqual(["Lockers"]);
  });
  it("lists the entry named after what was typed before one that only mentions it, and takes a plural", () => {
    expect(find("locker")).toEqual(["Lockers", "Our coffee stop"]);
    expect(find("lockers")).toEqual(["Lockers", "Our coffee stop"]);
    expect(find("bookings")).toEqual(["Can I cancel my booking?", "What is the refund policy?"]);
  });
  it("falls back to the entries with the most of the words, and to nothing when half or fewer are there", () => {
    expect(find("what is your refund policy")).toEqual(["What is the refund policy?"]);
    expect(find("gift card")).toEqual([]);
    expect(find("swimming")).toEqual([]);
  });
  it("one or two letters only start a word", () => {
    expect(find("ca")).toEqual(["Can I cancel my booking?", "What is the refund policy?"]);
    expect(find("fe")).toEqual([]);
    expect(find("  ")).toEqual([]);
    expect(find("؟")).toEqual([]);
  });
  it("shows the text from the first word found, in the text's own letters", () => {
    const t = "الخدمات متوفّرة كلّ يوم، ويمكن إلغاء الحجز";
    expect(t.slice(foundAt(t, askedFor("الغاء")))).toMatch(/^إلغاء/);
    expect(foundAt(t, askedFor("swim"))).toBe(-1);
    expect(foundAt("Bikes, helmets and a locker", askedFor("rent lockers"))).toBe(21);
  });
});
