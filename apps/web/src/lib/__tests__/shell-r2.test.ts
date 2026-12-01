import { describe, expect, it } from "vitest";
import { alsoCount, alsoHref, alsoShown, inMarketplace } from "@/lib/shell-r2";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (p: string) => readFileSync(join(__dirname, p), "utf8");

// Store + Marketplace round 2, the shell (staging, 2026-12-01): G01's page test, B09-A's line, B01-D's Shop menu.
describe("G01: a Marketplace page", () => {
  it("is /marketplace and everything under it, in any language", () => {
    for (const p of ["/marketplace", "/marketplace/12", "/ar/marketplace", "/en/marketplace/sell", "/bn/marketplace/inbox", "/marketplace?q=helmet"]) expect(inMarketplace(p)).toBe(true);
    for (const p of ["/", "/store", "/store/marketplace", "/marketplaces", "/ar/store/bike", "/returns"]) expect(inMarketplace(p)).toBe(false);
  });
  it("the footer keeps its store parts behind the page test, and its legal line and SBC badge outside it", () => {
    const f = src("../../components/site/SiteFooter.tsx");
    expect(f.match(/<FootShopOnly>/g)?.length).toBe(2);
    expect(f.indexOf("mm-foot-sbc")).toBeLessThan(f.lastIndexOf("<FootShopOnly>"));
    expect(f).toContain('{legalLine.length > 0 && <p className="mm-foot-legal">');
  });
});

describe("B09-A: the Also line", () => {
  it("leads to the other part with the same words", () => {
    expect(alsoHref("market", " road bike ")).toBe("/marketplace?q=road%20bike");
    expect(alsoHref("store", "خوذة")).toBe(`/store?q=${encodeURIComponent("خوذة")}`);
    expect(alsoHref("store", "x".repeat(100))).toBe(`/store?q=${"x".repeat(80)}`);
  });
  it("shows only for words and at least one match", () => {
    expect(alsoShown("helmet", 3)).toBe(true);
    expect(alsoShown("helmet", 0)).toBe(false);
    expect(alsoShown("helmet", null)).toBe(false);
    expect(alsoShown("h", 5)).toBe(false);
    expect(alsoShown("  ", 5)).toBe(false);
  });
});

describe("B01-D: the Shop menu", () => {
  it("replaces Store and Marketplace only while the site's own store is open", () => {
    const n = src("../../components/site/SiteNav.tsx");
    expect(n).toContain('const header = shop ? HEADER.filter((k) => k !== "marketplace").map((k) => (k === "store" ? "shop" : k)) : HEADER;');
    expect(n).toContain('aria-expanded={menu === "shop"} aria-controls="mm-nav-shop"');
    expect(n).not.toContain("mm-nav-links-8s");
  });
});

describe("B08-A: My Account's Shopping and Selling groups", () => {
  it("are drawn with the store open, Selling only while the Marketplace is on", () => {
    const a = src("../../app/[locale]/account/[[...part]]/page.tsx");
    expect(a).toContain('{ id: "shopping", title: sh.grpShopping, rows: [');
    expect(a).toContain('...(!hidden.includes("marketplace") ? [{ id: "selling", title: sh.grpSelling, rows: [');
    for (const id of ['"saved"', '"gift-cards"', '"mk-listings"', '"mk-inbox"', '"mk-shop"']) expect(a).toContain(`id: ${id}`);
    expect(a).toContain("localHref(MK_SHOP_APPLY, locale)");
  });
});

describe("B09-A count", () => {
  it("reads 24+ at the Marketplace's first-page cap, the number otherwise", () => {
    expect(alsoCount(3, false)).toBe(3);
    expect(alsoCount(24, true)).toBe("⁦24+⁩");
  });
});
