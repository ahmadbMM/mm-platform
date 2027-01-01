import { expect, test, type Page } from "@playwright/test";
import { MERCH_POP } from "../xp-state";

// The MMC x KAUST collection (micromobility.sa/merch; the owner, 2026-12-02; rentals migration 2026120212xxxx_merch_kaust):
// Home's slim row at the very top and its pop-up once, centred; the page signed out (the full and the member price, Sign in to
// order) and signed in (Sara's member price with the full one struck through, a sold-out size that cannot be picked, the
// order, where to collect it, the bank details, the receipt required, Send, My orders and Cancel). Against
// stub-account-db.mjs; nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

async function start(page: Page, { cookie = true, lang = "en", merch = {} as Record<string, unknown> } = {}) {
  await page.request.post(`${STUB}/__reset`);
  await page.request.post(`${STUB}/__merch`, { data: merch });
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    ...(cookie ? [{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }] : []),
    { name: "NEXT_LOCALE", value: lang, url: base },
  ]);
}
type Merch = { stock: Record<string, number>; orders: { ref: string; status: string; total: number; pickup: string }[] };
const merchState = async (page: Page) => (await (await page.request.post(`${STUB}/__merch`, { data: {} })).json()) as Merch;
const tee = (page: Page) => page.locator("article.mc-item").filter({ has: page.getByRole("heading", { name: "T-shirt" }) });

test.describe("Home", () => {
  test.use({ storageState: MERCH_POP });

  test("the collection's row sits at the very top of Home; the pop-up is for a signed-in rider who has booked, once, centred, then never again", async ({ page }) => {
    await start(page, { cookie: false });
    await page.goto("/");
    const card = page.locator("a.mch-card");
    await expect(card).toBeVisible();
    await expect(card).toContainText("MMC x KAUST");
    await expect(card).toHaveAttribute("href", "/merch");
    expect((await card.boundingBox())!.height).toBeLessThanOrEqual(56); // a slim row (2026-12-30)
    // the first thing in the page's main part
    expect(await page.locator("#mm-main").evaluate((m) => m.firstElementChild?.className)).toContain("mch-card");
    const pop = page.getByRole("dialog", { name: "MMC x KAUST" });
    await page.waitForTimeout(1500);
    await expect(pop).toHaveCount(0); // signed out: the card alone (2026-12-27)
    await start(page);
    await page.goto("/");
    await expect(pop).toBeVisible();
    // centred on the screen
    const box = await pop.boundingBox(), vp = page.viewportSize()!;
    expect(Math.abs(box!.x + box!.width / 2 - vp.width / 2)).toBeLessThan(4);
    await pop.getByRole("button", { name: "Not now" }).click();
    await expect(pop).toHaveCount(0);
    await page.reload();
    await expect(page.locator("a.mch-card")).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByRole("dialog", { name: "MMC x KAUST" })).toHaveCount(0);
    // Shop the collection, on a browser that has not seen it
    await page.evaluate(() => localStorage.clear());
    await page.goto("/");
    await expect(page.getByRole("dialog", { name: "MMC x KAUST" })).toBeVisible();
    await page.getByRole("dialog").getByRole("link", { name: "Shop the collection" }).click();
    await expect(page).toHaveURL(/\/merch$/);
    await expect(page.locator("h1")).toHaveText("MMC x KAUST collection");
  });
});

test("signed out: the full price and the member price, sold-out sizes, and Sign in to order", async ({ page }) => {
  await start(page, { cookie: false });
  await page.goto("/merch");
  await expect(page.locator("h1")).toHaveText("MMC x KAUST collection");
  await expect(tee(page).locator(".mc-now")).toContainText("165");
  await expect(tee(page).locator(".mc-member")).toContainText("132");
  await expect(tee(page).locator(".mc-vat")).toHaveText("incl. VAT");
  // no counts anywhere: a size is there or it is not
  await expect(tee(page).getByRole("button", { name: "S · Sold out" })).toBeDisabled();
  await expect(tee(page).getByRole("button", { name: "M", exact: true })).toBeEnabled();
  // the white T-shirt has nothing left
  await expect(tee(page).getByRole("button", { name: /White/ })).toBeDisabled();
  // each item's own colours and sizes (2026-12-02): the T-shirt XS to 2XL, the hoodie S to 3XL in black only
  await expect(tee(page).locator(".mc-size")).toHaveText(["XS", "S · Sold out", "M", "L", "XL", "2XL · Sold out"]);
  const hoodie = page.locator("article.mc-item").filter({ has: page.getByRole("heading", { name: "Hoodie" }) });
  await expect(hoodie.locator(".mc-sw")).toHaveText(["Black"]);
  await expect(hoodie.locator(".mc-size")).toHaveText(["S · Sold out", "M · Sold out", "L", "XL · Sold out", "2XL · Sold out", "3XL"]);
  await expect(page.getByRole("button", { name: "Add to order" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in to order" })).toHaveAttribute("href", "/account?next=%2Fmerch");
  // the returns policy and the seller
  await expect(page.locator(".mc-rules li")).toHaveCount(3);
  await expect(page.locator(".mc-facts")).toContainText("+966 56 666 8818");
  // the VAT and CR numbers are the site's own (Website > Whole site > Legal), the same as the footer's
  const vat = (await page.locator(".mc-facts div").filter({ hasText: "VAT number" }).locator("dd").textContent())!.trim();
  const cr = (await page.locator(".mc-facts div").filter({ hasText: "CR number" }).locator("dd").textContent())!.trim();
  expect(vat).toMatch(/^\d{15}$/);
  await expect(page.locator("footer")).toContainText(vat);
  await expect(page.locator("footer")).toContainText(cr);
  // the front and the back
  await tee(page).getByRole("button", { name: "Back" }).click();
  await expect(tee(page).locator(".mc-pic img")).toHaveAttribute("src", "/site/merch/tee-black-back.webp");
});

test("signed in: the member price, an order with its receipt and its transfer-note reference, My orders and Cancel", async ({ page }) => {
  await start(page);
  await page.goto("/merch");
  await expect(page.locator(".mc-tier")).toHaveText("Member price");
  await expect(tee(page).locator(".mc-now")).toContainText("132");
  await expect(tee(page).locator(".mc-was")).toContainText("165");
  // a size first
  await tee(page).getByRole("button", { name: "Add to order" }).click();
  await expect(tee(page).locator(".mc-said")).toHaveText("Choose a size first.");
  await tee(page).getByRole("button", { name: "M", exact: true }).click();
  await tee(page).getByRole("button", { name: "One more" }).click();
  await tee(page).getByRole("button", { name: "Add to order" }).click();
  await expect(tee(page).locator(".mc-said")).toHaveText("Added to your order.");
  const order = page.locator("section.mc-order");
  await expect(order.locator(".mc-line")).toHaveCount(1);
  await expect(order.locator(".mc-total")).toContainText("264");
  // the bank details, the IBAN in groups of four, and the amount
  await expect(order.locator(".mc-bank")).toContainText("Altnql Aldqyq Almhdwdt Company");
  await expect(order.locator("#mc-v-iban")).toHaveText("SA82 0500 0068 2062 0017 5000");
  await expect(order.locator("#mc-v-acct")).toHaveText("68206200175000");
  await expect(order.getByRole("button", { name: "Copy · IBAN" })).toBeVisible();
  // the reference for the transfer note, made before the transfer
  const ref = (await order.locator("#mc-v-ref").textContent())!.trim();
  expect(ref).toMatch(/^MK[2-9A-HJ-NP-Z]{4}$/); // no hyphen (2026-12-03)
  await expect(order.getByRole("button", { name: "Copy · Transfer note" })).toBeVisible();
  // the KAUST Triathlon is offered while it is on; nothing is sent without a place and a receipt
  await expect(order.getByRole("radio")).toHaveCount(4);
  await expect(order.getByRole("radio", { name: "At the Saturday Social Ride" })).toHaveCount(1); // 2026-12-03
  await order.getByRole("button", { name: "Send order" }).click();
  await expect(order.locator(".mc-errline")).toHaveText("Choose where you will collect it.");
  await order.getByRole("radio", { name: /KAUST Triathlon/ }).check();
  await order.getByRole("button", { name: "Send order" }).click();
  await expect(order.locator(".mc-errline")).toHaveText("Attach the transfer receipt: a picture, or a PDF of 2 MB at most.");
  expect((await merchState(page)).orders).toHaveLength(0);
  await order.locator("input[type=file]").setInputFiles({ name: "receipt.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(order.locator(".mc-fname")).toHaveText("receipt.pdf");
  await order.getByRole("button", { name: "Send order" }).click();
  await expect(page.locator(".mc-sent")).toContainText(ref);
  const st = await merchState(page);
  expect(st.orders.map((o) => [o.ref, o.status, o.total, o.pickup])).toEqual([[ref, "pending", 264, "ktri"]]);
  expect(st.stock["tee|black|M"]).toBe(1); // taken when the order is sent
  // My orders: waiting, then cancelled with a second tap, and the stock back
  const mine = page.locator(".mc-orders > li").first();
  await expect(mine.locator(".mc-pill")).toHaveText("Waiting for check");
  await mine.getByRole("button", { name: "Cancel order" }).click();
  await mine.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(mine.locator(".mc-pill")).toHaveText("Cancelled");
  expect((await merchState(page)).stock["tee|black|M"]).toBe(3);
});

test("the same receipt twice is refused, the event price shows, and the KAUST Triathlon is gone after its day", async ({ page }) => {
  await start(page, { merch: { tier: "participant", ktri: false } });
  await page.goto("/merch");
  await expect(page.locator(".mc-tier")).toHaveText("Event price");
  await expect(tee(page).locator(".mc-now")).toContainText("82.50");
  const order = page.locator("section.mc-order");
  const buy = async () => {
    await tee(page).getByRole("button", { name: "XL", exact: true }).click();
    await tee(page).getByRole("button", { name: "Add to order" }).click();
    await expect(order.getByRole("radio")).toHaveCount(3); // the branch, the JCC and the Saturday Social Ride
    await order.getByRole("radio", { name: /JCC/ }).check();
    await order.locator("input[type=file]").setInputFiles({ name: "receipt.pdf", mimeType: "application/pdf", buffer: PDF });
    await order.getByRole("button", { name: "Send order" }).click();
  };
  await buy();
  await expect(page.locator(".mc-sent")).toContainText(/MK[2-9A-HJ-NP-Z]{4}/);
  await buy();
  await expect(order.locator(".mc-errline")).toHaveText("This receipt is already on another order. Attach the receipt of this transfer.");
  expect((await merchState(page)).orders).toHaveLength(1);
});

test("in Arabic: the page reads right to left, with the collab's name kept", async ({ page }) => {
  await start(page, { lang: "ar" });
  await page.goto("/merch");
  await expect(page.locator("h1")).toHaveText("مجموعة MMC x KAUST");
  await expect(page.locator(".mc-tier")).toHaveText("سعر الأعضاء");
  await expect(page.locator(".mc-rules li")).toHaveCount(3);
});

test("a fourth order while three wait for the check is refused in the page's words", async ({ page }) => {
  const waiting = (ref: string) => ({ ref, lines: [{ item: "tee", color: "black", size: "M", qty: 1, unit: 132 }], total: 132, pickup: "branch", status: "pending", created_at: new Date().toISOString(), reply: null });
  await start(page, { merch: { orders: [waiting("MK-AAA2"), waiting("MK-AAA3"), waiting("MK-AAA4")] } });
  await page.goto("/merch");
  const order = page.locator("section.mc-order");
  await tee(page).getByRole("button", { name: "L", exact: true }).click();
  await tee(page).getByRole("button", { name: "Add to order" }).click();
  await order.getByRole("radio", { name: /branch/ }).check();
  await order.locator("input[type=file]").setInputFiles({ name: "receipt.pdf", mimeType: "application/pdf", buffer: PDF });
  await order.getByRole("button", { name: "Send order" }).click();
  await expect(order.locator(".mc-errline")).toHaveText("You have 3 orders waiting for our check. Wait for our answer or cancel one to send another.");
  expect((await merchState(page)).orders).toHaveLength(3);
});

// last in the file: the server keeps "closed" for a minute (lib/merch-server.ts)
test("closed by staff: no page at /merch, signed out or with an order reserved (the user, 2027-01-01)", async ({ page }) => {
  for (const cookie of [false, true]) {
    await page.context().clearCookies();
    await start(page, { cookie, merch: { open: false } });
    const r = await page.goto("/merch");
    expect(r!.status()).toBe(404);
    await expect(page.locator(".mc-page")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("KAUST");
  }
});
