import { readFileSync } from "node:fs";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom ships no types here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BuildStory from "@/components/home/BuildStory";

// Home's look (the owner's picks 68, 69, 70 and 79, 2026-12-30): one heading scale, two button sizes with one fill rule, two
// gaps, and the bike story in one screen.
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const read = (f: string) => readFileSync(`src/components/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const home = read("home/home.css"), learn = read("learn/teaser.css");
const rules = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), decl: m[2] }));
/** [least, share of the window, most] of a heading step. */
const step = (name: string) => (new RegExp(`--${name}: clamp\\((\\d+)px, ([\\d.]+)vw, (\\d+)px\\)`).exec(home) ?? []).slice(1).map(Number);

describe("Home's headings", () => {
  it("are three steps, the page's headline the largest and the bike's line never above it", () => {
    const [h1, show, h2] = [step("hm-h1"), step("hm-show"), step("hm-h2")];
    expect([h1[0], show[0], h2[0]]).toEqual([40, 34, 30]);
    expect([h1[2], show[2], h2[2]]).toEqual([80, 80, 56]);
    [0, 1, 2].forEach((i) => { expect(show[i]).toBeLessThanOrEqual(h1[i]); expect(h2[i]).toBeLessThanOrEqual(show[i]); });
  });
  it("read a step: no section sets a size of its own", () => {
    const sized = [...rules(home), ...rules(learn)].filter((r) => /(?:h1|h2|-title)$/.test(r.sel) && /font-size/.test(r.decl) && /\.hm-|\.ln-tz-home/.test(r.sel));
    expect(sized.length).toBeGreaterThan(3);
    for (const r of sized) expect(r.decl, r.sel).toMatch(/font-size: var\(--hm-(?:h1|h2|show)\)/);
  });
  it("and the running text under them is 15 or 17px", () => {
    for (const sel of [".hm-top-copy > p", ".hm-hero-text", ".hm-feature-body p", ".hm-story p", ".hm-community > p", ".hm-quiz-card > p", ".hm-quiz-result .why", ".hm-split p", ".hm-visit .lead", ".hm-visit .meta"]) {
      const own = rules(home).filter((r) => r.sel === sel && /font-size/.test(r.decl));
      expect(own.length, sel).toBeGreaterThan(0);
      for (const r of own) expect(r.decl, sel).toMatch(/font-size: var\(--mm-fs-1[57]\)/);
    }
  });
});

describe("Home's buttons and gaps", () => {
  it("48px, 54px on the first screen, and no black fill", () => {
    const heights = rules(home).filter((r) => /btn/.test(r.sel) && !/opts|pause/.test(r.sel)).flatMap((r) => [...r.decl.matchAll(/(?:^|[ ;])(?:min-)?height: (\d+)px/g)].map((m) => Number(m[1])));
    expect([...new Set(heights)].sort()).toEqual([48, 54]);
    expect(rules(home).filter((r) => /btn|dark|green|light|neon/.test(r.sel) && /background: #1a1919/.test(r.decl))).toEqual([]);
  });
  it("two gaps between sections, smaller on a phone", () => {
    expect(home).toMatch(/--hm-gap: var\(--mm-sp-24\); --hm-theme: var\(--mm-sp-32\)/);
    expect(home).toMatch(/max-width: 760px\) \{\s*\.mm-site \{ --hm-gap: var\(--mm-sp-12\); --hm-theme: var\(--mm-sp-18\); \}/);
    for (const s of ["hero", "feature", "community", "reviews", "quiz", "split", "visit"]) {
      const top = rules(home).find((r) => r.sel === `.hm-${s}` && /padding:/.test(r.decl))!;
      expect(top.decl, s).toMatch(/padding: var\(--hm-(?:gap|theme)\) /);
    }
  });
});

describe("the bike story", () => {
  const steps = ["Pick the frame", "Paint and parts", "Hand-built in Jeddah", "First ride, together"].map((title, i) => ({ title, text: i ? `Line ${i}` : "", image: `/media/home/${i}.png` }));
  const html = (s: typeof steps) => renderToStaticMarkup(createElement(BuildStory, { eyebrow: "From frame to first ride", title: "How a bike comes to life.", steps: s }));
  it("draws every step at once, each with its photo and title, and nothing to press", () => {
    const out = html(steps);
    expect(out.match(/<li>/g)).toHaveLength(4);
    steps.forEach((s, i) => { expect(out).toContain(`0${i + 1}. ${s.title}`); expect(out).toContain(`url(&#x27;/media/home/${i}.png?w=1280&#x27;)`); });
    expect(out).not.toContain("<button");
    expect(out).not.toContain("<p></p>");
  });
  it("is left out without steps", () => expect(html([])).toBe(""));
  it("stands no taller than its words and photos: no height in screens, nothing that sticks", () => {
    expect(home).not.toMatch(/400vh|sticky/);
  });
});
