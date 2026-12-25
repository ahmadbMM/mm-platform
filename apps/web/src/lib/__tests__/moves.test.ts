import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom ships no types of its own and this app does not take @types/react-dom
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import XpMoveIn from "@/components/xp/XpMoveIn";

// The website's two moves (lib/moves.ts, app/moves.css, 2026-12-25): a card on Experiences into its page's card, and a
// booking's row into its ticket. The page here is a stand-in with only what the moves touch.
const read = (f: string) => readFileSync(join("src", f), "utf8");
const render = renderUntyped as (el: ReactElement) => string;

type El = { style: { [k: string]: unknown; setProperty(k: string, v: string): void; removeProperty(k: string): void }; dataset: Record<string, string>; open: boolean };
const el = (href = "/experiences/yoga"): El & HTMLAnchorElement & HTMLDetailsElement => {
  const style: El["style"] = { setProperty: (k, v) => { style[k] = v; }, removeProperty: (k) => { delete style[k]; } };
  return { style, dataset: {}, open: false, href: `https://x.example${href}` } as unknown as El & HTMLAnchorElement & HTMLDetailsElement;
};
const named = (x: HTMLElement) => (x.style as unknown as Record<string, unknown>)["view-transition-name"];
const tick = () => new Promise((ok) => setTimeout(ok, 0));

let on: Record<string, (e: unknown) => void>, head: { textContent: string }[], ends: (() => void)[];
const page = ({ can = true, less = false } = {}) => {
  on = {}; head = []; ends = [];
  vi.stubGlobal("window", {
    ...(can ? { onpagereveal: null } : {}),
    matchMedia: (q: string) => ({ matches: q === "(prefers-reduced-motion:no-preference)" && !less }),
    addEventListener: (k: string, f: (e: unknown) => void) => { on[k] = f; },
  });
  vi.stubGlobal("document", {
    ...(can ? { startViewTransition: (f: () => void) => { f(); return { ready: Promise.reject(new Error("let go")), finished: new Promise<void>((ok) => ends.push(ok)) }; } } : {}),
    createElement: () => { const s = { textContent: "", remove: () => { head = head.filter((x) => x !== s); } }; return s; },
    head: { append: (s: { textContent: string }) => { head = [...head.filter((x) => x !== s), s]; } },
  });
};
const moves = () => import("../moves");
beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe("a booking's row into its ticket", () => {
  it("opens and shuts the row inside the move, named only while it moves", async () => {
    page();
    const { movePass } = await moves(), row = el();
    expect(movePass(row)).toBe(true);
    expect(row.open).toBe(true);
    expect(named(row)).toBe("mm-pass");
    ends[0](); await tick();
    expect(named(row)).toBeUndefined();
    expect(movePass(row)).toBe(true);
    expect(row.open).toBe(false);
  });
  it("gives the name to a second row tapped meanwhile, and leaves it there when the first is done", async () => {
    page();
    const { movePass } = await moves(), a = el(), b = el();
    movePass(a); movePass(b);
    expect([named(a), named(b)]).toEqual([undefined, "mm-pass"]);
    ends[0](); await tick();
    expect(named(b)).toBe("mm-pass");
    ends[1](); await tick();
    expect(named(b)).toBeUndefined();
  });
  it("keeps the name for the way back when the same row is tapped twice: the move cut short does not take it", async () => {
    page();
    const { movePass } = await moves(), row = el();
    movePass(row); movePass(row);
    expect(row.open).toBe(false);
    ends[0](); await tick();
    expect(named(row)).toBe("mm-pass");
    ends[1](); await tick();
    expect(named(row)).toBeUndefined();
  });
  it("leaves the row to the browser where it cannot move, or where the device asks for less motion", async () => {
    for (const p of [{ can: false }, { less: true }]) {
      page(p);
      const { movePass } = await moves(), row = el();
      expect(movePass(row), JSON.stringify(p)).toBe(false);
      expect([row.open, named(row)]).toEqual([false, undefined]);
    }
  });
});

describe("a card on Experiences into its page", () => {
  it("goes for a kind's page and a date's alone", async () => {
    const { takesCard } = await moves();
    for (const yes of ["/experiences/yoga", "/experiences/open-sports-day/2026-12-06", "/experiences/pool/2026-12-06-2"]) expect(takesCard(yes), yes).toBe(true);
    for (const no of [null, "", "/experiences", "/experiences?s=yoga/2026-12-06", "/experiences/learn", "/experiences/yoga/2026-12-06/book", "/experiences/yoga#about", "/club", "https://x.example/experiences/yoga"]) expect(takesCard(no), String(no)).toBe(false);
  });
  it("says it once, as the card is tapped, and marks the card and its name only for the page's last picture", async () => {
    page();
    const { moveCard } = await moves(), card = el(), title = el(), other = el();
    moveCard(other, null); moveCard(card, title);
    expect(head.map((s) => s.textContent)).toEqual(["@view-transition{navigation:auto}"]);
    expect([named(card), card.dataset.moving]).toEqual([undefined, undefined]);
    on.pageswap({ viewTransition: null }); // the browser is not moving after all
    expect(named(card)).toBeUndefined();
    on.pageswap({ viewTransition: {} });
    expect([named(card), named(title), named(other), card.dataset.moving]).toEqual(["mm-xp-card", "mm-xp-name", undefined, ""]);
    // back on the page as it was left
    on.pageshow({ persisted: false });
    expect(head).toHaveLength(1);
    on.pageshow({ persisted: true });
    expect([named(card), named(title), card.dataset.moving, head.length]).toEqual([undefined, undefined, undefined, 0]);
  });
  it("moves for the card's own page alone: another link followed meanwhile, or Back, leaves the card where it is", async () => {
    const to = (url: string) => ({ viewTransition: {}, activation: { entry: { url } } });
    page();
    const { moveCard } = await moves(), card = el("/experiences/yoga");
    moveCard(card, null);
    on.pageswap(to("https://x.example/experiences/saturday/2026-12-26"));
    expect([named(card), card.dataset.moving]).toEqual([undefined, undefined]);
    on.pageswap(to("https://x.example/experiences/yoga?lang=ar"));
    expect(named(card)).toBe("mm-xp-card");
    // a browser that does not say where it is going: the links tapped since are watched
    const link = (a: unknown) => ({ target: { closest: () => a } });
    const next = el("/experiences/yoga");
    on.pageshow({ persisted: true });
    moveCard(next, null);
    on.click(link(null)); on.click(link(next)); // a tap on nothing, or on the card once more
    expect(head).toHaveLength(1);
    on.click(link(el("/experiences/saturday/2026-12-26")));
    expect(head).toHaveLength(0);
    on.pageswap({ viewTransition: {}, activation: null });
    expect(named(next)).toBeUndefined();
  });
  it("says nothing where the browser cannot, or where the device asks for less motion", async () => {
    for (const p of [{ can: false }, { less: true }]) {
      page(p);
      const { moveCard } = await moves();
      moveCard(el(), el());
      expect([head, Object.keys(on)], JSON.stringify(p)).toEqual([[], []]);
    }
  });
  it("the page that opens takes the card in for the moment it arrives, and is an ordinary page two pictures later", () => {
    const html = render(createElement(XpMoveIn));
    const [, media, css, js] = /^<style media="([^"]*)">([^]*?)<\/style><script>([^]*?)<\/script>$/.exec(html) ?? [];
    expect(media).toBe("not all"); // written switched off: no script, or no document of its own, and nothing is said
    expect(css).toBe("@view-transition{navigation:auto}.xpk>.xa-hero{view-transition-name:mm-xp-card}.xpk>.xa-hero>.xa-hero-t{view-transition-name:mm-xp-name}");
    const style = { media }, frames: (() => void)[] = [], seen: string[] = [];
    vi.stubGlobal("document", { currentScript: { previousElementSibling: style } });
    new Function("document", "requestAnimationFrame", "getComputedStyle", js)(document, (f: () => void) => frames.push(f), (s: unknown) => { expect(s).toBe(style); seen.push(style.media); return { color: "" }; });
    expect(seen).toEqual(["(prefers-reduced-motion:no-preference)"]); // on, and worked out before the first picture
    frames.shift()!();
    expect(style.media).toBe("(prefers-reduced-motion:no-preference)");
    frames.shift()!();
    expect(style.media).toBe("not all");
  });
});

describe("the names agree", () => {
  it("across what is tapped, the page that opens and the motion", () => {
    const css = read("app/moves.css"), home = read("components/xp/XpAppHome.tsx"), nav = read("components/xp/XpListNav.tsx");
    for (const n of ["mm-xp-card", "mm-xp-name", "mm-pass"]) expect(css).toContain(`::view-transition-group(${n})`);
    for (const c of ["xh-hero", "xh-x", "xh-hero-t", "xh-x-t"]) { expect(nav).toContain(`.${c}`); expect(home).toMatch(new RegExp(`["\`]${c}[" ]`)); }
    // every move waits for a visitor who has not asked for less motion
    expect(css.slice(0, css.indexOf("@media (prefers-reduced-motion: no-preference)"))).not.toMatch(/::view-transition/);
  });
});
