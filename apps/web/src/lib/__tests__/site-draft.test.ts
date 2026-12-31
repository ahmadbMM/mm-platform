import { afterEach, describe, expect, it, vi } from "vitest";
import { readDraft, withDraft } from "../site-draft";

afterEach(() => vi.unstubAllEnvs());
const env = () => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "k"); };
const answers = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

describe("the words an admin has not published", () => {
  it("lie over the live ones, null taking a key back, and never open or close anything", () => {
    const live = { "home.hero.title": { en: "A" }, "home.hero.sub": { en: "S" }, "page.club.visible": false };
    expect(withDraft(live, { "home.hero.title": { en: "B" }, "home.hero.sub": null, "page.club.visible": true, "site.coming_soon": true, "t100.home": 1 }))
      .toEqual({ "home.hero.title": { en: "B" }, "page.club.visible": false });
    expect(live["home.hero.title"]).toEqual({ en: "A" });
    expect(withDraft(live, null)).toBe(live);
  });
  it("are read with the admin's own token, and nothing stands for a refusal", async () => {
    env();
    const f = answers({ ok: true, words: { "home.hero.title": { en: "B" } } });
    expect(await readDraft("a.b.c", f)).toEqual({ "home.hero.title": { en: "B" } });
    expect((f as unknown as { mock: { calls: [string, { headers: Record<string, string> }][] } }).mock.calls[0][1].headers.Authorization).toBe("Bearer a.b.c");
    expect(await readDraft("a.b.c", answers({ ok: false, error: "denied" }))).toBeNull();
    expect(await readDraft("a.b.c", answers({ ok: true, words: {} }))).toBeNull();
    expect(await readDraft("a.b.c", answers(null, false))).toBeNull();
    expect(await readDraft("not a token", f)).toBeNull();
  });
});
