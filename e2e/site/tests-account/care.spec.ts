import { expect, test, type Page, type Route } from "@playwright/test";
import { XP_V2 } from "../xp-state";

// Care (the user, 2026-12-03; rentals migration 20261203160000) on micromobility.sa: the feedback page a QR at the return
// desk opens (W03, no account, public_feedback_send), the post-ride rating's new questions and its end after a low score
// with the Google review line (W01, the same rating_detail keys as the booking app), the team's promise and code on the
// rider's next ticket (customer_care_mine) and last month's rider score on Experiences (W04, public_rider_score). Against
// stub-account-db.mjs, the rating's own routes stubbed in the page; nothing real is read or written. Invented people.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function start(page: Page, { cookie = false, lang = "en", care = {} as Record<string, unknown> } = {}) {
  await page.request.post(`${STUB}/__reset`);
  await page.request.post(`${STUB}/__care`, { data: care });
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    ...(cookie ? [{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }] : []),
    { name: "NEXT_LOCALE", value: lang, url: base },
  ]);
}
const writes = async (page: Page, fn: string) =>
  ((await (await page.request.get(`${STUB}/__state`)).json()) as { writes: { fn: string; a: Record<string, unknown> }[] }).writes.filter((w) => w.fn === fn).map((w) => w.a);

test.describe("the feedback page (W03)", () => {
  test("anyone sends how a ride went; a low score asks what went wrong and ends on Message us on WhatsApp", async ({ page }) => {
    await start(page);
    await page.goto("/feedback");
    await expect(page.locator("h1")).toHaveText("How was your ride?");
    // in no search engine
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const form = page.locator("form.fb-card");
    // each problem under its own box, nothing sent
    await form.getByRole("button", { name: "Send" }).click();
    await expect(form.getByRole("alert")).toHaveText("Please enter your name.");
    await form.getByLabel("Your name").fill("Lina Haddad");
    await form.getByLabel("Mobile number").fill("0500000123");
    await form.getByRole("button", { name: "Send" }).click();
    await expect(form.getByRole("alert")).toHaveText("Pick which ride.");
    await form.getByRole("button", { name: "Jeddah Corniche Circuit" }).click();
    await form.getByRole("button", { name: "Send" }).click();
    await expect(form.getByRole("alert")).toHaveText("Pick a score from 1 to 10.");
    await expect(form.getByText("What went wrong? (optional)")).toHaveCount(0);
    await form.locator(".rg-scale button", { hasText: /^4$/ }).click();
    // under a low score, the seven chips: any or none
    const chips = form.locator(".rg-chips button");
    await expect(chips).toHaveText(["Bike problem", "Wrong size", "Not the bike I booked", "Seat", "Waiting", "Staff", "Something else"]);
    await form.getByRole("button", { name: "Waiting" }).click();
    await form.getByRole("button", { name: "Staff" }).click();
    await form.getByRole("button", { name: "Staff" }).click(); // tapped again: off
    await form.getByLabel("Tell us more (optional)").fill("The queue for bikes was long.");
    expect(await writes(page, "public_feedback_send")).toEqual([]);
    await form.getByRole("button", { name: "Send" }).click();
    // no promise of a message (the owner, 2026-12-25): the rider writes, with the score and the reasons typed, never a name or what they wrote
    await expect(page.getByRole("status")).toHaveText("Thank you.");
    const wa = page.locator("a.ce-wa");
    await expect(wa).toHaveText("Message us on WhatsApp");
    await expect(wa).toHaveAttribute("href", /^https:\/\/wa\.me\/966566668818\?text=/);
    expect(decodeURIComponent((await wa.getAttribute("href"))!)).not.toMatch(/Lina|queue for bikes/);
    await expect(page.locator("form.fb-card")).toHaveCount(0);
    expect(await writes(page, "public_feedback_send")).toEqual([{ p: {
      name: "Lina Haddad", phone: "+966500000123", ride_date: null, kind: "circuit", score: 4, causes: ["waiting"], text: "The queue for bikes was long.", lang: "en",
    } }]);
  });

  test("a day's limit is thanked the same way; a high score has no chips; the page speaks Arabic", async ({ page }) => {
    await start(page, { lang: "ar", care: { fb: "limit" } });
    await page.goto("/feedback");
    await expect(page.locator("h1")).toHaveText("كيف كانت جولتك؟");
    const form = page.locator("form.fb-card");
    await form.getByLabel("اسمك").fill("Omar Saleh");
    await form.getByLabel("رقم الجوال").fill("555000111");
    await form.getByRole("button", { name: "بترومين" }).click();
    await form.locator(".rg-scale button", { hasText: /^9$/ }).click();
    await expect(form.locator(".rg-chips")).toHaveCount(0);
    await form.getByRole("button", { name: "إرسال" }).click();
    await expect(page.getByRole("status")).toHaveText("شكراً على ملاحظاتك.");
    expect((await writes(page, "public_feedback_send"))[0]).toMatchObject({ p: { kind: "petromin", score: 9, causes: [], phone: "+966555000111", lang: "ar" } });
  });
});

// The rating pop-up as rating-fin.spec.ts drives it: its own routes stubbed in the page.
const PENDING = { entryId: "e1", name: "Circuit night", when: "Sunday 30 November", form: "rental", noBike: false, rgLow: 8, run: false, session: false, careLow: 6, askBooked: true };
async function rating(page: Page, pending: Record<string, unknown>) {
  const sent: Record<string, unknown>[] = [];
  let rated = false;
  // a rider with a rating due is signed in: signed out, the first check-up ends the asking for every pop-up
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn: true, need: false }));
  await page.route("**/api/account/pending", (r) => json(r, { signedIn: true, any: { waiver: false, share: false, club: false, race: false, rating: !rated } }));
  await page.route("**/api/account/pending-rating*", (r) => json(r, { signedIn: true, pending: rated ? null : pending }));
  await page.route("**/api/account/rate", (r) => { rated = true; sent.push(JSON.parse(r.request().postData() || "{}")); return json(r, { ok: true }); });
  await page.route("**/api/account/rating-fin", (r) => json(r, { fin: null }));
  await page.route("**/api/testimonials/mine", (r) => json(r, { on: false }));
  return sent;
}

test.describe("the post-ride rating (W01)", () => {
  test("a low rating asks what went wrong and whether the bike was the one booked, and ends on Message us on WhatsApp and the Google line", async ({ page }) => {
    await start(page);
    const sent = await rating(page, { ...PENDING, googleReviewUrl: "https://g.page/r/micromobility-test/review" });
    await page.goto("/terms");
    const dlg = page.getByRole("dialog");
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText("Did you get the bike you booked?")).toBeVisible();
    await expect(dlg.locator(".rg-chips")).toHaveCount(0);
    const q = (k: string) => dlg.locator(`[id$="-e1-${k}"]`);
    await q("service").locator(".rg-scale button", { hasText: /^9$/ }).click();
    await expect(dlg.locator(".rg-chips")).toHaveCount(0);
    await q("bike").locator(".rg-scale button", { hasText: /^5$/ }).click();
    await q("bike").locator("textarea").fill("The seat kept slipping down.");
    await dlg.getByRole("button", { name: "Seat" }).click();
    await dlg.getByRole("button", { name: "Bike problem" }).click();
    await dlg.getByRole("button", { name: "No", exact: true }).click();
    await dlg.locator("button[type=submit]").click();
    await expect(dlg.getByRole("status")).toHaveText("Thank you.");
    await expect(dlg.locator("a.ce-wa")).toHaveAttribute("href", /^https:\/\/wa\.me\/966566668818\?text=/);
    expect(decodeURIComponent((await dlg.locator("a.ce-wa").getAttribute("href"))!)).not.toContain("slipping");
    const google = dlg.getByRole("link", { name: "Review MicroMobility on Google" });
    await expect(google).toHaveAttribute("href", "https://g.page/r/micromobility-test/review");
    await expect(google).toHaveAttribute("target", "_blank");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ entryId: "e1", form: "rental", s: { service: 9, bike: 5 }, why: { bike: "The seat kept slipping down." }, causes: ["bike_fault", "seat"], gotBooked: false });
    expect(typeof sent[0].secs).toBe("number");
    // still the centred pop-up; Done closes it
    const box = await dlg.boundingBox(), vp = page.viewportSize()!;
    expect(Math.abs(box!.x + box!.width / 2 - vp.width / 2)).toBeLessThan(2);
    await dlg.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("a good rating keeps the thank-you up with the Google line while staff set a link", async ({ page }) => {
    await start(page);
    const sent = await rating(page, { ...PENDING, askBooked: false, googleReviewUrl: "https://g.page/r/micromobility-test/review" });
    await page.goto("/terms");
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByText("Did you get the bike you booked?")).toHaveCount(0);
    for (const k of ["service", "bike"]) await dlg.locator(`[id$="-e1-${k}"] .rg-scale button`, { hasText: /^10$/ }).click();
    await dlg.locator("button[type=submit]").click();
    await expect(dlg.getByRole("status")).toHaveText("Thanks for rating your ride.");
    await expect(dlg.getByRole("link", { name: "Review MicroMobility on Google" })).toBeVisible();
    await page.waitForTimeout(1600);
    await expect(dlg).toBeVisible();
    expect(sent[0]).not.toHaveProperty("causes");
    expect(sent[0]).not.toHaveProperty("gotBooked");
    await dlg.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("with no link set, a good rating's pop-up goes after the thank-you, as before", async ({ page }) => {
    await start(page);
    await rating(page, { ...PENDING, askBooked: false, googleReviewUrl: null });
    await page.goto("/terms");
    const dlg = page.getByRole("dialog");
    for (const k of ["service", "bike"]) await dlg.locator(`[id$="-e1-${k}"] .rg-scale button`, { hasText: /^10$/ }).click();
    await dlg.locator("button[type=submit]").click();
    await expect(dlg.getByRole("status")).toHaveText("Thanks for rating your ride.");
    await expect(dlg.getByRole("link", { name: "Review MicroMobility on Google" })).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 5000 });
  });
});

test("the rider's next ticket says what the team promised and the code it gave", async ({ page }) => {
  await start(page, { cookie: true, care: { mine: [{ reply: "Sorry about the seat.", replied_at: "2026-12-01T10:00:00Z", remedy: "half", remedy_code: "CR7K2M9Q", promise: "Hold a Hybrid M", remedy_used_at: null }] } });
  await page.goto("/bookings");
  const line = page.locator(".tk-care");
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("From our team");
  await expect(line).toContainText("Hold a Hybrid M");
  await expect(line).toContainText("Code CR7K2M9Q: half price");
  // on the soonest ticket ahead
  await expect(page.locator(".tk-card").first().locator(".tk-care")).toHaveCount(1);
});

test("Experiences says last month's share of 9s and 10s", async ({ page }) => {
  await start(page);
  await page.goto("/experiences");
  await expect(page.locator(".xp-score")).toHaveText("94% of riders gave us 9 or 10 last month · from 180 ratings");
});

test.describe("the rebuilt Experiences", () => {
  test.use({ storageState: XP_V2 });
  test("say it under the list's heading; the booking app's Home has no such line (the owner, 2026-12-20)", async ({ page }) => {
    await start(page);
    await page.goto("/experiences?view=list");
    await expect(page.locator(".xpl-score")).toHaveText("94% of riders gave us 9 or 10 last month · from 180 ratings");
    await page.goto("/experiences");
    await expect(page.locator(".xh")).toBeVisible();
    await expect(page.locator(".xpl-score")).toHaveCount(0);
  });
});
