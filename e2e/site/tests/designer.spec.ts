import { test, expect, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// The custom bike designer (micromobility.sa/custom-bike, staging, 2026-12-01): the photo is repainted in the browser,
// the design travels in the address, the summary splits it into the factory's order and MicroMobility's own, and the
// request reaches custom_bike_request. The database is never called: the one call the page makes is answered here.
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function quiet(page: Page) {
  await page.route(/supabase\.co|cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
}
const painted = (page: Page) => page.waitForSelector('canvas[data-ready="1"]', { timeout: 20000 });
/** The preview's colour at a point of the layer files (1600 x 1067): on the drive side, (800, 390) is the down tube. */
const colourAt = (page: Page, x: number, y: number) =>
  page.evaluate(([px, py]) => Array.from(document.querySelector("canvas")!.getContext("2d")!.getImageData(px, py, 1, 1).data.slice(0, 3)), [x, y]);
const step = (page: Page, name: string) => page.locator(".cb-steps").getByRole("button", { name }).click();
async function axe(page: Page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run(d: Element, o: object): Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } };
    const r = await w.axe.run(document.querySelector(".cb")!, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id} x${v.nodes.length}`);
  });
}

test("a colour repaints the photo, the address carries the design, and the summary is two orders", async ({ page }) => {
  await quiet(page);
  await page.goto("/custom-bike");
  await expect(page.getByRole("heading", { level: 1, name: "Design your bike" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await painted(page);
  const white = await colourAt(page, 800, 390);
  expect(Math.min(...white)).toBeGreaterThan(215); // the stock bike: a white frame

  await step(page, "Paint");
  await page.locator(".cb-color").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Red, PANTONE 186 C" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(async () => { const [r, g] = await colourAt(page, 800, 390); return r - g; }).toBeGreaterThan(110);
  await expect(page).toHaveURL(/[?&]d=1\.da54\.0\.M\.one\.186\./);

  await step(page, "Components");
  await page.getByRole("button", { name: /SRAM Rival/ }).click();
  await expect(page.locator(".cb-price strong")).toContainText("15,304");
  await step(page, "Accessories");
  await page.getByRole("button", { name: /Light set/ }).click();
  await expect(page.locator(".cb-price strong")).toContainText("15,544");

  await step(page, "Summary");
  const factory = page.locator(".cb-order").nth(0), shop = page.locator(".cb-order").nth(1);
  await expect(factory.getByRole("heading")).toHaveText("Factory order");
  await expect(factory).toContainText("PANTONE 186 C");
  await expect(factory).toContainText("SRAM Rival");
  await expect(factory).not.toContainText("Light set");
  await expect(shop.getByRole("heading")).toHaveText("MicroMobility order");
  await expect(shop).toContainText("Light set");
  await expect(page.locator(".cb-disclaimer")).toContainText("Digital previews are for illustrative purposes only.");
  expect(await axe(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  // a reload is the same bike: the page is drawn from the address
  await page.reload();
  await painted(page);
  const [r, g] = await colourAt(page, 800, 390);
  expect(r - g).toBeGreaterThan(110);
  await expect(page.locator(".cb-price strong")).toContainText("15,544");
});

test("the request sends the design and its two orders in English, and shows the reference", async ({ page }) => {
  await quiet(page);
  let sent: Record<string, unknown> | null = null;
  await page.route("**/rest/v1/rpc/custom_bike_request", (r) => { sent = (r.request().postDataJSON() as { p: Record<string, unknown> }).p; return json(r, { ok: true, id: 42, ref: "CB-0042" }); });
  await page.goto("/custom-bike?lang=ar&d=1.da54.0.L.two.186.blk.blk.none.blk.matte.white.111.white.none.blk.0.105.dd5.us.alvas.blk.400.blk.varia");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await painted(page);
  await page.locator(".cb-steps").getByRole("button").nth(5).click();
  await page.locator(".cb-request input").nth(0).fill("Sara Ahmed");
  await page.locator(".cb-request input").nth(1).fill("0501234567");
  await page.locator('.cb-request button[type="submit"]').click();
  await expect(page.locator(".cb-done")).toContainText("CB-0042");
  expect(sent).toMatchObject({ name: "Sara Ahmed", phone: "+966501234567", lang: "ar", model: "da54", factory_total: 8435, shop_total: 799 });
  const p = sent as unknown as { code: string; factory: { k: string; v: string; pantone?: string }[]; shop: { k: string }[]; design: { size: string } };
  expect(p.code).toMatch(/^1\.da54\.0\.L\.two\.186\./);
  expect(p.design.size).toBe("L");
  expect(p.factory.find((l) => l.k === "Frame colour")).toMatchObject({ v: "Red (price in quote)", pantone: "PANTONE 186 C" });
  expect(p.factory.find((l) => l.k === "Fork and rear stays colour")?.pantone).toBe("PANTONE Black 6 C");
  expect(p.shop.map((l) => l.k)).toEqual(["Garmin Varia RTL515"]);
});

test("a MicroMobility design is locked: its paint cannot be changed, its components can", async ({ page }) => {
  await quiet(page);
  await page.goto("/custom-bike");
  await painted(page);
  await page.getByRole("button", { name: /Night Circuit/ }).click();
  await expect.poll(async () => Math.max(...(await colourAt(page, 800, 390)))).toBeLessThan(90); // a black frame
  await step(page, "Paint");
  await expect(page.locator(".cb-locked")).toBeVisible();
  await expect(page.locator(".cb-color")).toHaveCount(0);
  await step(page, "Components");
  await expect(page.getByRole("button", { name: /SRAM Rival/ })).toBeVisible();
});
