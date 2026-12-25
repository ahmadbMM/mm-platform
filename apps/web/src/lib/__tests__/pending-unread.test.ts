import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";
import AccountPage from "../../app/[locale]/account/[[...part]]/page";
import { GET } from "../../app/api/account/pending/route";
import UnreadSeen from "@/components/account/UnreadSeen";
import MembersArea from "@/components/club/MembersArea";
import { unreadCommOf } from "../account-notify";
import { hubFeedOf } from "../hub-feed";
import { memberArea } from "../members";
import { resetRides } from "../rides";
import { resetSiteContent } from "../site";

// The header's unread dot (components/account/pending-any.ts, engagement-9): it hears the count on the answer the
// pop-ups already ask for and never asks itself. It goes by what was read, never by which page is open: My Account's
// own count, the feed The Club read, an ended session. A sign-in or sign-out forgets it.
const jar = vi.hoisted(() => ({ account: "" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "mm_acct" && jar.account ? { name: n, value: jar.account } : undefined) }), headers: async () => new Headers() }));

const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const answer = (body: unknown) => vi.fn(async () => ({ ok: true, json: async () => body }));
const load = () => import("@/components/account/pending-any");
/** A header listening: the count it shows each time it is told to look again. */
function header(m: Awaited<ReturnType<typeof load>>) {
  const shown: number[] = [];
  return { shown, gone: m.onUnread(() => shown.push(m.unreadNow())) };
}

beforeEach(() => { vi.resetModules(); store.clear(); vi.stubGlobal("localStorage", storage); vi.stubGlobal("sessionStorage", storage); });
afterEach(() => { jar.account = ""; vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the unread dot", () => {
  it("reads the count from the answer", async () => {
    const m = await load();
    expect(m.unreadIn({ signedIn: true, unread: 3 })).toBe(3);
    expect(m.unreadIn({ signedIn: true, unread: 0 })).toBe(0);
    expect(m.unreadIn({ signedIn: false })).toBe(0);
    expect(m.unreadIn({ signedIn: true })).toBeNull();
    expect(m.unreadIn({ signedIn: true, unread: null })).toBeNull();
    expect(m.unreadIn(null)).toBeNull();
  });
  it("hears the pop-ups' answer without asking; the header of the next page knows the count before it listens", async () => {
    const f = answer({ signedIn: true, any: { waiver: false }, unread: 2 });
    vi.stubGlobal("fetch", f);
    const m = await load();
    const first = header(m);
    expect(m.unreadNow()).toBe(0);
    expect(f).not.toHaveBeenCalled();
    await m.nothingWaits("waiver", "k", 1000);
    expect(f).toHaveBeenCalledTimes(1);
    expect(first.shown).toEqual([2]);
    first.gone();
    expect(m.unreadNow()).toBe(2);
    const next = header(m);
    m.unreadSaid(0, 0, 100);
    expect(next.shown).toEqual([0]);
    expect(first.shown).toEqual([2]);
  });
  it("keeps the count over a reload inside the quiet windows, and drops an answer asked for before My Account said its own", async () => {
    vi.stubGlobal("fetch", answer({ signedIn: true, any: {}, unread: 2 }));
    let m = await load();
    await m.nothingWaits("waiver", "k", 1000);
    vi.resetModules();
    m = await load();
    expect(m.unreadNow()).toBe(2);
    const { shown } = header(m);
    const asked = m.nothingWaits("waiver", "k", 1000);
    m.unreadSaid(0, 0, 100);
    await asked;
    expect(shown).toEqual([0]);
    expect(m.unreadNow()).toBe(0);
  });
  it("lets the newest page speak: an older one that Back brings again puts out no newer dot", async () => {
    vi.stubGlobal("fetch", answer({ signedIn: true, any: {}, unread: 2, comm: 1 }));
    const m = await load();
    vi.setSystemTime(1_000_000);
    m.unreadSaid(0, 0, 500); // the server's time: only pages are compared by it
    vi.setSystemTime(1_010_000);
    await m.nothingWaits("waiver", "k", 1000); // two updates since
    expect(m.unreadNow()).toBe(2);
    m.unreadSaid(0, 0, 500);
    m.clubSeen(400);
    expect(m.unreadNow()).toBe(2);
    m.unreadSaid(3, 0, 600);
    expect(m.unreadNow()).toBe(3);
  });
  it("leaves the Community's part out once The Club is opened, of an answer asked for before it too", async () => {
    vi.stubGlobal("fetch", answer({ signedIn: true, any: {}, unread: 3, comm: 2 }));
    const m = await load();
    vi.setSystemTime(1_000_000);
    const asked = m.nothingWaits("waiver", "k", 1000);
    vi.setSystemTime(1_000_200);
    m.clubSeen(500);
    await asked;
    expect(m.unreadNow()).toBe(1);
    vi.setSystemTime(1_010_000);
    await m.nothingWaits("waiver", "k", 1000); // asked after it: two more from the Community since
    expect(m.unreadNow()).toBe(3);
    m.clubSeen(600);
    expect(m.unreadNow()).toBe(1);
    m.clubSeen(700);
    expect(m.unreadNow()).toBe(1);
  });
  it("forgets the count across a sign-in or sign-out, and the header hears it where nobody is signed in", async () => {
    vi.stubGlobal("fetch", answer({ signedIn: true, any: {}, unread: 4 }));
    const m = await load();
    const { shown } = header(m);
    await m.nothingWaits("waiver", "k", 1000);
    store.set("mm_auth_gen", "new");
    expect(m.unreadNow()).toBe(0);
    store.delete("mm_auth_gen"); // a session that only ended leaves the sign-in mark as it was
    expect(m.unreadNow()).toBe(4);
    vi.setSystemTime(Date.now() + 10_000);
    const asked = m.nothingWaits("waiver", "k", 1000); // asked just before the page learnt of it
    m.forgetUnread();
    await asked;
    expect(shown).toEqual([4, 0]);
    expect(m.unreadNow()).toBe(0);
    expect(store.has("mm_upd_unread")).toBe(false);
  });
  it("goes from page to page with the browser's storage off", async () => {
    const off = () => { throw new Error("storage off"); };
    vi.stubGlobal("localStorage", { getItem: off, setItem: off, removeItem: off });
    vi.stubGlobal("sessionStorage", { getItem: off, setItem: off, removeItem: off });
    vi.stubGlobal("fetch", answer({ signedIn: true, any: {}, unread: 2 }));
    const m = await load();
    await m.nothingWaits("waiver", "k", 1000);
    expect(m.unreadNow()).toBe(2);
    m.forgetUnread();
    expect(m.unreadNow()).toBe(0);
  });
});

// The database as the site reads it: a function's answer by its name; one not named here is not there. Nothing real is read.
const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const failed = () => json({ code: "57014", message: "canceling statement due to statement timeout" }, 500);
function database(answers: Record<string, () => Response>) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const fn = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? "";
    return answers[fn]?.() ?? (fn ? json({ code: "PGRST202", message: "Could not find the function" }, 404) : json([]));
  }));
}

describe("the pop-ups' shared answer", () => {
  const ask = async (unread: () => Response) => {
    database({ my_bookings: () => json([]), customer_updates_unread: unread });
    return (await GET(new Request("https://micromobility.sa/api/account/pending", { headers: { cookie: `mm_acct=c1~${TOKEN}` } }))).json();
  };
  it("carries the count and the Community's part of it: none for a session that ended, nothing when the database did not say", async () => {
    expect(await ask(() => json({ ok: true, n: 3, comm: 2 }))).toMatchObject({ signedIn: true, unread: 3, comm: 2 });
    expect(await ask(() => json({ ok: false, error: "denied" }))).toMatchObject({ signedIn: true, unread: 0, comm: 0 });
    expect(await ask(failed)).toMatchObject({ signedIn: true, unread: null, comm: 0 });
  });
  it("reads the Community's part safely", () => {
    expect([{ ok: true, n: 3 }, { ok: true, n: 1, comm: 5 }, { ok: true, n: 0, comm: 1 }, { ok: true, n: 2, comm: "x" }, null].map(unreadCommOf)).toEqual([0, 1, 0, 0, 0]);
  });
});

describe("the pages that read the updates", () => {
  type Said = { at: number; n?: number; comm?: number };
  /** What a page tells the header (UnreadSeen), from the tree it returned. */
  function said(n: unknown): Said[] {
    if (Array.isArray(n)) return n.flatMap(said);
    if (!isValidElement(n)) return [];
    return n.type === UnreadSeen ? [(n as ReactElement<Said>).props] : said((n.props as { children?: unknown }).children);
  }
  const account = async (part: string[] | undefined, answers: Record<string, () => Response>) => {
    resetRides(); resetSiteContent();
    jar.account = `c1~${TOKEN}`;
    database({ customer_profile: () => json([{ name: "Sara Khalid", email: "sara@example.com", phone: "+966500000001" }]), my_bookings: () => json([]), ...answers });
    return said(await AccountPage({ params: Promise.resolve({ locale: "en", part }), searchParams: Promise.resolve({}) }));
  };
  it("My Account gives the count its menu says, none once Updates listed them, and says nothing of what it could not read", async () => {
    const unread = { customer_updates_unread: () => json({ ok: true, n: 3, comm: 2 }) };
    const from = Date.now();
    const menu = await account(undefined, unread);
    expect(menu).toEqual([{ n: 3, comm: 2, at: expect.any(Number) }]);
    expect(menu[0].at).toBeGreaterThanOrEqual(from);
    expect(menu[0].at).toBeLessThanOrEqual(Date.now());
    expect(await account(undefined, { customer_updates_unread: () => json({ ok: true, n: 0, comm: 0 }) })).toMatchObject([{ n: 0 }]);
    expect(await account(["updates"], { ...unread, customer_updates: () => json({ ok: true, rows: [] }) })).toMatchObject([{ n: 0 }]);
    expect(await account(["updates"], { ...unread, customer_updates: failed })).toMatchObject([{ n: 3, comm: 2 }]); // still unread
    expect(await account(["updates"], { customer_updates_unread: failed, customer_updates: failed })).toEqual([]);
  });
  it("The Club says the Community's part is read, once its feed was", () => {
    const area = memberArea({ status: 200, data: { ok: true, member: true, first_name: "Sara", credits: 0, tier: 0, next: 100, rides: 6, group_rides: 4, last: [], upcoming: [], announcements: [] }, message: "" });
    if (!area.ok || !area.member) throw new Error("not a member");
    const club = (hub: ReturnType<typeof hubFeedOf>) => said(MembersArea({ locale: "en", L: "en", area, tierNames: ["Rider", "Pro", "Legend"], nameOf: () => "", bookAt: () => "", today: "2026-12-25", empty: "None", hub }));
    expect(club(hubFeedOf({ status: 200, data: { ok: true, today: "2026-12-25" } }))).toEqual([{ at: expect.any(Number) }]);
    expect(club(hubFeedOf({ status: 500, data: null }))).toEqual([]);
  });
});
