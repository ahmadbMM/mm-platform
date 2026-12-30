import { test, expect, type Page } from '@playwright/test';
import { flipLang } from './lang';

// micromobility.sa/farmhouse end to end in a browser, every database call stubbed (and the booking app it hands the
// rider on to): the code first (farm_night(code): the night it opens, never a count), the account ("Do you have a
// MicroMobility account?", the sign-up or the sign-in, or handed back signed in with ?code=), only the details the
// account still owes, who is coming (the holder and up to three family members, four in all per account), the farm
// night's own waiver, the booking (farm_book) and the hand-on to the booking app (customer_handoff_create -> ?signin=).
const json = (b: unknown, status = 200) => ({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, body: JSON.stringify(b) });
type Body = Record<string, unknown>;
type Answers = Partial<Record<string, (body: Body) => ReturnType<typeof json>>>;
const BOOKING = 'https://experiences.micromobility.sa/';
const CODE = 'FARM2099';
const NIGHT = {
  id: '2099-11-19-fh', date: '2099-11-19', day: 'Thursday', title: 'The Farmhouse Night', title_ar: 'ليلة فارم هاوس', time: '16:30 - 20:30',
  place: 'Farmhouse, Dhahban', place_ar: 'فارم هاوس، ذهبان', map: 'https://maps.app.goo.gl/farmhouse', ig: 'thefarmhouse.jed', state: 'open', max: 4, held: null as string[] | null,
};
const SARA = { id: 'c-sara', name: 'Sara Alharbi', email: 'sara.alharbi@gmail.com', phone: '+966552468013', height: 165, type_preference: 'Hybrid', birth_date: '1994-03-12', nationality: 'Saudi Arabia', gender: 'female', socials: { instagram: 'sara.rides' } };
const EM_ROW = { emergency_name: 'Layla Alharbi', emergency_phone: '+966551234567', emergency_relation: 'sibling', emergency2_name: null, emergency2_phone: null, emergency2_relation: null };
const HANDOFF = 'cd'.repeat(24);
const WAIVER = 'farm-2026-11-v1';
// farm_night: the code (any case) opens the night; signed in, the night says the names the account holds there.
const nightFor = (n: Partial<typeof NIGHT> = {}, held: string[] = []) => (b: Body) =>
  String(b.p_code || '').toUpperCase() === CODE
    ? json({ ok: true, code: CODE, signed_in: !!b.p_id, nights: [{ ...NIGHT, ...n, held: b.p_id ? held : null }] })
    : json({ ok: false, error: 'code' });

async function open(page: Page, qs = '', answers: Answers = {}, went = true) {
  // a hand-over code in the address: as after the form's own link to the booking site (forms/shared/account.js notes the
  // tab went for it), so it signs in at once; a code nobody here went for (went = false) asks "Continue as <name>?" first
  if (went && /[?&]code=/.test(qs)) await page.addInitScript(() => { try { sessionStorage.setItem('mm_form_handoff', String(Date.now())); } catch (e) { /* no storage */ } });
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const calls: { fn: string; body: Body }[] = [];
  let made: Body | null = null; // the account customer_signup made, which customer_profile then reads
  const base: Answers = {
    farm_night: nightFor(),
    customer_exists: () => json(false),
    customer_signup: (b) => { made = b; return json([{ id: b.p_id, session_token: 'tok-new' }]); },
    customer_consents: () => json({ privacy_version: '2026-11-14', ride_news: false }),
    customer_set_emergency: () => json(true),
    customer_set_emergency2: () => json(true),
    customer_login: () => json([{ id: 'c-sara', name: 'Sara Alharbi', email: SARA.email, phone: SARA.phone, height: 165, session_token: 'tok-in' }]),
    customer_pwd_state: () => json(false),
    customer_handoff_redeem: () => json([{ id: 'c-sara', name: 'Sara Alharbi', session_token: 'tok-handed' }]),
    customer_profile: (b) => json([made && b.p_id === made.p_id
      ? { id: made.p_id, name: made.p_name, email: made.p_email, phone: made.p_phone, height: made.p_height, type_preference: 'Any', birth_date: null, nationality: null, gender: made.p_gender, socials: null }
      : SARA]),
    customer_emergency: () => json([EM_ROW]),
    customer_whatsapp: (b) => json([made && b.p_id === made.p_id ? { phone: made.p_phone, whatsapp_same: null, whatsapp: null } : { phone: SARA.phone, whatsapp_same: true, whatsapp: null }]),
    customer_fix_fields: () => json([]),
    customer_fix_save: () => json([]),
    customer_set_birth_nat: () => json(true),
    customer_set_whatsapp: () => json(true),
    customer_set_socials: () => json(true),
    customer_set_height: () => json(true),
    farm_book: (b) => json({ ok: true, added: (b.p_family as string[]).length + 1, people: [made ? String(made.p_name) : 'Sara Alharbi', ...(b.p_family as string[])], session: { id: NIGHT.id, date: NIGHT.date } }),
    customer_handoff_create: () => json(HANDOFF),
  };
  await page.route('**/rest/v1/rpc/*', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill(json({}));
    const fn = r.request().url().split('/rpc/')[1];
    const body = JSON.parse(r.request().postData() || '{}');
    calls.push({ fn, body });
    const a = answers[fn] || base[fn];
    return r.fulfill(a ? a(body) : json({ code: 'PGRST202', message: 'Could not find the function' }, 404));
  });
  await page.route(BOOKING + '**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Booking app</title><p>booking app</p>' }));
  await page.goto('/farmhouse' + qs);
  const of = (fn: string) => calls.filter((c) => c.fn === fn).map((c) => c.body);
  return { errs, of };
}
async function code(page: Page, c = 'farm2099') {
  await expect(page.locator('#go')).toBeEnabled();
  await page.fill('#code', c);
  await page.click('#go');
}
async function signUp(page: Page, phone = '0552468013', em = '0551234567', email = 'Sara.Alharbi@Gmail.com') {
  await expect(page.locator('#p-ask')).toBeVisible();
  await page.click('#ask-no');
  await page.fill('#first', 'sara');
  await page.fill('#last', 'al-harbi');
  await page.click('#genders .tile[data-v="female"]');
  await page.fill('#email', email);
  await page.fill('#phone', phone);
  await page.fill('#pwd', 'Ride2Work');
  await page.fill('#em-name', 'Layla Alharbi');
  await page.fill('#em-phone', em);
  await page.selectOption('#em-rel', 'sibling');
  await page.click('#ack');
  await page.click('#create');
}
async function signIn(page: Page) {
  await expect(page.locator('#p-ask')).toBeVisible();
  await page.click('#ask-yes');
  await page.fill('#ident', 'sara.alharbi@gmail.com');
  await page.fill('#spwd', 'Ride2Work');
  await page.click('#signin');
}
async function send(page: Page) {
  await page.click('#waiver .tick-box');
  await page.click('#book');
}

test('the landing names the night and asks for the code, and shows nothing of the night before it', async ({ page }) => {
  const { errs, of } = await open(page);
  await expect(page.locator('#title')).toHaveText('The Farmhouse Night');
  await expect(page.locator('.hero .fh-mark')).toHaveAttribute('src', '/site/farm-logo.jpg');
  await expect(page.locator('#eyebrow')).toHaveText('MicroMobility community');
  await expect(page.locator('#facts')).toBeHidden();
  await expect(page.locator('#state')).toBeHidden();
  await expect(page.locator('#land-ig')).toBeHidden();
  await expect(page.locator('#f-code label')).toHaveText('Booking code');
  await expect(page.locator('main')).not.toContainText(/Dhahban|19 November|16:30|4:30/);
  expect(of('farm_night')).toEqual([]);
  expect(errs).toEqual([]);
});

test('a code that does not work is said on the code box, and nothing else happens', async ({ page }) => {
  const { of } = await open(page);
  await page.click('#go'); // empty
  await expect(page.locator('#f-code .err')).toHaveText('Enter your booking code');
  await code(page, 'NOPE1');
  await expect(page.locator('#f-code .err')).toHaveText("That code doesn't work. Check the code you were given.");
  await expect(page.locator('#v-landing')).toBeVisible();
  await expect(page.locator('#facts')).toBeHidden();
  await code(page, 'no spaces!'); // not a code at all: refused before it is sent
  await expect(page.locator('#f-code .err')).toHaveText("That code doesn't work. Check the code you were given.");
  expect(of('farm_night')).toEqual([{ p_code: 'NOPE1', p_id: null, p_token: null }]);
});

test('too many wrong codes from one address: the wait is said on the code box', async ({ page }) => {
  await open(page, '', { farm_night: () => json({ ok: false, error: 'throttled' }) });
  await code(page, 'NOPE2');
  await expect(page.locator('#f-code .err')).toHaveText('Too many wrong codes. Wait a few minutes, then try again.');
});

test('a good code goes on to the account question; Back shows the night, its times, venue, map and Instagram, never a count', async ({ page }) => {
  const { errs, of } = await open(page);
  await code(page, 'farm٢٠٩٩'); // Arabic-Indic digits are read as their digits
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#ask-q')).toHaveText('Do you have a MicroMobility account?');
  expect(of('farm_night')).toEqual([{ p_code: 'farm2099', p_id: null, p_token: null }]);
  await page.click('#back-land');
  const facts = page.locator('#facts');
  await expect(facts).toBeVisible();
  await expect(facts).toContainText('Thursday 19 November');
  await expect(facts).toContainText(/Arrival\s*4:30\s?pm/i);
  await expect(facts).toContainText(/Dinner\s*8:30\s?pm/i);
  await expect(facts).toContainText('Farmhouse, Dhahban');
  await expect(facts.locator('a')).toHaveAttribute('href', NIGHT.map);
  await expect(facts).toContainText('You and up to three family members');
  await expect(page.locator('#state')).toHaveText('Places open');
  await expect(page.locator('#land-ig')).toHaveAttribute('href', 'https://www.instagram.com/thefarmhouse.jed/');
  await expect(page.locator('#land-ig')).toHaveText('@thefarmhouse.jed');
  await expect(page.locator('#eyebrow')).toHaveText('MicroMobility community · 19 Nov 2099');
  expect(await page.locator('main').innerText()).not.toMatch(/\b\d+ (places|bookings|left|going)\b/i);
  expect(errs).toEqual([]);
});

for (const [digits, typed] of [['Hindi', 'farm२०९९'], ['Bengali', 'farm২০৯৯']] as const) {
  test(`a code typed with ${digits} digits is read as its digits`, async ({ page }) => {
    const { of } = await open(page);
    await code(page, typed);
    await expect(page.locator('#p-ask')).toBeVisible();
    expect(of('farm_night')).toEqual([{ p_code: 'farm2099', p_id: null, p_token: null }]);
  });
}

test('a night fully booked, or one whose bookings are over, stays on the landing with its words', async ({ page }) => {
  await open(page, '', { farm_night: nightFor({ state: 'full' }) });
  await code(page);
  await expect(page.locator('#state')).toHaveText('Fully booked');
  await expect(page.locator('#land-notice .notice-h')).toHaveText('The Farmhouse Night is fully booked.');
  await expect(page.locator('#p-ask')).toBeHidden();
  await expect(page.locator('#v-landing')).toBeVisible();
});

test('a good code whose night is over says bookings are closed', async ({ page }) => {
  await open(page, '', { farm_night: () => json({ ok: false, error: 'over' }) });
  await code(page);
  await expect(page.locator('#state')).toHaveText('Bookings closed');
  await expect(page.locator('#land-notice .notice-h')).toHaveText('Bookings for the Farmhouse Night are closed.');
  await expect(page.locator('#p-ask')).toBeHidden();
});

test('no account: the sign-up asks no height, the account is made, nothing more is owed, and the holder books alone', async ({ page }) => {
  const { errs, of } = await open(page);
  await code(page);
  await expect(page.locator('#f-height')).toHaveCount(0);
  await signUp(page);
  await expect(page.locator('#s-book')).toBeVisible(); // nothing owed: the details step is skipped
  await expect(page.locator('#b-made')).toBeVisible();
  await expect(page.locator('#st-title')).toHaveText('Who is coming');
  await expect(page.locator('#people-label')).toHaveText('People coming');
  await expect(page.locator('#ppl-n')).toHaveText('1');
  await expect(page.locator('#pn-you')).toHaveValue('Sara Al Harbi');
  await expect(page.locator('#pn-you')).toHaveAttribute('readonly', '');
  const signup = of('customer_signup')[0];
  expect(signup.p_height).toBeNull();
  expect(signup.p_name).toBe('Sara Al Harbi');
  expect(of('customer_set_emergency')).toHaveLength(1);
  await expect(page.locator('#review')).toContainText('Sara Al Harbi');
  await expect(page.locator('#review')).toContainText(CODE);
  await send(page);
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  await expect(page.locator('#done-sum')).toContainText('Sara Al Harbi');
  expect(of('farm_book')).toEqual([{ p_id: signup.p_id, p_token: 'tok-new', p_session: NIGHT.id, p_code: CODE, p_family: [], p_waiver: WAIVER }]);
  await page.waitForURL(BOOKING + '?signin=' + HANDOFF + '&tab=bookings&lang=en');
  expect(errs).toEqual([]);
});

test('an account: sign in, only what it still owes is asked (here the nationality), then who is coming', async ({ page }) => {
  let owes = ['nationality'];
  const { of } = await open(page, '', { customer_fix_fields: () => json(owes), customer_set_birth_nat: () => { owes = []; return json(true); }, customer_profile: () => json([{ ...SARA, nationality: null }]) });
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-details')).toBeVisible();
  await expect(page.locator('#f-nat')).toBeVisible();
  for (const id of ['#f-birth', '#f-ig', '#f-xheight', '#f-wa', '#xem-block']) await expect(page.locator(id)).toBeHidden();
  await page.selectOption('#nat', 'Saudi Arabia');
  await page.click('#d-next');
  await expect(page.locator('#s-book')).toBeVisible();
  await expect(page.locator('#b-made')).toBeHidden();
  expect(of('customer_set_birth_nat')).toEqual([{ p_id: 'c-sara', p_token: 'tok-in', p_birth_date: SARA.birth_date, p_nationality: 'Saudi Arabia' }]);
  expect(of('farm_night').at(-1)).toEqual({ p_code: CODE, p_id: 'c-sara', p_token: 'tok-in' });
});

// A flagged second contact, or a non-member's flagged Instagram, may be answered "I don't have one" (customer_fix_save's
// p_values.none, as the booking app's check-up offers it; bug hunt 2026-11-18): never a contact made up to get past.
test("a flagged second contact or a non-member's Instagram: I don't have one clears it, and the booking goes on", async ({ page }) => {
  let owes = ['emergency2', 'instagram'];
  const { of } = await open(page, '', {
    customer_fix_fields: () => json(owes),
    customer_fix_save: () => { owes = []; return json([]); },
    community_member: () => json(false),
    customer_emergency: () => json([{ ...EM_ROW, emergency2_name: 'Omar Alharbi', emergency2_phone: '+966559998877', emergency2_relation: 'friend' }]),
  });
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-details')).toBeVisible();
  await expect(page.locator('#xem2-box')).toBeVisible();
  await expect(page.locator('#xem2-none')).toHaveText("I don't have one");
  await expect(page.locator('#ig-none')).toBeVisible();
  await page.click('#xem2-none');
  await expect(page.locator('#xem2-box')).toBeHidden();
  await page.fill('#ig', '');
  await page.click('#ig-none');
  await page.click('#d-next');
  await expect(page.locator('#s-book')).toBeVisible();
  expect(of('customer_fix_save')[0]).toEqual({ p_id: 'c-sara', p_token: 'tok-in', p_values: { none: ['instagram', 'emergency2'] } });
  expect(of('customer_set_emergency2')).toEqual([]);
  expect(of('customer_set_socials')).toEqual([]);
});

test("a Community member's flagged Instagram is not offered I don't have one", async ({ page }) => {
  await open(page, '', { customer_fix_fields: () => json(['instagram']), community_member: () => json(true) });
  await code(page);
  await signIn(page);
  await expect(page.locator('#f-ig')).toBeVisible();
  await expect(page.locator('#ig-none')).toBeHidden();
});

test('family members: up to four in all, each named by the rules a booking takes, and sent without the holder', async ({ page }) => {
  const { of } = await open(page);
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-book')).toBeVisible();
  await expect(page.locator('#ppl-dec')).toBeDisabled();
  for (let i = 0; i < 3; i++) await page.click('#ppl-inc');
  await expect(page.locator('#ppl-n')).toHaveText('4');
  await expect(page.locator('#ppl-inc')).toBeDisabled();
  await expect(page.locator('#people .person')).toHaveCount(4);
  await page.click('#ppl-dec');
  await expect(page.locator('#people input[data-k]')).toHaveCount(2);
  // the phone keyboard's key: Next, and Go on the last name, where it sends the request
  await expect(page.locator('#pn-0')).toHaveAttribute('enterkeyhint', 'next');
  await expect(page.locator('#pn-1')).toHaveAttribute('enterkeyhint', 'go');
  await page.click('#waiver .tick-box');
  await page.click('#book');
  await expect(page.locator('#f-pn-0 .err')).toHaveText('Enter their name');
  await page.fill('#pn-0', 'L');
  await page.fill('#pn-1', 'Omar 2');
  await page.click('#book');
  await expect(page.locator('#f-pn-0 .err')).toHaveText('Use letters and spaces only, with at least two letters in each part of the name.');
  await expect(page.locator('#f-pn-1 .err')).toHaveText('Use letters and spaces only, with at least two letters in each part of the name.');
  await page.fill('#pn-0', 'lina alharbi');
  await page.fill('#pn-1', 'Omar-Alharbi'); // a dash becomes a space as it is typed
  await expect(page.locator('#pn-1')).toHaveValue('Omar Alharbi');
  await expect(page.locator('#review')).toContainText('Lina Alharbi');
  await page.click('#book');
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(of('farm_book').map((b) => b.p_family)).toEqual([['Lina Alharbi', 'Omar Alharbi']]);
  await expect(page.locator('#done-sum')).toContainText('Omar Alharbi');
});

test('an account that already holds two places: they are listed, and only family members are added, two at most', async ({ page }) => {
  const { of } = await open(page, '', { farm_night: nightFor({}, ['Sara Alharbi', 'Lina Alharbi']) });
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-book')).toBeVisible();
  await expect(page.locator('#held li')).toHaveText(['Sara Alharbi', 'Lina Alharbi']);
  await expect(page.locator('#people-label')).toHaveText('Family members to add');
  await expect(page.locator('#pn-you')).toHaveCount(0);
  await page.click('#ppl-inc');
  await expect(page.locator('#ppl-n')).toHaveText('2');
  await expect(page.locator('#ppl-inc')).toBeDisabled();
  await page.fill('#pn-0', 'Omar Alharbi');
  await page.fill('#pn-1', 'Huda Alharbi');
  await send(page);
  await expect(page.locator('#done-title')).toBeVisible();
  expect(of('farm_book').map((b) => b.p_family)).toEqual([['Omar Alharbi', 'Huda Alharbi']]);
});

test('an account that already holds four places: nothing more to add, and its booking is one press away', async ({ page }) => {
  await open(page, '', { farm_night: nightFor({}, ['Sara Alharbi', 'Lina Alharbi', 'Omar Alharbi', 'Huda Alharbi']) });
  await code(page);
  await signIn(page);
  await expect(page.locator('#b-notice .notice-h')).toHaveText('Your booking already has four people, the most one account can bring.');
  await expect(page.locator('#b-open')).toBeVisible();
  await expect(page.locator('#book')).toBeDisabled();
  await expect(page.locator('#f-people')).toBeHidden();
  await page.click('#b-open');
  await page.waitForURL(BOOKING + '?signin=' + HANDOFF + '&tab=bookings&lang=en');
});

test('a night for one place per account (max 1): the holder alone, no family step, and one place held says so', async ({ page }) => {
  const { of } = await open(page, '', { farm_night: nightFor({ max: 1 }) });
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-book')).toBeVisible();
  await expect(page.locator('#f-people')).toBeHidden();
  await expect(page.locator('#pn-you')).toBeVisible();
  await expect(page.locator('#people input[data-k]')).toHaveCount(0);
  await send(page);
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(of('farm_book').map((b) => b.p_family)).toEqual([[]]);
});

test('a night for one place per account says Just you, and an account already on it is told it has its place', async ({ page }) => {
  await open(page, '', { farm_night: nightFor({ max: 1 }, ['Sara Alharbi']) });
  await code(page);
  await page.click('#back-land');
  await expect(page.locator('#facts')).toContainText('Just you, one place per account');
  await expect(page.locator('#facts')).not.toContainText('family');
  await page.click('#go');
  await signIn(page);
  await expect(page.locator('#b-notice .notice-h')).toHaveText('You already have your place on this night.');
  await expect(page.locator('#book')).toBeDisabled();
  await expect(page.locator('#b-open')).toBeVisible();
});

for (const [error, check] of [
  ['room', async (page: Page) => expect(page.locator('#f-people .err')).toHaveText('There are not enough places left for everyone. Try with fewer people.')],
  ['full', async (page: Page) => expect(page.locator('#b-notice .notice-h')).toHaveText('The Farmhouse Night is fully booked.')],
  ['session', async (page: Page) => expect(page.locator('#b-notice .notice-h')).toHaveText('Bookings for the Farmhouse Night are closed.')],
  ['waiver', async (page: Page) => expect(page.locator('#banner')).toContainText('The waiver has changed. Reload this page to read the new one.')],
  ['fix', async (page: Page) => { await expect(page.locator('#banner')).toContainText('Your account still needs a few details before it can book.'); await expect(page.locator('.step:not([hidden])')).toHaveCount(1); }],
  ['throttled', async (page: Page) => expect(page.locator('#banner')).toContainText(/Too many|attempts|tries/i)],
  ['signin', async (page: Page) => { await expect(page.locator('#banner')).toContainText('You were signed out. Sign in again to book.'); await expect(page.locator('#p-signin')).toBeVisible(); }],
  ['code', async (page: Page) => { await expect(page.locator('#v-landing')).toBeVisible(); await expect(page.locator('#f-code .err')).toHaveText("That code doesn't work. Check the code you were given."); }],
  ['name', async (page: Page) => expect(page.locator('#f-pn-0 .err')).toHaveText('Use letters and spaces only, with at least two letters in each part of the name.')],
] as const) {
  test(`farm_book's "${error}" is answered in its own words`, async ({ page }) => {
    await open(page, '', { farm_book: () => json({ ok: false, error, name: 'Lina Alharbi' }) });
    await code(page);
    await signIn(page);
    await page.click('#ppl-inc');
    await page.fill('#pn-0', 'Lina Alharbi');
    await send(page);
    await check(page);
  });
}

test('farm_book\'s "cap": the night is read again and the four already held are said', async ({ page }) => {
  let held: string[] = [];
  await open(page, '', {
    farm_night: (b) => nightFor({}, held)(b),
    farm_book: () => { held = ['Sara Alharbi', 'A One', 'B Two', 'C Three']; return json({ ok: false, error: 'cap', held: 4 }); },
  });
  await code(page);
  await signIn(page);
  await send(page);
  await expect(page.locator('#b-notice .notice-h')).toHaveText('Your booking already has four people, the most one account can bring.');
});

test('the farm night\'s own waiver: its title opens it, and the box must be ticked', async ({ page }) => {
  await open(page);
  await code(page);
  await signIn(page);
  await expect(page.locator('#wv-open')).toHaveText('Farm House Night waiver');
  await expect(page.locator('#waiver-lbl')).toContainText('I have read the waiver and agree for myself and on behalf of everyone on this booking');
  await page.click('#book');
  await expect(page.locator('#f-waiver .err')).toHaveText('Tick the box to accept the waiver');
  await page.click('#wv-open');
  await expect(page.locator('#wv')).toBeVisible();
  await expect(page.locator('#wv-body')).toContainText('animals that can bite, kick or scratch');
  const box = await page.locator('#wv .modal-box').boundingBox();
  const vp = page.viewportSize()!;
  expect(Math.abs(box!.x + box!.width / 2 - vp.width / 2)).toBeLessThan(2); // centred (the owner's rule)
  await page.keyboard.press('Escape');
  await expect(page.locator('#wv')).toBeHidden();
});

test('in Arabic the page reads right to left, the night in its Arabic names, the waiver its own', async ({ page }) => {
  await open(page, '?lang=ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#title')).toHaveText('ليلة فارم هاوس');
  await code(page);
  await page.click('#back-land');
  await expect(page.locator('#facts')).toContainText('فارم هاوس، ذهبان');
  await expect(page.locator('#facts')).toContainText('الخميس 19 نوفمبر'); // no comma after the weekday
  await expect(page.locator('#facts')).toContainText('4:30 م');
  await expect(page.locator('#facts')).toContainText('الوصول');
  await expect(page.locator('#facts')).toContainText('العشاء');
  await page.click('#go');
  await signIn(page);
  await expect(page.locator('#wv-open')).toHaveText('إقرار ليلة المزرعة');
  await expect(page.locator('#st-title')).toHaveText('من سيحضر');
  await flipLang(page);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('#st-title')).toHaveText('Who is coming');
});

test('in Urdu too the page reads right to left, in its own words', async ({ page }) => {
  await open(page, '?lang=ur');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#title')).toHaveText('فارم ہاؤس نائٹ');
  await expect(page.locator('#f-code label')).toHaveText('بکنگ کوڈ');
});

test('at 320px nothing runs off the side, the landing or the booking step', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await open(page);
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await wide()).toBeLessThanOrEqual(0);
  await code(page);
  await signIn(page);
  for (let i = 0; i < 3; i++) await page.click('#ppl-inc');
  await expect(page.locator('#people .person')).toHaveCount(4);
  expect(await wide()).toBeLessThanOrEqual(0);
});

test('a forgotten password goes to the booking app, and the code waits for the way back signed in', async ({ page }) => {
  const { of } = await open(page);
  await code(page);
  await page.click('#ask-yes');
  await expect(page.locator('#si-other')).toHaveAttribute('href', BOOKING + '?handoff=farmhouse&lang=en&auth=forgot');
  await page.evaluate(() => document.getElementById('si-other')!.addEventListener('click', (e) => e.preventDefault())); // stay to read this tab's storage
  await page.click('#si-other');
  expect(await page.evaluate(() => sessionStorage.getItem('mm-farmhouse-code'))).toBe(CODE);
  expect(of('farm_night')).toHaveLength(1);
});

test('handed back signed in (?code=) with the code kept: the code is read again and on to who is coming', async ({ page }) => {
  await page.addInitScript((c) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('mm-farmhouse-code', c); sessionStorage.setItem('seeded', '1'); } }, CODE);
  const { of } = await open(page, '?code=' + 'ab'.repeat(24));
  await expect(page.locator('#s-book')).toBeVisible();
  expect(of('customer_handoff_redeem')).toHaveLength(1);
  expect(of('farm_night')).toEqual([{ p_code: CODE, p_id: 'c-sara', p_token: 'tok-handed' }, { p_code: CODE, p_id: 'c-sara', p_token: 'tok-handed' }]);
  await expect(page.locator('#pn-you')).toHaveValue('Sara Alharbi');
});

// The fixes of the full review of 2026-12-24 that a rebuild had erased (they had been written into the built page): each
// has its test here, so the next build cannot lose one unseen.

// Cote d'Ivoire (+225 07 ...) and Congo (+242 06 ...): the leading 0 is part of the number there (form-community-1-1).
test('a number whose country keeps its leading 0 (+225 07 ...) is taken with it; a trunk 0 still goes', async ({ page }) => {
  const { errs, of } = await open(page);
  await code(page);
  await signUp(page, '+225 07 48 29 15 36', '055 123 4567');
  await expect(page.locator('#s-book')).toBeVisible();
  expect(of('customer_exists')[1]).toEqual({ p_email: '', p_phone: '+2250748291536' });
  expect(of('customer_signup')[0].p_phone).toBe('+2250748291536');
  expect(of('customer_set_emergency')[0].p_phone).toBe('+966551234567');
  expect(errs).toEqual([]);
});

// A code nobody on this tab went for asks whose account it is (forms/shared/account.js); No is an answer, not a failure.
test('a hand-over code this tab did not go for asks "Continue as ...?": Not me stays signed out with no "expired" banner', async ({ page }) => {
  const { errs, of } = await open(page, `?code=${'ab'.repeat(24)}`, {}, false);
  await expect(page.locator('#mm-ho-q')).toHaveText('Continue as Sara Alharbi?');
  await page.click('#mm-ho-no');
  await expect(page.locator('#mm-ho-ask')).toHaveCount(0);
  await expect(page.locator('#banner')).toBeHidden();
  await expect(page.locator('#land-who')).toBeHidden();
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible(); // signed out: the account is asked
  expect(of('customer_profile')).toEqual([]);
  expect(errs).toEqual([]);
});

// Every call is given up after 20 s (forms-family-7, web-resilience-3): that one timer is 300 ms while an answer stays
// away, and itself again for the calls that are answered.
const quick = (page: Page, on: boolean) => page.evaluate((x) => {
  const w = window as unknown as { __st?: typeof window.setTimeout }, st = (w.__st = w.__st || window.setTimeout);
  window.setTimeout = x ? ((g: TimerHandler, ms?: number, ...a: unknown[]) => st(g, ms === 20000 ? 300 : ms, ...a)) as typeof window.setTimeout : st;
}, on);
// The page asks for less motion too, so the box a refusal goes to is there at once (web-a11y-9).
test('a call that is never answered is given up and said; less motion asked for, a refused box is brought up at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.evaluate(() => {
    const w = window as unknown as { __into: string[] }, f = Element.prototype.scrollIntoView;
    w.__into = [];
    Element.prototype.scrollIntoView = function (o?: boolean | ScrollIntoViewOptions) { w.__into.push(String((o as ScrollIntoViewOptions)?.behavior)); return f.call(this, o); };
  });
  let stalled = true;
  await page.route('**/rest/v1/rpc/customer_login', async (r) => { if (!stalled) await r.fallback(); });
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible();
  await page.click('#ask-yes');
  await page.click('#signin'); // both boxes empty: the summary, and a line of it goes to its box
  await expect(page.locator('#errsum')).toBeFocused();
  await page.locator('#errsum a').first().click();
  await expect(page.locator('#ident')).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as { __into: string[] }).__into)).toContain('auto');
  expect(await page.evaluate(() => (window as unknown as { __into: string[] }).__into)).not.toContain('smooth');
  await page.fill('#ident', 'sara.alharbi@gmail.com');
  await page.fill('#spwd', 'Ride2Work');
  await quick(page, true);
  await page.click('#signin');
  await expect(page.locator('#banner .banner-text')).toHaveText('Something went wrong on our side. Try again in a minute.');
  await expect(page.locator('#signin')).toBeEnabled();
  stalled = false; await quick(page, false);
  await page.click('#signin');
  await expect(page.locator('#s-book')).toBeVisible();
});

// Create account's calls go one after another, so the wait was 20 s for each: the first one given up is the last one made.
test('Create account on a connection that never answers: one lookup is waited for, then our own trouble is said', async ({ page }) => {
  const { of } = await open(page);
  const asked: Body[] = [];
  let stalled = (b: Body) => b.p_email !== '';
  await page.route('**/rest/v1/rpc/customer_exists', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback();
    const b = JSON.parse(r.request().postData() || '{}') as Body;
    asked.push(b);
    if (!stalled(b)) await r.fallback();
  });
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible();
  await quick(page, true);
  const lost = async (n: number) => {
    await expect(page.locator('#create')).toBeEnabled();
    await expect(page.locator('#banner')).toBeVisible();
    await expect(page.locator('#banner .banner-text')).toHaveText('Something went wrong on our side. Try again in a minute.');
    expect(asked).toHaveLength(n);
    expect(of('customer_signup')).toEqual([]);
  };
  await signUp(page);
  await lost(1); // the email's, once
  stalled = (b) => b.p_phone !== ''; // the email's is answered, the mobile's is not
  await page.click('#create');
  await lost(3);
  stalled = () => false; await quick(page, false);
  await page.click('#create');
  await expect(page.locator('#s-book')).toBeVisible();
  expect(of('customer_signup')).toHaveLength(1);
});

// The 20 s limit makes "no answer" more frequent, and farm_book gives a name sent twice two places: Book pressed again
// reads the night first.
test('a booking whose answer never came is looked up before it is sent again: no family member gets two places', async ({ page }) => {
  let held: string[] = [], made = true, sent = 0;
  await open(page, '', { farm_night: (b) => nightFor({}, held)(b) });
  await page.route('**/rest/v1/rpc/farm_book', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback();
    sent++;
    if (made) held = ['Sara Alharbi', ...(JSON.parse(r.request().postData() || '{}').p_family as string[])];
    await r.abort(); // made or not, the answer is lost
  });
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-book')).toBeVisible();
  await page.click('#ppl-inc');
  await page.fill('#pn-0', 'Lina Alharbi');
  // lost and not made: the night holds nobody, so it is sent again
  made = false;
  await send(page);
  await expect(page.locator('#banner .banner-text')).toHaveText('No connection. Check your internet and try again.');
  made = true;
  await page.click('#book');
  await expect.poll(() => sent).toBe(2);
  await expect(page.locator('#banner')).toBeVisible();
  await expect(page.locator('#book')).toBeEnabled();
  // lost but made: the names are on the night, so it is booked and not sent a third time
  await page.click('#book');
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  await expect(page.locator('#done-sum')).toContainText('Lina Alharbi');
  expect(sent).toBe(2);
});

// The night as the database keeps it, for the lost answers below: farm_book adds the holder only when the account holds no
// place, then the names sent; the answer is lost while `lost` is on.
async function lossy(page: Page, night: { held: string[]; lost: boolean }) {
  const sent: string[][] = [];
  await page.route('**/rest/v1/rpc/farm_book', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback();
    const fam = (JSON.parse(r.request().postData() || '{}') as Body).p_family as string[];
    sent.push(fam);
    const was = night.held.length;
    night.held = [...(was ? night.held : ['Sara Alharbi']), ...fam];
    if (night.lost) return r.abort();
    await r.fulfill(json({ ok: true, added: night.held.length - was, people: night.held, session: { id: NIGHT.id, date: NIGHT.date } }));
  });
  return sent;
}

test('someone added after a lost answer is sent, and only they are; a night that could not be read sends nothing', async ({ page }) => {
  const night = { held: [] as string[], lost: true };
  let refused = '';
  const { errs } = await open(page, '', { farm_night: (b) => (refused ? json({ ok: false, error: refused }) : nightFor({}, night.held)(b)) });
  const sent = await lossy(page, night);
  const said = page.locator('#banner .banner-text');
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-book')).toBeVisible();
  await page.click('#ppl-inc');
  await page.fill('#pn-0', 'Lina Alharbi');
  await send(page);
  await expect(said).toHaveText('No connection. Check your internet and try again.');
  await page.click('#ppl-inc');
  await page.fill('#pn-1', 'Omar Alharbi');
  // the look-up refused: nothing is sent, and the next press looks again
  refused = 'throttled';
  await page.click('#book');
  await expect(said).toHaveText('Too many wrong codes. Wait a few minutes, then try again.');
  await expect(page.locator('#book')).toBeEnabled();
  expect(sent).toEqual([['Lina Alharbi']]);
  refused = ''; night.lost = false;
  await page.click('#book');
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(sent).toEqual([['Lina Alharbi'], ['Omar Alharbi']]);
  expect(night.held).toEqual(['Sara Alharbi', 'Lina Alharbi', 'Omar Alharbi']);
  const people = page.locator('#done-sum > div').filter({ has: page.locator('dt', { hasText: 'People' }) }).locator('bdi');
  await expect(people).toHaveText(['Sara Alharbi', 'Lina Alharbi', 'Omar Alharbi']);
  expect(errs).toEqual([]);
});

test('back to the night after a lost answer that was booked: who has a place is on the booking, not in a box to send again', async ({ page }) => {
  const night = { held: [] as string[], lost: true };
  await open(page, '', { farm_night: (b) => nightFor({}, night.held)(b) });
  const sent = await lossy(page, night);
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-book')).toBeVisible();
  await page.click('#ppl-inc');
  await page.fill('#pn-0', 'Lina Alharbi');
  await send(page);
  await expect(page.locator('#banner .banner-text')).toHaveText('No connection. Check your internet and try again.');
  await page.click('#back-book');
  await page.click('#go');
  await expect(page.locator('#s-book')).toBeVisible();
  await expect(page.locator('#held li')).toHaveText(['Sara Alharbi', 'Lina Alharbi']);
  await expect(page.locator('#people input[data-k]')).toHaveCount(1);
  await expect(page.locator('#pn-0')).toHaveValue('');
  night.lost = false;
  await page.fill('#pn-0', 'Omar Alharbi');
  await page.click('#book');
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(sent).toEqual([['Lina Alharbi'], ['Omar Alharbi']]);
});

// What an independent review found in those fixes (2026-12-25), each with its test.

// pcloud.com, smail.uni-koeln.de, yahooinc.com ... are real mail domains: asked about once, as on the Community form.
test('an email whose domain only looks like a big provider\'s is asked about once, then taken as typed; an ending that does not exist stays refused', async ({ page }) => {
  const { errs, of } = await open(page);
  await code(page);
  await signUp(page, undefined, undefined, 'sara@gmail.con');
  await expect(page.locator('#f-email .err')).toBeVisible();
  // straight from its box, as below: one that was left has asked already, and the button takes it at the first press
  await page.fill('#email', 'Sara@pcloud.com');
  await page.click('#create');
  const warn = page.locator('#f-email .warn');
  await expect(warn).toHaveText('Did you mean sara@icloud.com? If sara@pcloud.com is right, press the button again.');
  await expect(page.locator('#email-fix')).toHaveText('Use sara@icloud.com');
  await flipLang(page);
  await expect(warn).toHaveText('هل تقصد sara@icloud.com؟ إذا كان sara@pcloud.com صحيحًا، فاضغط الزر مرة أخرى.');
  await flipLang(page);
  // a misspelling is asked about the same way, each one on its own, and one tap puts it right
  await page.fill('#email', 'sara@gmial.com');
  await page.click('#create');
  await expect(warn).toHaveText('Did you mean sara@gmail.com? If sara@gmial.com is right, press the button again.');
  await page.click('#email-fix');
  await expect(page.locator('#email')).toHaveValue('sara@gmail.com');
  // a provider's own name with an ending it does not have: refused every time
  await page.fill('#email', 'sara@gmail.con');
  for (let i = 0; i < 2; i++) {
    await page.click('#create');
    await expect(page.locator('#f-email .err')).toHaveText('Did you mean sara@gmail.com?');
  }
  expect(of('customer_exists')).toEqual([]);
  await page.fill('#email', 'sara@pcloud.com');
  await page.click('#create');
  await expect(warn).toBeVisible();
  expect(of('customer_exists')).toEqual([]);
  await page.click('#create');
  await expect(page.locator('#s-book')).toBeVisible();
  expect(of('customer_signup')[0].p_email).toBe('sara@pcloud.com');
  expect(errs).toEqual([]);
});

test('mailboxes named abc, na or no are real; an apostrophe is refused at the box, as the database refuses it', async ({ page }) => {
  const { of } = await open(page);
  await code(page);
  await page.click('#ask-no');
  for (const [email, says] of [['abc@outlook.com', ''], ['na@micromobility.sa', ''], ['no1@gmail.com', ''], ['sara@umail.ucsb.edu', 'warned'], ['test1@gmail.com', 'invalid'], ["sara.o'brien@outlook.com", 'invalid']]) {
    await page.fill('#email', email);
    await page.click('#create');
    expect(await page.locator('#f-email').evaluate((f) => ['invalid', 'warned'].filter((c) => f.classList.contains(c)).join()), email).toBe(says);
  }
  await expect(page.locator('#f-email .err')).toHaveText('Enter a valid email address');
  expect(of('customer_exists')).toEqual([]);
});

test('an email the database refuses is said on its box, not as a lost connection', async ({ page }) => {
  await open(page, '', { customer_signup: () => json({ code: '22023', message: 'BAD_INPUT', details: 'email', hint: null }, 400) });
  await code(page);
  await signUp(page);
  await expect(page.locator('#f-email .err')).toHaveText('Enter a valid email address');
  await expect(page.locator('#email')).toBeFocused();
  await expect(page.locator('#banner')).toBeHidden();
});

test('a family name of one Chinese character is taken, for the account, its contact and a family member; an initial is not', async ({ page }) => {
  const { of } = await open(page);
  await code(page);
  await signUp(page, undefined, undefined, 'sara@gmail.con'); // refused: the boxes stay
  await page.fill('#first', '小明'); await page.fill('#last', 'J');
  await page.fill('#email', 'xiaoming@gmail.com');
  await page.click('#create');
  await expect(page.locator('#f-name .err')).toHaveText('Write your first and last name in full, not initials');
  await page.fill('#last', '王');
  await page.fill('#em-name', '李 娜');
  await page.click('#create');
  await expect(page.locator('#s-book')).toBeVisible();
  expect(of('customer_signup')[0].p_name).toBe('小明 王');
  expect(of('customer_set_emergency')[0].p_name).toBe('李 娜');
  await page.click('#ppl-inc');
  await page.fill('#pn-0', '王 J');
  await send(page);
  await expect(page.locator('#f-pn-0 .err')).toHaveText('Use letters and spaces only, with at least two letters in each part of the name.');
  await page.fill('#pn-0', '王 小红');
  await page.click('#book');
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(of('farm_book').map((b) => b.p_family)).toEqual([['王 小红']]);
});

// The space between two groups is put back as it is deleted: the caret goes over it, or every press there does nothing.
test('a digit fixed in the middle of a number keeps the caret there, and Backspace and Delete go on across a group\'s space', async ({ page }) => {
  await open(page, '', { customer_fix_fields: () => json(['whatsapp']) });
  await code(page);
  await signUp(page, undefined, undefined, 'sara@gmail.con'); // refused: the boxes stay
  const edits = async (id: string) => {
    const box = page.locator(id);
    const from = async (digits: string, caret: number, key: string, times: number) => {
      await box.fill(digits);
      await box.evaluate((el, at) => (el as HTMLInputElement).setSelectionRange(at, at), caret);
      for (let i = 0; i < times; i++) await page.keyboard.press(key);
    };
    await from('501234567', 4, 'Backspace', 1); // 50 1|23 4567
    await page.keyboard.type('98');
    await expect(box, id).toHaveValue('50 982 34567');
    await from('551234567', 7, 'Backspace', 2); // 55 123 |4567: over the space, then the 3
    await page.keyboard.type('8'); // and what is typed goes where the 3 was
    await expect(box, id).toHaveValue('55 128 4567');
    await from('551234567', 6, 'Delete', 3); // 55 123| 4567
    await expect(box, id).toHaveValue('55 123 67');
  };
  await edits('#phone');
  await page.fill('#phone', '0552468013');
  await page.fill('#email', 'sara@gmail.com');
  await page.click('#create');
  await expect(page.locator('#s-details')).toBeVisible();
  await page.click('#was .tile[data-v="no"]');
  await edits('#wa');
});

test('the arrow keys stay on the WhatsApp question; a tap on No opens its number box for typing', async ({ page }) => {
  await open(page, '', { customer_fix_fields: () => json(['whatsapp']) });
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-details')).toBeVisible();
  const yes = page.locator('#was .tile[data-v="yes"]'), no = page.locator('#was .tile[data-v="no"]');
  await yes.focus();
  await page.keyboard.press('ArrowRight');
  await expect(no).toBeFocused();
  await expect(no).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#f-wanum')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(yes).toBeFocused();
  await expect(page.locator('#f-wanum')).toBeHidden();
  await no.click();
  await expect(page.locator('#wa')).toBeFocused();
});

// A shared phone: the box emptied by the sign-in stayed readable, so the next password typed there showed.
test('a password shown with the eye: once signed in, and signed out again, its box is empty and hidden', async ({ page }) => {
  await open(page, '', { farm_book: () => json({ ok: false, error: 'signin' }) });
  await code(page);
  await page.click('#ask-yes');
  await page.fill('#ident', 'sara.alharbi@gmail.com');
  await page.fill('#spwd', 'Ride2Work');
  await page.click('#f-spwd .pw-eye');
  await expect(page.locator('#spwd')).toHaveAttribute('type', 'text');
  await page.click('#signin');
  await expect(page.locator('#s-book')).toBeVisible();
  await send(page);
  await expect(page.locator('#banner .banner-text')).toHaveText('You were signed out. Sign in again to book.');
  await expect(page.locator('#p-signin')).toBeVisible();
  await expect(page.locator('#spwd')).toHaveValue('');
  await expect(page.locator('#spwd')).toHaveAttribute('type', 'password');
  await expect(page.locator('#f-spwd .pw-eye')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#f-spwd .pw-eye')).toHaveAttribute('aria-label', 'Show password');
});

test('a long email in the "Did you mean ...?" line does not make a 360 px page wider', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  await code(page);
  await page.click('#ask-no');
  const name = 'abdulrahman.alghamdi.community.riders12';
  for (const [domain, line] of [['smail.com', '.warn'], ['gmail.con', '.err']]) {
    await page.fill('#email', `${name}@${domain}`);
    await page.click('#create');
    await expect(page.locator(`#f-email ${line}`)).toContainText(`Did you mean ${name}@gmail.com?`);
    await expect(page.locator('#email-fix')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), domain).toBeLessThanOrEqual(360);
  }
});

/* ── What is kept on the phone, and what is said as a box is left (After the review of 2026-12-25) ── */
const DRAFT = 'mm-farmhouse-draft';
const keptAt = (page: Page) => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) || 'null') as { at: number } | null)?.at ?? null, DRAFT);
async function toAsk(page: Page) {
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible();
}

test('a half-filled sign-up is put back after a reload, the page says so, and Start over empties it', async ({ page }) => {
  const { errs } = await open(page);
  await toAsk(page);
  await page.click('#ask-no');
  await expect(page.locator('#draft-note')).toBeHidden(); // nothing kept yet
  await page.fill('#first', 'Huda');
  await page.fill('#last', 'Salem');
  await page.click('#genders .tile[data-v="female"]');
  await page.fill('#email', 'huda.salem@gmail.com');
  await page.fill('#phone', '0552468013');
  await page.fill('#pwd', 'Ride2Work');
  await page.fill('#em-name', 'Layla Salem');
  await page.selectOption('#em-rel', 'sibling');
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k) || '', DRAFT)).toContain('sibling');
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('Ride2Work');
  // kept since yesterday: opening the page puts the answers back and never makes them a day younger
  const at = await page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)!); d.at -= 86400000; localStorage.setItem(k, JSON.stringify(d)); return d.at as number; }, DRAFT);
  await page.reload();
  await toAsk(page);
  await page.click('#ask-no');
  await expect(page.locator('#draft-note')).toContainText('Your answers are kept on this device.');
  for (const [id, v] of [['first', 'Huda'], ['last', 'Salem'], ['email', 'huda.salem@gmail.com'], ['em-name', 'Layla Salem'], ['em-rel', 'sibling'], ['pwd', '']]) await expect(page.locator('#' + id), id).toHaveValue(v);
  await expect(page.locator('#genders .tile[data-v="female"]')).toHaveAttribute('aria-checked', 'true');
  expect(await keptAt(page)).toBe(at);
  // the next person on this phone
  await page.click('#draft-clear');
  await expect(page.locator('#draft-note')).toBeHidden();
  await expect(page.locator('#first')).toBeFocused();
  for (const id of ['first', 'last', 'email', 'phone', 'em-name', 'em-phone', 'em-rel']) await expect(page.locator('#' + id), id).toHaveValue('');
  await expect(page.locator('#genders .tile[aria-checked="true"]')).toHaveCount(0);
  expect(await keptAt(page)).toBeNull();
  await page.reload();
  await toAsk(page);
  await page.click('#ask-no');
  await expect(page.locator('#first')).toHaveValue('');
  expect(errs).toEqual([]);
});

test('answers kept longer than three days are gone as the page opens', async ({ page }) => {
  await open(page);
  await page.evaluate((k) => { for (const x of [k, k.replace('-draft', '-details')]) localStorage.setItem(x, JSON.stringify({ at: Date.now() - 4 * 86400000, data: { first: 'Huda', id: 'c-huda', v: { xheight: '150' } } })); }, DRAFT);
  await page.reload();
  await toAsk(page);
  await page.click('#ask-no');
  await expect(page.locator('#first')).toHaveValue('');
  await expect(page.locator('#draft-note')).toBeHidden();
  expect(await keptAt(page)).toBeNull();
  expect(await page.evaluate((k) => localStorage.getItem(k), DRAFT.replace('-draft', '-details'))).toBeNull();
});

test('a wrong password is still said after its box is left, or its eye pressed, until it is typed again', async ({ page }) => {
  await open(page, '', { customer_login: () => json([]) });
  await toAsk(page);
  await signIn(page);
  const said = page.locator('#f-spwd .err');
  await expect(said).toContainText('sign-in details');
  const words = await said.textContent();
  await page.locator('#spwd').focus();
  await page.locator('#spwd').blur();
  await page.waitForTimeout(50);
  await expect(said).toHaveText(words!);
  await page.click('#f-spwd .pw-eye');
  await page.locator('#ident').focus();
  await page.waitForTimeout(50);
  await expect(said).toHaveText(words!);
  await page.fill('#spwd', 'Another1x');
  await expect(said).toHaveText('');
});

test('a refused sign-up names every problem at once, and a line goes to its box: the number, not its country code', async ({ page }) => {
  const { of } = await open(page);
  await toAsk(page);
  await page.click('#ask-no');
  await page.fill('#em-phone', '12');
  await page.locator('#em-phone').blur();
  await expect(page.locator('#f-em-phone .err')).not.toHaveText(''); // said at once, though the name above is empty
  await page.click('#create');
  await expect(page.locator('#errsum')).toBeFocused();
  await expect(page).toHaveTitle(/^Error: /);
  const lines = page.locator('#errsum a');
  const ids = await lines.evaluateAll((a) => a.map((x) => x.getAttribute('data-f')));
  expect(ids).toEqual(expect.arrayContaining(['f-name', 'f-gender', 'f-email', 'f-phone', 'f-pwd', 'f-em-name', 'f-em-phone', 'f-em-rel', 'f-ack']));
  await page.click('#errsum a[data-f="f-phone"]');
  await expect(page.locator('#phone')).toBeFocused();
  // corrected, then straight to the next line with the mouse: the box is left and the press still lands
  await page.fill('#phone', '0552468013');
  await expect(page.locator('#errsum a[data-f="f-phone"]')).toHaveCount(0);
  await page.click('#errsum a[data-f="f-em-phone"]');
  await expect(page.locator('#em-phone')).toBeFocused();
  // a letter typed in a box with nothing said of it leaves the list as it is
  await page.evaluate(() => { const w = window as unknown as { drawn: number }; w.drawn = 0; new MutationObserver(() => { w.drawn++; }).observe(document.querySelector('.errsum-list')!, { childList: true }); });
  await page.locator('#phone').press('End');
  await page.locator('#phone').press('Backspace');
  await page.locator('#phone').press('3');
  await page.locator('#phone').blur();
  await page.waitForTimeout(50);
  expect(await page.evaluate(() => (window as unknown as { drawn: number }).drawn)).toBe(0);
  // off the steps, the summary and the title's "Error:" go
  await page.click('#back-land');
  await expect(page).not.toHaveTitle(/^Error: /);
  expect(of('customer_signup')).toEqual([]);
});

test('a question of two boxes waits for both, and the password is checked as its eye is left with the keyboard', async ({ page }) => {
  await open(page);
  await toAsk(page);
  await page.click('#ask-no');
  await page.fill('#first', 'Huda');
  await page.locator('#first').blur();
  await page.waitForTimeout(50);
  await expect(page.locator('#f-name .err')).toHaveText('');
  await page.fill('#pwd', 'short');
  await page.locator('#pwd').press('Tab');
  await expect(page.locator('#f-pwd .pw-eye')).toBeFocused();
  await page.waitForTimeout(50);
  await expect(page.locator('#f-pwd .err')).toHaveText('');
  await page.keyboard.press('Tab');
  await expect(page.locator('#f-pwd .err')).not.toHaveText('');
});

test("the details step's answers wait for the account that typed them: a foreign WhatsApp number and a whole date come back, for nobody else", async ({ page }) => {
  let who = 'c-sara';
  const { errs, of } = await open(page, '', {
    customer_login: () => json([{ id: who, name: 'Sara Alharbi', email: SARA.email, phone: SARA.phone, height: 165, session_token: 'tok-in' }]),
    customer_profile: () => json([{ ...SARA, id: who, birth_date: '2001-02-15' }]),
    customer_whatsapp: () => json([{ phone: SARA.phone, whatsapp_same: null, whatsapp: null }]),
    customer_fix_fields: () => json(['birth_date', 'whatsapp']),
    customer_fix_save: () => json([]),
  });
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#s-details')).toBeVisible();
  await page.click('#was .tile[data-v="no"]');
  await page.fill('#wa', '+971 50 248 6179');
  await expect(page.locator('#wacc')).toHaveValue('AE+971');
  await page.selectOption('#birth-m', '3');
  await page.selectOption('#birth-d', '31');
  const typed = await page.locator('#wa').inputValue();
  // the tab is put away; another account signs in first
  who = 'c-huda';
  await page.reload();
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#s-details')).toBeVisible();
  await expect(page.locator('#wa')).toHaveValue('');
  await expect(page.locator('#birth-m')).toHaveValue('2');
  who = 'c-sara';
  await page.reload();
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#s-details')).toBeVisible();
  await expect(page.locator('#wacc')).toHaveValue('AE+971');
  await expect(page.locator('#wa')).toHaveValue(typed);
  for (const [id, v] of [['birth-y', '2001'], ['birth-m', '3'], ['birth-d', '31']]) await expect(page.locator('#' + id), id).toHaveValue(v);
  await page.click('#d-next');
  await expect.poll(() => of('customer_set_whatsapp').map((b) => b.p_phone ?? b.p_whatsapp ?? b.p_number)).toEqual(['+971502486179']);
  expect(of('customer_set_birth_nat')[0].p_birth_date).toBe('2001-03-31');
  // saved on the account: nothing of it is kept any more, though the account still owes an answer
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), DRAFT.replace('-draft', '-details'))).toBeNull();
  expect(errs).toEqual([]);
});

test("a flagged contact's right name is not told off as its box is left; Continue says it", async ({ page }) => {
  await open(page, '', { customer_fix_fields: () => json(['emergency']) });
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#xem-name')).toHaveValue('Layla Alharbi');
  await page.locator('#xem-name').focus();
  await page.locator('#xem-name').blur();
  await page.waitForTimeout(50);
  await expect(page.locator('#f-xem-name .err')).toHaveText('');
  await page.click('#d-next');
  await expect(page.locator('#f-xem-name .err')).toHaveText('This is the same as what is on your account. Please correct it.');
});

test('a birth date is not called missing while it is still being picked', async ({ page }) => {
  await open(page, '', { customer_fix_fields: () => json(['birth_date']), customer_profile: () => json([{ ...SARA, birth_date: null }]) });
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#f-birth')).toBeVisible();
  await page.selectOption('#birth-d', '12');
  await page.locator('#birth-d').focus();
  await page.locator('#birth-d').blur();
  await page.waitForTimeout(50);
  await expect(page.locator('#f-birth .err')).toHaveText('');
});

test("the family members' names: checked as a box is left, one line each in the summary, gone with the person, and kept for the account until it books", async ({ page }) => {
  const { of } = await open(page);
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#s-book')).toBeVisible();
  for (let i = 0; i < 3; i++) await page.click('#ppl-inc');
  await page.fill('#pn-0', 'A1i');
  await page.locator('#pn-0').blur();
  await expect(page.locator('#f-pn-0 .err')).toHaveText('Use letters and spaces only, with at least two letters in each part of the name.');
  await page.fill('#pn-0', 'Lina Alharbi');
  await page.click('#waiver .tick-box');
  await page.click('#book');
  await expect(page.locator('#errsum a')).toHaveText(['3. Enter their name', '4. Enter their name']);
  await page.click('#ppl-dec');
  await expect(page.locator('#errsum a')).toHaveText(['Enter their name'].map((x) => '3. ' + x));
  await page.click('#ppl-dec');
  await expect(page.locator('#errsum')).toBeHidden();
  await expect(page).not.toHaveTitle(/^Error: /);
  // the tab is put away on this step: the name is there when the account signs in again, and gone once it has booked
  await page.reload();
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#pn-0')).toHaveValue('Lina Alharbi');
  await send(page);
  await expect(page.locator('#done-title')).toBeVisible();
  expect(of('farm_book').map((b) => b.p_family)).toEqual([['Lina Alharbi']]);
  expect(await page.evaluate(() => localStorage.getItem('mm-farmhouse-family'))).toBeNull();
});

test('a long misspelt email and its suggestion stay inside a 320 px screen, in both directions', async ({ page }) => {
  await open(page);
  for (const lang of ['en', 'ar']) {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/farmhouse?lang=' + lang);
    await toAsk(page);
    await page.click('#ask-no');
    await page.fill('#email', 'mohammed.alshehri.1990.riyadh@gmial.com');
    await page.click('#create');
    await expect(page.locator('#errsum')).toBeVisible();
    await expect(page.locator('#email-fix')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBeLessThanOrEqual(320);
  }
});

// The names kept for a reload must not undo the look-up after a lost answer: put back whole, everyone who already has a
// place would be sent again and given a second one.
test('a booking whose answer never came, and the page opened again: who has a place is not put back in a box', async ({ page }) => {
  const night = { held: [] as string[], lost: true };
  await open(page, '', { farm_night: (b) => nightFor({}, b.p_id ? night.held : [])(b) });
  const sent = await lossy(page, night);
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#s-book')).toBeVisible();
  await page.click('#ppl-inc');
  await page.fill('#pn-0', 'Lina Alharbi');
  await send(page);
  await expect(page.locator('#banner .banner-text')).toHaveText('No connection. Check your internet and try again.');
  await page.click('#ppl-inc');
  await page.fill('#pn-1', 'Omar Alharbi'); // added after it was sent
  night.lost = false;
  await page.reload();
  await toAsk(page);
  await signIn(page);
  await expect(page.locator('#held li')).toHaveText(['Sara Alharbi', 'Lina Alharbi']);
  await expect(page.locator('#people input')).toHaveCount(1);
  await expect(page.locator('#pn-0')).toHaveValue('Omar Alharbi');
  await send(page);
  await expect(page.locator('#done-title')).toBeVisible();
  expect(sent).toEqual([['Lina Alharbi'], ['Omar Alharbi']]);
});
