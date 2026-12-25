import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { refuse } from "./on-staging";

// One focus ring for the whole website, drawn in app/focus.css and nowhere else (2026-12-25). The registration forms
// (src/forms) are generated from forms/ and draw their own.
const read = (f: string) => readFileSync(join("src", f), "utf8");
const plain = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, "");
const rules = (s: string) => [...s.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
const src = (readdirSync("src", { recursive: true }) as string[]).filter((f) => !f.startsWith("forms/") && !f.includes("__tests__"));
const RING = "app/focus.css";

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe("the focus ring", () => {
  it("is drawn by no component: none writes `outline`, nor a shadow for a focused control", () => {
    const bad = src.filter((f) => f.endsWith(".css") && f !== RING).flatMap((f) => rules(plain(f))
      .filter((r) => /(^|[;\s])outline(-[a-z]+)?\s*:/.test(r.body) || (/:focus/.test(r.sel) && /box-shadow\s*:/.test(r.body))).map((r) => `${f}: ${r.sel}`));
    refuse(bad, "a ring of its own: leave it to app/focus.css, and name a dark or a clipped surface there");
  });

  it("is 2px in the surface's colour, at the surface's distance, everywhere it is drawn", () => {
    const drawn = rules(plain(RING)).filter((r) => /outline/.test(r.body));
    expect(drawn.length).toBeGreaterThan(2);
    for (const r of drawn) expect(r.body.trim(), r.sel).toMatch(/^(outline: 2px solid var\(--mm-ring\); outline-offset: var\(--mm-ring-gap\);|outline: none;)$/);
    // the only thing that shows none is what a script moves the focus to, to be read from there
    for (const r of drawn.filter((x) => /none/.test(x.body))) expect(r.sel).toMatch(/^:root \[tabindex="-1"\]:not\(a, button, input, select, textarea, summary,/);
  });

  it("stands out from the ground it is drawn on (WCAG 1.4.11: 3 to 1), ink on light and neon on dark", () => {
    const tokens = readFileSync(join("..", "..", "packages", "design-tokens", "tokens.css"), "utf8"), css = plain(RING);
    const token = (n: string) => new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`, "i").exec(tokens)?.[1] ?? "";
    for (const g of ["mm-white", "mm-offwhite"]) expect(contrast(token("mm-green-ink"), token(g)), g).toBeGreaterThanOrEqual(3);
    for (const g of ["mm-black", "mm-n900", "mm-n800"]) expect(contrast(token("mm-green-neon"), token(g)), g).toBeGreaterThanOrEqual(3);
    // and what it says for a page without the tokens is the tokens' own two colours
    for (const m of css.matchAll(/var\(--(mm-green-(?:ink|neon)), (#[0-9a-f]{6})\)/g)) expect(m[2]).toBe(token(m[1]).toLowerCase());
  });

  it("knows the members' sessions in Ramadan, dark for that month alone, and the live map, whose own box would cut the ring", () => {
    const club = plain("components/club/club.css");
    const [, a, b] = /\.club-ssn-on \.club-up \{[^}]*background: linear-gradient\(160deg, var\(--(ssn-night-2)\) 0%, var\(--(ssn-night)\)/.exec(club) ?? [];
    const neon = /--mm-green-neon:\s*(#[0-9a-f]{6})/i.exec(readFileSync(join("..", "..", "packages", "design-tokens", "tokens.css"), "utf8"))![1];
    for (const n of [a, b]) expect(contrast(neon, new RegExp(`--${n}: (#[0-9a-f]{6})`).exec(club)![1]), n).toBeGreaterThanOrEqual(3);
    const holds = (sel: string, body: RegExp) => rules(plain(RING)).some((r) => body.test(r.body) && r.sel.includes(sel));
    expect(holds(".club-ssn-on .club-up", /--mm-ring: var\(--mm-green-neon/)).toBe(true);
    expect(plain("components/live/live.css")).toMatch(/\.lv-map \{[^}]*overflow: hidden/);
    expect(holds(".lv-map", /--mm-ring-gap: -4px/)).toBe(true);
  });

  it("names only surfaces and controls the website has", () => {
    const left = new Set([...plain(RING).matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]));
    expect(left.size).toBeGreaterThan(60);
    // the stylesheets have nearly all of them; the components' code is read for the rest alone
    for (const f of [...src.filter((x) => x.endsWith(".css") && !/^app\/(focus|arabic)\.css$/.test(x)), ...src.filter((x) => /^(components|app|lib)\/.*\.tsx?$/.test(x))]) {
      if (!left.size) break;
      const text = read(f);
      for (const c of [...left]) if (text.includes(c) && new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(text)) left.delete(c);
    }
    expect([...left]).toEqual([]);
  });
});
