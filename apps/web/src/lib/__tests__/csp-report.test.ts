import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/csp-report/route";
import { CSP_REPORT_MAX, ownReport, takeCspReport, violations } from "../csp-report";

// What browsers refused by the pages' Content-Security-Policy (lib/csp-report.ts, api/csp-report): the two kinds of
// report they send, from this host's own pages only, one line each in the Worker's log.
const SITE = "https://micromobility.sa", HOST = "micromobility.sa";
const post = (body: unknown, headers: Record<string, string> = { "sec-fetch-site": "same-origin" }) =>
  new Request(`${SITE}/api/csp-report`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
/** The older kind (report-uri), one object. */
const older = (r: Record<string, unknown> = {}) => ({ "csp-report": { "document-uri": `${SITE}/club?lang=ar`, "effective-directive": "script-src-elem", "blocked-uri": "https://evil.example/x.js", disposition: "enforce", "original-policy": "default-src 'self'", ...r } });
/** The Reporting API's kind (report-to), an item of its list. */
const newer = (b: Record<string, unknown> = {}, type = "csp-violation") => ({ type, age: 10, url: `${SITE}/club`, user_agent: "x", body: { documentURL: `${SITE}/club`, effectiveDirective: "script-src-attr", blockedURL: "inline", disposition: "report", sample: "alert(1)", sourceFile: `${SITE}/club?x=1`, lineNumber: 7, ...b } });
const logged = (log: { mock: { calls: unknown[][] } }) => log.mock.calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>);
afterEach(() => vi.restoreAllMocks());

describe("who may report", () => {
  it("this host's own pages, by what the browser says of the request", () => {
    expect(ownReport(post("", { "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(ownReport(post("", { origin: SITE }))).toBe(true);
    // the portals send no referrer, so a page's report names no origin; Sec-Fetch-Site still says whose it is
    expect(ownReport(post("", { "sec-fetch-site": "same-origin", origin: "null" }))).toBe(true);
    for (const h of [{ "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site", origin: "https://staff.micromobility.sa" }, { "sec-fetch-site": "none" }, { origin: "https://evil.example" }, { origin: "null" }] as Record<string, string>[]) {
      expect(ownReport(post("", h)), JSON.stringify(h)).toBe(false);
    }
  });
  it("a Chrome from before 134, which names neither, by the kind of body only a page of this host can send", () => {
    expect(ownReport(post("", { "content-type": "application/reports+json" }))).toBe(true);
    for (const type of ["application/csp-report", "text/plain", "application/json"]) expect(ownReport(post("", { "content-type": type })), type).toBe(false);
  });
});

describe("what a report says", () => {
  it("reads both kinds, each address without its query", () => {
    expect(violations(JSON.stringify(older({ "script-sample": "x", "source-file": `${SITE}/club?code=abc`, "line-number": 3 })), HOST)).toEqual([
      { page: `${SITE}/club`, directive: "script-src-elem", blocked: "https://evil.example/x.js", at: `${SITE}/club:3`, sample: "x", mode: "enforce" },
    ]);
    expect(violations(JSON.stringify([newer(), newer({ blockedURL: "https://evil.example/a?token=secret#x", sourceFile: undefined })]), HOST)).toEqual([
      { page: `${SITE}/club`, directive: "script-src-attr", blocked: "inline", at: `${SITE}/club:7`, sample: "alert(1)", mode: "report" },
      { page: `${SITE}/club`, directive: "script-src-attr", blocked: "https://evil.example/a", at: "", sample: "alert(1)", mode: "report" },
    ]);
  });
  it("reads Safari's: one alone, not a list, with the port written out", () => {
    const body = JSON.stringify(newer({ documentURL: "https://micromobility.sa:443/club?lang=ar", blockedURL: "https://evil.example:443/x.js?a=1", sourceFile: "https://micromobility.sa:443/_next/a.js" }));
    expect(violations(body, HOST)).toEqual([{ page: `${SITE}/club`, directive: "script-src-attr", blocked: "https://evil.example/x.js", at: `${SITE}/_next/a.js:7`, sample: "alert(1)", mode: "report" }]);
  });
  it("says the same refusal once, and nothing of another host's page, another kind of report, or no report at all", () => {
    expect(violations(JSON.stringify([newer(), newer(), newer()]), HOST)).toHaveLength(1);
    expect(violations(JSON.stringify([newer({ documentURL: "https://evil.example/" }), newer({}, "deprecation"), null, 7, "x", {}]), HOST)).toEqual([]);
    for (const body of ["", "not json", "null", "[]", "{}", "7", '{"csp-report":null}']) expect(violations(body, HOST), body).toEqual([]);
  });
  it("leaves out what is not the page's doing: extensions and in-app browsers", () => {
    for (const b of [{ blockedURL: "chrome-extension://abc/x.js" }, { sourceFile: "moz-extension://abc/x.js" }, { sourceFile: "safari-web-extension://abc/x.js" }, { sourceFile: "webkit-masked-url://hidden/" },
      { blockedURL: "https://connect.facebook.net:443/en_US/sdk.js" }, { sourceFile: "iabjs://x" }]) {
      expect(violations(JSON.stringify([newer(b)]), HOST), JSON.stringify(b)).toEqual([]);
    }
  });
});

describe("api/csp-report", () => {
  it("logs each refusal as a line and answers 204", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await POST(post([newer()], { "sec-fetch-site": "same-origin", "user-agent": "Browser/1" }));
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(logged(log)).toEqual([{ kind: "csp-report", page: `${SITE}/club`, directive: "script-src-attr", blocked: "inline", at: `${SITE}/club:7`, sample: "alert(1)", mode: "report", ua: "Browser/1" }]);
  });
  it("answers another site, a body that is no report and one too long the same way, and logs no page", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await POST(post([newer()], { origin: "https://evil.example" }))).status).toBe(204);
    expect((await POST(post("nonsense"))).status).toBe(204);
    expect(log).not.toHaveBeenCalled();
    expect((await POST(post([newer({ sample: "x".repeat(CSP_REPORT_MAX) })]))).status).toBe(204);
    expect(logged(log)).toEqual([{ kind: "csp-report", skipped: `a body over ${CSP_REPORT_MAX} bytes` }]);
  });
  it("logs five of one body at most, and none once the connection has used its minute", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const many = Array.from({ length: 9 }, (_, i) => newer({ lineNumber: i + 1 }));
    await POST(post(many));
    expect(log).toHaveBeenCalledTimes(5);
    log.mockClear();
    const within = vi.fn(async () => false);
    expect((await takeCspReport(post(many), within)).status).toBe(204);
    expect(within).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
  });
});
