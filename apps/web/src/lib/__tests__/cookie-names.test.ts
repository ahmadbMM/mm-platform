import { describe, expect, it } from "vitest";
import { ACCOUNT_COOKIE, HANDOFF_START_COOKIE, PENDING_COOKIE } from "../account-core";
import { BROWSER_NAMES, OLD_NAMES_UNTIL, browserCookies, siteCookies } from "../cookie-names";
import { HANDOFF_COOKIE } from "../handoff";

// The session cookies' names in a browser and on the site (lib/cookie-names.ts): the front Worker changes them on the
// way in and on the way out. The whole of it through the front: front.test.ts.
const SITE = "https://micromobility.sa";
const S1 = "c1~a1b2c3d4e5f6a7b8c9d0", S2 = "c2~zz9y8x7w6v5u4t3s2r1q";
const BEFORE = OLD_NAMES_UNTIL - 1, AFTER = OLD_NAMES_UNTIL;
const req = (cookie = "", init: RequestInit = {}) => new Request(`${SITE}/club`, { ...init, headers: cookie ? { cookie } : {} });
const seen = (cookie: string, now = AFTER) => siteCookies(req(cookie), now).headers.get("cookie");
const answer = (set: string[] = [], headers: Record<string, string> = {}) => {
  const h = new Headers({ "content-type": "application/json", ...headers });
  for (const c of set) h.append("set-cookie", c);
  return new Response("{}", { headers: h });
};
const PAGE = { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" };
const given = (cookie: string, res: Response, now = AFTER) => browserCookies(req(cookie), res, now).headers.getSetCookie();
const ATTR = "; HttpOnly; Secure; SameSite=Lax";

describe("the names", () => {
  it("cover every cookie that holds a session or lets one in, each with the prefix its path allows", () => {
    expect([...BROWSER_NAMES.keys()].sort()).toEqual([ACCOUNT_COOKIE, HANDOFF_COOKIE, HANDOFF_START_COOKIE, PENDING_COOKIE].sort());
    expect(BROWSER_NAMES.get(ACCOUNT_COOKIE)).toBe("__Host-mm_acct");
    expect(BROWSER_NAMES.get(HANDOFF_COOKIE)).toBe("__Host-mm_acct_next");
    expect(BROWSER_NAMES.get(PENDING_COOKIE)).toBe("__Secure-mm_pwd"); // sent to a few addresses: __Host- needs Path=/
    expect(BROWSER_NAMES.get(HANDOFF_START_COOKIE)).toBe("__Secure-mm_ho_go");
  });
});

describe("on the way in", () => {
  it("the site reads its own names, and every other cookie as it came", () => {
    expect(seen(`NEXT_LOCALE=ar; __Host-mm_acct=${S1}; mm_preview=a.b.c; __Host-mm_acct_next=${S2}`)).toBe(`NEXT_LOCALE=ar; mm_acct=${S1}; mm_preview=a.b.c; mm_acct_next=${S2}`);
    expect(seen(`__Secure-mm_pwd=${S1};__Secure-mm_ho_go=ab`)).toBe(`mm_pwd=${S1}; mm_ho_go=ab`);
    const plain = req("NEXT_LOCALE=ar; x=1");
    expect(siteCookies(plain, AFTER)).toBe(plain); // nothing to change: the same request
    expect(siteCookies(req(), AFTER).headers.get("cookie")).toBeNull();
  });
  it("a plain name is read until the change is over, and never beside the new one", () => {
    expect(seen(`mm_acct=${S1}; x=1`, BEFORE)).toBe(`mm_acct=${S1}; x=1`);
    expect(seen(`mm_acct=${S1}; x=1`, AFTER)).toBe("x=1");
    expect(seen(`mm_acct=${S1}`, AFTER)).toBeNull();
    // another host under micromobility.sa set the plain one: the rider's own session is the one read, whichever comes first
    for (const now of [BEFORE, AFTER]) {
      expect(seen(`mm_acct=${S2}; __Host-mm_acct=${S1}`, now)).toBe(`mm_acct=${S1}`);
      expect(seen(`__Host-mm_acct=${S1}; mm_acct=${S2}`, now)).toBe(`mm_acct=${S1}`);
    }
    expect(seen(`mm_acct=${S1}; mm_acct=${S2}`, BEFORE)).toBe(`mm_acct=${S1}`); // one of each name, the first as before
  });
  it("a name dressed up to look like one of them once it is read is dropped", () => {
    for (const bent of ["\u00a0mm_acct", "\u00a0__Host-mm_acct", "__Host-mm_acct\u00a0"]) {
      for (const now of [BEFORE, AFTER]) expect(seen(`${bent}=${S2}; x=1`, now), JSON.stringify(bent)).toBe("x=1");
    }
    expect(seen("mm_acct; x=1", BEFORE)).toBe("x=1"); // a name with no value, which Next would read over the real one
    expect(seen(`__host-mm_acct=${S2}`)).toBe(`__host-mm_acct=${S2}`); // another name altogether: the site knows none like it
  });
  it("keeps the method and the body", async () => {
    const out = siteCookies(req(`__Host-mm_acct=${S1}`, { method: "POST", body: "hello" }), AFTER);
    expect([out.method, out.url, await out.text()]).toEqual(["POST", `${SITE}/club`, "hello"]);
  });
});

describe("on the way out", () => {
  it("the browser is given its own names, what the cookie says and where it goes unchanged", () => {
    expect(given("", answer([`mm_acct=${S1}; Path=/; Max-Age=2592000${ATTR}`, `mm_acct_next=; Path=/; Max-Age=0${ATTR}`, "NEXT_LOCALE=ar; Path=/"]))).toEqual([
      `__Host-mm_acct=${S1}; Path=/; Max-Age=2592000${ATTR}`, `__Host-mm_acct_next=; Path=/; Max-Age=0${ATTR}`, "NEXT_LOCALE=ar; Path=/",
    ]);
    expect(given("", answer([`mm_pwd=${S1}; Path=/api/account; Max-Age=600${ATTR}`]))).toEqual([`__Secure-mm_pwd=${S1}; Path=/api/account; Max-Age=600${ATTR}`]);
    const same = answer(["NEXT_LOCALE=ar; Path=/"]);
    expect(browserCookies(req(`__Host-mm_acct=${S1}`), same, AFTER)).toBe(same); // nothing to change: the same answer
  });
  it("signing out, or in as someone else, takes a plain one the browser still held with it", () => {
    for (const now of [BEFORE, AFTER]) {
      expect(given(`mm_acct=${S1}`, answer([`mm_acct=; Path=/; Max-Age=0${ATTR}`]), now)).toEqual([`__Host-mm_acct=; Path=/; Max-Age=0${ATTR}`, `mm_acct=; Path=/; Max-Age=0${ATTR}`]);
    }
    expect(given(`mm_pwd=${S1}`, answer([`mm_pwd=; Path=/api/account; Max-Age=0${ATTR}`]))[1]).toBe(`mm_pwd=; Path=/api/account; Max-Age=0${ATTR}`);
  });
  it("a rider signed in before the change gets the new name with the next page, and with nothing else", () => {
    const moved = [`__Host-mm_acct=${S1}; Path=/; Max-Age=2592000${ATTR}`, `mm_acct=; Path=/; Max-Age=0${ATTR}`];
    expect(given(`mm_acct=${S1}`, answer([], PAGE), BEFORE)).toEqual(moved);
    expect(given(`mm_acct=${S1}`, answer(["NEXT_LOCALE=ar; Path=/"], PAGE), BEFORE)).toEqual(["NEXT_LOCALE=ar; Path=/", ...moved]);
    // not with the API's answers (one on its way when the rider signs out), nor one a shared cache may keep
    expect(given(`mm_acct=${S1}`, answer(), BEFORE)).toEqual([]);
    expect(given(`mm_acct=${S1}`, answer([], { ...PAGE, "cache-control": "public, max-age=300" }), BEFORE)).toEqual([]);
    // not over the new one, not for what is no session, not once the change is over
    expect(given(`mm_acct=${S2}; __Host-mm_acct=${S1}`, answer([], PAGE), BEFORE)).toEqual([]);
    expect(given("mm_acct=junk", answer([], PAGE), BEFORE)).toEqual([]);
    expect(given(`mm_acct=${S1}`, answer([], PAGE), AFTER)).toEqual([]);
  });
});
