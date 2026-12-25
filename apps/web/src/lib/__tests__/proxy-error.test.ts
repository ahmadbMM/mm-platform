import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import proxy from "../../proxy";
import { resetSiteContent } from "../site";

// The proxy answers before every page, and Next tells instrumentation.ts nothing of its errors (src/proxy.ts). The case
// here: a store address staff saved with a space in it, which no redirect takes.
beforeEach(() => {
  resetSiteContent();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([{ key: "site.links.store", value: { href: "https://micro mobility.store" } }]), { status: 200, headers: { "content-type": "application/json" } })));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetSiteContent();
});

it("reports an error of its own as one server-error line, and throws it on to the error page", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(proxy(new NextRequest("https://micromobility.sa/store"))).rejects.toThrow("URL is malformed");
  expect(log).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ kind: "server-error", route: "/proxy", type: "proxy", method: "GET", name: "Error" });
});
