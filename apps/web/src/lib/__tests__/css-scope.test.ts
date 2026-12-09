import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Stylesheets stay loaded after a client-side navigation, so a page's rules must not reach another page's markup
// (bug hunt 2026-12-09).
const css = (f: string) => readFileSync(join("src", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const selectors = (s: string) =>
  [...s.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].replace(/^[\s\S]*\{/, "").trim()).filter((x) => x && !x.startsWith("@"));

describe("stylesheets that must not leak", () => {
  it("bike.css (the NFC tag page) keeps every rule under .bk-root, so the booking flow's .bk-field/.bk-foot and the tickets' .bk-grid keep their look", () => {
    for (const sel of selectors(css("components/bikes/bike.css").replace(/@media[^{]*\{/g, "")))
      for (const one of sel.split(/,(?![^(]*\))/)) expect(one, sel).toMatch(/\.bk-root/);
  });
  it("the night colours of the Running late chip skip the light event tickets", () => {
    const s = css("components/booking/booking.css");
    expect(s).not.toMatch(/(^|\n)\.tk-live \.tk-rl-chip/);
    expect(s).toMatch(/\.tk-live:not\(\.ev-vlap\)[^{]*:not\(\.ev-blood\)[^{]*\.tk-rl-chip \{/);
  });
  it("the blood ticket colours its route and desk-note labels dark", () => {
    const s = css("components/booking/booking.css");
    expect(s).toMatch(/\.tk-card\.ev-blood\.tk-live :is\([^)]*\.tk-rt-k, \.tk-rt-m, \.tk-rt-osm[^{]*\{ color: rgba\(11, 31, 22/);
  });
  it("form pop-ups inside the site sit above the fixed header, and the forms' script cannot leave body.modal-open behind", () => {
    expect(css("components/forms/forms.css")).toMatch(/\.modal,\s*\.mmf-page \.mmf-community \.pv-backdrop \{ z-index: 80; \}/);
    expect(readFileSync(join("src", "components/forms/SiteForm.tsx"), "utf8")).toMatch(/classList\.remove\("modal-open"\)/);
  });
});
