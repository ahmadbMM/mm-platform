import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
  it("are kept, and the sign-in mark with them, when the hand-over's address is loaded again by a reload or by Back", async () => {
    for (const [type, again] of [["reload", true], ["back_forward", true], ["navigate", false]] as const) {
      vi.resetModules();
      const local = new Map<string, string>([["mm_auth_gen", "in.1.a~1.a"]]);
      vi.stubGlobal("localStorage", { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v), removeItem: (k: string) => void local.delete(k) });
      vi.stubGlobal("performance", { getEntriesByType: () => [{ type }] });
      const q = await import("@/components/account/quiet");
      at("?handoff=done");
      store.set(q.EM_QUIET, String(Date.now() + 60_000));
      expect(q.isQuiet(q.EM_QUIET), type).toBe(again);
      expect(q.authGen() === "in.1.a~1.a", type).toBe(again);
    }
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
  // A name, an email, a mobile and someone to call: kept on the device for twelve hours since 2026-12-30, never for the next
  // person who signs in or out.
  const device = () => {
    const local = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v), removeItem: (k: string) => void local.delete(k) });
    return local;
  };
  it("a sign-up being typed outlives a look at the sign-in form, and goes with a sign-in and a hand-over", async () => {
    const q = await import("@/components/account/quiet"), local = device();
    local.set(q.SIGNUP_KEPT, "{}");
    q.forgetQuiet(); // the sign-in form as it opens
    expect(local.has(q.SIGNUP_KEPT)).toBe(true);
    q.forgetSignup(); // signed in
    expect(local.has(q.SIGNUP_KEPT)).toBe(false);
    local.set(q.SIGNUP_KEPT, "{}");
    store.set(q.SIGNUP_KEPT, "{}"); // a tab open since the form was kept in the tab
    at("?handoff=done");
    q.isQuiet(q.EM_QUIET);
    expect([local.has(q.SIGNUP_KEPT), store.has(q.SIGNUP_KEPT)]).toEqual([false, false]);
  });
  it("one kept longer than twelve hours goes as any page opens", async () => {
    const q = await import("@/components/account/quiet"), local = device();
    vi.stubGlobal("window", { location: { search: "" }, addEventListener: () => {}, removeEventListener: () => {} });
    const opened = (text: string) => { local.set(q.SIGNUP_KEPT, text); q.watchBack()(); return local.has(q.SIGNUP_KEPT); };
    expect(opened(JSON.stringify({ at: Date.now() - 11 * 3_600_000 }))).toBe(true);
    expect(opened(JSON.stringify({ at: Date.now() - 13 * 3_600_000 }))).toBe(false);
    for (const bad of ["{}", "null", "{"]) expect(opened(bad), bad).toBe(false);
  });
  it("a sign-out drops the sign-up kept on the device, and the ride suggestion and the merch order kept in the tab", async () => {
    const q = await import("@/components/account/quiet"), local = device();
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { search: "", reload } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    local.set(q.SIGNUP_KEPT, "{}");
    for (const k of [q.RSG_KEPT, q.MERCH_KEPT]) store.set(k, "{}");
    q.signOut();
    // the nameless counts begin a new visit, the one thing left (funnel.ts)
    expect([...store.keys()].filter((k) => k !== "mm_fnl")).toEqual([]);
    expect(local.has(q.SIGNUP_KEPT)).toBe(false);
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
    expect([...store.keys()].filter((k) => k !== "mm_fnl")).toEqual(["mm-cart-fulfil"]); // the way picked, and the visit's counts, name nobody
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
  });
});

// Back and Forward bring a page back whole, as it was left (enhancement round 2026-12-25): one drawn before someone signed
// in or out is loaded anew, and every other page still comes back at once.
describe("a page Back brings back", () => {
  async function open(mark?: string) {
    vi.resetModules();
    const local = new Map<string, string>(mark ? [["mm_auth_gen", mark]] : []);
    vi.stubGlobal("localStorage", { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v), removeItem: (k: string) => void local.delete(k) });
    let display = "";
    const html = { setAttribute: () => {}, removeAttribute: () => {}, style: { setProperty: (k: string, v: string, p?: string) => { if (k === "display" && p === "important") display = v; } } }, reload = vi.fn();
    const net = { onLine: true };
    vi.stubGlobal("navigator", net);
    let shown: (e: { persisted: boolean }) => void = () => {};
    vi.stubGlobal("document", { documentElement: html });
    vi.stubGlobal("window", { location: { search: "", reload }, addEventListener: (_: string, f: typeof shown) => { shown = f; }, removeEventListener: () => { shown = () => {}; } });
    const q = await import("@/components/account/quiet");
    const stop = q.watchBack();
    /** Back to the page: whether it was loaded anew, and whether it was out of sight meanwhile. */
    const back = (persisted = true) => { reload.mockClear(); display = ""; shown({ persisted }); return [reload.mock.calls.length > 0, display === "none"]; };
    return { q, back, stop, net };
  }
  const KEPT = [false, false], ANEW = [true, false], ANEW_UNSEEN = [true, true];

  it("comes back at once while nobody signed in or out, the sign-in form looked at included", async () => {
    for (const mark of [undefined, "out.1.a~1.a"]) {
      const { q, back } = await open(mark);
      expect(back(), String(mark)).toEqual(KEPT);
      q.forgetQuiet("form"); // the form was shown, and the visitor went back without signing in
      expect(back(), String(mark)).toEqual(KEPT);
    }
    const { back } = await open("in.1.a~1.a");
    expect(back()).toEqual(KEPT);
  });
  it("is loaded anew after a sign-in: the signed-out page stays in sight until then", async () => {
    for (const mark of [undefined, "out.1.a~1.a"]) {
      const { q, back } = await open(mark);
      q.forgetQuiet("form");
      q.forgetQuiet();
      expect(back(), String(mark)).toEqual(ANEW);
      expect(back(false), "a page that was loaded, not brought back").toEqual(KEPT);
    }
  });
  it("is loaded anew, out of sight meanwhile, when it may show an account that signed out, or another one signed in since", async () => {
    const out = await open("in.1.a~1.a");
    out.q.forgetQuiet("out");
    expect(out.back()).toEqual(ANEW_UNSEEN);
    const other = await open("in.1.a~1.a");
    other.q.forgetQuiet("out"); other.q.forgetQuiet("form"); other.q.forgetQuiet();
    expect(other.back()).toEqual(ANEW_UNSEEN);
    // a session that had ended: the sign-in form came up in place of the account
    const lapsed = await open("in.1.a~1.a");
    lapsed.q.forgetQuiet("form");
    expect(lapsed.back()).toEqual(ANEW_UNSEEN);
    // signed in before the mark said which: 0 (before 2026-12-09), or a bare number (before this)
    for (const mark of [undefined, "1766600000000.abc123"]) {
      const old = await open(mark);
      old.q.forgetQuiet("out");
      expect(old.back(), String(mark)).toEqual(ANEW_UNSEEN);
    }
    // a sign-out that did not go through (offline) leaves the rider signed in: the next one still counts
    const twice = await open("out.1.a~1.a");
    twice.q.forgetQuiet("out");
    expect(twice.back()[0]).toBe(true);
  });
  it("is the account's own when it took the sign-in in place: the booking steps, once the booking is made", async () => {
    const { q, back, stop } = await open("out.1.a~1.a");
    q.forgetQuiet();
    q.noteDrawn();
    expect(back()).toEqual(KEPT);
    q.forgetQuiet("out");
    expect(back()).toEqual(ANEW_UNSEEN);
    stop();
    expect(back()).toEqual(KEPT);
  });
  it("is taken away whole: what sets its own visibility, as a ticket's code does, is out of sight too", () => {
    const css = readFileSync(resolve(__dirname, "../../components/booking/booking.css"), "utf8");
    expect(css).toMatch(/\.tk-qr\.cv \.tk-qr-cv \{ visibility: visible; \}/); // why hiding by visibility is not enough
    expect(readFileSync(resolve(__dirname, "../../components/account/quiet.ts"), "utf8")).not.toMatch(/style\.visibility/);
  });
  it("stays in sight with no connection when it was drawn signed out, and is still taken away when it may be an account's", async () => {
    const guest = await open("out.1.a~1.a");
    guest.q.forgetQuiet();
    guest.net.onLine = false;
    expect(guest.back()).toEqual(KEPT);
    guest.net.onLine = true;
    expect(guest.back()).toEqual(ANEW);
    const acct = await open("in.1.a~1.a");
    acct.q.forgetQuiet("out");
    acct.net.onLine = false;
    expect(acct.back()).toEqual(ANEW_UNSEEN);
  });
  it("keeps what was typed after a sign-in that ran out by itself: the mark is put right as the page opens, not by a look at the sign-in form", async () => {
    const { q, back } = await open("in.1.a~1.a");
    q.saidSignedOut(q.signMark(), true); // the pop-ups' first check as the page opens: nobody is signed in
    q.forgetQuiet("form"); // the sign-in form unfolded in the booking steps
    expect(back()).toEqual(KEPT);
    q.forgetQuiet();
    expect(back()).toEqual(ANEW);
    // heard later than that, the page may still show the account
    const later = await open("in.1.a~1.a");
    later.q.saidSignedOut(later.q.signMark(), false);
    expect(later.back()).toEqual(ANEW_UNSEEN);
    // someone signed in while the answer was on its way: it says nothing of them
    const raced = await open("in.1.a~1.a"), asked = raced.q.signMark();
    raced.q.forgetQuiet();
    const now = raced.q.authGen();
    raced.q.saidSignedOut(asked, true);
    expect(raced.q.authGen()).toBe(now);
    // a visitor who never signed in: nothing changes
    const guest = await open("out.1.a~1.a"), mark = guest.q.authGen();
    guest.q.saidSignedOut(guest.q.signMark(), true);
    expect(guest.q.authGen()).toBe(mark);
  });
  it("comes back as before with storage off", async () => {
    const { q, back } = await open();
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("off"); }, setItem: () => { throw new Error("off"); } });
    q.noteDrawn();
    q.forgetQuiet();
    expect(back()).toEqual(KEPT);
  });
  it("is watched on every page, from after the pop-ups' first look: a hand-over's sign-in is this page's own", () => {
    const layout = readFileSync(resolve(__dirname, "../../app/[locale]/layout.tsx"), "utf8");
    expect(layout.indexOf("<EmergencyGateLoader")).toBeGreaterThan(-1);
    expect(layout.indexOf("<BackFresh />")).toBeGreaterThan(layout.indexOf("<EmergencyGateLoader"));
  });
  it("still changes the whole mark every time, which the other tabs' kept answers go by", async () => {
    const { q } = await open("out.1.a~1.a");
    const marks = new Set([q.authGen()]);
    for (const now of ["form", "form", "in", "out", "out", "form"] as const) { q.forgetQuiet(now); marks.add(q.authGen()); }
    expect(marks.size).toBe(7);
  });
});
