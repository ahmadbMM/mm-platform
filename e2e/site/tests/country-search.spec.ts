import { test, expect } from "@playwright/test";

// Every country picker on the website opens a pop-up with a search box (components/site/CountrySearch.tsx, from
// forms/shared/country-search.js; the user, 2026-12-20: "add the same search to the website forms and everywhere it can be
// added, the country code and nationality"). Create account's dial-code picker (DialSelect) stands for them all.
for (const lang of ["en", "ar"] as const) {
  test(`create account: the dial-code picker searches by name, English name or digits (${lang})`, async ({ page }) => {
    await page.route(/supabase\.co|cloudflareinsights\.com|challenges\.cloudflare\.com/, (r) => r.abort());
    await page.goto(`/signup?lang=${lang}`, { waitUntil: "networkidle" });
    // the mobile is on the second screen (2026-12-30), after the names and the gender
    await page.fill("[data-su=first]", "Sara");
    await page.fill("[data-su=last]", "Harbi");
    await page.locator("[data-su=gender]").click();
    await page.locator("form.su-form .su-go").click();
    const cc = page.locator("form.su-form select").filter({ has: page.locator('option[value="+20"]') }).first();
    await expect(cc).toHaveValue("+966");
    const pop = page.locator(".cpk");
    await cc.click();
    await expect(pop).toBeVisible();
    await expect(page.locator(".cpk-q")).toBeFocused();
    await page.fill(".cpk-q", "egypt");                          // the English name, on either page
    await expect(page.locator(".cpk-opt").first()).toContainText(lang === "ar" ? "مصر" : "Egypt");
    await expect(page.locator(".cpk-opt").first()).toContainText("+20");
    await page.keyboard.press("Enter");
    await expect(pop).toHaveCount(0);
    await expect(cc).toHaveValue("+20");
    await cc.click();
    await page.fill(".cpk-q", "971");
    await expect(page.locator(".cpk-opt")).toHaveCount(1);
    await page.locator(".cpk-opt").click();
    await expect(cc).toHaveValue("+971");
    if (lang === "ar") {
      await cc.click();
      await page.fill(".cpk-q", "الأردن");
      await page.locator(".cpk-opt").first().click();
      await expect(cc).toHaveValue("+962");
    }
  });
}
