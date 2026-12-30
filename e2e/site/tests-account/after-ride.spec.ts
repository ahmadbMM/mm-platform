import { expect, test, type Page } from "@playwright/test";

// After the ride (2026-12-30): the return desk's code (/feedback, lib/desk-rating.ts) opens tonight's own rating on a phone
// signed in, the night closed or not; "Bike problem" under a low score offers the safety form with the ride filled in; and
// My Account's "Riders I book for", each with Remove. Against stub-account-db.mjs; nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const post = (page: Page, path: string, data: unknown) => page.request.post(`${STUB}${path}`, { data });
const writes = async (page: Page, fn: string) =>
  ((await (await page.request.get(`${STUB}/__state`)).json()) as { writes: { fn: string; a: Record<string, unknown> }[] }).writes.filter((w) => w.fn === fn).map((w) => w.a);
async function signIn(page: Page, lang = "en") {
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    { name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base },
    { name: "NEXT_LOCALE", value: lang, url: base },
  ]);
}
const today = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
/** Sara checked in on tonight's circuit night, which staff have not closed. */
async function tonight(page: Page, booking: Record<string, unknown> = {}) {
  const day = today(), sid = `${day}-7`;
  await post(page, "/__tix", {
    sessions: [{ id: sid, session_date: day, title: null, ride_kind: null, event_kind: "regular", bike_slots: JSON.stringify({ _time: "20:00-23:00" }), hide_queue: true, paid_ride: true, open_to_all: true, status: "open", price: null }],
    bookings: [{ id: "e-now", session_id: sid, session_date: day, status: "active", queue_num: 7, price: 75, paid: true, name: "Sara Khalid", type_preference: "Hybrid", height: 168, size: "S", checked_in_at: new Date().toISOString(), waiver_accepted: true, ...booking }],
  });
  await post(page, "/__fn", { safety_mine: { ok: true, items: [], entries: [{ entry_id: "e-now", session_id: sid }] } });
}

test("the desk's code opens tonight's rating; a bike problem ends on the safety form too; rated, it says so", async ({ page }) => {
  await signIn(page);
  await tonight(page);
  await page.goto("/feedback");
  await expect(page).toHaveURL(/\/bookings\?rate=tonight$/);
  const dlg = page.getByRole("dialog");
  await expect(dlg.getByText("Did you get the bike you booked?")).toBeVisible({ timeout: 60000 }); // the first page of the run
  // a reload on the way asks again
  await page.reload();
  await expect(dlg.getByText("Did you get the bike you booked?")).toBeVisible();
  const q = (k: string) => dlg.locator(`[id$="-e-now-${k}"]`);
  await q("service").locator(".rg-scale button", { hasText: /^9$/ }).click();
  await q("bike").locator(".rg-scale button", { hasText: /^3$/ }).click();
  await q("bike").locator("textarea").fill("The brakes were loose.");
  await dlg.getByRole("button", { name: "Bike problem" }).click();
  await dlg.locator("button[type=submit]").click();
  await expect(dlg.getByRole("status")).toHaveText("Thank you.");
  await expect(dlg.locator("a.ce-wa").first()).toHaveText("Message us on WhatsApp");
  await expect(dlg.getByRole("link", { name: "Tell us what happened" })).toHaveAttribute("href", "https://experiences.micromobility.sa/account/safety?b=e-now&lang=en");
  expect((await writes(page, "customer_booking_update"))[0]).toMatchObject({ p_entry_id: "e-now", p_patch: { rating_detail: { causes: ["bike_fault"] } } });
  await dlg.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/bookings$/);
  await page.goto("/feedback");
  await expect(page.getByText("You’ve already rated this ride. Thank you.")).toBeVisible();
  await expect(page.locator("form.fb-card")).toHaveCount(0);
});

test("a ride still going on is not forced: Cancel closes it and it is not asked again; a closed one has Sign out", async ({ page }) => {
  await signIn(page);
  await tonight(page);
  await page.goto("/feedback");
  const dlg = page.getByRole("dialog");
  await expect(dlg.getByText("Did you get the bike you booked?")).toBeVisible();
  await expect(dlg.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await dlg.getByRole("button", { name: "Cancel" }).click();
  await expect(dlg).toHaveCount(0);
  await expect(page).toHaveURL(/\/bookings$/);
  // the ordinary question every page asks, its quiet windows forgotten, does not bring it back
  await page.evaluate(() => sessionStorage.clear());
  const asked = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/account/pending");
  await page.reload();
  await asked;
  await expect(dlg).toHaveCount(0);
  expect(await writes(page, "customer_booking_update")).toEqual([]);
  // the code scanned again asks again; closed by staff, it is the rating every page asks for
  await page.goto("/feedback");
  await expect(dlg.getByRole("button", { name: "Cancel" })).toBeVisible();
  await tonight(page, { status: "done" });
  await page.goto("/feedback");
  await expect(dlg.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(dlg.getByRole("button", { name: "Cancel" })).toHaveCount(0);
});

test("another cause offers no safety form", async ({ page }) => {
  await signIn(page);
  await tonight(page);
  await page.goto("/feedback");
  const dlg = page.getByRole("dialog");
  for (const k of ["service", "bike"]) {
    await dlg.locator(`[id$="-e-now-${k}"] .rg-scale button`, { hasText: /^4$/ }).click();
    await dlg.locator(`[id$="-e-now-${k}"] textarea`).fill("We waited a long time.");
  }
  await dlg.getByRole("button", { name: "Waiting" }).click();
  await dlg.locator("button[type=submit]").click();
  await expect(dlg.locator("a.ce-wa")).toHaveCount(1);
  await expect(dlg.getByRole("link", { name: "Tell us what happened" })).toHaveCount(0);
});

test("signed out, or signed in with no ride tonight, the desk's code is the feedback form", async ({ page }) => {
  await post(page, "/__reset", {});
  await page.goto("/feedback");
  await expect(page.locator("form.fb-card")).toBeVisible();
  await signIn(page);
  await tonight(page, { status: "waiting" });
  await page.goto("/feedback");
  await expect(page.locator("form.fb-card")).toBeVisible();
  await expect(page).toHaveURL(/\/feedback$/);
});

test("Riders I book for: each saved rider, Remove asked once", async ({ page }) => {
  await signIn(page);
  await post(page, "/__reset", {});
  await post(page, "/__fn", { customer_rider_remove: true, customer_riders_list: [
    { id: "11111111-1111-4111-8111-111111111111", name: "Omar Khalid", height_cm: 180, bike_type: "Road" },
    { id: "22222222-2222-4222-8222-222222222222", name: "Noura", height_cm: null, bike_type: null },
  ] });
  await page.goto("/account/riders");
  const rows = page.locator(".acm-rd > li");
  await expect(rows).toHaveText([/Omar Khalid.*Road · 180 cm/, /Noura/]);
  await rows.first().getByRole("button").click();
  const ask = page.locator("dialog[open]");
  await expect(ask.getByRole("heading")).toHaveText("Remove Omar Khalid?");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(rows).toHaveCount(2);
  await rows.first().getByRole("button").click();
  await ask.getByRole("button", { name: "Remove" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().getByRole("button")).toBeFocused();
  expect(await writes(page, "customer_rider_remove")).toMatchObject([{ p_id: "c-test", p_rider_id: "11111111-1111-4111-8111-111111111111" }]);
});
