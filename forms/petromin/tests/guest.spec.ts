import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { json, pickCompany, toCheck, stubAccount, guestSignIn, guestFill, guestCreate, guestBook, GUEST } from './flow';
import { setLang } from './lang';

// Petromin's invited guests on the Petromin page (the owner, 2026-11-13: guests "create an account and go through the
// whole process" on this page, and "for invitees ask them from which company are they"): a MicroMobility account,
// signed into or made here, then the company they are from, the night and the bike. The booking is the account's own,
// with an I- number, its own code for the desk and the fare paid there.
const S1 = { id: '2099-02-08-pw', title: "Petromin's Circuit Night", start: '2099-02-08T19:00:00+03:00', end: '2099-02-08T21:00:00+03:00', collect: '18:45', place: null };
const S2 = { id: '2099-02-15-pw', title: "Petromin's Wednesdays", start: '2099-02-15T19:00:00+03:00', end: '2099-02-15T21:00:00+03:00', collect: '18:45', place: null };
const BOOKED = (o: Record<string, unknown> = {}) => ({ ok: true, resubmitted: false, booking_no: 'I-003', invite_no: 'I-003', ref: 'MMC-41-abcdef', status: 'waiting', name: GUEST.name, phone: GUEST.phone, type: 'Hybrid', company: 'Aramco Trading', price: 75, session: S1, ...o });
const SITE_NOTICE = /export const PRIVACY_VERSION = "(\d{4}-\d{2}-\d{2})"/.exec(readFileSync(resolve(__dirname, '../../../apps/web/src/content/privacy-notice.ts'), 'utf8'))![1];
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
async function axe(page: Page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run(d: Element, o: object): Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } };
    const root = document.querySelector('.mmf-petromin') || document.body;
    const r = await w.axe.run(root, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} x${v.nodes.length}`);
  });
}
async function nights(page: Page, list: object[] = [S1, S2]) { await page.route('**/rest/v1/rpc/rider_sessions', (r) => r.fulfill(json(list))); }
function book(page: Page, answer: (body: Record<string, unknown>, n: number) => unknown) {
  const sent: Record<string, unknown>[] = [];
  return page.route('**/rest/v1/rpc/petromin_guest_book', (r) => { sent.push(r.request().postDataJSON()); return r.fulfill(json(answer(sent[sent.length - 1], sent.length))); }).then(() => sent);
}

test('@webkit a new guest makes an account on the page, as the booking site makes one, then books with it', async ({ page }) => {
  await nights(page);
  const acct = await stubAccount(page);
  const sent = await book(page, () => BOOKED());
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await expect(page.locator('#form .title')).toHaveText('Petromin Ride Night: Invited Guests');
  await guestCreate(page);
  // The calls, in the booking site's order: is the email taken, is the mobile, the account, its consents, its contact.
  expect(acct.calls.map((c) => c[0]).slice(0, 5)).toEqual(['customer_exists', 'customer_exists', 'customer_signup', 'customer_consents', 'customer_set_emergency']);
  expect(acct.of('customer_exists')).toEqual([{ p_email: GUEST.email, p_phone: '' }, { p_email: '', p_phone: '+966512345678' }]);
  const made = acct.of('customer_signup')[0];
  expect(made).toEqual({ p_id: made.p_id, p_name: 'Sara Alharbi', p_email: GUEST.email, p_phone: '+966512345678', p_pwd: 'ridewithme9', p_height: 170, p_type_preference: 'Any', p_gender: 'female' });
  expect(String(made.p_id)).toMatch(/^[a-z0-9]{10,24}$/);
  // The Privacy Notice a new account confirms is the website's own, at its version.
  expect(acct.of('customer_consents')[0]).toEqual({ p_id: made.p_id, p_token: GUEST.token, p_privacy: SITE_NOTICE, p_ride_news: false });
  expect(acct.of('customer_set_emergency')[0]).toEqual({ p_id: made.p_id, p_token: GUEST.token, p_name: 'Omar Alharbi', p_phone: '+966598765432', p_relation: 'sibling' });
  await expect(page.locator('#notice')).toHaveText('Your account has been created');
  await expect(page.locator('#ac-who')).toContainText('Booking as Sara Alharbi');
  // Signed in: the company they are from is asked, and required.
  await page.click('#next');
  await expect(page.locator('#f-ac-company .err')).toHaveText('Enter your company');
  await expect(page.locator('.step[data-pane="account"]')).toBeVisible();
  await page.fill('#ac-company', 'Aramco Trading');
  await page.click('#next');
  // The night is named by its day and time alone, then the bike: Hybrid or Mountain, no height (the account's).
  await expect(page.locator('.step[data-pane="session"]')).toBeVisible();
  await expect(page.locator('#sessions .session-date').first()).not.toContainText(/Circuit Night|Wednesdays/);
  await page.locator('#sessions .session').first().click();
  await page.click('#next');
  await expect(page.locator('.step[data-pane="bike"] .step-title')).toHaveText('Bike type');
  await expect(page.locator('#f-height')).toBeHidden();
  await expect(page.locator('#f-riders')).toBeHidden();
  await expect(page.locator('#types .tile:visible')).toHaveText(['Hybrid', 'Mountain']);
  await page.click('#types .tile[data-v="Hybrid"]');
  await toCheck(page);
  await expect(page.locator('#review .rv')).toHaveCount(3);
  await expect(page.locator('#review')).toContainText('Sara Alharbi');
  await expect(page.locator('#review')).toContainText('Aramco Trading');
  await expect(page.locator('#f-privacy')).toBeHidden(); // the notice is the account's, confirmed when it was made
  await page.click('#submit');
  await expect(page.locator('#f-waiver .err')).toBeVisible();
  await page.check('#waiver');
  await page.click('#submit');
  await expect(page.locator('#success')).toBeVisible();
  // The booking: the account's, with no name, mobile or height sent (they are the account's).
  expect(sent).toEqual([{ p_id: made.p_id, p_token: GUEST.token, p_session_id: S1.id, p_type: 'Hybrid', p_company: 'Aramco Trading', p_waiver: '2026-11-v4' }]);
  await expect(page.locator('#chip-booking-value')).toHaveText('I-003');
  await expect(page.locator('#qr canvas')).toHaveAttribute('data-code', 'MMC-41-abcdef'); // the booking's own code, which the desk scans into check-in
  await expect(page.locator('#tk-name')).toHaveText('Sara Alharbi');
  await expect(page.locator('#tk-type-value')).toHaveText('Hybrid');
  await expect(page.locator('#chip-company-value')).toHaveText('Aramco Trading');
  await expect(page.locator('#tk-price-value')).toHaveText(/75/);
  await expect(page.locator('#tk-price-value .sr')).toHaveText('SAR');
  await expect(page.locator('#chip')).toBeHidden(); // no badge
  await expect(page.locator('#tk-status')).toBeHidden();
  await expect(page.locator('#edit')).toBeVisible();
  // The session never reaches the phone's storage, and no password stays in a box.
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(kept).not.toContain(GUEST.token);
  expect(kept).not.toContain('ridewithme9');
  expect(await page.locator('#ac-pwd').inputValue()).toBe('');
  expect(errs).toEqual([]);
});

test('a guest with an account signs in: the company comes from the account, and the booking is made', async ({ page }) => {
  await nights(page);
  const acct = await stubAccount(page, { workplace: 'Red Sea Global' });
  const sent = await book(page, (b) => BOOKED({ company: b.p_company, type: b.p_type, session: S2 }));
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await guestSignIn(page);
  expect(acct.of('customer_login')[0]).toEqual({ p_identifier: GUEST.email, p_pwd: 'ridewithme9' });
  await expect(page.locator('#ac-company')).toHaveValue('Red Sea Global');
  await expect(page.locator('#ac-who')).toHaveText(`Booking as ${GUEST.name} · ${GUEST.email}`);
  for (const id of ['f-ac-xheight', 'xem-block', 'f-ac-nat', 'f-ac-birth', 'ac-blocked']) await expect(page.locator(`#${id}`), id).toBeHidden(); // nothing owed
  await page.click('#next');
  await page.locator('#sessions .session').nth(1).click();
  await page.click('#next');
  await page.click('#types .tile[data-v="Mountain"]');
  await toCheck(page);
  await page.check('#waiver');
  await page.click('#submit');
  await expect(page.locator('#chip-booking-value')).toHaveText('I-003');
  expect(sent).toEqual([{ p_id: GUEST.id, p_token: GUEST.token, p_session_id: S2.id, p_type: 'Mountain', p_company: 'Red Sea Global', p_waiver: '2026-11-v4' }]);
  await expect(page.locator('#chip-company-value')).toHaveText('Red Sea Global');
  // Register another forgets the account: the next person signs in for themselves.
  await page.click('#another');
  await pickCompany(page, 'Guest');
  await expect(page.locator('#ac-ask')).toBeVisible();
  await expect(page.locator('#ac-ident')).toHaveValue('');
});

// One phone, several guests (bug hunt 2026-11-18): another guest's kept ticket shown is edited under its own account, signed
// into again, never the one still in memory; and the boxes the last account filled (its birth date, its nationality) are
// empty for the next one.
test('one phone: Edit on another guest\'s kept ticket asks for that account; the last account\'s birth date and nationality are gone', async ({ page }) => {
  const OTHER = { kind: 'guest', name: 'Huda Kept', phone: '+966500000077', company: 'Aramco Trading', type: 'Hybrid', status: 'waiting', price: 75, ref: 'MMC-77-cccccc', account: true, session: S1, bookingNo: 'I-007', riders: [], submittedAt: '2099-02-01T10:00:00Z' };
  await page.addInitScript((o) => { if (!localStorage.getItem('mm-petromin-registration')) localStorage.setItem('mm-petromin-registration', JSON.stringify(o)); }, OTHER);
  await nights(page);
  await stubAccount(page, { workplace: 'Red Sea Global', profile: { birth_date: '1990-05-17', nationality: 'Saudi Arabia' } });
  await page.route('**/rest/v1/rpc/petromin_invite_lookup', (r) => r.fulfill(json({ ok: true, booking_no: 'I-007', invite_no: 'I-007', ref: 'MMC-77-cccccc', company: 'Aramco Trading', account: true, name: OTHER.name, phone: OTHER.phone, type: 'Hybrid', status: 'waiting', checked_in: false, price: 75, paid: false, session: S1, more: [], riders: [] })));
  const sent = await book(page, (b) => BOOKED({ company: b.p_company, type: b.p_type, session: S2 }));
  await page.goto('/petromin?lang=en');
  await expect(page.locator('#chip-booking-value')).toHaveText('I-007'); // the last guest's ticket on this phone
  await page.click('#another');
  await pickCompany(page, 'Guest');
  await guestSignIn(page);
  await expect(page.locator('#ac-nat')).toHaveValue('Saudi Arabia'); // held by this account, in a box not asked
  await expect(page.locator('#ac-birth-y')).toHaveValue('1990');
  await page.click('#next');
  await page.locator('#sessions .session').nth(1).click();
  await page.click('#next');
  await page.click('#types .tile[data-v="Mountain"]');
  await toCheck(page);
  await page.check('#waiver');
  await page.click('#submit');
  await expect(page.locator('#chip-booking-value')).toHaveText('I-003');
  await expect(page.locator('#others-list .other')).toHaveText(['I-007 · Huda Kept']);
  await page.locator('#others-list .other').click();
  await expect(page.locator('#chip-booking-value')).toHaveText('I-007');
  await expect(page.locator('#ac-nat')).toHaveValue('');
  await expect(page.locator('#ac-birth-y')).toHaveValue('');
  await page.click('#edit');
  await expect(page.locator('#ac-signin')).toBeVisible(); // that ticket's own account signs in
  expect(sent).toHaveLength(1);
});

test('sign-in says what is wrong: nothing typed, the wrong details, too many tries, a temporary password', async ({ page }) => {
  await nights(page);
  let answer: { status: number; body: unknown } = { status: 200, body: [] };
  await page.route('**/rest/v1/rpc/customer_login', (r) => r.fulfill(json(answer.body, answer.status)));
  await page.route('**/rest/v1/rpc/customer_pwd_state', (r) => r.fulfill(json(true)));
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await page.click('#ac-yes');
  await page.click('#ac-signin-btn');
  await expect(page.locator('#f-ac-ident .err')).toHaveText('Enter an email or a phone number.');
  await expect(page.locator('#f-ac-spwd .err')).toHaveText('Enter your password.');
  await page.fill('#ac-ident', GUEST.email); await page.fill('#ac-spwd', 'not-the-one');
  await page.locator('#ac-spwd').press('Enter'); // Enter in the box is its panel's button
  await expect(page.locator('#f-ac-spwd .err')).toHaveText('Those sign-in details aren’t right. Try again.');
  await page.fill('#ac-ident', '512345000');
  answer = { status: 400, body: { code: 'P0001', message: 'LOCKED' } };
  await page.click('#ac-signin-btn');
  await expect(page.locator('#f-ac-spwd .err')).toHaveText('Too many failed attempts. Wait about 15 minutes and try again, or reset your password.');
  // A password staff issued is changed in the booking app first.
  answer = { status: 200, body: [{ id: GUEST.id, name: GUEST.name, email: GUEST.email, phone: GUEST.phone, session_token: GUEST.token }] };
  await page.click('#ac-signin-btn');
  await expect(page.locator('#ac-temp')).toBeVisible();
  await expect(page.locator('#ac-temp a')).toHaveAttribute('href', /^https:\/\/[a-z.-]+\/$/);
  await expect(page.locator('#ac-details')).toBeHidden();
  // Back from the panel is the question again, not the first step.
  await page.click('#back');
  await expect(page.locator('#ac-ask')).toBeVisible();
  await page.click('#back');
  await expect(page.locator('.step[data-step="1"]')).toBeVisible();
});

test('the eye shows a password and hides it, named for what it does, and the box is hidden again once signed in', async ({ page }) => {
  await nights(page);
  await stubAccount(page);
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  // Every one is drawn and named (the build once cut away the line that does it: blank buttons that did nothing).
  const eyes = await page.locator('#form .pw-eye').evaluateAll((bs) => bs.map((b) => `${b.querySelectorAll('svg').length} ${b.getAttribute('aria-label')}`));
  expect([...new Set(eyes)]).toEqual(['1 Show password']);
  await page.click('#ac-yes');
  const box = page.locator('#ac-spwd'), eye = page.locator('#f-ac-spwd .pw-eye');
  await page.fill('#ac-ident', GUEST.email); await page.fill('#ac-spwd', 'ridewithme9');
  await eye.click();
  await expect(box).toHaveAttribute('type', 'text');
  await expect(eye).toHaveAttribute('aria-label', 'Hide password');
  await setLang(page, 'ar');
  await expect(eye).toHaveAttribute('aria-label', 'إخفاء كلمة المرور');
  await eye.click();
  await expect(box).toHaveAttribute('type', 'password');
  await expect(eye).toHaveAttribute('aria-label', 'إظهار كلمة المرور');
  // Shown once more, then signed in: the next guest on the same phone finds the box hidden.
  await eye.click();
  await expect(box).toHaveAttribute('type', 'text');
  await page.click('#ac-signin-btn');
  await expect(page.locator('#ac-details')).toBeVisible();
  await expect(box).toHaveAttribute('type', 'password');
  await expect(box).toHaveValue('');
  await expect(eye).toHaveAttribute('aria-pressed', 'false');
});

test('creating an account is checked as the booking site checks it', async ({ page }) => {
  await nights(page);
  const acct = await stubAccount(page, { exists: 'phone' });
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await page.click('#ac-no');
  await page.click('#ac-create-btn'); // nothing typed: every box says what it wants
  for (const [id, msg] of [['f-ac-name', 'Enter your first and last name'], ['f-ac-gender', 'Choose your gender'], ['f-ac-email', 'Enter your email address'], ['f-ac-phone', 'Enter your mobile number'],
    ['f-ac-pwd', 'Use at least 8 characters.'], ['f-ac-height', 'Enter your height in cm (100 to 250)'], ['f-em-name', 'Enter your contact’s name.'], ['f-ac-ack', 'Please confirm you’ve read the Privacy Notice.']]) {
    await expect(page.locator(`#${id} .err`), id).toHaveText(msg);
  }
  expect(acct.of('customer_signup')).toHaveLength(0);
  // A name: letters only (a digit never lands, a dash is a space), first and last in full, a real one.
  await page.locator('#ac-first').pressSequentially('Sara7');
  await expect(page.locator('#ac-first')).toHaveValue('Sara');
  await page.fill('#ac-last', 'A');
  await page.click('#ac-create-btn');
  await expect(page.locator('#f-ac-name .err')).toHaveText('Write your first and last name in full, not initials');
  await page.fill('#ac-last', 'Guest');
  await page.click('#ac-create-btn');
  await expect(page.locator('#f-ac-name .err')).toHaveText('Please enter your real name');
  await page.fill('#ac-last', 'Al-Harbi');
  await page.locator('#ac-last').blur();
  await page.click('#ac-genders .tile[data-v="female"]');
  // An email with a misspelt provider is offered as it was meant.
  await page.fill('#ac-email', 'sara@gmial.com');
  await page.click('#ac-create-btn');
  await expect(page.locator('#f-ac-email .err')).toHaveText('Did you mean sara@gmail.com?');
  await page.click('#ac-email-fix');
  await expect(page.locator('#ac-email')).toHaveValue('sara@gmail.com');
  // A mobile of another country by its own rules; a number with its code moves the picker.
  await page.fill('#ac-phone', '+971 50 123 4567');
  await expect(page.locator('#ac-cc-code')).toHaveText('+971');
  await page.fill('#ac-phone', '12345');
  await page.click('#ac-create-btn');
  await expect(page.locator('#f-ac-phone .err')).toHaveText('This is not a mobile number for +971. Please check it.');
  await page.fill('#ac-phone', '501234567');
  // The password: eight or more, in one box with an eye that shows it (no second box).
  await expect(page.locator('#ac-pwd2')).toHaveCount(0);
  await page.fill('#ac-pwd', 'short'); await page.click('#ac-create-btn');
  await expect(page.locator('#f-ac-pwd .err')).toHaveText('Use at least 8 characters.');
  await page.fill('#ac-pwd', 'ridewithme9');
  await page.click('#f-ac-pwd .pw-eye');
  await expect(page.locator('#ac-pwd')).toHaveAttribute('type', 'text');
  await expect(page.locator('#f-ac-pwd .pw-eye')).toHaveAttribute('aria-label', 'Hide password');
  await page.click('#f-ac-pwd .pw-eye');
  await expect(page.locator('#ac-pwd')).toHaveAttribute('type', 'password');
  await page.fill('#ac-height', '99'); await page.click('#ac-create-btn');
  await expect(page.locator('#f-ac-height .err')).toHaveText('Enter your height in cm (100 to 250)');
  await page.fill('#ac-height', '170');
  // The emergency contact: a name, a number that is not the rider's own, how they are related.
  await page.fill('#em-name', 'Omar Alharbi');
  await page.locator('#em-cc').selectOption({ value: 'AE+971' });
  await page.fill('#em-phone', '501234567');
  await page.click('#ac-create-btn');
  await expect(page.locator('#f-em-phone .err')).toHaveText('Your contact’s number can’t be your own.');
  await page.fill('#em-phone', '502223334');
  await page.click('#ac-create-btn');
  await expect(page.locator('#f-em-rel .err')).toHaveText('Choose how they are related to you.');
  await page.selectOption('#em-rel', 'friend');
  await page.click('#ac-create-btn');
  await expect(page.locator('#f-ac-ack .err')).toBeVisible();
  await page.check('#ac-ack'); await page.check('#ac-news');
  // The mobile already has an account: said on its box, and no account is made.
  await page.click('#ac-create-btn');
  await expect(page.locator('#f-ac-phone .err')).toHaveText('An account with this mobile number already exists. Sign in to book with it.');
  expect(acct.of('customer_exists')).toEqual([{ p_email: 'sara@gmail.com', p_phone: '' }, { p_email: '', p_phone: '+971501234567' }]);
  expect(acct.of('customer_signup')).toHaveLength(0);
  // The emergency contact's relations and the country list are the booking site's: Saudi Arabia first and again in its place.
  expect(await page.locator('#em-rel option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))).toEqual(['', 'spouse', 'parent', 'sibling', 'child', 'relative', 'friend', 'colleague', 'other']);
  const codes = await page.locator('#ac-cc option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(codes[0]).toBe('SA+966');
  expect(codes.filter((v) => v === 'SA+966')).toHaveLength(2);
  expect(codes.length).toBeGreaterThan(150);
  expect(codes.some((v) => /^IL\+/.test(v))).toBe(false);
});

// Cote d'Ivoire (+225 07 ...) and Congo (+242 06 ...): the leading 0 is part of the number there (form-community-1-1).
test('a number whose country keeps its leading 0 (+225 07 ...) is taken with it; a trunk 0 still goes', async ({ page }) => {
  await nights(page);
  const acct = await stubAccount(page);
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await guestFill(page, { phone: '+225 07 48 29 15 36', em: '06 612 34 56', emCc: 'CG+242' });
  await expect(page.locator('#ac-cc')).toHaveValue('CI+225'); // the picker follows the code typed
  await page.fill('#ac-phone', '07 48 29 15 36'); // as it is typed at home, under the code picked
  await page.click('#ac-create-btn');
  await expect(page.locator('#ac-details')).toBeVisible();
  expect(acct.of('customer_exists')[1]).toEqual({ p_email: '', p_phone: '+2250748291536' });
  expect(acct.of('customer_signup')[0].p_phone).toBe('+2250748291536');
  expect(acct.of('customer_set_emergency')[0].p_phone).toBe('+242066123456');
  await page.reload();
  await pickCompany(page, 'Guest');
  await guestCreate(page, { phone: '+225 07 48 29 15 36', em: '055 123 4567' });
  expect(acct.of('customer_signup')[1].p_phone).toBe('+2250748291536');
  expect(acct.of('customer_set_emergency')[1].p_phone).toBe('+966551234567');
});

// Every call is given up after 20 s (forms-family-7), and Create account's go one after another: the first one given up is
// the last one made. That one timer is 300 ms here while an answer stays away.
test('Create account on a connection that never answers: one lookup is waited for, then our own trouble is said', async ({ page }) => {
  await nights(page);
  const acct = await stubAccount(page);
  const asked: Record<string, unknown>[] = [];
  let stalled = (b: Record<string, unknown>) => b.p_email !== '';
  await page.route('**/rest/v1/rpc/customer_exists', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback();
    const b = JSON.parse(r.request().postData() || '{}') as Record<string, unknown>;
    asked.push(b);
    if (!stalled(b)) await r.fallback();
  });
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await guestFill(page);
  const quick = (on: boolean) => page.evaluate((x) => {
    const w = window as unknown as { __st?: typeof window.setTimeout }, st = (w.__st = w.__st || window.setTimeout);
    window.setTimeout = x ? ((g: TimerHandler, ms?: number, ...a: unknown[]) => st(g, ms === 20000 ? 300 : ms, ...a)) as typeof window.setTimeout : st;
  }, on);
  const lost = async (n: number) => {
    await page.click('#ac-create-btn');
    await expect(page.locator('#ac-create-btn')).toBeEnabled();
    await expect(page.locator('#banner')).toBeVisible();
    await expect(page.locator('#banner .banner-text')).toHaveText('Something went wrong on our side. Try again in a minute.');
    expect(asked).toHaveLength(n);
    expect(acct.of('customer_signup')).toEqual([]);
  };
  await quick(true);
  await lost(1); // the email's, once
  stalled = (b) => b.p_phone !== ''; // the email's is answered, the mobile's is not
  await lost(3);
  stalled = () => false; await quick(false);
  await page.click('#ac-create-btn');
  await expect(page.locator('#ac-details')).toBeVisible();
  expect(acct.of('customer_signup')).toHaveLength(1);
});

test('an account that owes an answer is asked it here: an emergency contact, a nationality, a date of birth, a height', async ({ page }) => {
  await nights(page);
  const acct = await stubAccount(page, { owes: ['emergency', 'nationality', 'birth_date'], emergency: false, profile: { height: null } });
  await book(page, () => BOOKED());
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await guestSignIn(page);
  for (const id of ['f-ac-xheight', 'xem-block', 'f-ac-nat', 'f-ac-birth']) await expect(page.locator(`#${id}`), id).toBeVisible();
  await expect(page.locator('#ac-blocked')).toBeHidden();
  await page.fill('#ac-company', 'Aramco Trading');
  await page.click('#next'); // nothing answered
  for (const [id, msg] of [['f-ac-xheight', 'Enter your height in cm (100 to 250)'], ['f-xem-name', 'Enter your contact’s name.'], ['f-ac-nat', 'Choose your nationality'], ['f-ac-birth', 'Choose your date of birth']]) {
    await expect(page.locator(`#${id} .err`), id).toHaveText(msg);
  }
  await expect(page.locator('.step[data-pane="account"]')).toBeVisible();
  await page.fill('#ac-xheight', '172');
  await page.fill('#xem-name', 'Omar Alharbi'); await page.fill('#xem-phone', '598765432'); await page.selectOption('#xem-rel', 'parent');
  // Saudi Arabia first and again in its alphabetical place.
  const nats = await page.locator('#ac-nat option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(nats.slice(0, 2)).toEqual(['', 'Saudi Arabia']);
  expect(nats.filter((v) => v === 'Saudi Arabia')).toHaveLength(2);
  expect(nats).not.toContain('Israel');
  await page.selectOption('#ac-nat', { index: 1 });
  await page.selectOption('#ac-birth-y', '1990'); await page.selectOption('#ac-birth-m', '5'); await page.selectOption('#ac-birth-d', '17');
  await page.click('#next');
  await expect(page.locator('.step[data-pane="session"]')).toBeVisible();
  expect(acct.of('customer_fix_save')[0]).toEqual({ p_id: GUEST.id, p_token: GUEST.token, p_values: { birth_date: '1990-05-17', nationality: 'Saudi Arabia', emergency: { name: 'Omar Alharbi', phone: '+966598765432', relation: 'parent' } } });
  expect(acct.of('customer_set_emergency')[0]).toEqual({ p_id: GUEST.id, p_token: GUEST.token, p_name: 'Omar Alharbi', p_phone: '+966598765432', p_relation: 'parent' });
  expect(acct.of('customer_set_birth_nat')[0]).toEqual({ p_id: GUEST.id, p_token: GUEST.token, p_birth_date: '1990-05-17', p_nationality: 'Saudi Arabia' });
  expect(acct.of('customer_set_height')[0]).toEqual({ p_id: GUEST.id, p_token: GUEST.token, p_height: 172 });
});

test('what this page cannot ask is finished in the booking app: the step says so and does not go on', async ({ page }) => {
  await nights(page);
  await stubAccount(page, { owes: ['email', 'instagram'] });
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await guestSignIn(page);
  await expect(page.locator('#ac-blocked')).toBeVisible();
  await expect(page.locator('#ac-blocked')).toContainText('Your account needs a few more details');
  await expect(page.locator('#ac-blocked a')).toHaveText('Finish on the booking site');
  await expect(page.locator('#ac-blocked a')).toHaveAttribute('href', /^https:\/\/[a-z.-]+\/$/);
  await page.fill('#ac-company', 'Aramco Trading');
  await page.click('#next');
  await expect(page.locator('.step[data-pane="account"]')).toBeVisible();
  await expect(page.locator('#ac-blocked')).toBeVisible();
});

test('the booking\'s refusals are said where they belong: a night already booked, a bike closed, a session signed out, an answer owed', async ({ page }) => {
  await nights(page);
  await stubAccount(page);
  const refusals: unknown[] = [{ ok: false, error: 'booked' }, { ok: false, error: 'type_closed' }, { ok: false, error: 'company' }, { ok: false, error: 'fix', fields: ['nationality'] }, { ok: false, error: 'signin' }];
  const sent = await book(page, (_b, n) => refusals[n - 1] ?? BOOKED({ status: 'waitlist' }));
  await page.goto('/petromin?lang=en');
  await guestBook(page);
  // This account already rides that night on a booking of its own: said on the night, and another can be picked.
  await expect(page.locator('.step[data-pane="session"]')).toBeVisible();
  await expect(page.locator('#f-session .err')).toHaveText('You already have a booking on this ride.');
  await page.locator('#sessions .session').nth(1).click();
  await page.click('#next'); // straight back to the summary
  await expect(page.locator('.step[data-pane="check"]')).toBeVisible();
  await page.check('#waiver'); await page.click('#submit');
  await expect(page.locator('.step[data-pane="bike"]')).toBeVisible();
  await expect(page.locator('#f-type .err')).toHaveText('That bike type is closed for this ride. Choose another.');
  await page.click('#types .tile[data-v="Mountain"]');
  await page.click('#next');
  await page.check('#waiver'); await page.click('#submit');
  await expect(page.locator('.step[data-pane="account"]')).toBeVisible();
  await expect(page.locator('#f-ac-company .err')).toHaveText('Enter your company');
  await page.click('#next');
  await page.check('#waiver'); await page.click('#submit');
  // The account owes an answer now (the nationality, from its second booking on): the account step says so.
  await expect(page.locator('.step[data-pane="account"]')).toBeVisible();
  await expect(page.locator('#banner')).toContainText('Your account still needs a few details before it can book.');
  await page.click('#next');
  await page.check('#waiver'); await page.click('#submit');
  // The session is no longer good: sign in again, then on.
  await expect(page.locator('#ac-signin')).toBeVisible();
  await expect(page.locator('#banner')).toContainText('You were signed out. Sign in again to book.');
  await page.fill('#ac-ident', GUEST.email); await page.fill('#ac-spwd', 'ridewithme9');
  await page.click('#ac-signin-btn');
  await expect(page.locator('#ac-details')).toBeVisible();
  await page.click('#next');
  await expect(page.locator('.step[data-pane="check"]')).toBeVisible();
  await page.check('#waiver'); await page.click('#submit');
  // A full night: the booking waits, said as a status and never as a place in a line.
  await expect(page.locator('#success .title')).toHaveText('You\'re on the waitlist');
  await expect(page.locator('#tk-status')).toHaveText('On the waitlist');
  await expect(page.locator('#result')).toBeHidden();
  expect(await page.locator('#success').innerText()).not.toMatch(/#\s?\d|\bplace \d|position/i);
  expect(sent).toHaveLength(6);
  expect(sent[1]).toMatchObject({ p_session_id: S2.id, p_type: 'Hybrid' });
  expect(sent[2]).toMatchObject({ p_session_id: S2.id, p_type: 'Mountain' });
});

test('@webkit Edit after a reload asks for the account again, then saves the change as that booking\'s', async ({ page }) => {
  const SAVED = { kind: 'guest', name: GUEST.name, phone: GUEST.phone, company: 'Aramco Trading', type: 'Hybrid', status: 'waiting', price: 75, ref: 'MMC-41-abcdef', account: true, session: S1, bookingNo: 'I-003', riders: [], submittedAt: '2099-02-01T10:00:00Z' };
  await page.addInitScript((s) => { if (!localStorage.getItem('mm-petromin-registration')) localStorage.setItem('mm-petromin-registration', JSON.stringify(s)); }, SAVED);
  await nights(page);
  await stubAccount(page);
  const looked: Record<string, unknown>[] = [];
  await page.route('**/rest/v1/rpc/petromin_invite_lookup', (r) => { looked.push(r.request().postDataJSON()); return r.fulfill(json({ ok: true, booking_no: 'I-003', invite_no: 'I-003', ref: 'MMC-41-abcdef', company: 'Aramco Trading', account: true, name: GUEST.name, phone: GUEST.phone, type: 'Hybrid', status: 'waiting', checked_in: false, price: 75, paid: false, session: S1, more: [], riders: [] })); });
  const sent = await book(page, (b) => BOOKED({ type: b.p_type, booking_no: 'I-001', invite_no: 'I-001', session: S2 }));
  await page.goto('/petromin?lang=en');
  await expect(page.locator('#chip-booking-value')).toHaveText('I-003');
  await page.click('#edit');
  await expect.poll(() => looked[0]).toEqual({ p_invite_no: 'I-003', p_phone: GUEST.phone, p_session_id: S1.id }); // the lookup answers after the tap
  // No account in memory after the reload: sign in first.
  await expect(page.locator('#ac-signin')).toBeVisible();
  await expect(page.locator('#form .title')).toHaveText('Edit your booking');
  await page.fill('#ac-ident', GUEST.email); await page.fill('#ac-spwd', 'ridewithme9');
  await page.click('#ac-signin-btn');
  await expect(page.locator('#ac-company')).toHaveValue('Aramco Trading'); // the booking's own
  await page.click('#next');
  await expect(page.locator('.step[data-pane="check"]')).toBeVisible();
  // Another night and another bike.
  await page.click('#review .rv-change[data-go="3"]');
  await page.locator('#sessions .session').nth(1).click();
  await page.click('#next');
  await page.click('#review .rv-change[data-go="4"]');
  await page.click('#types .tile[data-v="Mountain"]');
  await page.click('#next');
  await page.check('#waiver');
  await page.click('#submit');
  await expect(page.locator('.done-note')).toHaveText('Your booking was updated.');
  expect(sent).toEqual([{ p_id: GUEST.id, p_token: GUEST.token, p_session_id: S2.id, p_type: 'Mountain', p_company: 'Aramco Trading', p_waiver: '2026-11-v4', p_from_no: 'I-003', p_from_session: S1.id }]);
  await expect(page.locator('#chip-booking-value')).toHaveText('I-001'); // the other night's own number
});

test('an Edit onto a night with only a waitlist place is refused: the guest picks another night, the booking stays', async ({ page }) => {
  const SAVED = { kind: 'guest', name: GUEST.name, phone: GUEST.phone, company: 'Aramco Trading', type: 'Hybrid', status: 'waiting', price: 75, ref: 'MMC-41-abcdef', account: true, session: S1, bookingNo: 'I-003', riders: [], submittedAt: '2099-02-01T10:00:00Z' };
  await page.addInitScript((s) => { if (!localStorage.getItem('mm-petromin-registration')) localStorage.setItem('mm-petromin-registration', JSON.stringify(s)); }, SAVED);
  await nights(page);
  await stubAccount(page);
  await page.route('**/rest/v1/rpc/petromin_invite_lookup', (r) => r.abort());
  const sent = await book(page, (_b, n) => (n === 1 ? { ok: false, error: 'full', invite_no: 'I-003' } : BOOKED({ session: S1 })));
  await page.goto('/petromin?lang=en');
  await page.click('#edit');
  await page.fill('#ac-ident', GUEST.email); await page.fill('#ac-spwd', 'ridewithme9');
  await page.click('#ac-signin-btn');
  await page.click('#next');
  await page.click('#review .rv-change[data-go="3"]');
  await page.locator('#sessions .session').nth(1).click();
  await page.click('#next');
  await page.check('#waiver'); await page.click('#submit');
  await expect(page.locator('.step[data-pane="session"]')).toBeVisible();
  await expect(page.locator('#f-session .err')).toHaveText('That night is full. Choose another night. Your booking has not changed.');
  await page.locator('#sessions .session').nth(0).click();
  await page.click('#next');
  await page.check('#waiver'); await page.click('#submit');
  await expect(page.locator('.done-note')).toHaveText('Your booking was updated.');
  expect(sent.map((b) => b.p_session_id)).toEqual([S2.id, S1.id]);
});

test('Cancel my booking goes through the guests\' own call, with the number, the mobile and the night', async ({ page }) => {
  const SAVED = { kind: 'guest', name: GUEST.name, phone: GUEST.phone, company: 'Aramco Trading', type: 'Hybrid', status: 'waiting', price: 75, ref: 'MMC-41-abcdef', account: true, session: S1, bookingNo: 'I-003', riders: [], submittedAt: '2099-02-01T10:00:00Z' };
  await page.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('mm-petromin-registration', JSON.stringify(s)); } }, SAVED);
  await nights(page);
  const sent: Record<string, unknown>[] = [];
  await page.route('**/rest/v1/rpc/petromin_invite_cancel', (r) => { sent.push(r.request().postDataJSON()); return r.fulfill(json({ ok: true, booking_no: 'I-003', session_id: S1.id })); });
  await page.goto('/petromin?lang=en');
  await page.click('#cancel-booking');
  await expect(page.locator('#ask-text')).toHaveText('Cancel booking I-003? You will lose your place.');
  await page.click('#ask-yes');
  await expect(page.locator('#notice')).toHaveText('Your booking was cancelled.');
  await expect(page.locator('.step[data-step="1"]')).toBeVisible();
  expect(sent).toEqual([{ p_invite_no: 'I-003', p_phone: GUEST.phone, p_session_id: S1.id }]);
  expect(await page.evaluate(() => localStorage.getItem('mm-petromin-registration'))).toBeNull();
});

test('a guest\'s account step and ticket pass an accessibility check, in English and Arabic', async ({ page }) => {
  await nights(page, [S1]);
  const acct = await stubAccount(page, { emergency: false });
  await book(page, () => BOOKED());
  for (const lang of ['en', 'ar']) {
    acct.owe(['emergency', 'nationality', 'birth_date']);
    await page.goto(`/petromin?lang=${lang}`);
    await pickCompany(page, 'Guest');
    expect(await axe(page), `${lang} the question`).toEqual([]);
    await page.click('#ac-no');
    await page.click('#ac-create-btn'); // every message showing
    expect(await axe(page), `${lang} create account with its messages`).toEqual([]);
    await page.click('.ac-to-signin');
    await page.click('#ac-signin-btn');
    expect(await axe(page), `${lang} sign in with its messages`).toEqual([]);
    await page.fill('#ac-ident', GUEST.email); await page.fill('#ac-spwd', 'ridewithme9');
    await page.click('#ac-signin-btn');
    await expect(page.locator('#ac-details')).toBeVisible();
    await page.click('#next'); // what the account owes, unanswered
    expect(await axe(page), `${lang} signed in, with what the account owes`).toEqual([]);
    await page.fill('#ac-company', 'Aramco Trading');
    await page.fill('#xem-name', 'Omar Alharbi'); await page.fill('#xem-phone', '598765432'); await page.selectOption('#xem-rel', 'parent');
    await page.selectOption('#ac-nat', { index: 1 });
    await page.selectOption('#ac-birth-y', '1990'); await page.selectOption('#ac-birth-m', '5'); await page.selectOption('#ac-birth-d', '17');
    await page.click('#next');
    await page.locator('#sessions .session').first().click();
    await page.click('#next');
    await page.click('#types .tile[data-v="Hybrid"]');
    await expect(page.locator('#types .tile[aria-checked="true"]')).toHaveCSS('background-color', 'rgb(26, 25, 25)'); // its colour has settled
    expect(await axe(page), `${lang} the bike`).toEqual([]);
    await toCheck(page);
    expect(await axe(page), `${lang} check and agree`).toEqual([]);
    await page.check('#waiver');
    await page.click('#submit');
    await expect(page.locator('#success')).toBeVisible();
    expect(await axe(page), `${lang} ticket`).toEqual([]);
    await page.evaluate(() => localStorage.clear());
  }
});

test('the account step speaks the page\'s language: its words, its lists and its messages', async ({ page }) => {
  await nights(page);
  await stubAccount(page);
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await setLang(page, 'ar');
  await expect(page.locator('#ac-ask-q')).toHaveText('هل لديك حساب في MicroMobility؟');
  await page.click('#ac-no');
  await page.click('#ac-create-btn');
  for (const id of ['f-ac-name', 'f-ac-gender', 'f-ac-email', 'f-ac-phone', 'f-ac-pwd', 'f-ac-height', 'f-em-name', 'f-ac-ack']) {
    await expect(page.locator(`#${id} .err`), id).not.toHaveText(/[A-Za-z]{4,}/); // no English left in a message
  }
  expect((await page.locator('#em-rel option').allTextContents()).join(' ')).not.toMatch(/[A-Za-z]{3,}/);
  await setLang(page, 'ja');
  await expect(page.locator('#ac-create .ac-h')).not.toHaveText('Create account');
  expect((await page.locator('#em-rel option').allTextContents()).join(' ')).not.toMatch(/Spouse|Parent|Friend|Choose/);
});

// What an independent review found in the last fixes (2026-12-25), each with its test.

// gmial.con: an ending that does not exist is never a real domain, so it is not asked about once and then taken.
test('an email whose ending does not exist, or with an apostrophe, is refused every time; one the database refuses is said on its box', async ({ page }) => {
  await nights(page);
  const acct = await stubAccount(page);
  const made: Record<string, unknown>[] = [];
  let bad = true;
  await page.route('**/rest/v1/rpc/customer_signup', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback();
    made.push(r.request().postDataJSON());
    return bad ? r.fulfill(json({ code: '22023', message: 'BAD_INPUT', details: 'email', hint: null }, 400)) : r.fallback();
  });
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await guestFill(page);
  const err = page.locator('#f-ac-email .err');
  for (const [email, says] of [['sara@gmial.con', 'Did you mean sara@gmail.com?'], ["sara.o'brien@outlook.com", 'Enter a valid email address']]) {
    await page.fill('#ac-email', email);
    for (let i = 0; i < 2; i++) {
      await page.click('#ac-create-btn');
      await expect(page.locator('#f-ac-email'), email).toHaveClass(/invalid/);
      await expect(err, email).toHaveText(says);
    }
  }
  expect(acct.of('customer_exists')).toEqual([]);
  // a look-alike with a real ending is asked about once, then taken as typed
  await page.fill('#ac-email', 'sara@smail.com');
  await page.click('#ac-create-btn');
  await expect(err).toHaveText('Did you mean sara@gmail.com?');
  expect(acct.of('customer_exists')).toEqual([]);
  await page.click('#ac-create-btn');
  await expect(err).toHaveText('Enter a valid email address');
  await expect(page.locator('#banner')).toBeHidden();
  expect(made).toHaveLength(1);
  bad = false;
  await page.fill('#ac-email', GUEST.email);
  await page.click('#ac-create-btn');
  await expect(page.locator('#ac-details')).toBeVisible();
  expect(made.map((b) => b.p_email)).toEqual(['sara@smail.com', GUEST.email]);
});

// The night was put back as the nights were read again: picked but shown nowhere, and Save refused for ever.
test('an Edit whose night was closed since: no night stays picked after the refusal, and Continue asks for one', async ({ page }) => {
  const SAVED = { kind: 'guest', name: GUEST.name, phone: GUEST.phone, company: 'Aramco Trading', type: 'Hybrid', status: 'waiting', price: 75, ref: 'MMC-41-abcdef', account: true, session: S1, bookingNo: 'I-003', riders: [], submittedAt: '2099-02-01T10:00:00Z' };
  await page.addInitScript((s) => { if (!localStorage.getItem('mm-petromin-registration')) localStorage.setItem('mm-petromin-registration', JSON.stringify(s)); }, SAVED);
  await nights(page, [S2]);
  await stubAccount(page);
  await page.route('**/rest/v1/rpc/petromin_invite_lookup', (r) => r.abort());
  const sent = await book(page, (_b, n) => (n === 1 ? { ok: false, error: 'session' } : BOOKED({ session: S2 })));
  await page.goto('/petromin?lang=en');
  await page.click('#edit');
  await page.fill('#ac-ident', GUEST.email); await page.fill('#ac-spwd', 'ridewithme9');
  await page.click('#ac-signin-btn');
  await page.click('#next');
  await page.check('#waiver'); await page.click('#submit');
  await expect(page.locator('.step[data-pane="session"]')).toBeVisible();
  await expect(page.locator('#f-session .err')).toHaveText('This session is no longer open');
  await expect(page.locator('#sessions .session')).toHaveCount(1);
  await page.click('#next'); // nothing picked: it stays here
  await expect(page.locator('.step[data-pane="session"]')).toBeVisible();
  await expect(page.locator('#f-session')).toHaveClass(/invalid/);
  await page.locator('#sessions .session').first().click();
  await page.click('#next');
  await page.check('#waiver'); await page.click('#submit');
  await expect(page.locator('.done-note')).toHaveText('Your booking was updated.');
  expect(sent.map((b) => b.p_session_id)).toEqual([S1.id, S2.id]);
});

test('a long email in "Did you mean ...?" and its button stay inside a 360 px page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await nights(page);
  await stubAccount(page);
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await page.click('#ac-no');
  const name = 'abdulrahman.alghamdi.community.riders12';
  for (const domain of ['smail.com', 'gmail.con']) {
    await page.fill('#ac-email', `${name}@${domain}`);
    await page.click('#ac-create-btn');
    await expect(page.locator('#f-ac-email .err')).toHaveText(`Did you mean ${name}@gmail.com?`);
    await expect(page.locator('#ac-email-fix')).toBeVisible();
    expect(await page.evaluate(() => [...document.querySelectorAll('#card *')].filter((el) => el.getBoundingClientRect().right > 360.5).map((el) => `${el.tagName}#${el.id}.${el.className}`)), domain).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), domain).toBeLessThanOrEqual(360);
  }
});

/* ── What is kept on the phone, and the summary (After the review of 2026-12-25) ── */
const PDRAFT = 'mm-petromin-draft';
const kept = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null') as { at: number; data: Record<string, unknown> } | null, PDRAFT);

test('a half-filled form is put back after a reload, the page says so, and Start over empties every step', async ({ page }) => {
  await nights(page);
  await stubAccount(page);
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('/petromin?lang=en');
  await expect(page.locator('#draft-note')).toBeHidden();
  await pickCompany(page, 'Guest');
  await page.click('#ac-no');
  await page.fill('#ac-first', 'Huda');
  await page.click('#ac-genders .tile[data-v="female"]');
  await page.fill('#ac-email', 'huda@gmail.com');
  await page.fill('#ac-pwd', 'ridewithme9');
  await page.fill('#em-name', 'Layla Salem');
  await expect.poll(async () => JSON.stringify(await kept(page))).toContain('Layla Salem');
  expect(JSON.stringify(await kept(page))).not.toContain('ridewithme9');
  const at = await page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)!); d.at -= 86400000; localStorage.setItem(k, JSON.stringify(d)); return d.at as number; }, PDRAFT);
  await page.reload();
  await expect(page.locator('#draft-note')).toContainText('Your answers are kept on this device.');
  await expect(page.locator('#companies .company[data-v="Guest"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#ac-first')).toHaveValue('Huda');
  await page.waitForTimeout(50);
  expect((await kept(page))!.at).toBe(at); // opening the page never keeps them longer
  await page.click('#next');
  await page.click('#ac-no');
  await page.click('#draft-clear');
  await expect(page.locator('.step[data-pane="company"]')).toBeVisible();
  await expect(page.locator('#next')).toBeVisible();
  await expect(page.locator('#draft-note')).toBeHidden();
  await expect(page.locator('#companies .company[aria-checked="true"]')).toHaveCount(0);
  for (const id of ['ac-first', 'ac-email', 'ac-pwd', 'em-name']) await expect(page.locator('#' + id), id).toHaveValue('');
  await expect(page.locator('#ac-genders .tile[aria-checked="true"]')).toHaveCount(0);
  expect(await kept(page)).toBeNull();
  expect(errs).toEqual([]);
});

test("the account's own questions: a date comes back whole, only what was typed is kept, and it goes once it is saved", async ({ page }) => {
  await nights(page);
  let height = 170;
  await stubAccount(page, { owes: ['birth_date', 'height', 'photo'], profile: { birth_date: '2001-02-15' } });
  await page.route('**/rest/v1/rpc/customer_profile', (r) => r.fulfill(json([{ id: GUEST.id, name: GUEST.name, email: GUEST.email, phone: GUEST.phone, height, birth_date: '2001-02-15', nationality: '' }])));
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await guestSignIn(page);
  await page.fill('#ac-company', 'Aramco Trading');
  await page.selectOption('#ac-birth-m', '3'); await page.selectOption('#ac-birth-d', '31');
  height = 171; // corrected on the booking site meanwhile
  await page.reload();
  await page.click('#next');
  await guestSignIn(page);
  for (const [id, v] of [['ac-birth-y', '2001'], ['ac-birth-m', '3'], ['ac-birth-d', '31'], ['ac-company', 'Aramco Trading'], ['ac-xheight', '171']]) await expect(page.locator('#' + id), id).toHaveValue(v);
  await page.fill('#ac-xheight', '172');
  await page.click('#next');
  await expect(page.locator('#ac-blocked')).toBeVisible(); // a photo is left, on the booking site
  await expect.poll(async () => (await kept(page))!.data.det).toEqual({ id: GUEST.id, v: { 'ac-company': 'Aramco Trading' } });
});

test('a refused sign-up names every problem of the contact too, and a line goes to the number, not its country code', async ({ page }) => {
  await nights(page);
  await stubAccount(page);
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await page.click('#ac-no');
  await page.click('#ac-create-btn');
  const ids = await page.locator('#errsum a').evaluateAll((a) => a.map((x) => x.getAttribute('data-f')));
  expect(ids).toEqual(['f-ac-name', 'f-ac-gender', 'f-ac-email', 'f-ac-phone', 'f-ac-pwd', 'f-ac-height', 'f-em-name', 'f-em-phone', 'f-em-rel', 'f-ac-ack']);
  await page.click('#errsum a[data-f="f-em-phone"]');
  await expect(page.locator('#em-phone')).toBeFocused();
  await page.click('#errsum a[data-f="f-em-rel"]');
  await expect(page.locator('#em-rel')).toBeFocused();
});

test('signed out: the next password is typed hidden, and the last sign-up is not there for the next person', async ({ page }) => {
  await nights(page);
  await stubAccount(page);
  await book(page, () => ({ ok: false, error: 'signin' }));
  await page.goto('/petromin?lang=en');
  await pickCompany(page, 'Guest');
  await page.click('#ac-no');
  await page.fill('#ac-first', 'Sara');
  await page.fill('#em-name', 'Omar Alharbi');
  await page.click('.ac-to-signin');
  await page.fill('#ac-ident', GUEST.email);
  await page.fill('#ac-spwd', 'ridewithme9');
  await page.click('#f-ac-spwd .pw-eye');
  await expect(page.locator('#ac-spwd')).toHaveAttribute('type', 'text');
  await page.click('#ac-signin-btn');
  await expect(page.locator('#ac-details')).toBeVisible();
  await expect(page.locator('#ac-spwd')).toHaveAttribute('type', 'password');
  await page.fill('#ac-company', 'Aramco Trading');
  await page.click('#next');
  await page.locator('#sessions .session').first().click();
  await page.click('#next');
  await page.click('#types .tile[data-v="Hybrid"]');
  await toCheck(page);
  await page.check('#waiver');
  await page.click('#submit');
  await expect(page.locator('#ac-signin')).toBeVisible();
  await expect(page.locator('#ac-spwd')).toHaveAttribute('type', 'password');
  await page.click('.ac-to-create');
  for (const id of ['ac-first', 'em-name']) await expect(page.locator('#' + id), id).toHaveValue('');
});

test('Cancel on Register another brings the ticket back without the summary or "Error:"', async ({ page }) => {
  await nights(page);
  const SAVED = { badge: 'A-12', name: 'Amal Booked', company: 'Petromin', phone: '+966512345678', height: 175, type: 'Hybrid', session: S1, bookingNo: 'P-001', riders: [], submittedAt: '2099-02-01T10:00:00Z' };
  await page.addInitScript((s) => localStorage.setItem('mm-petromin-registration', JSON.stringify(s)), SAVED);
  await page.goto('/petromin?lang=en');
  await page.click('#another');
  await page.click('#next');
  await expect(page.locator('#errsum')).toBeVisible();
  await expect(page).toHaveTitle(/^Error: /);
  await page.click('#cancel-edit');
  await expect(page.locator('#success')).toBeVisible();
  await expect(page.locator('#errsum')).toBeHidden();
  await expect(page).not.toHaveTitle(/^Error: /);
});

test('a long misspelt email and its suggestion stay inside a 320 px screen, in both directions', async ({ page }) => {
  await nights(page);
  await stubAccount(page);
  for (const lang of ['en', 'ar']) {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/petromin?lang=' + lang);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await pickCompany(page, 'Guest');
    await page.click('#ac-no');
    await page.fill('#ac-email', 'mohammed.alshehri.1990.riyadh@gmial.com');
    await page.click('#ac-create-btn');
    await expect(page.locator('#errsum')).toBeVisible();
    await expect(page.locator('#ac-email-fix')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBeLessThanOrEqual(320);
  }
});
