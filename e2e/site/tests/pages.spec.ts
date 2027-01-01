import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// Every page of the site opens, in English and in Arabic: the right language and direction, one
// heading, its search-engine tags, no script errors, and no serious accessibility problems (axe,
// WCAG 2.2 A/AA). An unknown address gets the site's own 404.
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const PAGES = ["/", "/about", "/club", "/experiences", "/experiences/learn", "/workshop", "/help", "/events", "/journal", "/business", "/ambassadors", "/gallery", "/routes", "/privacy", "/terms", "/account", "/bookings", "/bikes", "/live", "/testimonials", "/testimonials/write", "/leaderboard", "/results"];
// The account page, Bookings and the live ride map are private: no canonical address, never indexed.
const PRIVATE = new Set(["/account", "/bookings", "/live"]);

async function open(page: Page, path: string) {
  const errors: string[] = [];
  // The site's own errors only: an embedded third party (the Google Maps frame) is not ours to fail on.
  page.on("pageerror", (e) => { if (!/https?:\/\/(?!localhost)/.test(e.stack || "")) errors.push(e.message); });
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push(m.text()); });
  await page.route(/supabase\.co|cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  const res = await page.goto(path, { waitUntil: "networkidle" });
  return { res, errors };
}

async function axe(page: Page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run(d: Document, o: object): Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } };
    // Events' booking bar sticks to the bottom of the screen: whatever card stands at that height today reads as covered,
    // though a scroll clears it. It is measured in its own place, its buttons and the cards' alike (2027-01-01).
    document.querySelectorAll<HTMLElement>(".xa-bar").forEach((x) => { x.style.position = "static"; });
    const r = await w.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id} x${v.nodes.length}`);
  });
}

for (const lang of ["en", "ar"] as const) {
  for (const path of PAGES) {
    test(`${path} in ${lang}`, async ({ page }) => {
      const { res, errors } = await open(page, `${path}?lang=${lang}`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
      await expect(page.locator("h1:visible")).toHaveCount(1); // exactly one heading, on every screen
      if (!PRIVATE.has(path)) {
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`lang=${lang}$`));
        expect(await page.locator('link[rel="alternate"][hreflang]').count()).toBe(17);
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", "https://micromobility.sa/share/logo.png");
        // a shared link's card says the page's own title, without the company's name at its end (lib/seo.ts shareTitleOf)
        await expect(page.locator('meta[property="og:title"]')).not.toHaveAttribute("content", /[·|]\s*MicroMobility$/i);
      }
      expect(errors, "script errors").toEqual([]);
      expect(await axe(page), "serious accessibility problems").toEqual([]);
    });
  }
  test(`an unknown address in ${lang} is the site's own 404`, async ({ page }) => {
    const { res } = await open(page, `/no-such-page?lang=${lang}`);
    expect(res?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator(".pg-missing h1")).toBeVisible();
    await expect(page.locator("title")).toHaveCount(1); // one title and one robots tag (Next adds the noindex)
    await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
    // the ways on (2026-12-30): Book a ride, Help and WhatsApp, and the site's search open under them
    expect(await page.locator(".pg-missing .pg-actions a").evaluateAll((l) => l.map((a) => a.getAttribute("href")))).toEqual(["/experiences", "/help", expect.stringMatching(/^https:\/\/wa\.me\/\d+$/)]);
    await page.locator(".mm-search-in input").fill(lang === "ar" ? "ساعات العمل" : "opening hours");
    await expect(page.locator('.mm-search-in a[href="/#visit"]').first()).toBeVisible();
    // the keyboard's Search key closes the keyboard, and the results stay
    await page.locator(".mm-search-in input").press("Enter");
    await expect(page.locator(".mm-search-in input")).not.toBeFocused();
    await expect(page.locator('.mm-search-in a[href="/#visit"]').first()).toBeVisible();
    expect(await axe(page), "serious accessibility problems").toEqual([]);
  });
  // An address the proxy never sees (one segment with a dot) is never given a language: the
  // site-wide 404 (app/global-not-found.tsx), in the visitor's language, not Next's bare page.
  test(`an address no page answers, with a dot, is the site's own 404 in ${lang}`, async ({ page }) => {
    // the visitor's pick (the language cookie), as the page reads it first
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: lang, url: String(test.info().project.use.baseURL) }]);
    for (const path of ["/privacy.html", "/wp-login.php"]) {
      const { res } = await open(page, path);
      expect(res?.status(), path).toBe(404);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
      await expect(page.locator("h1")).toHaveText(lang === "ar" ? "الصفحة غير موجودة" : "Page not found");
      await expect(page.locator("title")).toHaveCount(1);
      await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
      expect(await axe(page), "serious accessibility problems").toEqual([]);
    }
  });
}

// What search engines read about the site itself (lib/structured-data.ts companyData): on Home alone.
test("Home tells search engines the site's name, the company and its branches", async ({ page }) => {
  await open(page, "/?lang=en");
  await expect(page).toHaveTitle(/^(\[Staging\] )?MicroMobility /);
  const data = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t) as Record<string, unknown>);
  // the second branch is there while staff name it
  expect(data.map((d) => d["@type"]).slice(0, 3)).toEqual(["WebSite", "Organization", "BikeStore"]);
  expect(data.slice(3).map((d) => d["@type"]).filter((t) => t !== "BikeStore")).toEqual([]);
  expect(data[0]).toMatchObject({ name: "MicroMobility", url: "https://micromobility.sa/", publisher: { "@id": data[1]["@id"] } });
});

test("the sitemap names every page in every language, and robots points to it", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("<loc>https://micromobility.sa/club?lang=ar</loc>");
  expect((xml.match(/hreflang="zh-Hans"/g) || []).length).toBeGreaterThan(10);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Sitemap: https://micromobility.sa/sitemap.xml");
});

// The fleet's NFC tag pages (components/bikes/FleetBike.tsx): the stickers hold /b/42, which now
// lives at /bikes/42; a sticker nobody has linked to a bike is told so, in the language asked for.
// The server reads the live fleet for this; the browser's own calls are blocked as everywhere.
test("a tag's old address goes to its new one, permanently", async ({ request }) => {
  const res = await request.get("/b/42", { maxRedirects: 0 });
  expect([301, 308]).toContain(res.status());
  expect(res.headers()["location"]).toMatch(/\/bikes\/42$/);
});

test("an unlinked tag gets the unrecognised-tag page, as a 404", async ({ page }) => {
  const { res, errors } = await open(page, "/bikes/999999?lang=en");
  expect(res?.status()).toBe(404);
  await expect(page).toHaveTitle(/recognise this tag/);
  await expect(page.locator("title")).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("h1:visible")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText(/recognise this tag/);
  await expect(page.getByText("micromobility.sa/bikes/999999")).toBeVisible();
  expect(errors, "script errors").toEqual([]);
});

test("an unknown catalogue address under /bikes is still the site's own 404", async ({ page }) => {
  const { res } = await open(page, "/bikes/no-such-category?lang=en");
  expect(res?.status()).toBe(404);
  await expect(page.locator(".pg-missing h1")).toBeVisible();
});

test("the staff preview's way in has a title and is never indexed", async ({ page }) => {
  await page.route("**/api/preview", (r) => r.fulfill({ status: 401, body: "{}" }));
  await open(page, "/preview?lang=en");
  // staging's build (MM_ENV=staging) starts every title with "[Staging] " (lib/staging.ts)
  await expect(page).toHaveTitle(/^(\[Staging\] )?Staff preview · MicroMobility$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

// The root layout only passes its children through (app/layout.tsx, for the 404 above the language
// layout): switching language from the header must still redraw the whole document - its language,
// its direction and its words - with no script errors.
// On a phone an English or Arabic page keeps the other of the two in the header, one tap away, and the whole list behind
// Language in the menu (the owner, 2026-12-25, card 40).
const languages = async (page: Page) => {
  if (await page.locator(".mm-nav-globe").isVisible()) return page.locator(".mm-nav-globe").click();
  await page.locator(".mm-nav-burger").click();
  await page.locator(".mm-sheet-lang").click();
};
test("the header's language menu switches the page's language and direction", async ({ page }) => {
  const { errors } = await open(page, "/about?lang=en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await languages(page);
  await page.locator('#mm-lang-menu [role="menuitemradio"][hreflang="ar"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".mm-nav-globe")).toHaveAttribute("aria-label", /العربية/);
  await expect(page.locator("h1:visible")).toHaveCount(1);
  // the Arabic page is a whole new document (see below): its globe answers once its scripts have run, as the first
  // page's had (open() waits the same way); clicked sooner, the menu never opened and the test timed out
  await page.waitForLoadState("networkidle");
  await languages(page);
  await page.locator('#mm-lang-menu [role="menuitemradio"][hreflang="de"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  // The menu's links name the old /<lang>/ address, which the proxy redirects, so Next's router
  // says it falls back to a whole page load - as it did before the root layout passed its children
  // through. Any other error fails the test.
  expect(errors.filter((e) => !/^Failed to fetch RSC payload for .*Falling back to browser navigation/.test(e)), "script errors").toEqual([]);
});

// The About page is the story and the two places since 2026-12-30 (the owner's pick 107): the contact card stands there only once
// staff switch it on (Pages > About > Contact), so its hours sign is not on the page as it comes.
for (const [lang, go] of [["en", "Directions"], ["ar", "الاتجاهات"]] as const) {
  test(`the About page names the places with their directions, and holds no contact card until staff switch it on, in ${lang}`, async ({ page }) => {
    const { errors } = await open(page, `/about?lang=${lang}`);
    await expect(page.locator(".ab-tour a", { hasText: go })).toHaveCount(2);
    await expect(page.locator("#contact, .hm-open")).toHaveCount(0);
    expect(errors, "script errors").toEqual([]);
  });
}

// The words typed are found in any order, and Arabic however it is spelled (lib/fold.ts, 2026-12-30: it looked for the exact letters)
for (const [lang, name, typed, first] of [["en", "Search", "booking cancel", "Can I cancel my booking?"], ["ar", "بحث", "الغاء حجز", "هل يمكنني إلغاء حجزي؟"]] as const) {
  test(`the header's search finds an answer by its words in ${lang}`, async ({ page }) => {
    const { errors } = await open(page, `/about?lang=${lang}`);
    await page.getByRole("button", { name, exact: true }).first().click();
    const box = page.getByRole("dialog", { name, exact: true });
    await box.getByRole("textbox").fill(typed);
    const hit = box.locator("a.mm-search-item").first();
    await expect(hit.locator("strong")).toHaveText(first);
    await expect(hit).toHaveAttribute("href", "/help#rides");
    await box.getByRole("textbox").fill("zzqq");
    await expect(box.locator("a")).toHaveCount(0);
    expect(errors, "script errors").toEqual([]);
  });
}

// The same part of the page in the other language, not its top (lib/keep-place.ts); a page not read yet stays at its top.
test("another language opens at the heading being read", async ({ page }) => {
  await open(page, "/privacy?lang=en");
  const sixth = page.locator("main :is(h1,h2,h3):visible").nth(5);
  await sixth.evaluate((h) => h.scrollIntoView({ block: "start" }));
  await languages(page);
  await page.locator('#mm-lang-menu [role="menuitemradio"][hreflang="ar"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect.poll(async () => Math.round((await sixth.boundingBox())?.y ?? 9999)).toBeLessThan(120);
  expect((await sixth.boundingBox())!.y).toBeGreaterThan(40);
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Home");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(10);
  await languages(page);
  await page.locator('#mm-lang-menu [role="menuitemradio"][hreflang="de"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(10);
});

// The header (2026-12-30): Book on every page but Experiences and the booking forms; the phone's menu ends with Help and WhatsApp, and holds the cart.
test("the header has Book, and the phone's menu reaches Help, WhatsApp and the store's cart", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/help?lang=en");
  await expect(page.locator(".mm-nav-book")).toBeVisible();
  await expect(page.locator(".mm-nav-cart")).toBeHidden();
  await page.locator(".mm-nav-burger").click();
  const rows = page.locator("#mm-nav-sheet :is(a, button):visible");
  await expect(rows.nth((await rows.count()) - 2)).toHaveAttribute("href", "/help");
  await expect(rows.last()).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+$/);
  // staging: with the site's own store open the cart is a page here, not the Salla store's in a tab of its own
  const carts = page.locator("#mm-nav-sheet .mm-sheet-cart");
  if (await page.locator(".mm-nav[data-own]").count()) await expect(carts.first()).toHaveAttribute("href", "/store/cart");
  else await expect(carts).toHaveAttribute("target", "_blank");
  for (const path of ["/experiences", "/lockers"]) {
    await open(page, `${path}?lang=en`);
    await expect(page.locator(".mm-nav-burger")).toBeVisible();
    await expect(page.locator(".mm-nav-book"), path).toHaveCount(0);
  }
});

test("pages send the security headers", async ({ request }) => {
  const h = (await request.get("/about?lang=en")).headers();
  // only the site itself and the staff page (its iPhone preview) may frame a page
  expect(h["content-security-policy"]).toContain("frame-ancestors 'self' https://staff.micromobility.sa;");
  expect(h["x-frame-options"]).toBeUndefined();
  expect(h["x-powered-by"]).toBeUndefined();
});
