import { expect, test, type Page, type Route } from "@playwright/test";
import { XP_V1, XP_V2 } from "../xp-state";

// The rebuilt Experiences' ground (the owner's picks of 2026-12-01; apps/web/src/lib/xp): the switch, the addresses and
// the shared row, walked end to end against the stub database (stub-booking-db.mjs: a circuit night in 3 days, a
// Saturday Social Ride in 2, a men-only pool session in 4, yoga in 5, a Farm House Night in 6, and a ticketed event in 8,
// fully booked, and in 9; one rider, Sara Khalid, a Community member). The list itself is tests-booking/xp-list.spec.ts's:
// here its rows are read inside it (.xpl-list), since a computer also draws the open session's page beside it. With the switch on: the list, a date's own address, its booking address, an old address
// sent on, a dead date said so, a members' kind kept from anyone else. With it off: the page as visitors have it today,
// and no page at the new addresses. Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8796}`;
const pad = (n: number) => String(n).padStart(2, "0");
/** The day `n` days from today in Riyadh, as the stub counts it. */
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function scene(page: Page, signedIn = false) {
  await page.request.post(`${STUB}/__reset`);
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

test.describe("with the switch on", () => {
  test.use({ storageState: XP_V2 });

  test("the list, a date's own address, then its booking address", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await scene(page);
    await page.goto("/experiences?view=list&lang=en");
    await expect(page.locator(".xpl-top h1")).toHaveText("Experiences");
    // the list in place of the old picker: every session a visitor is listed, under its day, the featured ones first
    // and each part soonest first
    await expect(page.locator(".xp-hero, .xs")).toHaveCount(0);
    const rows = page.locator(".xpl-list a.xp-row");
    await expect(rows).toHaveCount(11);
    expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-session")))).toEqual(["t-yg", "t-ev2", "t-sat", "t-jcc", "t-swim", "t-ev1", "t-df", "t-rh", "t-kt", "t-vl", `${day(15)}-ah`]);
    await expect(page.locator(".xpl-list .xp-day-h")).toHaveCount(11);
    // a row: the name, the time from start to end, the price and its unit at the end; an open date says no status
    const jcc = page.locator('.xpl-list a.xp-row[data-session="t-jcc"]');
    await expect(jcc).toHaveAttribute("href", `/experiences/open-sports-day/${day(3)}`);
    await expect(jcc.locator(".xp-row-name")).toHaveText("Open Sports Day");
    await expect(jcc.locator(".xp-row-time")).toHaveText("8 PM – 10 PM");
    await expect(jcc.locator(".xp-row-end")).toContainText("57.50 per bike");
    await expect(jcc.locator(".xp-row-end")).toContainText("from");
    await expect(jcc.locator(".xp-status")).toHaveCount(0);
    await expect(page.locator('.xpl-list a.xp-row[data-session="t-yg"] .xp-row-end')).toHaveText("Free");
    // never a count of places, and no bar fixed to the screen's foot
    await expect(page.locator(".xp-col")).not.toContainText(/\d+\s+(spots?|places?|seats?)\b/i);
    // each row is one link, at least 44 px to the touch, and the page never scrolls sideways
    for (const box of await rows.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(44);
    expect(await noSideScroll(page)).toBe(true);

    // the date's own address, with its own title (where a row itself goes is the list's: xp-list.spec.ts)
    await page.goto(`/experiences/yoga/${day(5)}?lang=en`);
    await expect(page.locator("h1")).toHaveText("Hatha Yoga for Cyclists");
    await expect(page).toHaveTitle(/Hatha Yoga for Cyclists · .*· MicroMobility/);
    await expect(page.locator('.xa-card[aria-checked="true"]')).toContainText("5 PM – 6 PM");
    await expect(page.locator(".xa-meta")).toContainText("Free");
    await expect(page.locator("[data-gone]")).toHaveCount(0);

    // and its booking address
    await page.locator('[data-bar="continue"] a.xa-go').click();
    await expect(page).toHaveURL(new RegExp(`/experiences/yoga/${day(5)}/book$`));
    // the booking steps (tests-booking/xp-book.spec.ts walks them): the session named on one line, and for a visitor who
    // is not signed in the first step, Your details, as the page's one heading
    await expect(page.locator(".xp-book h1")).toHaveText("Your details");
    await expect(page.locator(".xp-book")).toHaveAttribute("data-session", "t-yg");
    await expect(page.locator(".xp-book .xpb-sess")).toContainText("Hatha Yoga for Cyclists");
    await expect(page.locator(".xp-book .xpb-sess")).toContainText("5 PM – 6 PM");
    expect(errors).toEqual([]);
  });

  test("a kind's page lists its dates; the fixed Learn to ride page still wins", async ({ page }) => {
    await scene(page);
    const res = await page.goto("/experiences/open-sports-day?lang=en");
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("Open Sports Day");
    // its dates as cards to pick (components/xp/XpPick.tsx), no date picked for the visitor
    await expect(page.locator('.xa-card[data-id="t-jcc"]')).toHaveCount(1);
    await expect(page.locator('.xa-card[aria-checked="true"]')).toHaveCount(0);
    // a kind with no date ahead keeps its page
    expect((await page.goto("/experiences/t100?lang=en"))?.status()).toBe(200);
    await expect(page.locator(".xa-card")).toHaveCount(0);
    await page.goto("/experiences/learn?lang=en");
    await expect(page.locator(".ln-grid h1")).toBeVisible();
    await expect(page.locator(".xp-kind-page")).toHaveCount(0);
  });

  test("an old address goes to the date's own; a dead date says so with the kind's next date; an unknown kind is not found", async ({ page }) => {
    await scene(page);
    await page.goto("/experiences?ev=jcc&session=t-jcc&lang=en");
    await expect(page).toHaveURL(new RegExp(`/experiences/open-sports-day/${day(3)}\\?lang=en$`));
    await expect(page.locator('.xa-card[aria-checked="true"]')).toHaveAttribute("data-id", "t-jcc");
    await page.goto("/experiences?ev=community&session=t-yg");
    await expect(page).toHaveURL(new RegExp(`/experiences/yoga/${day(5)}$`));
    // an address that names nothing listed: the page, as it always answered (since 2026-12-20 the booking app's Home)
    await page.goto("/experiences?ev=community&session=nothing-here");
    await expect(page).toHaveURL(/\/experiences\?ev=community&session=nothing-here$/);
    await expect(page.locator(".xh")).toBeVisible();

    for (const dead of ["2020-01-01", `${day(5)}-2`, "not-a-date"]) {
      const res = await page.goto(`/experiences/yoga/${dead}?lang=en`);
      expect(res?.status(), dead).toBe(200);
      await expect(page.locator("[data-gone]")).toHaveText("This date is no longer open.");
      await expect(page.locator('.xa-card[aria-checked="true"]')).toHaveCount(0);
      await expect(page.locator('.xa-card[data-id="t-yg"]')).toHaveCount(1); // its next date
    }
    // booking a dead date goes back to the date's address, which says so
    await page.goto("/experiences/yoga/2020-01-01/book");
    await expect(page).toHaveURL(/\/experiences\/yoga\/2020-01-01$/);
    await expect(page.locator("[data-gone]")).toBeVisible();

    for (const none of ["/experiences/nothing", "/experiences/jcc", "/experiences/nothing/2030-01-01", "/experiences/nothing/2030-01-01/book"]) {
      expect((await page.goto(none))?.status(), none).toBe(404);
    }
  });

  test("a members' kind is a member's alone: not listed; its own link says its name and asks for the sign-in", async ({ page }) => {
    await scene(page);
    await page.goto("/experiences?view=list&lang=en");
    await expect(page.locator('a.xp-row[data-session="t-fh"]')).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(/Farm House/i);
    // its link shows its headline in a chat (the user, 2026-12-31) and nothing more of it; a person signs in first
    for (const [hidden, name] of [["/experiences/farm-night", "The Farmhouse Night"], [`/experiences/farm-night/${day(6)}`, "The Farmhouse Night"], [`/experiences/farm-night/${day(6)}/book`, "The Farmhouse Night"], ["/experiences/petromin", "Petromin Night"]]) {
      const res = await page.request.get(hidden, { headers: { "user-agent": "WhatsApp/2.24.1.78 A", accept: "*/*" } }), html = await res.text();
      expect(res.status(), hidden).toBe(200);
      expect(html).toContain(`<meta property="og:title" content="${name}">`);
      expect(html).toContain(`https://micromobility.sa/share/headline/${hidden.split("/")[2]}.jpg`);
      expect(html.length).toBeLessThan(3000);
      await page.goto(hidden).catch(() => {}); // the card's script goes on at once
      await expect(page).toHaveURL((u) => u.pathname === "/account" && u.searchParams.get("next") === hidden);
    }
    // a kind everyone may see, with no date just now: the list, under its picture
    await page.goto("/experiences/blood-donation");
    await expect(page).toHaveURL(/\/experiences\?about=blood-donation$/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/share\/headline\/blood-donation\.jpg$/);
    // old addresses of it lead nowhere that names it either
    await page.goto("/experiences?ev=community&session=t-fh");
    await expect(page.locator(".xh")).toBeVisible();
    await expect(page.locator('[data-session="t-fh"], a.xh-x[data-kind="farm"]')).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(/Farm House/i);
  });

  test("a Community member is listed it, at its own address", async ({ page }) => {
    await scene(page, true);
    await page.goto("/experiences?view=list&lang=en");
    const fh = page.locator('.xpl-list a.xp-row[data-session="t-fh"]');
    await expect(fh).toHaveAttribute("href", `/experiences/farm-night/${day(6)}`);
    await expect(fh.locator(".xp-row-name")).toHaveText("Farm House Night");
    await expect(page.locator(".xpl-list a.xp-row")).toHaveCount(13); // the 11 anyone is listed, this one and the Build Up Race
    expect((await page.goto(`/experiences/farm-night/${day(6)}?lang=en`))?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("Farm House Night");
  });

  test("in Arabic: mirrored, Arabic words, Western digits", async ({ page }) => {
    await scene(page);
    await page.goto("/experiences?view=list&lang=ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator(".xpl-top h1")).toHaveText("التجارب");
    const jcc = page.locator('.xpl-list a.xp-row[data-session="t-jcc"]');
    await expect(jcc.locator(".xp-row-end")).toContainText("للدراجة");
    await expect(jcc.locator(".xp-row-end")).toContainText("57.50");
    await expect(page.locator('.xpl-list a.xp-row[data-session="t-yg"] .xp-row-end')).toHaveText("مجاناً");
    expect(await page.locator(".xp-col").innerText()).not.toMatch(/[٠-٩]/);
    // the mark leads on the right, the price ends on the left
    const [mark, end] = await jcc.evaluate((el) => [el.querySelector(".xp-row-mark")!.getBoundingClientRect().left, el.querySelector(".xp-row-end")!.getBoundingClientRect().left]);
    expect(mark).toBeGreaterThan(end);
    expect(await noSideScroll(page)).toBe(true);
    await page.goto(`/experiences/yoga/2020-01-01?lang=ar`);
    await expect(page.locator("[data-gone]")).toHaveText("هذا الموعد لم يعد متاحًا.");
  });
});

test.describe("with the switch off", () => {
  test.use({ storageState: XP_V1 });

  test("Experiences is the page visitors have today, and the new addresses are not found", async ({ page }) => {
    await scene(page);
    await page.goto("/experiences?view=list&lang=en");
    await expect(page.locator(".xp-hero h1")).toBeVisible();
    await expect(page.locator(".xs")).toBeVisible(); // the three-step picker
    await expect(page.locator("a.xp-row")).toHaveCount(0);
    for (const none of ["/experiences/yoga", "/experiences/open-sports-day", `/experiences/yoga/${day(5)}`, `/experiences/yoga/${day(5)}/book`]) {
      expect((await page.goto(none))?.status(), none).toBe(404);
    }
    // an old address still opens the booking steps where it is, as today
    await page.goto("/experiences?ev=jcc&session=t-jcc&lang=en");
    await expect(page).toHaveURL(/\/experiences\?ev=jcc&session=t-jcc&lang=en$/);
    await expect(page.locator(".xq-flow")).toBeVisible();
    expect((await page.goto("/experiences/learn"))?.status()).toBe(200);
  });
});
