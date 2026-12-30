import { expect, test, type Page, type Route } from "@playwright/test";
import { XP_V2 } from "../xp-state";

// The kinds with questions of their own, booked on the website (the owner's pick XB02-A, 2026-12-01: "every kind books
// on the website"), walked end to end against the stub database (stub-booking-db.mjs): each kind's own step inside the
// rebuilt booking steps at /experiences/<kind>/<date>/book, its review, its booked screen and ticket, its refusals, and
// what reached the database. One rider, Sara Khalid, a Community member, female, born 1994, with an emergency contact.
// Nothing real is read or written. XP_SHOTS=<folder> saves phone screenshots of each step (made-up names only).
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8796}`;
const pad = (n: number) => String(n).padStart(2, "0");
/** The day `n` days from today in Riyadh, as the stub counts it. */
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const SARA = { id: "c-test", name: "Sara Khalid", email: "sara@example.com", phone: "+966500000001", height: 168, type_preference: "Hybrid", birth_date: "1994-03-02",
  country: "Saudi Arabia", city: "Jeddah", nationality: "Saudi Arabia", gender: "female", hidden_types: null, default_pay: null };
const DEFE = () => `/experiences/defe-run/${day(11)}/book`;
const KTRI = () => `/experiences/kaust-triathlon/${day(13)}/book`;
const PETROMIN = () => `/experiences/petromin/${day(10)}/book`;
const RUNHER = () => `/experiences/run-for-her/${day(12)}/book`;

/** The stub's scene and a signed-in browser. `asks`: the layout's pop-ups that the test wants for real (the race
 *  question after a DEFE booking); every other one is answered as already done. */
async function scene(page: Page, s: Record<string, unknown> = {}, o: { signedIn?: boolean; asks?: string[] } = {}) {
  const signedIn = o.signedIn !== false;
  await page.request.post(`${STUB}/__reset`);
  if (Object.keys(s).length) await page.request.post(`${STUB}/__scene`, { data: s });
  const base = test.info().project.use.baseURL as string;
  if (signedIn) await page.context().addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }]);
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  // the emergency check-up is answered as done; a contact changed on a step is saved for real
  await page.route("**/api/account/emergency", (r) => (r.request().method() === "GET" ? json(r, { signedIn, need: false, two: true }) : r.continue()));
  await page.route("**/api/account/sport", (r) => json(r, { signedIn, need: false }));
  await page.route("**/api/account/birthday", (r) => json(r, { signedIn, on: false }));
  for (const p of ["pending-waiver", "pending-share", "pending-race-reg", "pending-club", "pending-rating"]) {
    if (!o.asks?.includes(p)) await page.route(`**/api/account/${p}*`, (r) => json(r, { signedIn, pending: null }));
  }
  await page.route("**/api/google-wallet**", (r) => json(r, { ok: false }, 501));
}
type Write = { fn: string; a: Record<string, unknown> };
type Stub = { bookings: Record<string, unknown>[]; writes: Write[]; profile: Record<string, unknown>; emergency: Record<string, unknown> | null };
const state = async (page: Page) => (await (await page.request.get(`${STUB}/__state`)).json()) as Stub;
const wrote = async (page: Page, fn: string) => (await state(page)).writes.filter((w) => w.fn === fn).map((w) => w.a);
const entries = async (page: Page) => (await wrote(page, "customer_create_booking"))[0].p_entries as Record<string, unknown>[];
const phone = () => test.info().project.name === "phone";
const barFixed = (page: Page) => page.evaluate(() => { const el = document.querySelector(".xpb-bar"); return !!el && getComputedStyle(el).position === "fixed"; });
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
/** A phone screenshot of the step on screen, when XP_SHOTS names a folder. */
async function shot(page: Page, name: string) {
  if (!process.env.XP_SHOTS || !phone()) return;
  await page.waitForTimeout(250);
  // the steps themselves, whole, without the site's footer; a pop-up is caught as the screen shows it
  if (await page.locator(".bk-backdrop, .rr-gate").count()) await page.screenshot({ path: `${process.env.XP_SHOTS}/kinds-${name}.jpg`, type: "jpeg", quality: 72 });
  else await page.locator(".xp-book").screenshot({ path: `${process.env.XP_SHOTS}/kinds-${name}.jpg`, type: "jpeg", quality: 72 });
}
/** Every control on the screen is 44 px or taller to the touch, and no text is under 12 px (XG17). */
async function sizes(page: Page) {
  return page.evaluate(() => {
    const seen = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
    const small: string[] = [];
    for (const el of document.querySelectorAll(".xs.bk :is(button, a[href], input:not([type=checkbox]), select, textarea)")) {
      if (!seen(el)) continue;
      const box = (el.closest(".bk-agree, label.xpb-k-tick") ?? el).getBoundingClientRect();
      if (box.height < 43.5) small.push(`${el.tagName}.${el.className} ${Math.round(box.height)}px`);
    }
    const tiny: string[] = [];
    const walk = document.createTreeWalker(document.querySelector(".xs.bk")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent?.trim() || !seen(el) || el.closest(".mm-sr, .tk-card")) continue;
      if (parseFloat(getComputedStyle(el).fontSize) < 12) tiny.push(`${el.className}: ${n.textContent.trim().slice(0, 20)}`);
    }
    return { small, tiny };
  });
}
/** The words of the booking steps on screen, for the rule that a session without bikes never says ride, rider or bike. */
const stepText = (page: Page) => page.locator(".xs.bk").innerText();
/** What a part of the page says, less the row that says how a booking is cancelled (staff's words, "Free, any time
 *  before the start", on every kind): the rest must never call the KAUST Triathlon's place Free. */
const priceWords = (page: Page, root: string) => page.locator(root).evaluate((el) => {
  const c = el.cloneNode(true) as HTMLElement;
  c.querySelectorAll("[data-row=cancel], [data-fact=cancel]").forEach((x) => x.remove());
  return c.textContent ?? "";
});
const CYCLING = /\b(ride|rides|rider|riders|bike|bikes|cycling)\b/i;

test.use({ storageState: XP_V2 });

// ── The DEFE 5KM Run ────────────────────────────────────────────────────────────────────────────
test.describe("the DEFE 5KM Run", () => {
  test("a member books: runner details from the account, changed in place, review, booked, the race question", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await scene(page, {}, { asks: ["pending-race-reg"] });
    await page.goto(`${DEFE()}?lang=en`);
    await expect(page.locator("h1")).toHaveText("Runner details");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator(".xa-prog ol li")).toHaveText(["Session", "Runner details", "Confirm"]);
    await expect(page.locator(".xpb-sess strong")).toHaveText("DEFE 5KM Run");
    // the facts are labelled rows: everyone runs 5 km, when the kits go out, when the race starts
    const facts = page.locator(".xpb-k > .xpb-kfacts");
    await expect(facts.locator("[data-row=km]")).toHaveText("Distance5 km");
    await expect(facts.locator("[data-row=kit] dt")).toHaveText("Kit collection");
    await expect(facts.locator("[data-row=race] dt")).toHaveText("Race");
    // every detail the account holds is shown, filled in
    await expect(page.locator("#xpb-run-first-in")).toHaveValue("Sara");
    await expect(page.locator("#xpb-run-last-in")).toHaveValue("Khalid");
    await expect(page.locator("#xpb-run-email-in")).toHaveValue("sara@example.com");
    await expect(page.locator("[data-dob] input").nth(2)).toHaveValue("1994");
    await expect(page.locator("#xpb-run-em")).toContainText("Ali Saleh");
    await expect(page.locator("#xpb-run-em")).toContainText("+966500000002");
    expect(await stepText(page)).not.toMatch(CYCLING);
    expect(await noSideScroll(page)).toBe(true);
    expect(await sizes(page)).toEqual({ small: [], tiny: [] });
    if (phone()) expect(await barFixed(page)).toBe(true); // every answer is in: there is something to continue
    await shot(page, "defe-runner-en");
    // a wrong email is said at its box, and nothing is saved
    await page.locator("#xpb-run-email-in").fill("sara@");
    if (phone()) expect(await barFixed(page)).toBe(false);
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-run-email [role=alert]")).toHaveText("That email address doesn’t look right.");
    expect(await wrote(page, "customer_update_profile")).toHaveLength(0);
    // the email and the family name changed, and the emergency contact's number
    await page.locator("#xpb-run-email-in").fill("sara.k@example.com");
    await page.locator("#xpb-run-last-in").fill("Khalid Omar");
    await page.locator("#xpb-run-em").getByRole("button", { name: /Change/ }).click();
    await expect(page.locator("[data-em='1-name']")).toHaveValue("Ali Saleh");
    await page.locator("[data-em='1-phone']").fill("0555000111");
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("h1")).toHaveText("Review and confirm");
    const saved = await wrote(page, "customer_update_profile");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ p_name: "Sara Khalid Omar", p_email: "sara.k@example.com", p_birth_date: "1994-03-02", p_phone: "+966500000001", p_height: 168 });
    expect((await wrote(page, "customer_set_emergency"))[0]).toMatchObject({ p_name: "Ali Saleh", p_phone: "+966555000111", p_relation: "sibling" });
    // the review: the runner, the distance, how it is cancelled; free, so no Pay row and no price
    await expect(page.locator(".bk-rv-name").first()).toContainText("Sara Khalid Omar");
    await expect(page.locator(".xpb-kfacts [data-row=km]")).toHaveText("Distance5 km");
    await expect(page.locator(".xpb-facts [data-row=pay]")).toHaveCount(0);
    await expect(page.locator(".xpb-facts [data-row=cancel]")).toBeVisible();
    expect(await stepText(page)).not.toMatch(CYCLING);
    const book = page.getByRole("button", { name: "Book", exact: true });
    await expect(book).toBeDisabled(); // the waiver first
    await shot(page, "defe-review-en");
    await page.locator("#bk-wv-cb").check();
    await book.click();
    await expect(page.locator("h1")).toHaveText("You’re booked");
    // what reached the database: one place, no bike, 5 km, the activity waiver
    const e = await entries(page);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ session_id: "t-df", name: "Sara Khalid Omar", type_preference: "None", size: "", height: null, run_km: 5, status: "waiting", waiver_version: "activity-2026-11-v4" });
    expect(e[0]).not.toHaveProperty("share_ok");
    expect(e[0]).not.toHaveProperty("approval");
    // the ticket, and the race question the moment the place is booked
    await expect(page.locator(".tk-card")).toHaveCount(1);
    const ask = page.locator(".rr-gate");
    await expect(ask).toBeVisible();
    await expect(ask).toContainText("Have you registered for the race?");
    await shot(page, "defe-race-ask-en");
    await ask.getByRole("button", { name: "Yes" }).click();
    await expect(ask).toHaveCount(0);
    expect((await wrote(page, "customer_set_race_reg"))[0]).toMatchObject({ p_answer: "yes" });
    expect(await stepText(page)).not.toMatch(/\b(rider|riders|bike|bikes)\b/i);
    await shot(page, "defe-booked-en");
    expect(errors).toEqual([]);
  });

  test("an account without an email is asked for it, and the server refuses a booking that skips the step", async ({ page }) => {
    await scene(page, { profile: { ...SARA, email: "" } });
    await page.goto(`${DEFE()}?lang=en`);
    await expect(page.locator("h1")).toHaveText("Runner details");
    await expect(page.locator("#xpb-run-email-in")).toHaveValue("");
    if (phone()) expect(await barFixed(page)).toBe(false); // an answer is missing: nothing to continue yet
    // straight to the booking route, as a page that skipped the step would: the server reads the account itself
    const base = test.info().project.use.baseURL as string;
    const r = await page.request.post("/api/booking", {
      headers: { origin: base, "content-type": "application/json" },
      data: { sessionId: "t-df", riders: [{ name: "", height: "", type: "" }], group: null, addons: [], promo: null, waiver: true, seatOnly: true, lang: "en" },
    });
    expect(r.status()).toBe(409);
    expect(await r.json()).toMatchObject({ ok: false, error: "run_details" });
    expect(await wrote(page, "customer_create_booking")).toHaveLength(0);
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-run-email [role=alert]")).toBeVisible();
    await expect(page.locator("h1")).toHaveText("Runner details");
  });

  test("not a Community member: the members' pop-up, and no step", async ({ page }) => {
    await scene(page, { member: false });
    await page.goto(`${DEFE()}?lang=en`);
    const pop = page.getByRole("dialog");
    await expect(pop).toContainText("Community members only");
    await expect(pop.getByRole("link", { name: /Apply/ })).toBeVisible();
    await expect(page.locator("[data-kind-step]")).toHaveCount(0);
    await expect(page.locator(".xs.bk")).toHaveAttribute("data-view", "blocked");
  });

  test("one place per account: an account that holds a place is told so, and the server refuses a second", async ({ page }) => {
    await scene(page, { bookings: [{ id: "b-0", session_id: "t-df", session_date: day(11), session_day: "", status: "waiting", customer_id: "c-test", name: "Sara Khalid", type_preference: "None", price: 0, paid: false, queue_num: 4, run_km: 5, race_reg: "yes" }] });
    await page.goto(`${DEFE()}?lang=en`);
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("h1")).toHaveText("Review and confirm");
    await expect(page.locator(".bk-already")).toContainText("You already have a booking for this session.");
    await expect(page.getByRole("button", { name: "Book", exact: true })).toHaveCount(0);
    const base = test.info().project.use.baseURL as string;
    const r = await page.request.post("/api/booking", {
      headers: { origin: base, "content-type": "application/json" },
      data: { sessionId: "t-df", riders: [{ name: "", height: "", type: "" }], group: null, addons: [], promo: null, waiver: true, seatOnly: true, lang: "en" },
    });
    expect(await r.json()).toMatchObject({ ok: false, error: "already" });
    expect(await wrote(page, "customer_create_booking")).toHaveLength(0);
  });
});

// ── Run for Her ─────────────────────────────────────────────────────────────────────────────────
test.describe("Run for Her", () => {
  test("a member books: the distance, the agreement to share her details, review, booked", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await scene(page);
    await page.goto(`${RUNHER()}?lang=en`);
    await expect(page.locator("h1")).toHaveText("Runner details");
    await expect(page.locator(".xpb-head .xpb-strip strong")).toHaveText("Run for Her");
    await expect(page.locator(".xpb-k > .xpb-kfacts [data-row=age]")).toHaveText("Age18 and over on race day");
    // the account lacks nothing, so only the distance is asked; the emergency contact is a fact with Change
    await expect(page.locator("#xpb-run-first-in, #xpb-run-email-in, [data-dob]")).toHaveCount(0);
    await expect(page.locator("#xpb-run-em")).toContainText("Ali Saleh");
    const kms = page.getByRole("radiogroup", { name: "Distance" }).getByRole("radio");
    await expect(kms).toHaveText(["3 km", "5 km"]);
    expect(await stepText(page)).not.toMatch(CYCLING);
    expect(await sizes(page)).toEqual({ small: [], tiny: [] });
    if (phone()) expect(await barFixed(page)).toBe(false); // no distance yet: nothing to continue
    // Continue without a distance says so at the distance
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-run-km [role=alert]")).toHaveText("Pick 3 km or 5 km.");
    await kms.nth(1).click();
    await expect(kms.nth(1)).toHaveAttribute("aria-checked", "true");
    if (phone()) expect(await barFixed(page)).toBe(true);
    await shot(page, "runher-runner-en");
    // the agreement: a centred pop-up that lists what goes to the race's hosts; Back keeps the step
    await page.getByRole("button", { name: "Review booking" }).click();
    const pop = page.getByRole("dialog");
    await expect(pop).toContainText("Sharing your details for the race");
    await expect(pop.locator(".xpb-k-list li")).toHaveText(["Full name", "Email address", "Birth date", "Distance chosen · 5 km", "Emergency contact"]);
    const centred = await pop.evaluate((el) => { const r = el.getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2 && r.bottom < innerHeight - 8; });
    expect(centred).toBe(true);
    const agree = pop.getByRole("button", { name: "Agree and continue" });
    await expect(agree).toBeDisabled();
    await shot(page, "runher-share-en");
    await pop.getByRole("button", { name: "Back" }).click();
    await expect(page.locator("h1")).toHaveText("Runner details");
    await page.getByRole("button", { name: "Review booking" }).click();
    await page.getByRole("dialog").getByRole("checkbox").check();
    await page.getByRole("dialog").getByRole("button", { name: "Agree and continue" }).click();
    await expect(page.locator("h1")).toHaveText("Review and confirm");
    await expect(page.locator(".xpb-kfacts [data-row=km]")).toHaveText("Distance5 km");
    await expect(page.locator(".xpb-facts [data-row=pay]")).toHaveCount(0);
    expect(await stepText(page)).not.toMatch(CYCLING);
    await shot(page, "runher-review-en");
    await page.locator("#bk-wv-cb").check();
    await page.getByRole("button", { name: "Book", exact: true }).click();
    await expect(page.locator("h1")).toHaveText("You’re booked");
    const e = await entries(page);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ session_id: "t-rh", name: "Sara Khalid", type_preference: "None", height: null, run_km: 5, share_ok: true, status: "waiting", waiver_version: "activity-2026-11-v4" });
    expect(await wrote(page, "customer_update_profile")).toHaveLength(0); // nothing was missing, so nothing was saved
    await expect(page.locator(".tk-card")).toHaveCount(1);
    await expect(page.locator(".tk-card")).toContainText("5 km");
    await expect(page.locator(".rr-gate")).toHaveCount(0); // no race question on this run
    await shot(page, "runher-booked-en");
    expect(errors).toEqual([]);
  });

  test("under 18 on the day: told at once and at Continue, and the server refuses", async ({ page }) => {
    await scene(page, { profile: { ...SARA, birth_date: "2010-05-01" } });
    await page.goto(`${RUNHER()}?lang=en`);
    const pop = page.getByRole("dialog");
    await expect(pop).toContainText("For runners 18 and over");
    await expect(pop).toContainText("The birth date on your account says you are under 18.");
    await shot(page, "runher-age-en");
    await pop.getByRole("button", { name: "Got it" }).click();
    await page.getByRole("radiogroup", { name: "Distance" }).getByRole("radio").first().click();
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.getByRole("dialog")).toContainText("For runners 18 and over");
    await expect(page.locator("h1")).toHaveText("Runner details");
    const base = test.info().project.use.baseURL as string;
    const r = await page.request.post("/api/booking", {
      headers: { origin: base, "content-type": "application/json" },
      data: { sessionId: "t-rh", riders: [{ name: "", height: "", type: "" }], group: null, addons: [], promo: null, waiver: true, seatOnly: true, lang: "en", kind: { runKm: 3, share: true } },
    });
    expect(await r.json()).toMatchObject({ ok: false, error: "run_age" });
    expect(await wrote(page, "customer_create_booking")).toHaveLength(0);
  });

  test("an account without a birth date or an email is asked for both, saved on the account; no agreement, no distance: refused", async ({ page }) => {
    await scene(page, { profile: { ...SARA, birth_date: null, email: "" } });
    await page.goto(`${RUNHER()}?lang=en`);
    await expect(page.locator("#xpb-run-email-in")).toHaveValue("");
    await expect(page.locator("[data-dob]")).toBeVisible();
    await expect(page.locator("#xpb-run-first-in")).toHaveCount(0); // the name is on file
    await page.getByRole("radiogroup", { name: "Distance" }).getByRole("radio").first().click();
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-run-email [role=alert]")).toBeVisible();
    await page.locator("#xpb-run-email-in").fill("sara@example.com");
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-run-dob [role=alert]")).toBeVisible();
    // typed in three boxes: a date that is not one is said as the year is left, and Arabic digits are read
    const dob = page.locator("[data-dob] input");
    await dob.nth(0).fill("31"); await dob.nth(1).fill("2"); await dob.nth(2).fill("1994"); await dob.nth(2).blur();
    await expect(page.locator("#xpb-run-dob [role=alert]")).toHaveText("Check the birth date: day, month and year.");
    await dob.nth(1).fill("\u0663"); await dob.nth(0).fill("2");
    await expect(page.locator("#xpb-run-dob [role=alert]")).toHaveCount(0);
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.getByRole("dialog")).toContainText("Sharing your details for the race");
    expect((await wrote(page, "customer_update_profile"))[0]).toMatchObject({ p_name: "Sara Khalid", p_email: "sara@example.com", p_birth_date: "1994-03-02" });
    // the server's own checks, whatever a page sends: no distance, then no agreement
    const base = test.info().project.use.baseURL as string;
    const post = (kind: unknown) => page.request.post("/api/booking", {
      headers: { origin: base, "content-type": "application/json" },
      data: { sessionId: "t-rh", riders: [{ name: "", height: "", type: "" }], group: null, addons: [], promo: null, waiver: true, seatOnly: true, lang: "en", kind },
    });
    expect(await (await post({ runKm: 4, share: true })).json()).toMatchObject({ ok: false, error: "run_km" });
    expect(await (await post({ runKm: 3 })).json()).toMatchObject({ ok: false, error: "share" });
    expect(await wrote(page, "customer_create_booking")).toHaveLength(0);
  });

  test("not a Community member: the members' pop-up, and no step", async ({ page }) => {
    await scene(page, { member: false });
    await page.goto(`${RUNHER()}?lang=en`);
    await expect(page.getByRole("dialog")).toContainText("Community members only");
    await expect(page.locator("[data-kind-step]")).toHaveCount(0);
  });
});

// ── The KAUST Triathlon ─────────────────────────────────────────────────────────────────────────
test.describe("the KAUST Triathlon", () => {
  const post = (page: Page, kind: unknown) => page.request.post("/api/booking", {
    headers: { origin: test.info().project.use.baseURL as string, "content-type": "application/json" },
    data: { sessionId: "t-kt", riders: [{ name: "", height: "", type: "" }], group: null, addons: [], promo: null, waiver: true, seatOnly: true, lang: "en", ...(kind ? { kind } : {}) },
  });
  const race = (page: Page) => page.getByRole("radiogroup", { name: "Pick your race" });

  test("a member books the Sprint with a rented bike: the race, the bike, the promise, review, booked, the race question; never Free", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await scene(page, {}, { asks: ["pending-race-reg"] });
    await page.goto(`${KTRI()}?lang=en`);
    await expect(page.locator("h1")).toHaveText("Your race");
    await expect(page.locator(".xa-prog ol li")).toHaveText(["Session", "Your race", "Confirm"]);
    // the five races, each with its distances, start and entry fee on the organiser's site, and a visitor's place for a member
    await expect(race(page).getByRole("radio")).toHaveCount(6);
    await expect(race(page).locator("[data-opt=oly_team]")).toContainText("Olympic relay team");
    await expect(race(page).locator("[data-opt=spr]")).toContainText("400 m swim · 20 km bike · 5 km run");
    await expect(race(page).locator("[data-opt=spr]")).toContainText("Starts 7:30 AM");
    await expect(race(page).locator("[data-opt=spr] .xpb-k-meta")).toContainText(/Race entry .*250/);
    await expect(race(page).locator("[data-opt=visitor]")).toContainText("Visitor");
    if (phone()) expect(await barFixed(page)).toBe(false);
    // Continue with nothing picked says so at the races
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-tri-race [role=alert]")).toHaveText("Pick your race.");
    await race(page).locator("[data-opt=spr]").click();
    // a race with a bike leg asks about the bike; renting asks the type and the height, which starts from the account's
    const bike = page.getByRole("radiogroup", { name: "Your bike for the race" });
    await bike.getByRole("radio", { name: "Rent a MicroMobility bike" }).click();
    await expect(page.locator("#xpb-tri-h")).toHaveValue("168");
    const types = page.getByRole("radiogroup", { name: "Bike type" }).getByRole("radio");
    await expect(types).toHaveCount(5);
    await types.filter({ hasText: "Road Carbon" }).click();
    const pop = page.getByRole("dialog");
    await expect(pop).toContainText("Subject to availability");
    await pop.getByRole("button", { name: "Got it" }).click();
    await types.filter({ hasText: /^Road/ }).first().click();
    await expect(page.locator(".xpb-kfacts [data-row=collect]")).toContainText("Sharafeyah branch");
    await expect(page.locator(".xpb-kfacts [data-row=report]")).toContainText("6 AM · KAUST Urban Beach");
    await expect(page.locator(".xpb-kfacts [data-row=closes] dt")).toHaveText("Registration closes");
    // the promise to enter the race itself is the last thing asked
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-tri-must [role=alert]")).toHaveText("Tick that you will register and pay on the KAUST Triathlon website.");
    await page.locator("#xpb-tri-must input").check();
    expect(await priceWords(page, ".xs.bk")).not.toMatch(/\bFree\b/);
    expect(await noSideScroll(page)).toBe(true);
    expect(await sizes(page)).toEqual({ small: [], tiny: [] });
    if (phone()) expect(await barFixed(page)).toBe(true);
    await shot(page, "ktri-race-en");
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("h1")).toHaveText("Review and confirm");
    await expect(page.locator(".xpb-kfacts [data-row=race]")).toHaveText("Your raceSprint");
    await expect(page.locator(".xpb-kfacts [data-row=bike]")).toContainText(/Road · 168 cm · .*75.*paid at the Sharafeyah branch/);
    // the place in the group never says a price, nor Free: the race entry is the organiser's
    expect(await priceWords(page, ".xs.bk")).not.toMatch(/\bFree\b/);
    await expect(page.locator(".bk-sum-tot, .xpb-facts [data-row=pay]")).toHaveCount(0);
    await shot(page, "ktri-review-en");
    await page.locator("#bk-wv-cb").check();
    await page.getByRole("button", { name: "Book", exact: true }).click();
    await expect(page.locator("h1")).toHaveText("You’re booked");
    const e = await entries(page);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ session_id: "t-kt", name: "Sara Khalid", type_preference: "Road", height: 168, size: "S", tri_race: "spr", status: "waiting", waiver_version: "activity-2026-11-v4" });
    expect((await wrote(page, "customer_set_tri_race"))[0]).toMatchObject({ p_race: "spr" });
    expect(await wrote(page, "customer_tri_team")).toHaveLength(0);
    // the ticket knows the race, and the race's own registration is asked about at once
    const ask = page.locator(".rr-gate");
    await expect(ask).toContainText("Have you registered through the KAUST Triathlon registration website?");
    await ask.getByRole("button", { name: "Yes" }).click();
    await expect(ask).toHaveCount(0);
    await expect(page.locator(".tk-card")).toContainText("Sprint");
    await shot(page, "ktri-booked-en");
    expect(errors).toEqual([]);
  });

  test("a relay: a teammate's code is read first (wrong code, a leg already taken, the team's own race), two legs at most, and the team is joined with the booking", async ({ page }) => {
    await scene(page, { teams: { "KT-AB12": { race: "spr_team", taken: "swim", n: 1, mates: [{ first: "Noor", legs: "swim" }] } } });
    await page.goto(`${KTRI()}?lang=en`);
    await race(page).locator("[data-opt=oly_team]").click();
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-tri-team [role=alert]")).toHaveText("Start a new team or join one.");
    await page.getByRole("radiogroup", { name: "Your relay team" }).getByRole("radio", { name: "Join a team" }).click();
    await page.locator("#xpb-tri-code").fill("kt-zz99");
    await expect(page.locator("#xpb-tri-code")).toHaveValue("KT-ZZ99");
    const legs = page.getByRole("group", { name: "Your legs" });
    await legs.getByRole("button", { name: "Swim" }).click();
    await page.locator("#xpb-tri-must input").check();
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-tri-team [role=alert]")).toHaveText("No team with that code on this date.");
    await page.locator("#xpb-tri-code").fill("ab12");
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-tri-legs [role=alert]")).toHaveText("A teammate already does that leg.");
    // two legs at most: a third is refused and said, never swapped
    await legs.getByRole("button", { name: "Swim" }).click();
    await legs.getByRole("button", { name: "Bike" }).click();
    await legs.getByRole("button", { name: "Run" }).click();
    await legs.getByRole("button", { name: "Swim" }).click();
    await expect(page.locator("#xpb-tri-legs [role=alert]")).toHaveText("Two legs at most. Untick one first.");
    await expect(legs.locator("[aria-pressed=true]")).toHaveText(["Bike", "Run"]);
    // the bike leg is this teammate's, so the bike is asked
    await page.getByRole("radiogroup", { name: "Your bike for the race" }).getByRole("radio", { name: "I have my own bike" }).click();
    await shot(page, "ktri-relay-en");
    // the team races the Sprint: the race follows it, said once, and Continue then goes on
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("#xpb-tri-team [role=status]")).toHaveText("This team races the Sprint relay team. Your race is set to it.");
    await expect(race(page).locator("[data-opt=spr_team]")).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("h1")).toHaveText("Review and confirm");
    await expect(page.locator(".xpb-kfacts [data-row=race]")).toHaveText("Your raceSprint relay team");
    await expect(page.locator(".xpb-kfacts [data-row=team]")).toHaveText("Relay teamKT-AB12");
    await expect(page.locator(".xpb-kfacts [data-row=legs]")).toHaveText("Your legsBike · Run");
    await expect(page.locator(".xpb-kfacts [data-row=bike]")).toHaveText("Your bikeOwn bike");
    await page.locator("#bk-wv-cb").check();
    await page.getByRole("button", { name: "Book", exact: true }).click();
    await expect(page.locator("h1")).toHaveText("You’re booked");
    expect((await entries(page))[0]).toMatchObject({ tri_race: "spr_team", type_preference: "Own", height: null, size: "" });
    expect((await wrote(page, "customer_tri_team"))[0]).toMatchObject({ p_op: "join", p_code: "KT-AB12", p_legs: "bike,run" });
    await expect(page.locator(".xpb-next [data-row=team]")).toHaveText("Relay teamKT-AB12");
    // a teammate is a first name and their legs on the ticket, nothing more
    await expect(page.locator(".tk-card")).toContainText("Noor");
    expect(await priceWords(page, ".xs.bk")).not.toMatch(/\bFree\b/);
  });

  test("a relay racer starts a new team: no bike asked without the bike leg, and the code comes with the booking", async ({ page }) => {
    await scene(page);
    await page.goto(`${KTRI()}?lang=en`);
    await race(page).locator("[data-opt=oly_team]").click();
    await page.getByRole("radiogroup", { name: "Your relay team" }).getByRole("radio", { name: "Start a new team" }).click();
    await page.getByRole("group", { name: "Your legs" }).getByRole("button", { name: "Run" }).click();
    await expect(page.locator("#xpb-tri-bike")).toHaveCount(0);
    await page.locator("#xpb-tri-must input").check();
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("h1")).toHaveText("Review and confirm");
    await page.locator("#bk-wv-cb").check();
    await page.getByRole("button", { name: "Book", exact: true }).click();
    await expect(page.locator("h1")).toHaveText("You’re booked");
    expect((await entries(page))[0]).toMatchObject({ tri_race: "oly_team", type_preference: "None", height: null });
    expect((await wrote(page, "customer_tri_team"))[0]).toMatchObject({ p_op: "new", p_code: null, p_legs: "run" });
    await expect(page.locator(".xpb-next [data-row=team]")).toHaveText("Relay teamKT-7QX4");
  });

  test("a member comes as a visitor: no bike, no promise, no race question", async ({ page }) => {
    await scene(page, {}, { asks: ["pending-race-reg"] });
    await page.goto(`${KTRI()}?lang=en`);
    await race(page).locator("[data-opt=visitor]").click();
    await expect(page.locator("#xpb-tri-bike, #xpb-tri-must, #xpb-tri-team")).toHaveCount(0);
    await expect(page.locator(".xpb-kfacts [data-row=closes]")).toHaveCount(0);
    await shot(page, "ktri-visitor-en");
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator(".xpb-kfacts [data-row=race]")).toHaveText("Coming asComing to watch and cheer");
    await page.locator("#bk-wv-cb").check();
    await page.getByRole("button", { name: "Book", exact: true }).click();
    await expect(page.locator("h1")).toHaveText("You’re booked");
    expect((await entries(page))[0]).toMatchObject({ tri_race: "visitor", type_preference: "Own", height: null, size: "" });
    expect(await wrote(page, "customer_set_tri_race")).toHaveLength(0);
    await expect(page.locator(".tk-card")).toContainText("Coming to watch and cheer");
    await page.waitForTimeout(600);
    await expect(page.locator(".rr-gate")).toHaveCount(0);
  });

  test("anyone but a member is sent to the race's own registration, and the server takes no booking that skips the step", async ({ page }) => {
    await scene(page, { member: false });
    const r = await page.request.get(`${KTRI()}?lang=en`, { maxRedirects: 0 });
    expect(r.status()).toBe(307);
    expect(r.headers().location).toBe("https://rec.coastline-fm.com/events/kaust-triathlon-2026/register");
    expect(await (await post(page, { tri: { race: "spr", bike: "own", must: true } })).json()).toMatchObject({ ok: false, error: "members" });
    await scene(page);
    // a member's request without the step's answers, with a rental no height sizes, or without the promise
    expect(await (await post(page, null)).json()).toMatchObject({ ok: false, error: "invalid" });
    expect(await (await post(page, { tri: { race: "spr", bike: "rent", type: "Road", height: "40", must: true } })).json()).toMatchObject({ ok: false, error: "invalid" });
    expect(await (await post(page, { tri: { race: "oly", bike: "own", must: false } })).json()).toMatchObject({ ok: false, error: "invalid" });
    expect(await (await post(page, { tri: { race: "oly_team", team: "join", code: "!!", legs: ["run"], must: true } })).json()).toMatchObject({ ok: false, error: "invalid" });
    expect(await wrote(page, "customer_create_booking")).toHaveLength(0);
  });

  test("its page says the race entry fees and never the word Free", async ({ page }) => {
    await scene(page);
    await page.goto(`/experiences/kaust-triathlon/${day(13)}?lang=en`);
    await expect(page.locator("[data-fact=fees]")).toContainText(/Individual SAR 250 · Relay team SAR 600 · Future Champs SAR 30/);
    await expect(page.locator("[data-fact=races]")).toContainText("Olympic 6:30 AM");
    expect(await priceWords(page, ".xpk")).not.toMatch(/\bFree\b/);
    await expect(page.locator("[data-fact=price]")).toHaveCount(0);
    // who it is for is said in the booking app's own words, never "Everyone" on a members' date
    await expect(page.locator("[data-fact=who]")).toContainText("Community members book a place in our group.");
    // its Book is the site's own steps
    await expect(page.locator(`a[href*="/experiences/kaust-triathlon/${day(13)}/book"]`).first()).toBeVisible();
  });
});

// ── A Petromin night ────────────────────────────────────────────────────────────────────────────
test.describe("a Petromin night", () => {
  const HOLDER = { member: false, petromin: true };
  const INVITE = /stubdb\.supabase\.co\/storage\/v1\/object\/public\/photos\/p\/pminv-test\.jpg/;
  const PIXEL = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");
  const post = (page: Page, riders: unknown[]) => page.request.post("/api/booking", {
    headers: { origin: test.info().project.use.baseURL as string, "content-type": "application/json" },
    data: { sessionId: "t-pm", riders, group: null, addons: [], promo: null, waiver: true, seatOnly: true, lang: "en" },
  });

  test("a tag holder books for two: a guest on their own bike, Road Carbon offered, the invitation before the booking, paid at the booth", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await scene(page, HOLDER);
    await page.route(INVITE, (r) => r.fulfill({ status: 200, contentType: "image/jpeg", body: PIXEL }));
    await page.goto(`${PETROMIN()}?lang=en`);
    await expect(page.locator("h1")).toHaveText("Rider details");
    await expect(page.locator(".xpb-head .xpb-strip strong")).toHaveText("Petromin");
    await expect(page.locator(".xs.bk")).not.toHaveAttribute("data-view", "blocked"); // a holder is not asked to join the Community
    // Road Carbon is offered on a Petromin night, and so is the rider's own bike
    const you = page.locator('.xpb-rd[data-rider="you"]');
    await expect(you.locator('.bk-pill[data-ty="Road Carbon"] .bk-pill-p')).toContainText("250");
    await you.locator('.bk-pill[data-ty="Road Carbon"]').click();
    // the account and one guest: the party stops at two
    const add = page.getByRole("button", { name: "Add rider" });
    await add.click();
    await page.locator("#bk-name-in-1").fill("Omar Khalid");
    await page.locator("#bk-h-1").fill("180");
    await page.locator('#bk-rb-1 .bk-pill[data-ty="Own"]').click();
    await expect(add).toBeDisabled();
    expect(await noSideScroll(page)).toBe(true);
    await shot(page, "petromin-riders-en");
    await page.getByRole("button", { name: "Review booking" }).click();
    await expect(page.locator("h1")).toHaveText("Review and confirm");
    await expect(page.locator(".xpb-facts [data-row=pay]")).toHaveText("PayAt the booth, on arrival");
    await expect(page.locator(".bk-sum-tot")).toContainText("250");
    await shot(page, "petromin-review-en");
    await page.locator("#bk-wv-cb").check();
    await page.getByRole("button", { name: "Book", exact: true }).click();
    // Petromin's invitation into the circuit, centred, before anything is sent; Continue books
    const pop = page.getByRole("dialog");
    await expect(pop).toContainText("Your Petromin invitation");
    await expect(pop.locator("img.xpb-inv-img")).toBeVisible();
    await expect(pop.getByRole("link", { name: "Save the invitation" })).toHaveAttribute("href", INVITE);
    expect(await wrote(page, "customer_create_booking")).toHaveLength(0);
    const centred = await pop.evaluate((el) => { const r = el.getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2 && r.bottom < innerHeight - 8; });
    expect(centred).toBe(true);
    await shot(page, "petromin-invite-en");
    await pop.getByRole("button", { name: "Continue" }).click();
    await expect(page.locator("h1")).toHaveText("You’re booked");
    const e = await entries(page);
    expect(e.map((x) => [x.name, x.type_preference, x.height, x.session_id, x.waiver_version])).toEqual([
      ["Sara Khalid", "Road Carbon", 168, "t-pm", "2026-11-v4"], ["Omar Khalid", "Own", 180, "t-pm", "2026-11-v4"],
    ]);
    expect(e[0]).not.toHaveProperty("approval");
    // what is paid at the booth is the rented bike; the invitation stays within reach; a ticket each
    await expect(page.locator(".xpb-next [data-row=pay]")).toContainText("250");
    await expect(page.locator(".xpb-next [data-row=invite] a")).toHaveAttribute("href", INVITE);
    await expect(page.locator(".tk-card")).toHaveCount(2);
    await expect(page.locator(".tk-card [data-pminv] a").first()).toHaveAttribute("href", INVITE);
    await shot(page, "petromin-booked-en");
    expect(errors).toEqual([]);
  });

  test("not a tag holder: no page, and the server takes no booking; a party past the night's cap is refused", async ({ page }) => {
    await scene(page, { member: false, petromin: false });
    for (const url of [`/experiences/petromin/${day(10)}`, PETROMIN()]) expect((await page.goto(url))?.status(), url).toBe(404);
    const one = [{ name: "", height: "168", type: "Road" }];
    expect(await (await post(page, one)).json()).toMatchObject({ ok: false, error: "members" });
    await scene(page, HOLDER);
    const three = [...one, { name: "Omar Khalid", height: "180", type: "Road" }, { name: "Noor Ali", height: "170", type: "Hybrid" }];
    const r = await post(page, three);
    expect(await r.json()).toMatchObject({ ok: false, error: "group_cap" });
    expect(await wrote(page, "customer_create_booking")).toHaveLength(0);
    // the database's own cap, worded as the booking app words it
    // (on a database without saved riders the party is counted and typed, as it always was: a party of two at most)
    await scene(page, { ...HOLDER, refuse: "GROUP_CAP", ridersOff: true });
    await page.goto(`${PETROMIN()}?lang=en`);
    const more = page.locator(".sx6-party-row").first().getByRole("button", { name: "One adult more" });
    await more.click();
    await expect(more).toBeDisabled();
    await page.locator(".sx6-party-row").first().getByRole("button", { name: "One adult fewer" }).click();
    await page.locator('.bk-pill[data-ty="Road"]').first().click();
    await page.getByRole("button", { name: "Review booking" }).click();
    await page.locator("#bk-wv-cb").check();
    await page.getByRole("button", { name: "Book", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Skip" }).click(); // either button of the invitation books
    await expect(page.locator(".bk-err")).toHaveText("Up to 2 riders per booking on this ride.");
  });
});

test("Arabic: the DEFE run's step mirrors, in Arabic words with Western digits", async ({ page }) => {
  await scene(page);
  await page.goto(`${DEFE()}?lang=ar`);
  await expect(page.locator("h1")).toHaveText("بيانات العدّاء");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".xpb-k > .xpb-kfacts [data-row=km]")).toHaveText("المسافة5 كم");
  const text = await stepText(page);
  expect(text).not.toMatch(/[٠-٩]/); // Western digits
  expect(text).not.toMatch(/Runner details|Distance|First Name|Emergency contact/);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "defe-runner-ar");
});
