import { test, expect, type Page } from '@playwright/test';
import { flipLang } from './lang';

// micromobility.sa/saturday end to end in a browser, every database call stubbed (and the booking app it hands the
// rider on to): the landing (saturday_rides), the ride code checked first (saturday_rides(code)), the account
// (sign-up, sign-in, or handed back signed in with ?code=), the details a Saturday ride asks for, the booking
// (saturday_book) and the hand-on to the booking app (customer_handoff_create -> ?signin=).
const json = (b: unknown, status = 200) => ({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, body: JSON.stringify(b) });
const refuse = (message: string, details: string | null = null) => json({ code: 'P0001', message, details, hint: null }, 400);
type Body = Record<string, unknown>;
type Answers = Partial<Record<string, (body: Body) => ReturnType<typeof json>>>;
const BOOKING = 'https://experiences.micromobility.sa/';
const RIDE = { session_id: '2099-11-14', session_date: '2099-11-14', day: 'Saturday', bike_slots: '{"_time":"05:45 - 06:15","Road":10}', meet_url: 'https://maps.app.goo.gl/pdcMn1mGcCdabia7A', title: null, status: 'open', opens_at: null, code_ok: null, code_open: null };
const RIDE2 = { ...RIDE, session_id: '2099-11-21', session_date: '2099-11-21' };
const SARA = { id: 'c-sara', name: 'Sara Alharbi', email: 'sara.alharbi@gmail.com', phone: '+966552468013', height: 165, type_preference: 'Hybrid', birth_date: '1994-03-12', nationality: 'Saudi Arabia', gender: 'female', socials: { instagram: 'sara.rides', x: 'sararides' } };
const EM_ROW = { emergency_name: 'Layla Alharbi', emergency_phone: '+966551234567', emergency_relation: 'sibling', emergency2_name: null, emergency2_phone: null, emergency2_relation: null };
const HANDOFF = 'cd'.repeat(24);
// saturday_rides: the rides, and with a code whether it is good on each and has places there.
const ridesFor = (rides: Body[], good: Record<string, [boolean, boolean]> = {}) => (b: Body) =>
  json(rides.map((r) => (b.p_code ? { ...r, code_ok: (good[String(b.p_code).toUpperCase()] || [false, false])[0], code_open: (good[String(b.p_code).toUpperCase()] || [false, false])[1] } : r)));

async function open(page: Page, qs = '', answers: Answers = {}, went = true) {
  // a hand-over code in the address: as after the form's own link to the booking site (forms/shared/account.js notes the
  // tab went for it), so it signs in at once; a code nobody here went for (went = false) asks "Continue as <name>?" first
  if (went && /[?&]code=/.test(qs)) await page.addInitScript(() => { try { sessionStorage.setItem('mm_form_handoff', String(Date.now())); } catch (e) { /* no storage */ } });
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const calls: { fn: string; body: Body }[] = [];
  let made: Body | null = null; // the account customer_signup made, which customer_profile then reads
  const base: Answers = {
    saturday_rides: ridesFor([RIDE], { IMC26: [true, true] }),
    customer_exists: () => json(false),
    customer_signup: (b) => { made = b; return json([{ id: b.p_id, session_token: 'tok-new' }]); },
    customer_consents: () => json({ privacy_version: '2026-11-05', ride_news: false }),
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
    customer_set_birth_nat: () => json(true),
    customer_set_whatsapp: () => json(true),
    customer_set_socials: () => json(true),
    customer_set_height: () => json(true),
    saturday_book: (b) => json([{ id: (b.p_entry as Body).id, queue_num: 61, status: 'waiting', refused: null }]),
    customer_handoff_create: () => json(HANDOFF),
  };
  await page.route('**/rest/v1/rpc/*', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill(json({}));
    const fn = r.request().url().split('/rpc/')[1].split('?')[0];
    const body = JSON.parse(r.request().postData() || '{}');
    calls.push({ fn, body });
    const a = answers[fn] || base[fn];
    return r.fulfill(a ? a(body) : json({ code: 'PGRST202', message: 'Could not find the function' }, 404));
  });
  // the booking window staff set (site_content 'booking.window'): none, unless a test gives one
  await page.route('**/rest/v1/site_content*', (r) => r.fulfill((answers.site_content || (() => json([])))({})));
  await page.route(BOOKING + '**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Booking app</title><p>booking app</p>' }));
  await page.goto('/saturday' + qs);
  const of = (fn: string) => calls.filter((c) => c.fn === fn).map((c) => c.body);
  return { errs, of };
}
async function code(page: Page, c = 'imc26') {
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
  await page.fill('#height', '165');
  await page.fill('#em-name', 'Layla Alharbi');
  await page.fill('#em-phone', em);
  await page.selectOption('#em-rel', 'sibling');
  await page.click('#ack .tick-box');
  await page.click('#create');
}
async function signIn(page: Page) {
  await expect(page.locator('#p-ask')).toBeVisible();
  await page.click('#ask-yes');
  await page.fill('#ident', 'sara.alharbi@gmail.com');
  await page.fill('#spwd', 'Ride2Work');
  await page.click('#signin');
}
async function book(page: Page, o: { group?: string; bike?: string } = {}) {
  await expect(page.locator('#s-book')).toBeVisible();
  await page.click(`#groups .opt[data-v="${o.group ?? 'beg'}"]`);
  await page.click(`#bikes .pill[data-v="${o.bike ?? 'Any'}"]`); // "Do you own a bike?": Own is Yes, Any is No
  await page.click('#waiver .tick-box');
  await page.click('#book');
}

test('the landing shows the next Saturday ride and asks for the ride code, never a count', async ({ page }) => {
  const { errs, of } = await open(page);
  await expect(page.locator('#title')).toHaveText(/Saturday\s*Social Ride/);
  await expect(page.locator('#eyebrow')).toHaveText('MicroMobility community · 14 Nov 2099');
  await expect(page.locator('#state')).toHaveText('Places open');
  const facts = page.locator('#facts');
  await expect(facts).toContainText('Saturday 14 November');
  await expect(facts).toContainText('05:45 – 06:15');
  await expect(facts.locator('a')).toHaveAttribute('href', RIDE.meet_url);
  await expect(facts).toContainText('Free · helmet comes with the bike');
  await expect(page.locator('#f-code')).toBeVisible();
  await expect(page.locator('#go')).toBeEnabled();
  expect(await page.locator('main').innerText()).not.toMatch(/\b\d+ (places|bookings|left)\b/i);
  expect(of('saturday_rides')).toEqual([{ p_code: null }]);
  expect(errs).toEqual([]);
});

test('a code that does not work is said on the code box, and nothing else happens', async ({ page }) => {
  const { of } = await open(page);
  await page.click('#go'); // empty
  await expect(page.locator('#f-code .err')).toHaveText('Enter your ride code');
  await code(page, 'NOPE1');
  await expect(page.locator('#f-code .err')).toHaveText("That code doesn't work. Check the code you were given.");
  await expect(page.locator('#v-landing')).toBeVisible();
  await expect(page.locator('#p-ask')).toBeHidden();
  await code(page, 'no spaces!'); // not a code at all: refused before it is sent
  await expect(page.locator('#f-code .err')).toHaveText("That code doesn't work. Check the code you were given.");
  expect(of('saturday_rides').map((b) => b.p_code)).toEqual([null, 'NOPE1']);
});

for (const [digits, typed] of [['Arabic-Indic', 'IMC٢٦'], ['Hindi', 'IMC२६'], ['Bengali', 'IMC২৬']] as const) {
  test(`a ride code typed with ${digits} digits is read as its digits`, async ({ page }) => {
    const { of } = await open(page);
    await code(page, typed);
    await expect(page.locator('#p-ask')).toBeVisible();
    expect(of('saturday_rides').map((b) => b.p_code)).toEqual([null, 'IMC26']);
  });
}

test('a code whose places on the ride are taken says so', async ({ page }) => {
  await open(page, '', { saturday_rides: ridesFor([RIDE], { FULL1: [true, false] }) });
  await code(page, 'FULL1');
  await expect(page.locator('#f-code .err')).toHaveText("This code's places are all booked.");
});

test('too many wrong codes from one address', async ({ page }) => {
  await open(page, '', { saturday_rides: (b) => (b.p_code ? refuse('RATE_LIMITED') : json([RIDE])) });
  await code(page, 'WRONG9');
  await expect(page.locator('#f-code .err')).toHaveText('Too many wrong codes. Wait a few minutes, then try again.');
});

test('no Saturday ride coming: no code box, no button', async ({ page }) => {
  await open(page, '', { saturday_rides: () => json([]) });
  await expect(page.locator('#state')).toHaveText('No ride open');
  await expect(page.locator('#land-notice')).toContainText('No Saturday ride is open for booking right now.');
  await expect(page.locator('#f-code')).toBeHidden();
  await expect(page.locator('#go')).toBeDisabled();
});

test('a ride that opens at a set time says when', async ({ page }) => {
  await open(page, '', { saturday_rides: () => json([{ ...RIDE, status: 'closed', opens_at: '2099-11-11T17:00:00Z' }]) });
  await expect(page.locator('#state')).toHaveText('Opens soon');
  await expect(page.locator('#land-notice')).toContainText('Booking opens Wednesday 11 November at 20:00.');
  await expect(page.locator('#go')).toBeDisabled();
});

test('an open ride the booking window has not reached says when booking opens, with no code box', async ({ page }) => {
  // site_content 'booking.window': two days ahead, from 20:00 (the database refuses a booking before then)
  await open(page, '', { site_content: () => json([{ value: { days: 2, at: '20:00' } }]) });
  await expect(page.locator('#state')).toHaveText('Opens soon');
  await expect(page.locator('#land-notice')).toContainText('Booking opens Thursday 12 November at 20:00.');
  await expect(page.locator('#f-code')).toBeHidden();
  await expect(page.locator('#go')).toBeDisabled();
});

// A ride that asks each rider's T-shirt size (the user, 2026-12-18; sessions.ask_shirt read through list_sessions, the
// size held through customer_shirt): asked on the booking step, required, saved with customer_set_shirt before saturday_book.
test('a ride that asks the T-shirt size asks it, required, and saves it to the account before the booking', async ({ page }) => {
  const { of } = await open(page, '', {
    list_sessions: () => json([{ id: RIDE.session_id, ask_shirt: true }]),
    customer_shirt: () => json([{ size: null, asked: false }]),
    customer_set_shirt: () => json(true),
  });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#f-shirt')).toBeVisible();
  await expect(page.locator('#shirts .pill')).toHaveText(['XS', 'S', 'M', 'L', 'XL', '2XL']);
  await book(page);
  await expect(page.locator('#f-shirt .err')).toHaveText('Choose your T-shirt size');
  expect(of('saturday_book')).toHaveLength(0);
  await page.click('#shirts .pill[data-v="2XL"]');
  await expect(page.locator('#review')).toContainText('T-shirt size');
  await page.click('#book');
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(of('customer_set_shirt')).toEqual([{ p_id: 'c-sara', p_token: 'tok-in', p_size: '2XL' }]);
  expect(of('list_sessions')).toEqual([{ p_id: 'c-sara', p_token: 'tok-in' }]);
  await expect(page.locator('#done-sum')).toContainText('2XL');
});

test('the size the account holds is picked already, and a ride that does not ask it shows none', async ({ page }) => {
  const held = await open(page, '', {
    list_sessions: () => json([{ id: RIDE.session_id, ask_shirt: true }]),
    customer_shirt: () => json([{ size: 'L', asked: false }]),
  });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#shirts .pill[data-v="L"]')).toHaveAttribute('aria-checked', 'true');
  await book(page);
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(held.of('customer_set_shirt')).toHaveLength(0);
});

test('a ride the database says nothing of asks no size', async ({ page }) => {
  const { of } = await open(page);
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#s-book')).toBeVisible();
  await expect(page.locator('#f-shirt')).toBeHidden();
  await book(page);
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(of('customer_set_shirt')).toHaveLength(0);
});

test('a full ride takes the waitlist, and the booking says so', async ({ page }) => {
  const { of } = await open(page, '', {
    saturday_rides: ridesFor([{ ...RIDE, status: 'full' }], { IMC26: [true, true] }),
    saturday_book: (b) => json([{ id: (b.p_entry as Body).id, queue_num: 70, status: 'waitlist', refused: null }]),
  });
  await expect(page.locator('#state')).toHaveText('Waitlist only');
  await expect(page.locator('#land-notice')).toContainText('This ride is full.');
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#done-title')).toHaveText("You're on the waitlist");
  expect(of('saturday_book')).toHaveLength(1);
});

// A Community member's challenge with the booking (the booking app's "You're booked", 2026-11-13): hub_pulse read with the
// account's own session after the booking; the challenge's name, the done ones filled, this booking outlined, the rest
// empty, a link to the members' area. Never on the waitlist, for anyone not a member, once the challenge is met, for a
// Saturday in another month than the challenge, or from a database without hub_pulse.
const pulse = (me: Body | null, member = true) => () => json(member ? { ok: true, member: true, dot: false, me, goals: [], fresh: [] } : { ok: true, member: false });
const ME = { kind: 'level', target: 4, n: 1, ends_on: '2099-11-30', sats: 3, levels: [2, 4], chosen: true };
async function bookSignedIn(page: Page) {
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#done-title')).toBeVisible();
}

test("a member's booking shows the month's challenge with this booking as an outlined dot, linking to the members' area", async ({ page }) => {
  const { errs, of } = await open(page, '', { hub_pulse: pulse(ME) });
  await page.route('**/club?**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>@view-transition{navigation:auto}</style><title>Club</title><p>members</p>' })); // the site's pages fade into each other
  await bookSignedIn(page);
  const hub = page.locator('#done-hub');
  await expect(hub).toBeVisible();
  await expect(hub.locator('.d-hub-k')).toHaveText('4 sessions this month');
  expect(await hub.locator('.hp-dots i').evaluateAll((d) => d.map((i) => i.className))).toEqual(['on', 'nx', '', '']);
  await expect(hub.locator('.sr')).toHaveText('With this booking: 2 of 4');
  await expect(hub.locator('.d-hub-go')).toHaveText('Community');
  await expect(hub).toHaveAttribute('href', '/club?lang=en');
  // above the request's own words and the ticket's rows, which are as before
  expect(await page.locator('#v-done .d-body > :not([hidden])').evaluateAll((els) => els.map((e) => e.id || e.className))).toEqual(['done-head', 'done-hub', 'done-text', 'done-sum', 'done-going', 'done-open']);
  await expect(page.locator('#done-text')).toContainText('Once the list is published');
  expect(of('hub_pulse')).toEqual([{ p_id: 'c-sara', p_token: 'tok-in' }]);
  expect(await hub.innerText()).not.toMatch(/\p{Extended_Pictographic}/u);
  // the members' area, not the booking app over it
  await hub.click();
  await page.waitForURL('**/club?lang=en');
  await page.waitForTimeout(4500);
  expect(page.url()).toContain('/club?lang=en');
  expect(of('customer_handoff_create')).toEqual([]);
  expect(errs).toEqual([]);
});

test("the challenge's own names, in Arabic too", async ({ page }) => {
  await open(page, '?lang=ar', { hub_pulse: pulse({ ...ME, kind: 'first', target: 1, n: 0 }) });
  await bookSignedIn(page);
  await expect(page.locator('#done-hub .d-hub-k')).toHaveText('جلستك الأولى');
  expect(await page.locator('#done-hub .hp-dots i').evaluateAll((d) => d.map((i) => i.className))).toEqual(['nx']);
  await expect(page.locator('#done-hub .sr')).toHaveText('مع هذا الحجز: 1 من 1');
  await expect(page.locator('#done-hub .d-hub-go')).toHaveText('المجتمع');
  await expect(page.locator('#done-hub')).toHaveAttribute('href', '/club?lang=ar');
});

test('a challenge above five sessions is a bar, this booking a stretch of it', async ({ page }) => {
  await open(page, '', { hub_pulse: pulse({ ...ME, target: 8, n: 3 }) });
  await bookSignedIn(page);
  await expect(page.locator('#done-hub .d-hub-k')).toHaveText('8 sessions this month');
  await expect(page.locator('#done-hub .hp-dots')).toHaveCount(0);
  expect(await page.locator('#done-hub .hp-bar i').evaluateAll((d) => d.map((i) => [i.className, (i as HTMLElement).style.width]))).toEqual([['on', '37.5%'], ['nx', '12.5%']]);
  await expect(page.locator('#done-hub .sr')).toHaveText('With this booking: 4 of 8');
});

for (const [name, answers] of [
  ['a rider who is not a member', { hub_pulse: pulse(null, false) }],
  ['a challenge already met', { hub_pulse: pulse({ ...ME, n: 4 }) }],
  ["a challenge for another month than the ride's", { hub_pulse: pulse({ ...ME, ends_on: '2099-12-31' }) }],
  ['a database without hub_pulse', {}],
  ['an account the database no longer knows', { hub_pulse: () => json({ ok: false, error: 'denied' }) }],
] as [string, Answers][]) {
  test(`no challenge on the booking for ${name}, and on to the booking app as before`, async ({ page }) => {
    const { errs, of } = await open(page, '', answers);
    await bookSignedIn(page);
    await expect(page.locator('#done-title')).toHaveText('Your request is in');
    await expect.poll(() => of('hub_pulse').length).toBe(1);
    await expect(page.locator('#done-hub')).toBeHidden();
    await page.waitForURL(BOOKING + '**', { timeout: 10000 });
    expect(errs).toEqual([]);
  });
}

test('no challenge on a waitlisted booking, and nothing asked', async ({ page }) => {
  const { of } = await open(page, '', {
    saturday_rides: ridesFor([{ ...RIDE, status: 'full' }], { IMC26: [true, true] }),
    saturday_book: (b) => json([{ id: (b.p_entry as Body).id, queue_num: 70, status: 'waitlist', refused: null }]),
    hub_pulse: pulse(ME),
  });
  await bookSignedIn(page);
  await expect(page.locator('#done-title')).toHaveText("You're on the waitlist");
  await expect(page.locator('#done-hub')).toBeHidden();
  expect(of('hub_pulse')).toEqual([]);
});

test('a new rider: code, account, details, booking, then the booking app signed in', async ({ page }) => {
  const { errs, of } = await open(page);
  await code(page);
  await signUp(page);
  await expect(page.locator('#acct-made')).toBeVisible();
  // date of birth and nationality, every time; no Instagram (the user, 2026-12-07); the height filled from the sign-up
  await page.selectOption('#birth-y', '1994'); await page.selectOption('#birth-m', '3'); await page.selectOption('#birth-d', '12');
  await page.selectOption('#nat', 'Saudi Arabia');
  await page.click('#was .tile[data-v="yes"]');
  await expect(page.locator('#f-ig')).toBeHidden();
  await expect(page.locator('#xheight')).toHaveValue('165');
  await page.click('#d-next');
  await book(page, { group: 'int', bike: 'Own' });
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  await expect(page.locator('#done-text')).toContainText('Once the list is published, My Bookings shows whether your place is confirmed.');
  await expect(page.locator('#done-sum')).toContainText('IMC26');
  const b = of('saturday_book')[0];
  expect(b.p_session).toBe('2099-11-14');
  expect(b.p_code).toBe('imc26');
  expect(b.p_token).toBe('tok-new');
  const e = b.p_entry as Body;
  expect(e).toMatchObject({ type_preference: 'Own', ride_group: 'int', height: 165, size: 'S' });
  expect(String(e.waiver_version)).toMatch(/^\d{4}-\d{2}-v\d+$/);
  expect(e).not.toHaveProperty('ask');
  expect(of('customer_set_socials')).toEqual([]);
  await page.waitForURL(BOOKING + '**', { timeout: 10000 });
  expect(page.url()).toBe(`${BOOKING}?signin=${HANDOFF}&tab=bookings&lang=en`);
  expect(errs).toEqual([]);
});

test('a sign-up refused as taken that the checks before it missed names the email and the mobile both; a check with no answer is asked again', async ({ page }) => {
  let tries = 0;
  const { of } = await open(page, '', {
    customer_exists: (b) => (b.p_phone && !tries++ ? json({ message: 'upstream' }, 503) : json(false)),
    customer_signup: () => json({ code: '23505', message: 'DUPLICATE', details: null, hint: null }, 409),
  });
  await code(page);
  await signUp(page);
  await expect(page.locator('#f-email .err')).toHaveText('An account with this email or mobile number already exists. Sign in to book with it.');
  expect(of('customer_exists')).toHaveLength(3); // the email, the mobile, the mobile again
});

test('a birth day the month does not have is cleared, never moved to the last day of the month', async ({ page }) => {
  await open(page);
  await code(page);
  await signUp(page);
  await expect(page.locator('#acct-made')).toBeVisible();
  await page.selectOption('#birth-d', '31'); await page.selectOption('#birth-m', '4'); await page.selectOption('#birth-y', '1990');
  await expect(page.locator('#birth-d')).toHaveValue('');
  await page.selectOption('#birth-m', '5');
  await expect(page.locator('#birth-d')).toHaveValue('');
  await page.click('#d-next');
  await expect(page.locator('#f-birth .err')).toHaveText('Choose your date of birth');
});

test('a code that books two Saturdays asks which, and books the one picked', async ({ page }) => {
  const { of } = await open(page, '', { saturday_rides: ridesFor([RIDE, RIDE2], { IMC26: [true, true] }) });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#f-ride')).toBeVisible();
  await expect(page.locator('#rides .opt')).toHaveCount(2);
  await page.click('#rides .opt[data-v="2099-11-21"]');
  await expect(page.locator('#review')).toContainText('21 Nov');
  await book(page);
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  expect(of('saturday_book')[0].p_session).toBe('2099-11-21');
});

// A paid code (rentals 20261207140000; the user, 2026-12-07): its price shows once the code is typed (under the step's
// title, on each Saturday, in the review and on the done screen); a free code shows none, and the review says Free.
test('a paid code shows its price after the code, for the Saturday picked; a free one says Free', async ({ page }) => {
  await open(page, '', { saturday_rides: (b) => json(b.p_code ? [{ ...RIDE, code_ok: true, code_open: true, code_fee: 50 }, { ...RIDE2, code_ok: true, code_open: true, code_fee: 12.5 }] : [RIDE, RIDE2]) });
  await code(page);
  await expect(page.locator('#st-fee')).toBeVisible();
  await expect(page.locator('#st-fee')).toHaveText("Price with your code: SAR \u206650\u2069");
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#rides .opt[data-v="2099-11-21"]')).toContainText('12.50');
  await expect(page.locator('#review')).toContainText('SAR \u206650\u2069');
  await page.click('#rides .opt[data-v="2099-11-21"]');
  await expect(page.locator('#st-fee')).toContainText('12.50');
  await expect(page.locator('#review')).toContainText('12.50');
  await book(page);
  await expect(page.locator('#done-sum')).toContainText('12.50');
});

test('a free code shows no price line, and the review says Free', async ({ page }) => {
  await open(page);
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#st-fee')).toBeHidden();
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#review')).toContainText('Free');
});

test('a code off on one Saturday books the other only, without asking', async ({ page }) => {
  const { of } = await open(page, '', { saturday_rides: (b) => json(b.p_code ? [{ ...RIDE, code_ok: false, code_open: false }, { ...RIDE2, code_ok: true, code_open: true }] : [RIDE, RIDE2]) });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#f-ride')).toBeHidden();
  await book(page);
  expect(of('saturday_book')[0].p_session).toBe('2099-11-21');
});

test('the code refused at the last step (its places went meanwhile) goes back to the code box', async ({ page }) => {
  await open(page, '', { saturday_book: () => json([{ id: null, queue_num: null, status: null, refused: 'CODE_USED_UP' }]) });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#v-landing')).toBeVisible();
  await expect(page.locator('#f-code .err')).toHaveText("This code's places are all booked.");
});

// A code that closes (rentals 20261224190000; the user, 2026-12-24: "add a date and time to close certain codes ... i want
// imc code to close every thursday on 11:59 p.m."). saturday_rides says code_closed on a ride the code's time has passed
// on, with the time unless staff hid it (code_closes_at) and staff's own note; the code is still a right one (code_ok).
// saturday_book answers CODE_CLOSED when the time came while the rider was on the steps.
const CLOSED = { code_ok: true, code_open: false, code_closed: true, code_closes_at: '2099-11-12T20:59:00+00:00', code_close_note: null, code_close_note_ar: null };
const OPEN = { code_ok: true, code_open: true, code_closed: false, code_closes_at: null, code_close_note: null, code_close_note_ar: null };
test('a code that has closed on the ride says when it closed, with staff\'s own note, in the page\'s language', async ({ page }) => {
  const { errs, of } = await open(page, '', { saturday_rides: (b) => json([b.p_code ? { ...RIDE, ...CLOSED, code_close_note: 'IMC bookings close every Thursday night.', code_close_note_ar: 'تُغلق حجوزات IMC مساء كل خميس.' } : RIDE]) });
  await code(page);
  await expect(page.locator('#f-code .err')).toHaveText('Booking with this code closed Thursday 12 November at 23:59. IMC bookings close every Thursday night.');
  await expect(page.locator('#v-landing')).toBeVisible(); // no account step: the code books nothing on this ride now
  await expect(page.locator('#code')).toHaveAttribute('aria-invalid', 'true');
  await flipLang(page);
  await expect(page.locator('#f-code .err')).toContainText('أُغلق الحجز بهذا الرمز');
  await expect(page.locator('#f-code .err')).toContainText('تُغلق حجوزات IMC مساء كل خميس.');
  expect(of('customer_exists')).toEqual([]);
  expect(errs).toEqual([]);
});

test('a closed code whose time staff hid says only that it has closed; a note in one language shows in the other too', async ({ page }) => {
  await open(page, '', { saturday_rides: (b) => json([b.p_code ? { ...RIDE, ...CLOSED, code_closes_at: null, code_close_note: 'See you next week.' } : RIDE]) });
  await code(page);
  await expect(page.locator('#f-code .err')).toHaveText('Booking with this code has closed. See you next week.');
  await flipLang(page);
  await expect(page.locator('#f-code .err')).toContainText('أُغلق الحجز بهذا الرمز.');
  await expect(page.locator('#f-code .err')).toContainText('See you next week.');
});

test('closed on the sooner Saturday, the code books the later one, and the steps say which ride this is', async ({ page }) => {
  const { of } = await open(page, '', { saturday_rides: (b) => json(b.p_code ? [{ ...RIDE, ...CLOSED }, { ...RIDE2, ...OPEN, code_closes_at: '2099-11-19T20:59:00+00:00' }] : [RIDE, RIDE2]) });
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#st-shut')).toHaveText('This code has closed for Saturday 14 November. You are booking Saturday 21 November.');
  await expect(page.locator('#st-close')).toHaveText('Booking with this code closes Thursday 19 November at 23:59.');
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#f-ride')).toBeHidden(); // one ride to book: no question
  await expect(page.locator('#st-shut')).toBeVisible();
  await book(page);
  await expect.poll(() => of('saturday_book').length).toBe(1); // the booking is sent after the click returns
  expect(of('saturday_book')[0].p_session).toBe('2099-11-21');
});

test('an open code says when it closes under the step\'s title; one that never closes, or closes after the ride starts, says nothing', async ({ page }) => {
  await open(page, '', { saturday_rides: (b) => json([b.p_code ? { ...RIDE, ...OPEN, code_closes_at: String(b.p_code).toUpperCase() === 'IMC26' ? '2099-11-12T20:59:00+00:00' : String(b.p_code).toUpperCase() === 'LATE1' ? '2099-12-31T20:59:00+00:00' : null } : RIDE]) });
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#st-close')).toHaveText('Booking with this code closes Thursday 12 November at 23:59.');
  await expect(page.locator('#st-shut')).toBeHidden();
  await page.click('#back-land');
  await code(page, 'LATE1'); // a campaign code that ends after this ride: nothing to tell on this ride
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#st-close')).toBeHidden();
  await page.click('#back-land');
  await code(page, 'PLAIN');
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#st-close')).toBeHidden();
});

test('the code closing while the rider is on the steps (CODE_CLOSED) goes back to the code box and says so', async ({ page }) => {
  await open(page, '', {
    saturday_rides: (b) => json([b.p_code ? { ...RIDE, ...OPEN, code_closes_at: '2099-11-12T20:59:00+00:00' } : RIDE]),
    saturday_book: () => json([{ id: null, queue_num: null, status: null, refused: 'CODE_CLOSED' }]),
  });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#v-landing')).toBeVisible();
  await expect(page.locator('#f-code .err')).toHaveText('Booking with this code closed Thursday 12 November at 23:59.');
});

test('a closed code on the only ride comes before a later ride that is not open yet', async ({ page }) => {
  await open(page, '', { saturday_rides: (b) => json(b.p_code ? [{ ...RIDE, ...CLOSED }, { ...RIDE2, ...OPEN, status: 'closed', opens_at: '2099-11-15T06:00:00Z' }] : [RIDE, { ...RIDE2, status: 'closed', opens_at: '2099-11-15T06:00:00Z' }]) });
  await code(page);
  await expect(page.locator('#f-code .err')).toHaveText('Booking with this code closed Thursday 12 November at 23:59.');
});

test('a rider who already has a booking on the ride is told so, with the way to it', async ({ page }) => {
  await open(page, '', { saturday_book: () => refuse('One place per person on this ride.', 'ONE_PER_SESSION') });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#b-notice')).toContainText('You already have a booking on this ride.');
  await expect(page.locator('#b-open')).toBeVisible();
  await expect(page.locator('#book')).toBeDisabled();
});

test('a booking the window refuses (not open yet) says the day it opens, not that the ride is closed', async ({ page }) => {
  await open(page, '', { saturday_book: () => refuse('NOT_OPEN_YET: booking for 2099-11-14 opens on 2099-11-12') });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#b-notice')).toContainText('Booking opens Thursday 12 November.');
  await expect(page.locator('#b-notice')).not.toContainText('closed');
  await expect(page.locator('#book')).toBeDisabled();
});

// The owner, 2026-12-11: "dont ask them for the bike type, change it to a question that asks do you own a bike? yes or no,
// if no just show them a message under it that says come early to get the bike to your preference".
test('"Do you own a bike?" in place of the bike types: nothing answered for the rider, No says to come early and books Any, Yes books Own', async ({ page }) => {
  const { of } = await open(page);
  await code(page);
  await signIn(page); // her account's usual type is Hybrid: it answers nothing here
  await page.click('#d-next');
  await expect(page.locator('#s-book')).toBeVisible();
  await expect(page.locator('#bike-label')).toHaveText('Do you own a bike?');
  await expect(page.locator('#bikes .pill')).toHaveText(['Yes', 'No']);
  await expect(page.locator('#bikes .pill[aria-checked="true"]')).toHaveCount(0);
  await expect(page.locator('#own-note')).toBeHidden();
  // unanswered: the step stays, as a missing bike did
  await page.click('#groups .opt[data-v="beg"]');
  await page.click('#waiver .tick-box');
  await page.click('#book');
  await expect(page.locator('#f-bike .err')).toHaveText('Choose a bike');
  expect(of('saturday_book')).toHaveLength(0);
  // Yes: her own bike, no note
  await page.click('#bikes .pill[data-v="Own"]');
  await expect(page.locator('#own-note')).toBeHidden();
  await expect(page.locator('#review')).toContainText('My own bike');
  // No: the note right under the two buttons, and no bike row in the review (never the word "Any")
  await page.click('#bikes .pill[data-v="Any"]');
  await expect(page.locator('#own-note')).toBeVisible();
  await expect(page.locator('#own-note')).toHaveText('Come early to get the bike of your preference.');
  expect(await page.locator('#bikes + *').getAttribute('id')).toBe('own-note');
  await expect(page.locator('#review')).not.toContainText('My own bike');
  await expect(page.locator('#review')).not.toContainText('Any');
  await expect(page.locator('#review dt')).toHaveText(['Ride', 'Ride code', 'Group', 'Price']);
  await page.click('#book');
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  await expect(page.locator('#done-sum')).not.toContainText('Any');
  expect(of('saturday_book')[0].p_entry).toMatchObject({ type_preference: 'Any', ride_group: 'beg', height: 165, size: 'S' });
});

test('our bikes taken (the members limit): the bike box says to come with your own', async ({ page }) => {
  await open(page, '', { saturday_book: () => refuse('Our bikes are taken for this ride. You can still join with your own bike.', 'MEMBER_BIKES_FULL') });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#f-bike .err')).toHaveText('Our bikes are taken for this ride. You can still join with your own bike.');
});

test('handed back signed in by the booking app, the code typed before is checked again and on to the details', async ({ page }) => {
  await page.addInitScript(() => { try { sessionStorage.setItem('mm-saturday-code', 'IMC26'); } catch (e) { /* none */ } });
  const { of } = await open(page, `?code=${'ab'.repeat(24)}&lang=en`);
  await expect(page.locator('#s-details')).toBeVisible();
  await expect(page.locator('#d-who')).toContainText('Booking as Sara Alharbi');
  expect(of('customer_handoff_redeem')).toHaveLength(1);
  expect(of('saturday_rides').map((b) => b.p_code)).toEqual([null, 'IMC26']);
  expect(page.url()).not.toContain('code=');
});

// The owner, 2026-11-09: "don't allow a flagged account field to type in the same info in the field again".
test('a question staff flagged refuses what the account already holds; a new answer goes through customer_fix_save, then on to book', async ({ page }) => {
  const SAME = 'This is the same as what is on your account. Please correct it.';
  let flags = ['nationality', 'instagram', 'emergency2'];
  const { errs, of } = await open(page, '', {
    customer_emergency: () => json([{ ...EM_ROW, emergency2_name: 'Omar Alharbi', emergency2_phone: '+966559876543', emergency2_relation: 'parent' }]),
    customer_fix_fields: () => json(flags),
    customer_fix_save: () => { flags = []; return json([]); },
  });
  await code(page);
  await signIn(page);
  await expect(page.locator('#s-details')).toBeVisible();
  await expect(page.locator('#xem2-box')).toBeVisible();
  await page.click('#d-next');
  for (const f of ['#f-nat', '#f-ig', '#f-xem2-name']) await expect(page.locator(`${f} .err`)).toHaveText(SAME);
  await expect(page.locator('#f-xem-name .err')).toHaveText(''); // the first contact is not flagged
  await flipLang(page);
  await expect(page.locator('#f-nat .err')).toHaveText('هذا مطابق لما هو مسجل في حسابك. يرجى تصحيحه.');
  await flipLang(page);
  expect(of('customer_fix_save')).toEqual([]);
  await page.selectOption('#nat', 'Egypt');
  await page.fill('#ig', 'sara.on.bikes');
  await page.fill('#xem2-phone', '0559876544');
  await page.click('#d-next');
  await expect(page.locator('#s-book')).toBeVisible();
  expect(of('customer_fix_save')).toEqual([{ p_id: 'c-sara', p_token: 'tok-in', p_values: {
    nationality: 'Egypt', instagram: 'sara.on.bikes', emergency2: { name: 'Omar Alharbi', phone: '+966559876544', relation: 'parent' } } }]);
  expect(errs).toEqual([]);
});

test('a forgotten password goes through the booking app and keeps the code for the way back', async ({ page }) => {
  await open(page);
  await code(page);
  await page.click('#ask-yes');
  await expect(page.locator('#si-other')).toHaveAttribute('href', `${BOOKING}?handoff=saturday&lang=en&auth=forgot`);
  await expect(page.locator('#si-other')).toHaveText('Forgot password?');
  await page.click('#si-other');
  await page.waitForURL(BOOKING + '**');
  // back in this tab (as the booking app sends the rider): the code is in its box again, and taken out of storage
  await page.goBack();
  await expect(page.locator('#code')).toHaveValue('imc26');
  expect(await page.evaluate(() => sessionStorage.getItem('mm-saturday-code'))).toBeNull();
});

test('Arabic: right to left, the code and the ride in Arabic', async ({ page }) => {
  const { errs } = await open(page, '?lang=ar');
  await expect(page.locator('#facts')).toContainText('السبت 14 نوفمبر'); // no comma after the weekday
  await expect(page.locator('#facts')).toContainText('5:45 ص - 6:15 ص'); // as the booking app writes hours
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#state')).toHaveText('الأماكن متاحة');
  await expect(page.locator('label[for="code"]')).toHaveText('رمز الجولة');
  await code(page, 'NOPE1');
  await expect(page.locator('#f-code .err')).toHaveText('هذا الرمز غير صالح. تحقّق من الرمز الذي حصلت عليه.');
  expect(errs).toEqual([]);
});

// The bug hunt of 2026-11-18.
test('Full, no waitlist: a ride staff closed as fully booked says Fully booked, never that no ride is open', async ({ page }) => {
  await open(page, '', { saturday_rides: () => json([{ ...RIDE, status: 'closed', bike_slots: '{"_time":"05:45 - 06:15","_fbk":1}' }]) });
  await expect(page.locator('#state')).toHaveText('Fully booked');
  await expect(page.locator('#land-notice')).toContainText('See you next Saturday');
  await expect(page.locator('#land-notice')).not.toContainText('No Saturday ride');
  await expect(page.locator('#f-code')).toBeHidden();
  await expect(page.locator('#go')).toBeDisabled();
});

test('the phone code pickers show the code and the country, never a flag emoji; no lead lines on the account step', async ({ page }) => {
  await open(page);
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible();
  await page.click('#ask-yes');
  await expect(page.locator('#p-signin .lead')).toHaveCount(0);
  const texts = [...(await page.locator('#cc option, #wacc option').allTextContents()), ...(await page.locator('.cc-face').allTextContents())];
  expect(texts.length).toBeGreaterThan(10);
  for (const t of texts) expect(t).not.toMatch(/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]/u);
  expect(await page.locator('#cc option[value="SA+966"]').first().textContent()).toBe('Saudi Arabia (+966)');
  await expect(page.locator('#cc-flag, #wacc-flag')).toHaveCount(0);
});

test('handed to the booking app signed in, the page the browser keeps holds no session for the next person', async ({ page }) => {
  const { of } = await open(page);
  // The booking app answers 204: the browser stays on this page, as it would come back to it from its cache.
  await page.route(BOOKING + '**', (r) => r.fulfill({ status: 204, body: '' }));
  await bookSignedIn(page);
  await page.click('#done-open');
  await expect.poll(() => of('customer_handoff_create').length).toBe(1);
  await page.click('#done-open', { force: true }).catch(() => {});
  await page.waitForTimeout(300);
  expect(of('customer_handoff_create')).toHaveLength(1); // the session went with the code
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page.locator('#v-landing')).toBeVisible();
  await expect(page.locator('#v-done')).toBeHidden();
  await expect(page.locator('#land-who')).toBeHidden();
});

test('Urdu takes the Arabic-script faces: no letter-spacing on the small labels, the title in the Arabic face', async ({ page }) => {
  await open(page, '?lang=ur');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ur');
  const st = await page.evaluate(() => {
    const e = getComputedStyle(document.querySelector('#v-landing .eyebrow')!), t = getComputedStyle(document.querySelector('#v-landing .title')!); // the form's own, not a site element of the same class
    return { ls: e.letterSpacing, ef: e.fontFamily, tf: t.fontFamily, lh: parseFloat(t.lineHeight) / parseFloat(t.fontSize) };
  });
  expect(['0px', 'normal']).toContain(st.ls);
  expect(st.ef).toMatch(/IBM Plex Sans Arabic/);
  expect(st.tf).toMatch(/IBM Plex Sans Arabic/);
  expect(st.lh).toBeGreaterThan(1.3);
});

test("the Sweat Army code (MMXSA) puts the page in Sweat Army's black and yellow with both names; another code leaves it MicroMobility's", async ({ page }) => {
  await open(page, '', { saturday_rides: ridesFor([RIDE], { MMXSA: [true, true], IMC26: [true, true] }) });
  await expect(page.locator('#partner')).toBeHidden();
  await code(page, 'mmxsa');
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#main')).toHaveClass(/\bth-sa\b/);
  await expect(page.locator('#partner')).toBeVisible();
  await expect(page.locator('#partner')).toContainText("MicroMobility");
  await expect(page.locator("#partner img")).toHaveAttribute("alt", "Sweat Army");
  expect(await page.locator('#main').evaluate((m) => getComputedStyle(m).backgroundColor)).toBe('rgb(5, 5, 5)');
  if (process.env.SA_SHOT) await page.screenshot({ path: process.env.SA_SHOT, fullPage: true });
  await page.click('#back-land');
  await expect(page.locator('#v-landing')).toBeVisible();
  await expect(page.locator('#partner')).toBeVisible();
  if (process.env.SA_SHOT) await page.screenshot({ path: process.env.SA_SHOT.replace('.png', '-land.png'), fullPage: true });
});

test('an ordinary code keeps the MicroMobility look', async ({ page }) => {
  await open(page);
  await code(page, 'IMC26');
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#main')).not.toHaveClass(/\bth-sa\b/);
  await expect(page.locator('#partner')).toBeHidden();
});

test("a code whose look is IMC's (saturday_rides.code_theme imc) puts IMC's blue and MicroMobility × IMC over the page; another code leaves MicroMobility's green", async ({ page }) => {
  const brand = () => page.locator('#main').evaluate((m) => getComputedStyle(m).getPropertyValue('--brand').trim().toUpperCase());
  const { errs } = await open(page);
  await code(page, 'imc26');
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#partner-imc')).toBeHidden();
  expect(await brand()).toBe('#077A4B');
  await page.goto('about:blank');
  const second = await open(page, '', { saturday_rides: (b: Body) => json([b.p_code ? { ...RIDE, code_ok: true, code_open: true, code_theme: 'imc' } : RIDE]) });
  await code(page, 'partner1');
  await expect(page.locator('#p-ask')).toBeVisible();
  await expect(page.locator('#main')).toHaveClass(/th-imc/);
  await expect(page.locator('#partner-imc img')).toBeVisible();
  await expect(page.locator('#partner')).toBeHidden();
  expect(await brand()).toBe('#0E5592');
  await page.screenshot({ path: test.info().outputPath('imc.png'), fullPage: true });
  expect([...errs, ...second.errs]).toEqual([]);
});

// The fixes of the full review of 2026-12-24 that a rebuild had erased (they had been written into the built page): each
// has its test here, so the next build cannot lose one unseen.

// Cote d'Ivoire (+225 07 ...) and Congo (+242 06 ...): the leading 0 is part of the number there (form-community-1-1).
test('a number whose country keeps its leading 0 (+225 07 ...) is taken with it; a trunk 0 still goes', async ({ page }) => {
  const { errs, of } = await open(page);
  await code(page);
  await signUp(page, '+225 07 48 29 15 36', '055 123 4567');
  await expect(page.locator('#acct-made')).toBeVisible();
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
  await expect(page.locator('#go')).toBeEnabled();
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
  await expect(page.locator('#s-details')).toBeVisible();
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
  await expect(page.locator('#acct-made')).toBeVisible();
  expect(of('customer_signup')).toHaveLength(1);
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
  await expect(page.locator('#acct-made')).toBeVisible();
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

test('a family name of one Chinese character is taken, the contact\'s too; an initial is not', async ({ page }) => {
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
  await expect(page.locator('#acct-made')).toBeVisible();
  expect(of('customer_signup')[0].p_name).toBe('小明 王');
  expect(of('customer_set_emergency')[0].p_name).toBe('李 娜');
});

// The space between two groups is put back as it is deleted: the caret goes over it, or every press there does nothing.
test('a digit fixed in the middle of a number keeps the caret there, and Backspace and Delete go on across a group\'s space', async ({ page }) => {
  await open(page);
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
  await expect(page.locator('#acct-made')).toBeVisible();
  await page.click('#was .tile[data-v="no"]');
  await edits('#wa');
});

test('the arrow keys stay on the WhatsApp question; a tap on No opens its number box for typing', async ({ page }) => {
  await open(page);
  await code(page);
  await signUp(page);
  await expect(page.locator('#acct-made')).toBeVisible();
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
  await open(page, '', { saturday_book: () => refuse('STALE_SESSION') });
  await code(page);
  await page.click('#ask-yes');
  await page.fill('#ident', 'sara.alharbi@gmail.com');
  await page.fill('#spwd', 'Ride2Work');
  await page.click('#f-spwd .pw-eye');
  await expect(page.locator('#spwd')).toHaveAttribute('type', 'text');
  await page.click('#signin');
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#banner .banner-text')).toHaveText('You were signed out. Sign in again to book.');
  await expect(page.locator('#p-signin')).toBeVisible();
  await expect(page.locator('#spwd')).toHaveValue('');
  await expect(page.locator('#spwd')).toHaveAttribute('type', 'password');
  await expect(page.locator('#f-spwd .pw-eye')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#f-spwd .pw-eye')).toHaveAttribute('aria-label', 'Show password');
});

// The browser puts an entry's scroll back after a step back in its history, which the booking sent makes by itself.
test('the booking sent opens at its top, however far down the landing was when Continue was pressed', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 460 });
  await open(page);
  await code(page);
  await expect(page.locator('#p-ask')).toBeVisible();
  await page.click('#back-land'); // the way back by the page's own button keeps the browser's scroll too
  await expect(page.locator('#v-landing')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 1e5));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#done-title')).toHaveText('Your request is in');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => history.scrollRestoration)).toBe('auto'); // for the page opened next
});

// The phone's Back with a pop-up open: the notice and the waiver, and the country search (forms/shared/country-search.js).
test('Back with a pop-up open closes the pop-up and keeps the step; Back once more goes back a step', async ({ page }) => {
  const { errs } = await open(page);
  await code(page);
  await page.click('#ask-no');
  await page.click('#pv-open');
  await expect(page.locator('#pv')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#pv')).toBeHidden();
  await expect(page.locator('#p-create')).toBeVisible();
  await page.click('#cc');
  await expect(page.locator('.cpk')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.cpk')).toHaveCount(0);
  await expect(page.locator('#p-create')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#p-ask')).toBeVisible();
  await signIn(page);
  await page.click('#d-next');
  await expect(page.locator('#s-book')).toBeVisible();
  await page.click('#wv-open');
  await expect(page.locator('#wv')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#wv')).toBeHidden();
  await expect(page.locator('#s-book')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#v-landing')).toBeVisible();
  await expect(page.locator('.modal:not([hidden])')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('a booking that gets no answer brings its message into view from the foot of the step', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 460 });
  await open(page, '', { saturday_book: () => json({ message: 'upstream' }, 503) });
  await code(page);
  await signIn(page);
  await page.click('#d-next');
  await book(page);
  await expect(page.locator('#banner .banner-text')).toHaveText('Something went wrong on our side. Try again in a minute.');
  await expect(page.locator('#banner')).toBeInViewport({ ratio: 1 });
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
const DRAFT = 'mm-saturday-draft';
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

test('a height to confirm, already shown as its box was left, takes one press', async ({ page }) => {
  const { of } = await open(page);
  await toAsk(page);
  await page.click('#ask-no');
  await page.fill('#height', '132');
  await page.locator('#height').blur();
  await expect(page.locator('#f-height .warn')).toContainText('Is 132 cm right?');
  for (const [id, v] of [['first', 'Sara'], ['last', 'Alharbi'], ['email', 'sara.alharbi@gmail.com'], ['phone', '0552468013'], ['pwd', 'Ride2Work'], ['em-name', 'Layla Alharbi'], ['em-phone', '0551234567']]) await page.fill('#' + id, v);
  await page.selectOption('#em-rel', 'sibling');
  await page.click('#genders .tile[data-v="female"]');
  await page.click('#ack .tick-box');
  await page.click('#create');
  await expect.poll(() => of('customer_signup').map((b) => b.p_height)).toEqual([132]);
});

test('a height to confirm is shown once when the button is pressed straight from its box', async ({ page }) => {
  const { of } = await open(page);
  await toAsk(page);
  await page.click('#ask-no');
  for (const [id, v] of [['first', 'Sara'], ['last', 'Alharbi'], ['email', 'sara.alharbi@gmail.com'], ['phone', '0552468013'], ['pwd', 'Ride2Work'], ['em-name', 'Layla Alharbi'], ['em-phone', '0551234567']]) await page.fill('#' + id, v);
  await page.selectOption('#em-rel', 'sibling');
  await page.click('#genders .tile[data-v="female"]');
  await page.click('#ack .tick-box');
  await page.fill('#height', '132');
  await page.click('#create');
  await expect(page.locator('#f-height .warn')).toContainText('Is 132 cm right?');
  expect(of('customer_signup')).toEqual([]);
  await page.click('#create');
  await expect.poll(() => of('customer_signup').map((b) => b.p_height)).toEqual([132]);
});

test("the details step's answers wait for the account that typed them: a foreign WhatsApp number and a whole date come back, for nobody else", async ({ page }) => {
  let who = 'c-sara';
  const { errs, of } = await open(page, '', {
    customer_login: () => json([{ id: who, name: 'Sara Alharbi', email: SARA.email, phone: SARA.phone, height: 165, session_token: 'tok-in' }]),
    customer_profile: () => json([{ ...SARA, id: who, birth_date: '2001-02-15' }]),
    customer_whatsapp: () => json([{ phone: SARA.phone, whatsapp_same: null, whatsapp: null }]),
    customer_fix_fields: () => json(['birth_date']),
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

test('a long misspelt email and its suggestion stay inside a 320 px screen, in both directions', async ({ page }) => {
  await open(page);
  for (const lang of ['en', 'ar']) {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/saturday?lang=' + lang);
    await toAsk(page);
    await page.click('#ask-no');
    await page.fill('#email', 'mohammed.alshehri.1990.riyadh@gmial.com');
    await page.click('#create');
    await expect(page.locator('#errsum')).toBeVisible();
    await expect(page.locator('#email-fix')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBeLessThanOrEqual(320);
  }
});

// On the website the tab's title is the page's own (its ending, and the language staff wrote it in): the form only puts
// "Error:" before it, and takes it away again.
test('the website\'s own title is kept: "Error:" comes before it and goes', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { MM_SITE_FORM: unknown }).MM_SITE_FORM = { lang: 'en' }; });
  await open(page);
  await page.waitForLoadState('networkidle'); // on the website's page its scripts write the title once more as they start
  await page.evaluate(() => { document.title = 'Saturday rides · MicroMobility'; });
  await toAsk(page);
  await expect(page).toHaveTitle('Saturday rides · MicroMobility');
  await page.click('#ask-no');
  await page.click('#create');
  await expect(page).toHaveTitle('Error: Saturday rides · MicroMobility');
  await page.click('#create'); // refused again: said once
  await expect(page).toHaveTitle('Error: Saturday rides · MicroMobility');
  await page.click('#back-land');
  await expect(page).toHaveTitle('Saturday rides · MicroMobility');
});

// The line of a box left pushes down what is under it: shown while the mouse button was still down, the click was lost.
test('a box left with a mistake in it: the mouse click that leaves it lands, and the line shows after it', async ({ page }) => {
  await open(page);
  await toAsk(page);
  await page.click('#ask-no');
  await page.fill('#email', 'nope');
  await page.locator('#ack .tick-box').scrollIntoViewIfNeeded();
  await page.locator('#email').evaluate((e) => (e as HTMLElement).focus({ preventScroll: true }));
  const b = (await page.locator('#ack .tick-box').boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + 2);
  await page.mouse.down();
  await page.waitForTimeout(80); // as long as a hand holds it
  await expect(page.locator('#f-email .err')).toBeHidden();
  await page.mouse.up();
  await expect(page.locator('#ack .tick-box')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#f-email .err')).toBeVisible();
});

// The user, 2026-12-30: "show that sweat army is on 9 jan not 2 jan".
test('a coming partner ride has its own date under the next ride\'s, and is the date once its code is accepted', async ({ page }) => {
  const partner = { ...RIDE2, title: 'MicroMobility × Sweat Army' };
  await open(page, '', { saturday_rides: (b) => json([RIDE, partner].map((r) => (b.p_code ? { ...r, code_ok: r === partner, code_open: r === partner } : r))) });
  const facts = page.locator('#facts');
  await expect(facts).toContainText('14 November');
  await expect(facts.locator('.fact', { hasText: 'MicroMobility × Sweat Army' })).toContainText('21 November');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await code(page, 'MMXSA');
  await expect(page.locator('#p-ask')).toBeVisible();
  await page.click('#back-land');
  await expect(facts).toContainText('21 November');
  await expect(facts).not.toContainText('14 November');
  await expect(facts).not.toContainText('Sweat Army');
});
