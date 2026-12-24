import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/account/handoff/route";
import { GET as START } from "../../app/api/account/handoff/start/route";
import { sessionProfile } from "../handoff";

// The booking app hands a signed-in rider back with a one-time code (api/account/handoff). A code is
// anyone's to pass on, so it never replaces another account signed in here without asking.
const CODE = "ab".repeat(24);
const OTHER = "zz9y8x7w6v5u4t3s2r1q"; // the token of an account already signed in here
const TOK = "tk1a2b3c4d5e6f7g8h9i"; // the token the code is redeemed for
const call = (q: string, cookie?: string) => GET(new Request(`https://micromobility.sa/api/account/handoff${q}`, { headers: cookie ? { cookie } : {} }));
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const redeem = (rows: unknown, status = 200) => vi.fn(async () => answer(rows, status));
// the database: the code redeemed for c1, and the profile of whoever is signed in here
const db = (profile: () => Response) => vi.fn(async (url: string) =>
  url.endsWith("/rpc/customer_handoff_redeem") ? answer([{ id: "c1", name: "Spec", session_token: TOK }]) : url.endsWith("/rpc/customer_profile") ? profile() : answer([]));
const cookiesOf = (res: Response) => res.headers.getSetCookie();
const choose = (choice: string, cookie: string, origin = "https://micromobility.sa") =>
  POST(new Request("https://micromobility.sa/api/account/handoff", { method: "POST", headers: { origin, cookie, "content-type": "application/x-www-form-urlencoded" }, body: `do=${choice}` }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("api/account/handoff", () => {
  it("trades a good code for the session cookie and lands on the account, which says whom it signed in", async () => {
    const f = redeem([{ id: "c1", name: "Spec", session_token: TOK }]);
    vi.stubGlobal("fetch", f);
    const res = await call(`?code=${CODE}`, "mm_ho_go=1");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://micromobility.sa/account?handoff=done");
    const set = cookiesOf(res);
    expect(set[0]).toMatch(/^mm_acct=c1~tk1a2b3c4d5e6f7g8h9i; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
    expect(set[1]).toBe("mm_acct_next=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax");
    expect(set[2]).toBe("mm_ho_go=; Path=/api/account/handoff; Max-Age=0; Secure; SameSite=Lax"); // the note is spent
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://example.supabase.co/rest/v1/rpc/customer_handoff_redeem");
    expect(JSON.parse(String(init.body))).toEqual({ p_code: CODE });
  });
  it("a used, unknown or late code lands on the sign-in, saying so", async () => {
    vi.stubGlobal("fetch", redeem([]));
    const res = await call(`?code=${CODE}`);
    expect(res.headers.get("location")).toBe("https://micromobility.sa/account?handoff=expired");
    expect(res.headers.get("set-cookie")).toBeNull();
  });
  it("a malformed code never reaches the database", async () => {
    const f = redeem([]);
    vi.stubGlobal("fetch", f);
    expect((await call("?code=nope")).headers.get("location")).toBe("https://micromobility.sa/account");
    expect(f).not.toHaveBeenCalled();
  });

  it("never replaces another account signed in here: the session handed over waits, and the account page asks", async () => {
    const f = db(() => answer([{ name: "Someone Else", email: "else@example.com" }]));
    vi.stubGlobal("fetch", f);
    const res = await call(`?code=${CODE}`, `mm_acct=c2~${OTHER}`);
    expect(res.headers.get("location")).toBe("https://micromobility.sa/account");
    expect(cookiesOf(res)).toEqual([`mm_acct_next=c1~${TOK}; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Lax`]);
    const asked = f.mock.calls.find((c) => String(c[0]).endsWith("/rpc/customer_profile")) as unknown as [string, RequestInit];
    expect(JSON.parse(String(asked[1].body))).toEqual({ p_id: "c2", p_token: OTHER });
    // no answer about the account signed in here is not a reason to replace it either
    vi.stubGlobal("fetch", db(() => answer({ message: "down" }, 503)));
    expect(cookiesOf(await call(`?code=${CODE}`, `mm_acct=c2~${OTHER}`))[0]).toMatch(/^mm_acct_next=c1~tk1a2b3c4d5e6f7g8h9i;/);
  });
  it("signs in at once over the same account, or over a session the database no longer accepts", async () => {
    const f = db(() => answer([{ name: "Spec" }]));
    vi.stubGlobal("fetch", f);
    const same = await call(`?code=${CODE}`, `mm_acct=c1~${OTHER}`);
    expect(cookiesOf(same)[0]).toMatch(/^mm_acct=c1~tk1a2b3c4d5e6f7g8h9i;/);
    expect(f.mock.calls.some((c) => String(c[0]).endsWith("/rpc/customer_profile"))).toBe(false);
    vi.stubGlobal("fetch", db(() => answer([])));
    const dead = await call(`?code=${CODE}`, `mm_acct=c2~${OTHER}; mm_ho_go=1`);
    expect(dead.headers.get("location")).toBe("https://micromobility.sa/account?handoff=done");
    expect(cookiesOf(dead)[0]).toMatch(/^mm_acct=c1~tk1a2b3c4d5e6f7g8h9i;/);
  });

  it("never signs a browser in on a hand-back it did not ask for: signed out, the session waits and the account page asks", async () => {
    vi.stubGlobal("fetch", redeem([{ id: "c1", name: "Spec", session_token: TOK }]));
    const res = await call(`?code=${CODE}`);
    expect(res.headers.get("location")).toBe("https://micromobility.sa/account");
    expect(cookiesOf(res)).toEqual([`mm_acct_next=c1~${TOK}; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Lax`]);
    // over a session the database no longer accepts, the same
    vi.stubGlobal("fetch", db(() => answer([])));
    const dead = await call(`?code=${CODE}`, `mm_acct=c2~${OTHER}`);
    expect(dead.headers.get("location")).toBe("https://micromobility.sa/account");
    expect(cookiesOf(dead)).toEqual([`mm_acct_next=c1~${TOK}; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Lax`]);
    // the rider's yes signs in with it, from this site's own page
    const yes = await choose("switch", `mm_acct_next=c1~${TOK}`);
    expect(yes.headers.get("location")).toBe("https://micromobility.sa/account?handoff=done");
    expect(cookiesOf(yes)[0]).toMatch(/^mm_acct=c1~tk1a2b3c4d5e6f7g8h9i;/);
  });

  it("signs in at once only on the hand-back carrying this browser's own nonce; a code with none or another is asked about", async () => {
    const N = "0123456789abcdef".repeat(2), M = "fedcba9876543210".repeat(2);
    const parked = [`mm_acct_next=c1~${TOK}; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Lax`, "mm_ho_go=; Path=/api/account/handoff; Max-Age=0; Secure; SameSite=Lax"];
    vi.stubGlobal("fetch", redeem([{ id: "c1", name: "Spec", session_token: TOK }]));
    const own = await call(`?code=${CODE}&hn=${N}`, `mm_ho_go=${N}`);
    expect(own.headers.get("location")).toBe("https://micromobility.sa/account?handoff=done");
    expect(cookiesOf(own)[0]).toMatch(/^mm_acct=c1~tk1a2b3c4d5e6f7g8h9i;/);
    expect(cookiesOf(own)).toContain("mm_ho_go=; Path=/api/account/handoff; Max-Age=0; Secure; SameSite=Lax");
    // someone else's code passed on as a link while this browser waits for its own: no nonce, or not this one
    for (const q of [`?code=${CODE}`, `?code=${CODE}&hn=${M}`]) {
      const res = await call(q, `mm_ho_go=${N}`);
      expect(res.headers.get("location"), q).toBe("https://micromobility.sa/account");
      expect(cookiesOf(res), q).toEqual(parked);
    }
    // a nonce with no note of it here, even beside an Ask note
    const lone = await call(`?code=${CODE}&hn=${N}`, "mm_ask_back=%2Fask");
    expect(lone.headers.get("location")).toBe("https://micromobility.sa/account");
    expect(cookiesOf(lone)[0]).toMatch(/^mm_acct_next=/);
  });
  it("start: notes a fresh nonce in an HttpOnly cookie and sends it in the booking-app link; any other address goes nowhere", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer([])));
    const app = "https://experiences.micromobility.sa/?handoff=site&lang=ar";
    const res = await START(new Request(`https://micromobility.sa/api/account/handoff/start?to=${encodeURIComponent(app)}`));
    expect(res.status).toBe(303);
    const to = new URL(res.headers.get("location") ?? "");
    expect([to.host, to.searchParams.get("handoff"), to.searchParams.get("lang")]).toEqual(["experiences.micromobility.sa", "site", "ar"]);
    const n = to.searchParams.get("hn") ?? "";
    expect(n).toMatch(/^[0-9a-f]{32}$/);
    expect(cookiesOf(res)).toEqual([`mm_ho_go=${n}; Path=/api/account/handoff; Max-Age=1800; HttpOnly; Secure; SameSite=Lax`]);
    const again = new URL((await START(new Request(`https://micromobility.sa/api/account/handoff/start?to=${encodeURIComponent(app)}`))).headers.get("location") ?? "");
    expect(again.searchParams.get("hn")).not.toBe(n);
    for (const bad of ["https://evil.example/?handoff=site", "http://experiences.micromobility.sa/?handoff=site", "https://experiences.micromobility.sa/?tab=bookings", "nope"]) {
      const r = await START(new Request(`https://micromobility.sa/api/account/handoff/start?to=${encodeURIComponent(bad)}`));
      expect(r.headers.get("location"), bad).toBe("https://micromobility.sa/account");
      expect(cookiesOf(r), bad).toEqual([]);
    }
  });

  it("lands a rider who left an Ask page to create an account back on that page, and spends the note", async () => {
    vi.stubGlobal("fetch", redeem([{ id: "c1", name: "Spec", session_token: TOK }]));
    const res = await call(`?code=${CODE}`, "NEXT_LOCALE=ar; mm_ask_back=%2Fask%2Ffarm-ideas");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://micromobility.sa/ask/farm-ideas?handoff=done");
    const set = cookiesOf(res);
    expect(set[0]).toMatch(/^mm_acct=c1~tk1a2b3c4d5e6f7g8h9i; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
    expect(set).toContain("mm_ask_back=; Path=/api/account/handoff; Max-Age=0; Secure; SameSite=Lax");
    // the list itself too
    expect((await call(`?code=${CODE}`, "mm_ask_back=%2Fask")).headers.get("location")).toBe("https://micromobility.sa/ask?handoff=done");
  });
  it("never lands anywhere but an Ask page on the note's word: a made-up address goes to the account as before", async () => {
    vi.stubGlobal("fetch", redeem([{ id: "c1", name: "Spec", session_token: TOK }]));
    for (const note of ["https%3A%2F%2Fevil.example%2Fask", "%2F%2Fevil.example", "%2Faccount%2Fbadges", "%2Fask%2F..%2Fapi", "%2Fask%2Ffarm-ideas%3Fk%3D1", "%2Fask%2Ffarm-ideas%2Fscreen", "%E0%A4%A"]) {
      const res = await call(`?code=${CODE}`, `mm_ask_back=${note}`);
      expect(res.headers.get("location"), note).toBe("https://micromobility.sa/account?handoff=done");
      expect(cookiesOf(res), note).toContain("mm_ask_back=; Path=/api/account/handoff; Max-Age=0; Secure; SameSite=Lax");
    }
  });
  it("still asks first when another account is signed in here, and still says a late code is late - the note spent either way", async () => {
    vi.stubGlobal("fetch", db(() => answer([{ name: "Someone Else", email: "else@example.com" }])));
    const other = await call(`?code=${CODE}`, `mm_acct=c2~${OTHER}; mm_ask_back=%2Fask%2Ffarm-ideas`);
    expect(other.headers.get("location")).toBe("https://micromobility.sa/account");
    expect(cookiesOf(other)).toEqual([`mm_acct_next=c1~${TOK}; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Lax`, "mm_ask_back=; Path=/api/account/handoff; Max-Age=0; Secure; SameSite=Lax"]);
    vi.stubGlobal("fetch", redeem([]));
    const late = await call(`?code=${CODE}`, "mm_ask_back=%2Fask%2Ffarm-ideas");
    expect(late.headers.get("location")).toBe("https://micromobility.sa/account?handoff=expired");
    expect(cookiesOf(late)).toEqual(["mm_ask_back=; Path=/api/account/handoff; Max-Age=0; Secure; SameSite=Lax"]);
  });

  it("switches to the account handed over only when the rider says so, from this site's own page", async () => {
    const both = `mm_acct=c2~${OTHER}; mm_acct_next=c1~${TOK}`;
    const sw = await choose("switch", both);
    expect(sw.status).toBe(303);
    expect(sw.headers.get("location")).toBe("https://micromobility.sa/account?handoff=done");
    expect(cookiesOf(sw)).toEqual([
      expect.stringMatching(/^mm_acct=c1~tk1a2b3c4d5e6f7g8h9i; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/),
      "mm_acct_next=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax",
    ]);
    const stay = await choose("stay", both);
    expect(stay.headers.get("location")).toBe("https://micromobility.sa/account");
    expect(cookiesOf(stay)).toEqual(["mm_acct_next=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"]);
    // nothing kept aside: nothing to switch to
    expect(cookiesOf(await choose("switch", `mm_acct=c2~${OTHER}`))).toEqual(["mm_acct_next=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"]);
    // another site's form changes nothing
    const evil = await choose("switch", both, "https://evil.example");
    expect(evil.status).toBe(403);
    expect(cookiesOf(evil)).toEqual([]);
  });
});

describe("sessionProfile", () => {
  it("counts only a database answer as signed out: a 429 or a 403 is no answer, so no account is replaced unasked", async () => {
    const s = { id: "c2", token: OTHER };
    vi.stubGlobal("fetch", vi.fn(async () => answer([])));
    expect(await sessionProfile(s)).toBe("none"); // a refused session: 200, no rows
    vi.stubGlobal("fetch", vi.fn(async () => answer([{ name: "Someone Else", email: "else@example.com" }])));
    expect(await sessionProfile(s)).toEqual({ name: "Someone Else", email: "else@example.com", phone: "" });
    for (const status of [429, 403, 408, 503]) {
      vi.stubGlobal("fetch", vi.fn(async () => answer({ message: "no" }, status)));
      expect(await sessionProfile(s)).toBeNull();
    }
  });
});
