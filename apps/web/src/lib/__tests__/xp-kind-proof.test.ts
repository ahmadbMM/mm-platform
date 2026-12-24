import { describe, expect, it } from "vitest";
import type { TmCard } from "../testimonials";
import { quotesOf, ratingMinOf, ratingOf, ratingsAfter, XP_QUOTE_MAX } from "../xp/kind-proof";

// The proof a kind's page shows (lib/xp/kind-proof.ts; the owner's picks XD05-D and XF10): the kind's own average only
// once enough ratings stand behind it, and riders' published words with nothing of who wrote them.

describe("a kind's average (xp_kind_ratings)", () => {
  const data = [{ kind: "jcc", avg: 4.83, enough: true }, { kind: "yoga", avg: null, enough: false }, { kind: "swim", avg: "4.2", enough: true }, { kind: "saturday", avg: 4.9, enough: false }];
  it("is said with one decimal only when the database says there are enough", () => {
    expect(ratingOf(data, "jcc")).toBe(4.8);
    expect(ratingOf(data, "swim")).toBe(4.2);
    expect(ratingOf(data, "yoga")).toBeNull();
    expect(ratingOf(data, "saturday")).toBeNull();
    expect(ratingOf(data, "paint")).toBeNull();
  });
  it("is nothing for an answer that is not the function's", () => {
    for (const bad of [null, undefined, {}, "x", [{ kind: "jcc", avg: 9, enough: true }], [{ kind: "jcc", avg: "x", enough: true }], [null]]) expect(ratingOf(bad, "jcc")).toBeNull();
  });
});

describe("a ratings read that failed", () => {
  const held = [{ kind: "jcc", avg: 4.8, enough: true }];
  it("reads as none only when the database has no such function; any other refusal keeps the copy held", () => {
    expect(ratingsAfter({ status: 404, code: "PGRST202" }, held)).toEqual([]);
    expect(ratingsAfter({ status: 404 }, held)).toEqual([]);
    for (const status of [401, 403, 408, 429, 500, 503, 0]) expect(ratingsAfter({ status, code: "" }, held), String(status)).toBe(held);
    expect(ratingsAfter({ status: 429 }, null)).toBeNull();
  });
  it("sends staff's fewest ratings only as a whole number from 5 to 1000", () => {
    expect([5, 20, 50, 1000].map(ratingMinOf)).toEqual([5, 20, 50, 1000]);
    for (const bad of [0, 4, 1001, 7.5, NaN, "30", null, undefined]) expect(ratingMinOf(bad), String(bad)).toBe(20);
  });
});

describe("riders' words, unnamed (quotesOf)", () => {
  const card = (o: Partial<TmCard> & { id: number }): TmCard => ({
    about: "saturday", stars: 5, body: "Best start to a Saturday.", lang: "en", name: "Sara Khalid", since: { year: 2024, rides: 31 }, photo: true, featured: false, publishedAt: "2026-11-03T10:00:00Z", ...o,
  });
  it("takes the words and the month alone: never a name, a photo, a since line or a count", () => {
    const out = quotesOf([card({ id: 1 })], "saturday", "en");
    expect(out).toEqual([{ text: "Best start to a Saturday.", when: "November 2026" }]);
    expect(Object.keys(out[0]).sort()).toEqual(["text", "when"]);
    expect(JSON.stringify(out)).not.toMatch(/Sara|Khalid|2024|31/);
  });
  it("gives two at most: those about this kind of session, staff's featured ones first, then the newest", () => {
    const items = [
      card({ id: 1, body: "One.", publishedAt: "2026-09-01T00:00:00Z" }),
      card({ id: 2, body: "Two, featured.", featured: true, publishedAt: "2026-08-01T00:00:00Z" }),
      card({ id: 3, body: "Three, newest.", publishedAt: "2026-11-20T00:00:00Z" }),
      card({ id: 4, body: "About a session.", about: "session" }),
      card({ id: 5, body: "About the workshop.", about: "workshop" }),
    ];
    expect(quotesOf(items, "saturday", "en").map((q) => q.text)).toEqual(["Two, featured.", "Three, newest."]);
    expect(quotesOf(items, "wed", "en")).toHaveLength(2); // the Wednesday ride reads the community ride's
    expect(quotesOf(items, "jcc", "en").map((q) => q.text)).toEqual(["About a session."]);
    expect(quotesOf(items, "event", "en")).toEqual([]);
  });
  it("shows none on a session without bikes, a long one nowhere, and each page its own language", () => {
    const items = [card({ id: 1 }), card({ id: 2, about: "session" }), card({ id: 3, body: "x".repeat(XP_QUOTE_MAX + 1) }), card({ id: 4, lang: "ar", body: "أجمل بداية ليوم السبت." })];
    for (const kind of ["yoga", "swim", "paint", "farm", "workshop", "blood"] as const) expect(quotesOf(items, kind, "en")).toEqual([]);
    expect(quotesOf(items, "saturday", "en").map((q) => q.text)).toEqual(["Best start to a Saturday."]);
    expect(quotesOf(items, "saturday", "ar").map((q) => q.text)).toEqual(["أجمل بداية ليوم السبت."]);
    expect(quotesOf(items, "saturday", "ar")[0].when).not.toMatch(/[٠-٩]/);
    expect(quotesOf(items, "saturday", "de").map((q) => q.text)).toEqual(["Best start to a Saturday."]); // reads the English ones
    expect(quotesOf([card({ id: 9, publishedAt: null })], "saturday", "en")).toEqual([]); // no month to sign it with
  });
});
