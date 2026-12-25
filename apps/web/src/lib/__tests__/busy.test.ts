import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

// One look for what is at work (2026-12-25; packages/design-tokens/busy.css): the ring of every button that says
// aria-busy, of every wait, and of the registration forms. The button keeps its label, so it keeps its width.
const REPO = new URL("../../../../../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, REPO), "utf8");
const busy = read("packages/design-tokens/busy.css").replace(/\/\*[\s\S]*?\*\//g, "");
function files(dir: string, end: RegExp): string[] {
  return readdirSync(new URL(dir, REPO), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (/^(?:node_modules|__tests__)$/.test(e.name) || `${dir}${e.name}` === "apps/web/src/forms" ? [] : files(`${dir}${e.name}/`, end)) : end.test(e.name) ? [dir + e.name] : []));
}
const FORMS = ["community", "petromin", "saturday", "lockers", "farmhouse"];

describe("the busy style", () => {
  it("takes the ring's room from the button's two ends, so the button never changes width", () => {
    const px = (rx: RegExp) => { const m = rx.exec(busy); expect(m, String(rx)).not.toBeNull(); return m!.slice(1).map(Number); };
    const [w] = px(/\.mm-ring,[^{]*\{[^}]*width: (\d+)px;/), [before] = px(/::before \{[^}]*margin-inline-start: (-\d+)px;/), [gap, after] = px(/::after \{ margin-inline: (\d+)px (-\d+)px; \}/);
    expect(before + gap + w + after).toBe(0);
    expect(busy).toMatch(/::before \{[^}]*width: 0;/);
    expect(busy).toContain("column-gap: 0 !important"); // a flex button's own gap would widen it by two
    // slower, never stopped: heavier than the site's own ".mm-site * { animation: none !important }" (one class), which is
    // loaded after it and would win a draw (the review of 2026-12-25: a wait's ring stood still)
    expect(read("apps/web/src/components/site/site.css")).toMatch(/\.mm-site \*[^{]*\{[^}]*animation: none !important/);
    expect(busy).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.mm-ring\.mm-ring, :is\(button, a, label, \[role="button"\]\)\[aria-busy="true"\]::after \{ animation: mm-busy 2\.4s linear infinite !important; \}/);
  });
  it("is loaded on every page of the site, and inlined by every form's build", () => {
    expect(read("apps/web/src/app/globals.css")).toContain('@import "@mm/design-tokens/busy.css";');
    for (const f of FORMS) expect(read(`forms/${f}/scripts/${f === "petromin" ? "merge-design" : "build"}.mjs`), f).toContain("BUSY_CSS + css");
  });
  it("is the only ring: no component or form draws its own, or changes its label while it works", () => {
    for (const f of [...files("apps/web/src/components/", /\.css$/), ...files("apps/web/src/app/", /\.css$/), ...FORMS.map((x) => `forms/${x}/design/styles.css`)]) {
      expect(read(f), f).not.toMatch(/@keyframes [\w-]*spin\b|\[aria-busy\]|\.spinner/);
    }
    for (const f of files("apps/web/src/components/", /\.tsx$/)) expect(read(f), f).not.toMatch(/>\s*\{(?:\w+\.)?(?:busy|saving|sending) \?[^{}]*(?:sending|saving|Sending|Saving)/);
    for (const f of FORMS) expect(read(`forms/${f}/design/index.html`), f).not.toMatch(/class="(?:spinner|btn-busy|submit-busy)"/);
  });
});
