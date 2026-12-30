import { expect, test } from "@playwright/test";

// The strict policy for scripts, in force (apps/web/src/lib/csp-nonce.ts, STRICT_CSP=enforce). The front Worker puts it on
// every page of micromobility.sa, and `next start` has no front, so each page is given it here as the front gives it: one
// nonce on its scripts and on their preloads, and its own policy with that nonce in place of 'unsafe-inline'. The page
// must then come up, its scripts answer a tap, and nothing of its own be refused, while markup put into it later runs
// nothing. A script or an on...= attribute the policy would refuse fails here, before it is refused on the live site.
const NONCE = "c3RyaWN0IHBvbGljeSBzcGVj";
const OWN = "script-src 'self' 'unsafe-inline'";
const STRICT = `script-src-attr 'none'; script-src 'nonce-${NONCE}' 'strict-dynamic' 'self'`;

for (const path of ["/", "/club", "/experiences", "/signup", "/account", "/live", "/bookings", "/leaderboard", "/results", "/bikes", "/about", "/experiences/learn", "/ambassadors", "/business", "/help", "/saturday", "/lockers", "/farmhouse", "/petromin", "/community/registration"]) {
  test(`${path} works under the strict policy for scripts`, async ({ page }) => {
    test.skip(test.info().project.name !== "desktop", "the policy is the same on a phone");
    const refused: string[] = [];
    page.on("console", (m) => { if (m.text().startsWith("refused: ")) refused.push(m.text().slice(9)); });
    await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => { if (e.effectiveDirective.startsWith("script-src")) console.log(`refused: ${e.effectiveDirective} ${e.blockedURI}`); }));
    await page.route(/supabase\.co|cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
    let policy = "";
    await page.route((url) => url.pathname === path, async (route) => {
      if (route.request().resourceType() !== "document") return route.fallback();
      const res = await route.fetch();
      const headers = Object.fromEntries(Object.entries(res.headers()).filter(([name]) => name !== "content-encoding" && name !== "content-length"));
      policy = headers["content-security-policy"] ?? "";
      headers["content-security-policy"] = policy.replace(OWN, STRICT);
      const html = await res.text();
      await route.fulfill({ response: res, headers, body: html.replace(/<script(?=[\s>])/g, `<script nonce="${NONCE}"`).replace(/<link(?=[^>]* as="script")/g, `<link nonce="${NONCE}"`) });
    });
    await page.goto(`${path}?lang=en`);
    expect(policy).toContain(OWN);
    const menu = page.locator("#mm-lang-menu");
    await expect(async () => {
      if (!(await menu.isVisible())) await page.locator(".mm-nav-globe").click();
      await expect(menu).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    expect(refused).toEqual([]);
    await page.evaluate(() => { const box = document.createElement("div"); box.innerHTML = '<img src="/no-such-picture.png" onerror="window.loose = 1">'; document.body.append(box); });
    await expect.poll(() => refused.length).toBeGreaterThan(0);
    expect([...new Set(refused)]).toEqual(["script-src-attr inline"]);
    expect(await page.evaluate(() => "loose" in window)).toBe(false);
  });
}
