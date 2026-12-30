import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";
import AccountPage from "../../app/[locale]/account/[[...part]]/page";
import BookingsPage from "../../app/[locale]/bookings/page";
import XpDatePage from "../../app/[locale]/experiences/[kind]/[date]/page";
import AccMenu from "@/components/account/AccMenu";
import SignIn from "@/components/account/SignIn";
import SignOut from "@/components/account/SignOut";
import RideRecord from "@/components/account/RideRecord";
import SportCard from "@/components/account/SportCard";
import Later from "@/components/site/Later";
import PageShell from "@/components/site/PageShell";
import PageWait from "@/components/site/PageWait";
import { AccountSkeleton, BookingsSkeleton } from "@/components/site/Skeleton";
import XpKind from "@/components/xp/XpKind";
import { resetRides } from "../rides";
import { resetSiteContent } from "../site";
import { SOON_MS, STAY_MS } from "../soon";
import { XP_V2_KEY } from "../xp/switch";

// The account page when the database does not answer in time (bug hunt 2026-11-10): a session that could not be checked
// is said so, not met with the sign-in form, and bookings that could not be read are said so, not "no rides" with every
// ride badge not earned. An answer is a refusal only when it comes: a session the booking app no longer accepts is an
// empty list (customer_profile), and an account with no bookings an empty list too (my_bookings).
const jar = vi.hoisted(() => ({ account: "", headers: {} as Record<string, string> }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "mm_acct" && jar.account ? { name: n, value: jar.account } : undefined) }), headers: async () => new Headers(jar.headers) }));

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const PROFILE = () => json([{ name: "Test Rider", email: "rider@example.test", phone: "+966500000000" }]);
const TIMEOUT = () => json({ code: "57014", message: "canceling statement due to statement timeout" }, 500);
const FAILED = "Something went wrong at our end. Check your connection and try again.";

/** Every element of `type` in a tree a page returned, its own children unrendered. */
function findAll(n: unknown, type: unknown, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(n)) { for (const x of n) findAll(x, type, out); return out; }
  if (!isValidElement(n)) return out;
  if (n.type === type) out.push(n);
  findAll((n.props as { children?: unknown }).children, type, out);
  return out;
}
/** The words written in a tree a page returned, components left undrawn. */
function words(n: unknown, out: string[] = []): string[] {
  if (typeof n === "string") out.push(n);
  else if (Array.isArray(n)) for (const x of n) words(x, out);
  else if (isValidElement(n)) words((n.props as { children?: unknown }).children, out);
  return out;
}
/** The account page signed in (or, with part "bookings", Bookings), each database function answered by `answer` (an empty
 *  list when it gives none). */
async function page(answer: (fn: string) => Response | null, part?: string[] | "bookings") {
  jar.account = "c1~a1b2c3d4e5f6a7b8c9d0";
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const fn = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? "";
    const a = fn ? answer(fn) : null;
    if (a) return a;
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/0" } });
    return json([]);
  }));
  const p = part === "bookings"
    ? await BookingsPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({}) })
    : await AccountPage({ params: Promise.resolve({ locale: "en", part }), searchParams: Promise.resolve({}) });
  return { p, text: words(p).join(" ") };
}

beforeEach(() => {
  resetRides(); resetSiteContent();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { jar.account = ""; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the account page when a read fails", () => {
  it("a session that could not be checked is said so, with the page once more and Sign out - never the sign-in form", async () => {
    const { p, text } = await page((fn) => (fn === "customer_profile" ? TIMEOUT() : null));
    expect(findAll(p, SignIn)).toHaveLength(0);
    expect(findAll(p, SignOut)).toHaveLength(1);
    expect(text).toContain("Please try again in a moment.");
    expect(findAll(p, "a").some((a) => (a.props as { href?: string }).href === "/account")).toBe(true);
  });
  it("a session the booking app no longer accepts is asked to sign in again", async () => {
    const { p } = await page(() => null);
    expect(findAll(p, SignIn)).toHaveLength(1);
  });
  it("bookings that could not be read are said so: not 'no rides', and Stats and Badges show no record", async () => {
    for (const part of ["bookings" as const, ["stats"], ["badges"]]) {
      const { p, text } = await page((fn) => (fn === "customer_profile" ? PROFILE() : fn === "my_bookings" ? TIMEOUT() : null), part);
      expect(text, String(part)).toContain(FAILED);
      expect(text, String(part)).not.toContain("No rides booked yet");
      expect(findAll(p, RideRecord), String(part)).toHaveLength(0);
    }
  });
  it("an account with no bookings is told it has none, as before", async () => {
    const { text } = await page((fn) => (fn === "customer_profile" ? PROFILE() : null), "bookings");
    expect(text).toContain("No rides booked yet");
    expect(text).not.toContain(FAILED);
    const stats = await page((fn) => (fn === "customer_profile" ? PROFILE() : null), ["stats"]);
    expect(findAll(stats.p, RideRecord)).toHaveLength(1);
    // signed in, Account is the menu, which ends with Log out (2026-11-19: the booking app's menu)
    const acct = await page((fn) => (fn === "customer_profile" ? PROFILE() : null));
    expect(findAll(acct.p, AccMenu).map((m) => (m.props as { logOut: string }).logOut)).toEqual(["Log out"]);
  });
  it("a sport list that cannot be read keeps the rider's own added sport, so Save does not drop it", async () => {
    const SPORT = () => json([{ competes: true, federations: ["cycling", "x_padbol"], other: null, asked: true }]);
    const { p } = await page((fn) => (fn === "customer_profile" ? PROFILE() : fn === "customer_sport" ? SPORT() : fn === "sport_option_list" ? TIMEOUT() : null), ["sport"]);
    const card = findAll(p, SportCard);
    expect(card).toHaveLength(1);
    const props = card[0].props as { initial: { feds: string[] }; added: { code: string }[] };
    expect(props.initial.feds).toContain("x_padbol");
    expect(props.added.map((o) => o.code)).toEqual(["x_padbol"]);
  });
});

describe("a rider's own page whose reads are late (lib/soon.ts)", () => {
  afterEach(() => { vi.useRealTimers(); jar.headers = {}; });
  /** The page as it is sent `ms` after it was asked for, with the read `slow` never answering. */
  const sent = async (slow: string, part?: string[] | "bookings", ms = SOON_MS) => {
    vi.useFakeTimers();
    jar.account = "c1~a1b2c3d4e5f6a7b8c9d0";
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      const fn = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? "";
      return fn === slow ? new Promise<Response>(() => {}) : Promise.resolve(fn === "customer_profile" ? PROFILE() : json([]));
    }));
    const p = part === "bookings"
      ? BookingsPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({}) })
      : AccountPage({ params: Promise.resolve({ locale: "en", part }), searchParams: Promise.resolve({}) });
    let out = false;
    p.then(() => { out = true; }, () => { out = true; });
    await vi.advanceTimersByTimeAsync(ms);
    return { p, out };
  };
  const waits = (p: ReactElement) => (p.props as { wait?: ReactElement }).wait;
  /** One of the rider's own pages, in its one element (soonPage): the header and footer are its layout's (PageFrame). */
  const own = (p: ReactElement) => { expect(p.type).toBe("div"); return (p.props as { children: ReactElement }).children; };
  /** A date's page inside the header and footer, which are drawn once, around what waits: their buttons work while it is
   *  read, and nothing opened in them is lost when it comes. */
  const page1 = (p: ReactElement) => { expect(p.type).toBe(PageShell); return (p.props as { children: ReactElement }).children; };
  it("goes out with its shape, and an address that is no page of the account is not found first", async () => {
    for (const [part, shape] of [[undefined, "menu"], [["contact"], "page"], [["stats"], "record"], [["badges"], "record"], ["bookings" as const, undefined]] as const) {
      const p = own(await (await sent("customer_profile", part as string[] | "bookings" | undefined)).p);
      expect(p.type, String(part)).toBe(Later);
      expect(waits(p)?.type, String(part)).toBe(shape ? AccountSkeleton : BookingsSkeleton);
      expect((waits(p)?.props as { at?: string }).at, String(part)).toBe(shape);
    }
    await expect((await sent("customer_profile", ["nope"])).p).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });
  it("draws no header, footer or main of its own in what waits", () => {
    const label = "Loading…";
    for (const wait of [PageWait({ locale: "en" }), BookingsSkeleton({ label }), ...(["menu", "page", "record"] as const).map((at) => AccountSkeleton({ label, at }))]) {
      expect(findAll(wait, PageShell)).toHaveLength(0);
      expect(findAll(wait, "main")).toHaveLength(0);
    }
  });
  it("waits longer for a move that starts in My Account, so the card and the menu stay on the screen", async () => {
    const at = (path: string, dest = "empty") => ({ referer: `https://micromobility.sa${path}`, "sec-fetch-dest": dest });
    for (const from of ["/account", "/account/contact", "/account?handoff=done"]) {
      jar.headers = at(from);
      expect((await sent("customer_profile", ["riding"], STAY_MS - 100)).out, from).toBe(false);
      expect((await sent("customer_profile", ["riding"], STAY_MS)).out, from).toBe(true);
    }
    // from another page, a page opened anew, and an address that only begins alike
    for (const h of [at("/club"), at("/account", "document"), at("/accountant"), { "sec-fetch-dest": "empty" }, { ...at("/account"), "sec-fetch-mode": "navigate" }]) {
      jar.headers = h;
      expect((await sent("customer_profile", ["riding"], SOON_MS)).out, JSON.stringify(h)).toBe(true);
    }
  });
  it("shows the profile card and the switch while the record is still being read", async () => {
    const p = own(await (await sent("customer_helper_path", ["badges"])).p); // the bookings are in, the badges are not
    expect(waits(p)).toBeUndefined(); // the page itself is here
    const inside = findAll(p, Later).slice(1);
    expect(inside).toHaveLength(1);
    expect(waits(inside[0])).toBeDefined();
    expect(words(p).join(" ")).toContain("Test Rider");
    expect(findAll(p, RideRecord)).toHaveLength(0);
  });
  it("a date's page is sent so to a signed-in rider alone, and never where it may turn out to be no page", async () => {
    vi.useFakeTimers();
    /** The page a moment after it was asked for, its reads (all but the site's own content) held until `answer`. */
    const ask = async (kind: string, { signedIn = true, on = true } = {}) => {
      resetRides(); resetSiteContent();
      jar.account = signedIn ? "c1~a1b2c3d4e5f6a7b8c9d0" : "";
      let answer = () => {};
      const held = new Promise<void>((r) => { answer = r; });
      vi.stubGlobal("fetch", vi.fn(async (url: string) => {
        if (String(url).includes("/site_content")) return json([{ key: XP_V2_KEY, value: on, updated_at: "2026-12-25T00:00:00Z" }]);
        await held;
        return json([]);
      }));
      let sent = false;
      const p = XpDatePage({ params: Promise.resolve({ locale: "en", kind, date: "2026-12-05" }) });
      p.then(() => { sent = true; }, () => {});
      await vi.advanceTimersByTimeAsync(3 * SOON_MS);
      return { p, sent: () => sent, answer };
    };
    const rider = await ask("open-sports-day");
    expect(rider.sent()).toBe(true);
    const el = page1((await rider.p) as ReactElement);
    expect([el.type, waits(el)?.type, waits(el)?.props]).toEqual([Later, PageWait, { locale: "en" }]);
    rider.answer();
    // a visitor's page the edge keeps for the next one: it waits, and goes out whole
    const visitor = await ask("open-sports-day", { signedIn: false });
    expect(visitor.sent()).toBe(false);
    visitor.answer();
    expect(findAll(await visitor.p, Later)).toHaveLength(0);
    expect(findAll(await visitor.p, XpKind)).toHaveLength(1);
    // the members' kinds, a tag's, one named only while it has a date, a word that is no kind, and the switch off
    for (const [kind, on] of [["farm-night", true], ["build-up-race", true], ["petromin", true], ["triathlon-youth", true], ["nope", true], ["open-sports-day", false]] as const) {
      const none = await ask(kind, { on });
      const what = `${kind}, the switch ${on ? "on" : "off"}`;
      if (on) expect(none.sent(), what).toBe(false);
      none.answer();
      await expect(none.p, what).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    }
    // one everyone may see that has no date just now: on to the list, under its picture (lib/xp/share-card.ts)
    const fri = await ask("friday-ride");
    expect(fri.sent()).toBe(false);
    fri.answer();
    await expect(fri.p).rejects.toMatchObject({ digest: expect.stringContaining("/experiences?about=friday-ride") });
  });
});
