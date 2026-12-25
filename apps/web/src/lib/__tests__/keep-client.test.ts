import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// One sign-in for this site and the booking app, the page's part (components/account/keep.ts, keep-turn.ts): when a
// server is asked, that a Log out ends both and outlives a lost signal, and that no late answer signs anyone in again.
const OWN = "/api/account/keep", APP = "https://experiences.micromobility.sa/api/keep", ACCT = "/api/account";
let jar: Map<string, string>, local: Map<string, string>, tab: Map<string, string>;
let had: string[], answers: Record<string, () => unknown>, reload: ReturnType<typeof vi.fn>, heard: Map<string, (() => void)[]>, host: string;
const storage = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
const on = (k: string, f: () => void) => { heard.set(k, [...(heard.get(k) ?? []), f]); };
const fire = (k: string) => heard.get(k)?.forEach((f) => f());
const load = async () => { vi.resetModules(); return { keep: await import("@/components/account/keep"), turn: await import("@/components/account/keep-turn"), quiet: await import("@/components/account/quiet") }; };

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-12-27T09:00:00Z") });
  jar = new Map(); local = new Map(); tab = new Map(); had = []; answers = {}; reload = vi.fn(); heard = new Map(); host = "micromobility.sa";
  vi.stubGlobal("localStorage", storage(local)); vi.stubGlobal("sessionStorage", storage(tab));
  vi.stubGlobal("window", { location: { get hostname() { return host; }, pathname: "/experiences", search: "", reload, replace: vi.fn() }, addEventListener: on, removeEventListener: () => {} });
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("document", {
    visibilityState: "visible", addEventListener: on, removeEventListener: () => {}, documentElement: { dataset: {}, setAttribute: () => {}, removeAttribute: () => {} },
    get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join("; "); },
    set cookie(line: string) { const [pair, ...rest] = line.split("; "), [k, v] = pair.split("="); if (rest.includes("Max-Age=0")) jar.delete(k); else jar.set(k, v); },
  });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const act = init.method === "DELETE" ? "DELETE" : (JSON.parse(String(init.body)) as { do?: string }).do ?? "sign-in";
    had.push(`${url} ${act}`);
    const a = await answers[`${url} ${act}`]?.();
    if (a === undefined) throw new TypeError("no signal");
    return new Response(JSON.stringify(a));
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("nobody signed in", () => {
  it("no letter, no request; and none away from the live address", async () => {
    const { keep } = await load();
    keep.keepIn(); keep.keepSave();
    jar.set("mm_in", "bw"); host = "staging.micromobility.sa";
    keep.keepIn();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(had).toEqual([]);
  });
  it("this site's own key first; the page is loaded again at once, and not over and over", async () => {
    jar.set("mm_in", "bw"); answers[`${OWN} open`] = () => ({ ok: true });
    const { keep } = await load();
    keep.keepIn(); await vi.advanceTimersByTimeAsync(10);
    expect([had, reload.mock.calls.length]).toEqual([[`${OWN} open`], 1]);
    keep.keepIn(); await vi.advanceTimersByTimeAsync(10);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("else a code from the booking app, taken by this site's server", async () => {
    jar.set("mm_in", "b"); answers[`${APP} code`] = () => ({ ok: true, code: "ab" }); answers[`${OWN} redeem`] = () => ({ ok: true });
    const { keep } = await load();
    expect(await keep.keepAsk()).toBe("in");
    expect(had).toEqual([`${APP} code`, `${OWN} redeem`]);
  });
  it("a visitor who has started typing, or a slow answer, keeps the page", async () => {
    for (const slow of [false, true]) {
      jar.set("mm_in", "w"); answers[`${OWN} open`] = async () => { await new Promise((r) => setTimeout(r, slow ? 3_500 : 100)); return { ok: true }; };
      const { keep } = await load();
      keep.keepIn(); if (!slow) fire("input");
      await vi.advanceTimersByTimeAsync(4_000);
      expect([reload.mock.calls.length, local.get("mm_auth_gen")?.startsWith("in.")]).toEqual([0, true]);
      local.clear(); heard.clear();
    }
  });
  it("an app that is not released yet, or no signal: one more try later, and nothing shown", async () => {
    jar.set("mm_in", "b");
    const { keep } = await load();
    keep.keepIn(); await vi.advanceTimersByTimeAsync(120_000);
    expect([had, reload.mock.calls.length]).toEqual([[`${APP} code`, `${APP} code`], 0]);
  });
});

describe("Log out", () => {
  it("ends this site's sign-in, then the booking app's, one after the other", async () => {
    jar.set("mm_in", "bw"); answers[`${ACCT} DELETE`] = () => ({ ok: true }); answers[`${APP} drop`] = () => ({ ok: true });
    const { quiet } = await load();
    quiet.signOut(); await vi.advanceTimersByTimeAsync(2_500);
    expect([had, local.has("mm_out"), jar.has("mm_in"), jar.get("__Host-mm_off"), reload.mock.calls.length]).toEqual([[`${ACCT} DELETE`, `${APP} drop`], false, false, "1", 1]);
  });
  it("tells the app also without its letter, and remembers only what it knows of", async () => {
    answers[`${ACCT} DELETE`] = () => ({ ok: true });
    const { quiet } = await load();
    quiet.signOut(); await vi.advanceTimersByTimeAsync(2_500);
    expect([had, local.has("mm_out")]).toEqual([[`${ACCT} DELETE`, `${APP} drop`], false]);
  });
  it("with no signal the browser is signed out at once, asks for no sign-in, and tells both when the signal is back", async () => {
    jar.set("mm_in", "bw");
    const { quiet, keep } = await load();
    quiet.signOut(); await vi.advanceTimersByTimeAsync(2_500);
    expect([local.get("mm_out"), jar.get("__Host-mm_off"), jar.has("mm_in")]).toEqual(["bw", "1", false]);
    keep.keepIn(); keep.keepWatch(); await vi.advanceTimersByTimeAsync(50);
    expect(had.filter((h) => / (open|code|redeem)$/.test(h))).toEqual([]);
    had = []; answers[`${ACCT} DELETE`] = () => ({ ok: true }); answers[`${APP} drop`] = () => ({ ok: true });
    fire("online"); await vi.advanceTimersByTimeAsync(50);
    expect([had, local.has("mm_out")]).toEqual([[`${ACCT} DELETE`, `${APP} drop`], false]);
  });
  it("the next rider who signed in here since is not signed out by it", async () => {
    local.set("mm_out", "bw"); answers[`${ACCT} DELETE`] = () => ({ ok: true }); answers[`${APP} drop`] = () => ({ ok: true });
    const { keep } = await load(); // no off mark: their sign-in took it away
    keep.keepWatch(); await vi.advanceTimersByTimeAsync(50);
    expect([had, local.has("mm_out")]).toEqual([[`${APP} drop`], false]);
  });
  it("while a key is being opened: the answer comes first, the log out last, and nobody is signed in again", async () => {
    jar.set("mm_in", "w"); answers[`${OWN} open`] = async () => { await new Promise((r) => setTimeout(r, 1_000)); return { ok: true }; }; answers[`${ACCT} DELETE`] = () => ({ ok: true });
    const { keep, quiet } = await load();
    keep.keepIn(); await vi.advanceTimersByTimeAsync(100);
    quiet.signOut(); await vi.advanceTimersByTimeAsync(5_000);
    expect([had.slice(0, 2), local.get("mm_auth_gen")?.startsWith("out."), reload.mock.calls.length]).toEqual([[`${OWN} open`, `${ACCT} DELETE`], true, 1]);
  });
  it("made in the booking app: only this site's sign-in ends, and nothing is sent back", async () => {
    local.set("mm_auth_gen", "in.1.a~1.a"); answers[`${ACCT} DELETE`] = () => ({ ok: true });
    const { keep } = await load();
    keep.keepWatch(); await vi.advanceTimersByTimeAsync(10);
    expect(had).toEqual([]);
    jar.set("__Host-mm_off", "1"); fire("visibilitychange"); await vi.advanceTimersByTimeAsync(10);
    expect([had, reload.mock.calls.length]).toEqual([[`${ACCT} DELETE`], 1]);
  });
});

describe("one request at a time", () => {
  it("a sign-in by hand waits for the question before it, and a question still waiting is not asked", async () => {
    jar.set("mm_in", "w"); answers[`${OWN} open`] = async () => { await new Promise((r) => setTimeout(r, 1_000)); return { ok: false, error: "gone" }; }; answers["/api/account sign-in"] = () => ({ ok: true });
    const { keep, turn } = await load();
    void keep.keepAsk(); await vi.advanceTimersByTimeAsync(10);
    const signed = turn.signInFetch(ACCT, { method: "POST", body: "{}" }), late = keep.keepAsk();
    const last = turn.signInFetch(ACCT, { method: "POST", body: "{}" });
    await vi.advanceTimersByTimeAsync(1_500);
    await last;
    expect([(await signed).ok, await late, had]).toEqual([true, "out", [`${OWN} open`, `${ACCT} sign-in`, `${ACCT} sign-in`]]);
  });
  it("two tabs: the browser's own lock, and one that is never let go keeps nobody out", async () => {
    const asked: string[] = [];
    vi.stubGlobal("navigator", { onLine: true, locks: { request: (name: string, o: { signal: AbortSignal }) => { asked.push(name); return new Promise((_r, no) => o.signal.addEventListener("abort", () => no(new Error("AbortError")))); } } });
    answers["/api/account sign-in"] = () => ({ ok: true });
    const { turn } = await load();
    const p = turn.signInFetch(ACCT, { method: "POST", body: "{}" });
    await vi.advanceTimersByTimeAsync(7_000); expect(had).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_100);
    expect([(await p).ok, asked]).toEqual([true, ["mm-keep"]]);
  });
  it("a rider signed in before there were keys gets one, once in six hours at most", async () => {
    answers[`${OWN} save`] = () => ({ ok: false, error: "busy" });
    const { keep } = await load();
    keep.keepSave(); await vi.advanceTimersByTimeAsync(2_000); keep.keepSave(); await vi.advanceTimersByTimeAsync(2_000);
    expect(had).toEqual([`${OWN} save`]);
  });
});
