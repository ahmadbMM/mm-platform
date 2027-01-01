import { expect, test, type Page } from "@playwright/test";

// The member card at the top of My Account (2027-01-01): Community members only. Its code fills the screen, it is replaced after a question, and it leads Account alone, never a page opened from the menu. Signed in as the stub's one
// rider (stub-account-db.mjs), the card's functions answered here. Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const D = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const NEXT = { id: D, title: "Saturday Social Ride", event_kind: "community", needs_approval: true, session_date: D, bike_slots: { _time: "21:00 - 23:00" } };
const MEMBER = { ok: true, code: "MMM-0123456789abcdef", member: true, card: "member", name: "Sara Khalid", rides: 12, title: { en: "Night Rider", ar: "راكبة الليل" }, since: "2026-09", next: NEXT };
const NOT = { ok: true, member: false };
const AGAIN = "MMM-fedcba9876543210";
async function open(page: Page, fn: object, path = "/account", lang = "en") {
  await page.request.post(`${STUB}/__reset`);
  await page.request.post(`${STUB}/__fn`, { data: fn });
  const url = test.info().project.use.baseURL as string;
  await page.context().addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url }, { name: "NEXT_LOCALE", value: lang, url }]);
  await page.goto(path);
}
const card = (page: Page) => page.locator(".acm-mc");
const shot = async (page: Page, name: string) => { if (process.env.MC_SHOTS) await page.screenshot({ path: `${process.env.MC_SHOTS}/${name}-${page.viewportSize()!.width}.png` }); };
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const lang of ["en", "ar"]) test(`a member's card says who they are, and an account that is no member has none (${lang})`, async ({ page }) => {
  await open(page, { customer_member_card: MEMBER }, "/account", lang);
  await expect(card(page).locator(".mc-kind")).toHaveText(lang === "ar" ? "عضو المجتمع" : "Community Member");
  await expect(card(page).locator("dt")).toHaveCount(4);
  await expect(card(page).locator(".tk-qr.cv")).toBeVisible();
  const b = (await card(page).locator(".mc-card").boundingBox())!;
  if (b.width > 340) expect(b.width / b.height).toBeCloseTo(1.75, 1);
  for (const x of await card(page).locator(".mc-acts button").all()) expect((await x.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await wide(page)).toBeLessThanOrEqual(0);
  // everything it says is on it, the next ride's time too
  await expect(card(page).locator("dd").last()).toContainText("9");
  const f = (await card(page).locator(".mc-facts").boundingBox())!;
  expect(f.y + f.height).toBeLessThanOrEqual(b.y + b.height - 8);
  await shot(page, `member-${lang}`);
  await open(page, { customer_member_card: NOT }, "/account", lang);
  await expect(page.locator(".acm-menu")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator(".acm-has-mc, .tk-wallet")).toHaveCount(0);
  await shot(page, `none-${lang}`);
});

test("the code fills the screen; the card leads Account alone, and none is drawn before the database gives a code", async ({ page }) => {
  await open(page, { customer_member_card: MEMBER });
  await card(page).locator(".tk-qr.cv").first().click();
  const full = page.locator("dialog.tk-qr-full");
  await expect(full.locator(".tk-qr.cv")).toBeVisible();
  await shot(page, "full");
  await page.keyboard.press("Escape");
  await expect(full).toHaveCount(0);
  await open(page, { customer_member_card: MEMBER }, "/account/contact");
  await expect(page.locator(".acm-pane")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await open(page, { customer_member_card: { ok: true, member: true } });
  await expect(page.locator(".acm-menu")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("Replace my card asks first, says when it is refused, and draws the new code", async ({ page }) => {
  await open(page, { customer_member_card: MEMBER, customer_card_replace: { ok: false, error: "busy" } });
  const ask = page.locator("dialog[open]"), replace = card(page).getByRole("button", { name: "Replace my card" });
  const path = () => card(page).locator(".tk-qr svg path").first().getAttribute("d");
  await expect(card(page).locator(".tk-qr.cv")).toBeVisible();
  const was = await path();
  await replace.click();
  await expect(ask).toContainText("The old code stops working");
  await shot(page, "ask");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toHaveCount(0);
  await replace.click();
  await ask.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(card(page).getByRole("alert")).toContainText("try again tomorrow");
  expect(await path()).toBe(was);
  await page.request.post(`${STUB}/__fn`, { data: { customer_member_card: { ...MEMBER, code: AGAIN }, customer_card_replace: { ...MEMBER, code: AGAIN } } });
  await replace.click();
  await ask.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(card(page).getByRole("status")).toHaveText("Your new card is ready.");
  await expect.poll(path).not.toBe(was);
});

test("a card whose owner is no member any more goes when it is replaced", async ({ page }) => {
  await open(page, { customer_member_card: MEMBER, customer_card_replace: { ok: false, error: "member" } });
  await expect(card(page).locator(".tk-qr.cv")).toBeVisible();
  await page.request.post(`${STUB}/__fn`, { data: { customer_member_card: NOT, customer_card_replace: { ok: false, error: "member" } } });
  await card(page).getByRole("button", { name: "Replace my card" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Replace", exact: true }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator(".acm-menu")).toBeVisible();
});
