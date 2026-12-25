import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { publicKeyHeaders } from "../public-key";
import { rpcServer } from "../account";
import { rpc } from "../rpc-client";

// The project's public key as our own code sends it (lib/public-key.ts, forms/shared/public-key.js).
const LEGACY = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.c2ln", NEW = "sb_publishable_abc123";
const root = resolve(__dirname, "../../../../..");
const formHeaders = new Function(`${readFileSync(resolve(root, "forms/shared/public-key.js"), "utf8")};return mmKeyHeaders;`)() as (key: string, more?: Record<string, string>) => Record<string, string>;

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the public key's headers", () => {
  it("are what they always were for a legacy key, to the byte and in the same order", () => {
    const was = JSON.stringify({ apikey: LEGACY, Authorization: `Bearer ${LEGACY}`, "Content-Type": "application/json" });
    expect(JSON.stringify({ ...publicKeyHeaders(LEGACY), "Content-Type": "application/json" })).toBe(was);
    expect(JSON.stringify(formHeaders(LEGACY, { "Content-Type": "application/json" }))).toBe(was);
    expect(formHeaders(LEGACY)).toEqual(publicKeyHeaders(LEGACY));
  });
  it("are apikey alone for a publishable key", () => {
    expect(publicKeyHeaders(NEW)).toEqual({ apikey: NEW });
    expect(formHeaders(NEW)).toEqual({ apikey: NEW });
    expect(formHeaders(NEW, { "Content-Type": "application/json" })).toEqual({ apikey: NEW, "Content-Type": "application/json" });
  });
  it.each([[LEGACY, `Bearer ${LEGACY}`], [NEW, null]])("go with a call from the server and one from the browser (%s)", async (key, bearer) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", key);
    const sent = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => Response.json([]));
    vi.stubGlobal("fetch", sent);
    await rpcServer("customer_profile", { p_id: "1", p_token: "t" });
    await rpc("customer_profile", { p_id: "1", p_token: "t" });
    expect(sent).toHaveBeenCalledTimes(2);
    for (const [, init] of sent.mock.calls) {
      const h = new Headers(init.headers);
      expect([h.get("apikey"), h.get("authorization")]).toEqual([key, bearer]);
    }
  });
  it("are written nowhere else: no source file puts the public key in a Bearer token itself", () => {
    const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "apps/*/src/*.ts", "apps/*/src/*.tsx", "apps/web/src/forms/site/*.run.js", "forms/*/design/app.js", "forms/petromin/src/live-submit.js"], { cwd: root, encoding: "utf8" })
      .split("\n").filter((f) => f && !f.includes("__tests__"));
    expect(files.length).toBeGreaterThan(100);
    const own = files.filter((f) => /apikey: (key|env\.SUPABASE_ANON_KEY|SUPABASE_KEY),\s*Authorization: (`Bearer \$\{\1\}`|"Bearer " \+ \1)/.test(readFileSync(resolve(root, f), "utf8")));
    expect(own).toEqual(["apps/web/src/lib/public-key.ts"]);
  });
});
