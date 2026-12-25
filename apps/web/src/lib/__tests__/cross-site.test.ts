import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { crossSiteRead } from "../cross-site";

// Another site's page may not read the account's answers (lib/cross-site.ts).
const ask = (h: Record<string, string> = {}) => crossSiteRead(new Request("https://micromobility.sa/api/account/pending", { headers: h }));

describe("a read answered from the account's cookie", () => {
  it("refuses another site's request that is no navigation", async () => {
    for (const mode of ["cors", "no-cors", "same-origin", "websocket"]) {
      const r = ask({ "sec-fetch-site": "cross-site", "sec-fetch-mode": mode });
      expect(r?.status, mode).toBe(403);
      expect(r?.headers.get("cache-control")).toBe("no-store");
      expect(await r?.json()).toEqual({ ok: false, error: "origin" });
    }
    expect(ask({ "sec-fetch-site": "cross-site" })?.status).toBe(403);
    expect(ask({ "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "embed" })?.status).toBe(403);
  });
  it("lets through the site itself, our other addresses, a followed link, a typed address and a browser that does not say", () => {
    for (const site of ["same-origin", "same-site", "none"]) expect(ask({ "sec-fetch-site": site, "sec-fetch-mode": "cors" }), site).toBeNull();
    expect(ask({ "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" })).toBeNull();
    expect(ask()).toBeNull();
  });

  const api = resolve(__dirname, "../../app/api");
  const reads = ["account", "booking"].flatMap((d) => readdirSync(join(api, d), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts")).map((f) => `${d}/${f}`))
    .filter((f) => /\bGET\b\s*[(=]/.test(readFileSync(join(api, f), "utf8")));
  // These two read no account, only a note of their own; the third answers another site's link without the sign-in itself.
  const APART = ["account/handoff/route.ts", "account/handoff/start/route.ts", "account/volunteer-portal/route.ts"];
  it("asks before anything else on every such route", async () => {
    expect(reads.length).toBeGreaterThan(25);
    for (const f of APART) expect(reads).toContain(f);
    for (const f of reads.filter((x) => !APART.includes(x))) {
      const { GET } = (await import(/* @vite-ignore */ join(api, f))) as { GET: (r: Request) => Promise<Response> };
      const r = await GET(new Request("https://micromobility.sa/api/x", { headers: { "sec-fetch-site": "cross-site", "sec-fetch-mode": "cors" } }));
      expect(r.status, f).toBe(403);
    }
  }, 60_000);
});
