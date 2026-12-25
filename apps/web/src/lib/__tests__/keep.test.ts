import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as KEEP_GET, OPTIONS, POST } from "../../app/api/account/keep/route";
import { DELETE as signOut, POST as signIn } from "../../app/api/account/route";
import { GET as handoff } from "../../app/api/account/handoff/route";
import { pageCacheKey, servePage } from "../page-cache";
import { siteCookies } from "../cookie-names";

// The sign-in the two sites share (lib/keep.ts, api/account/keep): who may ask, what each answer sets, and that no key,
// letter or session ever goes out with a page or into the edge's copies.
const SITE = "https://micromobility.sa", APP = "https://experiences.micromobility.sa";
const TOK = "tk1a2b3c4d5e6f7g8h9i", TOK2 = "zz9y8x7w6v5u4t3s2r1q", CODE = "ab".repeat(24);
const K = (c: string) => c.repeat(64);
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

/** The database's half: keys, the rider each opens, and the next key each gives. `dead`: it answers nothing. */
let keys: Map<string, { id: string; token: string; next: string }>, calls: [string, Record<string, unknown>][], dead: Set<string>, missing: boolean;
const names = () => calls.map((c) => c[0]);
const db = async (url: string, init?: RequestInit) => {
  const fn = url.split("/rpc/")[1] ?? url, a = JSON.parse(String(init?.body ?? "{}")) as Record<string, string>;
  calls.push([fn, a]);
  if (dead.has(fn)) throw new Error("no answer");
  if (missing && /^customer_(keep|login_why)/.test(fn)) return json({ code: "PGRST202" }, 404);
  const k = keys.get(a.p_key);
  switch (fn) {
    case "customer_login": return json(a.p_pwd === "right" ? [{ id: "c1", name: "Sara Ali", session_token: TOK }] : []);
    case "customer_pwd_state": return json(false);
    case "customer_profile": return json([{ name: "Sara Ali", email: "sara@example.com" }]);
    case "customer_keep_create": { keys.set(K("c"), { id: a.p_id, token: a.p_token, next: K("d") }); return json({ ok: true, key: K("c") }); }
    case "customer_keep_open": return json(k ? { ok: true, id: k.id, name: "Sara Ali", token: k.token, key: k.next } : { ok: false });
    case "customer_keep_drop": keys.delete(a.p_key); return json({ ok: true });
    case "customer_handoff_create": return json(CODE);
    case "customer_handoff_redeem": return json(a.p_code === CODE ? [{ id: "c1", name: "Sara Ali", session_token: TOK }] : []);
    default: return json(null, 404);
  }
};
const ask = (body: unknown, o: { origin?: string | null; cookie?: string; host?: string; type?: string } = {}) => {
  const h: Record<string, string> = { "content-type": o.type ?? "application/json" };
  if (o.origin !== null) h.origin = o.origin ?? SITE;
  if (o.cookie) h.cookie = o.cookie;
  return POST(new Request(`${o.host ?? SITE}/api/account/keep`, { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) }));
};
const set = (r: Response) => r.headers.getSetCookie();
const of = (r: Response, name: string) => set(r).filter((c) => c.startsWith(`${name}=`));
const KEEP = "__Host-mm_keep", OFF = "__Host-mm_off";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  keys = new Map([[K("a"), { id: "c1", token: TOK, next: K("b") }]]); calls = []; dead = new Set(); missing = false;
  vi.stubGlobal("fetch", vi.fn(db));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("who may ask", () => {
  it("this site's page and the booking app's alone, compared exactly; nobody else gets a cookie or a CORS header", async () => {
    for (const origin of ["https://old.micromobility.sa", "https://www.micromobility.sa", "http://micromobility.sa", `${SITE}.evil.example`, "https://evil.example", "null", "", null, `${APP}:444`, "https://staging.experiences.micromobility.sa"]) {
      for (const act of ["save", "open", "redeem", "code", "drop"]) {
        const r = await ask({ do: act, code: CODE }, { origin, cookie: `${KEEP}=${K("a")}; mm_in=bw` });
        expect([r.status, set(r), r.headers.get("access-control-allow-origin")], `${origin} ${act}`).toEqual([403, [], null]);
      }
    }
    expect(calls).toEqual([]);
  });
  it("each its own part: the app no session and no redeeming, this site's page no code", async () => {
    for (const act of ["save", "open", "redeem"]) expect((await ask({ do: act, code: CODE }, { origin: APP, cookie: `${KEEP}=${K("a")}` })).status, act).toBe(403);
    expect((await ask({ do: "code" }, { cookie: `${KEEP}=${K("a")}` })).status).toBe(403);
    expect(calls).toEqual([]);
  });
  it("only JSON a browser had to ask leave to send, small, with a known word", async () => {
    expect((await ask({ do: "drop" }, { type: "text/plain" })).status).toBe(415);
    expect((await ask("{", {})).status).toBe(400);
    expect((await ask({ do: "delete" })).status).toBe(400);
    expect((await ask({ do: "open", x: "y".repeat(5_000) })).status).toBe(400);
    expect(KEEP_GET(new Request("https://micromobility.sa/api/account/keep")).status).toBe(405);
  });
  it("answers the app's preflight, and nobody else's", async () => {
    const pre = (origin: string) => OPTIONS(new Request(`${SITE}/api/account/keep`, { method: "OPTIONS", headers: { origin } }));
    const ok = pre(APP);
    expect([ok.status, ok.headers.get("access-control-allow-origin"), ok.headers.get("access-control-allow-credentials"), ok.headers.get("access-control-allow-methods"), ok.headers.get("access-control-allow-headers")]).toEqual([204, APP, "true", "POST", "content-type"]);
    expect([pre("https://old.micromobility.sa").status, pre("https://old.micromobility.sa").headers.get("access-control-allow-origin")]).toEqual([403, null]);
  });
  it("the live address alone: staging and a preview keep no key and speak for nobody", async () => {
    for (const host of ["https://staging.micromobility.sa", "https://preview.example.dev"]) {
      expect((await ask({ do: "open" }, { host, origin: host, cookie: `${KEEP}=${K("a")}` })).status, host).toBe(403);
      const r = await signIn(new Request(`${host}/api/account`, { method: "POST", headers: { origin: host, "content-type": "application/json" }, body: JSON.stringify({ identifier: "sara@example.com", password: "right" }) }));
      expect([r.status, set(r).some((c) => /mm_keep|mm_in|mm_off/.test(c))], host).toEqual([200, false]);
    }
    expect(names()).not.toContain("customer_keep_create");
  });
});

describe("open, code, redeem, save, drop", () => {
  it("open sets the session and the next key, and says neither", async () => {
    const r = await ask({ do: "open" }, { cookie: `${KEEP}=${K("a")}; mm_in=bw` });
    const text = await r.text();
    expect(JSON.parse(text)).toEqual({ ok: true, name: "Sara Ali" });
    expect(text).not.toContain(TOK);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("vary")).toBe("Origin, Cookie");
    expect(set(r)).toEqual([`mm_acct=c1~${TOK}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`, `${KEEP}=${K("b")}; Path=/; Max-Age=34560000; HttpOnly; Secure; SameSite=Lax`,
      "mm_in=bw; Domain=.micromobility.sa; Path=/; Max-Age=34560000; Secure; SameSite=Lax"]);
  });
  it("a key that opens nothing goes, with this site's letter alone; no answer changes nothing", async () => {
    const gone = await ask({ do: "open" }, { cookie: `${KEEP}=${K("e")}; mm_in=bw` });
    expect(await gone.json()).toEqual({ ok: false, error: "gone" });
    expect(set(gone)).toEqual([`${KEEP}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`, "mm_in=b; Domain=.micromobility.sa; Path=/; Max-Age=34560000; Secure; SameSite=Lax"]);
    dead.add("customer_keep_open");
    const busy = await ask({ do: "open" }, { cookie: `${KEEP}=${K("a")}; mm_in=w` });
    expect([busy.status, set(busy)]).toEqual([503, []]);
    dead.clear(); missing = true;
    const none = await ask({ do: "open" }, { cookie: `${KEEP}=${K("a")}; mm_in=w` });
    expect([none.status, set(none)]).toEqual([503, []]);
  });
  it("a key fixed on the browser by another host is not used: two of them, or a name behind another kind of space", async () => {
    for (const cookie of [`${KEEP}=${K("e")}; ${KEEP}=${K("a")}`, `\u00a0${KEEP}=${K("a")}`]) {
      const h = new Request(`${SITE}/api/account/keep`, { method: "POST", headers: { origin: SITE, "content-type": "application/json", cookie }, body: '{"do":"open"}' });
      const r = await POST(h);
      expect([await r.json(), of(r, "mm_acct")], cookie).toEqual([{ ok: false, error: "gone" }, []]);
    }
    expect(names()).not.toContain("customer_keep_open");
  });
  it("after a log out in the app the key is no longer good, even still in the browser", async () => {
    const r = await ask({ do: "open" }, { cookie: `${KEEP}=${K("a")}; mm_in=w; ${OFF}=1` });
    expect(await r.json()).toEqual({ ok: false, error: "gone" });
    expect(names()).toEqual(["customer_keep_drop"]);
  });
  it("code: the app gets a one-time code and no session; the key moves on whatever comes of it", async () => {
    const r = await ask({ do: "code" }, { origin: APP, cookie: `${KEEP}=${K("a")}; mm_in=w` });
    const text = await r.text();
    expect(JSON.parse(text)).toEqual({ ok: true, code: CODE });
    expect(text).not.toContain(TOK);
    expect([r.headers.get("access-control-allow-origin"), r.headers.get("access-control-allow-credentials")]).toEqual([APP, "true"]);
    expect([of(r, KEEP)[0].slice(0, 80).includes(K("b")), of(r, "mm_acct")]).toEqual([true, []]);
    dead.add("customer_handoff_create");
    const lost = await ask({ do: "code" }, { origin: APP, cookie: `${KEEP}=${K("a")}; mm_in=w` });
    expect([lost.status, of(lost, KEEP)[0].includes(K("b"))]).toEqual([503, true]);
  });
  it("redeem signs in, once: a replayed or made-up code does not, nor does one while another account is signed in", async () => {
    const r = await ask({ do: "redeem", code: CODE }, { cookie: `mm_in=b; ${OFF}=1` });
    expect(await r.json()).toEqual({ ok: true });
    expect([of(r, "mm_acct")[0].startsWith(`mm_acct=c1~${TOK}`), of(r, KEEP)[0].includes(K("c")), of(r, "mm_in")[0].startsWith("mm_in=bw;"), of(r, OFF)]).toEqual([true, true, true, [`${OFF}=; Path=/; Max-Age=0; Secure; SameSite=Lax`]]);
    const again = await ask({ do: "redeem", code: "cd".repeat(24) });
    expect([await again.json(), set(again)]).toEqual([{ ok: false, error: "gone" }, []]);
    expect((await ask({ do: "redeem", code: "x" })).status).toBe(400);
    const other = await ask({ do: "redeem", code: CODE }, { cookie: `mm_acct=c2~${TOK2}; mm_in=b` });
    expect([await other.json(), set(other)]).toEqual([{ ok: false, error: "denied" }, []]);
  });
  it("save gives a key to a rider signed in before there were any, and does not undo a log out in the app", async () => {
    const r = await ask({ do: "save" }, { cookie: `mm_acct=c1~${TOK}; mm_in=b` });
    expect([await r.json(), of(r, "mm_in")[0].startsWith("mm_in=bw;"), of(r, "mm_acct")]).toEqual([{ ok: true }, true, []]);
    expect(set(await ask({ do: "save" }, { cookie: `mm_acct=c1~${TOK}; ${OFF}=1` }))).toEqual([]);
    expect(set(await ask({ do: "save" }))).toEqual([]);
  });
  it("drop clears everything whatever the database says, a lost letter or not; from the app it leaves the mark", async () => {
    dead.add("customer_keep_drop");
    const here = await ask({ do: "drop" }, { cookie: `${KEEP}=${K("a")}` });
    expect([here.status, await here.json()]).toEqual([200, { ok: true }]);
    expect(set(here).map((c) => c.split(";")[0])).toEqual(["mm_acct=", "mm_pwd=", "mm_acct_next=", `${KEEP}=`, "mm_in="]);
    dead.clear();
    const app = await ask({ do: "drop" }, { origin: APP, cookie: `${KEEP}=${K("a")}; mm_in=bw` });
    expect(set(app).map((c) => c.split(";")[0])).toEqual(["mm_acct=", "mm_pwd=", "mm_acct_next=", `${KEEP}=`, "mm_in=b", `${OFF}=1`]);
    expect(keys.has(K("a"))).toBe(false);
  });
});

describe("a sign-in and a sign-out by hand", () => {
  const login = (cookie = "", password = "right") => signIn(new Request(`${SITE}/api/account`, { method: "POST", headers: { origin: SITE, "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ identifier: "sara@example.com", password }) }));
  it("a shared phone: the next rider's sign-in takes the last one's key away, also when no new one is given", async () => {
    const r = await login(`${KEEP}=${K("a")}; mm_in=bw; ${OFF}=1`);
    expect([of(r, KEEP)[0].includes(K("c")), of(r, OFF)[0].includes("Max-Age=0")]).toEqual([true, true]);
    await vi.waitFor(() => expect(keys.has(K("a"))).toBe(false));
    dead.add("customer_keep_create");
    const none = await login(`${KEEP}=${K("a")}; mm_in=bw`);
    expect([none.status, of(none, KEEP)[0].startsWith(`${KEEP}=;`), of(none, "mm_in")[0].startsWith("mm_in=b;")]).toEqual([200, true, true]);
  });
  it("before the database has the functions: signed in and out as before", async () => {
    missing = true;
    const r = await login();
    expect([r.status, set(r).map((c) => c.split("=")[0])]).toEqual([200, ["mm_acct", "mm_acct_next"]]);
    const wrong = await login("", "nope");
    expect([wrong.status, await wrong.json()]).toEqual([401, { ok: false, error: "wrong" }]);
  });
  it("a temporary password gives no key, nor does a refused one", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string, i?: RequestInit) => (u.endsWith("customer_pwd_state") ? json(true) : db(u, i))));
    await login(); await login("", "nope");
    expect(names()).not.toContain("customer_keep_create");
  });
  it("Log out drops the key at the server and in the browser", async () => {
    const r = await signOut(new Request(`${SITE}/api/account`, { method: "DELETE", headers: { origin: SITE, cookie: `mm_acct=c1~${TOK}; ${KEEP}=${K("a")}` } }));
    expect([of(r, KEEP)[0].startsWith(`${KEEP}=;`), keys.has(K("a"))]).toEqual([true, false]);
  });
  it("a link for another account asks the kept rider first, and never replaces them unasked", async () => {
    keys.set(K("a"), { id: "c9", token: TOK2, next: K("b") });
    const go = (cookie: string) => handoff(new Request(`${SITE}/api/account/handoff?code=${CODE}`, { headers: { cookie } }));
    const r = await go(`mm_ho_go=1; ${KEEP}=${K("a")}; mm_in=w`);
    expect(r.headers.get("location")).toBe(`${SITE}/account`);
    expect([of(r, "mm_acct")[0].startsWith(`mm_acct=c9~${TOK2}`), of(r, "mm_acct_next")[0].startsWith(`mm_acct_next=c1~${TOK}`), of(r, KEEP)[0].includes(K("b"))]).toEqual([true, true, true]);
    dead.add("customer_keep_open");
    const unsure = await go(`mm_ho_go=1; ${KEEP}=${K("a")}; mm_in=w`);
    expect([of(unsure, "mm_acct"), of(unsure, KEEP), of(unsure, "mm_acct_next").length]).toEqual([[], [], 1]);
  });
});

describe("why a try was refused", () => {
  const why = async (answer: unknown, identifier = "sara@example.com") => {
    vi.stubGlobal("fetch", vi.fn(async (u: string, i?: RequestInit) => (u.endsWith("customer_login_why") ? (calls.push(["why", JSON.parse(String(i?.body)) as Record<string, unknown>]), json(answer)) : db(u, i))));
    const r = await signIn(new Request(`${SITE}/api/account`, { method: "POST", headers: { origin: SITE, "content-type": "application/json" }, body: JSON.stringify({ identifier, password: "nope" }) }));
    return r.json();
  };
  it("is passed on when the database says it, and nothing is guessed when it does not", async () => {
    expect(await why({ ok: true, why: "none", n: 1 })).toEqual({ ok: false, error: "wrong", why: "none", n: 1 });
    expect(await why({ ok: true, why: "locked", n: 5, until: "2026-12-27T10:00:00Z", net: true })).toEqual({ ok: false, error: "wrong", why: "locked", n: 5, until: "2026-12-27T10:00:00Z", net: true });
    for (const odd of [null, { ok: false }, { ok: true, why: "maybe" }, { ok: true, why: "locked", until: "soon" }, []]) expect(await why(odd), JSON.stringify(odd)).toEqual({ ok: false, error: "wrong" });
  });
});

describe("the edge's copies", () => {
  const store = () => { const m = new Map<string, Response>(); return { m, match: async (k: string) => m.get(k)?.clone(), put: async (k: string, r: Response) => void m.set(k, r), delete: async (k: string) => m.delete(k) }; };
  it("never hold an answer of api/account/keep, signed in or not", async () => {
    for (const cookie of ["", `${KEEP}=${K("a")}; mm_in=bw`, "NEXT_LOCALE=en"]) for (const method of ["GET", "POST"]) {
      expect(pageCacheKey(new Request(`${SITE}/api/account/keep?lang=en`, { method, headers: { cookie } }), "v1"), cookie + method).toBeNull();
    }
    const c = store(), waits: Promise<unknown>[] = [];
    const site = { fetch: async () => new Response("{}", { headers: { "content-type": "text/html", "set-cookie": `${KEEP}=${K("a")}` } }) };
    await servePage(new Request(`${SITE}/api/account/keep?lang=en`), {}, { waitUntil: (p: Promise<unknown>) => { waits.push(p); } } as never, site as never, c as never);
    await Promise.all(waits);
    expect(c.m.size).toBe(0);
  });
  it("a page kept for everyone holds no cookie, whatever the browser that caused it carried", async () => {
    const c = store(), waits: Promise<unknown>[] = [];
    const site = { fetch: async () => new Response("<html></html>", { headers: { "content-type": "text/html; charset=utf-8", "set-cookie": "NEXT_LOCALE=en; Path=/" } }) };
    await servePage(new Request(`${SITE}/club?lang=en`, { headers: { cookie: `mm_in=bw; ${KEEP}=${K("a")}` } }), { CF_VERSION_METADATA: { id: "v1" } } as never, { waitUntil: (p: Promise<unknown>) => { waits.push(p); } } as never, site as never, c as never);
    await Promise.all(waits);
    expect(c.m.size).toBeGreaterThan(0);
    for (const r of c.m.values()) expect([...r.headers].join()).not.toMatch(/set-cookie|mm_keep|mm_in/i);
  });
  it("logged out in the app: the session a browser still sends reaches neither the page nor the copy's key", () => {
    const seen = siteCookies(new Request(`${SITE}/club?lang=en`, { headers: { cookie: `__Host-mm_acct=c1~${TOK}; ${OFF}=1; NEXT_LOCALE=en` } }));
    expect(seen.headers.get("cookie")).toBe(`${OFF}=1; NEXT_LOCALE=en`);
    expect(pageCacheKey(seen, "v1")).toBe("https://page-cache.micromobility.sa/club?lang=en&v=v1");
  });
  it("and the code that sets these cookies is asked for by routes under app/api alone", () => {
    const src = resolve(__dirname, "../.."), bad: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== "__tests__" && f !== "node_modules") walk(p); } else if (/\.tsx?$/.test(f)) {
      const at = relative(src, p), code = readFileSync(p, "utf8");
      if (/from "(@\/lib|\.|\.\.)\/keep"/.test(code) && !at.startsWith("app/api/") && !at.startsWith("components/account/")) bad.push(at);
      if (/from "@\/lib\/keep"/.test(code) && !at.startsWith("app/api/")) bad.push(at);
      if (/\bKEEP_COOKIE\b/.test(code) && !["lib/account-core.ts", "lib/keep.ts"].includes(at)) bad.push(at);
    } } };
    walk(src);
    expect(bad).toEqual([]);
  });
});
