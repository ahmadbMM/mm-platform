import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// The results board (the user, 2026-12-06, KAUST Triathlon: "show them in our website even detailed results ... show
// original links for people ... allow people to search by name and by bib number"; rentals migration 20261206210000):
// /results marks a post with the race's whole results (Search your result), and /results?id=7 draws it - Original results,
// the search, the contests, the filters and the sort, the podium, each finisher's splits, and for a signed-in rider whose
// name is in it, Your result. Against stub-account-db.mjs (the KAUST post 7, Sara Khalid sixth in the Individual Olympic).
// Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

async function visit(page: Page, o: { lang?: string; signedIn?: boolean } = {}) {
  await page.request.post(`${STUB}/__reset`);
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    ...(o.signedIn ? [{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }] : []),
    { name: "NEXT_LOCALE", value: o.lang ?? "en", url: base },
  ]);
}
const rows = (page: Page) => page.locator(".rs-rows > li");
/** Sara's results links in the stub (rentals 20261207003000). */
const rr = (page: Page, links: unknown[]) => page.request.post(`${STUB}/__rr`, { data: { links } });
type Writes = { writes: { fn: string; a: Record<string, unknown> }[] };
const writes = async (page: Page, fn: string) => ((await (await page.request.get(`${STUB}/__state`)).json()) as Writes).writes.filter((x) => x.fn === fn).map((x) => x.a);
const names = (page: Page) => rows(page).locator(".rs-row-tx strong");
const places = (page: Page) => rows(page).locator(".rs-place");

test("the list marks a post with the whole results: Search your result", async ({ page }) => {
  await visit(page);
  await page.goto("/results");
  const item = page.getByRole("link", { name: /KAUST Triathlon results/ });
  await expect(item).toHaveAttribute("href", "/results?id=7");
  await expect(item.locator(".rs-item-find")).toHaveText("Search your result");
});

test("the board: Original results, the contests, the podium, the filters, the sort and a finisher's splits", async ({ page }) => {
  await visit(page);
  await page.goto("/results?id=7");
  await expect(page.locator("h1")).toHaveText("KAUST Triathlon results");
  // the organiser's own page per contest, in a new tab, and the post's own Full results
  const orig = page.locator(".rs-orig a");
  await expect(orig).toHaveText(["Individual Olympic", "Team Olympic"]);
  await expect(orig.first()).toHaveAttribute("href", "https://my.raceresult.com/437828/results#3_A20A27");
  await expect(orig.first()).toHaveAttribute("target", "_blank");
  await expect(orig.first()).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByRole("link", { name: "Full results" })).toBeVisible();
  // signed out: no Your result
  await expect(page.locator(".rs-mine")).toHaveCount(0);
  // the first contest
  await expect(page.getByRole("tab", { name: "Individual Olympic" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".rs-count")).toHaveText("7 finishers");
  // the contest in numbers (2026-12-06, the fuller board)
  const stat = page.locator(".rs-stat");
  await expect(stat.locator("span")).toHaveText(["Finishers", "Fastest", "Average finish", "Swim · Fastest", "Bike · Fastest", "Run · Fastest"]);
  await expect(stat.locator("strong")).toHaveText(["7", "1:58:16", "2:23:51", "23:18", "1:01:36", "33:22"]);
  await expect(stat.first().locator("small")).toHaveText("3 women · 4 men");
  await expect(stat.nth(1).locator("small")).toHaveText("Feher Moussa");
  // a wide screen has the list as a table with every leg's time; a phone keeps the cards
  const wide = test.info().project.name === "desktop";
  const hrow = page.locator(".rs-hrow");
  if (wide) {
    await expect(hrow.locator("span")).toHaveText(["Place", "Name", "Swim", "Bike", "Run", "Finish", "Behind first", ""]);
    await expect(rows(page).nth(1).locator(".rs-c-leg")).toHaveText(["29:44", "1:03:46", "40:46"]);
    await expect(rows(page).nth(1).locator(".rs-c-gap")).toHaveText("+16:00");
    await expect(hrow.locator(".rs-c-on")).toHaveText("Finish");
  } else {
    await expect(hrow).toBeHidden();
    await expect(rows(page).nth(1).locator(".rs-c-leg").first()).toBeHidden();
  }
  await expect(page.locator(".rs-pod strong")).toHaveText(["Feher Moussa", "Jack Strode", "Christian Hessling"]);
  await expect(names(page)).toHaveCount(7);
  await expect(rows(page).first().locator(".rs-row-m")).toHaveText("Bib 57 · M16-44");
  await expect(rows(page).first().locator(".rs-time")).toHaveText("1:58:16");
  // Women: the women's places
  await page.getByRole("button", { name: "Women", exact: true }).click();
  await expect(names(page)).toHaveText(["Giulia Bennici", "Sara Khalid", "Malgorzata Chojnacka"]);
  await expect(places(page)).toHaveText(["1", "2", "3"]);
  // an age group: its own places
  await page.locator(".rs-sel select").selectOption("F56+");
  await expect(names(page)).toHaveText(["Malgorzata Chojnacka"]);
  await expect(places(page)).toHaveText(["1"]);
  await expect(page.locator(".rs-count")).toHaveText("1 finisher");
  await page.locator(".rs-sel select").selectOption("");
  await page.getByRole("button", { name: "All", exact: true }).click();
  // sorted by the swim: fastest first, each with the place on the swim
  await page.getByRole("button", { name: "Swim", exact: true }).click();
  await expect(page.getByRole("button", { name: "Swim", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(names(page).first()).toHaveText("Feher Moussa");
  await expect(places(page)).toHaveText(["1", "3", "10", "17", "21", "22", "23"]);
  await expect(rows(page).nth(1).locator(".rs-time-main")).toHaveText("29:44");
  if (wide) await expect(hrow.locator(".rs-c-on")).toHaveText("Swim");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  // a finisher opened: the bar, the legs, the ranks, the gap and the organiser's page
  const jack = rows(page).nth(1).locator(".rs-row-b");
  await jack.click();
  await expect(jack).toHaveAttribute("aria-expanded", "true");
  const det = rows(page).nth(1).locator(".rs-det");
  await expect(det.locator(".rs-ranks dt")).toHaveText(["Overall", "Gender", "Age group", "Behind first", "Behind age group first"]);
  await expect(det.locator(".rs-ranks dd")).toHaveText(["2/7", "2/4", "2/3", "+16:00", "+16:00"]);
  await expect(det.locator(".rs-sum")).toHaveText("Top 29% · 9:35 faster than average");
  await expect(det.locator(".rs-bar span")).toHaveCount(3);
  await expect(det.locator(".rs-legend li")).toHaveText([/^Swim \d+%$/, /^Bike \d+%$/, /^Run \d+%$/]);
  const legs = det.locator(".rs-leg");
  await expect(legs.locator(".rs-leg-n")).toHaveText(["Swim", "Bike", "Run Strongest leg"]);
  await expect(legs.locator(".rs-leg-t")).toHaveText(["29:44", "1:03:46", "40:46"]);
  await expect(legs.first().locator(".rs-leg-p")).toHaveText("Pace 1:50 min/100m");
  await expect(legs.first().locator(".rs-leg-r")).toHaveText("Overall 3/7 · Age group 2/3 · 3:39 faster than average");
  const cert = det.getByRole("link", { name: "Certificate" });
  await expect(cert).toHaveAttribute("href", "https://my.raceresult.com/437828/certificates?key=1059");
  await expect(cert).toHaveAttribute("target", "_blank");
  await expect(cert).toHaveAttribute("rel", "noopener noreferrer");
  await expect(det.getByRole("link", { name: "See on the organiser's page" })).toHaveAttribute("href", "https://my.raceresult.com/437828/results#3_A20A27");
  await jack.click();
  await expect(jack).toHaveAttribute("aria-expanded", "false");
  await expect(det).toHaveCount(0);
  // a team contest: no gender or age group; the arrow keys move between the contests
  await page.getByRole("tab", { name: "Individual Olympic" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Team Olympic" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Team Olympic" })).toBeFocused();
  await expect(names(page)).toHaveText(["Too Fit to Quit", "Tri-RMC"]);
  await expect(page.getByRole("button", { name: "Women", exact: true })).toHaveCount(0);
  await expect(page.locator(".rs-sel")).toHaveCount(0);
  await expect(rows(page).first().locator(".rs-row-m")).toHaveText("Bib 9 · Team");
  await expect(page.locator(".rs-stat").first().locator("small")).toHaveCount(0); // no women and men in a team contest
  // a team's legs in swim, bike, run order though the database handed them run, bike, swim; no certificate without one
  await rows(page).first().locator(".rs-row-b").click();
  await expect(rows(page).first().locator(".rs-leg-n")).toHaveText(["Swim", "Bike", "Run"]); // bike and run share the best place
  await expect(rows(page).first().getByRole("link", { name: "Certificate" })).toHaveCount(0);
});

test("the search: a name's word starts or a bib, in every contest, each hit with its contest", async ({ page }) => {
  await visit(page);
  await page.goto("/results?id=7");
  const box = page.getByRole("searchbox", { name: "Search by name or bib" });
  await box.fill("khal");
  await expect(names(page)).toHaveText(["Sara Khalid"]);
  await expect(rows(page).first().locator(".rs-row-c")).toHaveText("Individual Olympic");
  await expect(page.locator(".rs-podium")).toHaveCount(0);
  await expect(page.locator(".rs-stats")).toHaveCount(0); // the contest's numbers wait while searching
  await box.fill("9");
  await expect(names(page)).toHaveText(["Too Fit to Quit"]);
  await expect(rows(page).first().locator(".rs-row-c")).toHaveText("Team Olympic");
  await box.fill("5");
  await expect(names(page)).toHaveText(["Feher Moussa", "Jack Strode", "Giulia Bennici"]);
  await box.fill("tri rmc");
  await expect(names(page)).toHaveText(["Tri-RMC"]);
  await box.fill("zzz");
  await expect(page.locator(".rs-count")).toHaveText("No one matches your search.");
  await expect(rows(page)).toHaveCount(0);
  await box.fill("");
  await expect(names(page)).toHaveCount(7);
});

test("signed in: Your result, which opens the rider's own row", async ({ page }) => {
  await visit(page, { signedIn: true });
  await rr(page, [{ link: 31, row: "rr6", legs: [], status: "linked" }]);
  await page.goto("/results?id=7");
  const mine = page.locator(".rs-mine");
  await expect(mine).toHaveCount(1);
  await expect(page.locator(".rs-mine-list .rs-you-k")).toHaveText("Your result");
  await expect(mine.locator(".rs-mine-place")).toHaveText("6");
  await expect(mine.locator(".rs-mine-tx")).toContainText("Individual Olympic");
  await expect(mine.locator(".rs-time")).toHaveText("2:39:45");
  // from another contest and a search, it goes back to its contest with the row open and in focus
  await page.getByRole("tab", { name: "Team Olympic" }).click();
  await page.getByRole("searchbox").fill("tri");
  await mine.click();
  await expect(page.getByRole("tab", { name: "Individual Olympic" })).toHaveAttribute("aria-selected", "true");
  const own = page.locator(".rs-row-b", { hasText: "Sara Khalid" });
  await expect(own).toHaveAttribute("aria-expanded", "true");
  await expect(own).toBeFocused();
  await expect(page.locator(".rs-row.open .rs-ranks dd")).toHaveText(["6/7", "2/3", "2/2", "+41:29", "+11:36"]);
});

test("in Arabic: the contests' Arabic names, right to left, and no serious accessibility problem", async ({ page }) => {
  await visit(page, { lang: "ar" });
  await page.goto("/results?id=7&lang=ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("tab", { name: "أولمبي فردي" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".rs-orig-h")).toHaveText("النتائج الأصلية");
  await expect(page.getByRole("searchbox", { name: "ابحث بالاسم أو رقم السباق" })).toBeVisible();
  await expect(rows(page).first().locator(".rs-time")).toHaveAttribute("dir", "ltr");
  await rows(page).first().locator(".rs-row-b").click();
  // no page-wide sideways scroll on a phone
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.addScriptTag({ content: AXE });
  const bad = await page.evaluate(async () => {
    const w = window as unknown as { axe: { run(d: Element, o: object): Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } };
    const r = await w.axe.run(document.querySelector(".rs-page")!, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id} x${v.nodes.length}`);
  });
  expect(bad).toEqual([]);
});

// Results linked to the account (the user, 2026-12-06: "add a way to link each account with he's/she's ranking and record
// from the list ... people can see their rankings and previous participations from their account page"; rentals migration
// 20261207003000).
test("My results above the posts: personal bests, a card per result opening its row, a waiting ask taken back", async ({ page }) => {
  await visit(page, { signedIn: true });
  await rr(page, [{ link: 31, row: "rr6", legs: [], status: "linked" }, { link: 32, row: "tm9", legs: ["bike"], status: "claimed" }]);
  await page.goto("/results");
  const box = page.locator(".rsm");
  await expect(box.locator(".rsm-h").first()).toHaveText("My results");
  // personal bests: the linked result only, its finish and each leg, under its distance
  await expect(box.locator(".rsm-pb h4")).toHaveText(["Olympic"]);
  await expect(box.locator(".rsm-pb .rs-stat strong")).toHaveText(["2:39:45", "37:02", "1:12:30", "50:13"]);
  await expect(box.locator(".rsm-pb .rs-stat span")).toHaveText(["Finish", "Swim", "Bike", "Run"]);
  // the cards, newest first: the relay with the rider's own leg (its place and time), waiting; then the individual race
  const cards = box.locator(".rsm-card");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("Too Fit to Quit");
  await expect(cards.first()).toContainText("Bike 1:02:59");
  await expect(cards.first()).toContainText("1/2");
  await expect(cards.first().locator(".rs-time")).toHaveText("1:02:59");
  await expect(cards.first().locator(".rs-wait")).toHaveText("Waiting for approval");
  await expect(cards.nth(1)).toContainText("Individual Olympic");
  await expect(cards.nth(1)).toContainText("6/7");
  await expect(cards.nth(1)).toHaveAttribute("href", "/results?id=7&row=rr6");
  // the ask is taken back
  await box.getByRole("button", { name: "Cancel request" }).click();
  await expect(cards).toHaveCount(1);
  expect(await writes(page, "result_claim_cancel")).toEqual([expect.objectContaining({ p_link: 32 })]);
  // a card opens the post on the rider's row
  await cards.click();
  await expect(page).toHaveURL(/\/results\?id=7&row=rr6$/);
  const own = page.locator(".rs-row.open");
  await expect(own).toContainText("Sara Khalid");
  await expect(own.locator(".rs-onacc")).toHaveText("On your account");
  await expect(page.locator(".rs-mine-list:not(.rs-ask) .rs-mine")).toContainText("Sara Khalid");
  await expect(page.locator(".rs-ask")).toHaveCount(0);
});

test("This is me: a row of the rider's name is offered and waits for staff; a relay asks for the legs; a refusal says why", async ({ page }) => {
  await visit(page, { signedIn: true });
  await page.goto("/results?id=7");
  await expect(page.locator(".rs-mine-list:not(.rs-ask)")).toHaveCount(0);
  const ask = page.locator(".rs-ask");
  await expect(ask.locator(".rs-you-k")).toHaveText("Is this you?");
  await expect(ask).toContainText("Sara Khalid");
  await ask.getByRole("button", { name: "This is me" }).click();
  await expect(page.locator(".rs-ask")).toHaveCount(0);
  await expect(page.locator(".rs-mine-list .rs-wait")).toHaveText("Waiting for approval");
  await expect(page.locator(".rs-row.open .rs-note-c")).toHaveText("Sent. It will show on your account once our team confirms it.");
  await expect(page.locator(".rs-row.open .rs-wait")).toHaveText("Waiting for approval");
  await expect.poll(() => writes(page, "result_claim")).toEqual([expect.objectContaining({ p_id: "c-test", p_rid: 7, p_row: "rr6", p_legs: [] })]);
  // one row of individuals is theirs at most: another finisher's opened row has no ask
  await rows(page).first().locator(".rs-row-b").click();
  await expect(rows(page).first().getByRole("button", { name: "This is me" })).toHaveCount(0);
  // a relay: the legs first
  await page.getByRole("tab", { name: "Team Olympic" }).click();
  const team = rows(page).first();
  await team.locator(".rs-row-b").click();
  await team.getByRole("button", { name: "This is me" }).click();
  await expect(team.locator(".rs-note-c.bad")).toHaveText("Choose your part of the race first.");
  await team.locator(".rs-legpick").getByRole("button", { name: "Bike" }).click();
  await expect(team.locator(".rs-legpick").getByRole("button", { name: "Bike" })).toHaveAttribute("aria-pressed", "true");
  await team.getByRole("button", { name: "This is me" }).click();
  await expect.poll(async () => (await writes(page, "result_claim")).map((a) => [a.p_row, a.p_legs])).toEqual([["rr6", []], ["tm9", ["bike"]]]);
  await expect(page.locator(".rs-mine-list")).toContainText("Your part of the race: Bike 1:02:59");
});

test("a refused ask says why; a signed-out visitor is offered nothing", async ({ page }) => {
  await visit(page, { signedIn: true });
  await rr(page, [{ link: 33, row: "tm10", legs: ["run"], status: "linked" }]);
  await page.goto("/results?id=7");
  const giulia = page.locator(".rs-rows > li", { hasText: "Giulia Bennici" });
  await giulia.locator(".rs-row-b").click();
  await giulia.getByRole("button", { name: "This is me" }).click();
  await expect(giulia.locator(".rs-note-c.bad")).toHaveText("This result is already linked to another account. Contact us if it is yours.");
  // a relay's one leg is the rider's: its place and time in Your result
  const you = page.locator(".rs-mine-list:not(.rs-ask) .rs-mine");
  await expect(you.locator(".rs-mine-place")).toHaveText("4");
  await expect(you.locator(".rs-time")).toHaveText("46:13");
  // signed out
  await page.context().clearCookies();
  await visit(page);
  await page.goto("/results?id=7");
  await rows(page).first().locator(".rs-row-b").click();
  await expect(page.getByRole("button", { name: "This is me" })).toHaveCount(0);
  await expect(page.locator(".rs-ask, .rs-mine")).toHaveCount(0);
  await page.goto("/results");
  await expect(page.locator(".rsm")).toHaveCount(0);
});
