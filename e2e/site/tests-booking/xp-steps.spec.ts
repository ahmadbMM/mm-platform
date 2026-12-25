import { expect, test, type Page, type Route } from "@playwright/test";
import { XP_V2 } from "../xp-state";

// The booking steps' enhancements of 2026-12-25 against the stub database (stub-booking-db.mjs), with saved riders off as
// visitors have them: the riders of the last circuit booking filled in and a lone rider on the last step, a party's rows
// folded to a line each, the names of past bookings to tap, the bikes compared in one pop-up, the other bikes a waiting rider
// would take, and the pass of a booking for today. Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8796}`;
const pad = (n: number) => String(n).padStart(2, "0");
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const JCC = (n = 3) => `/experiences/open-sports-day/${day(n)}/book?lang=en`;
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
async function scene(page: Page, s: object = {}) {
  await page.request.post(`${STUB}/__reset`);
  await page.request.post(`${STUB}/__scene`, { data: { ridersOff: true, ...s } });
  await page.context().addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: test.info().project.use.baseURL as string }]);
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn: true, need: false, two: true }));
  await page.route("**/api/account/sport", (r) => json(r, { signedIn: true, need: false }));
  await page.route("**/api/account/birthday", (r) => json(r, { signedIn: true, on: false }));
  for (const p of ["pending-waiver", "pending-share", "pending-race-reg", "pending-club", "pending-rating"]) await page.route(`**/api/account/${p}*`, (r) => json(r, { signedIn: true, pending: null }));
  await page.route("**/api/google-wallet**", (r) => json(r, { ok: false }, 501));
}
type Stub = { bookings: Record<string, unknown>[]; writes: { fn: string; a: Record<string, unknown> }[] };
const state = async (page: Page) => (await (await page.request.get(`${STUB}/__state`)).json()) as Stub;
const row = (n: number, name: string, height: number, type: string) => ({ id: `p${n}`, session_id: "t-old", session_date: day(-10), customer_id: "c-test", name, height, type_preference: type, status: "done", queue_num: n, price: 57.5, paid: true });
const OLD = [{ id: "t-old", n: -10 }], SARA = row(1, "Sara Khalid", 168, "Hybrid"), OMAR = row(2, "Omar Khalid", 180, "Mountain"), LINA = row(3, "Lina Khalid", 130, "Kids");
const go = (page: Page) => page.locator(".bk-foot .bk-btn.grow, .bk-foot .bk-btn").last().click();

test.use({ storageState: XP_V2 });

test("a rider whose last circuit booking was theirs alone opens on the last step, filled in", async ({ page }) => {
  await scene(page, { extra: OLD, bookings: [SARA] });
  await page.goto(JCC());
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await expect(page.locator(".bk-rv-rider")).toHaveCount(1);
  await expect(page.locator(".bk-rv-rider")).toContainText("Sara Khalid");
  await expect(page.locator(".bk-rv-rider")).toContainText("Hybrid");
  await expect(page.locator(".xpb-by")).toHaveCount(0);
  // the extras are one row of links, each opened in place
  await expect(page.locator(".xpb-more button")).toHaveText(["Locker", "Add-ons", "Promo code", "Note for the booth"]);
  await page.locator(".xpb-more button[data-more=nt]").click();
  await expect(page.locator("#bk-note-in")).toBeFocused();
  // Change opens their answers, and nothing was written on the way
  await page.locator(".bk-rv-rider").getByRole("button", { name: /Change/ }).click();
  await expect(page.locator("h1")).toHaveText("Rider details");
  expect((await state(page)).writes).toEqual([]);
});

test("the last party is one line a rider, one removed is offered again by name, and it books as shown", async ({ page }) => {
  await scene(page, { extra: OLD, bookings: [SARA, OMAR, LINA] });
  await page.goto(JCC());
  await expect(page.locator("h1")).toHaveText("Rider details");
  await expect(page.locator(".xpb-rl .xpb-rl-n")).toHaveText(["Sara Khalid", "Omar Khalid", "Lina Khalid"]);
  await page.locator(".xpb-rl-x").nth(1).click();
  await expect(page.locator(".xpb-rl .xpb-rl-n")).toHaveText(["Sara Khalid", "Lina Khalid"]);
  await page.getByRole("button", { name: "One adult more" }).click();
  const names = page.locator(".xpb-names button");
  await expect(names).toHaveText(["Omar Khalid"]);
  await names.first().click();
  await expect(page.locator(".xpb-rl .xpb-rl-n")).toHaveText(["Sara Khalid", "Lina Khalid", "Omar Khalid"]);
  await go(page);
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await page.locator("#bk-wv-cb").check();
  await go(page);
  await expect(page.locator("h1")).toHaveText("You’re booked");
  const made = (await state(page)).writes.find((w) => w.fn === "customer_create_booking")!.a.p_entries as Record<string, unknown>[];
  expect(made.map((e) => [e.name, e.type_preference, e.height])).toEqual([["Sara Khalid", "Hybrid", 168], ["Lina Khalid", "Kids", 130], ["Omar Khalid", "Mountain", 180]]);
});

test("the bikes compared in one pop-up, one chosen from it", async ({ page }) => {
  await scene(page);
  await page.goto(JCC());
  await expect(page.locator(".xpb-tl-i")).toHaveCount(1);
  await page.locator(".xpb-tl-i").click();
  const pop = page.getByRole("dialog");
  await expect(pop.locator(".xpb-cmp > li")).toHaveCount(4); // no Kids bike for a tall rider, and never Any
  await expect(pop.locator("[data-ty=Any], [data-ty=Kids]")).toHaveCount(0);
  // every picture is there
  await expect.poll(() => pop.locator("img").evaluateAll((l) => l.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await pop.locator("li[data-ty=Road] button").click();
  await expect(pop).toHaveCount(0);
  await expect(page.locator(".xpb-tile[data-ty=Road]")).toHaveAttribute("aria-checked", "true");
});

test("a rider who waits for a full type names the other full one, saved with the booking; a database without it is never asked", async ({ page }) => {
  await scene(page, { fullTypes: ["Road", "Hybrid"] });
  await page.goto(JCC());
  await page.locator(".xpb-tile[data-ty=Mountain]").click();
  await expect(page.locator("[data-also]")).toHaveCount(0);
  await page.locator(".xpb-tile[data-ty=Road]").click();
  await expect(page.locator("[data-also]")).toHaveCount(1);
  await page.locator("[data-also=Hybrid]").click();
  await go(page);
  await expect(page.locator(".bk-rv-rider")).toContainText("I would also take: Hybrid");
  await page.locator("#bk-wv-cb").check();
  await go(page);
  await expect(page.locator("h1")).toHaveText("Added to the waitlist");
  expect((await state(page)).bookings[0]).toMatchObject({ status: "waitlist", type_preference: "Road", wl_also: { Hybrid: "S" } });

  await scene(page, { fullTypes: ["Road", "Hybrid"], alsoOff: true, extra: OLD, bookings: [row(1, "Sara Khalid", 168, "Own")] });
  await page.goto(JCC());
  await page.locator(".xpb-tile[data-ty=Road]").click();
  await expect(page.locator(".xpb-tile[data-ty=Road]")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("[data-also]")).toHaveCount(0);
});

test("a booking for today opens with its pass: the number and its code first", async ({ page }) => {
  test.skip(new Date(Date.now() + 3 * 3600e3).getUTCHours() >= 21, "the night on the stub starts at 11 PM");
  test.setTimeout(240000);
  await scene(page, { extra: [{ id: "t-now", n: 0, bike_slots: JSON.stringify({ _time: "23:00-23:50", Road: 10, Hybrid: 12, Mountain: 8, Kids: 4 }) }] });
  // the site keeps the list of dates for a minute: until the night above is in it, its page is all there is
  await expect(async () => { await page.goto(JCC(0)); expect(new URL(page.url()).pathname).toMatch(/\/book$/); }).toPass({ timeout: 150000, intervals: [5000] });
  await page.locator(".xpb-tile[data-ty=Hybrid]").click();
  await go(page);
  await page.locator("#bk-wv-cb").check();
  await go(page);
  await expect(page.locator("h1")).toHaveText("You’re booked");
  await expect(page.locator(".xpb-face")).toContainText(/#\d+/);
  await expect(page.locator(".xpb-face .tk-qr")).toBeVisible();
  await expect(page.locator(".xpb-booked .xpb-end a")).toHaveText(["My Bookings", "Book another"]);
  await expect(page.locator(".tk-card")).toHaveCount(0);
});
