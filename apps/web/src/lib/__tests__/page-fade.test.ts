import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FADE_RULE } from "../fade";

// One page fades into the next where the browser loads a whole page (app/globals.css, 2026-12-25). Everything about it is
// inside the reduced-motion question: a visitor who asked for less motion has no transition at all.
const read = (f: string) => readFileSync(resolve(__dirname, "../..", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

describe("the fade between pages", () => {
  const css = read("app/globals.css");
  const from = css.indexOf("@media (prefers-reduced-motion: no-preference) {");
  const block = css.slice(from, css.indexOf("\n}", from));
  it("is only for visitors who have not asked for less motion", () => {
    expect(from).toBeGreaterThan(-1);
    expect(FADE_RULE).toBe("@media (prefers-reduced-motion: no-preference){@view-transition{navigation:auto}}");
    // in the page, never in the stylesheet, which Chrome reads too late when it already holds it
    expect(css).not.toContain("@view-transition");
    for (const f of ["app/[locale]/layout.tsx", "app/not-found.tsx"]) expect(read(f)).toContain("<head><style dangerouslySetInnerHTML={{ __html: FADE_RULE }} /></head>");
    expect(css.replace(block, "")).not.toMatch(/view-transition/);
  });
  it("is short, lets a tap through, and leaves the header where it is", () => {
    expect(block).toMatch(/::view-transition-group\(\*\) \{ animation-duration: var\(--mm-t-fast\); \}/);
    expect(block).toMatch(/::view-transition \{ pointer-events: none; \}/);
    expect(block).toMatch(/\.mm-nav \{ view-transition-name: mm-nav; \}/);
    expect(block).toMatch(/::view-transition-old\(mm-nav\) \{ display: none; \}/);
    expect(read("components/site/SiteNav.tsx").match(/className=(?:"mm-nav"|\{`mm-nav\$)/g)).toHaveLength(1); // a name two elements share stops the transition
  });
});
