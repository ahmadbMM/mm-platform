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
  await expect(pop.locator(".xpb-cmp > li")).toHaveCount(5); // never Any
  await expect(pop.locator("[data-ty=Any]")).toHaveCount(0);
  // the Kids bike is there to read, for a child on the booking, with nothing to choose for a tall rider, who has no tile of it
  await expect(pop.locator("li[data-ty=Kids]")).toContainText("Young riders from 5 years old");
  await expect(pop.locator("li[data-ty=Kids] button")).toHaveCount(0);
  await expect(page.locator(".xpb-tile[data-ty=Kids]")).toHaveCount(0);
  // every picture is there
  await expect.poll(() => pop.locator("img").evaluateAll((l) => l.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await pop.locator("li[data-ty=Road] button").click();
  await expect(pop).toHaveCount(0);
  await expect(page.locator(".xpb-tile[data-ty=Road]")).toHaveAttribute("aria-checked", "true");
});

test("a rider who waits for a full type names that one type: nothing asks what else they would take", async ({ page }) => {
  await scene(page, { fullTypes: ["Road", "Hybrid"] });
  await page.goto(JCC());
  await page.locator(".xpb-tile[data-ty=Road]").click();
  await expect(page.locator(".xpb-tile[data-ty=Road]")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("[data-also]")).toHaveCount(0); // gone on 2026-12-29, as from the booking app
  await go(page);
  await expect(page.locator(".bk-rv-rider")).not.toContainText("I would also take");
  await page.locator("#bk-wv-cb").check();
  await go(page);
  await expect(page.locator("h1")).toHaveText("Added to the waitlist");
  const b = (await state(page)).bookings[0];
  expect(b).toMatchObject({ status: "waitlist", type_preference: "Road" });
  expect(b.wl_also ?? null).toBeNull();
});

test("a type that says Waitlist offers the next night that still has it, and the answers go along", async ({ page }) => {
  test.setTimeout(240000);
  // two more nights: the first short of the same type, the second with it
  await scene(page, { fullTypes: ["Road"], fullOn: ["t-jcc", "t-n6"], extra: [{ id: "t-n6", n: 6 }, { id: "t-n7", n: 7 }] });
  const nx = page.locator(".xpb-nx");
  // the site keeps the list of dates for a minute: until both nights are in it, none or the wrong one is offered
  await expect(async () => {
    await page.goto(JCC());
    await expect(page.locator(".xpb-tile[data-ty=Road]")).toContainText("Waitlist");
    await expect(nx).toHaveCount(0); // nothing before a type is picked
    await page.locator(".xpb-tile[data-ty=Road]").click();
    await expect(nx).toHaveText(/^Book \w{3} \d/, { timeout: 2000 });
  }).toPass({ timeout: 150000, intervals: [5000] });
  await page.locator(".xpb-tile[data-ty=Hybrid]").click();
  await expect(nx).toHaveCount(0); // a type with places offers nothing else
  await page.locator(".xpb-tile[data-ty=Road]").click();
  // a party keeps one button under its riders, also when the one who waits is folded to a line
  await page.getByRole("button", { name: "One adult more" }).click();
  await expect(page.locator(".xpb-rl[data-rider='0']")).toContainText("Road");
  await expect(nx).toHaveCount(1);
  await expect(nx).toHaveText(/^Book \w{3} \d/);
  await page.getByRole("button", { name: "One adult fewer" }).click();
  await expect(nx).toHaveCount(1);
  await nx.click();
  await expect(page).toHaveURL(new RegExp(`/experiences/open-sports-day/${day(7)}/book`));
  await expect(page.locator("h1")).toHaveText("Rider details");
  await expect(page.locator(".xpb-tile[data-ty=Road]")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".xpb-tile[data-ty=Road]")).not.toContainText("Waitlist");
  await expect(nx).toHaveCount(0);
  expect((await state(page)).writes).toEqual([]); // nothing was booked on the way
});

test("the link beside the account's own name says Another rider, and asks who", async ({ page }) => {
  await scene(page);
  await page.goto(JCC());
  await page.getByRole("button", { name: "Another rider · Sara Khalid" }).click();
  await expect(page.locator("#bk-name-in-0")).toBeFocused();
  await expect(page.locator("#bk-name-in-0")).toHaveValue("");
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

// a connected friend (2026-12-31): named to tap, or ticked beside the saved riders, and sent by the connection
const PAL = { id: "0b9f6a52-1c55-4a4e-9a41-1f8f3d2b7c10", name: "Omar Khalid", height: 180, type: "Road" };
for (const saved of [false, true]) test(`a friend is ${saved ? "ticked beside the saved riders" : "tapped by name"} and booked by the connection`, async ({ page }) => {
  await scene(page, { friends: [PAL], ridersOff: !saved });
  await page.goto(JCC());
  await expect(page.locator("h1")).toHaveText("Rider details");
  if (saved) {
    const r = page.locator(`[data-rider="${PAL.id}"]`);
    await expect(r).toContainText("Friend · 180 cm · Road");
    await r.locator("input[type=checkbox]").check();
    const you = page.locator('[data-rider="you"]');
    if (await you.locator(".xpb-rd-open").getAttribute("aria-expanded") !== "true") await you.locator(".xpb-rd-open").click();
    await you.getByText("Hybrid", { exact: true }).first().click();
  } else {
    await page.locator("[data-rider] .bk-pill, [id^=bk-type-] .bk-pill").filter({ hasText: "Hybrid" }).first().click();
    await page.getByRole("button", { name: "One adult more" }).click();
    await page.locator(".xpb-names").getByRole("button", { name: "Omar Khalid · Friend" }).click();
    await expect(page.locator(".xpb-rl .xpb-rl-n").last()).toHaveText("Omar Khalid");
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/web-bk-${saved}-${test.info().project.name}.png`, fullPage: true });
  await go(page);
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await page.locator("#bk-wv-cb").check();
  await go(page);
  await expect.poll(async () => (await state(page)).writes.filter((w) => w.fn === "customer_create_booking").length).toBe(1);
  const e = (await state(page)).writes.find((w) => w.fn === "customer_create_booking")!.a.p_entries as { name: string; friend_id?: string }[];
  expect(e.map((x) => x.friend_id ?? null)).toEqual([null, PAL.id]);
});
