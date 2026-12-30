import { test, expect, type Page } from '@playwright/test';

// What the website gives this page to offer when it cannot take somebody (window.MM_SITE_FORM.next, the site's
// lib/next-step.ts): lines and buttons already in the page's language. The page built on its own offers nothing.
// SHOTS=<dir> also saves a picture of each.
const DIR = process.env.SHOTS;
const json = (b: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, body: JSON.stringify(b) });
async function open(page: Page, lang: string, next: unknown, answers: Record<string, unknown>) {
  await page.addInitScript((s) => {
    const own = s as object; let site: object = { ...own };
    Object.defineProperty(window, 'MM_SITE_FORM', { get: () => site, set: (v: object) => { site = { ...v, ...own }; } });
  }, next ? { lang, next } : { lang });
  await page.route('**/rest/v1/rpc/*', (r) => r.fulfill(json(answers[r.request().url().split('/rpc/')[1].split('?')[0]] ?? [])));
  await page.goto('/farmhouse?lang=' + lang);
}
async function look(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
  if (!DIR) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
}
const NIGHT = { id: '2099-11-19-fh', date: '2099-11-19', day: 'Thursday', title: 'The Farmhouse Night', title_ar: 'ليلة فارم هاوس', time: '16:30 - 20:30', place: 'Farmhouse, Dhahban', place_ar: 'فارم هاوس، ذهبان', map: 'https://maps.app.goo.gl/farmhouse', ig: '', state: 'full', max: 4, held: null };
for (const [lang, go] of [['en', 'See other dates'], ['ar', 'عرض مواعيد أخرى']] as const) {
  test(`a full night: one button to the other dates (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, lang, { full: { line: '', go, href: '/experiences' } }, { farm_night: { ok: true, code: 'FARM2099', signed_in: false, nights: [NIGHT] } });
    await expect(page.locator('#go')).toBeEnabled();
    await expect(page.locator('#land-next')).toBeHidden();
    await page.fill('#code', 'farm2099');
    await page.click('#go');
    await expect(page.locator('#land-next a, #b-next a').first()).toHaveText(go);
    await look(page, `97-farmhouse-full-390-${lang}`);
  });
}
