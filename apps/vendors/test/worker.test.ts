import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/worker/index";
import { ipNet, RPCS, RPC_BODY_LIMIT, type Env } from "../src/worker/app";
import { CSP } from "../src/worker/headers";
import { decodeSession, encodeSession, OLD_COOKIE_UNTIL, readCookie, sessionOf } from "../src/worker/session";

const ORIGIN = "https://vendors.example.test";
const TOKEN = "a".repeat(48);
const COOKIE = `__Host-mm_vendor=7~${TOKEN}`;

type Call = { url: string; init: RequestInit; body: Record<string, unknown> };
let calls: Call[] = [];
let answer: () => Response;

function env(extra: Partial<Env> = {}): Env {
  return {
    SUPABASE_URL: "https://db.example.test",
    SUPABASE_ANON_KEY: "anon-key",
    ASSETS: { fetch: async () => new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } }) },
    ...extra,
  };
}

function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { Origin: ORIGIN, "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const dbJson = (data: unknown, status = 200) => () => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const dbError = (message: string, code = "P0001", status = 400) => dbJson({ code, message, details: null, hint: null }, status);

beforeEach(() => {
  calls = [];
  answer = dbJson(null);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init, body: JSON.parse(String(init.body || "{}")) });
    return answer();
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("session cookie values", () => {
  it("round-trips and refuses junk", () => {
    expect(decodeSession(encodeSession({ id: 7, token: TOKEN }))).toEqual({ id: 7, token: TOKEN });
    expect(decodeSession("7~short")).toBeNull();
    expect(decodeSession("x~" + TOKEN)).toBeNull();
    expect(decodeSession(`7~${TOKEN};evil`)).toBeNull();
    expect(readCookie(`a=1; __Host-mm_vendor=7~${TOKEN}; b=2`, "__Host-mm_vendor")).toBe(`7~${TOKEN}`);
  });
});

describe("the session cookie's name", () => {
  const OLD = `mm_vendor=7~${TOKEN}`, EVIL = `9~${"e".repeat(48)}`;
  const gone = "mm_vendor=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0";
  const before = OLD_COOKIE_UNTIL - 1;
  const req = (cookie: string) => new Request(`${ORIGIN}/`, { headers: { cookie } });
  it("is one a browser takes from this address alone: the plain one another host can set is not read beside it, nor once the change is over", () => {
    expect(sessionOf(req(`mm_vendor=${EVIL}; ${COOKIE}`), before)?.id).toBe(7);
    expect(sessionOf(req(OLD), before)?.id).toBe(7); // signed in before the change
    expect(sessionOf(req(OLD), OLD_COOKIE_UNTIL)).toBeNull();
    // a name with another kind of space in front is another name to a browser, which takes it from any host
    expect(readCookie(`\u00a0__Host-mm_vendor=${EVIL}`, "__Host-mm_vendor")).toBeNull();
  });
  it("a venue signed in before the change stays signed in, and gets the new name with vendor_me alone", async () => {
    vi.useFakeTimers({ now: before, toFake: ["Date"] });
    try {
      answer = dbJson({ venue: { id: 7 } });
      const me = await worker.fetch(post("/api/rpc/vendor_me", {}, { Cookie: OLD }), env());
      expect(calls[0].body).toEqual({ p_uid: 7, p_token: TOKEN });
      expect(me.headers.getSetCookie()).toEqual([`__Host-mm_vendor=7~${TOKEN}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`, gone]);
      expect((await worker.fetch(post("/api/rpc/vendor_team", {}, { Cookie: OLD }), env())).headers.getSetCookie()).toEqual([]);
      expect((await worker.fetch(post("/api/rpc/vendor_me", {}, { Cookie: `${OLD}; ${COOKIE}` }), env())).headers.getSetCookie()).toEqual([]);
      // signing out takes both
      const out = await worker.fetch(post("/api/logout", {}, { Cookie: OLD }), env());
      expect(out.headers.getSetCookie()).toEqual(["__Host-mm_vendor=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0", gone]);
    } finally { vi.useRealTimers(); }
  });
});

describe("what a browser refused by the page's policy", () => {
  const report = JSON.stringify([{ type: "csp-violation", body: { documentURL: `${ORIGIN}/#bookings`, effectiveDirective: "script-src-elem", blockedURL: "https://evil.example/x.js", disposition: "enforce" } }]);
  const send = (headers: Record<string, string>) => new Request(`${ORIGIN}/api/csp-report`, { method: "POST", headers: { "Content-Type": "application/reports+json", ...headers }, body: report });
  it("is told to this Worker and logged, from this page alone and within the connection's meter", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(CSP).toMatch(/report-uri \/api\/csp-report; report-to csp$/);
    // the page sends no referrer, so the browser's older reports name no origin
    const res = await worker.fetch(send({ "Sec-Fetch-Site": "same-origin", Origin: "null" }), env());
    expect(res.status).toBe(204);
    expect(res.headers.get("reporting-endpoints")).toBe('csp="/api/csp-report"');
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ kind: "csp-report", page: `${ORIGIN}/`, directive: "script-src-elem", blocked: "https://evil.example/x.js", mode: "enforce" });
    expect((await worker.fetch(send({ "Sec-Fetch-Site": "cross-site" }), env())).status).toBe(204);
    const limit = vi.fn(async () => ({ success: false }));
    expect((await worker.fetch(send({ "Sec-Fetch-Site": "same-origin", "cf-connecting-ip": "203.0.113.9" }), env({ LOGIN_LIMIT: { limit } }))).status).toBe(204);
    expect(limit).toHaveBeenCalledWith({ key: "vendor-csp-report:203.0.113.9" });
    expect(log).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(0);
    log.mockRestore();
  });
});

describe("POST /api/login", () => {
  it("sets the cookie on success and keeps the token out of the body", async () => {
    answer = dbJson({ id: 7, token: TOKEN, must_change: true });
    const res = await worker.fetch(post("/api/login", { login: " Cafe@Example.com ", password: "Secret123" }), env());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ must_change: true });
    expect(JSON.stringify(body)).not.toContain(TOKEN);
    const c = res.headers.get("set-cookie")!;
    expect(c).toContain(`__Host-mm_vendor=7~${TOKEN}`);
    for (const part of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=2592000"]) expect(c).toContain(part);
    expect(c).not.toMatch(/Domain=/i);
    expect(calls[0].url).toBe("https://db.example.test/rest/v1/rpc/vendor_login");
    expect(calls[0].body).toEqual({ p_login: "Cafe@Example.com", p_pwd: "Secret123" });
    const h = calls[0].init.headers as Record<string, string>;
    expect(h.apikey).toBe("anon-key");
  });

  it("sends the public key as a Bearer token too only when it is a legacy one (a JWT)", async () => {
    for (const [key, bearer] of [["eyJhbGciOi.eyJyb2xl.c2ln", "Bearer eyJhbGciOi.eyJyb2xl.c2ln"], ["sb_publishable_abc", undefined]] as const) {
      calls = [];
      answer = dbJson({ error: "BAD_LOGIN" });
      await worker.fetch(post("/api/login", { login: "a@b.c", password: "nope" }), env({ SUPABASE_ANON_KEY: key }));
      const h = calls[0].init.headers as Record<string, string>;
      expect([h.apikey, h.Authorization]).toEqual([key, bearer]);
    }
  });

  it("keeps its answers to its own pages, but not its pictures", async () => {
    const corp = async (type: string) => (await worker.fetch(new Request(`${ORIGIN}/x`), env({ ASSETS: { fetch: async () => new Response("x", { headers: { "Content-Type": type } }) } }))).headers.get("cross-origin-resource-policy");
    expect([await corp("text/html"), await corp("text/javascript"), await corp("image/png")]).toEqual(["same-origin", "same-origin", null]);
  });

  it("answers BAD_LOGIN (401, no cookie) for a wrong password", async () => {
    answer = dbJson({ error: "BAD_LOGIN" });
    const res = await worker.fetch(post("/api/login", { login: "a@b.c", password: "nope" }), env());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "BAD_LOGIN" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it.each([
    ["Arabic", "\u0660\u0665\u0660\u0661\u0662\u0663\u06F4\u06F5\u06F6\u06F7"],
    ["Hindi", "\u0966\u096B\u0966\u0967\u0968\u0969\u096A\u096B\u096C\u096D"],
    ["Bengali", "\u09E6\u09EB\u09E6\u09E7\u09E8\u09E9\u09EA\u09EB\u09EC\u09ED"],
  ])("sends a mobile login typed in %s digits with Western ones", async (_, typed) => {
    answer = dbJson({ id: 7, token: TOKEN, must_change: false });
    const res = await worker.fetch(post("/api/login", { login: ` ${typed} `, password: "Secret123" }), env());
    expect(res.status).toBe(200);
    expect(calls[0].body).toEqual({ p_login: "0501234567", p_pwd: "Secret123" });
  });

  it("answers LOCKED with 429", async () => {
    answer = dbError("LOCKED");
    const res = await worker.fetch(post("/api/login", { login: "a@b.c", password: "x" }), env());
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "LOCKED" });
  });

  it("refuses empty input without calling the database", async () => {
    const res = await worker.fetch(post("/api/login", { login: "", password: "" }), env());
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("is metered by the rate limiter, keyed by the connection, and fails open without one", async () => {
    const limit = vi.fn(async () => ({ success: false }));
    const res = await worker.fetch(post("/api/login", { login: "a@b.c", password: "x" }, { "cf-connecting-ip": "203.0.113.9" }), env({ LOGIN_LIMIT: { limit } }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "RATE_LIMIT" });
    expect(limit).toHaveBeenCalledWith({ key: "vendor-sign-in:203.0.113.9" });
    expect(calls).toHaveLength(0);

    const broken = { limit: vi.fn(async () => { throw new Error("down"); }) };
    answer = dbJson({ error: "BAD_LOGIN" });
    const res2 = await worker.fetch(post("/api/login", { login: "a@b.c", password: "x" }, { "cf-connecting-ip": "203.0.113.9" }), env({ LOGIN_LIMIT: broken }));
    expect(res2.status).toBe(401);
  });

  it("names the visitor's address beside the site's key, and never without it", async () => {
    answer = dbJson({ error: "BAD_LOGIN" });
    const ip = { "cf-connecting-ip": "203.0.113.9" }, key = { MM_SITE_KEY: "site-key-0123456789" };
    await worker.fetch(post("/api/login", { login: "a@b.c", password: "x" }, ip), env(key));
    await worker.fetch(post("/api/login", { login: "a@b.c", password: "x" }, ip), env());
    await worker.fetch(post("/api/login", { login: "a@b.c", password: "x" }), env(key));
    const sent = calls.map((c) => { const h = new Headers(c.init.headers); return [h.get("x-mm-visitor-ip"), h.get("x-mm-site-key"), h.get("x-forwarded-for")]; });
    expect(sent).toEqual([["203.0.113.9", "site-key-0123456789", null], [null, null, null], [null, null, null]]);
  });

  it("answers a database it cannot reach as 502", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network"); }));
    const res = await worker.fetch(post("/api/login", { login: "a@b.c", password: "x" }), env());
    expect(res.status).toBe(502);
  });
});

describe("POST /api/logout", () => {
  it("ends the session in the database, then clears the cookie", async () => {
    const res = await worker.fetch(post("/api/logout", {}, { Cookie: COOKIE }), env());
    expect(res.status).toBe(200);
    const c = res.headers.get("set-cookie")!;
    expect(c).toMatch(/^__Host-mm_vendor=;/);
    expect(c).toContain("Max-Age=0");
    expect(c).toContain("HttpOnly");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://db.example.test/rest/v1/rpc/vendor_logout");
    expect(calls[0].body).toEqual({ p_uid: "7", p_token: TOKEN });
  });

  it("keeps the cookie when the database cannot be reached, and calls nothing without a session", async () => {
    answer = () => { throw new Error("down"); };
    let res = await worker.fetch(post("/api/logout", {}, { Cookie: COOKIE }), env());
    expect(res.status).toBe(502);
    expect(res.headers.get("set-cookie")).toBeNull();
    calls = [];
    res = await worker.fetch(post("/api/logout", {}), env());
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(0);
  });
});

describe("the gate secret and the device's description", () => {
  it("sends x-vendor-gate with sign-in only, when the secret is set", async () => {
    answer = dbJson({ id: 7, token: TOKEN, must_change: false });
    await worker.fetch(post("/api/login", { login: "a@b.co", password: "long quiet morning" }, { "User-Agent": "Phone/1.0" }), env({ VENDOR_GATE_SECRET: "s3cret" }));
    let h = calls[0].init.headers as Record<string, string>;
    expect(h["x-vendor-gate"]).toBe("s3cret");
    expect(h["User-Agent"]).toBe("Phone/1.0");
    calls = [];
    answer = dbJson({ user: {} });
    await worker.fetch(post("/api/rpc/vendor_me", {}, { Cookie: COOKIE }), env({ VENDOR_GATE_SECRET: "s3cret" }));
    h = calls[0].init.headers as Record<string, string>;
    expect(h["x-vendor-gate"]).toBeUndefined();
    calls = [];
    answer = dbJson({ id: 7, token: TOKEN, must_change: false });
    await worker.fetch(post("/api/login", { login: "a@b.co", password: "long quiet morning" }), env());
    expect((calls[0].init.headers as Record<string, string>)["x-vendor-gate"]).toBeUndefined();
  });

  it("answers the gate's refusal and an expired temporary password with their codes", async () => {
    answer = dbError("FORBIDDEN", "42501", 403);
    let res = await worker.fetch(post("/api/login", { login: "a@b.co", password: "x" }), env());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "FORBIDDEN" });
    answer = dbJson({ error: "TEMP_EXPIRED" });
    res = await worker.fetch(post("/api/login", { login: "a@b.co", password: "x" }), env());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "TEMP_EXPIRED" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("passes MUST_CHANGE through as 403 and keeps the cookie", async () => {
    answer = dbError("MUST_CHANGE", "P0001", 400);
    const res = await worker.fetch(post("/api/rpc/vendor_calendar", { p_from: "2026-10-01", p_to: "2026-10-31" }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "MUST_CHANGE" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});

describe("POST /api/rpc/<name>", () => {
  it("allows only the portal's functions", async () => {
    for (const name of ["vendor_login", "staff_vendor_decide", "customer_login", "vendor_me2", "is_staff"]) {
      const res = await worker.fetch(post(`/api/rpc/${name}`, {}, { Cookie: COOKIE }), env());
      expect(res.status).toBe(404);
    }
    expect(calls).toHaveLength(0);
    expect([...RPCS].sort()).toEqual(["vendor_arrival", "vendor_arrival_save", "vendor_calendar", "vendor_cancel", "vendor_count_say", "vendor_feedback_save", "vendor_logout_others", "vendor_me", "vendor_move", "vendor_preview", "vendor_profile_save", "vendor_request", "vendor_set_password", "vendor_shared_ratings_mine", "vendor_team", "vendor_team_off"]);
  });

  it("passes the shared rider ratings through with only the session's own uid and token", async () => {
    const shared = [{ booking_id: 4, day: "2026-09-26", riders: 9, averages: { bf_food: 8.4 }, comments: [{ k: "bf_food", text: "Great eggs" }], shared_at: "2026-09-28T10:00:00Z" }];
    answer = dbJson(shared);
    const res = await worker.fetch(post("/api/rpc/vendor_shared_ratings_mine", { p_uid: 1, p_token: "b".repeat(48) }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(shared);
    expect(calls[0].url).toBe("https://db.example.test/rest/v1/rpc/vendor_shared_ratings_mine");
    expect(calls[0].body).toEqual({ p_uid: 7, p_token: TOKEN });
  });

  it("takes p_uid and p_token from the cookie, never from the body", async () => {
    answer = dbJson([]);
    const res = await worker.fetch(post("/api/rpc/vendor_calendar", { p_from: "2026-10-01", p_to: "2026-10-31", p_uid: 1, p_token: "b".repeat(48) }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(200);
    expect(calls[0].url).toBe("https://db.example.test/rest/v1/rpc/vendor_calendar");
    expect(calls[0].body).toEqual({ p_from: "2026-10-01", p_to: "2026-10-31", p_uid: 7, p_token: TOKEN });
  });

  it("answers 401 and clears the cookie without a session", async () => {
    const res = await worker.fetch(post("/api/rpc/vendor_calendar", { p_from: "2026-10-01", p_to: "2026-10-31" }), env());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "BAD_TOKEN" });
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(calls).toHaveLength(0);
  });

  it("answers vendor_me without a session as signed out, a 200 (the page asks it on every load)", async () => {
    for (const headers of [{}, { Cookie: "__Host-mm_vendor=junk" }] as Record<string, string>[]) {
      const res = await worker.fetch(post("/api/rpc/vendor_me", {}, headers), env());
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ signedIn: false });
      expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    }
    expect(calls).toHaveLength(0);
  });

  it("still answers an ended session on vendor_me as BAD_TOKEN (401), clearing the cookie", async () => {
    answer = dbError("BAD_TOKEN", "28000", 403);
    const res = await worker.fetch(post("/api/rpc/vendor_me", {}, { Cookie: COOKIE }), env());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "BAD_TOKEN" });
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("maps BAD_TOKEN to 401 and clears the cookie", async () => {
    answer = dbError("BAD_TOKEN", "28000", 403);
    const res = await worker.fetch(post("/api/rpc/vendor_me", {}, { Cookie: COOKIE }), env());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "BAD_TOKEN" });
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("passes known errors through and hides unknown ones", async () => {
    answer = dbError("WEAK_PASSWORD", "22023");
    let res = await worker.fetch(post("/api/rpc/vendor_set_password", { p_new: "weak" }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "WEAK_PASSWORD" });
    expect(res.headers.get("set-cookie")).toBeNull();

    answer = dbError("relation secret_table does not exist", "42P01", 500);
    res = await worker.fetch(post("/api/rpc/vendor_me", {}, { Cookie: COOKIE }), env());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "SERVER" });
  });

  it("answers BAD_INPUT raised by the profile and feedback saves as 400, not a server fault", async () => {
    for (const [name, args] of [
      ["vendor_profile_save", { p_data: { seats: "5000" } }],
      ["vendor_feedback_save", { p_booking: 5, p_rating: 4, p_turnout: 5000 }],
    ] as const) {
      answer = dbError("BAD_INPUT", "P0001");
      const res = await worker.fetch(post(`/api/rpc/${name}`, args, { Cookie: COOKIE }), env());
      expect(res.status, name).toBe(400);
      expect(await res.json()).toEqual({ error: "BAD_INPUT" });
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  it("answers a function or argument the database does not have as a fault on our side, never the venue's input", async () => {
    answer = dbError("Could not find the function public.vendor_profile_save(p_data, p_new) in the schema cache", "PGRST202", 404);
    let res = await worker.fetch(post("/api/rpc/vendor_profile_save", { p_data: { seats: "40" } }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "SERVER" });
    // a request the database could not read is still the input's
    answer = dbError("invalid input", "PGRST102", 400);
    res = await worker.fetch(post("/api/rpc/vendor_profile_save", { p_data: { seats: "40" } }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "BAD_INPUT" });
  });

  it("counts sign-in tries against an IPv6 address's /64, as the website does", () => {
    expect(ipNet("203.0.113.9")).toBe("203.0.113.9");
    expect(ipNet("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(ipNet("2001:db8:1:2::1")).toBe(ipNet("2001:db8:1:2:ffff::9"));
    expect(ipNet("::ffff:203.0.113.9")).toBe("203.0.113.9");
  });

  it("never reads a database message as a code through the object's prototype", async () => {
    for (const message of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      answer = dbError(message, "P0001");
      const res = await worker.fetch(post("/api/rpc/vendor_me", {}, { Cookie: COOKIE }), env());
      expect(res.status, message).toBe(502);
      expect(await res.json()).toEqual({ error: "SERVER" });
      answer = dbJson({ error: message });
      const login = await worker.fetch(post("/api/login", { login: "a@b.co", password: "x" }), env());
      expect(login.status, message).toBe(401);
      expect(await login.json()).toEqual({ error: "BAD_LOGIN" });
    }
  });

  it("answers a sign-in the database refuses with LOCKED (answered, not raised) as 429 too", async () => {
    answer = dbJson({ error: "LOCKED" });
    const res = await worker.fetch(post("/api/login", { login: "a@b.co", password: "x" }), env());
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "LOCKED" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("saves feedback with the session from the cookie and words its refusals", async () => {
    const row = { booking_id: 5, venue_id: 3, day: "2026-09-26", rating: 4, turnout: 9, went_well: "Quick", improve: "", created_at: "x", updated_at: "x" };
    answer = dbJson(row);
    const args = { p_booking: 5, p_rating: 4, p_turnout: 9, p_went_well: "Quick", p_improve: "" };
    let res = await worker.fetch(post("/api/rpc/vendor_feedback_save", { ...args, p_uid: 1 }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(row);
    expect(calls[0].url).toBe("https://db.example.test/rest/v1/rpc/vendor_feedback_save");
    expect(calls[0].body).toEqual({ ...args, p_uid: 7, p_token: TOKEN });

    for (const [message, code] of [["NOT_CONFIRMED", "P0001"], ["TOO_EARLY", "P0001"], ["TOO_LATE", "P0001"], ["BAD_RATING", "22023"]]) {
      answer = dbError(message, code);
      res = await worker.fetch(post("/api/rpc/vendor_feedback_save", args, { Cookie: COOKIE }), env());
      expect(res.status, message).toBe(400);
      expect(await res.json()).toEqual({ error: message });
    }
    answer = dbError("NOT_FOUND", "P0002");
    res = await worker.fetch(post("/api/rpc/vendor_feedback_save", args, { Cookie: COOKIE }), env());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "NOT_FOUND" });
  });

  it("rewrites the cookie with the new token after a password change ({token}, or the bare token from an older database)", async () => {
    const fresh = "c".repeat(48);
    answer = dbJson({ token: fresh });
    const now = await worker.fetch(post("/api/rpc/vendor_set_password", { p_new: "a long quiet morning" }, { Cookie: COOKIE }), env());
    expect(now.status).toBe(200);
    expect(now.headers.get("set-cookie")).toContain(`__Host-mm_vendor=7~${fresh}`);
    calls = [];
    answer = dbJson(fresh);
    const res = await worker.fetch(post("/api/rpc/vendor_set_password", { p_new: "NewPass123", p_old: "OldPass123" }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("set-cookie")).toContain(`__Host-mm_vendor=7~${fresh}`);
    expect(calls[0].body).toEqual({ p_new: "NewPass123", p_old: "OldPass123", p_uid: 7, p_token: TOKEN });
  });

  it("answers a wrong current password (answered, not raised, by the database) as BAD_PASSWORD without a cookie", async () => {
    answer = dbJson({ error: "BAD_PASSWORD" });
    const res = await worker.fetch(post("/api/rpc/vendor_set_password", { p_new: "a long quiet morning", p_old: "nope" }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "BAD_PASSWORD" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("answers a void function (204, empty body) as null", async () => {
    answer = () => new Response(null, { status: 204 });
    const res = await worker.fetch(post("/api/rpc/vendor_profile_save", { p_data: { seats: "40" } }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(200);
    expect(await res.json()).toBeNull();
  });
});

describe("every POST", () => {
  it("refuses another origin, or none", async () => {
    let res = await worker.fetch(post("/api/login", { login: "a", password: "b" }, { Origin: "https://evil.example" }), env());
    expect(res.status).toBe(403);
    const noOrigin = new Request(`${ORIGIN}/api/rpc/vendor_me`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: COOKIE }, body: "{}" });
    res = await worker.fetch(noOrigin, env());
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("takes JSON only", async () => {
    const res = await worker.fetch(post("/api/rpc/vendor_me", "p_uid=1", { Cookie: COOKIE, "Content-Type": "application/x-www-form-urlencoded" }), env());
    expect(res.status).toBe(415);
  });

  it("refuses bodies that are not a JSON object, and big ones", async () => {
    let res = await worker.fetch(post("/api/rpc/vendor_me", "[1,2]", { Cookie: COOKIE }), env());
    expect(res.status).toBe(400);
    res = await worker.fetch(post("/api/rpc/vendor_me", "{not json", { Cookie: COOKIE }), env());
    expect(res.status).toBe(400);
    res = await worker.fetch(post("/api/rpc/vendor_request", { p_note: "x".repeat(RPC_BODY_LIMIT) }, { Cookie: COOKIE }), env());
    expect(res.status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it("refuses other methods on /api", async () => {
    const res = await worker.fetch(new Request(`${ORIGIN}/api/rpc/vendor_me`), env());
    expect(res.status).toBe(405);
  });
});

describe("headers", () => {
  it("are on pages and API answers alike", async () => {
    const page = await worker.fetch(new Request(`${ORIGIN}/`), env());
    const api = await worker.fetch(post("/api/logout", {}), env());
    for (const res of [page, api]) {
      expect(res.headers.get("content-security-policy")).toBe(CSP);
      expect(res.headers.get("strict-transport-security")).toContain("max-age=");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("referrer-policy")).toBeTruthy();
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
    }
    for (const part of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'"]) {
      expect(CSP).toContain(part);
    }
    expect(CSP).not.toContain("unsafe-inline");
    // Cloudflare Web Analytics, which Cloudflare injects on this zone: its script and its reports only.
    expect(CSP).toContain("script-src 'self' https://static.cloudflareinsights.com;");
    expect(CSP).toContain("connect-src 'self' https://cloudflareinsights.com;");
    expect(api.headers.get("cache-control")).toBe("no-store");
  });
});
