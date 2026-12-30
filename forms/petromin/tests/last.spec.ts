import { expect, test, type Page } from '@playwright/test';
import { agree, json, register } from './flow';

// "Same as last time": an employee who registered on this phone in the last 30 days picks the night, agrees, and is done.
const LAST = 'mm-petromin-last';
async function stub(page: Page) {
  const sent: Record<string, unknown>[] = [];
  const day = (n: number) => new Date(Date.now() + 3 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
  const night = (id: string, d: string) => ({ id, title: 'Petromin Night', start: `${d}T20:00:00+03:00`, end: `${d}T22:00:00+03:00` });
  await page.route('**/rest/v1/**', (r) => r.fulfill(json([])));
  await page.route('**/rest/v1/sessions**', (r) => r.fulfill(json([3, 10].map((n) => ({ id: `n${n}`, session_date: day(n), title: 'Petromin Night', status: 'open', ride_kind: 'petromin', bike_slots: JSON.stringify({ _time: '20:00 - 22:00', _collect: '18:45' }) })))));
  await page.route('**/rest/v1/rpc/**', (r) => r.fulfill(json(null)));
  await page.route('**/rest/v1/rpc/rider_register', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill(json({}));
    sent.push(JSON.parse(r.request().postData() || '{}'));
    return r.fulfill(json({ ok: true, booking_no: `PM-00${sent.length}`, session: night('n3', day(3)) }));
  });
  return sent;
}
/** The registration's ticket goes, as six hours after its night. */
const over = (page: Page) => page.evaluate(() => { localStorage.removeItem('mm-petromin-registration'); });

test('the next registration starts from the last one: the night, then the boxes; the people brought are not kept', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(e.message));
  const sent = await stub(page);
  await page.goto('/petromin?lang=en');
  await expect(page.locator('#last')).toBeHidden();
  await register(page, { name: 'Amal Booked', badge: 'A-12', phone: '512345678' });
  await expect(page.locator('#success')).toBeVisible();
  await over(page); await page.reload();
  await expect(page.locator('#last-who')).toHaveText('Amal Booked · Petromin');
  await page.click('#last-go');
  await page.locator('#sessions .session').nth(1).click();
  await page.click('#next');
  await expect(page.locator('.step[data-pane="check"]')).toBeVisible();
  await agree(page);
  await page.click('#submit');
  await expect(page.locator('#success')).toBeVisible();
  expect(sent).toHaveLength(2);
  const { p_session_id: a, ...one } = sent[0], { p_session_id: b, ...two } = sent[1];
  expect([a, b]).toEqual(['n3', 'n10']);
  expect(two).toEqual(one);
  expect(await page.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k)!).data).sort(), LAST)).toEqual(['badge', 'company', 'height', 'name', 'phone', 'type']);
  expect(errs).toEqual([]);
});

test('Not me forgets the last answers and empties the form; after 30 days they are gone by themselves; Arabic', async ({ page }) => {
  await stub(page);
  await page.goto('/petromin?lang=en');
  await register(page, { name: 'Amal Booked' });
  await expect(page.locator('#success')).toBeVisible();
  await over(page);
  const saved = await page.evaluate((k) => localStorage.getItem(k)!, LAST);
  await page.goto('/petromin?lang=ar');
  await expect(page.locator('#last-go b')).toHaveText('نفس بيانات المرة السابقة');
  await page.click('#last-go');
  await page.click('#back');
  await page.click('#last-clear');
  await expect(page.locator('#last')).toBeHidden();
  await expect(page.locator('#name')).toHaveValue('');
  await expect(page.locator('#companies .company[aria-checked="true"]')).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), LAST)).toBeNull();
  await page.evaluate(([k, v]) => { const d = JSON.parse(v); d.at -= 31 * 86400e3; localStorage.setItem(k, JSON.stringify(d)); localStorage.removeItem('mm-petromin-draft'); }, [LAST, saved]);
  await page.reload();
  await expect(page.locator('#companies')).toBeVisible();
  await expect(page.locator('#last')).toBeHidden();
});
