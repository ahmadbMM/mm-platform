import { afterEach, describe, expect, it, vi } from "vitest";
import { handle, initiativeOf, ipNet, normalizeLogin, RPCS, type Env } from "../src/worker/app";
import worker from "../src/worker/index";
import { OLD_COOKIE_UNTIL, readCookie, sessionOf } from "../src/worker/session";
import { parseTicket } from "../src/client/scan";

// The Worker's fetch handler, run directly with a stubbed database. Nothing here reaches a real one.
const env: Env = { SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "anon" };
const ORIGIN = "https://volunteer.micromobility.sa";
const COOKIE = "__Host-mm_volunteer=c123~tokentokentokentoken";
const post = (path: string, body: unknown = {}, headers: Record<string, string> = {}) => new Request(`${ORIGIN}${path}`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
  body: JSON.stringify(body),
});
type Call = { name: string; args: Record<string, unknown> };
function db(answer: (c: Call) => { status?: number; body: unknown }): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const name = String(url).split("/rpc/")[1];
    const c = { name, args: JSON.parse(String(init.body)) as Record<string, unknown> };
    calls.push(c);
    const a = answer(c);
    return new Response(JSON.stringify(a.body), { status: a.status ?? 200 });
  }));
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe("who may post", () => {
  it("refuses another origin, a GET, and anything but JSON", async () => {
    expect((await handle(post("/api/login", {}, { origin: "https://evil.test" }), env)).status).toBe(403);
    expect((await handle(new Request(`${ORIGIN}/api/login`), env)).status).toBe(405);
    const r = await handle(new Request(`${ORIGIN}/api/login`, { method: "POST", headers: { origin: ORIGIN, "content-type": "text/plain" }, body: "x" }), env);
    expect(r.status).toBe(415);
  });
  it("every answer carries the headers, and only this page may ask for the camera", async () => {
    const r = await handle(post("/api/nope"), env);
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(r.headers.get("permissions-policy")).toContain("camera=(self)");
    expect(r.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(r.headers.get("content-security-policy")).not.toContain("unsafe-inline");
  });
  it("keeps its answers to its own pages, but not its pictures", async () => {
    const corp = async (type: string) => (await handle(new Request(`${ORIGIN}/x`), { ...env, ASSETS: { fetch: async () => new Response("x", { headers: { "content-type": type } }) } })).headers.get("cross-origin-resource-policy");
    expect([await corp("text/html"), await corp("text/javascript"), await corp("image/png")]).toEqual(["same-origin", "same-origin", null]);
  });
  it("sends the public key as a Bearer token too only when it is a legacy one (a JWT)", async () => {
    for (const [key, bearer] of [["eyJhbGciOi.eyJyb2xl.c2ln", "Bearer eyJhbGciOi.eyJyb2xl.c2ln"], ["sb_publishable_abc", null]] as const) {
      db(() => ({ body: [] }));
      await handle(post("/api/login", { login: "sara@example.com", password: "pw" }), { ...env, SUPABASE_ANON_KEY: key });
      const h = new Headers(vi.mocked(fetch).mock.calls[0][1]?.headers);
      expect([h.get("apikey"), h.get("authorization")]).toEqual([key, bearer]);
    }
  });
});

describe("signing in", () => {
  it("uses the main account's sign-in, and keeps the token out of the page", async () => {
    const calls = db(() => ({ body: [{ id: "c123", name: "Sara", session_token: "tokentokentokentoken" }] }));
    const r = await handle(post("/api/login", { login: " Sara@Example.com ", password: "pw" }), env);
    expect(r.status).toBe(200);
    expect(calls[0]).toEqual({ name: "customer_login", args: { p_identifier: "sara@example.com", p_pwd: "pw" } });
    const cookie = r.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("__Host-mm_volunteer=c123~tokentokentokentoken");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toContain("Domain=");
    expect(await r.text()).not.toContain("tokentoken");
  });
  it("a wrong password answers no row", async () => {
    db(() => ({ body: [] }));
    const r = await handle(post("/api/login", { login: "a@b.co", password: "bad" }), env);
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "BAD_LOGIN" });
  });
  it("says when the account is locked", async () => {
    db(() => ({ status: 400, body: { message: "LOCKED", code: "P0001" } }));
    const r = await handle(post("/api/login", { login: "a@b.co", password: "x" }), env);
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: "LOCKED" });
  });
  it("reads a mobile however it is typed, as the booking app does", () => {
    for (const v of ["0512345678", "512345678", "966512345678", "+966512345678", "00966512345678", "+9660512345678", "9660512345678", "009660512345678", "966 05 1234 5678", "05 1234 5678", "٠٥١٢٣٤٥٦٧٨", "۰۵۱۲۳۴۵۶۷۸", "०५१२३४५६७८", "০৫১২৩৪৫৬৭৮"]) {
      expect(normalizeLogin(v), v).toBe("+966512345678");
    }
    expect(normalizeLogin("+201012345678")).toBe("+201012345678");
  });
  it("a one-time code signs in, and a bad one does not", async () => {
    const calls = db(() => ({ body: [{ id: "c123", name: "Sara", session_token: "tokentokentokentoken" }] }));
    const code = "a".repeat(48);
    const r = await handle(post("/api/handoff", { code }), env);
    expect(r.status).toBe(200);
    expect(calls[0]).toEqual({ name: "customer_handoff_redeem", args: { p_code: code } });
    expect(r.headers.get("set-cookie")).toContain("__Host-mm_volunteer=c123~");
    expect((await handle(post("/api/handoff", { code: "nope" }), env)).status).toBe(400);
    db(() => ({ body: [] }));
    expect((await handle(post("/api/handoff", { code }), env)).status).toBe(400);
  });
  it("a hand-over that fails signs nobody out, whoever went for the code: the page asks about the account still open", async () => {
    const code = "b".repeat(48);
    for (const ask of [{}, { ask: true }]) {
      db(() => ({ body: [] }));
      const used = await handle(post("/api/handoff", { code, ...ask }, { cookie: COOKIE }), env);
      expect(used.status).toBe(400);
      expect(used.headers.get("set-cookie")).toBeNull();
      db(() => ({ status: 400, body: { message: "BAD_CODE", code: "P0001" } }));
      const refused = await handle(post("/api/handoff", { code, ...ask }, { cookie: COOKIE }), env);
      expect(refused.ok).toBe(false);
      expect(refused.headers.get("set-cookie")).toBeNull();
      db(() => ({ status: 503, body: "" }));
      const down = await handle(post("/api/handoff", { code, ...ask }, { cookie: COOKIE }), env);
      expect(down.status).toBe(502);
      expect(down.headers.get("set-cookie")).toBeNull();
    }
  });
  it("a code the page did not fetch itself signs nobody in or out until the person says yes to its name", async () => {
    const code = "c".repeat(48);
    db(() => ({ body: [{ id: "c999", name: "Sara", session_token: "othertokenothertoken" }] }));
    const asked = await handle(post("/api/handoff", { code, ask: true }, { cookie: COOKIE }), env);
    expect(asked.status).toBe(200);
    expect(await asked.json()).toEqual({ ok: true, ask: true, name: "Sara" });
    const held = asked.headers.get("set-cookie")!;
    expect(held).toMatch(/^__Secure-mm_volunteer_ho=c999~othertokenothertoken; HttpOnly; Secure; SameSite=Strict; Path=\/api\/handoff; Max-Age=600$/);
    // yes: the waiting session becomes the sign-in, and stops waiting
    const yes = await handle(post("/api/handoff/take", {}, { cookie: "__Secure-mm_volunteer_ho=c999~othertokenothertoken" }), env);
    expect(yes.status).toBe(200);
    expect(yes.headers.get("set-cookie")).toContain("__Host-mm_volunteer=c999~othertokenothertoken");
    expect(yes.headers.get("set-cookie")).toMatch(/__Secure-mm_volunteer_ho=;[^,]*Max-Age=0/);
    // nothing waiting: nobody is signed in
    const none = await handle(post("/api/handoff/take", {}), env);
    expect(none.status).toBe(400);
    expect(none.headers.get("set-cookie")).not.toContain("__Host-mm_volunteer=");
    // no: forgotten
    expect((await handle(post("/api/handoff/drop", {}), env)).headers.get("set-cookie")).toMatch(/^__Secure-mm_volunteer_ho=;.*Max-Age=0/);
    // a used code asked about leaves whoever is signed in alone
    db(() => ({ body: [] }));
    const used = await handle(post("/api/handoff", { code, ask: true }, { cookie: COOKIE }), env);
    expect(used.status).toBe(400);
    expect(used.headers.get("set-cookie")).toBeNull();
  });
  it("counts sign-in tries against an IPv6 address's /64, as the website does", () => {
    expect(ipNet("203.0.113.9")).toBe("203.0.113.9");
    expect(ipNet("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(ipNet("2001:db8:1:2::1")).toBe(ipNet("2001:db8:1:2:ffff::9"));
    expect(ipNet("::ffff:203.0.113.9")).toBe("203.0.113.9");
  });
  it("signing out clears the cookie and leaves the account's token alone", async () => {
    const calls = db(() => ({ body: null }));
    const r = await handle(post("/api/logout", {}, { cookie: COOKIE }), env);
    expect(r.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(calls).toHaveLength(0);
  });
});

describe("the session cookie's name", () => {
  const OLD = "mm_volunteer=c123~tokentokentokentoken";
  const gone = "mm_volunteer=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0";
  const before = OLD_COOKIE_UNTIL - 1;
  const req = (cookie: string) => new Request(`${ORIGIN}/`, { headers: { cookie } });
  it("is one a browser takes from this address alone: the plain one another host can set is not read beside it, nor once the change is over", () => {
    expect(sessionOf(req(`mm_volunteer=evil~tokentokentokentoken; ${COOKIE}`), before)?.id).toBe("c123");
    expect(sessionOf(req(OLD), before)?.id).toBe("c123"); // signed in before the change
    expect(sessionOf(req(OLD), OLD_COOKIE_UNTIL)).toBeNull();
    // a name with another kind of space in front is another name to a browser, which takes it from any host
    expect(readCookie("\u00a0__Host-mm_volunteer=evil~tokentokentokentoken", "__Host-mm_volunteer")).toBeNull();
  });
  it("a volunteer signed in before the change stays signed in, and gets the new name with volunteer_me alone", async () => {
    vi.useFakeTimers({ now: before, toFake: ["Date"] });
    try {
      const calls = db(() => ({ body: { me: 1 } }));
      const me = await worker.fetch(post("/api/rpc/volunteer_me", {}, { cookie: OLD }), env);
      expect(calls[0].args).toMatchObject({ p_id: "c123", p_token: "tokentokentokentoken" });
      expect(me.headers.getSetCookie()).toEqual(["__Host-mm_volunteer=c123~tokentokentokentoken; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000", gone]);
      expect((await worker.fetch(post("/api/rpc/volunteer_updates", {}, { cookie: OLD }), env)).headers.getSetCookie()).toEqual([]);
      expect((await worker.fetch(post("/api/rpc/volunteer_me", {}, { cookie: `${OLD}; ${COOKIE}` }), env)).headers.getSetCookie()).toEqual([]);
      // signing out takes both
      const out = await worker.fetch(post("/api/logout", {}, { cookie: OLD }), env);
      expect(out.headers.getSetCookie()).toEqual(["__Host-mm_volunteer=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0", gone]);
      expect(out.headers.get("content-security-policy")).toContain("default-src 'self'");
    } finally { vi.useRealTimers(); }
  });
});

describe("what a browser refused by the page's policy", () => {
  const report = JSON.stringify([{ type: "csp-violation", body: { documentURL: `${ORIGIN}/?signin=code`, effectiveDirective: "script-src-elem", blockedURL: "https://evil.test/x.js", disposition: "enforce" } }]);
  const send = (headers: Record<string, string>) => new Request(`${ORIGIN}/api/csp-report`, { method: "POST", headers: { "content-type": "application/reports+json", ...headers }, body: report });
  it("is told to this Worker and logged, from this page alone and within the connection's meter", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const headers = (await handle(post("/api/nope"), env)).headers;
    expect(headers.get("content-security-policy")).toMatch(/report-uri \/api\/csp-report; report-to csp$/);
    expect(headers.get("reporting-endpoints")).toBe('csp="/api/csp-report"');
    // the page sends no referrer, so the browser's older reports name no origin
    expect((await handle(send({ "sec-fetch-site": "same-origin", origin: "null" }), env)).status).toBe(204);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ kind: "csp-report", page: `${ORIGIN}/`, directive: "script-src-elem", blocked: "https://evil.test/x.js", mode: "enforce" });
    expect((await handle(send({ "sec-fetch-site": "cross-site" }), env)).status).toBe(204);
    const limit = vi.fn(async () => ({ success: false }));
    expect((await handle(send({ "sec-fetch-site": "same-origin", "cf-connecting-ip": "203.0.113.9" }), { ...env, LOGIN_LIMIT: { limit } })).status).toBe(204);
    expect(limit).toHaveBeenCalledWith({ key: "volunteer-csp-report:203.0.113.9" });
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});

describe("the database functions", () => {
  it("only the listed functions go through", async () => {
    const calls = db(() => ({ body: [] }));
    for (const name of ["customer_profile", "staff_volunteer_decide", "staff_checkin", "customer_login"]) {
      expect((await handle(post(`/api/rpc/${name}`, {}, { cookie: COOKIE }), env)).status, name).toBe(404);
    }
    expect(calls).toHaveLength(0);
    // the portal's own functions, and the booking app's phone-notification pair on the same session
    expect([...RPCS].filter((n) => !n.startsWith("volunteer_")).sort()).toEqual(["customer_push_subscribe", "customer_push_unsubscribe", "customer_work_points", "customer_work_redeem"]);
    for (const name of ["volunteer_team", "volunteer_team_clock", "volunteer_updates", "volunteer_updates_seen", "volunteer_counts"]) expect(RPCS.has(name), name).toBe(true);
  });
  it("the head's counts over every booking go through with the session from the cookie", async () => {
    const calls = db(() => ({ body: { booked: 1300, in: 20, donated: 0, visitors: 0 } }));
    expect((await handle(post("/api/rpc/volunteer_counts", { p_session: "s" }), env)).status).toBe(401);
    expect(calls).toHaveLength(0);
    const res = await handle(post("/api/rpc/volunteer_counts", { p_session: "s", p_id: "x" }, { cookie: COOKIE }), env);
    expect(res.status).toBe(200);
    expect(calls[0]).toEqual({ name: "volunteer_counts", args: { p_session: "s", p_id: "c123", p_token: "tokentokentokentoken" } });
  });
  it("nobody reads the opportunities signed out, and a cookie is not a sign-in until its token opens an account", async () => {
    const calls = db(() => ({ body: [{ id: "s1" }] }));
    expect((await handle(post("/api/rpc/volunteer_opportunities"), env)).status).toBe(401);
    expect(calls).toHaveLength(0);
    // signed in: the list is asked with the session, which the database checks itself; one call, and no volunteer_me
    const r = await handle(post("/api/rpc/volunteer_opportunities", { p_id: "someone-else" }, { cookie: COOKIE }), env);
    expect(await r.json()).toEqual([{ id: "s1" }]);
    expect(calls).toEqual([{ name: "volunteer_opportunities", args: { p_id: "c123", p_token: "tokentokentokentoken" } }]);
  });
  it("a token the database refuses reads no opportunities, and its cookie goes", async () => {
    const calls = db(() => ({ status: 403, body: { message: "VOL_TOKEN", code: "42501" } }));
    const r = await handle(post("/api/rpc/volunteer_opportunities", {}, { cookie: COOKIE }), env);
    expect(r.status).toBe(401);
    expect(r.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(calls).toHaveLength(1);
  });
  it("a database that still has the list without arguments is asked the older way, its session checked here with a small read", async () => {
    // its own database address: what the Worker remembers of one database is not another's
    const old: Env = { ...env, SUPABASE_URL: "https://old-db.test" };
    const gone: Env = { ...env, SUPABASE_URL: "https://old-db-2.test" };
    const missing = { status: 404, body: { code: "PGRST202", message: "Could not find the function" } };
    let calls = db((c) => (c.name === "volunteer_opportunities" && "p_id" in c.args ? missing : c.name === "volunteer_profile" ? { body: { status: "accepted" } } : { body: [{ id: "s1" }] }));
    const r = await handle(post("/api/rpc/volunteer_opportunities", {}, { cookie: COOKIE }), old);
    expect(await r.json()).toEqual([{ id: "s1" }]);
    expect(calls.map((c) => c.name)).toEqual(["volunteer_opportunities", "volunteer_profile", "volunteer_opportunities"]);
    expect(calls.map((c) => c.args)).toEqual([{ p_id: "c123", p_token: "tokentokentokentoken" }, { p_id: "c123", p_token: "tokentokentokentoken" }, {}]);
    // remembered: the next load does not try the newer call again
    calls.length = 0;
    await handle(post("/api/rpc/volunteer_opportunities", {}, { cookie: COOKIE }), old);
    expect(calls.map((c) => c.name)).toEqual(["volunteer_profile", "volunteer_opportunities"]);
    // a token that opens no account reads nothing, and its cookie goes
    calls = db((c) => (c.name === "volunteer_opportunities" && "p_id" in c.args ? missing : c.name === "volunteer_profile" ? { body: null } : { body: [{ id: "s1" }] }));
    const no = await handle(post("/api/rpc/volunteer_opportunities", {}, { cookie: COOKIE }), gone);
    expect(no.status).toBe(401);
    expect(no.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(calls.map((c) => c.name)).toEqual(["volunteer_opportunities", "volunteer_profile"]);
  });
  it("without a session, who am I is answered and anything else refused", async () => {
    const calls = db(() => ({ body: {} }));
    expect(await (await handle(post("/api/rpc/volunteer_me"), env)).json()).toEqual({ signedIn: false });
    expect((await handle(post("/api/rpc/volunteer_interest", { p_session: "s" }), env)).status).toBe(401);
    expect(calls).toHaveLength(0);
  });
  it("who is asking comes from the cookie, whatever the body says", async () => {
    const calls = db(() => ({ body: { ok: true } }));
    await handle(post("/api/rpc/volunteer_interest", { p_session: "s", p_on: true, p_id: "someone-else", p_token: "stolen" }, { cookie: COOKIE }), env);
    expect(calls[0].args).toEqual({ p_session: "s", p_on: true, p_id: "c123", p_token: "tokentokentokentoken" });
  });
  it("a token that no longer opens the account signs the page out", async () => {
    db(() => ({ body: null }));
    const r = await handle(post("/api/rpc/volunteer_me", {}, { cookie: COOKIE }), env);
    expect(await r.json()).toEqual({ signedIn: false });
    expect(r.headers.get("set-cookie")).toContain("Max-Age=0");
  });
  it("says the database's reason, and why the desk is needed", async () => {
    db(() => ({ status: 400, body: { message: "VOL_ASK_DESK", code: "P0001", details: "pay" } }));
    const r = await handle(post("/api/rpc/volunteer_checkin", { p_session: "s" }, { cookie: COOKIE }), env);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: "VOL_ASK_DESK", detail: "pay" });
  });
  it("anything unexpected the database refused for good is a plain refusal, with no database words", async () => {
    // not a server fault (5xx): the page keeps a mark that met one as "Not sent" and sends it again for good
    db(() => ({ status: 500, body: { message: "relation x does not exist", code: "42P01" } }));
    const r = await handle(post("/api/rpc/volunteer_find", { p_session: "s" }, { cookie: COOKIE }), env);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: "REFUSED" });
    db(() => ({ status: 400, body: { message: "a trigger said no", code: "P0001" } }));
    expect(await (await handle(post("/api/rpc/volunteer_checkin", { p_session: "s" }, { cookie: COOKIE }), env)).json()).toEqual({ error: "REFUSED" });
  });
  it("a fault that may pass is a server fault, to send again", async () => {
    for (const a of [
      { status: 500, body: { message: "canceling statement due to statement timeout", code: "57014" } },
      { status: 500, body: { message: "deadlock detected", code: "40P01" } },
      { status: 503, body: { message: "no connection", code: "PGRST000" } },
      { status: 504, body: "gateway" },
    ]) {
      db(() => a);
      const r = await handle(post("/api/rpc/volunteer_checkin", { p_session: "s" }, { cookie: COOKIE }), env);
      expect(r.status, JSON.stringify(a)).toBe(502);
      expect(await r.json()).toEqual({ error: "SERVER" });
    }
  });
  it("a database that does not answer in time is unreachable, not waited on", async () => {
    let signal: AbortSignal | null | undefined;
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { signal = init.signal; throw new DOMException("timed out", "TimeoutError"); }));
    const r = await handle(post("/api/rpc/volunteer_find", { p_session: "s" }, { cookie: COOKIE }), env);
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: "UNREACHABLE" });
  });
  it("sign-ins, hand-overs and certificate checks each have a meter of their own, a sign-in per account", async () => {
    db(() => ({ body: [] }));
    const keys: string[] = [], wide: string[] = [];
    const lim: Env = { ...env,
      LOGIN_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success: !key.startsWith("volunteer-cert-check:") }; } },
      SIGNIN_WIDE_LIMIT: { limit: async ({ key }) => { wide.push(key); return { success: true }; } } };
    const ip = { "cf-connecting-ip": "203.0.113.7" };
    expect((await handle(post("/api/login", { login: " Sara@Example.com ", password: "bad" }, ip), lim)).status).toBe(401);
    expect((await handle(post("/api/handoff", { code: "x" }, ip), lim)).status).toBe(400);
    // the certificate checks used up: the sign-in and the hand-over above were not refused with them
    expect((await handle(post("/api/rpc/volunteer_cert_check", { p_code: "ABCDEFGH2345" }, ip), lim)).status).toBe(429);
    expect(keys).toEqual(["volunteer-sign-in:203.0.113.7:sara@example.com", "volunteer-handoff:203.0.113.7", "volunteer-cert-check:203.0.113.7"]);
    expect(wide).toEqual(["volunteer-sign-in-wide:203.0.113.7"]);
    // without the wide meter a sign-in stays counted per connection
    keys.length = 0;
    await handle(post("/api/login", { login: "a@b.co", password: "bad" }, ip), { ...lim, SIGNIN_WIDE_LIMIT: undefined });
    expect(keys).toEqual(["volunteer-sign-in:203.0.113.7"]);
  });
  it("the visitor's address goes to the database beside the site's key, and never without it", async () => {
    const sent = async (extra: Partial<Env>, headers: Record<string, string>) => {
      let h = new Headers();
      vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { h = new Headers(init.headers); return new Response("[]", { status: 200 }); }));
      await handle(post("/api/login", { login: "a@b.co", password: "bad" }, headers), { ...env, ...extra });
      return [h.get("x-mm-visitor-ip"), h.get("x-mm-site-key"), h.get("x-forwarded-for")];
    };
    const ip = { "cf-connecting-ip": "203.0.113.7" }, key = { MM_SITE_KEY: "site-key-0123456789" };
    // the database's meters then count the visitor's own network
    expect(await sent(key, ip)).toEqual(["203.0.113.7", "site-key-0123456789", null]);
    expect(await sent({}, ip)).toEqual([null, null, null]); // no secret yet: nothing is sent
    expect(await sent(key, {})).toEqual([null, null, null]); // no address, nothing to name
    // what the visitor's own request says is never passed on
    expect(await sent({}, { ...ip, "x-mm-visitor-ip": "198.51.100.1", "x-mm-site-key": "guess" })).toEqual([null, null, null]);
  });
  it("a message that is an object's own word is not a code", async () => {
    db(() => ({ status: 400, body: { message: "constructor" } }));
    expect(await (await handle(post("/api/rpc/volunteer_find", { p_session: "s" }, { cookie: COOKIE }), env)).json()).toEqual({ error: "REFUSED" });
  });
});

describe("the rework of 2026-11-09", () => {
  it("each of the database's new refusals has its own status, not a server fault", async () => {
    const cases: [string, string, number][] = [
      ["volunteer_interest", "VOL_PROFILE", 409], ["volunteer_interest", "VOL_PENDING", 409], ["volunteer_apply", "VOL_EMERGENCY", 400],
      ["volunteer_team", "VOL_NOT_LEAD", 403], ["volunteer_team_clock", "VOL_CHECKED_OUT", 409], ["volunteer_arrive", "VOL_CHECKED_OUT", 409],
      ["volunteer_team_clock", "NOT_FOUND", 404],
    ];
    for (const [name, code, status] of cases) {
      db(() => ({ status: 400, body: { message: code, code: "P0001" } }));
      const r = await handle(post(`/api/rpc/${name}`, { p_session: "s" }, { cookie: COOKIE }), env);
      expect(r.status, `${name} ${code}`).toBe(status);
      expect(await r.json()).toEqual({ error: code });
    }
  });
  it("the team, the updates and phone notifications are the signed-in account's, from the cookie", async () => {
    const calls = db(() => ({ body: { ok: true } }));
    for (const name of ["volunteer_team", "volunteer_team_clock", "volunteer_updates", "volunteer_updates_seen", "customer_push_subscribe", "customer_push_unsubscribe"]) {
      expect((await handle(post(`/api/rpc/${name}`, {}), env)).status, name).toBe(401);
    }
    expect(calls).toHaveLength(0);
    await handle(post("/api/rpc/volunteer_team_clock", { p_session: "s", p_shift: 7, p_action: "in", p_id: "x" }, { cookie: COOKIE }), env);
    await handle(post("/api/rpc/customer_push_subscribe", { p_endpoint: "https://push.test/1", p_p256dh: "k", p_auth: "a", p_ua: "ua", p_token: "y" }, { cookie: COOKIE }), env);
    expect(calls.map((c) => [c.name, c.args])).toEqual([
      ["volunteer_team_clock", { p_session: "s", p_shift: 7, p_action: "in", p_id: "c123", p_token: "tokentokentokentoken" }],
      ["customer_push_subscribe", { p_endpoint: "https://push.test/1", p_p256dh: "k", p_auth: "a", p_ua: "ua", p_id: "c123", p_token: "tokentokentokentoken" }],
    ]);
  });
  it("the page may start its own service worker and read its own manifest, and nothing else's", async () => {
    const csp = (await handle(post("/api/nope"), env)).headers.get("content-security-policy") ?? "";
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("manifest-src 'self'");
    expect(csp).toContain("style-src 'self';");
  });
});

describe("a certificate's check (the staff review, 2026-11-06)", () => {
  it("anyone with the code may check it, signed in or not; only the code goes to the database", async () => {
    const calls = db(() => ({ body: { ok: true, serial: "MMV-2026-00001", name: "Sara", hours: 3.5 } }));
    const r = await handle(post("/api/rpc/volunteer_cert_check", { p_code: " abcdef123456 ", p_id: "x", p_token: "y" }), env);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, serial: "MMV-2026-00001" });
    expect(calls).toEqual([{ name: "volunteer_cert_check", args: { p_code: "ABCDEF123456" } }]);
  });
  it("a code of the wrong shape never reaches the database", async () => {
    const calls = db(() => ({ body: { ok: true } }));
    for (const p_code of ["short", "ABCDEF12345!", 42, ""]) {
      expect(await (await handle(post("/api/rpc/volunteer_cert_check", { p_code }), env)).json()).toEqual({ ok: false });
    }
    expect(calls).toHaveLength(0);
  });
  it("is metered like a sign-in", async () => {
    db(() => ({ body: { ok: true } }));
    const limited: Env = { ...env, LOGIN_LIMIT: { limit: async () => ({ success: false }) } };
    const r = await handle(post("/api/rpc/volunteer_cert_check", { p_code: "ABCDEF123456" }, { "cf-connecting-ip": "1.2.3.4" }), limited);
    expect(r.status).toBe(429);
  });
  it("the application, the briefing and a period's certificate need the session, from the cookie", async () => {
    const calls = db(() => ({ body: { ok: true } }));
    for (const name of ["volunteer_apply", "volunteer_brief_ack", "volunteer_cert_issue", "volunteer_profile"]) {
      expect((await handle(post(`/api/rpc/${name}`, {}), env)).status, name).toBe(401);
    }
    expect(calls).toHaveLength(0);
    await handle(post("/api/rpc/volunteer_cert_issue", { p_from: "2026-10-01", p_to: "2026-10-31" }, { cookie: COOKIE }), env);
    expect(calls[0].args).toEqual({ p_from: "2026-10-01", p_to: "2026-10-31", p_id: "c123", p_token: "tokentokentokentoken" });
  });
  it("no hours in the period is said as such", async () => {
    db(() => ({ status: 400, body: { message: "VOL_CERT_EMPTY", code: "P0001" } }));
    const r = await handle(post("/api/rpc/volunteer_cert_issue", { p_from: "2026-10-01", p_to: "2026-10-31" }, { cookie: COOKIE }), env);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "VOL_CERT_EMPTY" });
  });
  it("an event's certificate is issued with the event's own English name, never the page's text", async () => {
    const me = { mine: [{ id: "s-sat", title: null, ride_kind: "saturday" }], events: [{ session_id: "s-run", title: "Jeddah Night Run", ride_kind: "event" }], record: [] };
    const calls = db((c) => ({ body: c.name === "volunteer_me" ? me : { ok: true } }));
    // the database names the event itself (rentals 20261110235400): the page's text is dropped, and volunteer_me is not
    // read a second time only to name it
    await handle(post("/api/rpc/volunteer_cert_issue_session", { p_session: "s-sat", p_initiative: "Ministry of Health Campaign" }, { cookie: COOKIE }), env);
    expect(calls).toEqual([{ name: "volunteer_cert_issue_session", args: { p_session: "s-sat", p_initiative: null, p_id: "c123", p_token: "tokentokentokentoken" } }]);
    expect(initiativeOf(me, "s-sat")).toBe("Saturday Social Ride");
    expect(initiativeOf(me, "s-run")).toBe("Jeddah Night Run");
    expect(initiativeOf(me, "s-other")).toBeNull();
    expect(initiativeOf(null, "s-sat")).toBeNull();
  });
});

describe("a ticket", () => {
  it("reads the booking app's ticket, with or without its number", () => {
    expect(parseTicket("MMC-12-abc123")).toEqual({ ref: "abc123", num: 12 });
    expect(parseTicket("mmc-AbC123")).toEqual({ ref: "abc123", num: null });
    expect(parseTicket("https://evil.test")).toBeNull();
    expect(parseTicket("MMP-A-001")).toBeNull();
    expect(parseTicket("MMC-12-ab12cd.z203k.f2714d9d")).toEqual({ ref: "ab12cd", num: 12 }); // the live ticket
    expect(parseTicket("MMC-12-ab12cd.z203k.xyz")).toBeNull();
  });
});

describe("the enhancements of 2026-11-11", () => {
  it("the plan, Still coming?, how it was and the motive go through, with the session from the cookie", async () => {
    const calls = db(() => ({ body: { ok: true } }));
    for (const name of ["volunteer_plan", "volunteer_coming", "volunteer_feedback", "volunteer_motive"]) {
      expect(RPCS.has(name), name).toBe(true);
      expect((await handle(post(`/api/rpc/${name}`, {}), env)).status, name).toBe(401);
    }
    expect(calls).toHaveLength(0);
    await handle(post("/api/rpc/volunteer_coming", { p_session: "s", p_yes: false, p_reason: "travel", p_id: "x" }, { cookie: COOKIE }), env);
    expect(calls[0]).toEqual({ name: "volunteer_coming", args: { p_session: "s", p_yes: false, p_reason: "travel", p_id: "c123", p_token: "tokentokentokentoken" } });
  });
  it("an opportunity for women or men only is a refusal of its own, and a function the database lacks says so", async () => {
    db(() => ({ status: 400, body: { message: "VOL_GENDER", code: "P0001" } }));
    const r = await handle(post("/api/rpc/volunteer_interest", { p_session: "s" }, { cookie: COOKIE }), env);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: "VOL_GENDER" });
    db(() => ({ status: 404, body: { code: "PGRST202", message: "Could not find the function public.volunteer_coming" } }));
    const old = await handle(post("/api/rpc/volunteer_coming", { p_session: "s" }, { cookie: COOKIE }), env);
    expect(old.status).toBe(501);
    expect(await old.json()).toEqual({ error: "NOT_BUILT" });
  });

  it("a wrong arrival code answered instead of raised is still a refusal; an arrival goes through as it came", async () => {
    const send = (name = "volunteer_arrive") => handle(post(`/api/rpc/${name}`, { p_session: "s", p_code: "AB12" }, { cookie: COOKIE }), env);
    db(() => ({ body: { error: "VOL_ARRIVAL_CODE" } }));
    for (const name of ["volunteer_arrive", "volunteer_arrive_kept"]) {
      const no = await send(name);
      expect(no.status).toBe(409);
      expect(await no.json()).toEqual({ error: "VOL_ARRIVAL_CODE" });
    }
    db(() => ({ body: { ok: true, clock_in: "2099-11-05T14:00:00+00:00" } }));
    const yes = await send();
    expect(yes.status).toBe(200);
    expect(await yes.json()).toEqual({ ok: true, clock_in: "2099-11-05T14:00:00+00:00" });
  });

  const shift = { id: "2099-11-05-bd", title: null, ride_kind: "blood", event_kind: "community", date: "2099-11-05", time: "17:00 - 23:00", starts_at: "2099-11-05T17:00:00+03:00",
    ends_at: null, location: "JCC", meet_point: "Gate 3", role: "Guide", contact_name: "Ahmad", contact_phone: "+966500000010", status: "accepted", cancelled: false };
  const get = (path: string, headers: Record<string, string> = {}) => new Request(`${ORIGIN}${path}`, { headers });
  it("the calendar file is the volunteer's own shift, from volunteer_me, as text/calendar with two reminders", async () => {
    const calls = db(() => ({ body: { id: "c123", mine: [shift, { ...shift, id: "2099-12-01", status: "interested" }] } }));
    const r = await handle(get("/cal/2099-11-05-bd.ics?name=%D8%AA%D8%A8%D8%B1%D8%B9", { cookie: COOKIE }), env);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(r.headers.get("content-disposition")).toContain("micromobility-volunteer-2099-11-05-bd.ics");
    expect(r.headers.get("cache-control")).toBe("no-store");
    const ics = await r.text();
    expect(ics).toContain("SUMMARY:تبرع");
    expect(ics).toContain("DTSTART:20991105T140000Z");
    expect(ics).toContain("LOCATION:Gate 3");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).toContain("TRIGGER:-PT2H");
    expect(calls).toEqual([{ name: "volunteer_me", args: { p_id: "c123", p_token: "tokentokentokentoken" } }]);
    // an offer not yet accepted has no file, and signed out it is the sign-in
    expect((await handle(get("/cal/2099-12-01.ics", { cookie: COOKIE }), env)).status).toBe(404);
    const out = await handle(get("/cal/2099-11-05-bd.ics"), env);
    expect(out.status).toBe(302);
    expect(out.headers.get("location")).toBe(`${ORIGIN}/#o/2099-11-05-bd`);
  });
  it("a shift on two time slots is two entries in its file", async () => {
    const slots = [{ slot: "a", name: "Water", from: "2099-11-05T05:00:00Z", to: "2099-11-05T09:00:00Z" }, { slot: "b", name: "Water", from: "2099-11-06T05:00:00Z", to: "2099-11-06T09:00:00Z" }];
    db(() => ({ body: { id: "c123", mine: [{ ...shift, slots }] } }));
    const ics = await (await handle(get("/cal/2099-11-05-bd.ics", { cookie: COOKIE }), env)).text();
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("DTSTART:20991106T050000Z");
  });
  it("without a name asked for, the file has the event's English name; a bad address is not a calendar", async () => {
    db(() => ({ body: { id: "c123", mine: [shift] } }));
    expect(await (await handle(get("/cal/2099-11-05-bd.ics", { cookie: COOKIE }), env)).text()).toContain("SUMMARY:MicroMobility Blood Donation");
    const assets: Env = { ...env, ASSETS: { fetch: async () => new Response("nope", { status: 404 }) } };
    expect((await handle(get("/cal/../x.ics", { cookie: COOKIE }), assets)).status).toBe(404);
  });
  it("files named by their content are kept a year; the page and the service worker are checked every time", async () => {
    const assets: Env = { ...env, ASSETS: { fetch: async () => new Response("x", { status: 200, headers: { "cache-control": "public, max-age=0, must-revalidate" } }) } };
    for (const p of ["/app-7ZY4QU7D.js", "/app-c6a0667d42.css", "/chunks/qrcode-STQSHRD3.js"]) {
      expect((await handle(get(p), assets)).headers.get("cache-control"), p).toBe("public, max-age=31536000, immutable");
    }
    for (const p of ["/", "/sw.js"]) expect((await handle(get(p), assets)).headers.get("cache-control"), p).toBe("no-cache");
    expect((await handle(get("/lang/ar.json"), assets)).headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
  });
});
