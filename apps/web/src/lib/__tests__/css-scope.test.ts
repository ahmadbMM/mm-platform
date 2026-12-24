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
  // the other way round (full review 2026-12-24): the booking steps style .bk-title, .bk-pill, .bk-price and .bk-foot bare,
  // so the bike page puts back what they set and it does not
  it("bike.css undoes what the booking steps' bare .bk-* rules would set on the NFC bike page", () => {
    const s = css("components/bikes/bike.css");
    const rule = (sel: string) => (s.match(new RegExp(sel.replace(/[.\[\]"=:]/g, "\\$&") + " \\{([^}]*)\\}")) || [])[1] || "";
    expect(rule(".bk-root .bk-title")).toMatch(/color: inherit;.*font-size: inherit;/);
    expect(rule(".bk-root .bk-pill")).toMatch(/position: static;.*flex-direction: row;.*min-height: 0;/);
    expect(rule(".bk-root .bk-pill:hover")).toMatch(/background:/);
    expect(rule(".bk-root .bk-price")).toMatch(/padding: 0;.*background: none;/);
    expect(rule(".bk-root .bk-foot")).toMatch(/flex-wrap: nowrap; align-items: stretch;/);
  });
  // every ticket wears its event's colours in every state (the booking app's th-* tokens, 2026-12-20): the night colours are
  // the ticket's own variables, so no rule paints a state's colours over a light event's ticket
  it("the Running late chip and the route's labels take the ticket's own colours, never a night colour over a light ticket", () => {
    const s = css("components/booking/booking.css");
    expect(s).not.toMatch(/(^|\n)\.tk-live \.tk-rl-chip/);
    expect(s).toMatch(/\.tk-card\.tk-card \.tk-rl-chip \{ border-color: var\(--night-amber\); background: transparent; color: var\(--night-amber\); \}/);
    expect(s).toMatch(/\.tk-card\.tk-card :is\(\.tk-rt-k, \.tk-rt-m, \.tk-rt-osm\) \{ color: var\(--night-ink-2\); \}/);
    expect(s).toMatch(/\.tk-card\.tk-card\.tk-card\.ev-blood \{[^}]*--night-ink-2: rgba\(11,31,22,\.7\);/);
  });
  it("the ticket's note rules stay under .tk-card, so the community form's own .tk-note keeps its look after a visit to My Account", () => {
    for (const sel of selectors(css("components/booking/booking.css").replace(/@media[^{]*\{/g, "")))
      for (const one of sel.split(/,(?![^(]*\))/)) if (/\.tk-note/.test(one)) expect(one, sel).toMatch(/\.tk-card/);
  });
  it("form pop-ups inside the site sit above the fixed header, and the forms' script cannot leave body.modal-open behind", () => {
    expect(css("components/forms/forms.css")).toMatch(/\.modal,\s*\.mmf-page \.mmf-community \.pv-backdrop \{ z-index: 80; \}/);
    expect(readFileSync(join("src", "components/forms/SiteForm.tsx"), "utf8")).toMatch(/classList\.remove\("modal-open"\)/);
  });
});
