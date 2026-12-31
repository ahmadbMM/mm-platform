import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as signOut, POST as signIn } from "../../app/api/account/route";
import { GET as pending } from "../../app/api/account/pending/route";
import { POST as notMe } from "../../app/api/account/signin-news/route";
import { deviceIn, newSignIns, newsOf } from "../device";

// A sign-in on a new device (lib/device.ts): the browser's own number, what the database is told of it, the unread count
// every page asks for, and Not me, which signs every other device out before anything else.
const ORIGIN = "https://micromobility.sa", UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
const OLD = "a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0a1b2c3d4", NEW = "f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687", CODE = "ab".repeat(24);
const DEV = "0123456789abcdef".repeat(2), SEEN = `mm_acct=c1~${OLD}`;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const calls: [string, Record<string, unknown>][] = [];
function db(answers: Record<string, (b: Record<string, unknown>) => Response>) {
  calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const fn = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? "", b = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push([fn, b]);
    return answers[fn]?.(b) ?? json({ code: "PGRST202" }, 404);
  }));
}
const told = (fn: string) => calls.filter((c) => c[0] === fn).map((c) => c[1]);
const ask = (path: string, method: string, cookie = "", body?: unknown) =>
  new Request(`${ORIGIN}${path}`, { method, headers: { origin: ORIGIN, "user-agent": UA, "content-type": "application/json", ...(cookie ? { cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const devLine = (r: Response) => r.headers.getSetCookie().find((c) => c.startsWith("mm_dev="));
const LOGIN = { customer_login: () => json([{ id: "c1", name: "Sara Ali", session_token: OLD }]), customer_pwd_state: () => json(false) };

beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the browser's number", () => {
  it("is 32 hex, with p for an iPad, and nothing else", () => {
    expect(deviceIn(DEV)).toEqual({ id: DEV, pad: false });
    expect(deviceIn(`${DEV}p`)).toEqual({ id: DEV, pad: true });
    for (const v of [null, undefined, "", "x", DEV.slice(1), `${DEV}pp`, DEV.toUpperCase()]) expect(deviceIn(v)).toBeNull();
  });
  it("reads the database's answers, and nothing as nothing", () => {
    expect([newSignIns({ ok: true, n: 2 }), newSignIns({ ok: false, n: 2 }), newSignIns(null), newSignIns({ ok: true, n: "x" })]).toEqual([2, 0, 0, 0]);
    expect(newsOf({ ok: true, rows: [{ id: 4, at: "2026-12-30T10:00:00Z", k: "computer", unread: true }, { id: 3, at: null, k: "phone" }, { id: "x" }, null] }))
      .toEqual([{ id: 4, at: "2026-12-30T10:00:00Z", computer: true, unread: true }, { id: 3, at: "", computer: false, unread: false }]);
    for (const v of [null, { ok: false }, { ok: true }]) expect(newsOf(v)).toEqual([]);
  });
});

describe("signing in and out", () => {
  it("tells the database a fresh sign-in, with the visitor's own browser, and keeps the number", async () => {
    db({ ...LOGIN, customer_device_seen: () => json({ ok: true, n: 0 }) });
    const line = devLine(await signIn(ask("/api/account", "POST", "", { identifier: "a@example.com", password: "Secret123", pad: true })));
    const id = /^mm_dev=([0-9a-f]{32})p; Path=\/; Max-Age=34560000; Secure; SameSite=Lax$/.exec(line ?? "")?.[1];
    expect(id).toBeTruthy();
    expect(told("customer_device_seen")).toEqual([{ p_id: "c1", p_token: OLD, p_device: id, p_fresh: true, p_out: false, p_ua: UA, p_ipad: true }]);
    const again = await signIn(ask("/api/account", "POST", `mm_dev=${DEV}`, { identifier: "a@example.com", password: "Secret123" }));
    expect(devLine(again)).toBeUndefined();
    expect(told("customer_device_seen")[1]).toMatchObject({ p_device: DEV, p_ipad: false });
  });
  it("goes on as before for a database without it, or one that does not answer", async () => {
    db(LOGIN);
    const r = await signIn(ask("/api/account", "POST", "", { identifier: "a@example.com", password: "Secret123" }));
    expect([r.status, devLine(r)]).toEqual([200, undefined]);
    db({ ...LOGIN, customer_device_seen: () => { throw new TypeError("network"); } });
    expect((await signIn(ask("/api/account", "POST", "", { identifier: "a@example.com", password: "Secret123" }))).status).toBe(200);
  });
  it("says the device signed out", async () => {
    db({ customer_device_seen: () => json({ ok: true, n: 0 }) });
    expect((await signOut(ask("/api/account", "DELETE", `${SEEN}; mm_dev=${DEV}`))).status).toBe(200);
    expect(told("customer_device_seen")).toEqual([{ p_id: "c1", p_token: OLD, p_device: DEV, p_out: true }]);
  });
});

describe("the unread count of every page", () => {
  it("adds the sign-ins not read yet, and gives an older browser its number, never as a new one", async () => {
    db({ my_bookings: () => json([]), customer_updates_unread: () => json({ ok: true, n: 1 }), customer_device_seen: () => json({ ok: true, n: 2 }) });
    const r = await pending(ask("/api/account/pending", "GET", SEEN));
    expect(await r.json()).toMatchObject({ unread: 3 });
    expect(devLine(r)).toBeTruthy();
    expect(told("customer_device_seen")[0]).toMatchObject({ p_fresh: false });
  });
});

describe("Not me", () => {
  const press = (cookie = `${SEEN}; mm_dev=${DEV}`, id: unknown = 41) => notMe(ask("/api/account/signin-news", "POST", cookie, { id }));
  it("signs every other device out first, keeps this one in, then takes the notice away", async () => {
    db({ customer_handoff_create: () => json(CODE), customer_sign_out_all: () => json({ ok: true, session_token: NEW }), customer_signin_news: () => json({ ok: true, rows: [] }) });
    const r = await press();
    expect([r.status, await r.json()]).toEqual([200, { ok: true }]);
    expect(r.headers.getSetCookie()[0]).toMatch(new RegExp(`^mm_acct=c1~${NEW}; Path=/; Max-Age=\\d+; HttpOnly; Secure; SameSite=Lax$`));
    expect(calls.map((c) => c[0]).slice(0, 3)).toEqual(["customer_handoff_create", "customer_sign_out_all", "customer_signin_news"]);
    expect(told("customer_signin_news")).toEqual([{ p_id: "c1", p_token: NEW, p_device: DEV, p_not_me: 41 }]);
  });
  it("takes the new token up by the code when the answer was lost", async () => {
    db({ customer_handoff_create: () => json(CODE), customer_sign_out_all: () => { throw new TypeError("network"); }, customer_handoff_redeem: () => json([{ id: "c1", session_token: NEW }]), customer_signin_news: () => json({ ok: true, rows: [] }) });
    const r = await press();
    expect([r.status, r.headers.getSetCookie()[0]?.includes(NEW)]).toEqual([200, true]);
  });
  it("changes nothing it cannot finish, and says so", async () => {
    db({ customer_sign_out_all: () => json({ ok: true, session_token: NEW }) });
    expect([(await press()).status, told("customer_sign_out_all").length]).toEqual([502, 0]);
    db({ customer_handoff_create: () => json(CODE), customer_sign_out_all: () => json({ ok: false, error: "signin" }) });
    const r = await press();
    expect([r.status, await r.json(), r.headers.getSetCookie()]).toEqual([401, { ok: false, error: "signin" }, []]);
    expect([(await press(SEEN)).status, (await press(undefined, "x")).status, (await press("")).status]).toEqual([400, 400, 401]);
  });
});
