import { test, expect, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// Race results' pop-up (the user, 2026-12-01; the booking app's rider-results.js): a signed-in rider's newest post that
// the account has not seen comes once, centred, after every other pop-up, and is marked seen the moment it shows. The
// account's checks and the pop-up's route (/api/account/results) are stubbed here: nothing is read or written anywhere.
// The /results page itself is opened by pages.spec.ts, in English and Arabic.
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
// as the database writes a post (results_popup's item; the route hands it on as it is)
const POST = {
  id: 7, event: "Race Arabia", event_ar: "سباق العربية", title: "Race Arabia 2026", title_ar: "سباق العربية 2026", date: "2026-11-28",
  link: "https://racearabia.com/results", photo: true, sessions: [], rows: 2, members_only: false, published_at: "2026-11-30T10:00:00Z",
  body: "Well done to everyone who raced.", body_ar: "", photo_url: PNG,
  standings: [{ p: "1", n: "Sara Ahmed Alzahrani", c: "Women", t: "1:02:03" }, { p: "2", n: "Omar Khalid Alharbi", c: "Men", t: "1:05:10" }],
};

async function signedIn(page: Page) {
  await page.context().addCookies([{ name: "mm_acct", value: "cust1~tok_0123456789abcdef", url: String(test.info().project.use.baseURL) }]);
}
/** Every other pop-up's check says nothing waits; `fix` owes a detail (its pop-up the rider cannot skip comes first). */
async function quiet(page: Page, o: { fix?: boolean } = {}) {
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  await page.route(/supabase\.co/, (r) => r.abort());
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn: true, need: false, two: true }));
  await page.route("**/api/account/sport", (r) => json(r, { signedIn: true, need: false }));
  await page.route("**/api/account/birthday", (r) => json(r, { signedIn: true, on: false }));
  for (const p of ["pending-waiver", "pending-share", "pending-race-reg", "pending-club", "pending-rating"]) await page.route(`**/api/account/${p}*`, (r) => json(r, { signedIn: true, pending: null }));
  await page.route("**/api/account/pending-fix*", (r) => json(r, o.fix ? { signedIn: true, owed: 1, asks: ["nationality"] } : { signedIn: true, owed: 0, asks: [] }));
  await page.route("**/api/account/testimonial-ask*", (r) => json(r, { ok: true, who: "w1", on: false, ask: null }));
}
/** The pop-up's route: what GET answers, and every id POST marked seen. */
async function results(page: Page, answer: unknown) {
  const seen: number[] = [];
  let asked = 0;
  await page.route(/\/api\/account\/results(\?|$)/, (r) => {
    if (r.request().method() === "POST") { seen.push(JSON.parse(r.request().postData() || "{}").id); return json(r, { ok: true }); }
    asked++;
    return json(r, answer);
  });
  return { seen, asked: () => asked };
}

test("a signed-in rider's new post pops up once, centred, marked seen at once; Close and Escape close it", async ({ page }) => {
  await signedIn(page);
  await quiet(page);
  const rs = await results(page, { signedIn: true, item: POST });
  await page.goto("/privacy?lang=en");
  const dlg = page.getByRole("dialog", { name: "Race Arabia 2026" });
  await expect(dlg).toBeVisible();
  await expect.poll(() => rs.seen).toEqual([7]);
  await expect(dlg.locator(".rg-kicker")).toHaveText("Latest results");
  await expect(dlg.locator(".rs-ev")).toHaveText("Race Arabia · 28 Nov 2026");
  await expect(dlg.locator("img.rs-photo")).toHaveAttribute("src", PNG);
  await expect(dlg.locator("th")).toHaveText(["Place", "Name", "Category", "Time"]);
  await expect(dlg.getByRole("cell", { name: "Sara Ahmed Alzahrani" })).toBeVisible();
  const full = dlg.getByRole("link", { name: "Full results" });
  await expect(full).toHaveAttribute("href", "https://racearabia.com/results");
  await expect(full).toHaveAttribute("target", "_blank");
  await expect(full).toHaveAttribute("rel", "noopener noreferrer");
  await expect(dlg.getByRole("link", { name: "All results" })).toHaveAttribute("href", "/results");
  // centred across the screen (the owner's rule for every pop-up)
  const box = (await dlg.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(4);
  if (box.height < vp.height - 48) expect(Math.abs(box.y + box.height / 2 - vp.height / 2)).toBeLessThan(4);
  // no serious accessibility problem in it
  await page.addScriptTag({ content: AXE });
  const bad = await page.evaluate(async () => {
    const w = window as unknown as { axe: { run(d: Element, o: object): Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } };
    const r = await w.axe.run(document.querySelector('[role="dialog"]')!, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id} x${v.nodes.length}`);
  });
  expect(bad).toEqual([]);
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(dlg).toHaveCount(0);
  expect(rs.asked()).toBe(1);
});

test("Escape closes it too, and an Arabic page shows the Arabic staff wrote", async ({ page }) => {
  await signedIn(page);
  await quiet(page);
  await results(page, { signedIn: true, item: POST });
  await page.goto("/privacy?lang=ar");
  const dlg = page.getByRole("dialog", { name: "سباق العربية 2026" });
  await expect(dlg).toBeVisible();
  await expect(dlg.locator("th").first()).toHaveText("المركز");
  await expect(dlg.getByRole("button", { name: "إغلاق" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
});

test("nothing for a signed-out visitor, nothing when no post is due", async ({ page }) => {
  await quiet(page);
  const rs = await results(page, { signedIn: false });
  await page.goto("/privacy?lang=en");
  await expect.poll(() => rs.asked()).toBe(1);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(rs.seen).toEqual([]);
});

test("it waits behind a pop-up the rider cannot skip", async ({ page }) => {
  await signedIn(page);
  await quiet(page, { fix: true });
  const rs = await results(page, { signedIn: true, item: POST });
  await page.goto("/privacy?lang=en");
  await expect(page.locator(".fx-gate")).toBeVisible();
  await page.waitForTimeout(800);
  expect(rs.asked()).toBe(0);
  await expect(page.getByRole("dialog", { name: "Race Arabia 2026" })).toHaveCount(0);
});

test("a post with the race's whole results leads with Find your result, to its board", async ({ page }) => {
  await signedIn(page);
  await quiet(page);
  const rs = await results(page, { signedIn: true, item: { ...POST, detailed: true } });
  await page.goto("/privacy?lang=en");
  const dlg = page.getByRole("dialog", { name: "Race Arabia 2026" });
  await expect(dlg).toBeVisible();
  await expect.poll(() => rs.seen).toEqual([7]);
  const acts = dlg.locator(".rs-pop-acts").locator("a, button");
  await expect(acts).toHaveText(["Find your result", "All results", "Close"]);
  const find = dlg.getByRole("link", { name: "Find your result" });
  await expect(find).toHaveAttribute("href", "/results?id=7&via=pop");
  await expect(find).toHaveClass(/rr-send/);
  await expect(dlg.getByRole("link", { name: "All results" })).toHaveClass(/rg-out/);
});

// Results linked to the account (rentals 20261207003000): with no new post due, a result staff linked comes once
test("a result staff linked: once, marked seen at once; See my result opens the post on its row", async ({ page }) => {
  await signedIn(page);
  await quiet(page);
  const row = { id: "p1042", k: "oly", b: "88", n: "Sara Ahmed Alzahrani", ag: "F16-44", g: "F", r: 5, gr: 1, ar: 1, t: "2:40:10",
    legs: { run: ["50:13", "", 9, 1], bike: ["1:12:30", "", 8, 1], swim: ["20:51", "", 2, 1] } };
  const linked = { link: 31, status: "linked", legs: [], result: { id: 11, event: "KAUST Triathlon", event_ar: null, title: "KAUST Triathlon 2026 results", title_ar: null, date: "2026-12-04" },
    contest: { k: "oly", name: "Individual Olympic", team: false }, row, n: 5, ng: 2, nag: 1, first_t: "1:58:16" };
  const rs = await results(page, { signedIn: true, item: null, linked });
  const seen: unknown[] = [];
  await page.route("**/api/account/results/links", (r) => { seen.push(JSON.parse(r.request().postData() || "{}")); return json(r, { ok: true }); });
  await page.goto("/privacy?lang=en");
  const dlg = page.getByRole("dialog", { name: "Your result is on your account" });
  await expect(dlg).toBeVisible();
  await expect.poll(() => seen).toEqual([{ do: "seen", link: 31 }]);
  expect(rs.seen).toEqual([]); // no post was marked
  await expect(dlg.locator(".rs-ev")).toHaveText("KAUST Triathlon · 4 Dec 2026");
  await expect(dlg.locator(".rs-linked")).toContainText("Sara Ahmed Alzahrani");
  await expect(dlg.locator(".rs-linked")).toContainText("Individual Olympic"); // the place alone, never "of N" (ea8f7466: no head counts for customers)
  await expect(dlg.locator(".rs-linked")).not.toContainText("/5");
  await expect(dlg.locator(".rs-linked .rs-time")).toHaveText("2:40:10");
  await expect(dlg.locator(".rs-pop-acts").locator("a, button")).toHaveText(["See my result", "Close"]);
  await expect(dlg.getByRole("link", { name: "See my result" })).toHaveAttribute("href", "/results?id=11&row=p1042");
  const box = (await dlg.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(4);
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(dlg).toHaveCount(0);
});
