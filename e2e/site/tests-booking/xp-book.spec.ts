import { expect, test, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { XP_V2 } from "../xp-state";

// The rebuilt booking steps at /experiences/<kind>/<date>/book (the owner's picks of 2026-12-01), walked end to end
// against the stub database (stub-booking-db.mjs: a circuit night in 3 days, a Saturday Social Ride for members in 2, a
// men-only pool session in 4, yoga in 5; one rider, Sara Khalid, a Community member, female, 168 cm). One set of steps
// (XK01-B): no date step, a line that names the session, one h1 a step. A visitor who is not signed in makes an
// account, or signs in, inside the steps with no page change (XK02-B). A circuit night's riders are ticked from the
// ones the account keeps (XK03-B). The review says where it is paid and how it is cancelled (XK04-B). The bar is fixed
// to a phone's bottom only while there is something to continue, and steps aside for the keyboard (XB04-C). The booked
// screen says what happens next (XA01-B). Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8796}`;
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const pad = (n: number) => String(n).padStart(2, "0");
/** The day `n` days from today in Riyadh, as the stub counts it. */
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const JCC = () => `/experiences/open-sports-day/${day(3)}/book`;
const OMAR = { id: "7b0c1e52-4a11-4c1b-9a53-0d1f6f2a9c11", name: "Omar Khalid", height_cm: 180, bike_type: "Mountain" };

async function scene(page: Page, s: Record<string, unknown> = {}, signedIn = true) {
  await page.request.post(`${STUB}/__reset`);
  if (Object.keys(s).length) await page.request.post(`${STUB}/__scene`, { data: s });
  const base = test.info().project.use.baseURL as string;
  if (signedIn) await page.context().addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }]);
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  // the pop-ups the layout asks of a signed-in rider, answered as already done
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn, need: false, two: true }));
  await page.route("**/api/account/sport", (r) => json(r, { signedIn, need: false }));
  await page.route("**/api/account/birthday", (r) => json(r, { signedIn, on: false }));
  for (const p of ["pending-waiver", "pending-share", "pending-race-reg", "pending-club", "pending-rating"]) await page.route(`**/api/account/${p}*`, (r) => json(r, { signedIn, pending: null }));
  await page.route("**/api/google-wallet**", (r) => json(r, { ok: false }, 501));
}
type Stub = { bookings: Record<string, unknown>[]; riders: Record<string, unknown>[]; writes: { fn: string; a: Record<string, unknown> }[]; emergency: Record<string, unknown> | null; consents: Record<string, unknown> | null };
const state = async (page: Page) => (await (await page.request.get(`${STUB}/__state`)).json()) as Stub;
const entries = async (page: Page) => (await state(page)).writes.find((w) => w.fn === "customer_create_booking")!.a.p_entries as Record<string, unknown>[];
async function axe(page: Page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run(d: Element, o: object): Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } };
    const r = await w.axe.run(document.querySelector(".xs.bk")!, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id} x${v.nodes.length}`);
  });
}
/** The steps as a screen reader hears them, where the strip shows the count alone. */
const steps = (page: Page) => page.locator(".xpb-head .mm-sr[data-step]");
const phone = () => test.info().project.name === "phone";
/** Whether the bar is fixed to the screen's bottom right now. */
const barFixed = (page: Page) => page.evaluate(() => { const el = document.querySelector(".xpb-bar"); return !!el && getComputedStyle(el).position === "fixed"; });
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
/** Every control on the screen is 44 px or taller to the touch, and no text is under 12 px (XG17). */
async function sizes(page: Page) {
  return page.evaluate(() => {
    const seen = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
    const small: string[] = [];
    for (const el of document.querySelectorAll(".xs.bk :is(button, a[href], input:not([type=checkbox]), select, textarea)")) {
      if (!seen(el) || (el.tagName === "A" && el.closest(".su-tick"))) continue; // the Privacy Notice's link inside its sentence is text, not a control
      // a tick box is reached through its row: the row is the target
      const box = (el.closest(".xpb-rd-tick, .bk-agree, .su-tick") ?? el).getBoundingClientRect();
      if (box.height < 43.5) small.push(`${el.tagName}.${el.className} ${Math.round(box.height)}px`);
    }
    for (const el of document.querySelectorAll(".xs.bk input[type=checkbox]")) {
      if (!seen(el)) continue;
      const row = el.closest(".xpb-rd-tick, .bk-agree, .su-tick, label");
      if (!row || row.getBoundingClientRect().height < 43.5) small.push(`tick ${Math.round(row?.getBoundingClientRect().height ?? 0)}px`);
    }
    const tiny: string[] = [];
    const walk = document.createTreeWalker(document.querySelector(".xs.bk")!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent?.trim() || !seen(el) || el.closest(".mm-sr, .tk-card")) continue; // the ticket keeps its own look
      if (parseFloat(getComputedStyle(el).fontSize) < 12) tiny.push(`${el.className}: ${n.textContent.trim().slice(0, 20)}`);
    }
    return { small, tiny };
  });
}
/** A mark on the page that a page load would wipe: still there means the steps went on in place. */
const mark = (page: Page) => page.evaluate(() => { (window as unknown as { xpStay?: number }).xpStay = 1; });
const stayed = (page: Page) => page.evaluate(() => (window as unknown as { xpStay?: number }).xpStay === 1);

test.use({ storageState: XP_V2 });

test("a circuit night for two, one saved rider ticked and one added in place: riders, review, booked", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await scene(page, { riders: [OMAR] });
  await page.goto(`${JCC()}?lang=en`);
  // one set of steps, headed by the session's own strip: its name, day and time and Change, the count of the steps from the
  // date picked on the event page (step one); the step's heading is the one h1, for a screen reader
  await expect(page.locator("h1")).toHaveText("Rider details");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page).toHaveTitle(/^Riders · Open Sports Day · MicroMobility/);
  await expect(page.locator(".bk-stepper, .sc-list, .sx6-party")).toHaveCount(0);
  await expect(steps(page)).toHaveAttribute("aria-label", "Step 2 of 3");
  await expect(steps(page).locator("li")).toHaveText(["Ride", "Riders", "Confirm"]);
  await expect(steps(page).locator("li[aria-current=step]")).toHaveText("Riders");
  const sess = page.locator(phone() ? ".xpb-head .xpb-strip" : ".bk-side > .xpb-strip"); // a computer has it on the booking's card
  await expect(sess.locator(".xpb-strip-p")).toHaveText("2 of 3");
  await expect(sess).toContainText("Open Sports Day");
  await expect(sess).toContainText("8 PM – 10 PM");
  const y = day(3).slice(0, 4);
  if (y === day(0).slice(0, 4)) await expect(sess).not.toContainText(/20\d\d/); // the day without the year, while it is this one
  else await expect(sess).toContainText(y);
  await expect(sess.getByRole("link", { name: "Change" })).toHaveAttribute("href", "/experiences/open-sports-day");

  // the account holder leads, ticked, with their saved height; the saved rider waits unticked with theirs and their usual bike
  const you = page.locator('.xpb-rd[data-rider="you"]');
  const omar = page.locator(`.xpb-rd[data-rider="${OMAR.id}"]`);
  await expect(you.locator("input[type=checkbox]")).toBeChecked();
  await expect(you.locator(".xpb-rd-m")).toHaveText("168 cm");
  await expect(omar.locator("input[type=checkbox]")).not.toBeChecked();
  await expect(omar.locator(".xpb-rd-m")).toHaveText("180 cm · Mountain");
  // never a frame size
  await expect(page.locator(".xs.bk")).not.toContainText(/\b(XS|XL|size)\b/i);
  // nothing to continue yet (the account holder has no bike type): the bar is a plain row in the page
  expect(await barFixed(page)).toBe(false);
  // no bike type is picked for anyone who must choose
  await expect(you.locator('.bk-pill[aria-checked="true"]')).toHaveCount(0);
  await expect(you.locator(".bk-pill-n")).not.toContainText(["No preference"]);
  await expect(you.locator('.bk-pill[data-ty="Hybrid"] .bk-pill-p')).toContainText("57.50"); // the price on the pill's second line
  expect(await sizes(page)).toEqual({ small: [], tiny: [] });

  // this booking is for the saved rider and a new one: the account holder steps out, the saved rider is ticked
  await you.locator("input[type=checkbox]").uncheck();
  await expect(page.locator(".bk-foot .bk-btn")).toBeDisabled(); // nobody is coming: nothing to review
  await omar.locator("input[type=checkbox]").check();
  await expect(omar.locator(".xpb-rd-p")).toContainText("57.50");
  // every answer is in: on a phone the bar is now fixed to the bottom with the running total; never on a computer
  await expect.poll(() => barFixed(page)).toBe(phone());
  await expect(page.locator(".xpb-bar .bk-foot-sum")).toContainText("57.50");

  // a rider added in place: name, height, bike type; a height of 144 cm or under picks the Kids bike
  await page.getByRole("button", { name: "Add rider" }).click();
  await expect.poll(() => barFixed(page)).toBe(false); // an answer is missing again: the bar goes back into the page
  await page.locator("#bk-name-in-1").fill("Lina-Mai Khalid");
  await expect(page.locator("#bk-name-in-1")).toHaveValue("Lina Mai Khalid"); // a dash becomes a space
  await page.locator("#bk-h-1").fill("138");
  await expect(page.locator('#bk-rb-1 .bk-pill[data-ty="Kids"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".xpb-bar .bk-foot-sum")).toContainText("115");
  // the saved rider's row unfolds to their answers for this booking: a road bike tonight
  await omar.getByRole("button", { name: "Change · Omar Khalid" }).click();
  await omar.locator('.bk-pill[data-ty="Road"]').click();
  await expect(omar.locator(".xpb-rd-m")).toHaveText("180 cm · Road");
  await expect(page.locator(".xpb-bar .bk-foot-sum")).toContainText("132.50");
  // one more rider fits the account's three; then the add control rests (XG14)
  await expect(page.getByRole("button", { name: "Add rider" })).toBeEnabled();
  await you.locator("input[type=checkbox]").check();
  await expect(page.getByRole("button", { name: "Add rider" })).toBeDisabled();
  await you.locator("input[type=checkbox]").uncheck();
  expect(await noSideScroll(page)).toBe(true);

  await mark(page);
  await page.locator(".bk-foot .bk-btn").click();
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await expect(page).toHaveTitle(/^Review · Open Sports Day · MicroMobility/);
  // the booking's card: the session, who booked, each rider with type, height and price, then the two fact rows
  const card = page.locator(".bk-card").filter({ has: page.locator(".bk-rv-rider") });
  await expect(card.locator(".bk-rv-rider .bk-rv-name")).toHaveText(["Omar Khalid", "Lina Mai Khalid"]);
  await expect(card.locator(".xpb-by")).toContainText("Sara Khalid"); // somebody else's booking says who made it
  await expect(card.locator('.xpb-facts [data-row="pay"]')).toHaveText("PayAt the booth, on arrival");
  await expect(card.locator('.xpb-facts [data-row="cancel"]')).toHaveText("CancelFree, any time before the start");
  await expect(card.locator(".bk-sum-tot")).toContainText("132.50");
  await expect(page.locator(".bk-paybox")).toHaveCount(0); // no online payment
  // the waiver's tick sits right above Book, and Book rests, silently, until it is ticked
  const book = page.locator(".bk-foot .bk-btn.grow");
  await expect(book).toHaveText("Book");
  await expect(book).toBeDisabled();
  const [tick, button] = await Promise.all([page.locator("#bk-wv-cb").boundingBox(), book.boundingBox()]);
  expect(tick!.y + tick!.height).toBeLessThanOrEqual(button!.y);
  expect(await axe(page)).toEqual([]);
  expect(await sizes(page)).toEqual({ small: [], tiny: [] });
  // a note for the booth, behind its link
  await page.getByRole("button", { name: "Note for the booth" }).click();
  await page.locator("#bk-note-in").fill("First time on a road bike");
  await page.locator("#bk-wv-cb").check();
  await book.click();

  // booked: what happens next as rows, the ticket's own controls once, then the tickets and the two ways on
  await expect(page.locator("h1")).toHaveText("You’re booked");
  expect(await stayed(page)).toBe(true); // no page was loaded on the way
  const next = page.locator(".xpb-next");
  await expect(next.locator('[data-row="pay"]')).toContainText("132.50 at the booth");
  await expect(next.locator('[data-row="collect"] dt')).toHaveText("Collect bikes from");
  await expect(next.locator('[data-row="collect"] dd')).toHaveText(/\d ?PM/);
  await expect(next.locator('[data-row="where"]')).toContainText("Jeddah Corniche Circuit");
  await expect(next.locator('[data-row="where"]').getByRole("link", { name: "Map" })).toHaveAttribute("href", /^https:\/\//);
  await expect(page.locator(".xpb-acts .tk-cal")).toHaveAttribute("download", /^micromobility-\d{8}\.ics$/);
  await expect(page.locator(".xpb-acts .tk-dir")).toHaveAttribute("href", /google\.com\/maps/);
  await expect(page.locator(".tk-card")).toHaveCount(2);
  await expect(page.locator(".tk-card .tk-num").first()).toHaveText(/#\d+/);
  for (const row of await page.locator(".xpb-tickets .tk-actions.tk-go").all()) await expect(row).toBeHidden(); // each control once on this screen
  await expect(page.locator(".xpb-end a")).toHaveText(["My Bookings", "Book another"]);
  await expect(page.locator(".xpb-end a").last()).toHaveAttribute("href", "/experiences");
  expect(await barFixed(page)).toBe(false); // nothing is fixed to the bottom of the booked screen
  expect(await sizes(page)).toEqual({ small: [], tiny: [] });
  expect(await noSideScroll(page)).toBe(true);

  const st = await state(page);
  const made = st.writes.find((w) => w.fn === "customer_create_booking")!.a.p_entries as Record<string, unknown>[];
  expect(made.map((e) => [e.name, e.type_preference, e.height])).toEqual([["Omar Khalid", "Road", 180], ["Lina Mai Khalid", "Kids", 138]]);
  expect(made.every((e) => e.waiver_version === "2026-11-v4" && e.seat_only === true && !("price" in e))).toBe(true);
  // the note is saved on the booking's first row, and only the rider added here is kept on the account
  expect(st.writes.find((w) => w.fn === "booking_note_set")!.a).toMatchObject({ p_booking: st.bookings[0].id, p_note: "First time on a road bike" });
  const kept = st.writes.filter((w) => w.fn === "customer_rider_save");
  expect(kept.map((w) => w.a.p_rider)).toEqual([{ name: "Lina Mai Khalid", height_cm: 138, bike_type: "Kids" }]);
  expect(st.riders.map((r) => [r.name, r.bike_type])).toEqual([["Omar Khalid", "Mountain"], ["Lina Mai Khalid", "Kids"]]); // tonight's road bike is this booking's alone
  expect(errors).toEqual([]);
});

test("on a phone the waiver's tick and Book are in view on the review without scrolling, above nothing; the bar steps aside for the keyboard", async ({ page }) => {
  test.skip(!phone(), "the bar is fixed on a phone alone");
  await scene(page);
  await page.goto(`${JCC()}?lang=en`);
  await page.locator('.bk-pill[data-ty="Hybrid"]').click();
  await expect.poll(() => barFixed(page)).toBe(true);
  // the keyboard up on the riders step (the visual viewport shrinks and a box holds the focus): the bar steps aside
  const keyboard = (up: boolean) => page.evaluate((on) => {
    const h = window.innerHeight - (on ? 320 : 0);
    Object.defineProperty(window, "visualViewport", { configurable: true, value: Object.assign(new EventTarget(), { height: h, width: window.innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 }) });
  }, up);
  await page.getByRole("button", { name: "Change · Height" }).click();
  await keyboard(true);
  await page.locator("#bk-h-0").blur();
  await page.locator("#bk-h-0").focus();
  await expect(page.locator(".xpb-bar")).toBeHidden();
  // and comes back when the keyboard goes
  await keyboard(false);
  await page.locator("#bk-h-0").blur();
  await expect(page.locator(".xpb-bar")).toBeVisible();
  expect(await barFixed(page)).toBe(true);

  await page.locator(".bk-foot .bk-btn").click();
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await expect.poll(() => barFixed(page)).toBe(true);
  // as the review opens, with no scrolling: the tick and Book are both on the screen, the tick right above the button
  const view = page.viewportSize()!;
  const tick = (await page.locator("#bk-wv-cb").boundingBox())!;
  const book = (await page.locator(".bk-foot .bk-btn.grow").boundingBox())!;
  expect(tick.y).toBeGreaterThan(0);
  expect(tick.y + tick.height).toBeLessThanOrEqual(book.y);
  expect(book.y + book.height).toBeLessThanOrEqual(view.height);
  // nothing covers the tick: the topmost thing at its centre is the tick itself
  expect(await page.evaluate(() => { const r = document.getElementById("bk-wv-cb")!.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.id; })).toBe("bk-wv-cb");
  // the page's last lines scroll clear of the bar: the card's foot (the Cancel row) ends above the bar's top
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const [bar, cancel] = await Promise.all([page.locator(".xpb-bar").boundingBox(), page.locator('.xpb-facts [data-row="cancel"]').boundingBox()]);
  expect(cancel!.y + cancel!.height).toBeLessThanOrEqual(bar!.y);
  // typing the note: the bar steps aside again
  await page.getByRole("button", { name: "Note for the booth" }).click();
  await keyboard(true);
  await page.locator("#bk-note-in").blur();
  await page.locator("#bk-note-in").focus();
  await expect(page.locator(".xpb-bar")).toBeHidden();
});

test("the whole path in Arabic: mirrored, Arabic words, Western digits", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await scene(page, { riders: [OMAR] });
  await page.goto(`${JCC()}?lang=ar`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("h1")).toHaveText("بيانات المشاركين");
  await expect(steps(page).locator("li")).toHaveText(["الجولة", "المشاركون", "التأكيد"]);
  await expect(page.locator(".xpb-strip").first()).toContainText("يوم الرياضة المفتوح");
  await expect(page.locator('.xpb-rd[data-rider="you"] .xpb-rd-n')).toHaveText("أنت");
  await expect(page.locator('.xpb-rd[data-rider="you"] .xpb-rd-m')).toHaveText("168 سم");
  await expect(page.getByRole("button", { name: "إضافة مشارك" })).toBeVisible();
  // mirrored: the tick box leads on the right, the row's arrow ends on the left
  const [box, arrow] = await page.locator('.xpb-rd[data-rider="you"]').evaluate((el) => [el.querySelector("input")!.getBoundingClientRect().left, el.querySelector(".xpb-rd-open")!.getBoundingClientRect().left]);
  expect(box).toBeGreaterThan(arrow);
  await page.locator('.bk-pill[data-ty="Hybrid"]').click();
  await page.locator(`.xpb-rd[data-rider="${OMAR.id}"] input[type=checkbox]`).check();
  expect(await page.locator(".xs.bk").innerText()).not.toMatch(/[٠-٩]/);
  expect(await noSideScroll(page)).toBe(true);
  await page.locator(".bk-foot .bk-btn").click();
  await expect(page.locator("h1")).toHaveText("المراجعة والتأكيد");
  await expect(page.locator('.xpb-facts [data-row="pay"]')).toHaveText("الدفععند الكشك، لدى الوصول");
  await expect(page.locator('.xpb-facts [data-row="cancel"]')).toHaveText("الإلغاءمجانًا، في أي وقت قبل البداية");
  expect(await page.locator(".xs.bk").innerText()).not.toMatch(/[٠-٩]/);
  expect(await axe(page)).toEqual([]);
  expect(await noSideScroll(page)).toBe(true);
  await page.locator("#bk-wv-cb").check();
  await page.locator(".bk-foot .bk-btn.grow").click();
  await expect(page.locator("h1")).toHaveText("تم حجزك");
  await expect(page.locator('.xpb-next [data-row="pay"]')).toContainText("115 عند الكشك");
  await expect(page.locator('.xpb-next [data-row="where"] dt')).toHaveText("المكان");
  await expect(page.locator(".xpb-end a")).toHaveText(["حجوزاتي", "حجز آخر"]);
  expect(await page.locator(".xpb-booked").innerText()).not.toMatch(/[٠-٩]/);
  expect((await entries(page)).map((e) => [e.name, e.type_preference])).toEqual([["Sara Khalid", "Hybrid"], ["Omar Khalid", "Mountain"]]);
  expect(errors).toEqual([]);
});

/** The phone's own Back, and the page's address once it stands. */
const back = (page: Page) => page.evaluate(() => { window.setTimeout(() => window.history.back(), 0); });
const stands = (page: Page, path: string) => expect.poll(() => new URL(page.url()).pathname).toBe(path);
test("after a booking the phone's Back opens the date's page once and never the review that was sent, and the next is the page before", async ({ page }) => {
  const night = JCC().replace(/\/book$/, "");
  const book = async () => {
    await expect(page.locator("h1")).toHaveText("Rider details");
    await page.locator('.bk-pill[data-ty="Hybrid"]').click();
    await page.locator(".bk-foot .bk-btn").click();
    await expect(page.locator("h1")).toHaveText("Review and confirm");
    await page.locator("#bk-wv-cb").check();
    await page.locator(".bk-foot .bk-btn.grow").click();
    await expect(page.locator("h1")).toHaveText("You’re booked");
  };
  // the steps opened from the list: the date's page takes their place, with the list right behind it
  await scene(page);
  await page.goto("/experiences?lang=en");
  await page.goto(`${JCC()}?lang=en`);
  await book();
  await back(page);
  await stands(page, night);
  await back(page);
  await stands(page, "/experiences");
  // and from the date's own page, by its Continue: Back returns to it, never to a second copy in front of it
  await scene(page);
  await page.goto("/experiences?lang=en");
  await page.goto(`${night}?lang=en`);
  await page.locator('[data-bar="continue"] a.xa-go').click();
  await book();
  await back(page);
  await stands(page, night);
  await expect(page.locator(".xpk")).toBeVisible();
  await back(page);
  await stands(page, "/experiences");
});

test("the phone's Back goes to the step before with its answers, and with a pop-up open closes that and nothing else", async ({ page }) => {
  await scene(page);
  await page.goto("/experiences?lang=en");
  await page.goto(`${JCC()}?lang=en`);
  const pop = page.getByRole("dialog"), hybrid = page.locator('.bk-pill[data-ty="Hybrid"]');
  await expect(page.locator("h1")).toHaveText("Rider details");
  await mark(page);
  // over the first step: the pop-up closes and the steps stay
  await page.locator(".xpb-tl-i").first().click();
  await expect(pop).toBeVisible();
  await back(page);
  await expect(pop).toHaveCount(0);
  await expect(page.locator("h1")).toHaveText("Rider details");
  await hybrid.click();
  await page.locator(".bk-foot .bk-btn").click();
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  // the waiver read on the review: closed by Back, the review stays; closed by its own button, one Back is the step before
  await page.locator("#bk-wv-l").click();
  await expect(pop).toBeVisible();
  await back(page);
  await expect(pop).toHaveCount(0);
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await page.locator("#bk-wv-l").click();
  await pop.locator(".bk-x").click();
  await expect(pop).toHaveCount(0);
  await back(page);
  await expect(page.locator("h1")).toHaveText("Rider details");
  await expect(page.locator(".xs.bk")).toContainText("168 cm · Hybrid"); // answered: the rider's own row, folded
  expect(await stayed(page)).toBe(true); // no page was loaded on the way
  await back(page);
  await stands(page, "/experiences");
  expect((await state(page)).writes).toEqual([]);
});

test("yoga opens straight on the review: free, so no Pay row before or after, and no cycling words", async ({ page }) => {
  await scene(page);
  await page.goto(`/experiences/yoga/${day(5)}/book?lang=en`);
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await expect(page).toHaveTitle(/^Review · Hatha Yoga for Cyclists · MicroMobility/);
  await expect(page.locator(".xa-prog ol li")).toHaveText(["Session", "Confirm"]); // the date, then the review: no cycling word
  await expect(page.locator(".xa-prog")).toHaveAttribute("aria-label", "Step 2 of 2");
  await expect(page.locator(".xpb-sess")).toContainText("5 PM – 6 PM");
  // a free session: Free for its total, no Pay row, no promo code; how it is cancelled is still said
  await expect(page.locator(".bk-sum-tot")).toContainText("Free");
  await expect(page.locator('.xpb-facts [data-row="pay"]')).toHaveCount(0);
  await expect(page.locator('.xpb-facts [data-row="cancel"]')).toHaveText("CancelFree, any time before the start");
  await expect(page.locator(".bk-promo:not(.xpb-note)")).toHaveCount(0);
  await expect(page.locator(".xs.bk")).not.toContainText(/Complimentary|\bdesk\b/i);
  // no bike at yoga: the screen says participants, never riders, rides or bikes (the session's own name aside)
  const words = (await page.locator(".xs.bk").innerText()).replace(/Hatha Yoga for Cyclists/g, "");
  expect(words).not.toMatch(/\b(riders?|rides?|bikes?|cycling)\b/i);
  await expect(page.locator(".bk-sec")).toContainText("Participants");
  await expect(page.locator(".bk-rv-head .bk-k").first()).toHaveText("Session");
  // the review has something to continue: on a phone its bar is fixed, with the waiver's tick above Book
  expect(await barFixed(page)).toBe(phone());
  const book = page.locator(".bk-foot .bk-btn.grow");
  await expect(book).toBeDisabled();
  await expect(page.locator("#bk-wv-l")).toHaveText("I have read the waiver and agree on behalf of everyone on this booking");
  expect(await axe(page)).toEqual([]);
  await page.locator("#bk-wv-cb").check();
  await book.click();
  await expect(page.locator("h1")).toHaveText("You’re booked");
  await expect(page.locator('.xpb-next [data-row="pay"]')).toHaveCount(0);
  await expect(page.locator(".xpb-booked")).not.toContainText(/at the booth/i);
  await expect(page.locator(".tk-card")).toHaveCount(1);
  expect((await entries(page))[0]).toMatchObject({ session_id: "t-yg", type_preference: "None", waiver_version: "activity-2026-11-v4" });
});

test("a visitor who is not signed in makes an account inside the steps and books, with no page change", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await scene(page, {}, false);
  await page.goto(`${JCC()}?lang=en`);
  // the first step is Your details, in the page: no pop-up, and no bar fixed to the screen (nothing to continue)
  await expect(page.locator("h1")).toHaveText("Your details");
  await expect(page).toHaveTitle(/^Your details · Open Sports Day · MicroMobility/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(steps(page).locator("li")).toHaveText(["Ride", "Your details", "Riders", "Confirm"]);
  await expect(page.locator(".xpb-bar")).toHaveCount(0);
  await expect(page.locator(".xpb-have")).toContainText("Already have an account?");
  expect(await sizes(page)).toEqual({ small: [], tiny: [] });
  expect(await noSideScroll(page)).toBe(true);
  await mark(page);

  // the sign-up's own rules, said under the box, with the keyboard moved to it
  const form = page.locator(".xpb-details form.su-form");
  const go = form.getByRole("button", { name: "Continue" }), head = form.locator("[data-su-head]");
  /** The screen it turned to (2026-12-30); a second press within a moment counts once. */
  const turned = async (said: string) => { await expect(head).toHaveText(said); await page.waitForTimeout(450); };
  const before = await page.evaluate(() => history.length);
  await go.click();
  // every mistake of the screen at once, each under its box (the booking app's UX round, 2026-12-08), the keyboard on the first
  await expect(form.locator('[data-su="first"] + .su-ferr')).toHaveText("Enter a first and last name.");
  await expect(form.locator('[data-su="last"] + .su-ferr')).toHaveText("Enter a first and last name.");
  await expect(form.locator('[data-su="first"]')).toBeFocused();
  await form.locator('[data-su="first"]').fill("Nora");
  await form.locator('[data-su="last"]').fill("Hassan");
  await form.getByRole("button", { name: "Female" }).click();
  await expect(page.locator(".bk-foot .bk-btn2")).toBeVisible(); // out of the booking
  await go.click();
  await turned("Sign-in details 2 of 3");
  await expect(page.locator(".bk-foot .bk-btn2")).toBeHidden(); // one Back at a time: the form's own
  await form.locator('[data-su="phone"]').fill("512345678");
  await form.locator('[data-su="email"]').fill("nora@example.com");
  await form.locator('[data-su="password"]').fill("short");
  await go.click();
  await expect(form.locator(".su-ferr").first()).toHaveText(/at least 8 characters/);
  await form.locator('[data-su="password"]').fill("tr1cky-Horse-88");
  expect(await sizes(page)).toEqual({ small: [], tiny: [] });
  await go.click();
  await turned("Safety 3 of 3");
  expect(await sizes(page)).toEqual({ small: [], tiny: [] });
  expect(await noSideScroll(page)).toBe(true);
  await form.locator('[data-su="height"]').fill("165");
  // the emergency contact is still required before the first booking
  await go.click();
  await expect(form.locator('[data-em="1-name"]')).toBeFocused();
  await form.locator('[data-em="1-name"]').fill("Huda Hassan");
  await form.locator('[data-em="1-phone"]').fill("534567890");
  await form.locator('[data-em="1-rel"]').selectOption("parent");
  // and so is the Privacy Notice's box; ride news stays empty unless ticked
  await go.click();
  await expect(form.locator('[data-su="privacy"]')).toBeFocused();
  await form.locator('[data-su="privacy"]').check();
  await go.click();

  // the account is made and the booking goes on in place, on the riders, with the height just given
  await expect(page.locator("h1")).toHaveText("Rider details");
  // the sign-up's screens left the browser's history: the riders stand on the entry the page was opened with
  expect(await page.evaluate(() => (history.state as { suAt?: number }).suAt)).toBe(0);
  expect(await page.evaluate(() => history.length)).toBeGreaterThan(before);
  expect(await stayed(page)).toBe(true);
  expect(new URL(page.url()).pathname).toBe(JCC());
  await expect(steps(page).locator("li")).toHaveText(["Ride", "Your details", "Riders", "Confirm"]);
  await expect(page.locator('.xpb-rd[data-rider="you"] .xpb-rd-m')).toHaveText("165 cm");
  let st = await state(page);
  expect(st.writes.map((w) => w.fn)).toEqual(["customer_signup", "customer_consents", "customer_set_emergency"]);
  expect(st.writes[0].a).toMatchObject({ p_name: "Nora Hassan", p_email: "nora@example.com", p_phone: "+966512345678", p_height: 165, p_gender: "female" });
  expect(st.consents).toMatchObject({ news: false });
  expect(st.emergency).toMatchObject({ name: "Huda Hassan", relation: "parent" });

  await page.locator('.bk-pill[data-ty="Hybrid"]').click();
  await page.locator(".bk-foot .bk-btn").click();
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await expect(page.locator(".bk-rv-rider .bk-rv-name")).toHaveText(["Nora Hassan"]); // herself: no line of its own for who booked
  await expect(page.locator(".xpb-by")).toHaveCount(0);
  await page.locator("#bk-wv-cb").check();
  await page.locator(".bk-foot .bk-btn.grow").click();
  await expect(page.locator("h1")).toHaveText("You’re booked");
  expect(await stayed(page)).toBe(true);
  st = await state(page);
  expect((await entries(page))[0]).toMatchObject({ session_id: "t-jcc", name: "Nora Hassan", type_preference: "Hybrid", height: 165 });

  // a change made on the booked screen (a locker taken off its ticket, a relay team joined) draws the page again, now for a
  // signed-in rider (the review of 2026-12-25): the screen and its ticket stay, where the steps used to start over
  const again = page.waitForResponse((r) => new URL(r.url()).pathname === JCC() && r.request().headers().rsc === "1");
  await page.evaluate(() => (window as unknown as { next: { router: { refresh(): void } } }).next.router.refresh());
  await (await again).finished();
  await page.waitForTimeout(1000); // the page drawn again is in
  await expect(page.locator("h1")).toHaveText("You’re booked");
  await expect(page.locator(".tk-card")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a wait's ring turns slowly when less motion is asked for, and never stands still like a broken one", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await scene(page);
  await page.goto(`${JCC()}?lang=en`);
  await expect(page.locator("h1")).toBeVisible();
  expect(await page.evaluate(() => {
    const ring = document.createElement("span");
    ring.className = "mm-ring";
    document.querySelector(".xs.bk")!.append(ring);
    const s = getComputedStyle(ring);
    return [s.animationName, s.animationDuration, s.animationIterationCount];
  })).toEqual(["mm-busy", "2.4s", "infinite"]);
});

test("\"Sign in\" at the top of Your details unfolds the sign-in in place, and the booking goes on without losing the address", async ({ page }) => {
  await scene(page, {}, false);
  await page.goto(`${JCC()}?lang=en`);
  await expect(page.locator("h1")).toHaveText("Your details");
  await mark(page);
  const toggle = page.locator(".xpb-have-b");
  await expect(toggle).toHaveText("Sign in");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const form = page.locator(".xpb-signin form");
  // the account form's own look: boxes and a button a thumb can hit, and no line that leads away to /signup
  expect((await form.locator("input").first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(form.getByRole("link", { name: "Create account" })).toHaveCount(0);
  await expect(form.getByRole("button", { name: "Forgot password?" })).toBeVisible();
  await form.getByRole("button", { name: "Sign in" }).click();
  // a missing box is said beside it, tied to it, with the keyboard on it (the booking app's UX round, 2026-12-08)
  await expect(form.locator(".su-ferr")).toHaveText("Enter your phone number."); // Mobile first (the owner, 2026-12-30)
  await expect(form.locator("input").first()).toHaveAttribute("aria-invalid", "true");
  await expect(form.locator("input").first()).toBeFocused();
  // Mobile has the dial-code picker beside the box; an email filled in turns the switch to Email, which has none
  await expect(form.getByRole("button", { name: "Mobile" })).toHaveAttribute("aria-pressed", "true");
  await form.locator("input").first().fill("0551234567");
  await expect(form.locator("select.em-cc")).toBeVisible();
  await form.locator("input").first().fill("sara@example.com");
  await expect(form.locator("select.em-cc")).toHaveCount(0);
  await expect(form.getByRole("button", { name: "Email" })).toHaveAttribute("aria-pressed", "true");
  await form.locator('input[type="password"]').fill("not-the-password");
  await form.getByRole("button", { name: "Sign in" }).click();
  await expect(form.locator(".ac-err")).toHaveText("That email or mobile and password don't match.");
  await form.locator('input[type="password"]').fill("ride-safe-2026");
  await form.getByRole("button", { name: "Sign in" }).click();
  // signed in as Sara: on to the riders, same page, same address
  await expect(page.locator("h1")).toHaveText("Rider details");
  expect(await stayed(page)).toBe(true);
  expect(new URL(page.url()).pathname).toBe(JCC());
  await expect(page.locator('.xpb-rd[data-rider="you"] .xpb-rd-m')).toHaveText("168 cm");
  expect((await state(page)).writes).toEqual([]);
});

test("an account still without an emergency contact that signs in inside the steps is asked for it before it books", async ({ page }) => {
  await scene(page, {}, false);
  // the site's own check-up (every page asks it as it loads): this account owes its emergency contact once signed in
  let signed = false;
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn: signed, need: signed, two: true }));
  await page.goto(`${JCC()}?lang=en`);
  await expect(page.locator("h1")).toHaveText("Your details");
  await mark(page);
  await page.locator(".xpb-have-b").click();
  const form = page.locator(".xpb-signin form");
  await form.locator("input").first().fill("sara@example.com");
  await form.locator('input[type="password"]').fill("ride-safe-2026");
  signed = true;
  await form.getByRole("button", { name: "Sign in" }).click();
  // the page loads again on the same address, signed in, and the check-up's pop-up stands in front of everything
  await expect.poll(() => stayed(page).catch(() => true)).toBe(false);
  expect(new URL(page.url()).pathname).toBe(JCC());
  await expect(page.locator("[data-em=\"1-name\"]")).toBeVisible();
  expect((await state(page)).writes).toEqual([]);
});

test("a members' date says so at once to anyone who is not a member, before Your details, with Apply", async ({ page }) => {
  // not signed in: the pop-up over Your details
  await scene(page, {}, false);
  await page.goto(`/experiences/saturday-ride/${day(2)}/book?lang=en`);
  let pop = page.getByRole("dialog");
  await expect(pop.locator(".bk-pop-title")).toHaveText("Community members only");
  await expect(pop.getByRole("link", { name: "Apply for MicroMobility’s Community Membership" })).toHaveAttribute("href", "/community/registration");
  await pop.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("h1")).toHaveText("Your details"); // a member signs in here
  // signed in and not a member: the pop-up, and the page under it says the same with the one way on
  await scene(page, { member: false });
  await page.goto(`/experiences/saturday-ride/${day(2)}/book?lang=en`);
  pop = page.getByRole("dialog");
  await expect(pop.locator(".bk-pop-title")).toHaveText("Community members only");
  await pop.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("h1")).toHaveText("Community members only");
  await expect(page.locator(".xs.bk").getByRole("link", { name: "Apply for MicroMobility’s Community Membership" })).toHaveAttribute("href", "/community/registration");
  await expect(page.locator(".xpb-bar")).toHaveCount(0);
  expect((await state(page)).writes).toEqual([]);
});

test("a member's Saturday ride takes one rider: no list to tick, the group asked, Reservation received", async ({ page }) => {
  await scene(page, { riders: [OMAR] });
  await page.goto(`/experiences/saturday-ride/${day(2)}/book?lang=en`);
  await expect(page.locator("h1")).toHaveText("Rider details");
  await expect(page.locator(".xpb-riders, .sx6-party")).toHaveCount(0);
  await expect(page.locator(".sx6-fact-v")).toHaveText("168 cm");
  // "Do you own a bike?" in place of the bike types (the owner, 2026-12-11): Yes books her own bike
  await expect(page.locator("#bk-type-l-0")).toHaveText("Do you own a bike?");
  await expect(page.locator('#bk-type-0 .bk-pill[aria-checked="true"]')).toHaveCount(0); // her account's Hybrid answers nothing
  await page.locator('#bk-type-0 .bk-pill[data-ty="Own"]').click();
  await expect(page.locator("#bk-type-0 .bk-note")).toHaveCount(0);
  await page.locator(".bk-foot .bk-btn").click();
  await expect(page.locator(".bk-ferr")).toHaveText("Choose your group");
  await page.locator('.bk-pill[data-g="beg"]').click();
  await page.locator(".bk-foot .bk-btn").click();
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await expect(page.locator('.xpb-facts [data-row="pay"]')).toHaveCount(0); // a free ride
  await page.locator("#bk-wv-cb").check();
  await page.locator(".bk-foot .bk-btn.grow").click();
  await expect(page.locator("h1")).toHaveText("Reservation received");
  await expect(page.locator('.xpb-next [data-row="pay"]')).toHaveCount(0);
  await expect(page.locator('.xpb-next [data-row="gather"]')).toHaveText("Gathering6 AM");
  expect((await entries(page))[0]).toMatchObject({ session_id: "t-sat", ride_group: "beg", approval: "pending", type_preference: "Own" });
});

test("a saved rider is removed from the account after a centred confirm", async ({ page }) => {
  await scene(page, { riders: [OMAR] });
  await page.goto(`${JCC()}?lang=en`);
  const omar = page.locator(`.xpb-rd[data-rider="${OMAR.id}"]`);
  await omar.locator("input[type=checkbox]").check();
  await omar.getByRole("button", { name: "Change · Omar Khalid" }).click();
  await omar.getByRole("button", { name: "Remove" }).click();
  const pop = page.getByRole("dialog");
  await expect(pop.locator(".bk-pop-title")).toHaveText("Remove Omar Khalid?");
  // centred on the screen, never a sheet at its foot
  const [box, view] = [(await pop.boundingBox())!, page.viewportSize()!];
  expect(Math.abs(box.y + box.height / 2 - view.height / 2)).toBeLessThan(40);
  await pop.getByRole("button", { name: "Keep" }).click();
  await expect(omar).toHaveCount(1);
  await omar.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(omar).toHaveCount(0);
  const st = await state(page);
  expect(st.riders).toEqual([]);
  expect(st.writes.map((w) => w.fn)).toEqual(["customer_rider_remove"]);
});

test("a database without the riders functions: the riders are typed as they always were, and nothing is said", async ({ page }) => {
  await scene(page, { ridersOff: true });
  await page.goto(`${JCC()}?lang=en`);
  await expect(page.locator("h1")).toHaveText("Rider details");
  await expect(page.locator(".xpb-riders")).toHaveCount(0);
  await expect(page.locator(".sx6-party")).toBeVisible(); // the adults and children counters
  await page.locator(".sx6-party-row").first().getByRole("button", { name: "One adult more" }).click();
  await page.locator('.bk-pill[data-ty="Road"]').first().click();
  await page.locator(".bk-foot .bk-btn").click(); // the second rider's answers are missing: their row opens
  await expect(page.locator(".bk-ferr")).toHaveText(/height between 80 and 250 cm|full name/);
  await page.locator("#bk-name-in-1").fill("Omar Khalid");
  await page.locator("#bk-h-1").fill("180");
  await page.locator('#bk-rb-1 .bk-pill[data-ty="Mountain"]').click();
  await page.locator(".bk-foot .bk-btn").click();
  await expect(page.locator("h1")).toHaveText("Review and confirm");
  await page.locator("#bk-wv-cb").check();
  await page.locator(".bk-foot .bk-btn.grow").click();
  await expect(page.locator("h1")).toHaveText("You’re booked");
  const st = await state(page);
  expect((await entries(page)).map((e) => [e.name, e.type_preference, e.height])).toEqual([["Sara Khalid", "Road", 168], ["Omar Khalid", "Mountain", 180]]);
  expect(st.writes.map((w) => w.fn)).toEqual(["customer_create_booking"]); // no rider is kept where none can be
});

test("the gates keep today's answers: a men-only session to a woman's account, and the last place gone", async ({ page }) => {
  await scene(page);
  await page.goto(`/experiences/pool/${day(4)}/book?lang=en`);
  const pop = page.getByRole("dialog");
  await expect(pop.locator(".bk-pop-title")).toHaveText("This session is for men only.");
  await expect(pop.locator(".sg-chip")).toHaveText("Men only");
  await pop.getByRole("button", { name: "Got it" }).click();
  await expect(page.locator("h1")).toHaveText("This session is for men only.");
  expect((await state(page)).writes).toEqual([]);

  await scene(page, { refuse: "PLACE_GONE" });
  await page.goto(`/experiences/yoga/${day(5)}/book?lang=en`);
  await page.locator("#bk-wv-cb").check();
  await page.locator(".bk-foot .bk-btn.grow").click();
  const gone = page.getByRole("alertdialog");
  await expect(gone.locator(".bk-pop-title")).toHaveText("The last place just went");
  await expect(gone.getByRole("button", { name: "Join waitlist" })).toBeVisible();
  // another date is chosen on the kind's own page
  await gone.getByRole("button", { name: "Choose another session" }).click();
  await expect(page).toHaveURL(/\/experiences\/yoga$/);
});
