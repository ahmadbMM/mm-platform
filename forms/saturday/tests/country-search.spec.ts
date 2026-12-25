import { test, expect } from '@playwright/test';

// The country pickers open a pop-up with a search box (forms/shared/country-search.js; the user, 2026-12-20: "add the
// same search to the website forms and everywhere it can be added, the country code and nationality"). The page's own
// nationality and dial-code selects are copied to the top of the page, so the test reaches them on any step.
test('the dial-code and nationality pickers search by name, English name or digits, and the form hears the pick', async ({ page }) => {
  await page.route(/supabase\.co|cloudflareinsights\.com/, (r) => r.abort());
  await page.goto('/saturday');
  // the static page has the search at once; the website's copy fetches it when a field beside a picker is first reached, once
  // its scripts are up (apps/web/src/lib/country-search-lazy.ts): reached here until the search is in
  await expect(async () => {
    await page.evaluate(() => document.getElementById('cc')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
    expect(await page.evaluate(() => [...document.querySelectorAll('style')].some((s) => s.textContent!.includes('.cpk-back')))).toBe(true);
  }).toPass();
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { _seen: string[] })._seen = []);
    for (const id of ['cc', 'nat']) {
      const s = (document.getElementById(id) as HTMLSelectElement).cloneNode(true) as HTMLSelectElement;
      s.id = 't-' + id; s.removeAttribute('name'); s.style.cssText = 'position:fixed;top:0;left:0;z-index:99;width:200px;height:44px;opacity:1;display:block';
      if (id === 'nat') s.style.top = '50px';
      s.addEventListener('change', () => seen.push(id + ':' + s.value));
      document.body.prepend(s);
    }
  });
  const cc = page.locator('#t-cc'), nat = page.locator('#t-nat'), pop = page.locator('.cpk');
  await cc.click();
  await expect(pop).toBeVisible();
  await expect(page.locator('.cpk-q')).toBeFocused();
  // Tab goes to the close button and back to the search box, never out of the pop-up
  await page.keyboard.press('Tab');
  await expect(page.locator('.cpk-x')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.cpk-q')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.cpk-x')).toBeFocused();
  await page.fill('.cpk-q', 'egy');
  await expect(page.locator('.cpk-opt').first()).toContainText('Egypt');
  await expect(page.locator('.cpk-opt').first()).toContainText('+20');
  await page.keyboard.press('Enter');
  await expect(pop).toHaveCount(0);
  await expect(cc).toHaveValue(/\+20$/);
  await cc.click();
  await page.fill('.cpk-q', '971');
  await expect(page.locator('.cpk-opt')).toHaveCount(1);
  await page.locator('.cpk-opt').click();
  await expect(cc).toHaveValue(/\+971$/);
  await nat.click();
  await page.fill('.cpk-q', 'saudi');
  await expect(page.locator('.cpk-opt')).toHaveCount(1);       // listed twice, found once
  await page.fill('.cpk-q', 'jord');
  await page.locator('.cpk-opt').first().click();
  await expect(nat).toHaveValue('Jordan');
  await nat.click();
  await page.fill('.cpk-q', 'zzzz');
  await expect(page.locator('.cpk-none')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await expect(nat).toHaveValue('Jordan');
  expect(await page.evaluate(() => (window as unknown as { _seen: string[] })._seen.map((x) => x.replace(/^cc:[A-Z]{2}/, 'cc:')))).toEqual(['cc:+20', 'cc:+971', 'nat:Jordan']);
});
