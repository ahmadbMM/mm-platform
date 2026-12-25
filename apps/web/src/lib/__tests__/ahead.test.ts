import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetQuiet } from "@/components/account/quiet";
import { AHEAD_RULES, aheadOf, isOut, sayOut } from "../ahead";
import { ACCOUNT_FREE_PAGES, pageCacheKey } from "../page-cache";

// Fetching a page as a visitor goes to its link (lib/ahead.ts): only what the edge answers for that visitor
// (lib/page-cache.ts pageCacheKey, the edge's own rule), whichever kind of link it is.
const SITE = "https://micromobility.sa";
const IN = "NEXT_LOCALE=en; mm_acct=a~b", OUT = "NEXT_LOCALE=en";
const kept = (path: string, out: boolean, rsc = false) =>
  pageCacheKey(new Request(SITE + path + (rsc ? "?_rsc=x" : ""), { headers: { cookie: out ? OUT : IN, ...(rsc ? { rsc: "1" } : {}) } }), "v1") !== null;

// ── the speculation rules, read as a browser reads them ──
type Where = { and?: Where[]; not?: Where; href_matches?: string | string[]; selector_matches?: string | string[] };
type A = { href: string; attrs?: string[] };
const RULES = (JSON.parse(AHEAD_RULES) as { prefetch: { eagerness: string; where: Where }[] }).prefetch;
const list = (v: string | string[]) => (Array.isArray(v) ? v : [v]);
/** The few URL Pattern forms the rules use: a plain path, "*", ":name(...)", and "\?(.+)", a question that is there. */
function matches(pattern: string, href: string): boolean {
  const u = new URL(href, SITE);
  const [path, query] = pattern.split("\\?");
  const re = (s: string) => new RegExp(`^${s.split(/(\*|:[a-z]+\([^)]*\)|\([^)]*\))/).map((t) => (t === "*" ? ".*" : t.startsWith(":") ? t.replace(/^:[a-z]+/, "") : t.startsWith("(") ? t : t.replace(/[.+?^$|{}[\]\\/]/g, "\\$&"))).join("")}$`);
  return u.origin === SITE && re(path).test(u.pathname) && (query === undefined || re(query).test(u.search.slice(1)));
}
function holds(w: Where, a: A, out: boolean): boolean {
  if (w.and) return w.and.every((x) => holds(x, a, out));
  if (w.not) return !holds(w.not, a, out);
  if (w.href_matches) return list(w.href_matches).some((p) => matches(p, a.href));
  return list(w.selector_matches ?? []).some((s) => {
    if (s === "html[data-signed=out] a") return out;
    const m = /^a\[([a-z-]+)(?:~=([a-z]+))?\]$/.exec(s);
    if (!m) throw new Error(`a selector this test does not read: ${s}`);
    return (a.attrs ?? []).includes(m[2] ? `${m[1]}=${m[2]}` : m[1]);
  });
}
const when = (a: A | string, out: boolean) => RULES.find((r) => holds(r.where, typeof a === "string" ? { href: a } : a, out))?.eagerness ?? null;

// ── the site's pages, from its own folders ──
const APP = resolve(__dirname, "../../app/[locale]");
const SAMPLE: Record<string, string> = { "[kind]": "saturday-ride", "[date]": "2026-12-26", "[slug]": "chain-care", "[category]": "road", "[sub]": "carbon", "[model]": "alvas-da54", "[...rest]": "", "[id]": "12", "[no]": "1001", "[token]": "abcdef", "[cat]": "helmets", "[[...part]]": "", "[[...id]]": "" };
const pages = (dir: string, at = ""): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === "[...rest]" ? [] : pages(join(dir, e.name), SAMPLE[e.name] === "" ? at : `${at}/${SAMPLE[e.name] ?? e.name}`)) : e.name === "page.tsx" ? [at || "/"] : []);
const PAGES = [...new Set(pages(APP))];
// staging's store and Marketplace: some of their pages are kept, and none is fetched ahead (lib/ahead.ts)
const NEVER = /^\/(?:store|marketplace)(?:\/|$)/;
const FORMS = ["/community/registration", "/petromin", "/saturday", "/lockers", "/farmhouse"];

describe("the pages fetched ahead", () => {
  it("knows the site's pages from its folders", () => {
    for (const p of ["/", "/club", "/account", "/bookings", "/journal/chain-care", "/experiences/saturday-ride/2026-12-26/book", ...FORMS]) expect(PAGES, p).toContain(p);
    expect(PAGES.filter((p) => /[[\]]/.test(p))).toEqual([]); // a new kind of folder needs a sample above
  });
  it("are only ones the edge answers for that visitor, by a plain link and by the site's own, signed in or not", () => {
    for (const out of [true, false]) {
      for (const p of PAGES) {
        if (!FORMS.includes(p)) expect(!!when(p, out), `${p} by a plain link, out ${out}`).toBe(kept(p, out) && !NEVER.test(p));
        expect(aheadOf(p, out), `${p} by the site's link, out ${out}`).toBe(!FORMS.includes(p) && kept(p, out, true) && !NEVER.test(p));
      }
    }
  });
  it("for a signed-in rider, are the pages that are the same for everyone, and no other", () => {
    for (const p of ACCOUNT_FREE_PAGES) { expect(aheadOf(`/${p}`, false), p).toBe(true); expect(when(`/${p}/more`, false), p).toBe("moderate"); }
    for (const p of ["/", "/club", "/experiences", "/results", "/events", "/account", "/bookings"]) { expect(aheadOf(p, false), p).toBe(false); expect(when(p, false), p).toBeNull(); }
  });
  it("are fetched as the link is pressed, not before, where they say a date's places, and for a registration form", () => {
    for (const p of ["/experiences", "/experiences/yoga", "/experiences/yoga/2026-12-26", "/experiences/yoga/2026-12-26/book"]) expect(when(p, true), p).toBe("conservative");
    for (const p of FORMS) for (const out of [true, false]) { expect(when(p, out), p).toBe("conservative"); expect(aheadOf(p, out), p).toBe(false); }
    for (const p of ["/", "/club", "/events", "/journal/chain-care"]) expect(when(p, true), p).toBe("moderate");
  });
  it("are never an address with a question in it, a file, another site's, one that does something when asked, or an old language address", () => {
    const never = ["/events?kind=yoga", "/journal?tag=care", "/about?x=1", "/experiences?view=calendar&month=2027-01", "/community/registration?classic=1", "/share/route.pdf", "/site/logo.png",
      "https://stepdragon.com.sa/about", "https://experiences.micromobility.sa/", "//evil.example/about", "/api/account/volunteer-portal", "/api/account/app-signin", "/api/account/handoff/start", "/store", "/store/x", "/media/home/x",
      "/ride/route", "/claim/0123", "/account/updates", "/account/contact", "/ask/farm-ideas", "/preview", "/login", "/bikes/42", "/testimonials/write", "/ar", "/ar/club", "/en/about", "/de/journal/chain-care", "mailto:x@example.com", "tel:+966", "#card", ""];
    for (const out of [true, false]) for (const href of never) {
      expect(aheadOf(href, out), href).toBe(false);
      if (href && href !== "#card") expect(when(href, out), href).toBeNull();
    }
    expect(aheadOf({ pathname: "/about" }, true)).toBe(false);
    expect(aheadOf("/club#card", true)).toBe(true); // a place on a page is that page
  });
  it("leave the site's own links to themselves, and a new tab, a file to save and a link marked nofollow alone", () => {
    for (const attr of ["data-nav", "target", "download", "rel=nofollow"]) for (const p of ["/about", "/club", "/experiences", "/petromin"]) expect(when({ href: p, attrs: [attr] }, true), `${attr} ${p}`).toBeNull();
  });
});

describe("who is signed in, for the links", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("is a mark on the document the page's first check sets, and a sign-in or sign-out takes back", () => {
    const marks = new Map<string, string>();
    vi.stubGlobal("document", { documentElement: { setAttribute: (k: string, v: string) => marks.set(k, v), getAttribute: (k: string) => marks.get(k) ?? null, removeAttribute: (k: string) => marks.delete(k) } });
    expect(isOut()).toBe(false); // not known: nothing of anyone's own is fetched
    sayOut(true);
    expect([...marks]).toEqual([["data-signed", "out"]]); // what the rules read: html[data-signed=out]
    expect(isOut()).toBe(true);
    sayOut(false);
    expect(isOut()).toBe(false);
    sayOut(true);
    forgetQuiet(); // the booking steps sign a rider in without loading the page again
    expect(isOut()).toBe(false);
  });
  it("is said by the check every page makes, and the layout writes the rules once", () => {
    const src = (f: string) => readFileSync(resolve(__dirname, "../..", f), "utf8");
    expect(src("components/account/EmergencyGateLoader.tsx")).toMatch(/sayOut\(b\.out === true\)/);
    expect(src("app/[locale]/layout.tsx").match(/<script type="speculationrules" dangerouslySetInnerHTML=\{\{ __html: AHEAD_RULES \}\} \/>/g)).toHaveLength(1);
    expect(AHEAD_RULES).not.toMatch(/[<>]/); // written into the page as it is
  });
});
