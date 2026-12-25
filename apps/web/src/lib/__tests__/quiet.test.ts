import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The pop-ups' quiet windows (components/account/quiet.ts): a sign-in through the booking app's hand-over lands on
// /account?handoff=done with no sign-in form, and the first look at a window there forgets the last account's
// (bug hunt 2026-11-11): kept, the new account's waiver, sport question or rating stayed hidden for minutes.
const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const at = (search: string) => vi.stubGlobal("window", { location: { search } });

beforeEach(() => { vi.resetModules(); store.clear(); vi.stubGlobal("sessionStorage", storage); });
afterEach(() => vi.unstubAllGlobals());

describe("the quiet windows", () => {
  it("hold while they are open, on any page", async () => {
    const q = await import("@/components/account/quiet");
    at("");
    store.set(q.WAIVER_QUIET, String(Date.now() + 60_000));
    store.set(q.RATE_QUIET, String(Date.now() - 1));
    expect(q.isQuiet(q.WAIVER_QUIET)).toBe(true);
    expect(q.isQuiet(q.RATE_QUIET)).toBe(false);
    expect(q.isQuiet(q.SPORT_QUIET)).toBe(false);
  });
  it("are all forgotten once after a hand-over, then kept again for the new account", async () => {
    const q = await import("@/components/account/quiet");
    at("?handoff=done");
    for (const k of [q.EM_QUIET, q.SPORT_QUIET, q.WAIVER_QUIET, q.RATE_QUIET]) store.set(k, String(Date.now() + 60_000));
    expect(q.isQuiet(q.SPORT_QUIET)).toBe(false);
    expect(store.size).toBe(0);
    store.set(q.EM_QUIET, String(Date.now() + 60_000)); // the new account's own answer
    expect(q.isQuiet(q.EM_QUIET)).toBe(true);
  });
  it("a page the browser kept for Back is loaded again after a sign-out elsewhere, and only then", async () => {
    const local = new Map<string, string>(), reload = vi.fn();
    let shown: (e: { persisted: boolean }) => void = () => {};
    vi.stubGlobal("localStorage", { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v), removeItem: (k: string) => void local.delete(k) });
    vi.stubGlobal("window", { location: { search: "", reload }, addEventListener: (what: string, fn: typeof shown) => { if (what === "pageshow") shown = fn; } });
    const q = await import("@/components/account/quiet");
    shown({ persisted: true });
    q.forgetQuiet(); // a sign-in in this very document
    shown({ persisted: true });
    expect(reload).not.toHaveBeenCalled();
    local.set(q.AUTH_GEN, "another tab signed out");
    shown({ persisted: false }); // an ordinary load
    expect(reload).not.toHaveBeenCalled();
    shown({ persisted: true });
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("a sign-in or sign-out forgets the short-profile mark and changes the device's sign-in mark (bug hunt 2026-12-09)", async () => {
    const q = await import("@/components/account/quiet");
    const local = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v), removeItem: (k: string) => void local.delete(k) });
    store.set(q.PROF_SHORT, "1");
    const before = q.authGen();
    q.forgetQuiet();
    expect(store.has(q.PROF_SHORT)).toBe(false);
    expect(q.authGen()).not.toBe(before);
  });
  // After the review of 2026-12-25: a name, an email, a mobile and two people to call stayed in the tab for the next person.
  it("a sign-up being typed outlives a look at the sign-in form, and goes with a sign-in and a hand-over", async () => {
    const q = await import("@/components/account/quiet");
    store.set(q.SIGNUP_KEPT, "{}");
    q.forgetQuiet(); // the sign-in form as it opens
    expect(store.has(q.SIGNUP_KEPT)).toBe(true);
    q.forgetSignup(); // signed in
    expect(store.has(q.SIGNUP_KEPT)).toBe(false);
    store.set(q.SIGNUP_KEPT, "{}");
    at("?handoff=done");
    q.isQuiet(q.EM_QUIET);
    expect(store.has(q.SIGNUP_KEPT)).toBe(false);
  });
  it("a sign-out drops the sign-up, the ride suggestion and the merch order kept in the tab", async () => {
    const q = await import("@/components/account/quiet");
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { search: "", reload } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    for (const k of [q.SIGNUP_KEPT, q.RSG_KEPT, q.MERCH_KEPT]) store.set(k, "{}");
    q.signOut();
    expect([...store.keys()]).toEqual([]);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });
  it("ask when storage is off", async () => {
    const q = await import("@/components/account/quiet");
    at("");
    vi.stubGlobal("sessionStorage", { getItem: () => { throw new Error("off"); }, setItem: () => {}, removeItem: () => {} });
    expect(q.isQuiet(q.WAIVER_QUIET)).toBe(false);
  });
});

// The store's details kept for the visit (the checkout's draft, the back in stock form) are the signed-in account's: a
// sign-out forgets them, so the next account on a shared phone or the showroom's tablet never finds the last one's name,
// mobile, email and address filled in and ordered with (bug hunt 2026-11-18, stg5-1).
describe("a sign-out", () => {
  it("forgets the store's kept details with the quiet windows, and nothing else", async () => {
    const q = await import("@/components/account/quiet");
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { search: "", reload } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    store.set("mm-checkout", JSON.stringify({ contact: { name: "Sara Ali", phone: "0551234567", email: "s@example.com" } }));
    store.set("mm-notify", JSON.stringify({ name: "Sara Ali", phone: "0551234567" }));
    store.set("mm-cart-fulfil", "jeddah");
    store.set(q.WAIVER_QUIET, String(Date.now() + 60_000));
    q.signOut();
    expect([...store.keys()]).toEqual(["mm-cart-fulfil"]); // the way picked names nobody
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
  });
});
