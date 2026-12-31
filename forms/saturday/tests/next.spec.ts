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
  }, { lang, next });
  await page.route('**/rest/v1/rpc/*', (r) => r.fulfill(json(answers[r.request().url().split('/rpc/')[1].split('?')[0]] ?? [])));
  if (!next) await page.route('**/api/form-next*', (r) => r.abort()); // the website's page would offer its own
  await page.goto('/saturday?lang=' + lang);
}
async function look(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
  if (!DIR) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
}
const RIDE = { session_id: '2099-11-14', session_date: '2099-11-14', day: 'Saturday', bike_slots: '{"_time":"05:45 - 06:15","Road":10}', meet_url: null, title: null, status: 'open', opens_at: null, code_ok: null, code_open: null };
const WORDS: Record<string, { night: string; noCode: string; join: string; joinGo: string }> = {
  en: { night: 'Book a circuit night', noCode: 'No code?', join: 'The Saturday ride is a community ride. Applying takes a few minutes, and our team replies on WhatsApp.', joinGo: 'Join the community' },
  ar: { night: 'حجز ليلة في الحلبة', noCode: 'لا يوجد رمز؟', join: 'جولة السبت من جولات المجتمع. يستغرق التقديم دقائق، ويرد فريقنا عبر WhatsApp.', joinGo: 'الانضمام إلى المجتمع' },
};
const nextOf = (l: string, who = '') => { const w = WORDS[l]; const night = { line: 'Open Sports Day · Sun 15 Nov · 7 PM', go: w.night, href: '/experiences/circuit/2099-11-15/book' };
  return { full: night, noCode: { title: w.noCode, who, join: { line: w.join, go: w.joinGo, href: '/community/registration' }, ride: night } }; };

for (const [lang, width] of [['en', 390], ['ar', 390], ['en', 320], ['en', 1440]] as const) {
  test(`no code: three short lines, folded until asked for (${lang}, ${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, lang, nextOf(lang, lang === 'en' ? 'Codes go to community members.' : ''), { saturday_rides: [RIDE] });
    const d = page.locator('#no-code');
    await expect(d.locator('summary')).toHaveText(WORDS[lang].noCode);
    await expect(d.locator('a').first()).toBeHidden();
    await look(page, `139-saturday-landing-${width}-${lang}`);
    await d.locator('summary').click();
    await expect(d.locator('a')).toHaveCount(2);
    await expect(d.locator('a').first()).toHaveAttribute('href', '/community/registration');
    for (const h of await d.locator('a, summary').evaluateAll((x) => x.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
    await look(page, `98-saturday-nocode-${width}-${lang}`);
  });
}
for (const lang of ['en', 'ar']) {
  test(`no ride open: one button to a circuit night, said once (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, lang, nextOf(lang), { saturday_rides: [] });
    await expect(page.locator('#land-next a')).toHaveText(WORDS[lang].night);
    await look(page, `97-saturday-none-390-${lang}`);
  });
}
test('who gets a code is not said until staff write it, and the page on its own offers nothing', async ({ page }) => {
  await open(page, 'en', nextOf('en'), { saturday_rides: [RIDE] });
  await page.locator('#no-code summary').click();
  await expect(page.locator('#no-code')).not.toContainText('Codes go to');
  const own = await page.context().newPage();
  await open(own, 'en', null, { saturday_rides: [] });
  await expect(own.locator('#land-notice')).toBeVisible();
  await expect(own.locator('#no-code')).toBeHidden();
  await expect(own.locator('#land-next')).toBeHidden();
});
