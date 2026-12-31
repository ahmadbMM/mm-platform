import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALE_CODES } from "@/i18n/locales";
import { LOST, OURS, lostSignal, netCode, netSay, netWord, oursTwo } from "@/lib/net-words";

// Two sentences for what did not go through (packages/net-words): "No connection" only when the device says so or the request
// never left it, our own trouble for everything else.
const at = (onLine: boolean, lang = "en") => { vi.stubGlobal("navigator", { onLine }); vi.stubGlobal("document", { documentElement: { lang } }); };
afterEach(() => { vi.unstubAllGlobals(); });

describe("the two sentences", () => {
  it("are there in every language of the site, as a heading and a line too", () => {
    for (const l of LOCALE_CODES) {
      expect(LOST[l], l).toBeTruthy();
      const [head, line] = oursTwo(l);
      expect(line, l).toBeTruthy();
      expect(head, l).not.toMatch(/[.。।۔]$/);
      expect(OURS[l].startsWith(head) && OURS[l].endsWith(line), l).toBe(true);
    }
    expect(oursTwo("xx")).toEqual(oursTwo("en"));
  });
  it("say no connection when the device has none, whatever failed", () => {
    at(false);
    expect(netWord()).toBe("No connection. Check your internet and try again.");
    expect(netSay("ours")).toBe(LOST.en);
  });
  it("say no connection when the request never left, in each browser's words for it", () => {
    at(true, "ar");
    for (const m of ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."]) expect(netWord(new TypeError(m)), m).toBe(LOST.ar);
    expect(netSay("ours", "offline")).toBe(LOST.ar);
    expect(netCode(new TypeError("Failed to fetch"))).toBe("offline");
  });
  it("call everything else our side: a refusal, a time that ran out, a slip in our own code", () => {
    at(true);
    expect(netWord()).toBe("Something went wrong on our side. Try again in a minute.");
    for (const e of [undefined, "network", "generic", new Error("500"), new DOMException("timed out", "TimeoutError"), new TypeError("Cannot read properties of undefined (reading 'x')"), new TypeError("a is not a function"), new TypeError("null is not an object")]) {
      expect(lostSignal(e), String(e)).toBe(false);
      expect(netCode(e)).toBe("network");
    }
  });
});
