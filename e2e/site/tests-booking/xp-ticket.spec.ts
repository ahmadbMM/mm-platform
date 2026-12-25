import { expect, test, type Page, type Route } from "@playwright/test";
import { XP_V2 } from "../xp-state";

// The rider's ticket and My Bookings since the enhancements of 2026-12-25 against the stub database (stub-booking-db.mjs): a
// place from the waitlist and what staff changed on a ride, told in one pop-up; the waitlist's own answers; one of a party who
// cannot come; a booking brought back; the times to come at; a ticket sent on; another bike asked for; the place before the map.
// {plus: true} is a database with the migrations; the first test is one without them, where My Bookings stands as it did.
// Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8796}`;
const pad = (n: number) => String(n).padStart(2, "0");
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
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
const wrote = async (page: Page, fn: string) => (await state(page)).writes.filter((w) => w.fn === fn).map((w) => w.a);
/** A booking on the circuit night in three days ("t-jcc"), or on `o.session_id`. */
const bk = (o: object = {}) => ({ id: "b-1", session_id: "t-jcc", session_date: day(3), customer_id: "c-test", name: "Sara Khalid", height: 168, type_preference: "Hybrid", status: "waiting", queue_num: 12, price: 57.5, paid: false,
  registered_at: new Date(Date.now() - 4 * 864e5).toISOString(), waiver_at: new Date().toISOString(), waiver_version: "v", ...o });
/** A circuit night now under way (or in `h` hours), from the scene. */
const at = (h: number) => { const d = new Date(Date.now() + 3 * 3600e3 + h * 3600e3); return { id: "t-now", n: Math.round((Date.parse(d.toISOString().slice(0, 10)) - Date.parse(day(0))) / 864e5), hm: `${pad(d.getUTCHours())}:${pad(Math.floor(d.getUTCMinutes() / 15) * 15)}` }; };
const night = (h: number, slots: object = {}) => { const a = at(h), b = at(h + 2); return { id: a.id, n: a.n, bike_slots: JSON.stringify({ _time: `${a.hm}-${b.hm}`, Road: 10, Hybrid: 12, Mountain: 8, ...slots }) }; };
const pop = (page: Page) => page.locator(".nw-dlg[open]");
const card = (page: Page) => page.locator(".tk-card").first();

test.use({ storageState: XP_V2 });

test("a database without the new functions: My Bookings stands as it did, and offers none of it", async ({ page }) => {
  await scene(page, { bookings: [bk(), bk({ id: "b-2", session_id: "t-yg", session_date: day(5), status: "waitlist", queue_num: 0, type_preference: null, price: 0 })] });
  const news = page.waitForResponse(/\/api\/account\/booking-news/);
  await page.goto("/bookings?lang=en");
  await expect(card(page)).toContainText("Sara Khalid");
  expect(await (await news).json()).toMatchObject({ places: [], news: [] });
  await page.waitForTimeout(1500);
  await expect(page.locator(".nw-dlg[open], .tk-wait, .tk-aside")).toHaveCount(0);
  expect((await state(page)).writes).toEqual([]);
});

test("a place from the waitlist is told in a pop-up and answered there", async ({ page }) => {
  await scene(page, { plus: true, bookings: [bk({ promoted_at: new Date().toISOString() })] });
  await page.goto("/bookings?lang=en");
  await expect(pop(page)).toContainText("You have a place");
  await expect(pop(page)).toContainText("Hybrid");
  await pop(page).getByRole("button", { name: "I’m coming" }).click();
  await expect(pop(page)).toHaveCount(0);
  expect(await wrote(page, "customer_wl_told")).toMatchObject([{ p_entry_ids: ["b-1"], p_coming: true }]);
  await page.reload();
  await expect(card(page)).toContainText("Sara Khalid");
  await page.waitForTimeout(1500);
  await expect(pop(page)).toHaveCount(0);
});

test("the cross leaves the place unanswered; Can't come frees it, and only it", async ({ page }) => {
  await scene(page, { plus: true, bookings: [bk({ promoted_at: new Date().toISOString() }), bk({ id: "b-2", name: "Omar Khalid", status: "waitlist", queue_num: 0 })] });
  await page.goto("/bookings?lang=en");
  await expect(pop(page)).toContainText("Sara Khalid");
  await expect(pop(page)).not.toContainText("Omar Khalid");
  await pop(page).getByRole("button", { name: "Close" }).click();
  await expect(pop(page)).toHaveCount(0);
  expect((await state(page)).writes).toEqual([]);
  await page.reload();
  await pop(page).getByRole("button", { name: "Can’t come" }).click();
  await expect(pop(page)).toHaveCount(0);
  const b = (await state(page)).bookings;
  expect(b.map((x) => x.status)).toEqual(["cancelled", "waitlist"]);
  expect(b[0].cancel_reason).toBe("cant_come");
});

test("what staff changed is told once, on Experiences too, and Got it reads it", async ({ page }) => {
  const n = { session_id: "t-jcc", was: { time: "19:00-21:00" }, now: { time: "20:00-22:00" }, off: false, again: false, reason: null, at: new Date().toISOString() };
  await scene(page, { plus: true, bookings: [bk()], news: [n] });
  await page.goto("/experiences?lang=en");
  await expect(pop(page)).toContainText("Your ride has changed");
  await expect(pop(page).locator(".nw-rows > div")).toHaveCount(1);
  await expect(pop(page).locator(".nw-rows")).toContainText("was ");
  await expect(pop(page).getByRole("button", { name: "Show my ticket" })).toBeVisible();
  await pop(page).getByRole("button", { name: "Got it" }).click();
  await expect(pop(page)).toHaveCount(0);
  await expect.poll(async () => (await wrote(page, "customer_session_news_seen")).length).toBe(1);
});

test("a waiting rider says I'm here, and names another bike they would take", async ({ page }) => {
  await scene(page, { plus: true, extra: [night(0)], bookings: [bk({ session_id: "t-now", session_date: day(at(0).n), status: "waitlist", queue_num: 0 })] });
  await page.goto("/bookings?lang=en");
  await page.locator(".tk-wait").getByRole("button", { name: "I’m here" }).click();
  await expect(page.locator(".tk-wait")).toContainText("You’re here");
  expect((await wrote(page, "booking_here"))[0]).toMatchObject({ p_entry_id: "b-1", p_here: true });
});

test("another bike with a place is taken at once; a full one is kept as also", async ({ page }) => {
  await scene(page, { plus: true, fullTypes: ["Hybrid", "Mountain"], bookings: [bk({ status: "waitlist", queue_num: 0 })] });
  await page.goto("/bookings?lang=en");
  const wait = page.locator(".tk-wait");
  await wait.getByRole("button", { name: /^Mountain/ }).click();
  await expect(wait.getByRole("button", { name: /^Mountain/ })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => Object.keys(((await wrote(page, "booking_wl_also"))[0]?.p_also ?? {}) as object)).toEqual(["Mountain"]);
  await wait.getByRole("button", { name: /^Road/ }).click();
  await expect(page.locator(".mg-dlg[open]")).toContainText("Take this bike?");
  await expect(page.locator(".mg-dlg[open]")).toContainText("75");
  await page.locator(".mg-dlg[open]").getByRole("button", { name: "Take it" }).click();
  await expect.poll(async () => (await state(page)).bookings[0]).toMatchObject({ type_preference: "Road", status: "waiting" });
});

test("no place opened, once staff close the waitlist", async ({ page }) => {
  await scene(page, { plus: true, extra: [{ id: "t-shut", n: 1, wl_closed_at: new Date().toISOString() }], bookings: [bk({ session_id: "t-shut", session_date: day(1), status: "waitlist", queue_num: 0 })] });
  await page.goto("/bookings?lang=en");
  await expect(card(page)).toContainText("No place opened");
  await expect(card(page)).not.toContainText("On the waitlist");
  await expect(page.locator(".tk-wait a")).toHaveText(/^Book /);
});

test("one of a party cannot come: only that place is freed", async ({ page }) => {
  await scene(page, { plus: true, extra: [night(2)], bookings: [bk({ session_id: "t-now", session_date: day(at(2).n) }), bk({ id: "b-2", session_id: "t-now", session_date: day(at(2).n), name: "Omar Khalid", queue_num: 13 })] });
  await page.goto("/bookings?lang=en");
  await card(page).getByRole("button", { name: "Can’t come" }).click();
  const box = page.locator("dialog[open]");
  await expect(box).toContainText("Who can’t come?");
  await box.getByText("Omar Khalid").click();
  await box.getByRole("button", { name: /^Free 1 place/ }).click();
  await expect.poll(async () => (await state(page)).bookings.map((b) => b.status)).toEqual(["waiting", "cancelled"]);
});

test("a circuit rider says when they will come", async ({ page }) => {
  await scene(page, { plus: true, extra: [night(1)], bookings: [bk({ session_id: "t-now", session_date: day(at(1).n), coming_at: new Date().toISOString() })] });
  await page.goto("/bookings?lang=en");
  await card(page).locator(".tk-stc-b").click();
  await page.locator("dialog[open] .tk-come button").first().click();
  await expect(card(page).locator(".tk-stc-b")).toContainText("Coming at");
  expect((await wrote(page, "booking_come_time")).length).toBe(1);
});

test("a booking the rider cancelled is brought back; one staff cancelled is not offered", async ({ page }) => {
  const cx = { status: "cancelled", cancelled_at: new Date().toISOString() };
  await scene(page, { bookings: [bk({ ...cx, cancelled_by: "customer" }), bk({ id: "b-2", session_id: "t-yg", session_date: day(5), type_preference: null, price: 0, ...cx, cancelled_by: "staff" })] });
  await page.goto("/bookings?lang=en");
  await expect(page.locator(".tk-cx")).toHaveCount(2);
  await expect(page.locator(".tk-cx-again")).toHaveCount(1);
  await page.locator(".tk-cx-again").click();
  await expect.poll(async () => (await state(page)).bookings[0].status).toBe("waiting");
  await expect(card(page)).toContainText("Sara Khalid");
});

test("another rider's ticket is sent by a link, which can be withdrawn", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); Object.defineProperty(navigator, "clipboard", { value: { writeText: async (x: string) => { (window as unknown as { sent: string }).sent = x; } }, configurable: true }); });
  await scene(page, { plus: true, bookings: [bk(), bk({ id: "b-2", name: "Omar Khalid", queue_num: 13 })] });
  await page.goto("/bookings?lang=en");
  await expect(card(page).getByRole("button", { name: /Send ticket/ })).toHaveCount(1);
  await card(page).getByRole("button", { name: /Send ticket/ }).click();
  await page.locator(".tk-send-dlg[open]").getByRole("button", { name: "Send ticket" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { sent?: string }).sent ?? "")).toMatch(/\/t\/#[0-9a-f]{48}/);
  expect((await wrote(page, "customer_ticket_link"))[0]).toMatchObject({ p_entry_id: "b-2" });
  await page.locator(".tk-send-dlg[open]").getByRole("button", { name: "Withdraw the link" }).click();
  await expect(page.locator(".tk-send-dlg[open]")).toContainText("The link no longer works");
  expect((await wrote(page, "customer_ticket_link_end")).length).toBe(1);
});

test("Directions opens the place staff wrote up, and what to bring is on the ticket", async ({ page }) => {
  await scene(page, { plus: true, bookings: [bk({ session_id: "t-yg", session_date: day(5), type_preference: null, price: 0 })] });
  await page.goto("/bookings?lang=en");
  await expect(card(page).locator(".tk-know")).toContainText("Mat");
  await card(page).getByRole("link", { name: /directions|meeting point/i }).first().click();
  const place = page.locator(".pl-dlg[open]");
  await expect(place).toContainText("Corniche Lawn");
  await expect(place).toContainText("By the blue gate");
  await expect(place.getByRole("link", { name: "Parking" })).toBeVisible();
  await place.getByRole("button", { name: "Close" }).click();
  await expect(place).toHaveCount(0);
});

test("the booked screen asks a circuit rider when they will come, and its calendar reminds them", async ({ page }) => {
  await scene(page, { plus: true, extra: [{ id: "t-old", n: -10 }], bookings: [bk({ id: "p1", session_id: "t-old", session_date: day(-10), status: "done", queue_num: 1, paid: true })] });
  await page.goto(`/experiences/open-sports-day/${day(3)}/book?lang=en`);
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await page.locator("#bk-wv-cb").check();
  await page.locator(".bk-foot .bk-btn.grow, .bk-foot .bk-btn").last().click();
  await expect(page.locator("h1")).toHaveText("You’re booked");
  await expect(page.locator(".xpb-come")).toContainText("When will you come?");
  await page.locator(".xpb-come button").nth(1).click();
  await expect(page.locator(".xpb-come button").nth(1)).toHaveAttribute("aria-pressed", "true");
  expect(decodeURIComponent((await page.locator("a.tk-cal").getAttribute("href"))!)).toContain("TRIGGER:-PT2H");
});

test("320 px and right to left: nothing runs over the screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await scene(page, { plus: true, fullTypes: ["Hybrid", "Mountain"], bookings: [bk({ status: "waitlist", queue_num: 0 }), bk({ id: "b-2", session_id: "t-yg", session_date: day(5), type_preference: null, price: 0, promoted_at: new Date().toISOString() })] });
  await page.goto("/ar/bookings");
  await expect(pop(page)).toBeVisible();
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await over()).toBeLessThanOrEqual(0);
  const box = (await pop(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await pop(page).locator(".tk-dlg-x").click();
  await expect(page.locator(".tk-wait")).toBeVisible();
  expect(await over()).toBeLessThanOrEqual(0);
});
