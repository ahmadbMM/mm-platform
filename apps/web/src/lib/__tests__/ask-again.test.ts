import { describe, expect, it, vi } from "vitest";
import { ASKED, PAUSES, askAgain, refused } from "../ask-again";
import { servePage } from "../page-cache";

// The site's Worker stopped by Cloudflare (lib/ask-again.ts): what the front does about it.
const SITE = "https://micromobility.sa";
const stopped = () => new Response(null, { status: 503 });
const page = (body = "<html lang=\"en\"><body>Club</body></html>", status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
const get = (path: string, init: RequestInit = {}) => new Request(SITE + path, { ...init, headers: { accept: "text/html", ...(init.headers as object) } });
/** A site that gives these answers in turn ("throw" throws), the last one for good; with what it was asked. */
function site(...answers: (Response | "throw" | (() => Response))[]) {
  const asked: Request[] = [];
  return {
    asked,
    fetch: vi.fn(async (req: Request) => {
      asked.push(req);
      const a = answers[Math.min(asked.length, answers.length) - 1];
      if (a === "throw") throw new Error("stopped");
      return typeof a === "function" ? a() : a;
    }),
  };
}
const now = async () => {};

describe("askAgain", () => {
  it("passes the first answer on as it is", async () => {
    const s = site(page), res = await askAgain(s, now).fetch(get("/club"));
    expect([res.status, s.asked.length, res.headers.get(ASKED)]).toEqual([200, 1, null]);
  });
  it("asks again after a refusal and after a throw, and says how many times it took", async () => {
    const s = site(stopped, "throw", stopped, page), res = await askAgain(s, now).fetch(get("/petromin?lang=en"));
    expect([res.status, s.asked.length, res.headers.get(ASKED)]).toEqual([200, 4, "4"]);
    expect(await res.text()).toContain("Club");
    expect(new Set(s.asked.map((r) => r.url))).toEqual(new Set([SITE + "/petromin?lang=en"]));
  });
  it("never sends anything but a read twice", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const s = site(stopped), res = await askAgain(s, now).fetch(new Request(SITE + "/api/booking", { method, body: "{}" }));
      expect([method, res.status, s.asked.length]).toEqual([method, 503, 1]);
    }
    const thrown = site("throw");
    await expect(askAgain(thrown, now).fetch(new Request(SITE + "/api/booking", { method: "POST", body: "{}" }))).rejects.toThrow("stopped");
    expect(thrown.asked.length).toBe(1);
  });
  it("takes a 503, an error or a missing page the site wrote itself as its answer", async () => {
    for (const a of [new Response("{\"error\":\"busy\"}", { status: 503, headers: { "content-type": "application/json" } }), page("oops", 500), page("gone", 404)]) {
      const s = site(a);
      expect((await askAgain(s, now).fetch(get("/x"))).status).toBe(a.status);
      expect(s.asked.length).toBe(1);
    }
  });
  it("gives up in the end: the last refusal, or the last error", async () => {
    const no = site(stopped), res = await askAgain(no, now).fetch(get("/club"));
    expect(refused(res)).toBe(true);
    expect(no.asked.length).toBe(PAUSES.length + 1);
    const bad = site("throw");
    await expect(askAgain(bad, now).fetch(get("/club"))).rejects.toThrow("stopped");
    expect(bad.asked.length).toBe(PAUSES.length + 1);
  });
  it("keeps the pauses short: under two and a half seconds in all, at their longest", () => {
    expect(PAUSES.reduce((a, b) => a + b, 0) * 1.4).toBeLessThan(2500);
  });
  it("stops when the visitor has left", async () => {
    const left = new AbortController(), s = site(stopped);
    const wait = async () => left.abort();
    await askAgain(s, wait).fetch(get("/club", { signal: left.signal })).catch(() => null);
    expect(s.asked.length).toBeLessThanOrEqual(2);
  });
});

describe("a page the site never answered", () => {
  const store = () => { const m = new Map<string, Response>(); return { match: async (k: string) => m.get(k)?.clone(), put: async (k: string, r: Response) => { m.set(k, r); }, delete: async (k: string) => m.delete(k) }; };
  const ctx = { waitUntil: () => {} };
  const said = async (path: string, env = {}, headers = {}) => {
    const s = site(stopped), res = await servePage(get(path, { headers }), env, ctx, askAgain(s, now) as never, store());
    return { status: res.status, type: res.headers.get("content-type"), text: await res.text() };
  };
  it("is our own page, in English and Arabic, and never a blank one", async () => {
    for (const [path, env] of [["/club?lang=en", {}], ["/petromin?lang=en", {}], ["/account", {}], ["/", {}], ["/club?lang=en", { PAGE_CACHE: "off" }]] as const) {
      const a = await said(path, env);
      expect([path, a.status, a.type]).toEqual([path, 503, "text/html; charset=utf-8"]);
      expect(a.text).toContain("Please try again in a moment");
      expect(a.text).toContain("يرجى المحاولة مرة أخرى");
    }
  });
  it("leaves the API and a move inside the site their plain refusal: their callers read the status", async () => {
    expect(await said("/api/account/emergency", {}, { accept: "application/json" })).toEqual({ status: 503, type: null, text: "" });
    expect((await said("/club?lang=en&_rsc=1", {}, { rsc: "1" })).type).toBeNull();
  });
});
