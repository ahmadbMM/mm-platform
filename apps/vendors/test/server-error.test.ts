import { afterEach, describe, expect, it, vi } from "vitest";
import { handle, type Env } from "../src/worker/app";
import { COOKIE, encodeSession } from "../src/worker/session";

// What goes wrong on our side is told as the website tells its own (apps/web/src/lib/server-error-core.ts).
const ORIGIN = "https://vendors.example.test";
const env = (extra: Partial<Env> = {}): Env => ({
  SUPABASE_URL: "https://db.example.test",
  SUPABASE_ANON_KEY: "anon-key",
  CF_VERSION_METADATA: { id: "v1" },
  ASSETS: { fetch: async () => { throw new TypeError("no file for sara@example.com"); } },
  ...extra,
});
const lines = (calls: unknown[][]) => calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("an error the Worker throws", () => {
  it("is one line in its log, with no address and nothing of a person, and is thrown on", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const post = vi.fn();
    vi.stubGlobal("fetch", post);
    await expect(handle(new Request(`${ORIGIN}/sara-9f3a`), env())).rejects.toThrow("no file");
    expect(lines(log.mock.calls)).toEqual([{ kind: "server-error", route: "/[file]", type: "route", method: "GET", name: "TypeError", message: "no file for [email]", digest: "", version: "v1" }]);
    expect(post).not.toHaveBeenCalled(); // no webhook is set
  });

  it("is told in Discord once the webhook is set, the same error once", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const told: { url: string; content: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      told.push({ url, content: (JSON.parse(String(init.body)) as { content: string }).content });
      return new Response(null, { status: 204 });
    }));
    const hooked = env({ DISCORD_WEBHOOK: "https://discord.test/hook" });
    for (let i = 0; i < 2; i++) await expect(handle(new Request(`${ORIGIN}/`), hooked)).rejects.toThrow("no file");
    expect(told).toHaveLength(1);
    expect(told[0].url).toBe("https://discord.test/hook");
    expect(told[0].content).toContain("**Vendor portal server error**");
    expect(told[0].content).toContain("TypeError: no file for [email]");
  });
});

describe("a database call", () => {
  const me = () => handle(new Request(`${ORIGIN}/api/rpc/vendor_me`, {
    method: "POST",
    headers: { Origin: ORIGIN, "Content-Type": "application/json", Cookie: `${COOKIE}=${encodeSession({ id: 7, token: "a".repeat(48) })}` },
    body: "{}",
  }), env({ DISCORD_WEBHOOK: "https://discord.test/hook" }));

  it("that fails on our side is one line in the log, and no message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = vi.fn(async () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); });
    vi.stubGlobal("fetch", down);
    expect((await me()).status).toBe(502);
    const broken = vi.fn(async () => new Response(JSON.stringify({ code: "42883", message: "function vendor_me(integer, text) does not exist" }), { status: 404 }));
    vi.stubGlobal("fetch", broken);
    expect((await me()).status).toBe(502);
    expect(lines(log.mock.calls)).toEqual([
      { kind: "db-error", fn: "vendor_me", status: 0, code: "TimeoutError", message: "The operation was aborted due to timeout" },
      { kind: "db-error", fn: "vendor_me", status: 404, code: "42883", message: "function vendor_me(integer, text) does not exist" },
    ]);
    expect(down).toHaveBeenCalledTimes(1); // the database's own call and nothing else
    expect(broken).toHaveBeenCalledTimes(1);
  });

  it("the database refuses on purpose is no error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: "P0001", message: "BAD_TOKEN" }), { status: 400 })));
    expect((await me()).status).toBe(401);
    expect(log).not.toHaveBeenCalled();
  });
});
