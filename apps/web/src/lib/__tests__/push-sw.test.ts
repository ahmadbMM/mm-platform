import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A tap on a notification (public/sw.js): a tab of this site on a plain page is moved to the notification's page, and one
// in the middle of something typed or timed is left as it is, a new tab opening instead. Run here as the browser runs it.
const HOST = "https://micromobility.sa";
const SW = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");

type Tab = { url: string; focus: () => Promise<unknown>; navigate: (u: string) => Promise<void> };
/** Taps a notification that leads to /account with these pages open, and says where each tab is and what was opened. */
async function tap(...paths: string[]) {
  const on: Record<string, (e: unknown) => void> = {};
  const opened: string[] = [];
  const tabs = paths.map((p) => {
    const t: Tab = { url: HOST + p, focus: async () => t, navigate: async (u) => { t.url = u; } };
    return t;
  });
  const self = {
    location: { origin: HOST },
    addEventListener: (k: string, f: (e: unknown) => void) => { on[k] = f; },
    clients: { matchAll: async () => tabs, openWindow: async (u: string) => { opened.push(u.slice(HOST.length)); } },
  };
  new Function("self", SW)(self);
  let done: Promise<unknown> = Promise.resolve();
  on.notificationclick({ notification: { close: () => {}, data: { url: `${HOST}/account` } }, waitUntil: (p: Promise<unknown>) => { done = p; } });
  await done;
  return { at: tabs.map((t) => t.url.slice(HOST.length)), opened };
}

describe("a tap on a notification", () => {
  it("moves a tab on a plain page to the notification's page", async () => {
    for (const p of ["/", "/experiences", "/experiences/pool", "/experiences/pool/2026-12-26", "/experiences/pool/2026-12-26-2", "/store", "/ar/bookings"]) {
      expect(await tap(p), p).toEqual({ at: ["/account"], opened: [] });
    }
  });

  it("never moves a tab with something typed or timed in it: a new tab opens", async () => {
    for (const p of [
      "/experiences/pool/2026-12-26/book", "/experiences/pool/2026-12-26-2/book", "/ar/experiences/open-sports-day/2026-12-26-12/book", // a kind's later dates on one day
      "/signup", "/ar/signup", "/experiences/learn", "/pay/7", "/store/checkout", "/marketplace/sell", "/community", "/login",
    ]) {
      expect(await tap(p), p).toEqual({ at: [p], opened: ["/account"] });
    }
  });

  it("moves the plain tab when a busy one is open beside it", async () => {
    expect(await tap("/experiences/pool/2026-12-26-2/book", "/events")).toEqual({ at: ["/experiences/pool/2026-12-26-2/book", "/account"], opened: [] });
  });
});
