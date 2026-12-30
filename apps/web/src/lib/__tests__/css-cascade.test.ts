import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Rules that read right in their file and did something else once a browser weighed them (the review of 2026-12-25).
const css = (f: string) => readFileSync(join("src/components", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** Every rule of a stylesheet, those inside an @-block too, in order: its selector and its declarations. */
const rules = (s: string) => [...s.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), decl: m[2].trim() }));
const declsOf = (s: string, sel: string) => rules(s).filter((r) => r.sel === sel).map((r) => r.decl);
const GUARD = /@supports \(color: color-mix\([^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g;

describe("a photo's box", () => {
  // `auto` first: the ratio holds the space before the photo arrives, and the photo's own shape sets the height after.
  // Without it a portrait photo was drawn small between two bars, or cut to a strip
  it.each([
    ["results/results.css", ".rs-photo", "3 / 2", 520],
    ["results/results.css", ".rs-banner", "16 / 9", 340],
    ["testimonials/testimonials.css", ".tm-photo", "4 / 3", 360],
  ])("%s %s is held at %s until the photo arrives, then follows it, up to %i px", (f, sel, ratio, max) => {
    const [d, ...more] = declsOf(css(f), sel);
    expect(more).toEqual([]);
    expect(d).toContain(`aspect-ratio: auto ${ratio};`);
    expect(d).toContain(`max-height: ${max}px;`);
  });
});

describe("a fallback for a browser with no color-mix (iOS before 16.2)", () => {
  // a declaration that holds a var() is taken as it is read, so a color-mix() on the next line of the same rule won there
  // too and came to no background at all: the plain one stands alone, and the mixed one comes after it, behind @supports
  it.each([
    ["xp/xp-app.css", [".xa-hero-art::after", ".xa-band::after"], /background: [^;]*var\(--kb/g],
    ["xp/xp-home.css", [".xh-hero > .k-art::after", ".xh-x > .k-art::after", ".xh .xh-i"], /background: [^;]*var\(--kb/g],
    // the survey still to answer, first on Home: white words, which stood on nothing there
    ["survey/survey.css", [".svh-card.svh-feat"], /background: var\(--mm-green-press\);/g],
    ["xp/xp.css", [".xp-row-mark"], /background: #eef2ee;/g],
    ["xp/XpList.css", [".xpl-hero-media"], /background: #eef2ee;/g],
    ["xp/XpKind.css", [".xpk-step-n"], /background: #eef2ee;/g],
    ["experiences/experiences.css", [".k-tile"], /background: var\(--k-tint, #eef2ee\);/g],
    ["experiences/experiences.css", [".sc-card:not(.ev-jcc):has(> .sc-kicker) > .sc-motif::after"], /background: [^;]*var\(--kb/g],
  ])("%s %j: a plain background on its own, the mixed one after it and behind @supports", (f, sels, own) => {
    const s = css(f);
    expect(s.replace(GUARD, "")).not.toContain("color-mix(");
    for (const sel of sels) {
      const [plain, mixed, ...more] = declsOf(s, sel).filter((d) => d.includes("background:"));
      expect(more, sel).toEqual([]);
      expect(plain.match(own), sel).toHaveLength(1);
      expect(plain.match(/background:/g), sel).toHaveLength(1);
      expect(plain, sel).not.toContain("color-mix(");
      expect(mixed, sel).toMatch(/^background: [^;]*color-mix\([^;]*;$/);
    }
  });
});

describe("a kind page's section headings in Arabic and Urdu", () => {
  /** A selector's weight: classes and attributes, then elements (an :is() here lists alike, so its first stands for it). */
  const weight = (sel: string) => {
    const s = sel.replace(/:is\(([^,()]+)[^)]*\)/g, "$1");
    return (s.match(/[.[]/g) ?? []).length * 100 + (s.match(/(^|\s)[a-z]/g) ?? []).length;
  };
  it("keep their own line height over the site's, which is !important too", () => {
    const tall = (f: string, end: string) => rules(css(f)).filter((r) => /\[lang="(ar|ur)"\]/.test(r.sel) && r.sel.endsWith(end) && /line-height: [\d.]+ !important/.test(r.decl));
    const [own, ...more] = tall("xp/XpKind.css", ".xpk-h");
    const site = tall("site/site.css", ":is(h1, h2, h3)");
    expect(more).toEqual([]);
    expect(own.decl).toContain("line-height: 1.5 !important");
    expect(site).toHaveLength(2);
    for (const r of site) expect(weight(own.sel), r.sel).toBeGreaterThan(weight(r.sel));
  });
});
