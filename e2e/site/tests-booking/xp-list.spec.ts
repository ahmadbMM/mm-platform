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

  // The owner, 2026-12-20: "i want the experiences page on micromobility.sa/experiences to look exactly like
  // experiences.micromobility.sa" (pick L-B): /experiences is the booking app's Home (components/xp/XpAppHome.tsx). The
  // list with its chips stays for a link that narrows it (?kind=, ?s=, a day, a month) and for the calendar and /events.
  test("the booking app's Home: Open Sports Day's card, Coming up, Experiences in their themes; never a count, nothing at the foot", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await scene(page);
    await page.goto("/experiences?lang=en");
    await expect(page.locator("h1.xh-greet")).toHaveText("Experiences");
    await expect(page).toHaveTitle("Experiences · MicroMobility");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Experiences"); // a shared link's card, without the company's name
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/experiences\?lang=en$/);
    await expect(page.locator("#mm-main")).not.toContainText(/booking app/i);
    // the list's own parts are not drawn: no chips, no List / Calendar switch, no rating line
    await expect(page.locator(".xpl-chips, .xpl-view, .xpl-list, .xpl-hero, .xpl-score")).toHaveCount(0);

    // anyone outside the community: Open Sports Day's own card, its next open date, Book straight to its booking
    const hero = page.locator(".xh-hero");
    await expect(hero).toHaveAttribute("data-session", "t-jcc");
    await expect(hero.locator(".xh-hero-t")).toHaveText("Open Sports Day");
    await expect(hero.locator(".xh-hero-s")).toContainText("8 PM");
    await expect(hero.locator(".xh-hero-s")).toContainText("57.50");
    await expect(page.locator(".xh-hero-go")).toHaveText("Book");
    await expect(page.locator(".xh-hero-go")).toHaveAttribute("href", new RegExp(`/experiences/[a-z-]+/${day(3)}/book$`));
    expect((await page.locator(".xh-hero-go").boundingBox())!.height).toBeGreaterThanOrEqual(44);

    // Coming up: the next three dates they can book now, not the card's date, never a members' date
    await expect(page.locator(".xh-h")).toHaveText(["Coming up", "Experiences"]);
    expect(await ids(page, ".xh-up a.xh-d")).toEqual(["t-swim", "t-yg", "t-ev2"]);
    const swim = page.locator('a.xh-d[data-session="t-swim"]');
    await expect(swim.locator(".xh-d-t")).toHaveText("Triathlon Pool Session");
    await expect(swim.locator(".xh-chip")).toHaveText("Men only");
    await expect(swim.locator(".xh-d-day b")).toHaveText(String(Number(day(4).slice(8))));

    // Experiences: one row a kind in its theme; the circuit has its card above; a kind all the members' wears the lock
    // and no date; the Farm House Night is a member's alone
    const kinds = await page.locator("a.xh-x").evaluateAll((els) => els.map((e) => e.getAttribute("data-kind")));
    expect(kinds).not.toContain("jcc");
    expect(kinds).not.toContain("farm");
    const sat = page.locator('a.xh-x[data-kind="saturday"]');
    await expect(sat).toHaveClass(/lock/);
    await expect(sat.locator(".xh-mo")).toHaveText("Community members");
    await expect(sat.locator("bdi")).toHaveCount(0);
    await expect(sat).toHaveAttribute("href", /\/experiences\/[a-z-]+$/);
    await expect(page.locator('a.xh-x[data-kind="yoga"]')).toHaveAttribute("href", new RegExp(`/experiences/yoga/${day(5)}$`));
    for (const r of await page.locator("a.xh-x").all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // locked rows come after the ones with a date
    const locked = await page.locator("a.xh-x").evaluateAll((els) => els.map((e) => e.classList.contains("lock")));
    expect(locked.indexOf(true)).toBeGreaterThan(locked.lastIndexOf(false));
    // in the app's look: Rubik, 14 px round, the kind's colour behind white words
    expect(await sat.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/Rubik/);
    expect(await sat.evaluate((e) => getComputedStyle(e).borderRadius)).toBe("14px");
    expect(await hero.evaluate((e) => getComputedStyle(e).color)).toBe("rgb(255, 255, 255)");

    // never a count of places or of people
    await expect(page.locator(".xh")).not.toContainText(/\d+\s+(spots?|places?|seats?|left|going|riders)\b/i);
    // the site's own parts follow under it, as the owner asked
    const below = async (a: string, b: string) => (await page.locator(a).boundingBox())!.y >= (await page.locator(b).boundingBox())!.y + (await page.locator(b).boundingBox())!.height;
    expect(await below(".xpl-after .ln-tz", ".xh")).toBe(true);
    expect(await below(".xpl-good", ".xpl-after .ln-tz")).toBe(true);
    expect(await below(".xpl-private", ".xpl-good")).toBe(true);
    expect(await fixedAtFoot(page)).toEqual([]);
    expect(await noSideScroll(page)).toBe(true);
    expect(errors).toEqual([]);
  });

  test("a phone: the card and Coming up in one column; a computer: Coming up beside Experiences, as the app", async ({ page }) => {
    await scene(page);
    await page.goto("/experiences?lang=en");
    const a = (await page.locator(".xh-a").boundingBox())!, b = (await page.locator(".xh-b").boundingBox())!;
    if (phone()) {
      expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
      expect(Math.round(a.width)).toBe(Math.round(b.width));
    } else {
      expect(Math.abs(a.y - b.y)).toBeLessThan(4);
      expect(a.x + a.width).toBeLessThan(b.x);
      expect(b.width).toBeGreaterThan(a.width);
    }
    expect(await noSideScroll(page)).toBe(true);
  });

  test("a link that narrows the list still shows the list: a kind, a session beside it, the calendar", async ({ page }) => {
    await scene(page);
    await page.goto("/experiences?kind=yoga&lang=en");
    await expect(page.locator(".xh")).toHaveCount(0);
    await expect(page.locator(".xpl-list a.xp-row")).toHaveCount(1);
    await page.goto(`/experiences?s=yoga/${day(5)}&lang=en`);
    await expect(page.locator(".xh")).toHaveCount(0);
    await page.goto("/experiences?view=calendar&lang=en");
    await expect(page.locator(".xpl-cal")).toBeVisible();
    await expect(page.locator(".xh")).toHaveCount(0);
  });

  test("works without JavaScript: every card and row is a link", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, storageState: XP_V2, baseURL: test.info().project.use.baseURL });
    const page = await ctx.newPage();
    await scene(page);
    await page.goto("/experiences?lang=en");
    await page.locator('a.xh-d[data-session="t-yg"]').click();
    await expect(page).toHaveURL(new RegExp(`/experiences/yoga/${day(5)}`));
    await ctx.close();
  });

  test("a signed-in member: the greeting with their first name, their next booking, the next open ride, their row leading", async ({ page }) => {
    await scene(page, true, { bookings: [booking()] });
    await page.goto("/experiences?lang=en");
    await expect(page.locator("h1.xh-greet")).toHaveText(/^Good (morning|afternoon|evening), Sara$/);
    // no Open Sports Day card for a member: their next booking, then the next ride they can book
    await expect(page.locator(".xh-hero")).toHaveCount(0);
    const next = page.locator("a.xh-next");
    await expect(next.first()).toHaveAttribute("href", "/bookings");
    await expect(next.first().locator(".xh-next-k")).toHaveText("Your next booking");
    await expect(next.first().locator(".xh-next-t")).toHaveText("Open Sports Day");
    // the stub's one circuit night is the one they hold, so no ride is offered (the app's _hxNext skips a date held)
    await expect(next).toHaveCount(1);
    expect((await next.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // the members' kinds are theirs: no lock, the Farm House Night listed; the circuit's row leads, as they hold a date of it
    await expect(page.locator("a.xh-x.lock")).toHaveCount(0);
    await expect(page.locator('a.xh-x[data-kind="farm"]')).toHaveCount(1);
    await expect(page.locator("a.xh-x").first()).toHaveAttribute("data-kind", "jcc");
    await expect(page.locator("a.xh-x").first()).toHaveClass(/lead/);
    // Coming up never names a date they hold
    expect(await ids(page, ".xh-up a.xh-d")).not.toContain("t-jcc");
    // with nothing booked, the next circuit night they can book is offered, straight to its booking
    await scene(page, true);
    await page.goto("/experiences?lang=en");
    await expect(page.locator("a.xh-next")).toHaveCount(1);
    await expect(page.locator("a.xh-next .xh-next-k")).toHaveText("Next open ride");
    await expect(page.locator("a.xh-next")).toHaveAttribute("href", new RegExp(`/experiences/[a-z-]+/${day(3)}/book$`));
    // nobody else is greeted
    await page.context().clearCookies({ name: "mm_acct" });
    await page.goto("/experiences?lang=en");
    await expect(page.locator("h1.xh-greet")).toHaveText("Experiences");
    await expect(page.locator("a.xh-next")).toHaveCount(0);
  });

  test("in Arabic: mirrored, Arabic words, Western digits", async ({ page }) => {
    await scene(page);
    await page.goto("/experiences?lang=ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("h1.xh-greet")).toHaveText("التجارب");
    await expect(page.locator(".xh-h")).toHaveText(["القادم", "التجارب"]);
    await expect(page.locator(".xh-hero-go")).toHaveText("احجز");
    await expect(page.locator('a.xh-x[data-kind="saturday"] .xh-mo')).toHaveText("أعضاء المجتمع");
    const text = await page.locator(".xh").innerText();
    expect(text).not.toMatch(/[٠-٩]/);
    expect(text).not.toMatch(/Coming up|Community members|Book\b|Experiences/);
    // the Book button sits at the right, as the words start there
    const card = (await page.locator(".xh-hero").boundingBox())!, go = (await page.locator(".xh-hero-go").boundingBox())!;
    expect(go.x + go.width).toBeGreaterThan(card.x + card.width / 2);
    expect(await noSideScroll(page)).toBe(true);
    // the calendar: Arabic month and weekdays, Gregorian, Western digits
    await page.goto("/events?lang=ar");
    await expect(page.locator(".xpl-cal")).toBeVisible();
    expect(await page.locator(".xpl-cal").innerText()).not.toMatch(/[٠-٩]|[A-Za-z]/);
    await expect(page.locator(".xpl-cal-t")).toHaveText(/20\d\d/);
  });

  test("the calendar view: a month from Sunday, a dot per kind, the picked day's rows; /events is the same view", async ({ page }) => {
    await scene(page);
    const month = day(5).slice(0, 7); // the stub's days may fall in two months: ask for yoga's
    await page.goto(`/experiences?view=calendar&month=${month}&lang=en`);
    await expect(page).toHaveTitle("Calendar · Experiences · MicroMobility");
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

  test("/events is the page visitors have today, with no Event data (search engines take one event a page, at its own address); /club's links are as they were", async ({ page }) => {
    await scene(page);
    await page.goto("/events?lang=en");
    await expect(page.locator(".pg h1")).toBeVisible();
    await expect(page.locator(".pg-events .pg-event").first()).toBeVisible();
    await expect(page.locator(".xpl-cal, .xpl-list, .xpl-chips")).toHaveCount(0);
    await expect(page).not.toHaveTitle(/Calendar/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/events\?lang=en$/);
    // a list of dates carries no Event data (each date's own page does: xp-kind.spec.ts), and Book goes to the booking app, as today
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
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
