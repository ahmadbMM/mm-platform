import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CSP } from "../src/worker/headers";

// The page's one Trusted Types policy (src/client/trusted.ts), which the Worker's policy asks for.
const client = join(__dirname, "../src/client");
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("the page's Trusted Types policy", () => {
  it("is the only one the page may make, and the page must use it", () => {
    expect(CSP).toContain("require-trusted-types-for 'script'");
    expect(CSP).toContain("trusted-types mm;");
  });
  it("is made once, and passes a script's address only when it is one of ours", async () => {
    const createPolicy = vi.fn((_name: string, rules: object) => rules);
    vi.stubGlobal("trustedTypes", { createPolicy });
    const { certHtml, ownScript } = await import("../src/client/trusted");
    expect([ownScript("/sw.js"), ownScript("/vendor/jsqr-1.4.0.min.js"), certHtml("<p>1</p>")]).toEqual(["/sw.js", "/vendor/jsqr-1.4.0.min.js", "<p>1</p>"]);
    expect(() => ownScript("https://elsewhere.example/x.js" as "/sw.js")).toThrow(TypeError);
    expect(createPolicy.mock.calls.map(([name]) => name)).toEqual(["mm"]);
  });
  it("leaves the text as it is in a browser without Trusted Types", async () => {
    vi.stubGlobal("trustedTypes", undefined);
    const { certHtml, ownScript } = await import("../src/client/trusted");
    expect([ownScript("/sw.js"), certHtml("<p>1</p>")]).toEqual(["/sw.js", "<p>1</p>"]);
  });
  it("is asked at every place that turns text into HTML or a script's address", () => {
    for (const f of readdirSync(client)) {
      const src = readFileSync(join(client, f), "utf8");
      expect(src, f).not.toMatch(/\.(innerHTML|outerHTML) *=|insertAdjacentHTML|createContextualFragment|DOMParser/);
      for (const m of src.matchAll(/document\.write\((\w+)|\.register\((\w*)|\bs\.src = (\w*)/g)) expect(m[1] ?? m[2] ?? m[3], f).toMatch(/^(certHtml|ownScript)$/);
    }
  });
});
