import { afterEach, describe, expect, it, vi } from "vitest";
import { handle, type Env } from "../src/worker/app";
import { COOKIE, encodeSession } from "../src/worker/session";

// What goes wrong on our side is told as the website tells its own (apps/web/src/lib/server-error-core.ts).
const ORIGIN = "https://volunteer.example.test";
const HOOK = "https://discord.test/hook";
const env: Env = { SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "anon", CF_VERSION_METADATA: { id: "v1" }, DISCORD_WEBHOOK: HOOK };
const signedIn = { cookie: `${COOKIE}=${encodeSession({ id: "c123", token: "tokentokentokentoken" })}` };
const lines = (calls: unknown[][]) => calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>);

/** What was told in Discord. */
let told: string[] = [];
/** The database answering this, or not at all. */
function db(answer: () => Response) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    if (url !== HOOK) return answer();
    told.push((JSON.parse(String(init.body)) as { content: string }).content);
    return new Response(null, { status: 204 });
  }));
}
const says = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });
afterEach(() => { told = []; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("an error the Worker throws is one line in its log and one message, named by the kind of address, and is thrown on", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  db(says({ mine: [null] })); // an answer the code did not expect
  for (let i = 0; i < 2; i++) {
    await expect(handle(new Request(`${ORIGIN}/cal/2026-12-26-rm.ics`, { headers: signedIn }), env)).rejects.toThrow(TypeError);
  }
  const said = lines(log.mock.calls);
  expect(said).toHaveLength(2);
  expect(said[0]).toMatchObject({ kind: "server-error", route: "/cal/[id].ics", method: "GET", name: "TypeError", version: "v1" });
  expect(told).toHaveLength(1); // the same error once
  expect(told[0]).toContain("**Volunteer portal server error**");
  expect(told[0]).toContain("GET /cal/[id].ics");
});

describe("a database call", () => {
  const find = () => handle(new Request(`${ORIGIN}/api/rpc/volunteer_find`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...signedIn },
    body: "{}",
  }), env);

  it("that fails on our side is one line in the log, whether it is worth another try or not, and no message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db(says({ code: "57014", message: "canceling statement due to statement timeout" }, 500));
    expect(await (await find()).json()).toEqual({ error: "SERVER" });
    db(says({ code: "42501", message: "permission denied for table bookings" }, 403));
    expect(await (await find()).json()).toEqual({ error: "REFUSED" });
    db(() => { throw new TypeError("fetch failed"); });
    expect(await (await find()).json()).toEqual({ error: "UNREACHABLE" });
    expect(lines(log.mock.calls)).toEqual([
      { kind: "db-error", fn: "volunteer_find", status: 500, code: "57014", message: "canceling statement due to statement timeout" },
      { kind: "db-error", fn: "volunteer_find", status: 403, code: "42501", message: "permission denied for table bookings" },
      { kind: "db-error", fn: "volunteer_find", status: 0, code: "TypeError", message: "fetch failed" },
    ]);
    expect(told).toEqual([]);
  });

  it("the database refuses on purpose, or does not have yet, is no error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db(says({ code: "P0001", message: "VOL_BAD_SEARCH" }, 400));
    expect((await find()).status).toBe(400);
    db(says({ code: "PGRST202", message: "Could not find the function public.volunteer_find" }, 404));
    expect((await find()).status).toBe(501);
    expect(log).not.toHaveBeenCalled();
  });
});
