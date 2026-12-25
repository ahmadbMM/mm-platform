import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ canOpen: true, soon: false }));
vi.mock("@/lib/site", () => ({ siteCanOpen: () => state.canOpen, isComingSoon: () => state.soon, loadSiteContent: async () => ({}) }));
import robots from "../../app/robots";

afterEach(() => { state.canOpen = true; state.soon = false; });

describe("robots.txt", () => {
  it("lets search and answer crawlers in by name, out of the same private paths as everyone", async () => {
    const { rules, sitemap } = await robots();
    const [all, named] = rules as { userAgent: string | string[]; allow?: string; disallow?: string[] }[];
    expect(all).toEqual({ userAgent: "*", allow: "/", disallow: ["/api/"] });
    expect({ ...named, userAgent: "*" }).toEqual(all);
    for (const bot of ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot"]) expect(named.userAgent).toContain(bot);
    expect(sitemap).toBe("https://micromobility.sa/sitemap.xml");
  });
  it("says nothing of the crawlers that collect text for training (the owner decides)", async () => {
    expect(JSON.stringify(await robots())).not.toMatch(/GPTBot|Google-Extended|CCBot|ClaudeBot|Applebot-Extended|Bytespider/);
  });
  it("keeps every crawler out while the site is Coming Soon, or has no Home to open", async () => {
    state.soon = true;
    expect(await robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    Object.assign(state, { soon: false, canOpen: false });
    expect(await robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
});
