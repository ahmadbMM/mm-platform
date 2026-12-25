import { describe, expect, it } from "vitest";
import { named, strictPage, strictPolicy } from "../csp-nonce";
import { CSP } from "../security-headers";

// The strict policy for scripts (lib/csp-nonce.ts), made from the page's own by the front Worker. How a whole page comes
// out of the front: front.test.ts.
const rules = (policy: string) => new Map(policy.split("; ").map((d) => { const [name, ...src] = d.split(" "); return [name, src] as const; }));
const PAGE = "https://micromobility.sa/club?lang=ar";
const page = (headers: Record<string, string> = {}, status = 200) =>
  new Response(status === 304 ? null : "<html></html>", { status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": CSP, "cache-control": "private, no-cache", ...headers } });

describe("the strict policy", () => {
  it("lets scripts in by the nonce alone, keeps the site's own addresses for older browsers, and refuses on...= attributes", () => {
    const own = rules(CSP), strict = strictPolicy(CSP, "n0nce", true);
    const r = rules(strict?.policy ?? "");
    expect(r.get("script-src")?.slice(0, 2)).toEqual(["'nonce-n0nce'", "'strict-dynamic'"]);
    expect(r.get("script-src")).not.toContain("'unsafe-inline'");
    for (const s of own.get("script-src") ?? []) if (s !== "'unsafe-inline'") expect(r.get("script-src")).toContain(s);
    expect(r.get("script-src")).toContain("'report-sample'");
    expect(r.get("script-src-attr")).toEqual(["'none'"]);
    // every other rule stands as it was, styles and the reports' address among them
    for (const [name, src] of own) if (name !== "script-src") expect(r.get(name), name).toEqual(src);
    expect(r.size).toBe(own.size + 1);
  });
  it("holds the rules for scripts, and for the live map's worker, alone while it only reports, and says where to", () => {
    const r = rules(strictPolicy(CSP, "n0nce", false)?.policy ?? "");
    expect([...r.keys()].sort()).toEqual(["report-to", "report-uri", "script-src", "script-src-attr", "worker-src"]);
    expect(r.get("worker-src")).toEqual(["'self'", "blob:"]);
    expect(r.get("report-uri")).toEqual(["/api/csp-report"]);
    expect(r.get("script-src")?.[0]).toBe("'nonce-n0nce'");
    // Cloudflare's beacon has no nonce until the policy is in force: it passes by its address, or every page view would report it
    expect(r.get("script-src")).toContain("https://static.cloudflareinsights.com");
    expect(r.get("script-src")).not.toContain("'strict-dynamic'");
    expect(r.get("script-src")).not.toContain("'unsafe-inline'");
  });
  it("is not made from a policy that is strict already, has no rule for scripts, or is not there", () => {
    for (const own of ["", "default-src 'self'", "script-src 'self'; style-src 'self' 'unsafe-inline'"]) expect(strictPolicy(own, "n", true), own).toBeNull();
  });
});

describe("the addresses a page's policy names", () => {
  const sources = ["'self'", "https://challenges.cloudflare.com", "https://cdn.example/lib@1/map.js"];
  it("the site itself, a host with all its files, and one file of a host - nothing else", () => {
    for (const src of ["/_next/static/chunks/a.js", "x.js", "https://micromobility.sa/vendor/a.js", "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", "https://cdn.example/lib@1/map.js"]) expect(named(src, PAGE, sources), src).toBe(true);
    expect(named("/a.js?x=1&amp;y=2", PAGE, sources)).toBe(true);
    for (const src of ["https://evil.example/x.js", "//evil.example/x.js", "\\\\evil.example/x.js", "https&#58;//evil.example/x.js", "https&colon;//evil.example/x.js", "&#x2f;/evil.example/x.js", "http://challenges.cloudflare.com/a.js", "https://cdn.example/other.js", "https://cdn.example/", "data:text/javascript,alert(1)", "https://", "https://micromobility.sa.evil.example/a.js"]) expect(named(src, PAGE, sources), src).toBe(false);
    expect(named("/a.js", PAGE, ["https://cdn.example/lib@1/map.js"])).toBe(false); // a policy without 'self'
  });
});

describe("the answers that get it", () => {
  const req = new Request(PAGE);
  const mark = (h: { element(el: { getAttribute(n: string): string | null; setAttribute(n: string, v: string): void }): void }, attrs: Record<string, string>) => {
    h.element({ getAttribute: (n) => attrs[n] ?? null, setAttribute: (n, v) => { attrs[n] = v; } });
    return attrs.nonce;
  };
  it("a page, its nonce new each time, on its scripts and preloads but not on a file from an address the policy does not name", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const s = strictPage(req, page(), undefined)!;
      const nonce = /'nonce-([A-Za-z0-9+/]{24})'/.exec(s.res.headers.get("content-security-policy-report-only") ?? "")?.[1] ?? "";
      expect(nonce).not.toBe("");
      seen.add(nonce);
      expect(mark(s.mark, {})).toBe(nonce); // written in the page
      expect(mark(s.mark, { src: "/_next/static/chunks/a.js" })).toBe(nonce);
      expect(mark(s.mark, { rel: "preload", as: "script", href: "/_next/static/chunks/a.js" })).toBe(nonce);
      expect(mark(s.mark, { src: "https://evil.example/x.js" })).toBeUndefined();
      // a script inside a drawing names its file in href, whatever its src says
      expect(mark(s.mark, { src: "/_next/static/chunks/a.js", "xlink:href": "https://evil.example/x.js" })).toBeUndefined();
      expect(mark(s.mark, { href: "https://evil.example/x.js" })).toBeUndefined();
    }
    expect(seen.size).toBe(3);
  });
  it("only reports until STRICT_CSP says enforce, and is off with off", () => {
    const report = strictPage(req, page(), "")!.res.headers;
    expect(report.get("content-security-policy")).toBe(CSP); // the page's own stays in force
    const enforced = strictPage(req, page(), "enforce")!.res.headers;
    expect(enforced.get("content-security-policy")).toContain("'strict-dynamic'");
    expect(enforced.get("content-security-policy")).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(enforced.get("content-security-policy-report-only")).toBeNull();
    expect(strictPage(req, page(), "off")).toBeNull();
  });
  it("never one shared between visitors, one with no policy, or a 'not modified'; and a page that has it is never answered so", () => {
    expect(strictPage(req, page({ "cache-control": "public, max-age=300" }), "enforce")).toBeNull();
    expect(strictPage(req, page({ "content-security-policy": "" }), "enforce")).toBeNull();
    expect(strictPage(req, page({}, 304), "enforce")).toBeNull();
    const h = strictPage(req, page({ etag: '"a"', "last-modified": "Thu, 24 Dec 2026 22:49:02 GMT" }), "enforce")!.res.headers;
    expect([h.get("etag"), h.get("last-modified")]).toEqual([null, null]);
  });
});
