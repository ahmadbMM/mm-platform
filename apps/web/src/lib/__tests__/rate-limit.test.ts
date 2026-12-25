import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withinLimit } from "../rate-limit";
import { withinTries } from "../sign-in-guard";
import { POST as logError } from "../../app/api/log-error/route";
import { POST as book } from "../../app/api/booking/route";
import { POST as bookingProfile } from "../../app/api/booking/profile/route";
import { GET as liveMap } from "../../app/api/live/route";
import { POST as rateSave } from "../../app/api/account/rate/route";
import { GET as waiverDue, POST as waiverSave } from "../../app/api/account/pending-waiver/route";
import { GET as shareDue, POST as shareSave } from "../../app/api/account/pending-share/route";
import { GET as sportDue, POST as sportSave } from "../../app/api/account/sport/route";
import { GET as shirtHeld, POST as shirtSave } from "../../app/api/account/shirt/route";
import { POST as accountProfile } from "../../app/api/account/profile/route";
import { GET as askRead } from "../../app/api/ask/[slug]/route";
import { POST as askSend } from "../../app/api/ask/send/route";

// The page-error reports and the signed-in pop-ups' checks (lib/rate-limit.ts): 30 of each a minute
// per connection, through Cloudflare's limiter. Outside a Worker there is none, and nothing is held.
const req = (ip = "203.0.113.9") => new Request("https://micromobility.sa/api/log-error", { method: "POST", headers: { "cf-connecting-ip": ip } });
// The Worker's limiters by their names in wrangler.jsonc (null: outside a Worker, where there are none), and one that
// answers the same to every key.
const worker = vi.hoisted(() => ({ env: null as Record<string, unknown> | null }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => { if (!worker.env) throw new Error("not in a Worker"); return { env: worker.env }; } }));
const counts = (success: boolean) => ({ limit: vi.fn(async (o: { key: string }) => ({ success: success && o.key !== "" })) });
const keysOf = (l: ReturnType<typeof counts>) => l.limit.mock.calls.map((c) => c[0].key);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); worker.env = null; });

describe("withinLimit", () => {
  it("counts each kind of request per connection, and holds it once the limiter says so", async () => {
    const limit = vi.fn(async ({ key }: { key: string }) => ({ success: !key.startsWith("log-error") }));
    expect(await withinLimit(req(), "log-error", () => ({ limit }))).toBe(false);
    expect(await withinLimit(req(), "account-check", () => ({ limit }))).toBe(true);
    expect(limit.mock.calls.map((c) => c[0].key)).toEqual(["log-error:203.0.113.9", "account-check:203.0.113.9"]);
  });
  it("counts an IPv6 connection by its /64: a new address in it for each request is the same visitor", async () => {
    const limit = vi.fn(async ({ key }: { key: string }) => ({ success: key !== "" }));
    await withinLimit(req("2001:db8:aa:bb::1"), "claim", () => ({ limit }));
    await withinLimit(req("2001:db8:aa:bb:9f3:2c:7:e1"), "claim", () => ({ limit }));
    expect(limit.mock.calls.map((c) => c[0].key)).toEqual(["claim:2001:db8:aa:bb::/64", "claim:2001:db8:aa:bb::/64"]);
  });
  it("counts an Ask request by its account: a room answering from one Wi-Fi does not share thirty requests a minute", async () => {
    const limit = vi.fn(async ({ key }: { key: string }) => ({ success: key !== "" }));
    await withinLimit(req(), "ask", () => ({ limit }), "c1");
    await withinLimit(req(), "ask", () => ({ limit }), "c2");
    await withinLimit(req(), "ask", () => ({ limit })); // signed out: the connection's own count
    await withinLimit(req("2001:db8:aa:bb::1"), "ask", () => ({ limit }), "c1");
    expect(limit.mock.calls.map((c) => c[0].key)).toEqual(["ask:203.0.113.9:c1", "ask:203.0.113.9:c2", "ask:203.0.113.9", "ask:2001:db8:aa:bb::/64:c1"]);
  });
  it("counts a signed-in account's checks by its account, under a wider ceiling for the whole connection", async () => {
    const limit = vi.fn(async ({ key }: { key: string }) => ({ success: key !== "" }));
    const wide = vi.fn(async ({ key }: { key: string }) => ({ success: key !== "" }));
    await withinLimit(req(), "account-check", () => ({ limit }), "c1", () => ({ limit: wide }));
    await withinLimit(req(), "account-check", () => ({ limit }), "c2", () => ({ limit: wide }));
    expect(limit.mock.calls.map((c) => c[0].key)).toEqual(["account-check:203.0.113.9:c1", "account-check:203.0.113.9:c2"]);
    expect(wide.mock.calls.map((c) => c[0].key)).toEqual(["account-check:203.0.113.9", "account-check:203.0.113.9"]);
    // a script making up a new account id for each request is held by the connection's ceiling
    const full = vi.fn(async () => ({ success: false }));
    expect(await withinLimit(req(), "account-check", () => ({ limit }), "c3", () => ({ limit: full }))).toBe(false);
    // the Ask pages' accounts are under the ceiling too, counted on its own: the id is the cookie's, unchecked
    const askWide = vi.fn(async () => ({ success: false }));
    expect(await withinLimit(req(), "ask", () => ({ limit }), "made-up", () => ({ limit: askWide }))).toBe(false);
    expect(askWide.mock.calls.map((c) => (c as unknown as [{ key: string }])[0].key)).toEqual(["ask:203.0.113.9"]);
    // an Ask page read with no account counts on the Ask ceiling alone: a room of signed-out phones on one Wi-Fi
    const thirty = vi.fn(async () => ({ success: false })), room = vi.fn(async ({ key }: { key: string }) => ({ success: key !== "" }));
    expect(await withinLimit(req(), "ask", () => ({ limit: thirty }), "", () => ({ limit: room }))).toBe(true);
    expect(room.mock.calls.map((c) => c[0].key)).toEqual(["ask:203.0.113.9"]);
    expect(thirty).not.toHaveBeenCalled();
    expect(await withinLimit(req(), "ask", () => ({ limit }), "", () => ({ limit: full }))).toBe(false);
    // no ceiling set up: the thirty stay
    expect(await withinLimit(req(), "ask", () => ({ limit: thirty }), "", () => undefined)).toBe(false);
    const unused = vi.fn(async () => ({ success: false }));
    // a claim is counted by the connection alone
    expect(await withinLimit(req(), "claim", () => ({ limit }), "c1", () => ({ limit: unused }))).toBe(true);
    expect(unused).not.toHaveBeenCalled();
    // a ceiling that fails holds nobody
    expect(await withinLimit(req(), "account-check", () => ({ limit }), "c4", () => ({ limit: async () => { throw new Error("down"); } }))).toBe(true);
  });
  it("counts the pay and store routes by the account, and a payment's return by the payment, under the connection's ceiling", async () => {
    const limit = vi.fn(async ({ key }: { key: string }) => ({ success: key !== "" }));
    const wide = vi.fn(async ({ key }: { key: string }) => ({ success: key !== "" }));
    await withinLimit(req(), "pay", () => ({ limit }), "c1", () => ({ limit: wide }));
    await withinLimit(req(), "pay", () => ({ limit }), "0f8fad5b-d9cb-469f-a165-70867728950e", () => ({ limit: wide }));
    await withinLimit(req(), "pay", () => ({ limit }), "", () => ({ limit: wide })); // a guest: the connection's own thirty
    expect(limit.mock.calls.map((c) => c[0].key)).toEqual(["pay:203.0.113.9:c1", "pay:203.0.113.9:0f8fad5b-d9cb-469f-a165-70867728950e", "pay:203.0.113.9"]);
    expect(wide.mock.calls.map((c) => c[0].key)).toEqual(["pay:203.0.113.9", "pay:203.0.113.9"]);
  });
  it("counts a booking, a rider's saves and the live map apart from the pages' own checks, each under the connection's ceiling", async () => {
    // the pop-ups' checks have used up the account's thirty: what the rider presses still goes through
    const limit = vi.fn(async ({ key }: { key: string }) => ({ success: !key.startsWith("account-check:") }));
    const wide = counts(true);
    expect(await withinLimit(req(), "account-check", () => ({ limit }), "c1", () => wide)).toBe(false);
    for (const kind of ["account-save", "booking", "live"] as const) expect(await withinLimit(req(), kind, () => ({ limit }), "c1", () => wide), kind).toBe(true);
    expect(limit.mock.calls.map((c) => c[0].key)).toEqual(["account-check:203.0.113.9:c1", "account-save:203.0.113.9:c1", "booking:203.0.113.9:c1", "live:203.0.113.9:c1"]);
    expect(keysOf(wide)).toEqual(["account-check:203.0.113.9", "account-save:203.0.113.9", "booking:203.0.113.9", "live:203.0.113.9"]);
    // a script making up a new account id for each request is held whichever it asks for
    for (const kind of ["account-save", "booking", "live"] as const) expect(await withinLimit(req(), kind, () => counts(true), "made-up", () => counts(false)), kind).toBe(false);
  });
  it("gives the Ask pages a ceiling of their own, which a room on one Wi-Fi does not reach", async () => {
    const wide = counts(false), ask = counts(true);
    worker.env = { API_LIMIT: counts(true), API_WIDE_LIMIT: wide, ASK_WIDE_LIMIT: ask };
    expect(await withinLimit(req(), "ask", undefined, "c1")).toBe(true); // six hundred a minute would have held it
    expect(keysOf(ask)).toEqual(["ask:203.0.113.9"]);
    expect(wide.limit).not.toHaveBeenCalled();
    for (const kind of ["account-check", "account-save", "booking", "live"] as const) expect(await withinLimit(req(), kind, undefined, "c1"), kind).toBe(false);
    expect(ask.limit).toHaveBeenCalledTimes(1);
    // made-up account ids are still held there
    worker.env = { API_LIMIT: counts(true), API_WIDE_LIMIT: counts(true), ASK_WIDE_LIMIT: counts(false) };
    expect(await withinLimit(req(), "ask", undefined, "made-up")).toBe(false);
    // a Worker without the ceiling holds nobody by it
    worker.env = { API_LIMIT: counts(true) };
    for (const kind of ["ask", "booking"] as const) expect(await withinLimit(req(), kind, undefined, "c1"), kind).toBe(true);
  });
  it("lets everything through with no limiter, no address, or a limiter that fails", async () => {
    expect(await withinLimit(req(), "log-error")).toBe(true);
    const limit = vi.fn(async () => ({ success: false }));
    expect(await withinLimit(req(""), "log-error", () => ({ limit }))).toBe(true);
    expect(limit).not.toHaveBeenCalled();
    expect(await withinLimit(req(), "log-error", () => ({ limit: async () => { throw new Error("down"); } }))).toBe(true);
  });
});

// Which count each route spends: past it the answer is 429, and nothing is read or written.
describe("the routes' counts", () => {
  const headers = { origin: "https://micromobility.sa", cookie: "mm_acct=c1~tk1a2b3c4d5e6f7g8h9i", "content-type": "application/json", "cf-connecting-ip": "203.0.113.9" };
  const get = (path: string) => new Request(`https://micromobility.sa${path}`, { headers });
  const post = (path: string) => new Request(`https://micromobility.sa${path}`, { method: "POST", headers, body: "{}" });
  const ROUTES: Record<string, (() => Promise<Response>)[]> = {
    booking: [() => book(post("/api/booking"))],
    "account-save": [
      () => rateSave(post("/api/account/rate")), () => waiverSave(post("/api/account/pending-waiver")), () => shareSave(post("/api/account/pending-share")),
      () => sportSave(post("/api/account/sport")), () => shirtSave(post("/api/account/shirt")), () => bookingProfile(post("/api/booking/profile")),
      () => accountProfile(post("/api/account/profile")), // meteredSession (lib/account-route.ts), as every My Account form that writes
    ],
    live: [() => liveMap(get("/api/live?session=2026-12-26"))],
    // what a page asks by itself
    "account-check": [() => waiverDue(get("/api/account/pending-waiver")), () => shareDue(get("/api/account/pending-share")), () => sportDue(get("/api/account/sport")), () => shirtHeld(get("/api/account/shirt"))],
    ask: [() => askRead(get("/api/ask/farm-quiz"), { params: Promise.resolve({ slug: "farm-quiz" }) }), () => askSend(post("/api/ask/send"))],
  };
  for (const [kind, calls] of Object.entries(ROUTES))
    it(`"${kind}"`, async () => {
      const net = vi.fn();
      vi.stubGlobal("fetch", net);
      for (const [i, call] of calls.entries()) {
        const own = counts(false), wide = counts(true);
        worker.env = { API_LIMIT: own, API_WIDE_LIMIT: wide, ASK_WIDE_LIMIT: wide };
        expect((await call()).status, `${kind} ${i}`).toBe(429);
        expect(keysOf(own), `${kind} ${i}`).toEqual([`${kind}:203.0.113.9:c1`]);
        expect(keysOf(wide), `${kind} ${i}`).toEqual([`${kind}:203.0.113.9`]);
      }
      expect(net).not.toHaveBeenCalled();
    });
});

// Bindings are not inherited in wrangler.jsonc, and two that shared a namespace would share their counts.
describe("the limiters in wrangler.jsonc", () => {
  type Block = { ratelimits: { name: string; namespace_id: string; simple: { limit: number; period: number } }[] };
  const conf = JSON.parse(readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, "")) as Block & { env: { production: Block; staging: Block } };
  const blocks = [conf, conf.env.production, conf.env.staging];
  it("are the same in the preview, production and staging", () => {
    for (const b of blocks)
      expect(Object.fromEntries(b.ratelimits.map((l) => [l.name, `${l.simple.limit} in ${l.simple.period} s`]))).toEqual({
        LOGIN_LIMIT: "10 in 60 s", LOGIN_WIDE_LIMIT: "60 in 60 s", API_LIMIT: "30 in 60 s", API_WIDE_LIMIT: "600 in 60 s", ASK_WIDE_LIMIT: "6000 in 60 s",
      });
  });
  it("each count on their own", () => {
    const ids = blocks.flatMap((b) => b.ratelimits.map((l) => l.namespace_id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("the sign-in's tries", () => {
  it("are ten a minute for a connection, and sixty once the database can tell visitors apart (MM_SITE_KEY)", async () => {
    const ten = counts(false), sixty = counts(true);
    worker.env = { LOGIN_LIMIT: ten, LOGIN_WIDE_LIMIT: sixty };
    expect(await withinTries(req())).toBe(false);
    expect(keysOf(sixty)).toEqual([]);
    worker.env = { LOGIN_LIMIT: ten, LOGIN_WIDE_LIMIT: sixty, MM_SITE_KEY: "k" };
    expect(await withinTries(req())).toBe(true);
    expect([keysOf(ten), keysOf(sixty)]).toEqual([["sign-in:203.0.113.9"], ["sign-in:203.0.113.9"]]);
    worker.env = { LOGIN_LIMIT: ten, MM_SITE_KEY: "k" }; // no wider count set up: the ten stay
    expect(await withinTries(req())).toBe(false);
  });
});

describe("api/log-error", () => {
  const send = (body: unknown, origin = "https://micromobility.sa") =>
    logError(new Request("https://micromobility.sa/api/log-error", { method: "POST", headers: { origin, "content-type": "text/plain" }, body: JSON.stringify(body) }));
  it("logs the page's path without its query or fragment", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await send({ digest: "d1", message: "boom", path: "/account?handoff=done&code=abc#x" })).status).toBe(204);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ kind: "page-error", digest: "d1", message: "boom", path: "/account" });
  });
  it("answers 400, never a 500, to a body that is not a report", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const body of [null, 42, ["x"]]) expect((await send(body)).status).toBe(400);
    expect(log).not.toHaveBeenCalled();
  });
  it("takes reports from this site's own pages only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await send({ message: "x" }, "https://evil.example")).status).toBe(403);
    expect(log).not.toHaveBeenCalled();
  });
});
