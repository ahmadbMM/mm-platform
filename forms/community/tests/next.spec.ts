import { test, expect, type Page } from '@playwright/test';

// An application that was not approved, on its status page: when they may apply again (staff's own text) and what needs
// no membership, as the website gives it (window.MM_SITE_FORM.next.declined, the site's lib/next-step.ts).
// SHOTS=<dir> also saves a picture of each.
const DIR = process.env.SHOTS;
const TRACK = 'a1'.repeat(24);
const json = (b: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, body: JSON.stringify(b) });
async function open(page: Page, lang: string, status: string, declined?: unknown) {
  await page.addInitScript((s) => {
    const own = s as object; let site: object = { ...own };
    Object.defineProperty(window, 'MM_SITE_FORM', { get: () => site, set: (v: object) => { site = { ...v, ...own }; } });
  }, declined ? { lang, next: { declined } } : { lang });
  await page.route('**/rest/v1/**', (r) => r.fulfill(json(r.request().url().includes('/rpc/community_track')
    ? { ok: true, first: 'Karim', lang, status, sent_at: '2026-10-20T08:00:00Z', updated_at: null, decided_at: status === 'rejected' ? '2026-10-23T08:00:00Z' : null, fix: null, fix_done_at: null, ride: null } : [])));
  await page.goto(`/community/registration?track=${TRACK}&lang=${lang}`);
  await expect(page.locator('#track-steps li').nth(1)).toBeVisible();
}
const NEXT: Record<string, { again: string; title: string; steps: { line: string; go: string; href: string }[] }> = {
  en: { again: 'You can apply again after three months.', title: 'Open without a membership', steps: [{ line: 'Circuit nights\nOpen Sports Day · Sun 15 Nov · 7 PM', go: 'Book a circuit night', href: '/experiences/circuit/2099-11-15/book' }, { line: '', go: 'Learn to ride', href: '/experiences/learn' }] },
  ar: { again: 'يمكن التقديم مجددًا بعد ثلاثة أشهر.', title: 'متاح دون عضوية', steps: [{ line: 'ليالي الحلبة\nيوم الرياضة المفتوح · 7 م', go: 'حجز ليلة في الحلبة', href: '/ar/experiences/circuit/2099-11-15/book' }, { line: '', go: 'تعلّم ركوب الدراجة', href: '/ar/experiences/learn' }] },
};
for (const [lang, width] of [['en', 390], ['ar', 390], ['en', 320]] as const) {
  test(`not approved: when to apply again, a circuit night and the lessons (${lang}, ${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, lang, 'rejected', NEXT[lang]);
    await expect(page.locator('.tk-again')).toHaveText(NEXT[lang].again);
    await expect(page.locator('.tk-free a')).toHaveText(NEXT[lang].steps.map((x) => x.go));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (DIR) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${DIR}/99-declined-${width}-${lang}.png`, fullPage: true }); }
  });
}
test('nothing of it while an application waits, nor before staff write when to apply again', async ({ page }) => {
  await open(page, 'en', 'pending', NEXT.en);
  await expect(page.locator('.tk-again, .tk-free')).toHaveCount(0);
  const p = await page.context().newPage();
  await open(p, 'en', 'rejected', { again: '', title: '', steps: [] });
  await expect(p.locator('.tk-again, .tk-free')).toHaveCount(0);
});
