import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cf = vi.hoisted(() => ({ env: {} as Record<string, unknown>, on: true, waitUntil: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => { if (!cf.on) throw new Error("no context"); return { env: cf.env, ctx: { waitUntil: cf.waitUntil } }; } }));

const HOOK = "https://discord.test/hook";
const route = { routePath: "/api/claim/[token]", routeType: "route" };
let log: ReturnType<typeof vi.spyOn>, post: ReturnType<typeof vi.fn>;
let report: typeof import("../server-error").reportServerError;
beforeEach(async () => {
  vi.resetModules(); // the counts of what was told start empty
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 25) });
  cf.env = { DISCORD_WEBHOOK: HOOK, CF_VERSION_METADATA: { id: "v1" } }; cf.on = true;
  log = vi.spyOn(console, "error").mockImplementation(() => {});
  post = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", post);
  report = (await import("../server-error")).reportServerError;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("a server error", () => {
  it("is one line in the log: the route, the error and the deploy", () => {
    report(Object.assign(new TypeError("x is not a function"), { digest: "123" }), "POST", route);
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toEqual({ kind: "server-error", route: "/api/claim/[token]", type: "route", method: "POST", name: "TypeError", message: "x is not a function", digest: "123", version: "v1" });
  });
  it("never names a person: emails, phones, tokens and queries are taken out", () => {
    report(new Error(`no row for sara@example.com +966 55 123 4567 at /x?code=99 ${"a1".repeat(20)}`), "GET", route);
    expect(JSON.parse(String(log.mock.calls[0][0])).message).toBe("no row for [email] [number] at /x?... [token]");
  });
  it("is told once in ten minutes, and three messages a minute at most", () => {
    report(new Error("a"), "GET", route); report(new Error("a"), "GET", route);
    expect(post).toHaveBeenCalledTimes(1);
    expect(String(post.mock.calls[0][0])).toBe(HOOK);
    for (const m of ["b", "c", "d"]) report(new Error(m), "GET", route);
    expect(post).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(600_000);
    report(new Error("a"), "GET", route);
    expect(post).toHaveBeenCalledTimes(4);
    expect(cf.waitUntil).toHaveBeenCalledTimes(4);
  });
  it("only logs with no webhook set, off the Worker, and for a thrown value that is no Error", () => {
    cf.env = {}; report(new Error("a"), "GET", route);
    cf.on = false; report("just words", "GET", route); report(null, "GET", route);
    expect(log).toHaveBeenCalledTimes(3);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("a portal's error", () => {
  it("is named by its API's function, a calendar file's or a page's by their kind, and waits for the message", async () => {
    const { tellPortalError } = await import("../server-error-core");
    const at = async (path: string) => {
      await tellPortalError("Vendor portal", new Error("x"), new Request(`https://portal.test${path}`, { method: "POST" }), {});
      return JSON.parse(String(log.mock.calls.at(-1)![0])).route;
    };
    expect(await at("/api/rpc/vendor_me?code=99")).toBe("/api/rpc/vendor_me");
    expect(await at("/api/csp-report")).toBe("/api/csp-report");
    expect(await at("/cal/4512.ics?name=Sara")).toBe("/cal/[id].ics");
    for (const path of ["/", "/app-9f3a.js", "/sara", `/api/claim/${"a1".repeat(24)}`]) expect(await at(path), path).toBe("/[file]");
    expect(post).not.toHaveBeenCalled();
    let sent = false;
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve().then(() => { sent = true; return new Response(null, { status: 204 }); })));
    await tellPortalError("Vendor portal", new Error("x"), new Request("https://portal.test/"), { DISCORD_WEBHOOK: HOOK });
    expect(sent).toBe(true);
  });
});
