import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import proxy, { askLower, communityTarget, config, formAddress, lowerAddress, SITE_FORMS } from "../../proxy";
import { resetSiteContent } from "../site";

// The addresses carry no language (i18n/routing.ts). These run the real proxy on requests as a
// browser sends them; there is no database here, so nothing staff set is read and the site is
// Coming Soon: every page but / is sent back to it.
const SITE = "https://micromobility.sa";
const call = (path: string, headers: Record<string, string> = {}) => proxy(new NextRequest(SITE + path, { headers }));
const rewrittenTo = (res: Response) => new URL(res.headers.get("x-middleware-rewrite") || "").pathname;
const redirectedTo = (res: Response) => {
  const u = new URL(res.headers.get("location") || "");
  return u.pathname + u.search;
};
const langCookie = (res: Response) => (res.headers.get("set-cookie") || "").match(/NEXT_LOCALE=(\w+)/)?.[1] ?? null;

describe("an address without a language", () => {
  it("shows / in English when nothing says otherwise, at the address as typed", async () => {
    const res = await call("/");
    expect(res.status).toBe(200);
    expect(rewrittenTo(res)).toBe("/en");
  });
  it("follows the browser's language, then the language the visitor picked", async () => {
    expect(rewrittenTo(await call("/", { "accept-language": "ar-SA,ar;q=0.9" }))).toBe("/ar");
    expect(rewrittenTo(await call("/", { "accept-language": "ar", cookie: "NEXT_LOCALE=en" }))).toBe("/en");
    expect(rewrittenTo(await call("/", { cookie: "NEXT_LOCALE=ar" }))).toBe("/ar");
  });
  it("sends no Link header: the page's own <link rel=alternate> tags name its languages (lib/seo.ts)", async () => {
    expect((await call("/")).headers.get("link")).toBeNull();
    expect((await call("/?tag=news")).headers.get("link")).toBeNull();
  });
});

describe("?lang=", () => {
  it("shows the page in that language at the same address, and remembers it for a year", async () => {
    const res = await call("/?lang=ar", { cookie: "NEXT_LOCALE=en" });
    expect(res.status).toBe(200);
    expect(rewrittenTo(res)).toBe("/ar");
    expect(langCookie(res)).toBe("ar");
    expect(res.headers.get("set-cookie")).toMatch(/Max-Age=31536000/i);
  });
  it("keeps the language when the page sends the visitor elsewhere", async () => {
    const res = await call("/club?lang=ar");
    expect(res.status).toBe(307);
    expect(redirectedTo(res)).toBe("/");
    expect(langCookie(res)).toBe("ar");
  });
  it("ignores a language the site does not have", async () => {
    const res = await call("/?lang=xx", { "accept-language": "en", cookie: "NEXT_LOCALE=ar" });
    expect(rewrittenTo(res)).toBe("/ar");
    expect(langCookie(res)).toBeNull();
  });
});

describe("the old /en and /ar addresses", () => {
  it("go to the same page without the language, switching to it", async () => {
    for (const [from, lang] of [["/en", "en"], ["/ar", "ar"], ["/ar/", "ar"]]) {
      const res = await call(from, { cookie: `NEXT_LOCALE=${lang === "ar" ? "en" : "ar"}` });
      expect(res.status, from).toBe(307);
      expect(redirectedTo(res), from).toBe("/");
      expect(langCookie(res), from).toBe(lang);
    }
  });
  it("keep a page's language on the way back to Coming Soon", async () => {
    const res = await call("/ar/club");
    expect(res.status).toBe(307);
    expect(redirectedTo(res)).toBe("/ar");
  });
});

describe("while the site is Coming Soon", () => {
  it("sends every other page to /", async () => {
    for (const p of ["/club", "/about", "/journal/x", "/login"]) {
      const res = await call(p);
      expect(res.status, p).toBe(307);
      expect(redirectedTo(res), p).toBe("/");
    }
  });
  it("still opens the staff preview, at its new and its old address", async () => {
    const res = await call("/preview");
    expect(res.status).toBe(200);
    expect(rewrittenTo(res)).toBe("/en/preview");
    const old = await call("/ar/preview");
    expect(redirectedTo(old)).toBe("/preview");
    expect(langCookie(old)).toBe("ar");
  });
  it("still sends a bike tag's /?bike= to its page", async () => {
    const res = await call("/?bike=42");
    expect(res.status).toBe(307);
    expect(redirectedTo(res)).toBe("/bikes/42");
  });
  it("keeps the language asked for when it sends /?bike= to the bike's page", async () => {
    expect(redirectedTo(await call("/?bike=42&lang=ar"))).toBe("/bikes/42?lang=ar");
    expect(redirectedTo(await call("/?bike=042&lang=xx"))).toBe("/bikes/42");
  });
  it("still opens a fleet bike's tag page, in the language asked for", async () => {
    // A rider tapping a sticker must reach the bike whatever the site's state (the Bikes page
    // itself is a switched page and goes back to Home like the others).
    for (const p of ["/bikes/42", "/bikes/000001/", "/bikes/999999"]) {
      const res = await call(p);
      expect(res.status, p).toBe(200);
      expect(rewrittenTo(res), p).toBe(`/en${p.replace(/\/$/, "")}`);
    }
    const ar = await call("/bikes/42?lang=ar");
    expect(rewrittenTo(ar)).toBe("/ar/bikes/42");
    expect(langCookie(ar)).toBe("ar");
    for (const p of ["/bikes", "/bikes/road", "/bikes/road/42", "/bikes/1234567"]) {
      const res = await call(p);
      expect(res.status, p).toBe(307);
      expect(redirectedTo(res), p).toBe("/");
    }
  });
  it("still opens the Learn to ride sign-up, in the language asked for", async () => {
    // Usable now, the way the registration forms are (owner, 2026-09-28): the page stands alone
    // while the site is closed. The rest of Experiences stays behind Coming Soon.
    for (const p of ["/experiences/learn", "/experiences/learn/"]) {
      const res = await call(p);
      expect(res.status, p).toBe(200);
      expect(rewrittenTo(res), p).toBe("/en/experiences/learn");
    }
    const ar = await call("/experiences/learn?lang=ar");
    expect(ar.status).toBe(200);
    expect(rewrittenTo(ar)).toBe("/ar/experiences/learn");
    expect(langCookie(ar)).toBe("ar");
    expect(rewrittenTo(await call("/experiences/learn", { cookie: "NEXT_LOCALE=zh" }))).toBe("/zh/experiences/learn");
    const old = await call("/ar/experiences/learn");
    expect(old.status).toBe(307);
    expect(redirectedTo(old)).toBe("/experiences/learn");
    expect(langCookie(old)).toBe("ar");
    for (const p of ["/experiences", "/experiences/", "/experiences/learning", "/experiences/learn/more", "/experiences/x", "/learn"]) {
      const res = await call(p);
      expect(res.status, p).toBe(307);
      expect(redirectedTo(res), p).toBe("/");
    }
  });
  it("still opens the Ask pages: the list, a page of questions and its big screen, links shared in a chat and shown on a screen", async () => {
    for (const p of ["/ask", "/ask/", "/ask/farm-ideas", "/ask/farm-ideas/", "/ask/q4", "/ask/farm-ideas/screen", "/ask/farm-ideas/screen/"]) {
      const res = await call(p);
      expect(res.status, p).toBe(200);
      expect(rewrittenTo(res), p).toBe(`/en${p.replace(/\/$/, "")}`);
    }
    // the screen's key, a staff preview's key and the question the screen is on ride along
    expect(rewrittenTo(await call("/ask/farm-ideas/screen?k=Ab3_x-9&q=12"))).toBe("/en/ask/farm-ideas/screen");
    expect(rewrittenTo(await call("/ask/farm-ideas?k=Ab3_x-9"))).toBe("/en/ask/farm-ideas");
    const ar = await call("/ask/farm-ideas?lang=ar");
    expect(rewrittenTo(ar)).toBe("/ar/ask/farm-ideas");
    expect(langCookie(ar)).toBe("ar");
    expect(rewrittenTo(await call("/ask", { cookie: "NEXT_LOCALE=ur" }))).toBe("/ur/ask");
    expect(rewrittenTo(await call("/ask/farm-ideas/screen?k=abcdef", { "accept-language": "ar-SA,ar;q=0.9" }))).toBe("/ar/ask/farm-ideas/screen");
    const old = await call("/ar/ask/farm-ideas");
    expect(old.status).toBe(307);
    expect(redirectedTo(old)).toBe("/ask/farm-ideas");
    expect(langCookie(old)).toBe("ar");
    // nothing else under or beside it: an address that is not a list, a page or a screen stays behind Coming Soon
    for (const p of ["/asking", "/ask-us", "/ask/farm-ideas/more", "/ask/farm-ideas/screen/2", "/ask/farm_ideas", "/ask/-farm", "/ask/farm--ideas", "/ask/farm-ideas/screen2"]) {
      const res = await call(p);
      expect(res.status, p).toBe(307);
      expect(redirectedTo(res), p).toBe("/");
    }
  });
  it("reads an Ask address typed with capitals as the same address in lower case, its key untouched", async () => {
    for (const [from, to] of [["/Ask", "/ask"], ["/ASK/", "/ask/"], ["/Ask/Farm-Ideas", "/ask/farm-ideas"], ["/ask/Farm-Ideas/Screen?k=Ab3_X&q=7", "/ask/farm-ideas/screen?k=Ab3_X&q=7"], ["/ASK?lang=ar", "/ask?lang=ar"]]) {
      const res = await call(from);
      expect(res.status, from).toBe(307);
      expect(redirectedTo(res), from).toBe(to);
    }
    expect(askLower("/ask/farm-ideas")).toBeNull();
    expect(askLower("/Asking")).toBeNull();
    expect(askLower("/About")).toBeNull();
  });
  it("still opens the Privacy Notice, which the sign-up and the forms link to", async () => {
    for (const p of ["/privacy", "/privacy/"]) {
      const res = await call(p);
      expect(res.status, p).toBe(200);
      expect(rewrittenTo(res), p).toBe("/en/privacy");
    }
    expect(rewrittenTo(await call("/privacy?lang=ar"))).toBe("/ar/privacy");
    for (const p of ["/privacy/more", "/privacy.html", "/privacyx"]) expect((await call(p)).status, p).not.toBe(200);
  });
});

describe("a staff phone tapping a bike's chip", () => {
  // The staff app writes mm_staff_tap=1 for micromobility.sa on the phones it is signed in on.
  const staff = { cookie: "NEXT_LOCALE=ar; mm_staff_tap=1" };
  it("goes to the staff app with the bike's number, never kept by a cache", async () => {
    for (const [p, to] of [["/bikes/42", "42"], ["/bikes/042/", "42"], ["/bikes/999999", "999999"], ["/?bike=042", "42"], ["/bikes/42?lang=ar", "42"]]) {
      const res = await call(p, staff);
      expect(res.status, p).toBe(307);
      expect(res.headers.get("location"), p).toBe(`https://staff.micromobility.sa/?bike=${to}`);
      expect(res.headers.get("cache-control"), p).toBe("private, no-store");
    }
  });
  it("a rider's phone, or any other value, still gets the bike's page", async () => {
    for (const cookie of ["", "mm_staff_tap=", "mm_staff_tap=0", "mm_staff_tap=true", "xmm_staff_tap=1"]) {
      const res = await call("/bikes/42", cookie ? { cookie } : {});
      expect(res.status, cookie).toBe(200);
      expect(rewrittenTo(res), cookie).toBe("/en/bikes/42");
    }
    expect(redirectedTo(await call("/?bike=42", { cookie: "mm_staff_tap=0" }))).toBe("/bikes/42");
  });
  it("only a bike's number is sent on: other pages open as they would for anyone", async () => {
    for (const p of ["/", "/bikes", "/bikes/road", "/bikes/1234567", "/?bike=abc", "/club?bike=42"]) {
      const res = await call(p, staff);
      expect(res.headers.get("location") || "", p).not.toContain("staff.micromobility.sa");
    }
  });
});

describe("once the site is open", () => {
  // What staff set, as the database answers it: Coming Soon off, the Club page switched on and
  // the Experiences page not (Website > Pages).
  beforeEach(() => {
    resetSiteContent();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([{ key: "site.coming_soon", value: false }, { key: "page.club.visible", value: true }]), { status: 200, headers: { "content-type": "application/json" } })));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetSiteContent();
  });
  it("opens the Learn to ride sign-up while the Experiences page is switched off, and sends the rest of Experiences to Home", async () => {
    const res = await call("/experiences/learn");
    expect(res.status).toBe(200);
    expect(rewrittenTo(res)).toBe("/en/experiences/learn");
    for (const p of ["/experiences", "/experiences/other"]) {
      const off = await call(p);
      expect(off.status, p).toBe(307);
      expect(redirectedTo(off), p).toBe("/");
    }
    expect(rewrittenTo(await call("/club"))).toBe("/en/club"); // the site is open: a page staff switched on opens
    expect((await call("/club")).headers.get("x-mm-no-page-cache")).toBeNull(); // known state: the edge may keep it
  });
  it("sends a page staff switched off to its stand-in, in the language asked for", async () => {
    // this content has the Club on and Help off: /workshop and /about have no live stand-in
    const to = async (p: string) => redirectedTo(await call(p));
    expect(await to("/ambassadors")).toBe("/club");
    expect(await to("/bikes/road")).toBe("/store");
    expect(await to("/terms")).toBe("/privacy");
    expect(await to("/about")).toBe("/");
    const ar = await call("/bikes?lang=ar");
    expect(redirectedTo(ar)).toBe("/store");
    expect(langCookie(ar)).toBe("ar"); // the shop then opens in Arabic (storeTarget reads it)
  });
  it("marks a page drawn with no state ever read, so the edge never keeps that Coming Soon", async () => {
    resetSiteContent();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const res = await call("/");
    expect(res.headers.get("x-mm-no-page-cache")).toBe("1");
    // the pages that open whatever the state, and a form's page of the website, draw themselves from it too
    for (const p of ["/privacy", "/results", "/testimonials", "/experiences/learn", "/saturday"]) {
      resetSiteContent();
      expect((await call(p)).headers.get("x-mm-no-page-cache"), p).toBe("1");
    }
  });
});

describe("which addresses the proxy sees", () => {
  // The matcher as a plain regular expression, anchored the way Next.js anchors it.
  const seen = (p: string) => new RegExp(`^${config.matcher[0]}$`).test(p);
  it("sees every site page, those starting with b or api included, and the tag pages", () => {
    for (const p of ["/", "/business", "/business/fleet", "/bikes", "/bikes/42", "/bikes/road/carbon/x", "/apis", "/club", "/en/business"]) expect(seen(p), p).toBe(true);
  });
  it("leaves the tags' old address (next.config redirects it), the API and files alone", () => {
    for (const p of ["/b", "/b/42", "/api", "/api/preview", "/_next/static/x.js", "/site/logo.png", "/robots.txt"]) expect(seen(p), p).toBe(false);
  });
  it("sees the registration forms' addresses too (it decides whether the website's page or the form's own answers), never their files", () => {
    for (const p of ["/petromin", "/community/registration", "/defe", "/saturday", "/lockers", "/community", "/petrominx", "/Petromin", "/community/Registration", "/Defe", "/defense", "/Saturday", "/saturdays", "/Lockers", "/lockersx", "/farmhouse", "/Farmhouse", "/farmhousex"]) expect(seen(p), p).toBe(true);
    expect(seen("/community/registration/og-image.png")).toBe(false);
    expect(seen("/ask/og-image.png")).toBe(false); // the Ask links' share picture: a file, never a page's slug
    // a locker's own tag comes here too: the proxy sends it on (lockers.test.ts)
    for (const p of ["/lockers/7", "/lockers/L7"]) expect(seen(p), p).toBe(true);
  });
});

describe("the registration forms' addresses", () => {
  // No database here, so the site reads as Coming Soon: a form opens all the same.
  it("draws the website's page for an old link with ?classic=1 (retired 2026-12-25)", async () => {
    for (const [p, to] of [["/lockers?classic=1&lang=ar&locker=7", "/ar/lockers"], ["/saturday?classic=1", "/en/saturday"], ["/community/registration?classic=1", "/en/community/registration"], ["/petromin?classic=1&lang=ur", "/ur/petromin"], ["/farmhouse?classic=1", "/en/farmhouse"]]) {
      const res = await call(p);
      expect(res.status, p).toBe(200);
      expect(res.headers.get("x-middleware-rewrite") ?? "", p).toContain(to);
      expect(res.headers.get("content-security-policy") ?? "", p).toContain("default-src 'self'");
    }
  });
  it("draws every form as a page of the website, whatever Coming Soon says", async () => {
    for (const [p, lang, to] of [["/community/registration", "en", "/community/registration"], ["/community/registration?lang=ar", "ar", "/community/registration"], ["/community/registration?code=x&lang=fr", "fr", "/community/registration"],
      ["/petromin", "en", "/petromin"], ["/petromin?lang=ur", "ur", "/petromin"], ["/petromin?lang=ja", "ja", "/petromin"],
      ["/saturday", "en", "/saturday"], ["/saturday?lang=zh", "zh", "/saturday"], ["/lockers", "en", "/lockers"], ["/lockers?lang=ar&locker=7", "ar", "/lockers"], ["/lockers?lang=bn", "bn", "/lockers"],
      ["/farmhouse", "en", "/farmhouse"], ["/farmhouse?lang=ar", "ar", "/farmhouse"], ["/farmhouse?lang=ja", "ja", "/farmhouse"]]) {
      const res = await call(p);
      expect(res.status, p).toBe(200);
      expect(res.headers.get("x-middleware-rewrite") ?? "", p).toContain(`/${lang}${to}`);
      // the site's security headers, which next.config.ts leaves these addresses' own pages to send (2026-11-09: none went out)
      expect(res.headers.get("content-security-policy") ?? "", p).toContain("default-src 'self'");
      expect(res.headers.get("strict-transport-security"), p).toBe("max-age=31536000");
    }
  });
  // micromobility.sa/dukan and /petromin-invite were pages for two days (2026-11-12); the owner turned them off on
  // 2026-11-13 ("turn it off"): Dukan's employees and Petromin's guests register on /petromin, and the old addresses
  // are no page at all. They answer as any address the site does not have, and never send anyone to /petromin.
  it("has no page at /dukan or /petromin-invite any more: they are treated as any unknown address", async () => {
    const unknown = await call("/no-such-page");
    for (const p of ["/Dukan", "/Petromin-Invite/"]) expect(redirectedTo(await call(p)), p).toBe(p.toLowerCase());
    for (const p of ["/dukan", "/dukan?lang=ar", "/dukan?classic=1", "/petromin-invite", "/petromin-invite/", "/petromin-invite?classic=1&lang=ar"]) {
      expect(formAddress(new URL(SITE + p).pathname), p).toBeNull();
      const res = await call(p);
      expect(res.status, p).toBe(unknown.status);
      expect(res.headers.get("x-middleware-next"), p).toBe(unknown.headers.get("x-middleware-next"));
      expect(res.headers.get("location") ?? "", p).not.toMatch(/petromin(?!-invite)/i);
      expect((res.headers.get("x-middleware-rewrite") ?? "").replace(/petromin-invite/gi, ""), p).not.toMatch(/petromin/i);
    }
    for (const f of ["/dukan", "/petromin-invite"]) expect(SITE_FORMS).not.toContain(f);
    expect(SITE_FORMS).toContain("/petromin");
  });
  it("send another spelling to the one real address, with its query", async () => {
    for (const [from, to] of [["/Petromin", "/petromin"], ["/PETROMIN/", "/petromin"], ["/community/Registration?lang=ar", "/community/registration?lang=ar"], ["/Saturday?lang=ar", "/saturday?lang=ar"], ["/SATURDAY/", "/saturday"], ["/FarmHouse?lang=ar", "/farmhouse?lang=ar"], ["/FARMHOUSE/", "/farmhouse"], ["/Lockers?lang=ar", "/lockers?lang=ar"], ["/LOCKERS/", "/lockers"]]) {
      const res = await call(from);
      expect(res.status, from).toBe(301);
      expect(redirectedTo(res), from).toBe(to);
    }
  });
});

describe("/defe, turned off", () => {
  // The user, 2026-11-09: "turn off defe page we don't need it anymore".
  it("sends any spelling of it to the Saturday ride's page, keeping only the language", async () => {
    for (const [from, to] of [["/defe", "/saturday"], ["/defe?lang=ar", "/saturday?lang=ar"], ["/Defe/", "/saturday"], ["/DEFE?code=ABC&lang=ja", "/saturday?lang=ja"], ["/defe?classic=1", "/saturday"], ["/defe?lang=xx", "/saturday"]]) {
      const res = await call(from);
      expect(res.status, from).toBe(307);
      expect(redirectedTo(res), from).toBe(to);
    }
  });
  it("leaves addresses that only start alike to the site", async () => {
    for (const p of ["/defense", "/defe/x", "/community/defe"]) expect((await call(p)).headers.get("location") ?? "", p).not.toContain("/saturday");
  });
});

describe("/store", () => {
  // No database here, so the shop's address is the site's own default (Website > Other addresses).
  it("opens the shop in Arabic, or in English when the visitor reads English", async () => {
    const to = async (path: string, headers: Record<string, string> = {}) => {
      const res = await call(path, headers);
      expect(res.status).toBe(307);
      return res.headers.get("location");
    };
    expect(await to("/store")).toBe("https://stepdragon.com.sa/ar");
    expect(await to("/store?lang=en")).toBe("https://stepdragon.com.sa/en");
    expect(await to("/store", { cookie: "NEXT_LOCALE=en" })).toBe("https://stepdragon.com.sa/en");
    expect(await to("/en/store")).toBe("https://stepdragon.com.sa/en");
    expect(await to("/ar/store", { cookie: "NEXT_LOCALE=en" })).toBe("https://stepdragon.com.sa/ar");
    // the site's other languages: the English shop (bug hunt 2026-11-18)
    expect(await to("/store", { cookie: "NEXT_LOCALE=fr" })).toBe("https://stepdragon.com.sa/en");
    expect(await to("/store?lang=hi")).toBe("https://stepdragon.com.sa/en");
    expect(await to("/store", { cookie: "NEXT_LOCALE=ar" })).toBe("https://stepdragon.com.sa/ar");
    expect(await to("/store", { cookie: "NEXT_LOCALE=xx" })).toBe("https://stepdragon.com.sa/ar");
    // a first visit follows the browser, as every page of the site does; the language picked here comes first
    expect(await to("/store", { "accept-language": "en-GB,en;q=0.9,ar;q=0.8" })).toBe("https://stepdragon.com.sa/en");
    expect(await to("/store", { "accept-language": "ar-SA,ar;q=0.9,en;q=0.8" })).toBe("https://stepdragon.com.sa/ar");
    expect(await to("/store", { "accept-language": "fr" })).toBe("https://stepdragon.com.sa/en");
    expect(await to("/store", { "accept-language": "*" })).toBe("https://stepdragon.com.sa/ar");
    expect(await to("/store", { "accept-language": "en", cookie: "NEXT_LOCALE=ar" })).toBe("https://stepdragon.com.sa/ar");
  });
});

describe("an address typed with capitals", () => {
  it("is the same page in lower case, its questions as written", async () => {
    const res = await call("/Experiences/Open-Sports-Day?ref=AbC");
    expect([res.status, redirectedTo(res)]).toEqual([308, "/experiences/open-sports-day?ref=AbC"]);
    expect(redirectedTo(await call("/CLUB"))).toBe("/club");
    expect(redirectedTo(await call("/B/42"))).toBe("/b/42"); // the tags' old address, which next.config sends on
  });
  it("leaves everything else alone: lower case, and what is written as %D8", () => {
    for (const p of ["/", "/experiences/yoga/2026-12-27", "/%D8%A7", "/%d8%a7"]) expect(lowerAddress(p), p).toBeNull();
    expect(lowerAddress("/%D8A")).toBe("/%D8a");
  });
});

describe("/community, the start of the form's address", () => {
  it("opens the Club, or the form while the Club is off or the site is closed", async () => {
    for (const p of ["/community", "/community/", "/en/community", "/ar/community"]) expect([communityTarget(p, true), communityTarget(p, false)], p).toEqual(["/club", "/community/registration"]);
    for (const p of ["/community/registration", "/communityx", "/club"]) expect(communityTarget(p, true), p).toBeNull();
    const res = await call("/community?lang=ar"); // Coming Soon here: the form opens whatever the site's state
    expect([res.status, redirectedTo(res), langCookie(res)]).toEqual([307, "/community/registration", "ar"]);
  });
  it("sends the site's own shopping pages to the shop while the store is closed, but never an order or Track order", async () => {
    for (const p of ["/store/", "/store/cart", "/store/checkout", "/store/da54"]) {
      const res = await call(p);
      expect(res.status, p).toBe(307);
      expect(res.headers.get("location"), p).toBe("https://stepdragon.com.sa/ar");
    }
    for (const p of ["/store/order/1001?k=abc", "/store/track", "/storefront"]) {
      expect(String((await call(p)).headers.get("location")), p).not.toContain("stepdragon");
    }
  });
});

describe("the site's own store", () => {
  const content = (rows: { key: string; value: unknown }[]) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(rows), { status: 200, headers: { "content-type": "application/json" } })));
  beforeEach(() => {
    resetSiteContent();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetSiteContent();
  });
  it("opens /store and everything under it once staff open it with payments on", async () => {
    content([{ key: "site.coming_soon", value: false }, { key: "store.open", value: true }, { key: "pay.enabled", value: true }]);
    for (const p of ["/store", "/store/cart", "/store/da54", "/store/checkout"]) {
      const res = await call(p, { cookie: "NEXT_LOCALE=en" });
      expect(res.status, p).toBe(200);
      expect(rewrittenTo(res), p).toBe(`/en${p}`);
    }
  });
  it("keeps forwarding to the shop while payments are off", async () => {
    content([{ key: "site.coming_soon", value: false }, { key: "store.open", value: true }, { key: "pay.enabled", value: false }]);
    expect((await call("/store")).headers.get("location")).toBe("https://stepdragon.com.sa/ar");
  });
});

describe("www.micromobility.sa", () => {
  it("moves every address to micromobility.sa for good, path and query kept", async () => {
    for (const path of ["/", "/club?lang=ar", "/bikes/42", "/account?handoff=done", "/en/about"]) {
      const res = await proxy(new NextRequest(`https://www.micromobility.sa${path}`));
      expect(res.status, path).toBe(301);
      expect(res.headers.get("location"), path).toBe(`https://micromobility.sa${path}`);
    }
    // anything but GET and HEAD keeps its method (a 301 would turn it into a GET)
    expect((await proxy(new NextRequest("https://www.micromobility.sa/account", { method: "POST" }))).status).toBe(308);
    // the site itself, and staging, are left alone
    expect((await call("/")).status).toBe(200);
    expect((await proxy(new NextRequest("https://staging.micromobility.sa/"))).headers.get("location")).toBeNull();
  });
});

describe("the Saturday ride's posters (printed: these addresses never change)", () => {
  const APP = "https://experiences.micromobility.sa/my-bookings";
  const go = async (path: string) => {
    const { default: run } = await import("../../proxy");
    const { NextRequest } = await import("next/server");
    const res = await run(new NextRequest("https://micromobility.sa" + path));
    return [res.status, res.headers.get("location"), res.headers.get("cache-control")];
  };
  it("opens the booking app's check-in, route and rating", async () => {
    expect(await go("/ride/check-in?satci=MM-SAT-08CDA3C4")).toEqual([307, APP + "?satci=MM-SAT-08CDA3C4", "private, no-store"]);
    expect(await go("/ride/route")).toEqual([307, APP + "?route=saturday", "private, no-store"]);
    expect(await go("/ride/feedback")).toEqual([307, APP + "?rate=saturday", "private, no-store"]);
  });
  it("reads capitals and a closing slash, keeps the language, and passes on no other text", async () => {
    expect((await go("/Ride/Route/?lang=ar"))[1]).toBe(APP + "?route=saturday&lang=ar");
    expect((await go("/ride/check-in?satci=%3Cb%3E&to=https://x.sa"))[1]).toBe(APP);
  });
  it("the poster's check-in link is one the ticket's scanner reads", async () => {
    const { selfCiCode } = await import("../sat-selfci");
    expect(selfCiCode("https://micromobility.sa/ride/check-in?satci=MM-SAT-08CDA3C4")).toBe("MM-SAT-08CDA3C4");
  });
});
