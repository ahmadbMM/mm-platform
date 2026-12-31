import { expect, test, type Page } from "@playwright/test";

// My Account's Friends (2026-12-31; the booking app's _pal*): the code, its link kept through the sign-in, the question
// before two accounts connect, the friends and the rides booked for them. Signed in as the stub's one rider
// (stub-account-db.mjs), every friends function answered here. Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const LINK = "0b9f6a52-1c55-4a4e-9a41-1f8f3d2b7c10";
const D = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const scene = (friends: object[], rides: object[] = []) => ({ customer_friends: { ok: true, code: "ABCD2345", friends, rides } });
const OMAR = { id: LINK, name: "Omar Khalid", height: 180, type: "Road" };
async function open(page: Page, fn: object, path = "/account/friends", lang = "en", cookie = true) {
  await page.request.post(`${STUB}/__reset`);
  await page.request.post(`${STUB}/__fn`, { data: fn });
  const url = test.info().project.use.baseURL as string;
  await page.context().addCookies([...(cookie ? [{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url }] : []), { name: "NEXT_LOCALE", value: lang, url }]);
  await page.goto(path);
}
const pane = (page: Page) => page.locator(".acm-pane"), pop = (page: Page) => page.locator("dialog[open]");

test("a friend's link asks by first name, then connects; the friend is on the list", async ({ page }) => {
  await open(page, { ...scene([]), customer_friend_peek: { ok: true, first: "Omar" }, customer_friend_connect: { ok: true, first: "Omar" } }, "/account?friend=wxyz6789");
  await expect(page).toHaveURL(/\/account\/friends$/);
  await expect(pop(page)).toContainText("Connect with Omar?");
  await expect(pane(page)).toContainText("No friends yet");
  await page.request.post(`${STUB}/__fn`, { data: scene([OMAR]) });
  await pop(page).getByRole("button", { name: "Connect" }).click();
  await expect(pane(page).getByRole("status").filter({ hasText: "You and Omar are connected" })).toBeVisible();
  await expect(pane(page).getByRole("list", { name: "Friends", exact: true })).toContainText("Omar Khalid");
  await page.reload();
  await expect(pop(page)).toHaveCount(0); // the link asks once
});
test("a code that is none is said at the box; a place booked for a friend is asked about before it goes", async ({ page }) => {
  await open(page, { ...scene([OMAR], [{ id: "q1", name: "Omar Khalid", session: D, date: D, status: "waiting", num: 7, can: true }, { id: "q2", name: "Omar Khalid", session: D, date: D, status: "waiting", num: 8, can: false }]),
    customer_friend_peek: { ok: false, error: "none" }, customer_friend_cancel: { ok: false, error: "theirs" } });
  await page.getByLabel("Friend’s code").fill("abcd-9999");
  await pane(page).getByRole("button", { name: "Connect" }).click();
  await expect(pane(page).getByRole("alert")).toHaveText("No account has this code.");
  const rides = pane(page).getByRole("list", { name: "Rides you booked for friends" });
  await expect(rides.getByRole("listitem")).toHaveCount(2);
  await expect(rides.getByRole("button")).toHaveCount(1);
  await rides.getByRole("button").click();
  await expect(pop(page)).toContainText("Cancel Omar Khalid’s place?");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/web-ask-${test.info().project.name}.png` });
  await pop(page).getByRole("button", { name: "Cancel place" }).click();
  await expect(pane(page).getByRole("alert")).toHaveText("This place can no longer be cancelled here.");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/web-fr-${test.info().project.name}.png`, fullPage: true });
});
test("in Arabic it stays inside the screen, every button a thumb's size", async ({ page }) => {
  await open(page, scene([OMAR]), "/account/friends", "ar");
  await expect(pane(page)).toContainText("Omar Khalid");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  for (const b of await pane(page).locator(".ac-ref button, .acm-rd-x").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/web-ar-${test.info().project.name}.png`, fullPage: true });
});
