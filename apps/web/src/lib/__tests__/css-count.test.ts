import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countOf, declarations, fixCss, over, rawValues } from "../../../scripts/check-css.mjs";
import { cssOf, tidy, tokensOf } from "../../../../../packages/design-tokens/build.mjs";

// The site's colours, sizes and corners on one scale (2026-12-25): the tokens are written once, in the Design Tokens
// Format's JSON, tokens.css is built from it, and a count keeps a stylesheet from going back to raw values.
const at = (p: string) => new URL(`../../../../../packages/design-tokens/${p}`, import.meta.url);
const json = JSON.parse(readFileSync(at("mm.tokens.json"), "utf8"));
const tokens = tokensOf(json);

describe("the design tokens", () => {
  it("tokens.css is what the JSON builds, and the JSON is tidy", () => {
    expect(readFileSync(at("tokens.css"), "utf8")).toBe(cssOf(json));
    expect(readFileSync(at("mm.tokens.json"), "utf8")).toBe(tidy(json));
  });
  it("hold a scale for every kind of value a page needs", () => {
    const n = (type: string, prefix = "--mm-") => tokens.filter((t) => t.type === type && t.selector === ":root" && t.name.startsWith(prefix)).length;
    expect([n("dimension", "--mm-fs-"), n("dimension", "--mm-r-"), n("dimension", "--mm-sp-"), n("shadow"), n("duration"), n("cubicBezier"), n("fontWeight")]).toEqual([9, 6, 11, 3, 3, 2, 4]);
    // what the portals and the site have always named stays what it was
    const css = cssOf(json);
    for (const v of ["--mm-black: #1A1919;", "--mm-green-ink: #077A4B;", "--mm-error-soft: #FF8A80;", '--mm-font-en: "Space Grotesk", system-ui, sans-serif;', ':root[data-surface="staff"] {', "--mm-accent: #0C7A3D;"]) expect(css).toContain(v);
  });
  it("refuse a value that is not the format's", () => {
    const bad = (type: string, $value: unknown) => () => tokensOf({ g: { $type: type, a: { $value } } });
    expect(bad("dimension", "12px")).toThrow(/g\.a: a dimension/);
    expect(bad("color", "#fff")).toThrow(/g\.a: a colour/);
    expect(bad("duration", 200)).toThrow(/g\.a: a duration/);
    expect(bad("fontWeight", "bold")).toThrow(/g\.a: a font weight/);
    expect(bad("cubicBezier", [2, 0, 1, 1])).toThrow(/g\.a: an easing/);
  });
});

describe("the count of raw values", () => {
  const CSS = `/* #fff */ .a { --own: #123456; color: #077a4b; background: url("data:image/svg+xml,%23abc") #FFF; }
@media (max-width: 400px) { .a, .a input { font-size: 16px; } .b { font: 700 13px/1.2 X; border-radius: 0 12px 50% 9px; } }
.c { font-size: var(--mm-fs-13, 13px); border-radius: 1em; transition: color .2s ease, background .15s; box-shadow: 0 30px 90px rgba(10, 13, 9, .3); border: 1px solid rgba(26, 25, 25, .12); }`;
  it("sees a raw colour, text size and corner; never a comment, a url, a named colour or a token's fallback", () => {
    expect(rawValues(CSS).map((r) => [r.line, r.kind, r.raw])).toEqual([[1, "hex", "#077a4b"], [1, "hex", "#FFF"], [2, "size", "16px"], [2, "weight", "700"], [2, "size", "13px"], [2, "radius", "12px"], [2, "radius", "9px"]]);
    expect(countOf(CSS)).toEqual({ hex: 2, size: 2, radius: 2, weight: 1 });
    expect(declarations(CSS).map((d) => d.sel)).toContain(".b");
  });
  it("puts the token in the place of what is exactly one, and with --snap the nearest step", () => {
    const fixed = fixCss(CSS, tokens);
    expect(fixed).toContain("--own: #123456; color: var(--mm-green-ink); background: url(\"data:image/svg+xml,%23abc\") var(--mm-white);");
    expect(fixed).toContain("font-size: var(--mm-fs-field)"); // a typed box
    expect(fixed).toContain("font: var(--mm-fw-title) var(--mm-fs-13)/1.2 X; border-radius: 0 var(--mm-r-tile) 50% 9px;");
    expect(fixed).toContain("transition: color var(--mm-t-base) var(--mm-ease-std), background var(--mm-t-fast); box-shadow: var(--mm-sh-pop); border: 1px solid var(--mm-line);");
    expect(fixCss(fixed, tokens)).toBe(fixed);
    expect(fixCss(".b { border-radius: 9px; font-size: 12.5px; } .n { font-size: 40px; }", tokens, true)).toBe(".b { border-radius: var(--mm-r-chip); font-size: var(--mm-fs-13); } .n { font-size: 40px; }");
  });
  it("sees a font weight as a number, never a font face's own or a named one", () => {
    const css = '@font-face { font-family: "X"; font-weight: 100 900; } .a { font-weight: 800; } .b { font: 600 1em X; } .c { font-weight: var(--mm-fw-label); font: inherit; }';
    expect(rawValues(css).map((r) => [r.sel, r.kind, r.raw])).toEqual([[".a", "weight", "800"], [".b", "weight", "600"]]);
    expect(fixCss(css, tokens)).toContain(".a { font-weight: 800; } .b { font: var(--mm-fw-strong) 1em X; }"); // 800 is no step: the text's size says which
  });
  it("refuses more than the baseline, and any at all in a new stylesheet; less is fine", () => {
    const base = { "a.css": { hex: 2, size: 0, radius: 1, weight: 0 } };
    expect(over({ "a.css": { hex: 1, size: 0, radius: 1, weight: 0 } }, base)).toEqual([]);
    expect(over({ "a.css": { hex: 3, size: 0, radius: 1, weight: 0 }, "new.css": { hex: 0, size: 1, radius: 0, weight: 0 } }, base)).toEqual([{ file: "a.css", kind: "hex", now: 3, was: 2 }, { file: "new.css", kind: "size", now: 1, was: 0 }]);
  });
});
