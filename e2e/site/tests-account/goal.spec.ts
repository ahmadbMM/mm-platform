import { expect, test, type Page } from "@playwright/test";

// My goal on Stats (components/account/GoalCard.tsx, lib/goal.ts; the owner's pick 65, 2026-12-30) in a real browser, on
// the stub rider: set with the season's end offered first, changed, refused, taken away after a question, reached (its badge
// pops up once, never said to be given by the team), and gone without a word once its day has passed.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const post = (page: Page, path: string, data: unknown) => page.request.post(`${STUB}${path}`, { data: data as object });
const day = (n: number) => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const said = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const SEASON = day(200);

async function signIn(page: Page, goal: unknown = null) {
  await post(page, "/__reset", {});
  await post(page, "/__goal", { goal, season: SEASON });
  const url = test.info().project.use.baseURL as string;
  await page.context().addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url }, { name: "NEXT_LOCALE", value: "en", url }]);
}
const card = (page: Page) => page.locator("#my-goal");
const box = (page: Page) => page.locator("dialog.goal-dlg[open]");

test("a rider sets a goal by the season's end, changes it, and takes it away", async ({ page }) => {
  await signIn(page);
  await page.goto("/account/stats");
  await expect(card(page).locator(".goal-n")).toHaveCount(0);
  await card(page).getByRole("button", { name: "Set a goal" }).click();
  const ends = box(page).locator(".goal-ends button");
  await expect(ends).toHaveCount(4);
  await expect(ends.first()).toHaveText(`End of the season${said(SEASON)}`);
  await box(page).getByRole("button", { name: "Save" }).click();
  await expect(box(page).getByRole("alert")).toHaveText("Choose a number of sessions and an end date.");
  await box(page).getByLabel("Sessions", { exact: true }).fill("8");
  await box(page).getByRole("button", { name: "More sessions" }).click();
  await ends.first().click();
  await expect(ends.first()).toHaveAttribute("aria-pressed", "true");
  await box(page).getByRole("button", { name: "Save" }).click();
  await expect(box(page)).toHaveCount(0);
  await expect(card(page).locator(".goal-n")).toHaveText("0 of 9 Sessions");
  await expect(card(page)).toContainText(`Until ${said(SEASON)}`);
  // another day
  await card(page).getByRole("button", { name: "Change" }).click();
  await ends.nth(1).click();
  const other = (await ends.nth(1).textContent()) ?? "";
  await box(page).getByRole("button", { name: "Save" }).click();
  await expect(card(page)).toContainText(`Until ${other}`);
  await page.reload();
  await expect(card(page).locator(".goal-n")).toHaveText("0 of 9 Sessions");
  await card(page).getByRole("button", { name: "Change" }).click();
  await box(page).getByRole("button", { name: "Remove goal" }).click();
  await expect(box(page).getByRole("heading")).toHaveText("Remove this goal?");
  await box(page).getByRole("button", { name: "Remove goal" }).click();
  await expect(card(page).getByRole("button", { name: "Set a goal" })).toBeVisible();
});

test("a goal is above the sessions done; a request that fails says so and keeps the form", async ({ page }) => {
  await signIn(page, { target: 8, done: 5, starts_on: day(-20), ends_on: day(20), reached: false });
  await page.goto("/account/stats");
  await expect(card(page).locator(".goal-n")).toHaveText("5 of 8 Sessions");
  await card(page).getByRole("button", { name: "Change" }).click();
  await expect(box(page).locator(".goal-ends button[aria-pressed=true]")).toHaveText(said(day(20)));
  const n = box(page).getByLabel("Sessions", { exact: true });
  await n.fill("5");
  await box(page).getByRole("button", { name: "Save" }).click();
  await expect(box(page).getByRole("alert")).toHaveText("Choose a number above the sessions already done.");
  await n.fill("10");
  await page.route("**/api/account/goal", (r) => r.abort());
  await box(page).getByRole("button", { name: "Save" }).click();
  await expect(box(page).getByRole("alert")).toHaveText("No connection. Check your internet and try again.");
  await expect(n).toHaveValue("10");
  await box(page).getByRole("button", { name: "Cancel" }).click();
  await expect(card(page).locator(".goal-n")).toHaveText("5 of 8 Sessions");
});

test("a goal reached gives its badge, and one not reached by its day is gone without a word", async ({ page }) => {
  await signIn(page, { target: 8, done: 8, starts_on: day(-40), ends_on: day(20), reached: true });
  await page.goto("/account/stats");
  const pop = page.locator("dialog.bdg-new[open]");
  await expect(pop.locator(".badge-pop-nm")).toHaveText("Goal reached");
  await expect(pop).not.toContainText("Given by");
  await pop.getByRole("button", { name: "Close" }).click();
  await expect(card(page).locator(".goal-ok")).toHaveText("Goal reached");
  await expect(card(page).getByRole("button", { name: "Set a new goal" })).toBeVisible();
  await post(page, "/__goal", { goal: { target: 8, done: 3, starts_on: day(-40), ends_on: day(-1), reached: false }, season: SEASON });
  await page.reload();
  await expect(card(page).getByRole("button", { name: "Set a goal" })).toBeVisible();
  await expect(card(page).locator(".goal-n")).toHaveCount(0);
  await page.goto("/account"); // Stats alone shows it
  await expect(page.locator("nav.acp")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("a database without the goal: Stats has no goal tile", async ({ page }) => {
  await signIn(page);
  await post(page, "/__fn", { customer_goal: null });
  await page.goto("/account/stats");
  await expect(page.locator(".myr").first()).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("a goal that cannot be read says so with Try again, and one just saved stays", async ({ page }) => {
  await signIn(page, { target: 8, done: 5, starts_on: day(-20), ends_on: day(20), reached: false });
  await page.goto("/account/stats");
  await card(page).getByRole("button", { name: "Change" }).click();
  await box(page).getByLabel("Sessions", { exact: true }).fill("10");
  await post(page, "/__fn", { customer_goal: { __status: 503 } });
  const again = page.waitForResponse((r) => r.request().method() === "GET" && r.url().includes("/account/stats"));
  await box(page).getByRole("button", { name: "Save" }).click();
  await (await again).finished();
  await expect(box(page)).toHaveCount(0);
  await page.waitForTimeout(1000);
  await expect(card(page).locator(".goal-n")).toHaveText("5 of 10 Sessions");
  await page.reload();
  await expect(card(page)).toContainText("Something went wrong on our side. Try again in a minute.");
  await expect(card(page).getByRole("button", { name: "Set a goal" })).toHaveCount(0);
  await post(page, "/__fn", { customer_goal: { ok: true, goal: { target: 10, done: 5, starts_on: day(-20), ends_on: day(20), reached: false }, season_end: SEASON, today: day(0), new_badge: false } });
  await card(page).getByRole("button", { name: "Try again" }).click();
  await expect(card(page).locator(".goal-n")).toHaveText("5 of 10 Sessions");
});

test("the pop-up stays as it was sent until its answer is in", async ({ page }) => {
  await signIn(page, { target: 8, done: 5, starts_on: day(-20), ends_on: day(20), reached: false });
  await page.goto("/account/stats");
  let hits = 0, answer = () => {};
  const held = new Promise<void>((f) => { answer = f; });
  await page.route("**/api/account/goal", async (r) => { hits++; await held; await r.continue(); });
  await card(page).getByRole("button", { name: "Change" }).click();
  const n = box(page).getByLabel("Sessions", { exact: true });
  await n.fill("10");
  await box(page).getByRole("button", { name: "Save" }).click();
  await expect(box(page).getByRole("button", { name: "Save" })).toHaveAttribute("aria-busy", "true");
  await box(page).getByRole("button", { name: "Cancel" }).click({ force: true });
  await page.keyboard.press("Escape");
  await expect(box(page)).toHaveCount(1);
  await box(page).getByRole("button", { name: "More sessions" }).click();
  await expect(n).toHaveValue("10");
  answer();
  await expect(box(page)).toHaveCount(0);
  await expect(card(page).locator(".goal-n")).toHaveText("5 of 10 Sessions");
  expect(hits).toBe(1);
});
