import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/wallet-pass/route";
import { isApple } from "../apple";

// The Apple Wallet pass on the website (2026-12-20): /api/wallet-pass relays the booking app's own pass (its
// /api/wallet-pass), adding the account's id and token from the cookie. No network here: fetch is mocked.
const SITE = "https://micromobility.sa";
const COOKIE = "mm_acct=c-test~a1b2c3d4e5f6a7b8c9d0";
const req = (body: unknown, h: Record<string, string> = {}) =>
  new Request(`${SITE}/api/wallet-pass`, { method: "POST", headers: { origin: SITE, cookie: COOKIE, "content-type": "application/json", ...h }, body: JSON.stringify(body) });
const pkpass = (name = "booking-7.pkpass") => new Response(new Uint8Array([80, 75, 3, 4, 1, 2]), { status: 200, headers: { "content-type": "application/vnd.apple.pkpass", "content-disposition": `attachment; filename="${name}"` } });

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("POST /api/wallet-pass", () => {
  it("asks the booking app's own origin, with the account from the cookie, and hands the pass back as it came", async () => {
    const f = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => pkpass());
    vi.stubGlobal("fetch", f);
    const r = await POST(req({ bookingId: "e-1", groupIds: ["e-1", "e-2", "bad id!", 7], lang: "ar" }));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/vnd.apple.pkpass");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="booking-7.pkpass"');
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([80, 75, 3, 4, 1, 2]);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://experiences.micromobility.sa/api/wallet-pass");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ customerId: "c-test", token: "a1b2c3d4e5f6a7b8c9d0", bookingId: "e-1", groupIds: ["e-1", "e-2"], lang: "ar" });
  });

  it("asks for the account's member card by {member: true}, no booking with it", async () => {
    const f = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => pkpass("member.pkpass"));
    vi.stubGlobal("fetch", f);
    const r = await POST(req({ member: true, bookingId: "e-1", lang: "en" }));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="member.pkpass"');
    expect(JSON.parse(String(f.mock.calls[0][1].body))).toEqual({ customerId: "c-test", token: "a1b2c3d4e5f6a7b8c9d0", member: true, lang: "en" });
    expect((await POST(req({ member: "yes" }))).status).toBe(400);
  });

  it("names the file plainly whatever the booking app called it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => pkpass('x"; evil=1')));
    const r = await POST(req({ bookingId: "e-1" }));
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="booking.pkpass"');
  });

  it("passes 501 through (the button hides) and the booking app's refusals with their reason", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, skipped: "wallet not configured" }), { status: 501, headers: { "content-type": "application/json" } })));
    expect((await POST(req({ bookingId: "e-1" }))).status).toBe(501);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "not confirmed" }), { status: 409 })));
    const r = await POST(req({ bookingId: "e-1" }));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ ok: false, error: "not confirmed" });
    // a 200 that is not a pass is not handed on as one
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } })));
    expect((await POST(req({ bookingId: "e-1" }))).status).toBe(502);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect((await POST(req({ bookingId: "e-1" }))).status).toBe(502);
  });

  it("refuses another site's page, a visitor with no account and a booking id it would not send, asking nothing", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await POST(req({ bookingId: "e-1" }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await POST(req({ bookingId: "e-1" }, { cookie: "" }))).status).toBe(401);
    expect((await POST(req({ bookingId: "../x" }))).status).toBe(400);
    expect((await POST(req({}))).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("which pass a device is offered", () => {
  it("Apple's on an iPhone, an iPad and Safari on a Mac, Google's elsewhere", () => {
    expect(isApple("Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Version/17.2 Mobile/15E148 Safari/604.1")).toBe(true);
    expect(isApple("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15")).toBe(true);
    expect(isApple("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36")).toBe(false);
    expect(isApple("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36")).toBe(false);
  });
});

// The Google button is drawn once GET /api/google-wallet?ready has said yes. One failed answer kept as a no hid the
// button until the page was loaded again, on the tickets and on a store order (the review of 2026-12-24).
describe("whether a Google Wallet pass can be made", () => {
  const ask = async (...answers: (number | "offline")[]) => {
    vi.resetModules(); // a page of its own: nothing kept from the test before
    const { askReady } = await import("../../components/account/WalletButton");
    const f = vi.fn(async () => {
      const a = answers.shift() ?? 200;
      if (a === "offline") throw new TypeError("Failed to fetch");
      return new Response(null, { status: a });
    });
    vi.stubGlobal("fetch", f);
    return { askReady, f };
  };

  it("is asked once per page, and a yes or a 501 (no pass of this kind) is kept", async () => {
    const yes = await ask(200);
    expect(await Promise.all([yes.askReady(), yes.askReady()])).toEqual([true, true]);
    expect(await yes.askReady()).toBe(true);
    expect(yes.f).toHaveBeenCalledTimes(1);
    const no = await ask(501);
    expect(await no.askReady()).toBe(false);
    expect(await no.askReady()).toBe(false);
    expect(no.f).toHaveBeenCalledTimes(1);
  });

  it("is asked again by the next button after an answer that is no answer, and after a lost connection", async () => {
    for (const bad of [502, 429, "offline"] as const) {
      const { askReady, f } = await ask(bad, 200);
      expect(await askReady()).toBe(false);
      expect(await askReady()).toBe(true);
      expect(f).toHaveBeenCalledTimes(2);
    }
  });

  it("is the same question on every ticket and on a store order, and an iPad in desktop mode is asked as an Apple device", () => {
    for (const p of ["../../components/experiences/WalletBadges.tsx", "../../components/store/after/Wallet.tsx"]) {
      const src = readFileSync(new URL(p, import.meta.url), "utf8");
      expect(src, p).toMatch(/import \{ askReady \} from "@\/components\/account\/WalletButton";/);
      expect(src, p).toContain('import { isApple } from "@/lib/apple";');
      expect(src, p).toContain("askReady().then(");
      expect(src, p).not.toContain('fetch("/api/google-wallet?ready"'); // no copy of its own beside it
      expect(src, p).toContain('isApple(navigator.userAgent || "", navigator.maxTouchPoints || 0)');
    }
    expect(isApple("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36", 5)).toBe(true);
  });
});
