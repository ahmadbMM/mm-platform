import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Sar } from "@/components/booking/Sar";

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
  // the review of 2026-12-25: an amount is its own left-to-right run, so its inline start is the left on an Arabic page too
  it("a locker's amount sits at the far side of its line, the left one in Arabic and Urdu", () => {
    const s = css("components/booking/booking.css");
    const amount = Sar({ n: 10, word: "SAR" }).props as { className: string; dir: string };
    expect([amount.className, amount.dir]).toEqual(["tk-amt", "ltr"]);
    expect(s).toMatch(/\.tk-card\.tk-card \.tk-lk-line \.tk-ad > \.tk-amt \{ margin-inline-start: auto; \}/);
    expect(s).toMatch(/html\[dir="rtl"\] \.tk-card\.tk-card \.tk-lk-line \.tk-ad > \.tk-amt\[dir="ltr"\] \{ margin-left: 0; margin-right: auto; \}/);
  });
  it("the ticket's note rules stay under .tk-card, so the community form's own .tk-note keeps its look after a visit to My Account", () => {
    for (const sel of selectors(css("components/booking/booking.css").replace(/@media[^{]*\{/g, "")))
      for (const one of sel.split(/,(?![^(]*\))/)) if (/\.tk-note/.test(one)) expect(one, sel).toMatch(/\.tk-card/);
  });
  // the dial code's row is left to right on an Arabic page too, so each look that moves its arrow to the left there puts it
  // back on the right for that row (after the review of 2026-12-25: Learn to ride's was drawn over "+966")
  it("a dial code's arrow stays clear of the code on an Arabic page, in every look that dresses it", () => {
    for (const [f, sel] of [["components/account/emergency.css", "eg-input"], ["components/account/signup.css", "su-input"], ["components/learn/learn.css", "ln-select"]]) {
      expect(css(f), f).toMatch(new RegExp(`\\[dir="rtl"\\] (select)?\\.${sel} \\{ background-position: left`));
      expect(css(f), f).toContain(`.em-phone > select.${sel} { background-position: right 8px center; padding-inline-end: 26px; }`);
    }
  });
  it("form pop-ups inside the site sit above the fixed header, and the forms' script cannot leave body.modal-open behind", () => {
    expect(css("components/forms/forms.css")).toMatch(/\.modal,\s*\.mmf-page \.mmf-community \.pv-backdrop \{ z-index: 80; \}/);
    expect(readFileSync(join("src", "components/forms/SiteForm.tsx"), "utf8")).toMatch(/classList\.remove\("modal-open"\)/);
  });
});

// WCAG 2.2, held here as no browser suite can show either: the suites' browser knows :has(), and none of them draws a ticket
// with a stored route (enhancements accessibility-1 and accessibility-3, 2026-12-25).
describe("stylesheets the keyboard and a finger rely on", () => {
  it("site.css keeps the gap under the fixed header in a browser that does not know :has()", () => {
    expect(css("components/site/site.css")).toMatch(/\nhtml \{ scroll-padding-top: 64px; \}/);
  });
  it("booking.css gives the ticket's Open the map and Route details, one right under the other, at least 24px each", () => {
    expect(css("components/booking/booking.css")).toMatch(/\n\.tk-rt-a, \.tk-rt-open \{[^}]*min-height: 24px; \}/);
  });
});
