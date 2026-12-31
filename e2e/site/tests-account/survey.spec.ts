import { expect, test, type Page } from "@playwright/test";
import { MERCH_POP } from "../xp-state";

// Surveys on micromobility.sa (the user, 2026-12-07: "featured the same way the new collection is featured and show a
// skippable pop up the first time it shows"; rentals migration 20261208100000_surveys): Home's card under the
// collection's and its pop-up once per person, centred and skippable, never together with the collection's; and the
// page at /survey and /survey/<id> - every question type, required and show_if, Skip, answers kept and resumed, Send,
// the sent answers read only or changed again, the member's version, the refusals, the sign-in before an account, and
// Arabic reading right to left. Against stub-account-db.mjs (its survey is off until a test switches it on); nothing
// real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
type Save = { done: boolean; answers: Record<string, unknown>; lang: string | null; secs: number | null; notice: string | null };
type Scene = { marks: string[]; saves: Save[]; resp: { status: string; answers: Record<string, unknown> } | null };

const scene = async (page: Page, data: Record<string, unknown> = {}) => (await (await page.request.post(`${STUB}/__survey`, { data })).json()) as Scene;
async function start(page: Page, { cookie = true, lang = "en", survey = {} as Record<string, unknown> } = {}) {
  await page.request.post(`${STUB}/__reset`);
  await scene(page, { on: true, ...survey });
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    ...(cookie ? [{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }] : []),
    { name: "NEXT_LOCALE", value: lang, url: base },
  ]);
}
const card = (page: Page) => page.locator("a.svh-card");
const pop = (page: Page) => page.locator("[data-survey-pop]");
const heading = (page: Page) => page.locator(".sv-q-l");
const next = (page: Page) => page.getByRole("button", { name: "Next", exact: true });
/** The pop-up looks for a free moment every 900 ms: long enough to know it is not coming. */
const noPop = async (page: Page) => { await page.waitForTimeout(2200); await expect(pop(page)).toHaveCount(0); };

test.describe("Home", () => {
  test("signed out there is neither; the card and the pop-up, once, centred and skippable, with their marks", async ({ page }) => {
    // before sign-in there is no survey (the user, 2026-12-22: "hide the survey from the sign in page")
    await start(page, { cookie: false });
    await page.goto("/");
    await expect(page.locator("a.mch-card")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await noPop(page);
    await start(page);
    await page.goto("/");
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator(".svh-k")).toHaveText("Survey");
    await expect(card(page).locator(".svh-t")).toHaveText("Rider survey 2026");
    await expect(card(page).locator(".svh-s")).toHaveText("12 questions · about 6 min");
    await expect(card(page)).toHaveAttribute("href", "/survey");
    // pinned at the top of the page, directly above the collection's card
    expect(await page.locator("#mm-main").evaluate((m) => [m.children[0]?.className, m.children[1]?.className].join(" | "))).toMatch(/svh-card.* \| .*mch-card/);
    const p = page.getByRole("dialog", { name: "Rider survey 2026" });
    await expect(p).toBeVisible();
    await expect(p).toContainText("We would like to hear from you.");
    await expect(p).toContainText("12 questions · about 6 min");
    const box = await p.boundingBox(), vp = page.viewportSize()!;
    expect(Math.abs(box!.x + box!.width / 2 - vp.width / 2)).toBeLessThan(4);
    expect(Math.abs(box!.y + box!.height / 2 - vp.height / 2)).toBeLessThan(vp.height / 4); // centred, never a bottom sheet
    await expect(p.getByRole("link", { name: "Start" })).toBeFocused();
    for (const b of [p.getByRole("link", { name: "Start" }), p.getByRole("button", { name: "Not now" }), p.getByRole("button", { name: "Close" })]) {
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await p.getByRole("button", { name: "Not now" }).click();
    await expect(p).toHaveCount(0);
    await page.reload();
    await expect(card(page)).toBeVisible();
    await noPop(page);
    // the database was told of the card, the pop-up and the skip; Escape skips as Not now does
    await expect.poll(async () => [...new Set((await scene(page)).marks)].sort()).toEqual(["pop", "seen", "skip"]);

    await page.evaluate(() => localStorage.clear());
    await start(page);
    await page.goto("/");
    await expect(card(page)).toHaveAttribute("href", "/survey");
    await expect(pop(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(pop(page)).toHaveCount(0);
    await expect.poll(async () => [...new Set((await scene(page)).marks)].sort()).toEqual(["pop", "seen", "skip"]);
    await page.reload();
    await noPop(page);
  });

  test("Start opens the survey; a tap outside closes the pop-up", async ({ page }) => {
    await start(page);
    await page.goto("/");
    await expect(pop(page)).toBeVisible();
    await page.locator(".rg-gate").click({ position: { x: 5, y: 5 } });
    await expect(pop(page)).toHaveCount(0);
    // its marks have landed before the scene is set anew: one that came late would count as the new survey's own
    await expect.poll(async () => (await scene(page)).marks).toContain("skip");
    await start(page, { survey: { def: { pop: { title: { en: "Two minutes?", ar: "" }, text: { en: "Help us pick next season's rides.", ar: "" } }, card: { kick: { en: "Your say", ar: "" }, title: { en: "Shape the season", ar: "" }, meta: { en: "Six quick taps", ar: "" } } } } });
    await page.evaluate(() => localStorage.clear());
    await page.goto("/");
    // staff's own words on the card and the pop-up
    await expect(card(page).locator(".svh-k")).toHaveText("Your say");
    await expect(card(page).locator(".svh-t")).toHaveText("Shape the season");
    await expect(card(page).locator(".svh-s")).toHaveText("Six quick taps");
    const p = page.getByRole("dialog", { name: "Two minutes?" });
    await expect(p).toContainText("Help us pick next season's rides.");
    await p.getByRole("link", { name: "Start" }).click();
    await expect(page).toHaveURL(/\/survey$/);
    await expect(page.locator("h1")).toHaveText("Rider survey 2026");
    await expect.poll(async () => (await scene(page)).marks).toContain("open");
  });

  test("shown once more some days later when the survey asks, twice in all, counting another device", async ({ page }) => {
    const ago = (days: number) => new Date(Date.now() - days * 864e5).toISOString();
    // shown on another device four days ago; the survey asks again after three
    await start(page, { survey: { settings: { pop_again_days: 3 }, reach: { pop_n: 1, pop_at: ago(4) } } });
    await page.goto("/");
    await expect(pop(page)).toBeVisible();
    // two days ago: not yet
    await start(page, { survey: { settings: { pop_again_days: 3 }, reach: { pop_n: 1, pop_at: ago(2) } } });
    await page.evaluate(() => localStorage.clear());
    await page.goto("/");
    await expect(card(page)).toBeVisible();
    await noPop(page);
    // without the setting a second device never shows it again
    await start(page, { survey: { reach: { pop_n: 1, pop_at: ago(40) } } });
    await page.goto("/");
    await expect(card(page)).toBeVisible();
    await noPop(page);
  });

  test("the card follows the account: Continue, gone once sent, a thank-you when kept, nothing outside the audience", async ({ page }) => {
    await start(page, { survey: { resp: { status: "partial", answers: { q1: "o1" } } } });
    await page.goto("/");
    await expect(card(page)).toHaveAttribute("data-survey-card", "partial");
    await expect(card(page).locator(".svh-go")).toHaveText("Continue");
    await expect(pop(page).getByRole("link", { name: "Continue" })).toBeVisible();

    await start(page, { survey: { resp: { status: "done", answers: { q5: "yes" } } } });
    await page.goto("/");
    await expect(page.locator("#mm-main")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await noPop(page);

    await start(page, { survey: { resp: { status: "done", answers: { q5: "yes" } }, settings: { card_after: true } } });
    await page.goto("/");
    await expect(card(page)).toHaveAttribute("data-survey-card", "done");
    await expect(card(page).locator(".svh-t")).toHaveText("Thank you");
    await expect(card(page).locator(".svh-s")).toHaveText("Your answers are in.");
    await noPop(page);

    // a survey for Community members: nothing for an account that is not one, nothing before sign-in
    await start(page, { survey: { audience: "members" } });
    await page.goto("/");
    await expect(page.locator("#mm-main")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await noPop(page);
    await start(page, { survey: { audience: "members", member: true } });
    await page.goto("/");
    await expect(card(page).locator(".svh-s")).toHaveText("2 questions · about 1 min"); // the member's version
    await start(page, { cookie: false, survey: { audience: "members" } });
    await page.context().clearCookies({ name: "mm_acct" });
    await page.goto("/");
    await expect(page.locator("#mm-main")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    // a survey that does not show before sign-in
    await start(page, { cookie: false, survey: { settings: { signed_out: false } } });
    await page.goto("/");
    await expect(page.locator("#mm-main")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });

  test("no pop-up when the survey has none, or keeps it for the booked screen; a closed survey's note", async ({ page }) => {
    await start(page, { survey: { settings: { popup: false } } });
    await page.goto("/");
    await expect(card(page)).toBeVisible();
    await noPop(page);
    await start(page, { survey: { settings: { pop_when: "after_booking" } } });
    await page.goto("/");
    await expect(card(page)).toBeVisible();
    await noPop(page);
    // "You said, we did": the closed survey's result note, to everyone it was for
    await start(page, { survey: { status: "closed", settings: { outcome_card: true } } });
    await page.goto("/");
    await expect(card(page)).toHaveAttribute("data-survey-card", "note");
    await expect(card(page).locator(".svh-k")).toHaveText("You said, we did");
    await expect(card(page).locator(".svh-s")).toHaveText("You asked for more helmets in small sizes. They are in.");
    await noPop(page);
    await card(page).click();
    await expect(page).toHaveURL(/\/survey$/);
    await expect(page.locator(".sv-out-k")).toHaveText("You said, we did");
    await expect(page.locator(".sv-out-t")).toHaveText("You asked for more helmets in small sizes. They are in.");
    // closed without a note: no card at all
    await start(page, { cookie: false, survey: { status: "closed" } });
    await page.goto("/");
    await expect(page.locator("#mm-main")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });

  test.describe("with the collection's pop-up due too", () => {
    test.use({ storageState: MERCH_POP });

    test("one pop-up a visit: the collection's goes first, and the survey's waits for the next visit", async ({ page }) => {
      await start(page);
      await page.goto("/");
      const merch = page.getByRole("dialog", { name: "MMC x KAUST" });
      await expect(merch).toBeVisible();
      await page.waitForTimeout(2200);
      await expect(pop(page)).toHaveCount(0);
      await expect(page.getByRole("dialog")).toHaveCount(1);
      // closing the collection's does not bring the survey's up on this page load
      await merch.getByRole("button", { name: "Not now" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await noPop(page);
      // the next visit: the survey's, which was never marked shown; the collection's has had its once
      await page.reload();
      await expect(pop(page)).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await pop(page).getByRole("button", { name: "Not now" }).click();
      await page.waitForTimeout(1500);
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  });
});

test("every question type, one a screen: required, show_if, Skip, Back, the most picks, a number's range, a ranking; kept as it goes and sent", async ({ page }) => {
  await start(page);
  await page.goto("/survey");
  await expect(page.locator("h1")).toHaveText("Rider survey 2026");
  await expect(page.locator(".sv-intro-t")).toHaveText("Tell us how we are doing.");
  await expect(page.locator(".sv-meta")).toHaveText("12 questions · about 6 min");
  // the consent line, with the Privacy Notice in the page's own dialog
  await expect(page.locator(".sv-consent")).toContainText("Your answers are linked to your account and seen by our team. Answering is optional, and you can skip any question.");
  await page.locator(".sv-consent").getByRole("link", { name: "Privacy Notice" }).click();
  await expect(page.locator("dialog#sv-notice")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog#sv-notice")).toBeHidden();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  // one pick, with Other and Prefer not to say last; the heading takes the focus on each screen
  await expect(heading(page)).toHaveText("How did you hear about us?");
  await expect(heading(page)).toBeFocused();
  await expect(page.locator(".sv-count")).toHaveText("1 of 10");
  const q1 = page.getByRole("radiogroup", { name: "How did you hear about us?" });
  await expect(q1.getByRole("radio")).toHaveText(["Instagram", "A friend", "Passing by", "Other", "Prefer not to say"]);
  expect((await q1.getByRole("radio").first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Skip" })).toBeVisible(); // nothing is required unless marked
  // arrow keys move inside the group
  await q1.getByRole("radio", { name: "Instagram" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(q1.getByRole("radio", { name: "A friend" })).toBeFocused();
  // a tap answers and the next screen follows by itself: the question that hangs on this answer
  await q1.getByRole("radio", { name: "A friend" }).click();
  await expect(heading(page)).toHaveText("Which friend?");
  await expect(page.locator(".sv-count")).toHaveText("2 of 11");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(q1.getByRole("radio", { name: "A friend" })).toHaveAttribute("aria-checked", "true");
  await next(page).click();
  await page.getByRole("textbox", { name: "Which friend?" }).fill("Omar");
  await page.keyboard.press("Enter");

  // several picks, two at most
  await expect(heading(page)).toHaveText("What do you ride for?");
  await expect(page.locator(".sv-q-h")).toHaveText("Choose up to two.");
  const q3 = page.getByRole("group", { name: "What do you ride for?" });
  await q3.getByRole("checkbox", { name: "Fitness" }).click();
  await q3.getByRole("checkbox", { name: "Fun" }).click();
  await q3.getByRole("checkbox", { name: "Commuting" }).click();
  await expect(page.locator(".sv-q .sv-err")).toHaveText("Choose up to 2.");
  await expect(q3.getByRole("checkbox", { name: "Commuting" })).toHaveAttribute("aria-checked", "false");
  await next(page).click();

  // a list to choose from, with Other and its text
  await expect(heading(page)).toHaveText("Which branch do you visit?");
  await page.getByRole("combobox", { name: "Which branch do you visit?" }).selectOption("other");
  await expect(page.getByRole("textbox", { name: "Your answer" })).toBeFocused();
  await page.getByRole("textbox", { name: "Your answer" }).fill("Obhur");
  await next(page).click();

  // yes or no, required: marked, no Skip, and not passed without an answer
  await expect(heading(page)).toContainText("Would you ride with us again?");
  await expect(heading(page).locator(".sv-req")).toHaveText("Required");
  await expect(page.getByRole("button", { name: "Skip" })).toHaveCount(0);
  await next(page).click();
  await expect(page.locator(".sv-q .sv-err")).toHaveText("Please answer this question.");
  await expect(heading(page)).toBeFocused();
  await page.getByRole("radio", { name: "Yes" }).click();

  // a scale of numbered buttons with its two end labels; each point's own label is its accessible name
  await expect(heading(page)).toHaveText("How easy was booking?");
  const q6 = page.getByRole("radiogroup", { name: "How easy was booking?" });
  await expect(q6.getByRole("radio")).toHaveCount(5);
  await expect(page.locator(".sv-lo")).toHaveText("Very hard");
  await expect(page.locator(".sv-hi")).toHaveText("Very easy");
  expect((await q6.getByRole("radio").first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await q6.getByRole("radio", { name: "4 · Easy" }).click();

  // 0 to 10, each number a 44px target also on a phone (two rows); a low score opens its follow-up
  await expect(heading(page)).toHaveText("How likely are you to recommend us?");
  const q7 = page.getByRole("radiogroup", { name: "How likely are you to recommend us?" });
  await expect(q7.getByRole("radio")).toHaveCount(11);
  const pt = (await q7.getByRole("radio").first().boundingBox())!;
  expect(pt.height).toBeGreaterThanOrEqual(44);
  expect(pt.width).toBeGreaterThanOrEqual(40);
  await q7.getByRole("radio", { name: "3", exact: true }).click();
  await expect(heading(page)).toHaveText("What should we fix first?");
  await page.getByRole("button", { name: "Skip" }).click();

  // drawn stars
  await expect(heading(page)).toHaveText("Rate the bikes");
  await page.getByRole("radio", { name: "4 of 5" }).click();

  // a number within its range
  await expect(heading(page)).toHaveText("How many rides a month?");
  await page.getByRole("spinbutton", { name: "How many rides a month?" }).fill("99");
  await next(page).click();
  await expect(page.locator(".sv-q .sv-err")).toHaveText("Enter a number from 0 to 60.");
  await page.getByRole("spinbutton", { name: "How many rides a month?" }).fill("8");
  await next(page).click();

  // a ranking: tapped in, then moved by its buttons
  await expect(heading(page)).toHaveText("Rank what matters most");
  await page.locator(".sv-rank-pool").getByRole("button", { name: "Bikes" }).click();
  await page.locator(".sv-rank-pool").getByRole("button", { name: "Price" }).click();
  await expect(page.locator(".sv-rank-l")).toHaveText(["Bikes", "Price"]);
  await page.getByRole("button", { name: "Move up · Price" }).click();
  await expect(page.locator(".sv-rank-l")).toHaveText(["Price", "Bikes"]);
  await expect(page.getByRole("button", { name: "Move down · Price" })).toBeFocused(); // at the top: the keyboard is on its other arrow
  expect((await page.getByRole("button", { name: "Remove · Bikes" }).boundingBox())!.width).toBeGreaterThanOrEqual(44);
  await next(page).click();

  // a note is a screen of its own
  await expect(heading(page)).toHaveText("Almost done");
  await expect(page.locator(".sv-q-h")).toHaveText("One last question.");
  await next(page).click();

  // the last screen sends; answers were kept on the way
  await expect(heading(page)).toHaveText("Anything else?");
  await expect(page.locator(".sv-count")).toHaveText("12 of 12");
  await expect.poll(async () => (await scene(page)).saves.some((s) => !s.done)).toBe(true);
  await page.getByRole("textbox", { name: "Anything else?" }).fill("  More Saturday rides, please.  ");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".sv-thanks-t")).toHaveText("Thank you");
  await expect(page.locator(".sv-thanks-p")).toHaveText("Thanks, Sara. See you on the road.");
  const st = await scene(page);
  const sent = st.saves.at(-1)!;
  expect(sent.done).toBe(true);
  expect(sent.answers).toEqual({ q1: "o2", q2: "Omar", q3: ["o1", "o2"], q4: "other", "q4:o": "Obhur", q5: "yes", q6: 4, q7: 3, q9: 4, q10: 8, q11: ["o1", "o2"], q12: "More Saturday rides, please." });
  expect(sent.lang).toBe("en");
  expect(sent.notice).toMatch(/^2026-\d\d-\d\d$/); // this site's Privacy Notice version
  expect(typeof sent.secs).toBe("number");
  expect(st.marks).toContain("open");

  // Done leads Home, where the card has gone; the survey reopened shows the answers, read only
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.locator("#mm-main")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await page.goto("/survey");
  await expect(page.locator(".sv-view-h")).toHaveText("Your answers");
  await expect(page.locator(".sv-view-q").filter({ hasText: "Which branch do you visit?" }).locator(".sv-view-a")).toHaveText("Other: Obhur");
  await expect(page.locator(".sv-view-q").filter({ hasText: "Rank what matters most" }).locator(".sv-view-a")).toHaveText("1. Price 2. Bikes");
  await expect(page.locator(".sv-view-q").filter({ hasText: "Rate the bikes" }).locator(".sv-view-a")).toHaveText("4 of 5");
  await expect(page.locator(".sv-view-q").filter({ hasText: "What should we fix first?" }).locator(".sv-view-a")).toHaveText("Not answered");
  await expect(page.getByRole("button", { name: "Change my answers" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
});

test("answers are kept as the rider goes, and the survey reopens at the first question without one", async ({ page }) => {
  await start(page);
  await page.goto("/survey");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("radio", { name: "Instagram" }).click();
  await expect(heading(page)).toHaveText("What do you ride for?");
  await expect.poll(async () => (await scene(page)).resp).toEqual({ status: "partial", version: "other", answers: { q1: "o1" } });
  await page.reload();
  // no intro again: straight to where it stopped
  await expect(heading(page)).toHaveText("What do you ride for?");
  await expect(page.locator(".sv-count")).toHaveText("2 of 10");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Instagram" })).toHaveAttribute("aria-checked", "true");
  // Prefer not to say is an answer of its own
  await page.getByRole("radio", { name: "Prefer not to say" }).click();
  await expect(heading(page)).toHaveText("What do you ride for?");
  await expect.poll(async () => (await scene(page)).resp?.answers).toEqual({ q1: "pnts" });
  await page.goto("/");
  await expect(card(page).locator(".svh-go")).toHaveText("Continue");
});

test("all on one page: each point's label, Send checks what is required, and a sent survey can be changed when it allows", async ({ page }) => {
  await start(page, { survey: { settings: { layout: "page", allow_edit: true, anonymous: true } } });
  await page.goto("/survey");
  // the survey says the answers arrive without the name
  await expect(page.locator(".sv-consent")).toContainText("Your answers reach our team without your name.");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(heading(page)).toHaveCount(11); // q2 and q8 wait for their answers
  await expect(page.locator(".sv-count, .sv-bar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
  await expect(page.locator('.sv-q[data-q="q6"] .sv-pt-l')).toHaveText(["Very hard", "Hard", "Neutral", "Easy", "Very easy"]);
  await page.getByRole("radio", { name: "A friend" }).click();
  await expect(heading(page)).toHaveCount(12); // its follow-up appears in place
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const q5 = page.locator('.sv-q[data-q="q5"]');
  await expect(q5.locator(".sv-err")).toHaveText("Please answer this question.");
  await expect(q5.locator(".sv-q-l")).toBeFocused();
  expect((await scene(page)).saves.filter((s) => s.done)).toHaveLength(0);
  await q5.getByRole("radio", { name: "No", exact: true }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".sv-thanks-t")).toHaveText("Thank you");
  await page.goto("/survey");
  await expect(page.locator(".sv-view-q").filter({ hasText: "Would you ride with us again?" }).locator(".sv-view-a")).toHaveText("No");
  await page.getByRole("button", { name: "Change my answers" }).click();
  await page.locator('.sv-q[data-q="q5"]').getByRole("radio", { name: "Yes" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".sv-thanks-t")).toHaveText("Thank you");
  const st = await scene(page);
  expect(st.saves.filter((s) => s.done)).toHaveLength(2);
  expect(st.resp?.answers).toEqual({ q1: "o2", q5: "yes" });
});

test("a bar for progress, no Back when the survey says so, and the member's own questions", async ({ page }) => {
  await start(page, { survey: { member: true, settings: { progress: "bar", back: false } } });
  await page.goto("/survey");
  await expect(page.locator(".sv-meta")).toHaveText("2 questions · about 1 min");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator("progress.sv-bar")).toHaveAttribute("aria-label", "1 of 2");
  await page.getByRole("radio", { name: "Yes" }).click();
  await expect(heading(page)).toHaveText("Which ride do you join most?");
  await expect(page.locator("progress.sv-bar")).toHaveAttribute("value", "2");
  await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(0);
  await page.getByRole("radio", { name: "Wednesday" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click(); // the last screen never sends by itself
  await expect(page.locator(".sv-thanks-t")).toHaveText("Thank you");
  await expect(page.locator(".sv-thanks-p")).toHaveText("Thanks, Sara. See you on the road.");
  expect((await scene(page)).resp).toEqual({ status: "done", version: "member", answers: { q5: "yes", q20: "o2" } });
  // no count either when progress is off
  await start(page, { survey: { settings: { progress: "off" } } });
  await page.goto("/survey");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(heading(page)).toHaveText("How did you hear about us?");
  await expect(page.locator(".sv-count, .sv-bar")).toHaveCount(0);
});

test("every refusal has its words; a survey that is not featured opens by its link", async ({ page }) => {
  await start(page, { survey: { status: "closed" } });
  await page.goto("/survey/7");
  await expect(page.locator(".sv-refuse")).toHaveText(/This survey has closed\./);
  await start(page, { survey: { audience: "members" } });
  await page.goto("/survey");
  await expect(page.locator(".sv-refuse")).toHaveText(/This survey is not for your account\./);
  await start(page, { survey: { on: false } });
  await page.goto("/survey");
  await expect(page.locator(".sv-refuse")).toHaveText(/This survey is not available\./);
  await start(page, { survey: { featured: false } });
  await page.goto("/survey");
  await expect(page.locator(".sv-refuse")).toHaveText(/This survey is not available\./);
  await page.goto("/survey/7");
  await expect(page.locator(".sv-intro-t")).toHaveText("Tell us how we are doing.");
  await page.goto("/survey/8");
  await expect(page.locator(".sv-refuse")).toHaveText(/This survey is not available\./);
  expect((await page.goto("/survey/abc"))!.status()).toBe(404);

  // refused on Send: too many saves stays on the page; a survey closed meanwhile says so
  await start(page, { survey: { member: true, settings: { autosave: false } } });
  await page.goto("/survey");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("radio", { name: "Yes" }).click();
  await expect(heading(page)).toHaveText("Which ride do you join most?");
  await scene(page, { rate: true });
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".sv-send-err")).toHaveText("Too many saves. Please try again in a while.");
  await scene(page, { rate: false, status: "closed" });
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".sv-refuse")).toHaveText(/This survey has closed\./);
  expect((await scene(page)).resp).toBeNull(); // autosave off: nothing was kept on the way
});

test("signed out: the survey leads to the sign-in, which comes back to it", async ({ page }) => {
  await start(page, { cookie: false, survey: { def: { pop: { title: { en: "", ar: "" }, text: { en: "Help us pick next season's rides.", ar: "" } } } } });
  await page.context().clearCookies({ name: "mm_acct" });
  await page.goto("/survey");
  await expect(page.locator("h1")).toHaveText("Rider survey 2026");
  await expect(page.locator(".sv-intro-t")).toHaveText("Help us pick next season's rides.");
  await expect(page.locator(".sv-meta")).toHaveText("12 questions · about 6 min");
  await expect(page.getByRole("link", { name: "Sign in to start" })).toHaveAttribute("href", "/account?next=%2Fsurvey");
  await page.goto("/survey/7");
  await expect(page.getByRole("link", { name: "Sign in to start" })).toHaveAttribute("href", "/account?next=%2Fsurvey%2F7");
  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
});

test("in Arabic: the survey's Arabic words, English where staff wrote none, and a scale that mirrors with the same value", async ({ page }) => {
  await start(page, { lang: "ar" });
  await page.goto("/");
  await expect(card(page).locator(".svh-t")).toHaveText("استبيان الدرّاجين 2026");
  await expect(pop(page).getByRole("link", { name: "بدء" })).toBeVisible();
  await pop(page).getByRole("button", { name: "ليس الآن" }).click();
  await page.goto("/survey");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("h1")).toHaveText("استبيان الدرّاجين 2026");
  await expect(page.locator(".sv-intro-t")).toHaveText("أخبرنا عن تجربتك معنا.");
  await page.getByRole("button", { name: "بدء", exact: true }).click();
  await expect(heading(page)).toHaveText("كيف سمعت عنا؟");
  // "Passing by" has no Arabic: the English shows
  await expect(page.getByRole("radio")).toHaveText(["إنستغرام", "صديق", "Passing by", "أخرى", "أفضّل عدم الإجابة"]);
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "تخطٍّ" }).click();
  await page.getByRole("radio", { name: "نعم" }).click();
  await expect(heading(page)).toHaveText("ما مدى سهولة الحجز؟");
  // the row follows the page: 1 is at the right, 5 at the left, and the first end label sits with 1
  const one = (await page.getByRole("radio", { name: /^1/ }).boundingBox())!, five = (await page.getByRole("radio", { name: /^5/ }).boundingBox())!;
  expect(one.x).toBeGreaterThan(five.x);
  const lo = (await page.locator(".sv-lo").boundingBox())!, hi = (await page.locator(".sv-hi").boundingBox())!;
  await expect(page.locator(".sv-lo")).toHaveText("صعب جدًا");
  expect(lo.x).toBeGreaterThan(hi.x);
  await page.getByRole("radio", { name: /^5/ }).click();
  await expect(heading(page)).toHaveText("How likely are you to recommend us?");
  await expect.poll(async () => (await scene(page)).resp?.answers).toEqual({ q5: "yes", q6: 5 }); // the stored value is the same
  expect((await scene(page)).saves.at(-1)!.lang).toBe("ar");
});
