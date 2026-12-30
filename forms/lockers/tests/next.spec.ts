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
  await page.goto('/lockers?lang=' + lang);
}
async function look(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
  if (!DIR) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
}
const night = (go: string, note: string) => ({ full: { line: 'Open Sports Day · Sun 15 Nov · 7 PM · 57.50', go, href: '/experiences/circuit/2099-11-15/book', day: '2099-11-15', note } });
for (const [lang, go, note] of [['en', 'Book a circuit night', 'A locker can be added when booking.'], ['ar', 'حجز ليلة في الحلبة', 'يمكن إضافة خزانة عند الحجز.']] as const) {
  test(`no evening with lockers: one button, with no word of a locker that is not there (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, lang, night(go, note), { locker_evenings: { one: 10, both: 15, evenings: [] } });
    await expect(page.locator('#pick-next a')).toHaveText(go);
    await expect(page.locator('#pick-next')).not.toContainText(note);
    await look(page, `97-lockers-none-390-${lang}`);
  });
}
test('the page on its own offers nothing', async ({ page }) => {
  await open(page, 'en', null, { locker_evenings: { one: 10, both: 15, evenings: [] } });
  await expect(page.locator('#pick-next')).toBeHidden();
});
