import { expect, test, type Page, type Route } from "@playwright/test";
import { XP_V2 } from "../xp-state";

// A kind's page of the rebuilt Experiences, and the same page with one date picked (the owner's picks of 2026-12-01:
// XB03-B, XF01, XF04, XF14, XG04, XG19; drawn since 2026-12-20 as the booking app draws a kind, the owner's E-B: the
// kind's card, a short block of facts, the rest folded, then the app's step one with the dates as cards to pick and its
// Continue bar; apps/web/src/components/xp/XpKind*.tsx, XpPick.tsx), walked in a real browser against the stub database (stub-booking-db.mjs: a circuit night in 3 days, a
// members' Saturday Social Ride in 2, a men-only pool session in 4, yoga in 5, a Farm House Night in 6; one rider, Sara
// Khalid, a Community member). On a phone and on a computer, in English and in Arabic. Nothing real is read or written;
// the one thing asked of the outside world is the free forecast the server may read for the circuit night, which no
// test here depends on.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8796}`;
const pad = (n: number) => String(n).padStart(2, "0");
/** The day `n` days from today in Riyadh, as the stub counts it. */
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function scene(page: Page, signedIn = false) {
  await page.request.post(`${STUB}/__reset`);
  const base = test.info().project.use.baseURL as string;
  if (signedIn) await page.context().addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }]);
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com/, (r) => r.abort());
  // the pop-ups the layout asks of a signed-in rider, answered as already done
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn, need: false, two: true }));
  await page.route("**/api/account/sport", (r) => json(r, { signedIn, need: false }));
  await page.route("**/api/account/birthday", (r) => json(r, { signedIn, on: false }));
  for (const p of ["pending-waiver", "pending-share", "pending-race-reg", "pending-club", "pending-rating"]) await page.route(`**/api/account/${p}*`, (r) => json(r, { signedIn, pending: null }));
}
const phone = () => test.info().project.name === "phone";
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
/** The facts as the page lists them: each row's name, label and value, in order. */
const facts = (page: Page, list = ".xa-facts") => page.locator(`${list} .xpk-fact`).evaluateAll((els) => els.map((e) => [e.getAttribute("data-fact"), e.querySelector("dt")!.textContent, e.querySelector("dd")!.textContent!.replace(/\s+/g, " ").trim()]));
/** The schema.org Event blocks on the page. */
const eventData = (page: Page) => page.locator('script[type="application/ld+json"]').evaluateAll((els) => els.map((e) => JSON.parse(e.textContent || "{}") as Record<string, unknown>).filter((d) => d["@type"] === "Event"));
/** Nothing in the kind's page is fixed to the screen (the Continue bar floats by sticking inside the page, never fixed). */
const fixedParts = (page: Page) => page.locator(".xpk, .xpk *").evaluateAll((els) => els.filter((e) => getComputedStyle(e).position === "fixed").map((e) => e.className));
/** No digit beside a word for places or people. */
const COUNT = /\d+\s*(?:spots?|places?|seats?|riders?|people|going|left)\b/i;

test.use({ storageState: XP_V2 });

test("a date's own page: the kind's card, short facts, its card picked with Continue, a share preview and Event data", async ({ page }) => {
  const errors: string[] = [], asked: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => asked.push(r.url()));
  await scene(page);
  const addr = `/experiences/open-sports-day/${day(3)}`;
  const Y = day(3).slice(0, 4) === day(0).slice(0, 4) ? "" : ` ${day(3).slice(0, 4)}`; // the year is said only when it is not this one
  const res = await page.goto(`${addr}?lang=en`);
  expect(res?.status()).toBe(200);

  // its own title, its line of facts, its picture, and its own address as the one search engines keep
  await expect(page).toHaveTitle(new RegExp(`^Open Sports Day · \\w{3} \\d{1,2} \\w{3,4}${Y} · MicroMobility$`));
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "8 PM – 10 PM · Jeddah Corniche Circuit · from SAR 57.50 per bike");
  // a shared link's card: the name and the day without the company's name (that is og:site_name), a line of facts that fits it, the page's other languages
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", new RegExp(`^Open Sports Day · \\w{3} \\d{1,2} \\w{3,4}${Y}$`));
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", "8 PM – 10 PM · Jeddah Corniche Circuit · from SAR 57.50 per bike");
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "MicroMobility");
  await expect(page.locator('meta[property="og:locale:alternate"][content="ar_SA"]')).toHaveCount(1);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/share\/headline\/open-sports-day\.jpg$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${addr}\\?lang=en$`));
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  const pic = await page.request.get("/share/xp/open-sports-day.jpg");
  expect(pic.status()).toBe(200);
  expect(pic.headers()["content-type"]).toContain("image/jpeg");
  expect((await pic.body()).length).toBeLessThan(300_000);

  // the title on the kind's card, then the short facts as labelled rows, in order; an empty fact has no row
  await expect(page.locator("h1.xpk-title")).toHaveText("Open Sports Day");
  await expect(page.locator(".xa-hero")).toContainText("Jeddah Corniche Circuit");
  const rows = await facts(page);
  expect(rows.map((r) => r[0])).toEqual(["collect", "howLong", "price", "who", "pay"]);
  expect(rows.map((r) => r[1])).toEqual(["Bike collection", "How long", "Price", "Who", "Pay"]);
  expect(rows[0][2]).toBe("7:15 PM");
  expect(rows[1][2]).toBe("2 h");
  expect(rows[2][2]).toMatch(/^from .*57\.50 per bike$/);
  expect(rows[3][2]).toBe("Everyone");
  expect(rows[4][2]).toBe("At the booth, on arrival");
  // the rest behind one disclosure, folded until asked for
  const more = page.locator("details.xa-more").first(); // each question folds inside it
  await expect(more.locator("summary").first()).toHaveText("Meeting point · Route · About");
  await expect(page.locator(".xpk-route")).toBeHidden();
  await more.locator("summary").first().click();
  expect(await facts(page, ".xa-more .xpk-facts.more")).toEqual([["included", "Included", "Helmet"]]);
  expect(await facts(page, ".xa-more .xpk-facts.terms")).toEqual([["cancel", "Cancel", "Free, any time before the start"]]);
  await expect(page.locator(".xpk-route")).toContainText("6.17 km a lap");
  await expect(page.locator(".xpk-about")).toContainText("An evening on the circuit.");

  // step one, as the app draws it: its progress, its heading, the line every date shares, the dates as cards to pick
  const step = page.locator(".xa-step");
  await expect(step.locator(".xa-prog")).toHaveAttribute("aria-label", "Step 1 of 4");
  await expect(step.locator(".xa-prog ol li")).toHaveText(["Ride", "Your details", "Riders", "Confirm"]);
  await expect(step.locator("h2")).toHaveText("Your ride");
  await expect(step.locator(".xa-meta")).toHaveText(/^Collect bikes from 7:15 PM · from .*57\.50 per bike$/);
  const card = step.locator('.xa-card[data-id="t-jcc"]');
  await expect(card).toHaveAttribute("role", "radio");
  await expect(card).toHaveAttribute("aria-checked", "true"); // the address' own date, picked as the page opens
  await expect(card).toContainText("8 PM – 10 PM");
  expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(step.locator(".xa-dt-d").first()).toHaveText(/^\w{3}\s*\d{1,2}\s*\w{3,4}$/); // the date as a tile on its row
  // no Book a row: the Continue bar names the date picked and goes on to its booking
  await expect(page.locator(".xpk a.xpk-book")).toHaveCount(0);
  const bar = page.locator('[data-bar="continue"]');
  await expect(bar).toContainText("8 PM – 10 PM");
  const book = bar.locator("a.xa-go");
  await expect(book).toHaveText("Continue");
  await expect(book).toHaveAttribute("href", `${addr}/book`);
  // its Details: a pop-up in the middle of the screen with that date's facts
  await step.locator('.xa-wrap[data-session="t-jcc"] .xa-i').click();
  const dlg = page.locator("dialog.xa-dlg");
  await expect(dlg).toBeVisible();
  await expect(dlg.locator("h2")).toHaveText("Open Sports Day");
  await expect(dlg.locator('[data-row="collect"] dd')).toHaveText("7:15 PM");
  const [db, vw, vh] = [(await dlg.boundingBox())!, page.viewportSize()!.width, page.viewportSize()!.height];
  expect(Math.abs(db.x + db.width / 2 - vw / 2)).toBeLessThan(4);
  expect(Math.abs(db.y + db.height / 2 - vh / 2)).toBeLessThan(4);
  await dlg.getByRole("button", { name: "Close" }).last().click();
  await expect(dlg).toBeHidden();

  // the meeting point: the site's own drawn map card, and Directions to the pin; no map service is asked for anything
  const meet = page.locator(".xpk-meet");
  await expect(meet.locator(".xpk-map svg")).toHaveCount(2);
  await expect(meet.locator(".xpk-meet-name")).toHaveText("Jeddah Corniche Circuit");
  await expect(meet.locator("a.xpk-dir")).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=21.624565%2C39.106812");
  await expect(meet.locator("dialog.xpk-dlg a").first()).toHaveAttribute("href", "https://maps.apple.com/?daddr=21.624565%2C39.106812&dirflg=d");
  await expect(page.locator(".xpk iframe")).toHaveCount(0);
  expect(asked.filter((u) => new URL(u).hostname !== "localhost" && /google|gstatic|openstreetmap|mapbox|maptiler|tile\./i.test(u))).toEqual([]);

  // Event data for this public date: Riyadh's times, the place and its pin, the price, in stock; never a number of places
  const data = await eventData(page);
  expect(data).toHaveLength(1);
  expect(data[0]).toMatchObject({
    name: "Open Sports Day", startDate: `${day(3)}T20:00:00+03:00`, endDate: `${day(3)}T22:00:00+03:00`, eventStatus: "https://schema.org/EventScheduled",
    location: { "@type": "Place", name: "Jeddah Corniche Circuit", address: { addressLocality: "Jeddah", addressCountry: "SA" }, geo: { latitude: 21.624565, longitude: 39.106812 } },
    offers: { price: 57.5, priceCurrency: "SAR", availability: "https://schema.org/InStock" },
    organizer: { "@type": "Organization" },
  });
  expect(String((data[0].offers as { url: string }).url)).toContain(addr);
  // its picture in the three shapes search engines ask for, each a file of this site
  const shapes = (data[0].image as string[]).map((u) => new URL(u).pathname);
  expect(shapes).toEqual(["", "-4x3", "-1x1"].map((s) => `/share/xp/open-sports-day${s}.jpg`));
  for (const p of shapes) expect((await page.request.get(p)).status(), p).toBe(200);
  expect(JSON.stringify(data[0])).not.toMatch(/capacity|remaining|attendee/i);
  expect(await page.locator(".xpk").innerText()).not.toMatch(COUNT);

  // nothing is fixed to the screen, and the page never scrolls sideways
  expect(await fixedParts(page)).toEqual([]);
  expect(await noSideScroll(page)).toBe(true);

  // one centred column at every width, the cards under the facts, and Continue on the first screen (it floats at the foot)
  const [factsBox, cardBox] = [(await page.locator(".xa-facts").boundingBox())!, (await card.boundingBox())!];
  expect(cardBox.y).toBeGreaterThanOrEqual(factsBox.y + factsBox.height);
  expect((await page.locator(".xpk").boundingBox())!.width).toBeLessThanOrEqual(680);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(book).toBeInViewport();
  expect(await bar.evaluate((e) => getComputedStyle(e).position)).toBe("sticky");

  // Continue goes to the date's booking address
  await book.click();
  await expect(page).toHaveURL(new RegExp(`${addr}/book$`));
  expect(errors).toEqual([]);
});

test("a kind's own page: no date picked, the next date's facts, its calendar, and the way back", async ({ page }) => {
  await scene(page);
  await page.goto("/experiences/yoga?lang=en");
  await expect(page).toHaveTitle("Hatha yoga for cyclists, all levels · MicroMobility");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /5 PM – 6 PM · .* · Free$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/experiences\/yoga\?lang=en$/);
  await expect(page.locator("h1.xpk-title")).toHaveText("Hatha Yoga for Cyclists");
  // never a date picked for the visitor: no card ticked, and Continue waits for one
  await expect(page.locator('.xa-card[aria-checked="true"]')).toHaveCount(0);
  await expect(page.locator('[data-bar="continue"] button.xa-go')).toBeDisabled();
  const rows = await facts(page);
  expect(rows.map((r) => r[0])).toEqual(["howLong", "price", "who", "host"]);
  expect(rows[0][2]).toBe("1 h");
  expect(rows[1][2]).toBe("Free");
  expect(rows[3]).toEqual(["host", "Host", "Jassim Alsaady"]);
  await page.locator("details.xa-more summary").first().click();
  expect(await facts(page, ".xa-more .xpk-facts.more")).toEqual([["bring", "Bring", "Your yoga mat, and wear comfortable clothing"]]);
  // a free session says its cancel rule and has no pay row; and no Event data on a kind's own address
  expect((await facts(page, ".xa-more .xpk-facts.terms")).map((r) => r[0])).toEqual(["cancel"]);
  // a session without bikes: "Session" and "Choose your session"'s words, never the ride's
  await expect(page.locator(".xa-step .xa-prog ol li").first()).toHaveText("Session");
  await expect(page.locator(".xa-step h2")).toHaveText("Your session");
  expect(await eventData(page)).toEqual([]);
  // a session without bikes says no cycling word in the page's own words (its name and staff's About text are theirs)
  const text = (await page.locator(".xpk").evaluate((e) => { const c = e.cloneNode(true) as HTMLElement; c.querySelector(".xpk-about")?.remove(); return c.textContent || ""; })).replace(/Hatha Yoga for Cyclists/g, " ");
  expect(text).not.toMatch(/\b(?:rid(?:e|ers?|ing)|bikes?|cycl\w+)\b/i);
  // its one date as a card: picked, Continue goes to that date's booking address
  const row = page.locator(".xa-card");
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(row).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('[data-bar="continue"] a.xa-go')).toHaveAttribute("href", `/experiences/yoga/${day(5)}/book`);
  // the kind's calendar to follow: a feed of its dates open to everyone
  const cal = page.locator("a.xpk-cal");
  await expect(cal).toHaveText("Follow in my calendar");
  await expect(cal).toHaveAttribute("href", "/api/xp/cal/yoga");
  const feed = await page.request.get("/api/xp/cal/yoga");
  expect(feed.status()).toBe(200);
  expect(feed.headers()["content-type"]).toContain("text/calendar");
  const ics = (await feed.text()).replace(/\r\n /g, "");
  expect(ics).toContain("UID:t-yg@micromobility.sa");
  expect(ics).toContain(`DTSTART;TZID=Asia/Riyadh:${day(5).replace(/-/g, "")}T170000`);
  expect(ics).toContain(`/experiences/yoga/${day(5)}`);
  // a members' kind has no calendar, and a members' date is in nobody's
  expect((await page.request.get("/api/xp/cal/farm-night")).status()).toBe(404);
  const sat = await page.request.get("/api/xp/cal/saturday-ride");
  expect(sat.status()).toBe(200);
  expect(await sat.text()).not.toContain("BEGIN:VEVENT");
  // the way back to every experience, at the top as the app's Back
  await page.locator("a.xpk-back").click();
  await expect(page).toHaveURL(/\/experiences$/);
});

test("a date that is gone says so above the title and lists what is next", async ({ page }) => {
  await scene(page);
  const res = await page.goto("/experiences/open-sports-day/2020-01-01?lang=en");
  expect(res?.status()).toBe(200);
  const gone = page.locator("[data-gone]");
  await expect(gone).toHaveText("This date is no longer open.");
  expect((await gone.boundingBox())!.y).toBeLessThan((await page.locator("h1.xpk-title").boundingBox())!.y);
  await expect(page.locator("h1.xpk-title")).toHaveText("Open Sports Day");
  // no date is picked; the kind's next date is a card that goes on to its booking
  await expect(page.locator('.xa-card[aria-checked="true"]')).toHaveCount(0);
  await page.locator('.xa-card[data-id="t-jcc"]').click();
  await expect(page.locator('[data-bar="continue"] a.xa-go')).toHaveAttribute("href", `/experiences/open-sports-day/${day(3)}/book`);
  // never in search engines under the dead address, and no Event data
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/experiences\/open-sports-day\?lang=en$/);
  expect(await eventData(page)).toEqual([]);
});

test("a members' date for a signed-out visitor: the Members mark and Join the Community, no Book; a member goes on to book it", async ({ page }) => {
  await scene(page);
  const addr = `/experiences/saturday-ride/${day(2)}`;
  await page.goto(`${addr}?lang=en`);
  await expect(page.locator("h1.xpk-title")).toHaveText("Saturday Social Ride");
  const row = page.locator('.xa-card[data-id="t-sat"]');
  await expect(row.locator(".xa-tag.members")).toHaveText("Community members");
  expect(await row.locator(".xa-tag.members").evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(12);
  // the tick stands on the card's drawing and the (i) under it beside the time, neither on the other (2026-12-30: a ring in a ring)
  const [tick, info] = [(await row.locator(".xa-tick").boundingBox())!, (await page.locator('.xa-wrap[data-session="t-sat"] .xa-i svg').boundingBox())!];
  expect(tick.y + tick.height).toBeLessThan(info.y);
  // the date's own address picks it, and the bar says Join the Community, on the first tap (XG19)
  await expect(row).toHaveAttribute("aria-checked", "true");
  const join = page.locator('[data-bar="continue"] a.xa-go');
  await expect(join).toHaveText("Join the Community");
  await expect(join).toHaveAttribute("href", "/community/registration");
  // no Book anywhere on the page
  await expect(page.locator(".xpk a.xpk-book")).toHaveCount(0);
  await expect(page.locator(".xpk").getByRole("link", { name: "Book", exact: true })).toHaveCount(0);
  expect((await facts(page)).find((r) => r[0] === "who")?.[2]).toBe("Community members");
  // a members' date carries no Event data and stays out of search engines
  expect(await eventData(page)).toEqual([]);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  // a members' kind asks for the sign-in (lib/xp/share-card.ts)
  await page.goto(`/experiences/farm-night/${day(6)}`).catch(() => {});
  await expect(page).toHaveURL(/\/account\?next=/);
  await expect(page.locator("body")).not.toContainText(/Farm House/i);

  // signed in as a Community member: the same date has its Book
  await scene(page, true);
  await page.goto(`${addr}?lang=en`);
  await expect(page.locator('.xa-card[data-id="t-sat"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('[data-bar="continue"] a.xa-go')).toHaveText("Continue");
  await expect(page.locator('[data-bar="continue"] a.xa-go')).toHaveAttribute("href", `${addr}/book`);
  expect(await eventData(page)).toEqual([]);
  // and the members' kind has its page, drawn by the same parts
  expect((await page.goto(`/experiences/farm-night/${day(6)}?lang=en`))?.status()).toBe(200);
  await expect(page.locator("h1.xpk-title")).toHaveText("Farm House Night");
  await expect(page.locator("a.xpk-cal")).toHaveCount(0);
  expect(await eventData(page)).toEqual([]);
});

test("in Arabic: mirrored, Arabic words, Western digits and Gregorian dates", async ({ page }) => {
  await scene(page);
  await page.goto(`/experiences/open-sports-day/${day(3)}?lang=ar`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("h1.xpk-title")).toHaveText("يوم الرياضة المفتوح");
  const rows = await facts(page);
  expect(rows.map((r) => r[1])).toEqual(["استلام الدراجات", "المدة", "السعر", "لمن", "الدفع"]);
  expect(rows[1][2]).toBe("ساعتان");
  expect(rows[2][2]).toContain("57.50");
  expect(rows[2][2]).toContain("للدراجة");
  expect(rows[3][2]).toBe("الجميع");
  await expect(page.locator(".xa-hero")).toContainText("حلبة كورنيش جدة");
  const card = page.locator(".xa-step");
  await expect(card.locator(".xa-prog ol li")).toHaveText(["الجولة", "بياناتك", "المشاركون", "التأكيد"]);
  await expect(card.locator("h2")).toHaveText("جولتك");
  await expect(card.locator('.xa-card[aria-checked="true"]')).toHaveCount(1);
  await expect(page.locator('[data-bar="continue"] a.xa-go')).toHaveText("متابعة");
  await page.locator("details.xa-more summary").first().click();
  await expect(page.locator(".xpk-meet a.xpk-dir")).toHaveText("الاتجاهات");
  await expect(page.locator("a.xpk-back")).toHaveText("كل التجارب");
  // Western digits and a Gregorian month everywhere on the page
  const text = await page.locator(".xpk").innerText();
  expect(text).not.toMatch(/[٠-٩]/);
  expect(text).toMatch(/يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر/);
  expect(text).not.toMatch(/\b(?:When|Where|Price|Book|Directions|Included|Route|Cancel|Pay)\b/);
  // mirrored: a fact's label is to the right of its value, a card's tick at its left end, Continue at the bar's left
  const [label, value] = await page.locator('.xpk-fact[data-fact="price"]').evaluate((e) => [e.querySelector("dt")!.getBoundingClientRect().left, e.querySelector("dd")!.getBoundingClientRect().left]);
  expect(label).toBeGreaterThan(value);
  const [time, tick] = await card.locator(".xa-card").first().evaluate((e) => [e.querySelector(".xa-card-time")!.getBoundingClientRect().left, e.querySelector(".xa-tick")!.getBoundingClientRect().left]);
  expect(time).toBeGreaterThan(tick);
  const [sum, go] = await page.locator('[data-bar="continue"]').evaluate((e) => [e.querySelector(".xa-bar-sum")!.getBoundingClientRect().left, e.querySelector(".xa-go")!.getBoundingClientRect().left]);
  expect(sum).toBeGreaterThan(go);
  await expect(page).toHaveTitle(/^يوم الرياضة المفتوح · .* · مايكروموبيليتي$/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/share\/headline\/open-sports-day-ar\.jpg$/);
  expect(await fixedParts(page)).toEqual([]);
  expect(await noSideScroll(page)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('[data-bar="continue"] a.xa-go')).toBeInViewport();
});
