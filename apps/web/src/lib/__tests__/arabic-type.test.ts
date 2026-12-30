import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { drawn } from "./css-tokens";
import { refuse } from "./on-staging";

// Arabic and Urdu are never set under 12px, nor in lines tighter than 1.3 (app/arabic.css, 2026-12-25). A component may set
// a chip or a caption smaller for the other languages; what it sets so is raised here for these two.
const plain = (f: string) => drawn(readFileSync(join("src", f), "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
const rules = (s: string) => [...s.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
const FLOORS = "app/arabic.css";
const own = (readdirSync("src", { recursive: true }) as string[]).filter((f) => f.endsWith(".css") && !f.startsWith("forms/") && f !== FLOORS)
  .flatMap((f) => rules(plain(f)).map((r) => ({ ...r, f })));
const floors = rules(plain(FLOORS));

const size = (body: string) => (/(?:^|[;\s])font-size:\s*([^;]+)/.exec(body) ?? /(?:^|[;\s])font:\s*([^;]+)/.exec(body))?.[1] ?? "";
const line = (body: string) => /(?:^|[;\s])line-height:\s*([\d.]+)\s*(?:!important\s*)?(?:;|$)/.exec(body)?.[1];
const least = (v: string) => { const px = [...v.matchAll(/([\d.]+)px/g)].map((m) => Number(m[1])); return px.length ? Math.min(...px) : null; };
const theirs = (sel: string) => /lang\(ar\)|\[lang="ar"\]|\[dir="rtl"\]/.test(sel);

/** A list's selectors one by one, each :is() opened into its own. */
function each(sel: string): string[] {
  const out: string[] = [];
  let depth = 0, one = "";
  for (const c of `${sel},`) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && !depth) { if (one.trim()) out.push(one.trim()); one = ""; } else one += c;
  }
  return out.flatMap((s) => {
    const i = s.indexOf(":is(");
    if (i < 0) return [s];
    let j = i + 4;
    for (let d = 1; d; j++) d += s[j] === "(" ? 1 : s[j] === ")" ? -1 : 0;
    return each(s.slice(i + 4, j - 1)).flatMap((x) => each(s.slice(0, i) + x + s.slice(j)));
  });
}
/** What a selector sets, whatever it stands in: its last named part and the tags after it (".a > .b span" is ".b span"). */
function what(sel: string): string {
  const parts = sel.replace(/:not\([^)]*\)|::?[\w-]+(\([^)]*\))?|\[[^\]]*\]/g, "").split(/[\s>+~]+/).filter(Boolean);
  const named = parts.map((p) => p.includes(".")).lastIndexOf(true);
  return parts.slice(Math.max(named, 0)).join(" ");
}

/** Left under 12px on purpose, each for its reason. */
const LEFT = [
  ".tk-qr-hold span", // 13px on a ticket, the only place it is drawn (booking.css .tk-card.tk-card)
  ".mr-badge-p", // a number alone ("12/25") in a badge's corner: at 12px it lies on the medal beside it
  ".sr-pill text", // white words on a pill 44 wide in the Saturday ride's route (KindArt.tsx): Urdu's at 12 stand out of it, white on cream
];

describe("Arabic and Urdu type", () => {
  it("every size a component sets under 12px is raised to 12 for the two", () => {
    const raised = new Set([...floors, ...own.filter((r) => theirs(r.sel))].filter((r) => (least(size(r.body)) ?? 0) >= 12).flatMap((r) => each(r.sel).map(what)));
    const small = own.filter((r) => !theirs(r.sel) && (least(size(r.body)) ?? 12) < 12).flatMap((r) => each(r.sel).map((s) => ({ f: r.f, s, is: size(r.body) })));
    expect(small.length).toBeGreaterThan(30); // the reading above still finds them
    refuse(small.filter((x) => !raised.has(what(x.s)) && !LEFT.includes(what(x.s))).map((x) => `${x.f}: ${x.s} (${x.is})`), "missing from the 12px list of app/arabic.css");
  });

  it("leaves a number in a corner and the words of a drawing as they were drawn", () => {
    for (const s of LEFT) expect(floors.filter((r) => size(r.body)).flatMap((r) => each(r.sel).map(what)), s).not.toContain(s);
    // the reason still stands: the pill is one width, whatever it says
    expect(readFileSync(join("src", "components/experiences/KindArt.tsx"), "utf8")).toMatch(/className="sr-pill"><rect [^>]*width="44"/);
  });

  it("no rule written for the two goes under the floors: 12px, and 1.3 between lines", () => {
    const ghost = (sel: string) => /\.hp-ghost/.test(sel); // one word drawn behind a page's title, never two lines
    const under = [...floors.map((r) => ({ ...r, f: FLOORS })), ...own.filter((r) => theirs(r.sel) && !ghost(r.sel))]
      .filter((r) => (least(size(r.body)) ?? 12) < 12 || Number(line(r.body) ?? 1.3) < 1.3);
    refuse(under.map((r) => `${r.f}: ${r.sel}`), "under the floors");
  });

  it("the four small steps are one larger for the two, and no other step is", () => {
    const css = readFileSync(join("src", FLOORS), "utf8");
    const steps = /html:is\(:lang\(ar\), :lang\(ur\)\) \{([^}]*--mm-fs-[^}]*)\}/.exec(css)![1];
    expect([...steps.matchAll(/--mm-fs-(\w+): (\d+)px/g)].map((m) => [Number(m[1]), Number(m[2])])).toEqual([[12, 13], [13, 14], [14, 15], [15, 16]]);
    // the floor is the 12 step, so it rises with it
    expect(css).toMatch(/\.xpl-cal-dow\) \{ font-size: var\(--mm-fs-12\); \}/);
  });

  it("reaches both languages and no other", () => {
    for (const r of floors) expect(r.sel).toMatch(/^html:is\(:lang\(ar\), :lang\(ur\)\)( |$)/);
  });

  it("the site's titles are set at 1.35, Urdu's at 1.4", () => {
    const css = plain("components/site/site.css");
    expect(css).toMatch(/line-height: 1\.35 !important/);
    expect(css).toMatch(/line-height: 1\.4 !important/);
    expect(css).not.toMatch(/line-height: 1\.15 !important/);
  });
});
