import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import MembersArea from "@/components/club/MembersArea";
import TitleLadder from "@/components/club/TitleLadder";
import { RIDER_TITLE_WORDS, riderTitleWords, say } from "@/components/club/RiderTitles.words";
import { clubSchema } from "@/content/pages/club";
import { LOCALE_CODES } from "@/i18n/locales";
import { memberArea, type MemberTitle } from "../members";
import type { RecordSession } from "../ride-record";
import { RIDER_TITLES, rideCount, riderTitle } from "../rider-titles";

// The booking app's five titles by rides completed, on the Club page and on a member's card (the owner's pick 101, 2026-12-30).
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

describe("the title a number of rides holds", () => {
  it("changes at 3, 10, 25 and 50 rides, as the booking app's does", () => {
    expect([0, 2, 3, 9, 10, 24, 25, 49, 50, 400].map((n) => riderTitle(n).key)).toEqual(
      ["newcomer", "newcomer", "regular", "regular", "pro", "pro", "elite", "elite", "legend", "legend"]);
  });
  it("says how many rides are left to the next, and how far along the way; nothing after the last", () => {
    expect(riderTitle(0).next).toEqual({ key: "regular", need: 3, pct: 0 });
    expect(riderTitle(6).next).toEqual({ key: "pro", need: 4, pct: 43 });
    expect(riderTitle(49).next).toEqual({ key: "legend", need: 1, pct: 96 });
    expect(riderTitle(50).next).toBeNull();
  });
});

describe("the rides counted", () => {
  const row = (id: string, sid: string, over: object = {}) => ({ id, session_id: sid, session_date: "2026-10-10", status: "done", queue_num: 1, paid: true, price: 0, ...over });
  const S = (kind: RecordSession["kind"], freeRide = false): RecordSession => ({ kind, freeRide });
  it("are sessions on a bike, a party one of them, unpaid and unfinished ones left out, the community's own among them", () => {
    const sessions = new Map([["a", S("saturday", true)], ["b", S("jcc")], ["c", S("swim")], ["d", S("jcc")], ["e", S("fri", true)]]);
    const rows = [row("1", "a", { paid: false }), row("2", "a", { queue_num: 2, paid: false }), row("3", "b"), row("4", "c"), row("5", "d", { paid: false }), row("6", "e", { status: "waiting" })];
    expect(rideCount(rows, sessions)).toEqual({ rides: 2, group: 1 });
    expect(rideCount([], new Map())).toEqual({ rides: 0, group: 0 });
  });
});

describe("the words", () => {
  it("are there in every language, with their values", () => {
    for (const l of LOCALE_CODES) {
      const w = RIDER_TITLE_WORDS[l];
      expect(Object.values(w.names).every((x) => x.trim()), l).toBe(true);
      for (const n of [1, 2, 3, 7, 15, 25]) {
        expect(say(w.toNext, n, l, String(n), "X"), l).toContain("X");
        expect(say(w.toNext, n, l, String(n), "X") + say(w.from, n, l, String(n)), l).not.toMatch(/[{}]/);
      }
    }
    expect([1, 2, 4, 15].map((n) => say(riderTitleWords("ar").toNext, n, "ar", String(n), "النخبة"))).toEqual(
      ["جولة واحدة للوصول إلى النخبة", "جولتان للوصول إلى النخبة", "4 جولات للوصول إلى النخبة", "15 جولة للوصول إلى النخبة"]);
    expect(say(riderTitleWords("en").toNext, 1, "en", "1", "Pro")).toBe("1 more ride to Pro");
  });
  it("upTo is the last ride before the second title", () => {
    expect(RIDER_TITLES[1].at).toBe(3);
    expect(riderTitleWords("en").upTo).toBe("Up to 2 rides");
  });
  it("the Club page's answer gives every title with its own number", () => {
    const faq = clubSchema.sections.find((s) => s.id === "faq")!.fields.find((f) => f.id === "items") as unknown as { def: { q: { en: string }; a: { en: string; ar: string } }[] };
    const a = faq.def.find((x) => x.q.en === "How do titles work?")!.a;
    for (const l of ["en", "ar"] as const) {
      expect([...a[l].matchAll(/\d+/g)].map((m) => Number(m[0]))).toEqual(RIDER_TITLES.slice(1).map((x) => x.at));
      for (const x of RIDER_TITLES) expect(a[l]).toContain(l === "ar" ? RIDER_TITLE_WORDS.ar.names[x.key].replace(/^ال/, "") : RIDER_TITLE_WORDS.en.names[x.key]);
    }
  });
});

describe("the Club page says no reward worth money", () => {
  it("in its built-in words, English and Arabic", () => {
    const said = JSON.stringify(clubSchema);
    expect(said).not.toMatch(/credit|tune-up|birthday|guest pass|priority|fitting|store wall|early access|رصيد|أولوية|مكافأة/i);
  });
});

describe("drawn", () => {
  it("the ladder: five titles in order, each with its rides", () => {
    const html = renderToStaticMarkup(createElement(TitleLadder, { locale: "en" }));
    expect([...html.matchAll(/<strong>([^<]+)<\/strong><span>([^<]+)</g)].map((m) => [m[1], m[2]])).toEqual(
      [["Newcomer", "Up to 2 rides"], ["Regular", "From 3 rides"], ["Pro", "From 10 rides"], ["Elite", "From 25 rides"], ["Legend", "From 50 rides"]]);
  });
  const a = memberArea({ status: 200, data: { ok: true, member: true, first_name: "Sara", credits: 240, tier: 1, next: 500, rides: 9, group_rides: 4, last: [], upcoming: [] }, message: "" });
  const card = (count: { rides: number; group: number } | null, title: MemberTitle | null = null) => {
    if (!a.ok || !a.member) throw new Error("not a member");
    return renderToStaticMarkup(createElement(MembersArea, { locale: "en", L: "en", area: a, count, title, nameOf: () => "Ride", bookAt: () => "/", today: "2026-12-30", empty: "None" }));
  };
  it("a member's card: their rides, their title and what is left to the next", () => {
    const html = card({ rides: 6, group: 5 });
    expect(html).toContain('<span class="club-pill">Regular</span>');
    expect(html).toContain('<span class="club-cardviz-label">rides</span><strong class="club-cardviz-num">6</strong>');
    expect(html).toContain("<strong>Regular</strong> · 4 more rides to Pro");
    expect(html).toContain("<span>6 rides</span><span>5 community rides</span>");
    expect(html).not.toMatch(/credit/i);
  });
  it("the title the team gives is named apart from the card's: a member without one is not told they have no title", () => {
    const none = card({ rides: 6, group: 5 }, { hidden: false, title: null });
    expect(none).toContain('<span class="club-pill">Regular</span>');
    expect(none).toContain("You do not have a Community title yet.");
    expect(none).toContain("Choose your Community title");
    expect(none).not.toMatch(/You do not have a title yet|Choose your title/);
    const held = card({ rides: 6, group: 5 }, { hidden: false, title: { name: "Early Bird", nameAr: "", color: "" } });
    expect(held).toContain("<span>Your Community title: </span>");
    expect(held).toContain("Early Bird");
    expect(held).not.toContain("Your title");
  });
  it("the last title has nothing left to reach, and an unread count says no number and no title", () => {
    expect(card({ rides: 61, group: 5 })).not.toContain("club-mine-next");
    const html = card(null);
    expect(html).not.toMatch(/club-pill|club-cardviz-num|club-mine-next/);
    expect(html).toContain("Sara");
  });
});
