import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { workerUrl } from "../src/client/trusted";
import { CSP } from "../src/worker/headers";

// The page's one Trusted Types policy (src/client/trusted.ts), which the Worker's policy asks for.
const client = join(__dirname, "../src/client");
afterEach(() => { vi.unstubAllGlobals(); });

describe("the page's Trusted Types policy", () => {
  it("is the only one the page may make, and the page must use it", () => {
    expect(CSP).toContain("require-trusted-types-for 'script'");
    expect(CSP).toContain("trusted-types mm;");
  });
  it("makes the service worker's address, or leaves it as text in a browser without Trusted Types", () => {
    expect(workerUrl()).toBe("/sw.js");
    const createPolicy = vi.fn((_name: string, rules: { createScriptURL(s: string): string }) => rules);
    vi.stubGlobal("trustedTypes", { createPolicy });
    expect(workerUrl()).toBe("/sw.js");
    expect(createPolicy.mock.calls[0][0]).toBe("mm");
    expect(() => createPolicy.mock.calls[0][1].createScriptURL("https://elsewhere.example/x.js")).toThrow(TypeError);
  });
  it("is needed nowhere else: nothing turns text into HTML or a script's address", () => {
    for (const f of readdirSync(client)) {
      const src = readFileSync(join(client, f), "utf8");
      expect(src, f).not.toMatch(/\.(innerHTML|outerHTML|srcdoc) *=|insertAdjacentHTML|createContextualFragment|DOMParser|document\.write|createElement\("script"\)|h\("script"/);
      for (const m of src.matchAll(/\.register\((\w*)/g)) expect(m[1], f).toBe("workerUrl");
    }
  });
});
