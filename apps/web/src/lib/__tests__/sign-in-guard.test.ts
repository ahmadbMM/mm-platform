import { afterEach, describe, expect, it, vi } from "vitest";
import { ipNet, passesCheck, withinTries } from "../sign-in-guard";

// The sign-in's guard (lib/sign-in-guard.ts). Outside a Worker there is no rate limiter, and the
// Turnstile secret is read from the environment.
const req = (ip = "203.0.113.9") => new Request("https://micromobility.sa/api/account", { method: "POST", headers: { "cf-connecting-ip": ip } });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("withinTries", () => {
  it("lets every try through where there is no limiter", async () => {
    expect(await withinTries(req())).toBe(true);
  });
});

describe("ipNet", () => {
  it("counts an IPv4 address whole, and an IPv6 address by its /64 however it is written", () => {
    expect(ipNet("203.0.113.9")).toBe("203.0.113.9");
    expect(ipNet("2001:db8:aa:bb:1:2:3:4")).toBe("2001:db8:aa:bb::/64");
    expect(ipNet("2001:0DB8:00aa:00bb:ffff::1")).toBe("2001:db8:aa:bb::/64");
    expect(ipNet("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipNet("2001:db8:aa:bb::")).toBe("2001:db8:aa:bb::/64");
    expect(ipNet("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(ipNet("not:an:address")).toBe("not:an:address");
  });
});

describe("passesCheck", () => {
  const good = { success: true, hostname: "micromobility.sa", action: "signin" };
  type Ask = (_u: string, init: RequestInit) => Promise<Response>;
  const says = (v: object, status = 200) => new Response(JSON.stringify(v), { status });
  /** Asks for a sign-in's check, Cloudflare answering as `f` does. */
  const asked = (f: ReturnType<typeof vi.fn<Ask>>, action: "signin" | "signup" = "signin") => passesCheck(req(), "tok", action, f as unknown as typeof fetch);
  it("asks for nothing until the secret is set", async () => {
    expect(await passesCheck(req(), "", "signin")).toBe(true);
  });
  it("refuses a try without a token once it is set", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s3cret");
    expect(await passesCheck(req(), "", "signin")).toBe(false);
  });
  it("asks Cloudflare, with the secret, the token and the visitor's address", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s3cret");
    const f = vi.fn<Ask>(async (_u, init) => {
      const b = init.body as FormData;
      expect([b.get("secret"), b.get("response"), b.get("remoteip")]).toEqual(["s3cret", "tok", "203.0.113.9"]);
      return says(good);
    });
    expect(await asked(f)).toBe(true);
    const no = vi.fn<Ask>(async () => says({ success: false, "error-codes": ["timeout-or-duplicate"] }));
    expect(await asked(no)).toBe(false);
    expect(no).toHaveBeenCalledTimes(1); // an answer, however unwelcome, is not asked for again
  });
  it("takes a token only on the site and the form it was solved on, and says in the log why one was refused", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s3cret");
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await asked(vi.fn<Ask>(async () => says({ ...good, action: "signup" })), "signup")).toBe(true);
    expect(log).not.toHaveBeenCalled();
    expect(await asked(vi.fn<Ask>(async () => says({ ...good, action: "signup" })))).toBe(false); // solved on the sign-up, spent on the sign-in
    expect(await asked(vi.fn<Ask>(async () => says({ ...good, hostname: "evil.example" })))).toBe(false);
    expect(await asked(vi.fn<Ask>(async () => says({ success: true })))).toBe(false); // neither named
    expect(log.mock.calls.map((c) => JSON.parse(String(c[0])) as unknown)).toEqual([
      { kind: "turnstile", refused: "solved for signup, not signin" },
      { kind: "turnstile", refused: "solved on evil.example, not micromobility.sa" },
      { kind: "turnstile", refused: "solved on undefined, not micromobility.sa" },
    ]);
  });
  it("asks once more when Cloudflare does not answer, as the same check; refuses when it still does not", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s3cret");
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const keys: unknown[] = [];
    const first = (bad: () => Response) => vi.fn<Ask>(async (_u, init) => { keys.push((init.body as FormData).get("idempotency_key")); return keys.length % 2 ? bad() : says(good); });
    for (const bad of [() => { throw new Error("offline"); }, () => new Response("Bad gateway", { status: 502 }), () => says({ success: false, "error-codes": ["internal-error"] })]) {
      const f = first(bad);
      expect(await asked(f)).toBe(true);
      expect(f).toHaveBeenCalledTimes(2);
    }
    // a key of its own for each check, the same for its two tries: Cloudflare then takes the token once
    for (const k of keys) expect(k).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys.map((k) => keys.indexOf(k))).toEqual([0, 0, 2, 2, 4, 4]);
    const down = vi.fn<Ask>(async () => { throw new Error("offline"); });
    expect(await asked(down)).toBe(false);
    expect(down).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
