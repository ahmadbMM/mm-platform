import { readFileSync, readdirSync } from "node:fs";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { AccountSkeleton, BookingsSkeleton, BookSkeleton, LiveSkeleton, MembersSkeleton } from "@/components/site/Skeleton";
import AccountPage from "@/app/[locale]/account/[[...part]]/page";
import BookingsPage from "@/app/[locale]/bookings/page";
import ClubPage from "@/app/[locale]/club/page";
import EventsPage from "@/app/[locale]/events/page";
import LivePage from "@/app/[locale]/live/page";
import SignIn from "@/components/account/SignInOnDemand";
import EmptyState, { type EmptyNext } from "@/components/site/EmptyState";
import Later from "@/components/site/Later";
import { resetRides } from "../rides";
import { resetSiteContent } from "../site";
import { SOON_MS } from "../soon";

// A page read for one rider alone shows its shape with the first bytes (2026-12-25), instead of the last page frozen on the
// screen until every read is back. The pages everyone shares keep no skeleton: theirs is the copy the edge holds.
const jar = vi.hoisted(() => ({ account: "" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "mm_acct" && jar.account ? { name: n, value: jar.account } : undefined) }), headers: async () => new Headers() }));
const draw = renderUntyped as (el: ReactElement) => string;
const SRC = new URL("../../", import.meta.url), APP = new URL("app/[locale]/", SRC);
const css = (dir: string): string[] => readdirSync(new URL(dir, SRC), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (`${dir}${e.name}` === "forms" ? [] : css(`${dir}${e.name}/`)) : e.name.endsWith(".css") ? [dir + e.name] : []));

describe("a page on its way", () => {
  it("stands under a header and a footer that stay, and is never a loading.tsx, which would show it before a page that is ready too", () => {
    for (const p of ["account/", "bookings/", "live/"]) expect(readFileSync(new URL(`${p}layout.tsx`, APP), "utf8"), p).toContain("<PageFrame locale={(await params).locale}");
    const loading = (dir: string): string[] => readdirSync(new URL(dir, APP), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? loading(`${dir}${e.name}/`) : /^loading\.[jt]sx?$/.test(e.name) ? [dir + e.name] : []));
    expect(loading("")).toEqual([]);
  });
  it("says one word to a screen reader, and shows none", () => {
    const label = "Loading…", one = `<p class="mm-sr" role="status">${label}</p><div class="`;
    const shapes: ReactElement[] = [BookingsSkeleton, LiveSkeleton, BookSkeleton, MembersSkeleton].map((S) => createElement(S, { label }));
    for (const el of [...shapes, ...(["menu", "page", "record"] as const).map((at) => createElement(AccountSkeleton, { label, at }))]) {
      const html = draw(el);
      expect(html.startsWith(one)).toBe(true);
      expect(html.replace(/<[^>]*>/g, "")).toBe(label);
      expect(html).toContain('aria-hidden="true"');
    }
  });
  it("has one shimmer for the whole site, still when less motion is asked for", () => {
    const own = css("").filter((f) => /@keyframes[^{]*\{[^}]*background-position/.test(readFileSync(new URL(f, SRC), "utf8")));
    expect(own).toEqual(["components/site/skeleton.css"]);
    expect(readFileSync(new URL(own[0], SRC), "utf8")).toContain("@media (prefers-reduced-motion: reduce) { .mm-sk { animation: none; } }");
  });
});

/** Every element of `type` in a tree a page returned, its own children unrendered. */
function findAll(n: unknown, type: unknown, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(n)) { for (const x of n) findAll(x, type, out); return out; }
  if (!isValidElement(n)) return out;
  if (n.type === type) out.push(n);
  findAll((n.props as { children?: unknown }).children, type, out);
  return out;
}

describe("when a page shows its shape (lib/soon.ts)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetRides(); resetSiteContent();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => { jar.account = ""; vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
  const params = (part?: string[]) => ({ params: Promise.resolve({ locale: "en", part }), searchParams: Promise.resolve({}) });
  /** What a page has sent a moment after it was asked for: its element, or null while it still holds its answer. `late`: a
   *  database function (or, "", every read) that does not answer until `answer()`; `area`: what member_area says; `on`: the Experiences page's switch. */
  const ask = async (page: () => Promise<ReactNode>, { late = null as string | null, signedIn = true, area = {} as unknown, on = true } = {}) => {
    jar.account = signedIn ? "c1~a1b2c3d4e5f6a7b8c9d0" : "";
    let answer = () => {};
    const held = new Promise<void>((r) => { answer = r; });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const fn = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? "";
      if (late === "" || (late && fn === late)) await held;
      return json(fn === "customer_profile" ? [{ name: "Test Rider", email: "rider@example.test", phone: "+966500000000" }] : fn === "member_area" ? area : String(url).includes("/site_content") ? [{ key: "page.experiences.visible", value: on, updated_at: "2026-12-25T00:00:00Z" }] : []);
    }));
    let sent: ReactNode = null;
    const p = page();
    p.then((x) => { sent = x; }, () => {});
    await vi.advanceTimersByTimeAsync(3 * SOON_MS);
    return { p, sent: () => sent, answer };
  };
  const shape = (n: ReactNode) => findAll(n, Later).map((l) => (l.props as { wait?: ReactElement<{ at?: string }> }).wait).filter((w) => w !== undefined).map((w) => [w.type, w.props.at]);
  const own = [
    ["/account", () => AccountPage(params()), AccountSkeleton, "menu"], ["/account/contact", () => AccountPage(params(["contact"])), AccountSkeleton, "page"],
    ["/account/stats", () => AccountPage(params(["stats"])), AccountSkeleton, "record"], ["/account/badges", () => AccountPage(params(["badges"])), AccountSkeleton, "record"],
    ["/bookings", () => BookingsPage(params()), BookingsSkeleton, undefined], ["/live", () => LivePage(params()), LiveSkeleton, undefined],
  ] as const;
  it("only while its account is late: a page that is ready goes out whole, with no grey before it", async () => {
    for (const [at, page, Shape, part] of own) {
      const late = await ask(page, { late: "customer_profile" });
      expect(shape(late.sent()), at).toEqual([[Shape, part]]);
      late.answer();
      const ready = await ask(page);
      expect([ready.sent() !== null, shape(ready.sent())], at).toEqual([true, []]);
    }
  });
  it("never to a browser with no account in it: the sign-in goes out whole, however late its words are", async () => {
    for (const [at, page] of own) {
      resetSiteContent();
      const out = await ask(page, { late: "", signedIn: false });
      expect(out.sent(), at).toBeNull();
      out.answer();
      await vi.advanceTimersByTimeAsync(SOON_MS);
      expect([shape(out.sent()), findAll(out.sent(), SignIn).length], at).toEqual([[], 1]);
    }
  });
  it("never for an address that is no page of the account: not found, before anything is sent", async () => {
    for (const part of [["nope"], ["contact", "more"]]) {
      const none = await ask(() => AccountPage(params(part)), { late: "customer_profile" });
      await expect(none.p).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    }
  });
  it("on the Club for a member alone: anyone else would see a card on its way and then a small box", async () => {
    const member = { ok: true, member: true, first_name: "Test", upcoming: [], last: [] };
    const club = () => ClubPage({ params: Promise.resolve({ locale: "en" }) });
    expect(shape((await ask(club, { late: "hub_feed", area: member })).sent())).toEqual([[MembersSkeleton, undefined]]);
    expect(shape((await ask(club, { area: member })).sent())).toEqual([]);
    // who they are is not known yet: nothing is sent that could turn out to be the wrong box
    const unknown = await ask(club, { late: "member_area", area: { ok: true, member: false, first_name: "Test" } });
    expect(unknown.sent()).toBeNull();
    unknown.answer();
    await vi.advanceTimersByTimeAsync(SOON_MS);
    expect(shape(unknown.sent())).toEqual([]);
    expect(findAll(unknown.sent(), "div").some((d) => (d.props as { className?: string }).className === "club-notmember")).toBe(true);
  });
  it("an empty Events page leads to the dates on Experiences, never to the ride-code form", async () => {
    for (const [on, next] of [[true, { href: "/experiences", label: "See the dates" }], [false, null]] as const) {
      resetSiteContent();
      const out = await ask(() => EventsPage({ params: Promise.resolve({ locale: "en" }) }), { signedIn: false, on });
      expect(findAll(out.sent(), EmptyState).map((e) => (e.props as { next?: EmptyNext | null }).next), `the page ${on ? "on" : "off"}`).toEqual([next]);
    }
  });
});
