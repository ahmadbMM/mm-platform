import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as tickets.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import RidePhotos, { PHOTOS_WORD } from "@/components/booking/RidePhotos";
import { LOCALE_CODES } from "@/i18n/locales";
import { gpxDay, isGpx, smallGpx } from "../gpx-proof";
import { albumsOf } from "../ride-photos";

const render = renderUntyped as (el: ReactElement) => string;

describe("a past booking's Photos (customer_ride_albums)", () => {
  it("reads the account's sessions' https addresses, and nothing from a refusal", () => {
    expect([...albumsOf({ ok: true, items: { a: "https://photos.example/x", b: "http://photos.example/x", c: "javascript:alert(1)", d: 'https://x"y', e: null } })]).toEqual([["a", "https://photos.example/x"]]);
    for (const v of [null, undefined, "x", { ok: false, items: { a: "https://x.example" } }, { ok: true }, { ok: true, items: [] }]) expect(albumsOf(v).size).toBe(0);
  });
  it("is a link in a tab of its own, in every language, and nothing without an address", () => {
    expect(render(createElement(RidePhotos, { href: "https://photos.example/x", locale: "ar", className: "bk-sfy" })))
      .toBe('<a class="bk-sfy" href="https://photos.example/x" target="_blank" rel="noopener noreferrer">الصور</a>');
    expect(render(createElement(RidePhotos, { href: undefined, locale: "en", className: "x" }))).toBe("");
    for (const l of LOCALE_CODES) expect(PHOTOS_WORD[l], l).toBeTruthy();
  });
});

describe("a GPX file as a proof (gpx-proof.ts; the file itself is read in leaderboard.spec.ts)", () => {
  it("is told by its name or its type", () => {
    expect([isGpx({ name: "Ride.GPX", type: "" }), isGpx({ name: "x", type: "application/gpx+xml" }), isGpx({ name: "a.pdf", type: "application/pdf" })]).toEqual([true, true, false]);
  });
  it("fills a day in the last five years only", () => {
    expect(gpxDay("2026-12-19", "2026-12-25")).toBe("2026-12-19");
    for (const d of ["", "2026-12-26", "2021-12-24"]) expect(gpxDay(d, "2026-12-25"), d).toBeNull();
    expect(gpxDay("2023-02-28", "2028-02-29")).toBe("2023-02-28");
  });
  it("written smaller keeps each part's first and last point", () => {
    const seg = (n: number, a: number) => Array.from({ length: n }, (_, i) => [a + i / 1e5, 39, "2026-12-19T03:00:00Z"] as [number, number, string]);
    const x = smallGpx({ km: 1, day: "", n: 20002, segs: [seg(20000, 21), seg(2, 22)] });
    const n = x.match(/<trkpt /g)!.length;
    expect(n).toBeLessThan(9000); expect(n).toBeGreaterThan(6000);
    expect(x).toContain('lat="21"'); expect(x).toContain('lat="21.19999"'); expect(x).toContain('lat="22.00001"');
    expect(smallGpx({ km: 1, day: "", n: 2, segs: [[[1, 2, "<x>"], [3, 4, ""]]] })).not.toContain("time");
  });
});
