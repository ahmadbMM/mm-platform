import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetMemo } from "../memo";
import { resetSiteContent } from "../site";
import Page from "../../app/[locale]/page";

// What Home adds from the database - the featured testimonials, the MMC x KAUST collection's look and the featured survey -
// is asked for together (2026-12-25): one after the other, a page drawn afresh waited for the sum of the three.
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));

const json = (v: unknown) => new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } });
const OPEN = [{ key: "site.coming_soon", value: false }, { key: "testimonials.on", value: true }];
const EXTRAS = ["testimonials_public", "merch_public", "survey_public"];

describe("Home's reads", () => {
  beforeEach(() => {
    resetMemo(); resetSiteContent();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); resetMemo(); resetSiteContent(); });
  /** Draws Home and holds every answer until `want` of them are asked for (or a while has passed). */
  const draw = async (content: unknown[], want: number) => {
    const asked: string[] = [], answer: (() => void)[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const fn = EXTRAS.find((x) => String(url).includes(`/rpc/${x}`));
      if (!fn) return json(String(url).includes("/site_content") ? content : []);
      asked.push(fn);
      await new Promise<void>((r) => { answer.push(r); }); // no answer until the test says so
      return json(null);
    }));
    const page = Page({ params: Promise.resolve({ locale: "en" }) });
    for (let i = 0; i < 400 && asked.length < want; i++) await new Promise((r) => setTimeout(r, 5));
    await new Promise((r) => setTimeout(r, 10));
    return { asked: [...asked].sort(), finish: async () => { answer.forEach((f) => f()); await page; } };
  };
  it("are asked for together, none waiting for another", async () => {
    const { asked, finish } = await draw(OPEN, 3);
    expect(asked).toEqual([...EXTRAS].sort()); // all three on their way before any has answered
    await finish();
  });
  it("leave the testimonials unread while their switch is off", async () => {
    const { asked, finish } = await draw([OPEN[0]], 2);
    expect(asked).toEqual(["merch_public", "survey_public"]);
    await finish();
  });
});
