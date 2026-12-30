import { describe, expect, it } from "vitest";
import { badgeRaces } from "../badge-times";
import { badgeSubject, shareTime } from "../share-picture";
import { SHARE_WORDS } from "@/components/account/BadgeShare.words";

// A race badge's time (2026-12-30; rentals migration 20261230190000, the booking app's _bdgTimeOf): what my_badge_times
// answers becomes each badge's race, and only a linked result with a time offers the time's switch.
describe("a race badge's time", () => {
  const item = (o: Record<string, unknown>) => ({ slug: "kaust_triathlon", rid: 5, event: "KAUST Triathlon", date: "2026-12-04", status: "none", t: null, ...o });
  it("reads the linked time, an ask that waits, and a race with nothing linked", () => {
    expect(badgeRaces({ ok: true, items: [item({ status: "linked", t: "1:23:45" }), item({ slug: "defe_5k", rid: 7, status: "claimed" }), item({ slug: "rm_buildup", rid: 26 })] }))
      .toEqual({ kaust_triathlon: { rid: 5, status: "linked", t: "1:23:45" }, defe_5k: { rid: 7, status: "claimed", t: "" }, rm_buildup: { rid: 26, status: "none", t: "" } });
  });
  it("takes the linked result first where a badge has two posts, and offers nothing for a linked row without a time", () => {
    expect(badgeRaces({ ok: true, items: [item({ rid: 9 }), item({ status: "linked", t: "52:13" })] })).toEqual({ kaust_triathlon: { rid: 5, status: "linked", t: "52:13" } });
    expect(badgeRaces({ ok: true, items: [item({ status: "linked", t: "DNF" })] })).toEqual({});
    expect(badgeRaces({ ok: true, items: [item({ status: "linked", t: null })] })).toEqual({});
  });
  it("is empty for a database without it, a refusal or anything unreadable", () => {
    for (const v of [null, undefined, "x", [], { ok: false, error: "signin" }, { ok: true }, { ok: true, items: [null, { slug: "", rid: 1 }, { slug: "a", rid: "x" }, { slug: "a", rid: 0 }] }]) expect(badgeRaces(v)).toEqual({});
  });
  it("offers the time's switch for a linked result alone", () => {
    const sub = (race: Parameters<typeof badgeSubject>[0]["race"]) => badgeSubject({ slug: "kaust_triathlon", name: "KAUST Triathlon Finisher", icon: "kaust_triathlon", color: "blue", levels: null, lvN: 0, race }, "Badge earned", "");
    expect(shareTime(sub({ rid: 5, status: "linked", t: "1:23:45" }))).toBe("1:23:45");
    expect(shareTime(sub({ rid: 5, status: "claimed", t: "" }))).toBe("");
    expect(shareTime(sub({ rid: 5, status: "none", t: "" }))).toBe("");
    expect(shareTime(sub(null))).toBe("");
    expect(shareTime(sub(undefined))).toBe("");
  });
  it("has its words in every language, none an emoji, with Latin digits", () => {
    for (const w of Object.values(SHARE_WORDS)) {
      for (const k of ["time", "timeLink", "timeFind", "timeWait", "yourTime"] as const) {
        expect(w[k].trim()).not.toBe("");
        expect(/\p{Extended_Pictographic}/u.test(w[k])).toBe(false);
      }
    }
    expect(new Set(Object.values(SHARE_WORDS).map((w) => w.time)).size).toBe(16);
  });
});
