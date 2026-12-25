import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as ktri.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import Medal from "@/components/account/Medal";
import { T as RECORD } from "@/components/account/RideRecord.text";
import { serverLocalize } from "@/i18n/dicts";
import { BADGE_SYS, HELD_ONLY, badgeList, recordRows, type BadgeData } from "../ride-record";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

describe("the Summer Splash Finisher badge", () => {
  it("is given when staff link a result, held only, drawn as the race medal with SPLASH struck on it", () => {
    expect(BADGE_SYS.summer_splash).toEqual(["summer_splash", "blue"]);
    expect(HELD_ONLY.has("summer_splash")).toBe(true);
    const svg = renderToStaticMarkup(createElement(Medal, { icon: "summer_splash", color: "blue" }));
    expect(svg).toContain("bdg-race");
    expect(svg).toMatch(/>SPLASH<\/text>/);
    // six letters take the five-letter width KAUST takes (textLength 21, font size 10)
    expect(svg).toContain('textLength="21"');
    expect(svg).toContain('font-size="10"');
    expect(svg).toContain('fill="#ffb21e"');
    expect(svg).toContain('fill="#ff6a3d"');
    expect(svg).toContain('stop-color="#4fd0f0"');
  });

  it("has its names in English, Arabic and the translated languages", () => {
    expect(RECORD.en.names.summer_splash).toEqual([
      "Summer Splash Finisher",
      "Finished Summer Splash Jeddah 2026",
      "For finishing Summer Splash Jeddah 2026, the 5 KM or the 2 KM. Given when our team links your race result to your account.",
    ]);
    expect(RECORD.ar.names.summer_splash).toEqual([
      "إنجاز سمر سبلاش",
      "إكمال سمر سبلاش جدة 2026",
      "لإكمال سمر سبلاش جدة 2026، سباق 5 كم أو 2 كم. تُمنح عندما يربط فريقنا نتيجتك في السباق بحسابك.",
    ]);
    expect(serverLocalize(RECORD, "ja").names.summer_splash[0]).toBe("Summer Splash 完走");
    expect(serverLocalize(RECORD, "fr").names.summer_splash[2]).toContain("votre résultat de course");
  });

  it("shows only to a rider who holds it", () => {
    const empty: BadgeData = { catalog: [], weeks: null, seasons: [], mine: [] };
    // the catalogue's row as the database holds it (bd_summer_splash): system, not auto, held only
    const catalog: BadgeData["catalog"] = [{ slug: "summer_splash", icon: "summer_splash", color: "blue", system: true, auto: false, held_only: true }];
    const find = (mine: BadgeData["mine"]) =>
      badgeList(recordRows([]), new Map(), { ...empty, catalog, mine }, "2099-12-10", null).find((x) => x.slug === "summer_splash") ?? null;
    expect(find([])).toBeNull();
    expect(find([{ slug: "summer_splash", at: "2026-12-08T10:00:00Z" }] as BadgeData["mine"])).toMatchObject({ on: true, icon: "summer_splash", color: "blue" });
  });
});
