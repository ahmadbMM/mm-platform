import { expect, test, type Locator, type Page } from "@playwright/test";

// A ticket's own changes on Bookings, made on the website (the user, 2026-11-19: "make sure all customers can do everything
// they want in the booking app to do it on the main website"; components/booking/TicketManage.tsx): Cancel with the booking
// app's reasons, Leave waitlist, Edit of the party, Add-ons, the locker's Change, Remove and Add a locker, and Move to another date,
// against stub-account-db.mjs's "manage" scene: Sara Khalid and Omar Khalid on the circuit night in five days (an energy
// gel on Sara's row, her locker 7 for 9-11 PM), Sara on the waitlist of the night in six, two more open nights to move to.
// Every change lands in the stub's memory, never in a real database. MANAGE_SHOTS=<dir> also saves the screenshots.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
type Booking = { id: string; status: string; session_id: string; cancel_reason?: string; cancel_note?: string; addons?: string; height?: number; type_preference?: string; name: string };
type State = { bookings: Booking[]; writes: { fn: string; a: Record<string, unknown> }[]; lockers: { id: string; booking_id: string | null; status: string; period: string; code: string }[]; stock: Record<string, number> };

async function signIn(page: Page, lang = "en") {
  await page.request.post(`${STUB}/__reset`, { data: { scene: "manage" } });
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    { name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base },
    { name: "NEXT_LOCALE", value: lang, url: base },
  ]);
}
const state = async (page: Page) => (await (await page.request.get(`${STUB}/__state`)).json()) as State;
const writes = async (page: Page, fn: string) => (await state(page)).writes.filter((w) => w.fn === fn).map((w) => w.a);
const party = (page: Page) => page.locator("article.tk-card", { hasText: "Omar Khalid" });
const waitlisted = (page: Page) => page.locator("article.tk-card", { hasText: "Leave waitlist" });
const dialog = (page: Page) => page.locator("dialog[open]");
// the changes sit in the ticket's More pop-up since the booking app's Bookings research (bk9, 2026-12-09): open it, press one
// a later booking is a row that opens its ticket in place (bk9, the owner's Q1): open the party's and the waitlist's
async function unfold(page: Page) {
  for (const who of ["Omar Khalid", "Leave waitlist"]) {
    const shut = page.locator("details.xpt-fold:not([open])", { hasText: who });
    if (await shut.count()) await shut.first().locator("summary").click();
  }
}
/** The site keeps the sessions ahead for a minute: a list read under an earlier spec's sessions is waited out, so the
 *  dates offered are this scene's whatever ran before. */
async function nights(page: Page, n: number) {
  test.setTimeout(180_000);
  const origin = test.info().project.use.baseURL as string;
  await expect.poll(async () => {
    const r = await page.request.post("/api/booking/move", { headers: { origin }, data: { from: "s-jcc", list: true, locale: "en" } });
    return ((await r.json()) as { targets?: unknown[] }).targets?.length;
  }, { timeout: 75_000, intervals: [1_000, 5_000] }).toBe(n);
}
async function act(card: Locator, name: string) {
  await card.locator(".tk-acts-btn").click();
  await card.locator(".tk-acts-dlg").getByRole("button", { name, exact: true }).click();
}
async function open(page: Page) {
  await page.goto("/bookings");
  await unfold(page);
  await expect(party(page).locator(".tk-acts-btn")).toBeVisible();
  // the booking's read lands: the buttons that wait for it (Add-ons, Add a locker) show
  await expect(party(page).locator(".tk-acts-dlg").getByRole("button", { name: "Add-ons", includeHidden: true })).toHaveCount(1);
}

test("Cancel offers the other dates first, then asks why, says the party goes with it, needs Other's words, and cancels every rider with the reason", async ({ page }) => {
  await signIn(page);
  await open(page);
  await act(party(page), "Cancel");
  await expect(dialog(page)).toContainText("Omar Khalid"); // the dialog names the booking and its party
  const d = dialog(page);
  await expect(d.getByRole("heading", { name: "Cancel booking" })).toBeVisible();
  // the party is named, nobody ticked yet (2026-12-25): Everyone is the whole booking
  await expect(d).toContainText("Who can’t come?");
  // the two choices (2026-12-30): the other dates, the ones with a place first, and the cancel; no reason is asked yet
  await expect(d.getByRole("heading", { name: "Move to another date" })).toBeVisible();
  await expect(d.locator(".mg-rs-o").first()).toContainText("Available");
  await expect(d.getByRole("radio")).toHaveCount(0);
  await d.locator(".mg-rs-o").first().click();
  await expect(d.getByRole("alert")).toHaveText("Choose who can’t come."); // nothing moves while nobody is ticked
  expect(await writes(page, "customer_booking_change")).toEqual([]);
  await d.getByRole("checkbox", { name: "Everyone" }).check();
  await d.getByRole("button", { name: "Cancel the booking for all 2" }).click();
  await expect(d.getByRole("heading", { name: "Why are you cancelling?" })).toBeVisible();
  await expect(d.getByRole("radio")).toHaveCount(9);
  const go = d.getByRole("button", { name: "Cancel the booking for all 2" });
  await go.click();
  await expect(d.getByRole("alert")).toHaveText("Choose a reason above.");
  await d.getByRole("radio", { name: "Other" }).check();
  await go.click();
  await expect(d.getByRole("alert")).toHaveText("Write the reason in the box above.");
  await d.getByPlaceholder("Tell us the reason").fill("My flight changed");
  await go.click();
  await expect(dialog(page)).toHaveCount(0);
  const s = await state(page);
  for (const id of ["e-jcc1", "e-jcc2"]) expect(s.bookings.find((b) => b.id === id)).toMatchObject({ status: "cancelled", cancel_reason: "other", cancel_note: "My flight changed" });
  // Sara's gel goes back to stock (she held a place); her locker goes with the booking
  expect(await writes(page, "customer_addon_stock")).toEqual([expect.objectContaining({ p_items: [{ id: "gel1", delta: 1 }] })]);
  expect(s.lockers.find((l) => l.booking_id === "e-jcc1")?.status).toBe("cancelled");
  // the page is drawn again: the night is one quiet Cancelled by you row, its ticket gone
  await expect(party(page)).toHaveCount(0);
  await expect(page.locator(".tk-cx-list > li")).toHaveCount(2);
});

test("dialogs that cannot be fetched are said so, with a way on; once they come, the line is gone", async ({ page, context }) => {
  await signIn(page);
  await open(page);
  const said = party(page).locator(".tk-manage > [role=alert]");
  // a deploy took the files a tab left open names: the network is fine, so the page is offered anew
  // (every script asked for from here on: the build names its files as it likes)
  const later = /\/_next\/static\/chunks\/.*\.js/;
  await page.route(later, (r) => r.abort());
  await act(party(page), "Cancel");
  await expect(said).toHaveText("Something went wrong on our side. Try again in a minute. Try again");
  await expect(said.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/bookings");
  // no signal: the network is blamed, and nothing offers to drop the page
  await context.setOffline(true);
  await act(party(page), "Cancel");
  await expect(said).toHaveText("No connection. Check your internet and try again.");
  await context.setOffline(false);
  await page.unroute(later);
  await act(party(page), "Cancel");
  await expect(dialog(page).getByRole("heading", { name: "Cancel booking" })).toBeVisible();
  await expect(said).toHaveCount(0);
});

test("Leave waitlist on a booking all on the waitlist: the same reasons, the button says so, nothing goes back to stock", async ({ page }) => {
  await signIn(page);
  await open(page);
  await act(waitlisted(page), "Leave waitlist");
  const d = dialog(page);
  await expect(d).not.toContainText("This cancels the booking for all");
  await d.getByRole("button", { name: "Leave waitlist" }).click(); // over the other dates; then why
  await d.getByRole("radio", { name: "Change of plans" }).check();
  await d.getByRole("button", { name: "Leave waitlist" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect((await state(page)).bookings.find((b) => b.id === "e-wl1")).toMatchObject({ status: "cancelled", cancel_reason: "plans" });
  expect(await writes(page, "customer_addon_stock")).toEqual([]);
});

test("Edit: names on the booking stay read-only, heights and bike types change, a rider added needs a name and the waiver", async ({ page }) => {
  await signIn(page);
  await open(page);
  await act(party(page), "Edit");
  const d = dialog(page);
  await expect(d.getByRole("heading", { name: "Update booking" })).toBeVisible();
  const names = d.getByLabel("Rider’s full name");
  await expect(names).toHaveCount(2);
  await expect(names.nth(0)).toHaveValue("Sara Khalid");
  await expect(names.nth(1)).toHaveAttribute("readonly", "");
  // no "Any" for a rider; the fares on the pills
  await expect(d.getByRole("radiogroup").first().getByRole("radio")).toHaveCount(5);
  await expect(d.getByText("Any", { exact: true })).toHaveCount(0);
  const heights = d.getByLabel("Height");
  await heights.nth(1).fill("175");
  await d.getByRole("radiogroup").nth(1).getByRole("radio", { name: /Mountain/ }).check();
  await d.getByRole("button", { name: "Increase number of bikes" }).click();
  await expect(names).toHaveCount(3);
  await expect(names.nth(2)).not.toHaveAttribute("readonly", "");
  // the waiver for the rider added, right above the button, which waits for its tick
  const save = d.getByRole("button", { name: "Update booking" });
  await expect(save).toBeDisabled();
  await expect(d.getByRole("checkbox")).toBeVisible();
  await d.getByRole("checkbox").check();
  await save.click();
  await expect(d.getByRole("alert")).toHaveText("Enter a height between 80 and 250 cm.");
  await heights.nth(2).fill("170");
  await d.getByRole("radiogroup").nth(2).getByRole("radio", { name: /Kids/ }).check();
  await save.click();
  await expect(d.getByRole("alert")).toHaveText("Kids bikes are for riders up to 144 cm");
  await heights.nth(2).fill("140");
  await names.nth(2).fill("lina-al khalid");
  await save.click();
  // a rider more costs more: said first (2026-12-30), and nothing is saved until the yes
  await expect(d.getByRole("heading", { name: "Check this change" })).toBeVisible();
  await expect(d.locator(".mg-ask-b p")).toContainText("75");
  expect((await state(page)).bookings.filter((b) => b.session_id === "s-jcc")).toHaveLength(2);
  await d.getByRole("button", { name: "Yes, change my booking" }).click();
  await expect(dialog(page)).toHaveCount(0);
  // one write for the whole edit: the row changed and the rider added, with the rows the form was filled from
  expect(await writes(page, "customer_booking_update")).toEqual([]);
  expect(await writes(page, "customer_create_booking")).toEqual([]);
  const sent = (await writes(page, "customer_booking_change")).map((w) => w.p_change as { expected: string[]; rows: unknown[]; remove: string[]; add: Record<string, unknown>[]; agreed?: { more: number } });
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({ expected: ["e-jcc1", "e-jcc2"], remove: [], rows: [{ id: "e-jcc2", patch: { height: 175, size: "M", type_preference: "Mountain" } }], agreed: { more: 75 } });
  expect(sent[1].add).toEqual([expect.objectContaining({ name: "Lina Al Khalid", height: 140, type_preference: "Kids", session_id: "s-jcc", waiver_version: "2026-11-v4", status: "waiting" })]);
  // drawn again with the third rider
  await expect(party(page)).toContainText("Lina Al Khalid");
});

test("Add-ons: whose, then each item's stepper, saved one tap at a time with the stock following", async ({ page }) => {
  await signIn(page);
  await open(page);
  await act(party(page), "Add-ons");
  const d = dialog(page);
  await expect(d.getByRole("heading", { name: "Edit add-ons" })).toBeVisible();
  await expect(d.getByRole("radio")).toHaveCount(2); // Sara and Omar
  const bar = d.locator("li.mg-ad", { hasText: "Salted Caramel Protein Bar" });
  await bar.getByRole("button", { name: /Increase quantity/ }).click();
  await expect(bar.locator(".mg-step > span")).toHaveText("1");
  await expect(d.locator(".mg-tot")).toContainText("27");
  const upd = await writes(page, "customer_booking_update");
  expect(JSON.parse(String((upd[0].p_patch as { addons: string }).addons))).toEqual([{ id: "gel1", qty: 1, p: 12 }, { id: "locker", qty: 1, p: 10 }, { id: "bar1", qty: 1 }]);
  expect(await writes(page, "customer_addon_stock")).toEqual([expect.objectContaining({ p_items: [{ id: "bar1", delta: -1 }] })]);
  // the gel comes off again
  await d.locator("li.mg-ad", { hasText: "Orange Energy Gel" }).getByRole("button", { name: /Decrease quantity/ }).click();
  await expect(d.locator("li.mg-ad", { hasText: "Orange Energy Gel" }).locator(".mg-step > span")).toHaveText("0");
  await d.getByRole("button", { name: "Done" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect((await state(page)).stock).toEqual({ gel1: 6, bar1: 8 });
});

test("The locker: Change its time and door on the cabinet, Remove it, then Add a locker on the booking", async ({ page }) => {
  await signIn(page);
  await open(page);
  const line = party(page).locator(".tk-lk-line");
  await expect(line).toContainText("Locker 7 · 9 PM - 11 PM"); // one chip (bk9)
  await line.getByRole("button", { name: "Change" }).click();
  let d = dialog(page);
  await expect(d.getByRole("radio", { name: /9 PM - 11 PM/ })).toHaveAttribute("aria-checked", "true");
  await d.getByRole("radio", { name: /6 PM - 11 PM/ }).click();
  // the cabinet, 1 top left whatever the language; 3 taken, 9 out of service, 14 missing, the rider's own 7 picked
  const cab = d.locator(".tk-lk-cab");
  await expect(cab).toHaveAttribute("dir", "ltr");
  await expect(cab.getByRole("button", { name: "Locker 3 · Full" })).toBeDisabled();
  await expect(cab.getByRole("button", { name: "Locker 9 · Out of service" })).toBeDisabled();
  await expect(cab.getByRole("button", { name: "Locker 7", exact: true })).toHaveAttribute("aria-pressed", "true");
  await cab.getByRole("button", { name: "Locker 5", exact: true }).click();
  await d.getByRole("button", { name: "Save" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await writes(page, "customer_locker_change")).toEqual([expect.objectContaining({ p_period: "both", p_code: "5" })]);
  await expect(line).toContainText("Locker 5 · 6 PM - 11 PM");
  await line.getByRole("button", { name: "Remove" }).click();
  d = dialog(page);
  await expect(d.getByRole("heading", { name: "Remove the locker from this booking?" })).toBeVisible();
  await d.getByRole("button", { name: "Remove" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await writes(page, "customer_locker_cancel")).toEqual([expect.objectContaining({ p_booking_ids: ["e-jcc1"] })]);
  await expect(party(page).locator(".tk-lk-line")).toHaveCount(0);
  await act(party(page), "Add a locker");
  d = dialog(page);
  await d.getByRole("radio", { name: /6 PM - 8 PM/ }).click();
  await d.locator(".tk-lk-cab").getByRole("button", { name: "Locker 2", exact: true }).click();
  // the terms open in a pop-up of their own
  await d.getByRole("button", { name: "locker terms" }).click();
  await expect(page.locator("dialog[open]").last().getByRole("heading", { name: "Locker terms" })).toBeVisible();
  await page.locator("dialog[open]").last().locator(".tk-dlg-acts").getByRole("button", { name: "Close" }).click();
  await d.getByRole("button", { name: "Add", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await writes(page, "customer_locker_reserve")).toEqual([expect.objectContaining({ p_booking_ids: ["e-jcc1"], p_period: "early", p_codes: ["2"] })]);
  await expect(party(page).locator(".tk-lk-line")).toContainText("Locker 2 · 6 PM - 8 PM");
});

test("Move to another date lists the other circuit nights, a full one as Waitlist, and moves the whole booking in one write", async ({ page }) => {
  await signIn(page);
  await nights(page, 3);
  await open(page);
  await act(party(page), "Move to another date");
  const d = dialog(page);
  await expect(d.getByRole("heading", { name: "Move to another date" })).toBeVisible();
  await expect(d).toContainText("Pick another session to move all your riders to.");
  const opts = d.locator(".mg-rs-o");
  await expect(opts).toHaveCount(3); // the full night in six days, the night in seven and the one in nine; never the Saturday ride or its own
  await expect(opts.nth(0)).toContainText("Waitlist");
  await expect(opts.nth(0)).toBeEnabled(); // a full night can be picked since 2026-12-30: the rider is asked first
  await expect(opts.nth(1)).toContainText("Available");
  // the cancel dialog offers the same dates, the ones with a place first (2026-12-30)
  await page.keyboard.press("Escape");
  await act(party(page), "Cancel");
  await expect(opts).toHaveCount(3);
  await expect(opts.nth(0)).toContainText("Available");
  await expect(opts.nth(2)).toContainText("Waitlist");
  await page.keyboard.press("Escape");
  await act(party(page), "Move to another date");
  await opts.nth(1).click();
  await expect(dialog(page)).toHaveCount(0);
  const s = await state(page);
  for (const id of ["e-jcc1", "e-jcc2"]) expect(s.bookings.find((b) => b.id === id)?.session_id).toBe("s-jcc2");
  expect(await writes(page, "customer_booking_update")).toEqual([]); // one write for the party, never rider by rider
  expect((await writes(page, "customer_booking_change")).map((w) => (w.p_change as { to: string; ids: string[] }).ids)).toEqual([["e-jcc1", "e-jcc2"]]);
});

// The user, 2026-12-30: "if modifying or editing their booking would make them have to pay more or move them to the waitlist
// make them confirm it while telling them clearly what will happen especially the waitlist and that they would need to wait".
test("A move onto a full night says what it means first; Keep booking changes nothing, Join waitlist moves", async ({ page }) => {
  await signIn(page);
  await nights(page, 3);
  await open(page);
  await act(party(page), "Move to another date");
  const d = dialog(page);
  await d.locator(".mg-rs-o").first().click();
  await expect(d.getByRole("heading", { name: "You will be on the waitlist" })).toBeVisible();
  const lines = d.locator(".mg-ask-b p");
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText("is fully booked.");
  await expect(lines.nth(1)).toHaveText("The place you have now is given up and goes to the next person waiting.");
  await expect(lines.nth(2)).toHaveText("You will have to wait: you only get a place if one opens up, and none may open. Your ticket will say so if one does.");
  await expect(d.getByRole("button", { name: "Keep booking" })).toBeFocused(); // the safe answer has the keyboard
  let s = await state(page);
  for (const id of ["e-jcc1", "e-jcc2"]) expect(s.bookings.find((b) => b.id === id)).toMatchObject({ session_id: "s-jcc", status: "waiting" }); // nothing moved yet
  await d.getByRole("button", { name: "Keep booking" }).click();
  await expect(d.getByRole("heading", { name: "Move to another date" })).toBeVisible(); // the list again
  await d.locator(".mg-rs-o").first().click();
  await d.getByRole("button", { name: "Join waitlist" }).click();
  await expect(dialog(page)).toHaveCount(0);
  s = await state(page);
  for (const id of ["e-jcc1", "e-jcc2"]) expect(s.bookings.find((b) => b.id === id)).toMatchObject({ session_id: "s-wl", status: "waitlist" });
  const sent = (await writes(page, "customer_booking_change")).map((w) => (w.p_change as { agreed?: { wait: string[] } }).agreed?.wait ?? null);
  expect(sent).toEqual([null, null, ["e-jcc1", "e-jcc2"]]); // asked twice, moved once, with who may wait
});

test("An edit that costs more asks first, and saves with the amount agreed to", async ({ page }) => {
  await signIn(page);
  await open(page);
  await act(party(page), "Edit");
  const d = dialog(page);
  await expect(d.getByRole("heading", { name: "Update booking" })).toBeVisible();
  await d.locator(".mg-rider").first().getByRole("radio", { name: /Road$|^Road/ }).first().check();
  await d.getByRole("button", { name: "Update booking" }).click();
  await expect(d.getByRole("heading", { name: "Check this change" })).toBeVisible();
  await expect(d.locator(".mg-ask-b p")).toHaveCount(1);
  await expect(d.locator(".mg-ask-b p")).toContainText("more than now.");
  await expect(d.locator(".mg-ask-b p")).toContainText("20");
  expect((await state(page)).bookings.find((b) => b.id === "e-jcc1")?.type_preference).toBe("Hybrid"); // nothing saved yet
  await d.getByRole("button", { name: "Keep booking" }).click();
  await expect(d.getByRole("heading", { name: "Update booking" })).toBeVisible(); // the form again, as it stood
  await expect(d.locator(".mg-rider").first().getByRole("radio", { name: /Road$|^Road/ }).first()).toBeChecked();
  await d.getByRole("button", { name: "Update booking" }).click();
  await d.getByRole("button", { name: "Yes, change my booking" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect((await state(page)).bookings.find((b) => b.id === "e-jcc1")).toMatchObject({ type_preference: "Road", price: 95 });
  expect((await writes(page, "customer_booking_change")).map((w) => (w.p_change as { agreed?: { more: number } }).agreed?.more ?? null)).toEqual([null, null, 20]);
});

test("Arabic: the dialogs speak the booking app's Arabic", async ({ page }) => {
  await signIn(page, "ar");
  await page.goto("/bookings");
  await unfold(page);
  await act(party(page), "إلغاء");
  await expect(dialog(page)).toContainText("من لن يتمكن من الحضور؟");
  await expect(dialog(page).getByRole("heading", { name: "نقل إلى موعد آخر" })).toBeVisible();
  await dialog(page).getByRole("checkbox", { name: "الجميع" }).check();
  await dialog(page).locator(".mg-red-l").click();
  await expect(dialog(page).getByRole("heading", { name: "ما سبب الإلغاء؟" })).toBeVisible();
  await expect(dialog(page).getByRole("button", { name: "إبقاء الحجز" })).toBeVisible();
});

// The screenshots the owner looks at (MANAGE_SHOTS=<dir>): the manage row and each dialog, at 390 and 1280, English and Arabic.
test("screenshots", async ({ page }, info) => {
  const dir = process.env.MANAGE_SHOTS;
  test.skip(!dir || info.project.name !== "desktop", "only with MANAGE_SHOTS, once");
  for (const lang of ["en", "ar"]) for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    await signIn(page, lang);
    await open(page).catch(() => page.goto("/bookings"));
    await party(page).locator(".tk-manage").waitFor();
    await party(page).scrollIntoViewIfNeeded();
    const shot = (what: string) => page.screenshot({ path: `${dir}/manage-${what}-${lang}-${width}.png` });
    await party(page).screenshot({ path: `${dir}/manage-ticket-${lang}-${width}.png` });
    const btn = (en: string, ar: string) => party(page).locator(".tk-manage, .tk-lk-line").getByRole("button", { name: lang === "ar" ? ar : en, exact: true });
    await btn("Cancel", "إلغاء").click();
    await dialog(page).locator(".mg-who-t").last().click();
    await dialog(page).locator(".mg-red-l").click();
    await dialog(page).locator(".mg-cr-opt").last().click();
    await shot("cancel");
    await page.keyboard.press("Escape");
    await btn("Edit", "تعديل").click();
    await dialog(page).locator(".mg-step button").last().click();
    await dialog(page).locator(".mg-wv").waitFor();
    await shot("edit");
    await page.keyboard.press("Escape");
    await party(page).locator(".tk-manage button").nth(2).click(); // Add-ons
    await dialog(page).locator(".mg-ad").first().waitFor();
    await shot("addons");
    await page.keyboard.press("Escape");
    await party(page).locator(".tk-lk-line button").first().click(); // the locker's Change
    await dialog(page).locator(".tk-lk-cab").waitFor();
    await shot("locker");
    await page.keyboard.press("Escape");
    await party(page).locator(".tk-manage button").nth(1).click(); // Move to another date
    await dialog(page).locator(".mg-rs-o").first().waitFor();
    await shot("move");
    await page.keyboard.press("Escape");
  }
});
