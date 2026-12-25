import { test, expect } from "@playwright/test";

// The line at the top while the next page is on its way (components/site/GoLine.tsx; the owner, 2026-12-25).
test.beforeEach(async ({ page }) => {
  await page.route(/supabase\.co|cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
});

for (const lang of ["en", "ar"] as const) {
  test(`a slow page is announced at the top, and the line goes when it is there (${lang})`, async ({ page }) => {
    await page.goto(`/privacy?lang=${lang}`, { waitUntil: "networkidle" });
    await expect(page.locator(".mm-go")).toHaveCount(0);
    // with a question: an address that is never fetched ahead (lib/ahead.ts), which would be there at once
    await page.route(/\/about/, async (r) => { await new Promise((done) => setTimeout(done, 2000)); await r.continue(); });
    // a page on its way out answers no question from here, so it writes down what it shows for the next one to read
    await page.evaluate(() => {
      const a = document.createElement("a"); a.href = "/about?x=1"; a.id = "go"; a.textContent = "About"; document.querySelector("main")!.prepend(a);
      a.addEventListener("click", () => setTimeout(() => {
        const r = document.querySelector(".mm-go")?.getBoundingClientRect();
        sessionStorage.setItem("go", JSON.stringify(r ? { w: r.width, from: r.left < 1 ? "left" : "right" } : null));
      }, 1000));
    });
    await page.locator("#go").click({ noWaitAfter: true });
    await expect(page).toHaveURL(/\/about/);
    const seen = await page.evaluate(() => JSON.parse(sessionStorage.getItem("go") || "null"));
    expect(seen?.w).toBeGreaterThan(40);
    expect(seen?.from).toBe(lang === "ar" ? "right" : "left"); // it runs the way the page reads
    await expect(page.locator(".mm-go")).toHaveCount(0);
  });
}

test("a link that stays on the page does not start it", async ({ page }) => {
  await page.goto("/privacy", { waitUntil: "networkidle" });
  await page.evaluate(() => { const a = document.createElement("a"); a.href = "#mm-main"; a.id = "go"; a.textContent = "Here"; document.querySelector("main")!.prepend(a); });
  await page.locator("#go").click();
  await page.waitForTimeout(400);
  await expect(page.locator(".mm-go")).toHaveCount(0);
});
