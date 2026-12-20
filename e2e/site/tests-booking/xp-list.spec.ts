import { expect, test, type Page, type Route } from "@playwright/test";
import { XP_V1, XP_V2 } from "../xp-state";

// The rebuilt Experiences' list (the owner's picks of 2026-12-01; apps/web/src/components/xp/XpListPage.tsx), walked
// against the stub database (stub-booking-db.mjs: a Saturday Social Ride for members in 2 days, a circuit night in 3, a
// men-only pool session in 4, yoga in 5, a Farm House Night in 6, a ticketed event closed as fully booked in 8 and the
// same event with places, featured, in 9; one rider, Sara Khalid, a Community member). With the switch on: the session
// that leads the page, Featured first and every date under its day, the kind chips, the calendar view (also at
// /events), the session beside the list on a computer, a signed-in rider's next booking, the foot of the page, and the
// links of /club and Home. With it off: /events and /club as visitors have them today. Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8796}`;
const pad = (n: number) => String(n).padStart(2, "0");
/** The day `n` days from today in Riyadh, as the stub counts it. */
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const phone = () => test.info().project.name === "phone";

async function scene(page: Page, signedIn = false, more: Record<string, unknown> | null = null) {
  await page.request.post(`${STUB}/__reset`);
  if (more) await page.request.post(`${STUB}/__scene`, { data: more });
  const base = test.info().project.use.baseURL as string;
  if (signedIn) await page.context().addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }]);
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  // the pop-ups the layout asks of a signed-in rider, answered as already done
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn, need: false, two: true }));
  await page.route("**/api/account/sport", (r) => json(r, { signedIn, need: false }));
  await page.route("**/api/account/birthday", (r) => json(r, { signedIn, on: false }));
  for (const p of ["pending-waiver", "pending-share", "pending-race-reg", "pending-club", "pending-rating"]) await page.route(`**/api/account/${p}*`, (r) => json(r, { signedIn, pending: null }));
}
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
/** Anything of the page fixed to the foot of the screen (the owner's rule: no bottom bars). */
const fixedAtFoot = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("#mm-main *")).filter((el) => {
  if (getComputedStyle(el).position !== "fixed") return false;
  const r = el.getBoundingClientRect();
  return r.height > 0 && r.bottom >= window.innerHeight - 4;
}).map((el) => el.className));
const ids = (page: Page, sel: string) => page.locator(sel).evaluateAll((els) => els.map((e) => e.getAttribute("data-session")));
/** A booking of Sara's on the circuit night, as my_bookings gives one. */
const booking = () => ({ id: "b-1", customer_id: "c-test", session_id: "t-jcc", session_date: day(3), name: "Sara Khalid", status: "waiting", queue_num: 11, price: 57.5, paid: false, type_preference: "Hybrid" });

test.describe("the list, with the switch on", () => {
  test.use({ storageState: XP_V2 });

  test("Featured first, then every date under its day; marks, prices and the next date of a full one; never a count", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await scene(page);
    await page.goto("/experiences?lang=en");
    await expect(page.locator(".xpl-top h1")).toHaveText("Experiences");
    await expect(page).toHaveTitle("Experiences · Micromobility");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/experiences\?lang=en$/);
    // XG02: nothing sends people to the booking app any more
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /book it right here/);
    await expect(page.locator("#mm-main")).not.toContainText(/booking app/i);
    // the old picker is gone: no photo hero, no steps
    await expect(page.locator(".xp-hero, .xs")).toHaveCount(0);

    // XL05-A: the featured dates lead (yoga as made, the event by staff's switch), then the rest, each soonest first
    expect(await ids(page, ".xpl-featured a.xp-row")).toEqual(["t-yg", "t-ev2"]);
    expect(await ids(page, ".xpl-list a.xp-row")).toEqual(["t-yg", "t-ev2", "t-sat", "t-jcc", "t-swim", "t-ev1", "t-df", "t-rh", "t-kt", "t-vl", `${day(15)}-ah`]);
    await expect(page.locator(".xpl-sec-h")).toHaveText(["Featured", "Upcoming"]);
    // XL02-B: a heading per day, with the weekday and no year
    const days = await page.locator(".xpl-list .xp-day-h").allTextContents();
    expect(days).toHaveLength(11);
    // (a day in another year than today's says its year: the stub's dates run past New Year from mid-December)
    for (const d of days) expect(d).toMatch(/^(?:(?:Today|Tomorrow) · )?[A-Z][a-z]+day · \d{1,2} [A-Z][a-z]{2}(?: \d{4})?$/);

    // a row: name, time, then price and unit, or Free
    const jcc = page.locator('.xpl-list a.xp-row[data-session="t-jcc"]');
    await expect(jcc.locator(".xp-row-name")).toHaveText("Open Sports Day");
    await expect(jcc.locator(".xp-row-end")).toContainText("57.50 per bike");
    await expect(page.locator('.xpl-list a.xp-row[data-session="t-ev2"] .xp-row-end')).toContainText("130 per person");
    await expect(page.locator('.xpl-list a.xp-row[data-session="t-yg"] .xp-row-end')).toHaveText("Free");
    // XG19: a members' date wears its mark; a session for one gender says so
    await expect(page.locator('li:has(a.xp-row[data-session="t-sat"]) .xpl-for')).toHaveText("Community members");
    await expect(page.locator('li:has(a.xp-row[data-session="t-sat"]) .xpl-for svg')).toHaveCount(1);
    await expect(page.locator('li:has(a.xp-row[data-session="t-swim"]) .xpl-for')).toHaveText("Men only");
    await expect(page.locator('li:has(a.xp-row[data-session="t-jcc"]) .xpl-for')).toHaveCount(0);
    // a fully booked date stays listed, says so, and points to its kind's next date with places (XF05)
    const full = page.locator('li:has(a.xp-row[data-session="t-ev1"])');
    await expect(full.locator(".xp-status")).toHaveText("Fully booked");
    await expect(full.locator("a.xpl-next")).toHaveText(/^Next with places: [A-Z][a-z]+day · \d{1,2} [A-Z][a-z]{2}$/);
    await expect(full.locator("a.xpl-next")).toHaveAttribute("href", `/experiences/events/${day(9)}`);
    expect((await full.locator("a.xpl-next").boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator("a.xpl-next")).toHaveCount(1);
    // never a count of places or of people
    await expect(page.locator(".xpl-col")).not.toContainText(/\d+\s+(spots?|places?|seats?|left|going|riders)\b/i);

    // after the list: the Learn to ride question, Good to know, and the private group row at the foot (XF13)
    const below = async (a: string, b: string) => (await page.locator(a).boundingBox())!.y >= (await page.locator(b).boundingBox())!.y + (await page.locator(b).boundingBox())!.height;
    expect(await below(".xpl-after .ln-tz", ".xpl-list")).toBe(true);
    expect(await below(".xpl-good", ".xpl-after .ln-tz")).toBe(true);
    expect(await below(".xpl-private", ".xpl-good")).toBe(true);
    await expect(page.locator(".xpl-good h2")).toHaveText("Good to know");
    const wa = page.locator("a.xpl-private");
    await expect(wa).toContainText("A group or a company? Ask for your own session");
    const href = (await wa.getAttribute("href"))!;
    expect(href.startsWith("https://wa.me/966566668818?text=")).toBe(true); // the site's own WhatsApp number (Website > Whole site)
    expect(new URL(href).searchParams.get("text")).toBe("Hello, I would like to ask about a private group session.");

    expect(await fixedAtFoot(page)).toEqual([]);
    expect(await noSideScroll(page)).toBe(true);
    expect(errors).toEqual([]);
  });

  test("a phone: the soonest bookable session leads as one card and the list starts in the first screen; a computer: it opens beside the list", async ({ page }) => {
    await scene(page);
    if (phone()) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/experiences?lang=en");
    const hero = page.locator(".xpl-hero");
    const pane = page.locator(".xpl-pane");
    if (phone()) {
      // XL01-D: the Saturday ride is sooner but for members; a visitor's next is the circuit night
      await expect(hero).toBeVisible();
      await expect(hero).toHaveAttribute("data-session", "t-jcc");
      await expect(hero.locator(".xpl-hero-name")).toHaveText("Open Sports Day");
      await expect(hero.locator(".xpl-hero-day")).toHaveText(/day · \d{1,2} [A-Z][a-z]{2}$/);
      await expect(hero.locator(".xpl-hero-facts")).toContainText("8 PM – 10 PM");
      await expect(hero.locator(".xpl-hero-facts")).toContainText("57.50 per bike");
      await expect(hero.locator("a")).toHaveCount(1);
      await expect(hero.locator("a.xpl-hero-go")).toHaveText("Book");
      await expect(hero.locator("a.xpl-hero-go")).toHaveAttribute("href", `/experiences/open-sports-day/${day(3)}/book`);
      // until staff upload a photo of the kind, its drawn mark
      await expect(hero.locator("img")).toHaveCount(0);
      await expect(hero.locator(".xpl-hero-art svg")).toHaveCount(1);
      // the first row of the list is inside the first screen of a 390 x 844 phone
      const first = (await page.locator(".xpl-list a.xp-row").first().boundingBox())!;
      expect(first.y).toBeGreaterThan(0);
      expect(first.y + first.height).toBeLessThanOrEqual(844);
      await expect(pane).toBeHidden();
      // no row is outlined where there is no pane
      await expect(page.locator(".xpl-list a.xp-row[aria-current]")).toHaveCount(0);
    } else {
      // XL10-C: the list on the left, that session's page on the right; the card is not drawn twice
      await expect(hero).toBeHidden();
      await expect(pane).toBeVisible();
      await expect(pane).toHaveAttribute("data-session", "t-jcc");
      await expect(pane).toContainText("Open Sports Day");
      await expect(pane.locator("a.xp-go").first()).toHaveAttribute("href", `/experiences/open-sports-day/${day(3)}/book`);
      const [list, side] = [(await page.locator(".xpl-main").boundingBox())!, (await pane.boundingBox())!];
      expect(side.x).toBeGreaterThanOrEqual(list.x + list.width);
      // the page uses the window's width: no narrow column with empty sides
      const col = (await page.locator(".xpl-split").boundingBox())!;
      expect(col.width).toBeGreaterThan(1100);
    }
    expect(await fixedAtFoot(page)).toEqual([]);
  });

  test("the kind chips: short names, one row that scrolls sideways, 44 px to the touch, the choice in the address", async ({ page }) => {
    await scene(page);
    if (phone()) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/experiences?lang=en");
    const chips = page.locator(".xpl-chips a.xpl-chip");
    await expect(chips).toHaveText(["All", "Sports Day", "Saturday", "Pool", "Yoga", "Triathlon", "DEFE 5K", "Run for Her", "Victory Lap", "Arena Heros", "Events"]);
    await expect(page.locator('.xpl-chip[aria-current="true"]')).toHaveText("All");
    for (const h of await chips.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
    // one line, wider than the screen on a phone, and the page itself never scrolls sideways
    const tops = await chips.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    if (phone()) expect(await page.locator(".xpl-chips-row").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await noSideScroll(page)).toBe(true);
    // no chip for a day or a time, ever
    await expect(page.locator(".xpl-chips")).not.toContainText(/today|tomorrow|week|morning|evening/i);
    // List / Calendar on a line of its own, under the chips
    const view = page.locator(".xpl-view");
    await expect(view.locator("a")).toHaveText(["List", "Calendar"]);
    expect((await view.boundingBox())!.y).toBeGreaterThanOrEqual((await page.locator(".xpl-chips").boundingBox())!.y + 44);
    for (const h of await view.locator("a").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);

    await page.locator('.xpl-chip[data-kind="events"]').click();
    await expect(page).toHaveURL(/\/experiences\?kind=events$/);
    await expect(page.locator('.xpl-chip[aria-current="true"]')).toHaveText("Events");
    expect(await ids(page, ".xpl-list a.xp-row")).toEqual(["t-ev2", "t-ev1"]);
    // the chosen chip, the last of the row, is brought clear of the row's fading end
    await expect.poll(() => page.locator(".xpl-chips-row").evaluate((row) => {
      const c = row.querySelector('.xpl-chip[aria-current="true"]')!.getBoundingClientRect(), r = row.getBoundingClientRect();
      return c.left >= r.left && c.right <= r.right - 40;
    })).toBe(true);
    // XF13: the chosen kind is written into the message
    expect(new URL((await page.locator("a.xpl-private").getAttribute("href"))!).searchParams.get("text")).toBe("Hello, I would like to ask about a private group session: Event.");
    await page.locator(".xpl-chip", { hasText: "All" }).click();
    await expect(page).toHaveURL(/\/experiences$/);
    await expect(page.locator(".xpl-list a.xp-row")).toHaveCount(11);
    // a kind with no date listed, or a word that is no kind, reads as All
    await page.goto("/experiences?kind=t100&lang=en");
    await expect(page.locator('.xpl-chip[aria-current="true"]')).toHaveText("All");
    await expect(page.locator(".xpl-list a.xp-row")).toHaveCount(11);
  });

  test("the chips, the calendar and the rows work without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, storageState: XP_V2, baseURL: test.info().project.use.baseURL, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.request.post(`${STUB}/__reset`);
    await page.goto("/experiences?lang=en");
    await page.locator('.xpl-chip[data-kind="pool"]').click();
    await expect(page).toHaveURL(/\/experiences\?kind=pool$/);
    expect(await ids(page, ".xpl-list a.xp-row")).toEqual(["t-swim"]);
    await page.locator('.xpl-view a[data-view="calendar"]').click();
    await expect(page).toHaveURL(/\/experiences\?view=calendar&kind=pool$/);
    await expect(page.locator(".xpl-cal")).toBeVisible();
    await page.goto(`/experiences?view=calendar&month=${day(4).slice(0, 7)}&lang=en`);
    await page.locator(`.xpl-cal-day.has[data-day="${day(4)}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/experiences\\?view=calendar&day=${day(4)}$`));
    expect(await ids(page, ".xpl-list a.xp-row")).toEqual(["t-swim"]);
    // a row is a plain link: straight to the booking of a kind with nothing to choose (XL08-C)
    await page.locator('.xpl-list a.xp-row[data-session="t-swim"]').click();
    await expect(page).toHaveURL(new RegExp(`/experiences/pool/${day(4)}/book$`));
    await context.close();
  });

  test("the calendar view: a month from Sunday, a dot per kind, the picked day's rows; /events is the same view", async ({ page }) => {
    await scene(page);
    const month = day(5).slice(0, 7); // the stub's days may fall in two months: ask for yoga's
    await page.goto(`/experiences?view=calendar&month=${month}&lang=en`);
    await expect(page).toHaveTitle("Calendar · Experiences · Micromobility");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/experiences\?view=calendar&lang=en$/);
    await expect(page.locator('.xpl-view a[aria-current="true"]')).toHaveText("Calendar");
    await expect(page.locator(".xpl-hero")).toHaveCount(0);
    const cal = page.locator(".xpl-cal");
    await expect(cal.locator(".xpl-cal-t")).toHaveText(new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`)));
    // weeks start on Sunday; Friday and Saturday are shaded as the weekend
    await expect(cal.locator(".xpl-cal-dow")).toHaveText(["S", "M", "T", "W", "T", "F", "S"]);
    expect(await cal.locator(".xpl-cal-dow").evaluateAll((els) => els.map((e) => e.classList.contains("we")))).toEqual([false, false, false, false, false, true, true]);
    const first = new Date(`${month}-01T12:00:00Z`).getUTCDay();
    await expect(cal.locator(".xpl-cal-pad")).toHaveCount(first);
    // a day with a session is a link with a dot in the kind's colour, at least 44 px to the touch; no day is picked for the visitor
    const yoga = cal.locator(`.xpl-cal-day.has[data-day="${day(5)}"]`);
    await expect(yoga).toHaveAttribute("aria-label", /Hatha Yoga for Cyclists/);
    await expect(yoga.locator(".xpl-cal-dots i")).toHaveCount(1);
    const box = (await yoga.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(40);
    await expect(cal.locator('[aria-current="date"]')).toHaveCount(0);
    await expect(cal.locator(".xpl-cal-tick")).toHaveCount(0);
    // the month's sessions under it, then the picked day's alone
    expect((await ids(page, ".xpl-list a.xp-row")).includes("t-yg")).toBe(true);
    await yoga.click();
    await expect(page).toHaveURL(new RegExp(`/experiences\\?view=calendar&day=${day(5)}$`));
    await expect(cal.locator('[aria-current="date"]')).toHaveAttribute("data-day", day(5));
    expect(await ids(page, ".xpl-list a.xp-row")).toEqual(["t-yg"]);
    expect(await fixedAtFoot(page)).toEqual([]);
    expect(await noSideScroll(page)).toBe(true);

    // XB05-B: /events is the list's calendar view, booked on this site like every other date
    await page.goto("/events?lang=en");
    await expect(page.locator(".xpl-top h1")).toHaveText("Experiences");
    await expect(page.locator(".xpl-cal")).toBeVisible();
    await expect(page.locator(".pg-events, .pg-event")).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/experiences\?view=calendar&lang=en$/);
    await expect(page.locator('.xpl-view a[aria-current="true"]')).toHaveText("Calendar");
    await expect(page.locator('.xpl-view a[data-view="list"]')).toHaveAttribute("href", "/experiences");
    for (const href of await page.locator(".xpl-list a.xp-row").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""))) expect(href).toMatch(/^\/experiences\//);
    await page.locator('.xpl-chip[data-kind="yoga"]').click();
    await expect(page).toHaveURL(/\/events\?kind=yoga$/);
    await expect(page.locator(".xpl-cal")).toBeVisible();
  });

  test("a row: beside the list on a computer, at ?s=<kind>/<date>; on a phone to its page, or straight to its booking", async ({ page }) => {
    await scene(page);
    await page.goto("/experiences?lang=en");
    const row = (id: string) => page.locator(`.xpl-list a.xp-row[data-session="${id}"]`);
    // the links as written (what a phone, and a browser without JavaScript, follows): XL08-C
    await expect(row("t-yg")).toHaveAttribute("href", `/experiences/yoga/${day(5)}/book`);
    await expect(row("t-swim")).toHaveAttribute("href", `/experiences/pool/${day(4)}/book`);
    await expect(row("t-jcc")).toHaveAttribute("href", `/experiences/open-sports-day/${day(3)}`);
    await expect(row("t-sat")).toHaveAttribute("href", `/experiences/saturday-ride/${day(2)}`);
    await expect(row("t-ev1")).toHaveAttribute("href", `/experiences/events/${day(8)}`); // fully booked: its page
    if (phone()) {
      await row("t-jcc").click();
      await expect(page).toHaveURL(new RegExp(`/experiences/open-sports-day/${day(3)}$`));
      await page.goto("/experiences?lang=en");
      await row("t-yg").click();
      await expect(page).toHaveURL(new RegExp(`/experiences/yoga/${day(5)}/book$`));
      // a pane address opened on a phone goes on to the session's own page
      await page.goto(`/experiences?s=yoga/${day(5)}`);
      await expect(page).toHaveURL(new RegExp(`/experiences/yoga/${day(5)}$`));
      return;
    }
    const pane = page.locator(".xpl-pane");
    await expect(pane).toHaveAttribute("data-session", "t-jcc");
    await row("t-yg").click();
    await expect(page).toHaveURL(new RegExp(`/experiences\\?s=yoga/${day(5)}$`));
    await expect(pane).toHaveAttribute("data-session", "t-yg");
    await expect(pane).toContainText("Hatha Yoga for Cyclists");
    await expect(pane.locator("a.xp-go").first()).toHaveAttribute("href", `/experiences/yoga/${day(5)}/book`);
    await expect(row("t-yg")).toHaveAttribute("aria-current", "true");
    await expect(page.locator(".xpl-list a.xp-row[aria-current]")).toHaveCount(1);
    // the list is still there, and the chip keeps the open session out of its own address
    await expect(page.locator(".xpl-list a.xp-row")).toHaveCount(11);
    // a full date's next one opens beside the list too
    await page.locator("a.xpl-next").click();
    await expect(page).toHaveURL(new RegExp(`/experiences\\?s=events/${day(9)}$`), { timeout: 20000 }); // the first drawing of this kind's page in development mode can take longer than the default five seconds
    await expect(pane).toHaveAttribute("data-session", "t-ev2");
    // Back returns to the session that was open
    await page.goBack();
    await expect(pane).toHaveAttribute("data-session", "t-yg");
    // the address alone draws it, from the server
    await page.goto(`/experiences?s=pool/${day(4)}&lang=en`);
    await expect(pane).toHaveAttribute("data-session", "t-swim");
    // an address that names no listed session shows the page's own
    await page.goto("/experiences?s=yoga/2020-01-01&lang=en");
    await expect(pane).toHaveAttribute("data-session", "t-jcc");
    // a new tab still gets the link as written
    await expect(row("t-yg")).toHaveAttribute("href", `/experiences/yoga/${day(5)}/book`);
  });

  test("a signed-in rider with a booking ahead: one row on top to /bookings, Booked on its row, its day ticked in the calendar", async ({ page }) => {
    await scene(page, true, { bookings: [booking()] });
    await page.goto("/experiences?lang=en");
    const mine = page.locator("a.xpl-mine");
    await expect(mine).toHaveAttribute("href", "/bookings");
    await expect(mine.locator(".xpl-mine-k")).toHaveText("Your next booking");
    await expect(mine.locator(".xpl-mine-v")).toHaveText(/day · \d{1,2} [A-Z][a-z]{2}, 8 PM$/);
    expect((await mine.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // on top: above the chips and the list
    expect((await mine.boundingBox())!.y).toBeLessThan((await page.locator(".xpl-chips").boundingBox())!.y);
    await expect(page.locator('.xpl-list a.xp-row[data-session="t-jcc"] .xp-status')).toHaveText("Booked");
    // a member is listed the members' dates, and the session that leads the page is the next one they can book
    await expect(page.locator('.xpl-list a.xp-row[data-session="t-fh"]')).toHaveCount(1);
    await expect(page.locator(phone() ? ".xpl-hero" : ".xpl-pane")).toHaveAttribute("data-session", "t-sat");
    await page.goto(`/experiences?view=calendar&month=${day(3).slice(0, 7)}&lang=en`);
    await expect(page.locator("a.xpl-mine")).toBeVisible();
    await expect(page.locator(".xpl-cal-tick")).toHaveCount(1);
    await expect(page.locator(`.xpl-cal-day[data-day="${day(3)}"] .xpl-cal-tick`)).toHaveCount(1);
    await expect(page.locator(`.xpl-cal-day[data-day="${day(3)}"]`)).toHaveAttribute("aria-label", /Booked$/);
    // nobody else has the row
    await page.context().clearCookies({ name: "mm_acct" });
    await page.goto("/experiences?lang=en");
    await expect(page.locator("a.xpl-mine")).toHaveCount(0);
  });

  test("in Arabic: mirrored, Arabic words, Western digits", async ({ page }) => {
    await scene(page);
    if (phone()) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/experiences?lang=ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator(".xpl-top h1")).toHaveText("التجارب");
    await expect(page.locator(".xpl-chips a.xpl-chip")).toHaveText(["الكل", "يوم الرياضة", "السبت", "المسبح", "يوغا", "الترايثلون", "دفء 5 كم", "نركض لأجلها", "فيكتوري لاب", "أرينا هيروز", "الفعاليات"]);
    await expect(page.locator(".xpl-sec-h")).toHaveText(["مميّزة", "المواعيد القادمة"]);
    await expect(page.locator('li:has(a.xp-row[data-session="t-sat"]) .xpl-for')).toHaveText("أعضاء المجتمع");
    await expect(page.locator("a.xpl-next")).toContainText("الموعد التالي المتاح:");
    await expect(page.locator(".xpl-view a")).toHaveText(["قائمة", "تقويم"]);
    const text = await page.locator(".xpl-col").innerText();
    expect(text).not.toMatch(/[٠-٩]/);
    expect(text).not.toMatch(/Featured|Upcoming|Community members|Next with places|Fully booked|Calendar/);
    // the chips start from the right, the first one rightmost
    const xs = await page.locator(".xpl-chips a.xpl-chip").evaluateAll((els) => els.slice(0, 2).map((e) => e.getBoundingClientRect().left));
    expect(xs[0]).toBeGreaterThan(xs[1]);
    if (phone()) {
      await expect(page.locator(".xpl-hero-go")).toHaveText("احجز");
      const first = (await page.locator(".xpl-list a.xp-row").first().boundingBox())!;
      expect(first.y + first.height).toBeLessThanOrEqual(844);
    } else {
      // the list on the right, the session beside it on the left
      expect((await page.locator(".xpl-pane").boundingBox())!.x).toBeLessThan((await page.locator(".xpl-main").boundingBox())!.x);
    }
    expect(await noSideScroll(page)).toBe(true);
    // the calendar: Arabic month and weekdays, Gregorian, Western digits
    await page.goto("/events?lang=ar");
    await expect(page.locator(".xpl-cal")).toBeVisible();
    expect(await page.locator(".xpl-cal").innerText()).not.toMatch(/[٠-٩]|[A-Za-z]/);
    await expect(page.locator(".xpl-cal-t")).toHaveText(/20\d\d/);
  });

  test("XG03: /club's and Home's ride links stay on this site", async ({ page }) => {
    await scene(page);
    await page.goto("/club?lang=en");
    await expect(page.locator(".club-hero-btns a.line")).toHaveAttribute("href", "/experiences");
    await expect(page.locator(".club-rides-head a")).toHaveAttribute("href", "/experiences");
    await page.goto("/?lang=en");
    await expect(page.locator("a.hm-btn.hm-neon")).toHaveAttribute("href", "/experiences");
  });
});

test.describe("with the switch off", () => {
  test.use({ storageState: XP_V1 });

  test("/events is the page visitors have today, with its Event data; /club's links are as they were", async ({ page }) => {
    await scene(page);
    await page.goto("/events?lang=en");
    await expect(page.locator(".pg h1")).toBeVisible();
    await expect(page.locator(".pg-events .pg-event").first()).toBeVisible();
    await expect(page.locator(".xpl-cal, .xpl-list, .xpl-chips")).toHaveCount(0);
    await expect(page).not.toHaveTitle(/Calendar/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/events\?lang=en$/);
    // its Event data for search engines, and Book to the booking app, as today
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.some((t) => /"@type":\s*"(?:Sports)?Event"/.test(t))).toBe(true);
    await expect(page.locator('.pg-event a[href^="https://experiences.micromobility.sa/"]').first()).toBeVisible();
    // the calendar view's address means nothing to the old Experiences page
    await page.goto("/experiences?view=calendar&lang=en");
    await expect(page.locator(".xp-hero h1")).toBeVisible();
    await expect(page.locator(".xpl-cal")).toHaveCount(0);
    await page.goto("/club?lang=en");
    await expect(page.locator(".club-hero-btns a.line")).toHaveAttribute("href", /^https:\/\/experiences\.micromobility\.sa\//);
    await expect(page.locator(".club-rides-head a")).toHaveAttribute("href", /^https:\/\/experiences\.micromobility\.sa\//);
  });
});
