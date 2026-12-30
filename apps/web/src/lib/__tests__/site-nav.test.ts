import { createElement, type ReactNode } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// The header and its menu (2026-12-30): Book on every page but Experiences, the booking steps and the booking forms, the cart a row of the
// phone's menu, Help and WhatsApp at that menu's end, the calendar under its own name, the store said to be another site,
// and the heading being read kept across a change of language.
const at = vi.hoisted(() => ({ path: "/", open: false, q: "" }));
vi.mock("@/i18n/navigation", () => ({ usePathname: () => at.path, Link: ({ children, locale, ...p }: { children?: ReactNode; locale?: string }) => createElement("a", { ...p, "data-to": locale }, children) }));
// the menu's state is the first the header keeps: open, it draws the sheet; the search's words are the only empty text kept
vi.mock("react", async (real) => {
  const r = await real<typeof import("react")>();
  let n = 0;
  return { ...r, useState: ((v: unknown) => { const s = r.useState(v); return typeof v === "boolean" && n++ % 2 === 0 && at.open ? [true, s[1]] : v === "" && at.q ? [at.q, s[1]] : s; }) as typeof r.useState };
});

import SiteFooter from "@/components/site/SiteFooter";
import SiteNav from "@/components/site/SiteNav";
import SiteSearch from "@/components/site/SiteSearch";
import { footerFrom, navFrom } from "@/components/site/PageShell";
import { siteSchema } from "@/content/pages/site";
import { TxProvider } from "@/i18n/TxProvider";
import { resolvePage } from "../content-core";
import { PLACE_MS, markPlace, returnToPlace } from "../keep-place";

const site = resolvePage(siteSchema, {}, "en");
const nav = (path: string, o: { open?: boolean; hidden?: string[]; noCart?: boolean; locale?: string } = {}) => {
  at.path = path; at.open = !!o.open;
  return renderToStaticMarkup(createElement(SiteNav, { locale: o.locale ?? "en", hidden: o.hidden ?? [], noCart: o.noCart, ...navFrom(site) }));
};
const sheet = (h: string) => h.slice(h.indexOf('id="mm-nav-sheet"'));
const BOOK = /<a href="\/experiences" class="mm-nav-book">Book<\/a>/;

describe("Book in the header", () => {
  it("is on every page but Experiences, a ride's page, the booking steps and the forms that book", () => {
    for (const p of ["/", "/help", "/club", "/account", "/signup", "/bookings", "/community/registration", "/experiences-of-old"]) expect(nav(p), p).toMatch(BOOK);
    for (const p of ["/experiences", "/events", "/experiences/open-sports-day", "/experiences/open-sports-day/2027-01-03", "/experiences/open-sports-day/2027-01-03/book", "/saturday", "/petromin", "/farmhouse", "/lockers"]) expect(nav(p), p).not.toContain("mm-nav-book");
  });
  it("goes with the page it opens", () => expect(nav("/", { hidden: ["experiences"] })).not.toContain("mm-nav-book"));
});

describe("the phone's menu", () => {
  it("ends with Help and WhatsApp, and holds the store's cart", () => {
    const s = sheet(nav("/", { open: true }));
    expect(s).toMatch(/Store cart<svg.*Language<svg.*href="\/help".*>Help<svg.*href="https:\/\/wa\.me\/966566668818".*>WhatsApp<svg/);
    expect(s.trimEnd().endsWith("</nav>")).toBe(true);
    expect(sheet(nav("/", { open: true, hidden: ["help"] }))).not.toContain('href="/help"');
    expect(sheet(nav("/", { open: true, noCart: true }))).not.toContain("Store cart");
  });
  it("takes the footer's WhatsApp, else the phone's own", () => {
    expect(navFrom({ ...site, social: { whatsapp: "" } }).whatsapp).toBe("https://wa.me/966566668818");
    expect(navFrom({ ...site, social: { whatsapp: "" }, contact: { phone: "" } }).whatsapp).toBe("");
  });
});

describe("the names in the header", () => {
  it("calls the month of sessions the calendar, unless staff named it", () => {
    expect(nav("/")).toMatch(/<a href="\/events">Calendar<\/a>/);
    expect(resolvePage(siteSchema, {}, "ar").menu).toMatchObject({ events: "التقويم" });
    expect(resolvePage(siteSchema, { "site.menu.events": { en: "Dates", ar: "المواعيد" } }, "en").menu).toMatchObject({ events: "Dates" });
  });
  it("is still found by the name it had, in the page's language", () => {
    const find = (q: string, hidden: string[] = []) => {
      at.q = q;
      const page = { locale: "fr", dict: { Events: "Événements", Calendar: "Calendrier" }, children: createElement(SiteSearch, { locale: "fr", hidden, onClose: () => {} }) };
      const h = renderToStaticMarkup(createElement(TxProvider, page));
      at.q = "";
      return h;
    };
    for (const q of ["événements", "calendrier", "events", "الفعاليات"]) expect(find(q), q).toMatch(/<a href="\/events">Calendrier</);
    expect(find("événements")).not.toContain('href="/help"');
    expect(find("événements", ["events"])).not.toContain('href="/events"');
  });
  it("says the store is another site, in a tab of its own: the header, the menu and the footer", () => {
    const h = nav("/", { open: true });
    expect(h.match(/<a href="\/store" target="_blank" rel="noopener" class="mm-nav-out">Store<svg/g)).toHaveLength(2);
    expect(h.match(/<a href="https:\/\/stepdragon\.com\.sa\/cart" target="_blank" rel="noopener"/g)).toHaveLength(2);
    const f = renderToStaticMarkup(createElement(SiteFooter, { locale: "en", c: footerFrom(site) }));
    expect(f).toMatch(/<a href="\/store" target="_blank" rel="noopener" class="mm-foot-out">Store<svg/);
    expect(f).toContain('<a href="/experiences">Experiences</a>');
  });
});

describe("the place kept across a change of language", () => {
  afterEach(() => vi.unstubAllGlobals());
  type Box = { tagName: string; id: string; heads: Head[] };
  type Head = { y: number; box: Box; went: number; shown: boolean; getClientRects(): unknown[]; getBoundingClientRect(): { top: number }; scrollIntoView(): void; folded: { went: number } | null; closest(s: string): unknown; parentElement: { closest(s: string): Box | null } };
  function browser() {
    const kept = new Map<string, string>(), win = { scrollY: 0, innerHeight: 844 };
    const box = (tagName: string, id: string, ys: number[]): Box => {
      const b: Box & { querySelectorAll: () => Head[]; closest: () => Box; scrollIntoView: () => void } = { tagName, id, heads: [], querySelectorAll: () => b.heads, closest: () => b, scrollIntoView: () => {} };
      b.heads = ys.map((y): Head => ({ y, box: b, went: 0, shown: true, getClientRects: () => (h(y)?.shown ? [1] : []), getBoundingClientRect: () => ({ top: y - win.scrollY }), scrollIntoView() { this.went++; }, folded: null, closest(s) { return s === "summary" ? null : s.startsWith("details") ? this.folded : b; }, parentElement: { closest: () => (b.id ? b : null) } }));
      const h = (y: number) => b.heads.find((x) => x.y === y);
      return b;
    };
    const main = box("MAIN", "mm-main", [100, 900, 2000, 3500]), foot = box("FOOTER", "", [5000, 5100]);
    vi.stubGlobal("window", win);
    vi.stubGlobal("CSS", { escape: (s: string) => s });
    vi.stubGlobal("location", { pathname: "/help" });
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal("document", { querySelectorAll: () => [...main.heads, ...foot.heads], querySelector: (s: string) => (s === "#mm-main" ? main : s === "footer" ? foot : null) });
    const frames: (() => void)[] = [], heard: Record<string, () => void> = {};
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => void frames.push(f));
    vi.stubGlobal("addEventListener", (e: string, f: () => void) => { heard[e] = f; });
    vi.stubGlobal("removeEventListener", (e: string) => { delete heard[e]; });
    // load: a new page, which begins at its top
    return { kept, win, main, foot, heard, load: (y = 0) => { win.scrollY = y; returnToPlace(); }, frame: () => frames.splice(0).forEach((f) => f()) };
  }

  it("goes to the heading of the part being read, once", () => {
    const b = browser();
    b.win.scrollY = 2600;
    markPlace();
    b.load();
    expect([...b.main.heads, ...b.foot.heads].map((h) => h.went)).toEqual([0, 0, 1, 0, 0, 0]);
    expect(b.kept.size).toBe(0);
    b.frame();
    expect(b.main.heads[2].went).toBe(2); // held while the page still arrives
    expect(Object.keys(b.heard)).toContain("touchmove"); // a finger already on the screen as the page began
    b.heard.wheel(); // the visitor moves the page
    b.frame(); b.frame();
    expect(b.main.heads[2].went).toBe(2);
    b.load();
    expect(b.main.heads[2].went).toBe(2);
  });
  it("goes to the row of a section that is shut again, and lets go of a page the visitor moved", () => {
    const b = browser();
    b.win.scrollY = 2600; markPlace();
    const row = { went: 0, parentElement: null, getClientRects: () => [1], getBoundingClientRect: () => ({ top: 1500 - b.win.scrollY }), scrollIntoView() { this.went++; b.win.scrollY = 1436; } };
    b.main.heads[2].folded = row;
    vi.useFakeTimers({ now: Date.now(), toFake: ["Date"] });
    b.load(); b.win.scrollY = 0; b.frame(); // the page's own beginning at its top does not count
    expect([row.went, b.main.heads[2].went]).toEqual([2, 0]);
    vi.setSystemTime(Date.now() + 1500);
    b.win.scrollY = 0; b.frame(); b.frame();
    vi.useRealTimers();
    expect(row.went).toBe(2);
    // a heading folded away is not the one being read
    b.win.scrollY = 2600; markPlace();
    expect(JSON.parse(b.kept.get("mm-place")!).n).toBe(1);
  });
  it("leaves a page the visitor moved before its scripts ran where they moved it", () => {
    const b = browser();
    b.win.scrollY = 2600; markPlace();
    b.load(300); b.frame();
    expect(b.main.heads[2].went).toBe(0);
    expect([b.kept.size, Object.keys(b.heard).length]).toEqual([0, 0]);
    // an address with a #part opens at it by itself: that is no visitor's doing
    b.win.scrollY = 2600; markPlace();
    vi.stubGlobal("location", { pathname: "/help", hash: "#care" });
    b.load(300);
    expect(b.main.heads[2].went).toBe(1);
  });
  it("counts the footer's headings on their own", () => {
    const b = browser();
    b.win.scrollY = 5050; // the first is gone above, the second is on the screen
    markPlace(); b.load();
    expect(b.foot.heads.map((h) => h.went)).toEqual([0, 1]);
  });
  it("takes the first heading on the screen, not one further down it", () => {
    const b = browser();
    b.win.scrollY = 4900;
    markPlace(); b.load();
    expect(b.foot.heads.map((h) => h.went)).toEqual([1, 0]);
  });
  it("leaves a page read from its top, another page and an old note alone", () => {
    const b = browser();
    b.win.scrollY = 60; markPlace();
    expect(b.kept.size).toBe(0);
    b.win.scrollY = 2600; markPlace();
    vi.stubGlobal("location", { pathname: "/club" }); b.load();
    expect(b.main.heads[2].went).toBe(0);
    vi.stubGlobal("location", { pathname: "/help" });
    vi.useFakeTimers({ now: Date.now() - PLACE_MS - 1000 }); markPlace(); vi.useRealTimers(); b.load();
    expect(b.main.heads[2].went).toBe(0);
  });
  it("waits for a heading that is not there yet", () => {
    const b = browser(), all = b.main.heads;
    b.win.scrollY = 2600; markPlace();
    b.main.heads = []; b.load(); b.frame();
    b.main.heads = all; b.frame();
    expect(all[2].went).toBe(1);
  });
});
