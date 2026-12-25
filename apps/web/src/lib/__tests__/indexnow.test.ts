import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../../../edge.js";
import { INDEXNOW_KEY, newAddresses, sitemapList, tellIndexNow } from "../indexnow";

// Telling Bing and the other IndexNow engines what is new (lib/indexnow.ts): the hourly look at the site's own sitemap,
// against the list kept the time before.

beforeEach(() => void vi.spyOn(console, "log").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

/** The sitemap as Next writes it: each page in two languages, with the day it last changed where one is given. */
const xml = (pages: Record<string, string>) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.entries(pages).flatMap(([path, at]) => ["en", "ar"].map((l) => `<url>
<loc>https://micromobility.sa${path}?lang=${l}</loc>
<xhtml:link rel="alternate" hreflang="x-default" href="https://micromobility.sa${path}" />
${at ? `<lastmod>${at}</lastmod>\n` : ""}</url>`)).join("\n")}
</urlset>
`;
const three = (path: string) => ["", "?lang=en", "?lang=ar"].map((q) => `https://micromobility.sa${path}${q}`);

/** The front's bindings, with the store in memory and a sitemap the test can change. */
function setup(pages: Record<string, string>, o: { status?: number; env?: Record<string, unknown> } = {}) {
  const kept = new Map<string, string>();
  const at = { pages, status: o.status ?? 200, engine: 200 };
  const site = { fetch: vi.fn(async () => new Response(xml(at.pages), { status: at.status })) };
  const env = { INDEXNOW: { get: async (k: string) => kept.get(k) ?? null, put: async (k: string, v: string) => void kept.set(k, v) }, ...o.env };
  const engine = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(null, { status: at.engine }));
  const look = () => tellIndexNow(env, site, engine as unknown as typeof fetch);
  const sent = () => engine.mock.calls.map(([, init]) => JSON.parse(String(init.body)) as { host: string; key: string; urlList: string[] });
  return { at, site, engine, look, sent, kept };
}

describe("the hourly look", () => {
  it("keeps the list the first time and sends nothing, then sends what is new or newer, plain address and languages", async () => {
    const s = setup({ "/": "", "/help": "2026-12-01T09:00:00.000Z", "/journal/first-ride": "2026-11-20" });
    await s.look();
    expect(s.engine).not.toHaveBeenCalled();
    await s.look();
    expect(s.engine).not.toHaveBeenCalled();
    s.at.pages = { "/": "", "/help": "2026-12-24T19:00:00.000Z", "/journal/first-ride": "2026-11-20", "/experiences/yoga": "2026-12-24T18:00:00.000Z" };
    await s.look();
    expect(s.engine.mock.calls[0][0]).toBe("https://api.indexnow.org/indexnow");
    expect(s.engine.mock.calls[0][1]).toMatchObject({ method: "POST", headers: { "content-type": "application/json; charset=utf-8" } });
    expect(s.sent()).toEqual([{ host: "micromobility.sa", key: INDEXNOW_KEY, urlList: [...three("/help"), ...three("/experiences/yoga")] }]);
    await s.look();
    expect(s.engine).toHaveBeenCalledTimes(1);
  });
  it("sends a page that comes back to the sitemap, not a date that goes missing for an hour or falls back", async () => {
    const s = setup({ "/experiences/yoga": "2026-12-10T08:00:00.000Z", "/bikes/road": "2026-12-09T08:00:00.000Z" });
    await s.look();
    s.at.pages = { "/experiences/yoga": "", "/bikes/road": "2026-12-01T08:00:00.000Z" };
    await s.look();
    s.at.pages = { "/experiences/yoga": "2026-12-10T08:00:00.000Z", "/bikes/road": "2026-12-09T08:00:00.000Z" };
    await s.look();
    expect(s.engine).not.toHaveBeenCalled();
    s.at.pages = { "/bikes/road": "2026-12-09T08:00:00.000Z" }; // no yoga ahead
    await s.look();
    s.at.pages = { "/bikes/road": "2026-12-09T08:00:00.000Z", "/experiences/yoga": "2026-12-10T08:00:00.000Z" }; // a date of it opened
    await s.look();
    expect(s.sent().map((b) => b.urlList)).toEqual([three("/experiences/yoga")]);
  });
  it("tries again the next hour when the engines refuse, and leaves the list alone when the site cannot answer", async () => {
    const s = setup({ "/": "" });
    await s.look();
    s.at.pages = { "/": "", "/routes": "" };
    s.at.engine = 429;
    await expect(s.look()).rejects.toThrow("429");
    s.at.status = 503;
    await expect(s.look()).rejects.toThrow("503");
    Object.assign(s.at, { engine: 202, status: 200 }); // 202: taken, the key still to be checked
    await s.look();
    expect(s.sent().map((b) => b.urlList)).toEqual([three("/routes"), three("/routes")]);
  });
  it("sends no more than 10,000 addresses at a time", async () => {
    const s = setup({ "/": "" });
    await s.look();
    s.at.pages = Object.fromEntries(Array.from({ length: 3500 }, (_, i) => [`/bikes/road/m${i}`, ""]));
    await s.look();
    expect(s.sent().map((b) => b.urlList.length)).toEqual([10_000, 500]);
  });
  it("waits while the site is Coming Soon: an empty sitemap sends nothing and forgets nothing", async () => {
    const s = setup({ "/": "", "/help": "" });
    await s.look();
    const before = s.kept.get("sitemap");
    s.at.pages = {};
    await s.look();
    expect(s.kept.get("sitemap")).toBe(before);
    expect(s.engine).not.toHaveBeenCalled();
  });
  it("does nothing until its store exists, nor on staging or a preview", async () => {
    for (const env of [{ INDEXNOW: undefined }, { MM_ENV: "staging" }, { MM_ENV: "preview" }]) {
      const s = setup({ "/": "" }, { env });
      await s.look();
      expect(s.site.fetch, JSON.stringify(env)).not.toHaveBeenCalled();
    }
  });
});

describe("its parts", () => {
  it("reads the sitemap's addresses and dates, and nothing from anything else", () => {
    expect(sitemapList(xml({ "/help": "2026-12-01" }))).toEqual({ "https://micromobility.sa/help?lang=en": "2026-12-01", "https://micromobility.sa/help?lang=ar": "2026-12-01" });
    expect(sitemapList("<html><body>Something went wrong</body></html>")).toEqual({});
  });
  it("names a page once when only one of its languages is new (an article put into Arabic)", () => {
    expect(newAddresses({ "https://micromobility.sa/journal/a?lang=en": "2026-12-01", "https://micromobility.sa/journal/a?lang=ar": "2026-12-01" }, { "https://micromobility.sa/journal/a?lang=en": "2026-12-01" }))
      .toEqual(["https://micromobility.sa/journal/a", "https://micromobility.sa/journal/a?lang=ar"]);
  });
  it("proves the site is ours: the key's own file holds the key and nothing else", () => {
    expect(INDEXNOW_KEY).toMatch(/^[0-9a-f]{32}$/);
    expect(readFileSync(new URL(`../../../public/${INDEXNOW_KEY}.txt`, import.meta.url), "utf8")).toBe(INDEXNOW_KEY);
  });
  it("runs on the front Worker, which asks the site for its sitemap", async () => {
    const asked: string[] = [], waits: Promise<unknown>[] = [];
    const env = { SITE: { fetch: async (r: Request) => { asked.push(r.url); return new Response(xml({})); } }, INDEXNOW: { get: async () => null, put: async () => {} } };
    worker.scheduled({}, env, { waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(asked).toEqual(["https://micromobility.sa/sitemap.xml"]);
    expect(worker.fetch).toBeTypeOf("function");
  });
});
