import { expect, test, type Page, type Route } from "@playwright/test";
import { XP_V2 } from "../xp-state";

// The Riyadh Marathon Build Up Race's own large card on Home and on /experiences (components/rm10k/BuildUpHome.tsx; the
// user, 2026-12-24: "feature the build up race under the survey"), against the stub database (stub-booking-db.mjs: the race in
// 16 days, members only, featured as made; one rider, Sara Khalid, a community member; the featured survey while the scene
// says so). Under the survey on both pages; a member's alone; its date said there and in no list of Experiences; Booked once
// they hold a place. Each other state of the card is in lib/__tests__/rm10k.test.ts. Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8796}`;
const pad = (n: number) => String(n).padStart(2, "0");
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const RACE = `${day(16)}-rm`;
const json = (r: Route, body: unknown) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

async function scene(page: Page, signedIn: boolean, more: Record<string, unknown> = {}) {
  await page.request.post(`${STUB}/__reset`);
  await page.request.post(`${STUB}/__scene`, { data: { survey: "new", ...more } });
  const base = test.info().project.use.baseURL as string;
  if (signedIn) await page.context().addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }]);
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn, need: false, two: true }));
  await page.route("**/api/account/sport", (r) => json(r, { signedIn, need: false }));
  await page.route("**/api/account/birthday", (r) => json(r, { signedIn, on: false }));
  for (const p of ["pending-waiver", "pending-share", "pending-race-reg", "pending-club", "pending-rating"]) await page.route(`**/api/account/${p}*`, (r) => json(r, { signedIn, pending: null }));
}
/** A page once it is written: Home's pictures and film load on behind, and nothing here waits for them. */
const open = (page: Page, url: string) => page.goto(url, { waitUntil: "domcontentloaded" });
const card = (page: Page) => page.locator("a.buh");
const ids = (page: Page, sel: string) => page.locator(sel).evaluateAll((els) => els.map((e) => e.getAttribute("data-session")));
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

test.use({ storageState: XP_V2 });

for (const path of ["/", "/experiences"]) {
  test(`${path}: right under the survey, for a member; the whole card opens the date's page`, async ({ page }) => {
    await scene(page, true);
    await open(page, `${path}?lang=en`);
    await expect(card(page)).toHaveCount(1);
    await expect(card(page)).toHaveAttribute("href", `/experiences/build-up-race/${day(16)}`);
    await expect(card(page)).toContainText("Community members, 17 and over");
    await expect(card(page)).toContainText("Riyadh Marathon Build Up Race");
    await expect(card(page)).toContainText("5:30 AM");
    await expect(card(page)).toContainText("Jeddah Promenade");
    await expect(card(page)).toContainText("10 km");
    await expect(card(page).locator(".buh-cta")).toHaveText("Book");
    const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
    const svy = await box(".svh-card"), bu = await box("a.buh");
    expect(bu.y).toBeGreaterThanOrEqual(svy.y + svy.height - 1);
    expect(bu.y - (svy.y + svy.height)).toBeLessThan(40); // nothing between the two
    expect((await box(".buh-cta")).height).toBeGreaterThanOrEqual(44);
    for (const s of [".buh-k", ".buh-h", ".buh-s"]) expect(await page.locator(s).evaluate((e) => getComputedStyle(e).color), s).toBe("rgb(255, 255, 255)");
    expect(await noSideScroll(page)).toBe(true);
  });

  test(`${path}: a member who booked it reads Booked, with no button`, async ({ page }) => {
    await scene(page, true, { bookings: [{ id: "b-1", customer_id: "c-test", session_id: RACE, session_date: day(16), name: "Sara Khalid", status: "waiting", queue_num: 11, price: 0, paid: false, type_preference: "Own", run_km: 10 }] });
    await open(page, `${path}?lang=en`);
    await expect(card(page).locator(".buh-st")).toHaveText("Booked");
    expect(await card(page).locator(".buh-st").evaluate((e) => getComputedStyle(e).color)).toBe("rgb(255, 255, 255)");
    await expect(card(page).locator(".buh-cta")).toHaveCount(0);
  });

  test(`${path}: nobody else sees it, signed in or not`, async ({ page }) => {
    await scene(page, true, { member: false });
    await open(page, `${path}?lang=en`);
    await expect(page.locator(".svh-card")).toHaveCount(1); // the page has drawn its cards
    await expect(card(page)).toHaveCount(0);
    await expect(page.locator("#mm-main")).not.toContainText("Build Up Race");
    await page.context().clearCookies({ name: "mm_acct" });
    await open(page, `${path}?lang=en`);
    await expect(page.locator("#mm-main")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await expect(page.locator("#mm-main")).not.toContainText("Build Up Race");
  });
}

test("Experiences says its date on the card alone, with an i that opens its Details", async ({ page }) => {
  await scene(page, true);
  await open(page, "/experiences?lang=en");
  await expect(card(page)).toHaveCount(1);
  expect(await ids(page, "a[data-session]")).toEqual(expect.arrayContaining([RACE]));
  expect((await ids(page, "a[data-session]")).filter((x) => x === RACE)).toHaveLength(1);
  await expect(page.locator('a.xh-x[data-kind="rm10k"]')).toHaveCount(0);
  await expect(page.locator(".xh-bu > a.xh-i")).toHaveAttribute("href", "/experiences/build-up-race#about");
  await expect(page.locator(".xh-bu > a.xh-i")).toHaveAttribute("aria-label", "Details · Riyadh Marathon Build Up Race");
  await page.locator(".xh-bu > a.xh-i").click();
  await expect(page).toHaveURL(/\/experiences\/build-up-race.*#about$/);
  // the fold is opened by the link, and brought up under the header: where the bib is collected is read without a tap
  await expect(page.locator("details#about")).toHaveAttribute("open", "");
  await expect(page.locator("#about .own")).toBeInViewport();
  const top = await page.locator("#about").evaluate((e) => e.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(52);
  expect(top).toBeLessThan(120);
  // a page opened without it keeps the fold shut
  await open(page, "/experiences/build-up-race?lang=en");
  await expect(page.locator("details#about")).not.toHaveAttribute("open", "");
});

test("Arabic: its own name and words, read from the right", async ({ page }) => {
  await scene(page, true);
  await open(page, "/experiences?lang=ar");
  await expect(card(page)).toContainText("السباق التحضيري لماراثون الرياض");
  await expect(card(page)).toContainText("أعضاء المجتمع ممن أتموا 17 عامًا");
  const c = (await card(page).boundingBox())!, h = (await page.locator(".buh-cta").boundingBox())!;
  expect(c.x + c.width - (h.x + h.width)).toBeLessThan(24); // the button sits at the right
  expect(await noSideScroll(page)).toBe(true);
});
