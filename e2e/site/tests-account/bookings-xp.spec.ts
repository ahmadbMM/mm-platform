import { expect, test, type Page } from "@playwright/test";
import { XP_V2 } from "../xp-state";

// Bookings under the rebuilt Experiences (the owner's picks of 2026-12-01: XA02-B the next booking whole and the rest as
// rows, XF15 "In 3 days" beside the date, XF09 a finished session's recap with "Book the next one", XQ03 the booth,
// XG17 44 px controls), signed in as the stub's rider on its "xp" scene (stub-account-db.mjs): Sara Khalid with a Saturday
// ride in 2 days, a circuit night in 5 and yoga in 7, a workshop appointment in 3, a locker in 4, a volunteer shift in 8,
// two Saturday rides done and rated (16 and 9 days ago), a circuit night done 12 days ago, and one more Saturday ride
// ahead, in 11 days, that she has not booked. With the switch off (the suite's own start, xp-state.ts) the same rows draw
// the page as visitors have it today. Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const pad = (n: number) => String(n).padStart(2, "0");
/** The day `n` days from today in Riyadh, as the stub counts it. */
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
/** "Sat 12 Dec", as the page writes a short day in English. */
const shortDay = (iso: string) => {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  return `${f({ weekday: "short" })} ${f({ day: "numeric", month: "short" })}`;
};

async function signIn(page: Page, lang = "en") {
  await page.request.post(`${STUB}/__reset`, { data: { scene: "xp" } });
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    { name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base },
    { name: "NEXT_LOCALE", value: lang, url: base },
  ]);
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
}
const grid = (page: Page) => page.locator(".bk-grid");
const rows = (page: Page) => grid(page).locator("> details.xpt-fold");
/** What stands in the list ahead, in order: a whole ticket, a row, or an appointment by its kind's word. */
// the day headings over the bookings ahead (bk9, h3.bk-day) are left out: what is listed, in its order
const kinds = (page: Page) => grid(page).evaluate((g) => [...g.children].filter((c) => !c.matches("h3.bk-day")).map((c) => {
  if (c.matches(".bk-appt")) return (c.querySelector(".bk-appt-k")?.textContent ?? "").trim();
  if (c.matches(".tk-cx-list")) return "cancelled";
  return c.matches("details.xpt-fold") ? "row" : c.matches("article.tk-card") ? "ticket" : c.tagName;
}));
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

/** The site keeps the sessions ahead for a minute: a list read under an earlier spec's sessions is waited out, so the next
 *  date offered is this scene's whatever ran before. */
async function dated(page: Page) {
  test.setTimeout(180_000);
  await expect.poll(async () => { await page.reload(); return page.locator(".bk-past > li").nth(0).locator("a.xpt-recap-go").count(); }, { timeout: 75_000, intervals: [100, 5_000] }).toBe(1);
}

test.describe("with the switch on", () => {
  test.use({ storageState: XP_V2 });

  test("three bookings ahead: the soonest a whole ticket, the two later ones rows, the appointments in their places", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await signIn(page);
    await page.goto("/bookings");
    await expect(page.locator("h1")).toHaveText("Bookings");
    // soonest first, as ever: the Saturday ride (2 days) whole, the workshop (3), the locker (4), then the circuit night
    // (5) and yoga (7) as rows, the volunteer shift (8), the cancelled booking
    expect(await kinds(page)).toEqual(["ticket", "Workshop", "Your lockers", "row", "row", "Volunteering", "cancelled"]);
    await expect(grid(page).locator("> article.tk-card")).toHaveCount(1);
    await expect(rows(page)).toHaveCount(2);

    // a row: the day as a tile, the name, the time, how the booking stands as a word, how far off it is
    const night = rows(page).nth(0), yoga = rows(page).nth(1);
    await expect(night.locator("summary .xpt-row-name")).toHaveText("Open Sports Day");
    await expect(night.locator("summary .xpt-row-time")).toHaveText("8 PM – 10 PM");
    await expect(night.locator("summary .xp-status")).toHaveText("Booked");
    await expect(night.locator("summary time.xpt-tile")).toHaveAttribute("datetime", day(5));
    await expect(night.locator("summary time.xpt-tile .xpt-tile-dn")).toHaveText(String(Number(day(5).slice(8))));
    await expect(yoga.locator("summary .xpt-row-time")).toHaveText("5 PM – 6 PM");
    await expect(yoga.locator("summary .xp-status")).toHaveText("Booked");
    // never a number of people or a place in a line on a row
    await expect(night.locator("summary")).not.toContainText(/#|\bgoing\b|spots?/i);

    // XF15: the day words on each row; the ticket itself says Today and Tomorrow only, as the booking app's (2026-12-20)
    await expect(grid(page).locator("> article.tk-card .tk-when-d .tk-dw")).toHaveCount(0);
    await expect(night.locator("summary .xpt-soon")).toHaveText("In 5 days");
    await expect(yoga.locator("summary .xpt-soon")).toHaveText("In 7 days");

    // a row is at least 44 px tall, and nothing runs off the side
    for (const r of [night, yoga]) expect((await r.locator("summary").boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await noSideScroll(page)).toBe(true);
    expect(errors).toEqual([]);
  });

  test("a row opens its whole ticket in place, by tap and by keyboard", async ({ page }) => {
    await signIn(page);
    await page.goto("/bookings");
    const night = rows(page).nth(0), yoga = rows(page).nth(1);
    const ticket = night.locator("article.tk-card");
    await expect(ticket).toBeHidden();
    await night.locator("summary").click();
    // in place: the same list, no pop-up, the ticket under its row with its code and its own buttons
    await expect(ticket).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(ticket.locator(".tk-num")).toContainText("#11");
    await expect(ticket.locator(".tk-when-d .tk-dw")).toHaveCount(0);
    await expect(ticket.getByRole("button", { name: "More" })).toBeVisible(); // Cancel is in its pop-up (bk9)
    const row = (await night.locator("summary").boundingBox())!, card = (await ticket.boundingBox())!;
    expect(card.y).toBeGreaterThanOrEqual(row.y + row.height);
    expect(await kinds(page)).toEqual(["ticket", "Workshop", "Your lockers", "row", "row", "Volunteering", "cancelled"]);
    // the other row stays shut; the row closes again
    await expect(yoga.locator("article.tk-card")).toBeHidden();
    await night.locator("summary").click();
    await expect(ticket).toBeHidden();
    // by keyboard: the row takes focus and Enter opens it
    await yoga.locator("summary").focus();
    await expect(yoga.locator("summary")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(yoga.locator("article.tk-card")).toBeVisible();
    await expect(yoga).toHaveAttribute("open", "");
    expect(await noSideScroll(page)).toBe(true);
  });

  test("a ride done and rated says the rider's own count and offers the kind's next date", async ({ page }) => {
    await signIn(page);
    await page.goto("/bookings");
    await dated(page);
    const past = page.locator(".bk-past > li");
    // newest first: the Saturday ride of 9 days ago, the circuit night of 12, the Saturday ride of 16
    await expect(past).toHaveCount(3);
    const sat = past.nth(0);
    await expect(sat).toContainText("Saturday Social Ride");
    await expect(sat.locator(".xpt-recap-n")).toHaveText("Your 2nd Saturday ride");
    // one button, to the next Saturday ride she does not hold: the one in 11 days, not the one in 2 that she has booked
    const book = sat.locator("a.xpt-recap-go");
    await expect(book).toHaveCount(1);
    await expect(book).toHaveText(`Book ${shortDay(day(11))}`);
    await expect(book).toHaveAttribute("href", `/experiences/saturday-ride/${day(11)}`);
    expect((await book.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // the circuit night: her first, with its own button
    await expect(past.nth(1).locator(".xpt-recap-n")).toHaveText("Your 1st Open Sports Day");
    await expect(past.nth(1).locator("a.xpt-recap-go")).toHaveAttribute("href", /^\/experiences\/open-sports-day\/\d{4}-\d{2}-\d{2}$/);
    // the older Saturday ride is a plain row: the recap is on the latest of a kind alone
    await expect(past.nth(2).locator(".xpt-recap")).toHaveCount(0);
    await expect(page.locator(".xpt-recap")).toHaveCount(2);
    // the button leads to that date's own page
    await book.click();
    await expect(page).toHaveURL(new RegExp(`/experiences/saturday-ride/${day(11)}`));
  });

  test("a past ride's Photos, where staff gave its session an album", async ({ page }) => {
    await signIn(page);
    await page.request.post(`${STUB}/__scene`, { data: { albums: { "s-satp2": "https://photos.example/album", "s-old": "http://photos.example/plain" } } });
    await page.goto("/bookings");
    const link = page.locator(".bk-past").getByRole("link", { name: "Photos" });
    await expect(link).toHaveCount(1); // never an address that is not https
    await expect(page.locator(".bk-past > li").nth(0).getByRole("link", { name: "Photos" })).toHaveAttribute("href", "https://photos.example/album");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toHaveAttribute("target", "_blank");
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await noSideScroll(page)).toBe(true);
  });

  test("the booth, and controls at least 44 px tall", async ({ page }) => {
    await signIn(page);
    await page.goto("/bookings");
    // XQ03: the locker's code is shown at the booth
    await expect(page.locator('.bk-appt-qr [aria-label="Show this at the booth"]').first()).toBeAttached();
    await expect(page.locator('.bk-appt-qr [aria-label="Show this at the desk"]')).toHaveCount(0);
    await expect(page.locator(".bk")).not.toContainText(/\bdesk\b|Complimentary/i);
    // XG17: every link and button of the list, the opened rows' tickets among them
    for (const s of await rows(page).locator("summary").all()) await s.click();
    await expect(rows(page).nth(1).locator("article.tk-card")).toBeVisible();
    const small = await page.evaluate(() => [...document.querySelectorAll(".bk-grid :is(a, button, summary), .bk-past :is(a, button)")]
      .map((e) => ({ text: (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 40), h: Math.round(e.getBoundingClientRect().height) }))
      .filter((x) => x.h > 0 && x.h < 44));
    expect(small).toEqual([]);
  });

  test("in Arabic: mirrored, the right plural for each number, Western digits", async ({ page }) => {
    await signIn(page, "ar");
    await page.goto("/bookings?lang=ar");
    await dated(page);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect(await kinds(page)).toEqual(["ticket", "الورشة", "خزائنك", "row", "row", "التطوع", "cancelled"]);
    // two days is its own word, 3 to 10 take the plural
    await expect(grid(page).locator("> article.tk-card .tk-when-d .tk-dw")).toHaveCount(0);
    await expect(rows(page).nth(0).locator("summary .xpt-soon")).toHaveText("بعد 5 أيام");
    await expect(rows(page).nth(1).locator("summary .xpt-soon")).toHaveText("بعد 7 أيام");
    await expect(rows(page).nth(0).locator("summary .xp-status")).toHaveText("محجوز");
    // mirrored: the day's tile leads from the right, the arrow ends on the left
    const r = rows(page).nth(0).locator("summary");
    const tile = (await r.locator("time.xpt-tile").boundingBox())!, name = (await r.locator(".xpt-row-name").boundingBox())!, chev = (await r.locator(".xpt-chev").boundingBox())!;
    expect(tile.x).toBeGreaterThan(name.x);
    expect(chev.x).toBeLessThan(name.x);
    // the recap, and the booth
    const sat = page.locator(".bk-past > li").nth(0);
    await expect(sat.locator(".xpt-recap-n")).toHaveText("جولتك الثانية في جولات السبت");
    await expect(sat.locator("a.xpt-recap-go")).toHaveText(/^حجز /);
    await expect(sat.locator("a.xpt-recap-go")).toHaveAttribute("href", `/experiences/saturday-ride/${day(11)}`);
    await expect(page.locator('.bk-appt-qr [aria-label="يُرجى إظهار هذا عند الكشك"]').first()).toBeAttached();
    // no Arabic-Indic digits anywhere in the list or the past rides
    expect(await page.locator(".bk").evaluate((b) => /[٠-٩۰-۹]/.test(b.textContent ?? ""))).toBe(false);
    await rows(page).nth(0).locator("summary").click();
    await expect(rows(page).nth(0).locator("article.tk-card")).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
  });
});

test.describe("with the switch off", () => {
  test("the next ticket whole and later ones as rows (bk9, the owner's Q1), no day word past tomorrow, no recap, the desk's words", async ({ page }) => {
    await signIn(page);
    await page.goto("/bookings");
    await expect(page.locator("h1")).toHaveText("Bookings");
    expect(await kinds(page)).toEqual(["ticket", "Workshop", "Your lockers", "row", "row", "Volunteering", "cancelled"]);
    await expect(page.locator(".xpt-soon, .xpt-recap, .xpt-on")).toHaveCount(0);
    await expect(grid(page).locator("> article.tk-card")).toHaveCount(1);
    // the bookings ahead under day headings, each keeping its date
    await expect(grid(page).locator("> h3.bk-day").first()).toBeVisible();
    await expect(page.locator(".tk-dw")).toHaveCount(0); // none of the three is today or tomorrow
    await expect(page.locator(".bk")).not.toContainText(/In \d+ days/);
    await expect(page.locator(".bk-past > li")).toHaveCount(3);
    await expect(page.locator(".bk-past")).not.toContainText(/Your \d|Book /);
    await expect(page.locator('.bk-appt-qr [aria-label="Show this at the desk"]').first()).toBeAttached();
  });
});
