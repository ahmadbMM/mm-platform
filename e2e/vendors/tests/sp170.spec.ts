// The breakfast venue's round of 30 December 2026: the riders who started and how many to expect, the plan shared with the
// kitchen, the count agreed, the dot, how riders arrive, a login switched off, a date moved, and the one look.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { signIn } from "./sign-in";

const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8799}`;
const stub = async (r: APIRequestContext, path: string, data: unknown = {}) => (await r.post(`${STUB}${path}`, { data })).json();
const today = () => new Date().toISOString().slice(0, 10);

test.beforeEach(async ({ request, page }) => {
  await stub(request, "/__reset");
  await stub(request, "/__ready", { role: "owner" });
  await page.addInitScript(() => localStorage.setItem("mm_vendor_lang", localStorage.getItem("mm_vendor_lang") || "en"));
});

async function open(page: Page, hash = "#bookings"): Promise<void> {
  await signIn(page, "Breakfast2026");
  await page.goto(`/${hash}`);
  await page.reload();
  await expect(page.locator("main h1").first()).toBeVisible();
}

test("123, 124: on the day the card counts who started, by itself, and the feedback starts from that number", async ({ page, request }) => {
  await page.clock.install();
  await stub(request, "/__book", { day: "today" });
  await stub(request, "/__day", { day: today(), booked: 120, expect: { low: 80, high: 90, fixed: true } });
  await open(page);
  await expect(page.locator(".brief")).toContainText("Expect about 80 to 90");
  await expect(page.locator(".started")).toBeHidden();
  await stub(request, "/__day", { day: today(), started: 84 });
  await page.clock.runFor(61_000);
  await expect(page.locator(".started")).toContainText("84 of 120 booked");
  await page.getByRole("button", { name: "How did it go?" }).click();
  await expect(page.getByLabel("How many riders came?")).toHaveValue("84");
});

test("an older database: no started, no count, no move, no arrival card, nothing broken", async ({ page, request }) => {
  await stub(request, "/__book", { offset: 14 });
  await stub(request, "/__past");
  await stub(request, "/__old");
  await open(page);
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Move" })).toHaveCount(0);
  await expect(page.locator(".count, .tab-dot, .chip-new")).toHaveCount(0);
  await page.goto("/#venue");
  await expect(page.getByRole("heading", { name: "Venue details" })).toBeVisible();
  await expect(page.locator("#arrival")).toHaveCount(0);
  await page.goto("/#team");
  await expect(page.locator(".team")).toBeVisible();
  await expect(page.getByRole("button", { name: /Switch off/ })).toHaveCount(0);
});

test("125: the venue gives its own number with a reason, then agrees; the month's page adds it up", async ({ page, request }) => {
  const { day } = await stub(request, "/__past");
  await stub(request, "/__day", { day, booked: 20, started: 16 });
  await open(page);
  const count = page.locator(".count");
  await expect(count).toContainText("Riders counted: 16");
  await count.getByRole("button", { name: "Give our number" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("How many riders came?").fill("18");
  await dlg.getByRole("button", { name: "Send" }).click();
  await expect(dlg).toContainText("Say why your number is different.");
  await dlg.getByLabel("Reason for the difference").fill("Two came by the side door");
  await dlg.getByRole("button", { name: "Send" }).click();
  await expect(count).toContainText("Your number: 18");
  // the number changes behind the page: Agree does not agree to one never read
  await stub(request, "/__day", { day, started: 17 });
  await count.getByRole("button", { name: "Agree" }).click();
  await expect(count).toContainText("The number has changed");
  await count.getByRole("button", { name: "Try again" }).click();
  await expect(count).toContainText("Riders counted: 17");
  await count.getByRole("button", { name: "Agree" }).click();
  await expect(count).toContainText("Riders agreed: 17");
  await page.getByRole("link", { name: "Monthly numbers" }).click();
  await expect(page.locator(".month tfoot")).toContainText("17");
  await expect(page.locator('.tab[aria-current="page"]')).toContainText("My bookings");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save as a file" }).click()]);
  expect(file.suggestedFilename()).toBe(`micromobility-${day.slice(0, 7)}.csv`);
});

test("126: the plan goes to the phone's share list, in Arabic on the Arabic page", async ({ page, request }) => {
  await stub(request, "/__book", { offset: 14 });
  await page.addInitScript(() => { Object.defineProperty(navigator, "share", { configurable: true, value: async (d: { text: string }) => { (window as unknown as { said: string }).said = d.text; } }); });
  await open(page);
  await page.getByRole("button", { name: "Share with the kitchen" }).click();
  expect(await page.evaluate(() => (window as unknown as { said: string }).said)).toContain("MicroMobility breakfast, Harbour Cafe");
  await page.locator("select.lang").selectOption("ar");
  await page.getByRole("button", { name: "مشاركة مع المطبخ" }).click();
  expect(await page.evaluate(() => (window as unknown as { said: string }).said)).toContain("مقهى الميناء");
});

test("127: the dot stays until My bookings is opened, the word New for that visit", async ({ page, request }) => {
  const b = await stub(request, "/__book", { offset: 14 });
  await stub(request, "/__booking", { id: b.id, answered_at: new Date().toISOString() });
  await open(page, "#calendar");
  await expect(page.locator(".tab-dot")).toHaveCount(1);
  await page.locator('.tab[href="#bookings"]').click();
  await expect(page.locator(".chip-new")).toHaveText("New");
  await expect(page.locator(".tab-dot")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".booking")).toHaveCount(1);
  await expect(page.locator(".chip-new")).toHaveCount(0);
});

test("128: the owner's photo is made small and waits for approval; a file that is no picture is refused", async ({ page }) => {
  await open(page, "#venue");
  const card = page.locator("#arrival");
  await card.locator("input[type=file]").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(card).toContainText("This picture cannot be used");
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 2600; c.height = 1800;
    const g = c.getContext("2d")!; for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 7} 60% 50%)`; g.fillRect((i * 97) % 2600, (i * 61) % 1800, 300, 200); }
    return c.toDataURL("image/png").split(",")[1];
  });
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/vendor_arrival_save")),
    (async () => {
      await card.locator("input[type=file]").setInputFiles({ name: "door.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
      await expect(card.locator("img")).toBeVisible();
      await card.getByLabel("Where the bikes go (English)").fill("Racks by the side gate");
      await card.getByLabel("Shade").check();
      await card.getByRole("button", { name: "Send for approval" }).click();
    })(),
  ]);
  expect(res.status()).toBe(200);
  await expect(card.locator(".chip")).toHaveText("Waiting for MicroMobility");
});

test("129: the owner switches off the other login, never their own", async ({ page }) => {
  await open(page, "#team");
  await expect(page.getByRole("button", { name: /Switch off/ })).toHaveCount(1);
  await page.getByRole("button", { name: "Switch off: Sara" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Switch off" }).click();
  await expect(page.locator(".team tr.is-off")).toContainText("Sara");
  await expect(page.getByRole("button", { name: /Switch off/ })).toHaveCount(0);
});

test("130: a confirmed date asks to move, stays until both are agreed, and then reads Moved", async ({ page, request }) => {
  await stub(request, "/__book", { offset: 10 });
  await open(page);
  await page.getByRole("button", { name: "Move" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.locator(".pick").nth(1).click();
  await dlg.getByRole("button", { name: "Send request" }).click();
  await expect(dlg).toContainText("Say why you are moving it.");
  await dlg.getByLabel("Reason").fill("The kitchen is being repaired");
  await dlg.getByRole("button", { name: "Send request" }).click();
  await expect(dlg).toBeHidden();
  await expect(page.locator(".booking.bs-confirmed")).toContainText("requested");
  await expect(page.locator(".booking.bs-pending")).toContainText("In place of");
  await expect(page.getByRole("button", { name: "Move" })).toHaveCount(0);
  await stub(request, "/__agree_move");
  await page.reload();
  await expect(page.locator(".booking.bs-cancelled")).toContainText("Moved to");
  await expect(page.locator(".booking.bs-cancelled .chip").last()).toHaveText("Moved");
  await expect(page.locator(".booking.bs-cancelled")).not.toContainText("Late");
});

test("140: grey cards while it loads; no answer shows the page with Try again; the icon and the manifest", async ({ page, request }) => {
  await page.route("**/api/rpc/vendor_me", (r) => r.abort());
  await page.goto("/");
  await expect(page.locator("#boot-err")).toContainText("You are offline");
  await page.locator("select.lang").selectOption("ar");
  await expect(page.locator("#boot-err h1")).toHaveText("لا يوجد اتصال بالإنترنت");
  await page.locator("select.lang").selectOption("en");
  await page.unroute("**/api/rpc/vendor_me");
  await page.locator("#boot-err").getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signIn(page, "Breakfast2026");
  let go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  await page.route("**/api/rpc/vendor_calendar", async (r) => { await held; await r.continue(); });
  await page.reload();
  await expect(page.locator("main .skel-card")).toHaveCount(4);
  go();
  await expect(page.getByRole("heading", { name: "Breakfast calendar" })).toBeVisible();
  const m = await (await request.get("/manifest.webmanifest")).json();
  for (const i of m.icons) expect((await request.get(i.src)).headers()["content-type"]).toBe("image/png");
  expect(await (await request.get("/offline.html")).text()).toContain("You are offline");
});
