import { expect, test, type Page } from "@playwright/test";

// Staff's look for the collection page (the user, 2026-12-03: "include customizationn as much as possible ... in the merch
// page too"; rentals migration 20261203120000_merch_look; lib/merch.ts readLook): micromobility.sa/merch with staff's words
// in the visitor's language (else English), the accent, the banner, an item's name, description, badge, pictures and
// colour names, a collection place not offered, and the size chart, the returns, the VAT number and the seller switched
// off. Without a look the page is as before (merch.spec.ts). Against stub-account-db.mjs; nothing real is read or written.
// Home's card and pop-up read the look through a one-minute copy (lib/merch-server.ts merchHome), so they are checked in
// the unit tests (lib/__tests__/merch-look.test.ts), not here.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
const PIC = (n: string) => `https://micromobility.sa/site/merch/${n}.webp`;

const LOOK = {
  text: {
    title: { en: "Race week drop", ar: "إصدار أسبوع السباق" },
    intro: { en: "Made for race week." },
    returns: { en: "Exchange within 3 days.\nNo refunds." },
    collect_note: { en: "Bring your order number." },
  },
  show: { size_chart: false, vat: false, seller: false },
  accent: "orange",
  hero: PIC("hero"),
  pickups: { jcc: false },
  pickup_text: { branch: { en: "Our Sharafeyah branch, 4 to 10 pm" } },
};
const LOOKS = {
  tee: {
    text: { name: { en: "Race tee", ar: "تيشيرت السباق" }, desc: { en: "Soft cotton, printed in Jeddah." }, badge: { en: "Limited" } },
    photos: { black: [PIC("tee-1"), PIC("tee-2"), PIC("tee-3"), "https://evil.example/x.webp"] },
    colors: { black: { en: "Midnight" } },
  },
};

async function start(page: Page, { lang = "en", merch = {} as Record<string, unknown> } = {}) {
  await page.request.post(`${STUB}/__reset`);
  await page.request.post(`${STUB}/__merch`, { data: merch });
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    { name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base },
    { name: "NEXT_LOCALE", value: lang, url: base },
  ]);
  // the pictures staff chose are on micromobility.sa: answered here, so the test reads nothing from outside
  await page.route("https://micromobility.sa/**", (r) => r.fulfill({ status: 200, contentType: "image/webp", body: Buffer.alloc(0) }));
}
const item = (page: Page, name: string) => page.locator("article.mc-item").filter({ has: page.getByRole("heading", { name }) });

test("staff's look: words, accent, banner, an item's text and pictures, a place not offered, sections switched off", async ({ page }) => {
  await start(page, { merch: { look: LOOK, looks: LOOKS } });
  await page.goto("/merch");
  await expect(page.locator("h1")).toHaveText("Race week drop");
  await expect(page.locator(".mc-lead")).toHaveText("Made for race week.");
  // the accent: the page's buttons in staff's colour
  await expect(page.locator(".mc-page")).toHaveClass(/mc-ac/);
  await expect(page.locator(".mc-go").first()).toHaveCSS("background-color", "rgb(234, 88, 12)");
  await expect(page.locator("img.mc-hero")).toHaveAttribute("src", PIC("hero"));
  // the T-shirt: its name, description, badge, colour name and staff's three pictures (the fourth, from elsewhere, dropped)
  const tee = item(page, "Race tee");
  await expect(tee.locator(".mc-desc")).toHaveText("Soft cotton, printed in Jeddah.");
  await expect(tee.locator(".mc-badge")).toHaveText("Limited");
  await expect(tee.locator(".mc-f legend").first()).toContainText("Midnight");
  await expect(tee.locator(".mc-pic img")).toHaveAttribute("src", PIC("tee-1"));
  await expect(tee.locator(".mc-side")).toHaveText(["1", "2", "3"]);
  await tee.getByRole("button", { name: "3", exact: true }).click();
  await expect(tee.locator(".mc-pic img")).toHaveAttribute("src", PIC("tee-3"));
  // the hoodie, which staff left alone, is as before
  const hoodie = item(page, "Hoodie");
  await expect(hoodie.locator(".mc-side")).toHaveText(["Front", "Back"]);
  await expect(hoodie.locator(".mc-badge")).toHaveCount(0);
  // switched off: the size chart, the VAT number, the seller; the returns in staff's words
  await expect(page.locator("#mc-chart-h")).toHaveCount(0);
  await expect(page.locator(".mc-rules li")).toHaveText(["Exchange within 3 days.", "No refunds."]);
  await expect(page.locator(".mc-facts div").filter({ hasText: "VAT number" })).toHaveCount(0);
  await expect(page.locator(".mc-facts div").filter({ hasText: "CR number" })).toHaveCount(0);
  await expect(page.locator(".mc-facts div").filter({ hasText: "Seller" })).toHaveCount(0);
  await expect(page.locator(".mc-facts")).toContainText("+966 56 666 8818");
  // the order: the JCC is not offered, the branch in staff's words, the note under the places; the order goes through
  await tee.getByRole("button", { name: "M", exact: true }).click();
  await tee.getByRole("button", { name: "Add to order" }).click();
  const order = page.locator("section.mc-order");
  await expect(order.locator(".mc-line img")).toHaveAttribute("src", PIC("tee-1"));
  await expect(order.locator(".mc-line")).toContainText("Race tee");
  await expect(order.getByRole("radio")).toHaveCount(3); // the branch, the Saturday Social Ride (and the KAUST Triathlon)
  await expect(order.getByRole("radio", { name: /JCC/ })).toHaveCount(0);
  await expect(order.locator(".mc-collect")).toHaveText("Bring your order number.");
  await order.getByRole("radio", { name: "Our Sharafeyah branch, 4 to 10 pm" }).check();
  await order.locator("input[type=file]").setInputFiles({ name: "receipt.pdf", mimeType: "application/pdf", buffer: PDF });
  await order.getByRole("button", { name: "Send order" }).click();
  await expect(page.locator(".mc-sent")).toBeVisible();
  await expect(page.locator(".mc-orders > li").first()).toContainText("Our Sharafeyah branch, 4 to 10 pm");
});

test("staff's words in Arabic, and English where they wrote no Arabic", async ({ page }) => {
  await start(page, { lang: "ar", merch: { look: LOOK, looks: LOOKS } });
  await page.goto("/merch");
  await expect(page.locator("h1")).toHaveText("إصدار أسبوع السباق");
  await expect(page.locator(".mc-lead")).toHaveText("Made for race week.");
  await expect(item(page, "تيشيرت السباق")).toBeVisible();
});

test("a look of {} is the page as before", async ({ page }) => {
  await start(page, { merch: { look: {}, looks: { tee: {} } } });
  await page.goto("/merch");
  await expect(page.locator("h1")).toHaveText("MMC x KAUST collection");
  await expect(page.locator(".mc-page")).not.toHaveClass(/mc-ac/);
  await expect(page.locator("img.mc-hero")).toHaveCount(0);
  await expect(item(page, "T-shirt").locator(".mc-side")).toHaveText(["Front", "Back"]);
  await expect(page.locator("#mc-chart-h")).toHaveCount(1);
  await expect(page.locator(".mc-rules li")).toHaveCount(3);
  await expect(page.locator(".mc-facts div").filter({ hasText: "VAT number" })).toHaveCount(1);
});
