import { expect, test, type Page } from "@playwright/test";

// The distance leaderboards (micromobility.sa/leaderboard; the booking app's distance-board.js, rentals migration
// 20261127180000, 20261128150000): the four boards, men and women apart, every rider's full name ("Member" only when there
// is none) and never with dashes, the Longest ride medals; signed in, the rider's own place, Share, Add a distance
// with its checks and proof, and Your distances with Take back. Against stub-account-db.mjs (Sara Khalid, a woman,
// second on the women's Longest ride with Silver); every distance in kilometres and miles (2026-11-28). Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

async function signIn(page: Page, lang = "en", cookie = true) {
  await page.request.post(`${STUB}/__reset`);
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    ...(cookie ? [{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }] : []),
    { name: "NEXT_LOCALE", value: lang, url: base },
  ]);
}
type State = { claims: { id: number; km: number; status: string }[]; writes: { fn: string; a: Record<string, unknown> }[] };
const state = async (page: Page) => (await (await page.request.get(`${STUB}/__state`)).json()) as State;
const names = (page: Page) => page.locator(".lb-pod .lb-pn"); // the first three stand on the podium
// one button names the board and opens them all; gender and age are behind Filters (the owner, 2026-12-25, card 54)
const board = async (page: Page, name: string) => {
  await page.locator(".lb-bbtn").click();
  await page.locator("dialog.lb-boards").getByRole("button", { name, exact: true }).first().click();
  await expect(page.locator("dialog.lb-boards")).toBeHidden();
};
const filters = (page: Page) => page.getByRole("button", { name: /^Filters/ }).click();

test("signed out: the sign-in, nobody's name", async ({ page }) => {
  await signIn(page, "en", false);
  await page.goto("/leaderboard?b=longest&g=female");
  await expect(page).toHaveURL(/\/results\?/); // the boards live in Results since 2026-12-08
  await expect(page.locator("h1")).toHaveText("Sign in");
  await expect(page.locator(".ac-text")).toHaveText("Sign in to see race results and the leaderboards."); // the page it guards
  await expect(page.locator("main")).not.toContainText("Noor Ahmed");
});

test("one button names the board and opens the seven; gender and age behind Filters, with how many differ from her own", async ({ page }) => {
  await signIn(page);
  await page.goto("/leaderboard?b=longest&g=female");
  await expect(names(page)).toHaveText(["Noor Ahmed", "Sara Khalid", "Member"]);
  await expect(page.locator(".lb-pod .lb-disc")).toHaveText(["1", "2", "2"]); // equal distances share a place
  await expect(page.locator(".lb-pod .lb-pv")).toHaveText(["120 km · 74.6 mi", "90.5 km · 56.2 mi", "90.5 km · 56.2 mi"]);
  await expect(page.locator(".lb-bbtn")).toHaveText("Longest ride");
  await expect(page.locator(".lb-fn")).toHaveCount(0);
  await page.locator(".lb-bbtn").click();
  const d = page.locator("dialog.lb-boards");
  await expect(d.locator(".lb-bo")).toHaveCount(7);
  await expect(d.locator(".lb-bo.active")).toHaveText("Longest ride");
  const box = (await d.boundingBox())!, w = await page.evaluate(() => document.documentElement.clientWidth);
  expect(Math.abs(box.x + box.width / 2 - w / 2)).toBeLessThan(10); // centred
  await page.keyboard.press("Escape");
  await expect(d).toBeHidden();
  await expect(page.locator(".lb-bbtn")).toBeFocused();
  // men: a name never shows with dashes
  await expect(page.getByRole("button", { name: "Men", exact: true })).toBeHidden();
  await filters(page);
  await expect(page.locator("#lb-fm .lb-sw").first().locator("button")).toHaveText(["All", "Women", "Men"]);
  await page.getByRole("button", { name: "Men", exact: true }).click();
  await expect(page.locator(".lb-sub")).toHaveText("Men");
  await expect(page.locator(".lb-fn")).toHaveText("1");
  await expect(names(page)).toHaveText(["Omar Al Harbi Khalid", "Member"]);
});

test("everyone together (?g=all): her place among them, and the picture's level is the place alone", async ({ page }) => {
  await signIn(page);
  await page.goto("/leaderboard?g=all");
  await expect(names(page)).toHaveText(["Omar Al Harbi Khalid", "Noor Ahmed", "Member"]);
  await expect(page.locator(".lb-row .lb-nm bdi")).toHaveText(["Sara Khalid", "Member"]);
  await expect(page.locator(".lb-me .lb-me-r")).toHaveText("#4");
  await page.locator(".lb-me").getByRole("button", { name: "Share" }).click();
  await expect(page.locator("dialog.shr-dlg img")).toHaveAttribute("alt", /Longest ride · 90\.5 km · 56\.2 mi · #4$/);
});

test("signed in: the own place with its medal, her name with You on her row, the boards, Share and Your distances", async ({ page }) => {
  await signIn(page);
  await page.goto("/leaderboard");
  // the rider's own gender's board, Longest ride first
  await expect(page.locator(".lb-sub")).toHaveText("Women");
  await expect(page.locator(".lb-fn")).toHaveCount(0);
  const me = page.locator(".lb-me");
  await expect(me.locator(".lb-me-r")).toHaveText("#2");
  await expect(me.locator(".lb-me-km")).toHaveText("90.5 km · 56.2 mi");
  await expect(me.locator("svg.bdg-race text").first()).toHaveText("#2");
  // her own row: her name, then a small green You (2026-11-28)
  await expect(names(page)).toHaveText(["Noor Ahmed", "Sara Khalid", "Member"]);
  await expect(page.locator(".lb-step.mine")).toHaveCount(1);
  await expect(page.locator(".lb-step.mine .lb-you")).toHaveText("You");
  await expect(page.locator(".lb-you")).toHaveCount(1);
  await expect(page.getByRole("switch")).toHaveCount(0); // no name switch any more
  await expect(me.getByRole("button", { name: "Share" })).toBeVisible();
  // one staff entered with no date says No date (2026-11-28)
  await expect(page.locator(".lb-ci")).toHaveText([/64 km · 39.8 mi\s*One ride.*Added by our team/s, /1500 km · 932.1 mi\s*A total over dates\s*No date\s*Added by our team/]);
  // Lifetime: not on the board, so no place and no Share, and how to get there
  await board(page, "Lifetime");
  await expect(page.locator(".lb-bbtn")).toHaveText("Kilometres ridden");
  await expect(me.locator(".lb-me-r")).toHaveCount(0);
  await expect(me.locator(".lb-note")).not.toBeEmpty();
  await expect(me.getByRole("button", { name: "Share" })).toHaveCount(0);
  // Share on Longest ride opens the picture's pop-up
  await board(page, "Longest ride");
  await me.getByRole("button", { name: "Share" }).click();
  await expect(page.locator("dialog.shr-dlg")).toBeVisible();
  await expect(page.locator("dialog.shr-dlg img")).toHaveAttribute("alt", /Longest ride · 90\.5 km · 56\.2 mi · #2 · Women/);
  await page.locator("dialog.shr-dlg").getByRole("button", { name: "Close" }).click();
  await expect(page.locator("dialog.shr-dlg")).toHaveCount(0);
});

test("Add a distance: the checks in the app's words, a PDF as proof, sent for approval, then taken back", async ({ page }) => {
  await signIn(page);
  await page.goto("/leaderboard");
  await page.getByRole("button", { name: "Add a distance" }).click();
  const d = page.locator("dialog.bdr-dlg");
  await expect(d).toBeVisible();
  // centred
  const box = (await d.boundingBox())!, vp = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(2);
  await expect(d.getByRole("group").getByRole("button")).toHaveText(["One ride", "A total over dates"]);
  await d.getByRole("button", { name: "Send for approval" }).click();
  await expect(d.getByRole("alert")).toHaveText("Enter a distance of 1 km or more.");
  await d.getByLabel("Distance (km)").fill("420"); // no maximum for one ride (2026-11-28)
  await d.getByRole("button", { name: "Send for approval" }).click();
  await expect(d.getByRole("alert")).toHaveText("Add a picture or a PDF (2 MB at most) that shows the distance.");
  await d.locator('input[type="file"]').setInputFiles({ name: "strava.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(d.locator(".bdr-fname")).toHaveText("strava.pdf");
  await d.getByLabel("Comment (optional)").fill("Corniche and back");
  await d.getByRole("button", { name: "Send for approval" }).click();
  await expect(d).toBeHidden();
  await expect(page.locator(".lb-me .lb-said")).toHaveText("Sent. Our team will check it.");
  const w = (await state(page)).writes.find((x) => x.fn === "customer_distance_claim")!;
  expect(w.a).toMatchObject({ p_kind: "ride", p_km: 420, p_from: null, p_note: "Corniche and back", p_proof_name: "strava.pdf", p_token: "a1b2c3d4e5f6a7b8c9d0" });
  expect(String(w.a.p_proof)).toMatch(/^data:application\/pdf;base64,JVBER/);
  const mine = page.locator(".lb-ci").first();
  await expect(mine).toContainText("420 km · 261 mi");
  await expect(mine.locator(".lb-pill")).toHaveText("Waiting");
  await mine.getByRole("button", { name: /^(Take back|Withdraw)$/ }).click();
  await expect(page.locator(".lb-ci")).toHaveCount(2);
  expect((await state(page)).claims.some((c) => c.status === "pending")).toBe(false);
});

test("Add a distance: a GPX file fills the distance and the day, once the database reads one", async ({ page }) => {
  const pts = Array.from({ length: 5 }, (_, i) => `<trkpt lat="${21.5 + i * 0.05}" lon="39.1"><time>2026-12-19T03:0${i}:00Z</time></trkpt>`).join("");
  const gpx = (body: string) => ({ name: "ride.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from(`<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${body}</trkseg></trk></gpx>`) });
  const open = async () => { await page.goto("/leaderboard"); await page.getByRole("button", { name: "Add a distance" }).click(); return page.locator("dialog.bdr-dlg"); };
  await signIn(page);
  let d = await open();
  await expect(d.locator("#lb-c-proof")).toHaveText("Proof: a picture or a PDF");
  await d.locator('input[type="file"]').setInputFiles(gpx(pts)); // a database that reads none yet
  await expect(d.getByRole("alert")).toHaveText("Add a picture or a PDF (2 MB at most) that shows the distance.");
  await page.request.post(`${STUB}/__scene`, { data: { gpx: true } });
  d = await open();
  await expect(d.locator("#lb-c-proof")).toHaveText("Proof: a picture, a PDF or a GPX file");
  await d.locator('input[type="file"]').setInputFiles(gpx("")); // no ride in it
  await expect(d.getByRole("alert")).toHaveText("We could not read a ride in this GPX file.");
  await d.locator('input[type="file"]').setInputFiles(gpx(pts));
  await expect(d.locator(".bdr-fname")).toHaveText("ride.gpx");
  await expect(d.getByRole("alert")).toHaveCount(0);
  await expect(d.getByLabel("Distance (km)")).toHaveValue("22.2");
  await expect(d.getByLabel("Day of the ride")).toHaveValue("2026-12-19");
  await d.getByRole("button", { name: "Send for approval" }).click();
  await expect(d).toBeHidden();
  const w = (await state(page)).writes.find((x) => x.fn === "customer_distance_claim")!;
  expect(w.a).toMatchObject({ p_kind: "ride", p_km: 22.2, p_date: "2026-12-19", p_proof_name: "ride.gpx" });
  expect(String(w.a.p_proof)).toMatch(/^data:application\/gpx\+xml;base64,/);
});

test("in Arabic: the app's own words, right to left, digits in Latin", async ({ page }) => {
  await signIn(page, "ar");
  await page.goto("/leaderboard");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("h1")).toHaveText("النتائج");
  await expect(names(page)).toHaveText(["Noor Ahmed", "Sara Khalid", "عضو"]);
  await expect(page.locator(".lb-you")).toHaveText("أنت");
  await expect(page.locator(".lb-pod .lb-pv").first()).toHaveText("120 كم · 74.6 ميل");
  await expect(page.locator(".lb-me .lb-me-r")).toHaveText("#2");
});
