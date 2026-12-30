import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as summer-splash.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import Medal from "@/components/account/Medal";
import { T as RECORD } from "@/components/account/RideRecord.text";
import { serverLocalize } from "@/i18n/dicts";
import { BADGE_SYS, HELD_ONLY, badgeList, recordRows, type BadgeData } from "../ride-record";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// Drove the MicroVan (the booking app, 2026-12-30; rentals migration 20261230160000): given by staff for driving the van,
// held only, with the van drawn on its medal.
describe("the Drove the MicroVan badge", () => {
  it("is drawn as the van itself: black, the green M and stripe, its lettering, two wheels, MICROVAN under it", () => {
    expect(BADGE_SYS.microvan).toEqual(["microvan", "green"]);
    expect(HELD_ONLY.has("microvan")).toBe(true);
    const svg = renderToStaticMarkup(createElement(Medal, { icon: "microvan", color: "green" }));
    expect(svg).toContain("bdg-van");
    expect(svg).toContain('fill="#161616"');
    expect(svg).toContain('stroke="#19f08f"');
    expect(svg).toMatch(/>micro<\/text>.*>mobility<\/text>.*>MICROVAN<\/text>/);
    expect(svg.match(/r="2\.7"/g)).toHaveLength(2);
    expect(svg).not.toContain("<g");
  });

  it("has its names in English, Arabic and the translated languages", () => {
    expect(RECORD.en.names.microvan).toEqual(["Drove the MicroVan","Drive the MicroVan.","For taking the wheel of the MicroVan, MicroMobility’s black and green van. Given by our team."]);
    expect(RECORD.ar.names.microvan).toEqual(["قيادة المايكروفان","قيادة فان مايكروموبيليتي.","لمن تولّى قيادة المايكروفان، فان مايكروموبيليتي الأسود والأخضر. يمنحه فريقنا."]);
    for (const l of ["fr", "es", "pt", "de", "id", "ms", "tl", "ru", "zh", "ja", "hi", "ne", "bn", "ur"]) {
      const n = serverLocalize(RECORD, l).names.microvan;
      for (const i of [0, 1, 2]) { expect(n[i], `${l} ${i}`).toContain("MicroVan"); expect(n[i], `${l} ${i}`).not.toBe(RECORD.en.names.microvan[i]); }
    }
  });

  it("shows only to a rider who holds it", () => {
    const empty: BadgeData = { catalog: [], weeks: null, seasons: [], mine: [] };
    const catalog: BadgeData["catalog"] = [{ slug: "microvan", icon: "microvan", color: "green", system: true, auto: false, held_only: true }];
    const find = (mine: BadgeData["mine"]) =>
      badgeList(recordRows([]), new Map(), { ...empty, catalog, mine }, "2099-12-10", null).find((x) => x.slug === "microvan") ?? null;
    expect(find([])).toBeNull();
    expect(find([{ slug: "microvan", at: "2026-12-30T10:00:00Z" }] as BadgeData["mine"])).toMatchObject({ on: true, icon: "microvan", color: "green" });
  });
});
