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
