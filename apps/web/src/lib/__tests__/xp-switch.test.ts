import { afterEach, describe, expect, it, vi } from "vitest";
import { experiencesSchema } from "@/content/pages/experiences";
import { PAGES } from "@/content";
import { resolvePage } from "../content-core";
import { XP_V1, XP_V1_COOKIE, XP_V2_BARE, XP_V2_KEY, xpV2, xpV2Set } from "../xp/switch";

// The switch the rebuilt Experiences sit behind (lib/xp/switch.ts): off unless staff say so, on for a staff member
// previewing, on in test mode unless the request asks for today's pages.

const jar = vi.hoisted(() => ({ cookies: {} as Record<string, string>, staff: false }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n in jar.cookies ? { name: n, value: jar.cookies[n] } : undefined) }) }));
vi.mock("../preview", async (orig) => ({ ...(await orig<typeof import("../preview")>()), isStaffToken: async () => jar.staff }));

afterEach(() => { jar.cookies = {}; jar.staff = false; vi.resetModules(); vi.unstubAllEnvs(); });

describe("the switch", () => {
  it("is off until staff switch it on: an explicit true, nothing else", () => {
    for (const content of [null, undefined, {}, { [XP_V2_KEY]: false }, { [XP_V2_KEY]: "true" }, { [XP_V2_KEY]: 1 }, { [XP_V2_BARE]: { on: true } }, { "experiences.v2.off": true }]) {
      expect(xpV2Set(content as never), JSON.stringify(content)).toBe(false);
      expect(xpV2(content as never, false, { open: false }), JSON.stringify(content)).toBe(false);
    }
    expect(xpV2({ [XP_V2_KEY]: true }, false, { open: false })).toBe(true);
    expect(xpV2({ [XP_V2_BARE]: true }, false, { open: false })).toBe(true);
  });
  it("is on for a staff member previewing, whatever staff have set", () => {
    expect(xpV2(null, true, { open: false })).toBe(true);
    expect(xpV2({ [XP_V2_KEY]: false }, true, { open: false })).toBe(true);
  });
  it("is on in test mode, unless the request asks for today's pages", () => {
    expect(xpV2(null, false, { open: true })).toBe(true);
    expect(xpV2(null, false, { open: true, v1: true })).toBe(false);
    // asking for today's pages means nothing outside test mode, and never turns off what staff switched on
    expect(xpV2(null, false, { open: false, v1: true })).toBe(false);
    expect(xpV2({ [XP_V2_KEY]: true }, false, { open: true, v1: true })).toBe(true);
  });
  it("is the Website editor's toggle, off by default (Experiences > New Experiences)", () => {
    const section = experiencesSchema.sections.find((s) => s.id === "v2");
    expect(section?.fields.map((f) => f.id)).toEqual(["on"]);
    expect(`${experiencesSchema.page}.${section!.id}.${section!.fields[0].id}`).toBe(XP_V2_KEY);
    expect(resolvePage(experiencesSchema, null, "en").v2.on).toBe(false);
    expect(resolvePage(experiencesSchema, { [XP_V2_KEY]: true }, "en").v2.on).toBe(true);
    // and it is in what the staff editor reads (/api/site-schema)
    expect(JSON.stringify(PAGES)).toContain('"id":"v2"');
  });
});

describe("the switch for one request (lib/xp/switch-server.ts)", () => {
  it("off: a visitor's request, with or without the test cookie, and a preview cookie that is not staff's", async () => {
    const { xpOn } = await import("../xp/switch-server");
    expect(await xpOn(null)).toBe(false);
    expect(await xpOn({})).toBe(false);
    jar.cookies = { [XP_V1_COOKIE]: "v2", mm_preview: "abc.def.ghi" };
    expect(await xpOn({})).toBe(false);
  });
  it("on: staff switched it on, or the request is a staff member's preview", async () => {
    const { xpOn } = await import("../xp/switch-server");
    expect(await xpOn({ [XP_V2_KEY]: true })).toBe(true);
    jar.cookies = { mm_preview: "abc.def.ghi" };
    jar.staff = true;
    expect(await xpOn({})).toBe(true);
    expect(await xpOn(null)).toBe(true);
  });
  it("test mode: on, and off for a request that asks for today's pages", async () => {
    vi.stubEnv("MM_TEST_SITE_OPEN", "1");
    vi.resetModules();
    const { xpOn } = await import("../xp/switch-server");
    expect(await xpOn(null)).toBe(true);
    jar.cookies = { [XP_V1_COOKIE]: XP_V1 };
    expect(await xpOn(null)).toBe(false);
    expect(await xpOn({ [XP_V2_KEY]: true })).toBe(true);
    jar.cookies = { [XP_V1_COOKIE]: "other" };
    expect(await xpOn(null)).toBe(true);
  });
});
