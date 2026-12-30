import { expect, test, type Page } from "@playwright/test";

// The last enhancements of Experiences (the owner, 2026-12-25: cards 11, 32, 40, 47, 53, 61, 64 and 65) against
// stub-account-db.mjs: the application that waits for staff in place of Apply, one tap to the other language, the short
// footer, one pop-up after a race and a dot on Results, the bike of a T100 registration chosen on its ticket, the T100
// card of a registered rider, help on arrival with its yes asked at every save, and the badges strip. Nothing real is
// read or written. SHOTS=<folder> also keeps a picture of each.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8798}`;
const pad = (n: number) => String(n).padStart(2, "0");
const day = (n: number) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
type State = { bookings: Record<string, unknown>[]; writes: { fn: string; a: Record<string, unknown> }[] };
const state = async (page: Page) => (await (await page.request.get(`${STUB}/__state`)).json()) as State;
const calls = async (page: Page, fn: string) => (await state(page)).writes.filter((w) => w.fn === fn);
const fn = (page: Page, o: object) => page.request.post(`${STUB}/__fn`, { data: o });
const GATES = { community_member: false, customer_help: { ok: true, kinds: [], on: ["bike", "walk", "hear", "with"] } };

async function start(page: Page, o: { lang?: string; signedIn?: boolean; bookings?: object[] } = {}) {
  await page.request.post(`${STUB}/__reset`);
  await page.request.post(`${STUB}/__tix`, { data: { sessions: SESSIONS, bookings: o.bookings ?? [] } });
  const base = test.info().project.use.baseURL as string;
  await page.context().addCookies([
    ...(o.signedIn === false ? [] : [{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: base }]),
    { name: "NEXT_LOCALE", value: o.lang ?? "en", url: base },
  ]);
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
}
/** Nothing wider than the screen, the header's buttons included (they are clipped, not scrolled). */
const noSideScroll = (page: Page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth;
  return document.documentElement.scrollWidth <= w + 1 && [...document.querySelectorAll("header a, header button")].map((e) => e.getBoundingClientRect()).every((b) => !b.width || (b.left >= -1 && b.right <= w + 1));
});
/** A picture at the sizes the owner looks at: 390 and 320 on a phone's run, 1440 on a computer's. */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS;
  if (!dir) return;
  const size = page.viewportSize()!, phone = test.info().project.name === "phone";
  for (const w of phone ? [390, 320] : [1440]) { await page.setViewportSize({ width: w, height: phone ? 844 : 900 }); await page.waitForTimeout(250); await page.screenshot({ path: `${dir}/${name}-${w}.png` }); expect(await noSideScroll(page), `${name} at ${w}`).toBe(true); }
  await page.setViewportSize(size);
}
const centred = async (page: Page, sel: string) => {
  const b = (await page.locator(sel).boundingBox())!, w = await page.evaluate(() => document.documentElement.clientWidth);
  expect(Math.abs(b.x + b.width / 2 - w / 2)).toBeLessThan(10);
};
const T100 = "2027-04-23";
const T1 = { id: `${T100}-t1`, session_date: T100, day: "Friday", title: null, ride_kind: "t100r", event_kind: "community", bike_slots: "{}", needs_approval: false, hide_queue: true, meet_url: null, paid_ride: false, open_to_all: false,
  status: "open", location: null, breakfast_name: null, breakfast_url: null, price: null };
const JCC = (n: number) => ({ id: "s-jcc9", session_date: day(n), day: "Sunday", title: null, ride_kind: null, event_kind: "regular", bike_slots: JSON.stringify({ _time: "20:00-22:00" }), needs_approval: false, hide_queue: true, meet_url: null,
  paid_ride: true, open_to_all: true, status: "open", location: null, breakfast_name: null, breakfast_url: null, price: null });
const SAT = { ...JCC(4), id: "s-satm", ride_kind: "saturday", event_kind: "community", open_to_all: false, paid_ride: false };
// the same for every case: the site keeps the list of sessions for a minute, longer than a case lasts
// Victory Lap, registered and paid on its organiser's website
const VL = { ...JCC(6), id: "s-vlap", ride_kind: "vlap", event_kind: "community", title: "Victory Lap 2nd Edition", open_to_all: false, paid_ride: false, capacity: 100, bike_slots: JSON.stringify({ _time: "16:00" }), vl: { ed: 2, pay_url: "https://example.com/race" } };
const SESSIONS = [T1, JCC(3), SAT, VL];
const SEAT = (more: object = {}) => ({ id: "e-t1", session_id: T1.id, session_date: T100, session_day: "Friday", status: "waiting", queue_num: 5, price: 0, paid: false, name: "Sara Khalid", type_preference: "Any", tri_race: "sprint", ...more });

for (const lang of ["en", "ar"]) {
  test(`help when I arrive (${lang}): the yes is asked at every save, Remove needs none, and nothing is kept in the browser`, async ({ page }) => {
    await start(page, { lang });
    await page.goto("/account/riding");
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator(".ah-list")).toHaveCount(0); // a database without the function: no row
    await fn(page, GATES);
    await page.reload();
    await page.locator(".ah-list .acm-row").click();
    const d = page.locator("dialog.ah-dlg");
    await expect(d).toBeVisible();
    await centred(page, "dialog.ah-dlg");
    await expect(d.locator(".ah-ks input")).toHaveCount(4);
    await expect(d.locator(".ah-yes input")).not.toBeChecked();
    await expect(d.locator("a.ah-wa")).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+$/);
    await d.locator(".ah-ks label").nth(1).click();
    await shot(page, `help-${lang}`);
    await d.locator(".ah-btn.go").click();
    await expect(d.getByRole("alert")).not.toBeEmpty();
    expect(await calls(page, "customer_help_set")).toHaveLength(0);
    await d.locator(".ah-yes").click();
    // a refusal is no success: the pop-up stays and says so
    await fn(page, { customer_help_set: { ok: false, error: "bad" } });
    await d.locator(".ah-btn.go").click();
    await expect(d.getByRole("alert")).not.toBeEmpty();
    await expect(d).toBeVisible();
    await fn(page, { customer_help_set: { ok: true, kinds: ["walk"] } });
    await d.locator(".ah-btn.go").click();
    await expect(d).toBeHidden();
    expect((await calls(page, "customer_help_set")).at(-1)!.a).toMatchObject({ p_kinds: ["walk"], p_yes: true });
    await expect(page.locator(".ah-v")).toBeVisible();
    expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, document.cookie]))).not.toContain("walk");
    // again: ticked as kept, the yes not
    await page.locator(".ah-list .acm-row").click();
    await expect(d.locator(".ah-ks input").nth(1)).toBeChecked();
    await expect(d.locator(".ah-yes input")).not.toBeChecked();
    await fn(page, { customer_help_set: { ok: true, kinds: [] } });
    await d.locator(".ah-btn").first().click();
    await expect(d).toBeHidden();
    expect((await calls(page, "customer_help_set")).at(-1)!.a).toMatchObject({ p_kinds: [], p_yes: false });
    expect(await noSideScroll(page)).toBe(true);
  });

  test(`the T100 ticket (${lang}): type not chosen, then the type with its price and the height`, async ({ page }) => {
    await start(page, { lang, bookings: [SEAT()] });
    await page.goto("/bookings");
    const card = page.locator(".tk-card.ev-t100r");
    await expect(card.locator(".tk-t1-bk")).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await card.locator(".tk-t1-pick").click();
    const d = page.locator("dialog.t1b-dlg");
    await expect(d.locator(".t1b-o")).toHaveCount(6);
    await centred(page, "dialog.t1b-dlg");
    await expect(d.locator(".t1b-o").first()).toContainText("210");
    await d.locator(".t1b-save").click();
    await expect(d.getByRole("alert")).not.toBeEmpty();
    await d.locator(".t1b-o").nth(1).click();
    await expect(d.locator(".t1b-h input")).toHaveValue("168"); // the account's height
    await shot(page, `t100-ticket-${lang}`);
    // the database has no such function yet: said, and nothing shown as saved
    await d.locator(".t1b-save").click();
    await expect(d.getByRole("alert")).not.toBeEmpty();
    await fn(page, { customer_t100_bike: { ok: true, type_preference: "Hybrid", size: "S", height: 168 } });
    await d.locator(".t1b-save").click();
    await expect(d).toBeHidden();
    expect((await calls(page, "customer_t100_bike")).at(-1)!.a).toMatchObject({ p_entry_id: "e-t1", p_type: "Hybrid", p_height: 168, p_size: "S" });
    expect(await noSideScroll(page)).toBe(true);
  });

  test(`registering for the T100 here (${lang}): the code, the race, the bike, the promise, then booked`, async ({ page }) => {
    await start(page, { lang });
    await page.route("**/api/account/emergency", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { signedIn: true, need: false, two: true } }) : r.continue()));
    await fn(page, { customer_set_tri_race: true });
    await page.goto(`/experiences/saudi-arabia-t100/${T100}/book`);
    const step = page.locator("[data-kind-step=t100]"), on = page.locator(".bk-foot .bk-btn");
    await expect(step.locator(".xpb-t1-code")).toHaveText("MICROMOBILITY15");
    await expect(step.locator("#xpb-t1-race [data-opt]")).toHaveCount(6);
    // the first thing missing is said at its own question, one at a time
    await on.click();
    await expect(step.locator("#xpb-t1-race [role=alert]")).not.toBeEmpty();
    await step.locator("[data-opt=run5k]").click();
    await expect(step.locator("#xpb-t1-bike")).toHaveCount(0); // a run has no bike
    await step.locator("[data-opt=sprint_relay]").click();
    await expect(step.locator("#xpb-t1-bike [data-opt]")).toHaveCount(3);
    await step.locator("[data-opt=mate]").click();
    await step.locator("[data-opt=sprint]").click();
    await expect(step.locator("#xpb-t1-bike [aria-checked=true]")).toHaveCount(0); // no teammate on a race of one's own
    await on.click();
    await expect(step.locator("#xpb-t1-bike [role=alert]")).not.toBeEmpty();
    await step.locator("[data-opt=rent]").click();
    await on.click();
    await expect(step.locator("#xpb-t1-must [role=alert]")).not.toBeEmpty();
    await step.locator("#xpb-t1-must input").check();
    await shot(page, `t100-step-${lang}`);
    await on.click();
    await expect(page.locator(".xpb-kfacts [data-row=race]")).toBeVisible();
    await expect(page.locator(".xpb-kfacts [data-row=bike]")).toBeVisible();
    await expect(page.locator(".bk-sum-tot, .xpb-facts [data-row=pay], .xpb-facts [data-row=cancel]")).toHaveCount(0); // no price and no rule of ours
    await page.locator("#bk-wv-cb").check();
    await shot(page, `t100-review-${lang}`);
    await on.click();
    // booked: the race is entered on T100's own site, asked at once
    const gate = page.locator(".rr-t100");
    await expect(gate).toBeVisible();
    await expect(gate.locator("a.rr-link")).toHaveAttribute("href", /^https:\/\/in\.registrations\.protriathletes\.org\//);
    const row = ((await calls(page, "customer_create_booking"))[0].a.p_entries as Record<string, unknown>[])[0];
    expect(row).toMatchObject({ session_id: T1.id, type_preference: "Any", height: null, size: "", tri_race: "sprint", status: "waiting" });
    expect((await calls(page, "customer_set_tri_race"))[0].a).toMatchObject({ p_race: "sprint" });
    await expect(page.locator(".tk-card.ev-t100r .tk-t1-bk")).toBeAttached();
    await expect(page.locator(".gwallet, .awallet")).toHaveCount(0);
  });

  test(`registering for Victory Lap here (${lang}): the team's code, the agreement, then the last step on the organiser's website`, async ({ page }) => {
    await start(page, { lang });
    await page.route("**/api/account/emergency", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { signedIn: true, need: false, two: true } }) : r.continue()));
    const at = `/experiences/victory-lap/${day(6)}/book`, on = page.locator(".bk-foot .bk-btn"), step = page.locator("[data-kind-step=runner]");
    // neither a member nor a holder of its tag: said in its own words, with the way to apply
    await fn(page, { community_member: false, vlap_member: false });
    await page.goto(at);
    await expect(page.locator(".bk-backdrop .bk-pop-title")).toContainText(lang === "ar" ? "فيكتوري لاب" : "Victory Lap");
    await fn(page, { vlap_member: true, vl_team_peek: [{ team: "VL-4K7Q", race: "xd", div: "op", partner: "Omar", need: "female", is_full: false }], customer_vl_teams: [{ entry_id: "e-new1", team: "VL-4K7Q", partner: "Omar" }] });
    await page.goto(at);
    await expect(step).toBeVisible();
    await on.click();
    await expect(step.locator("#xpb-vl-race [role=alert]")).not.toBeEmpty();
    await step.locator("#xpb-vl-race [data-opt=xd]").click();
    await step.locator("#xpb-vl-team [data-opt=join]").click();
    await step.locator("#xpb-vl-code").fill("4k7q");
    await step.locator(".xpb-vl-code button").click();
    await expect(step.locator("#xpb-vl-join [role=status]")).toContainText("Omar");
    expect((await calls(page, "vl_team_peek"))[0].a).toMatchObject({ p_session_id: VL.id, p_code: "VL-4K7Q" });
    await on.click();
    await expect(step.locator("#xpb-vl-shirt [role=alert]")).not.toBeEmpty();
    await step.locator("#xpb-vl-shirt [data-opt=M]").click();
    await shot(page, `vlap-step-${lang}`);
    await on.click();
    const agree = page.locator(".xpb-kpop");
    await expect(agree.locator(".xpb-k-list li")).toHaveCount(8);
    await agree.locator("input[type=checkbox]").check();
    await agree.locator(".bk-pop-foot .bk-btn").click();
    await expect(page.locator(".xpb-kfacts [data-row=team]")).toContainText("Omar");
    await expect(page.locator(".bk-sum-tot, .xpb-facts [data-row=pay], .xpb-facts [data-row=cancel]")).toHaveCount(0); // no price of ours
    await page.locator("#bk-wv-cb").check();
    await on.click();
    const last = page.locator("dialog.vt-dlg[open]");
    await expect(last.locator("a.vk-go")).toHaveAttribute("href", "https://example.com/race");
    const row = ((await calls(page, "customer_create_booking"))[0].a.p_entries as Record<string, unknown>[])[0];
    expect(row).toMatchObject({ session_id: VL.id, type_preference: "None", share_ok: true, vl: { race: "xd", div: "op", shirt: "M", join: "VL-4K7Q" } });
    await last.locator(".vt-x").click();
    await expect(page.locator(".tk-card .tk-vl-team")).toContainText("Omar");
  });

  test(`the T100 card (${lang}): My race and the next session to train at, for a registered rider alone`, async ({ page }) => {
    await start(page, { lang, bookings: [SEAT()] });
    // Home's slim row opens the rider's bookings (the owner's picks 1 and 77, 2026-12-30)
    await page.goto("/");
    const row = page.locator("[data-t100-card]");
    await expect(row).toHaveAttribute("data-t100-card", "mine");
    await expect(row).toHaveAttribute("href", "/bookings");
    expect((await row.boundingBox())!.height).toBeLessThanOrEqual(56);
    await shot(page, `t100-card-home-${lang}`);
    expect(await noSideScroll(page)).toBe(true);
    await page.goto("/experiences");
    const card = page.locator("[data-t100-card]");
    await expect(card).toHaveAttribute("data-t100-card", "mine");
    await expect(card.locator("a.t1h-hit")).toHaveAttribute("href", "/bookings");
    await expect(card.locator("a.t1h-hit")).toHaveCSS("color", "rgb(2, 22, 45)"); // dark on the mint
    await expect(card.locator("a.t1h-tr")).toHaveAttribute("href", new RegExp(`/experiences/open-sports-day/${day(3)}$`));
    await card.scrollIntoViewIfNeeded();
    await shot(page, `t100-card-list-${lang}`);
    expect(await noSideScroll(page)).toBe(true);
    // two boxes, never seconds; the days lead from the reading side
    const x = await page.locator(".t1h-c").evaluateAll((l) => l.map((e) => e.getBoundingClientRect().x));
    expect(x).toHaveLength(2);
    expect(lang === "ar" ? x[0] > x[1] : x[0] < x[1]).toBe(true);
  });

  test(`Home's Coming up (${lang}): the dates anyone can book, for a rider and a visitor alike, never the race or a members' ride`, async ({ page }) => {
    for (const signedIn of [true, false]) {
      await page.context().clearCookies();
      await start(page, { lang, signedIn });
      await page.goto("/");
      const rows = page.locator(".hm-up-d");
      await expect(rows).toHaveCount(1);
      await expect(rows.locator(".hm-up-t")).toHaveAttribute("href", `/experiences/open-sports-day/${day(3)}`);
      await expect(rows.locator(".hm-up-go")).toHaveAttribute("href", `/experiences/open-sports-day/${day(3)}/book`);
      expect(await noSideScroll(page)).toBe(true);
      // the whole row opens the date, its line of hours too
      const line = rows.locator(".hm-up-s");
      await line.scrollIntoViewIfNeeded();
      const b = (await line.boundingBox())!;
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await expect(page).toHaveURL(new RegExp(`/experiences/open-sports-day/${day(3)}$`));
    }
  });

  test(`after a race (${lang}): one pop-up, remembered on the account, and the dot on Results for the rest`, async ({ page }) => {
    await start(page, { lang });
    const post = { id: 7, event: "KAUST Triathlon", event_ar: "ترايثلون كاوست", title: "KAUST Triathlon results", title_ar: "نتائج ترايثلون كاوست", date: day(-1), link: null, photo: false, members_only: false, published_at: `${day(0)}T00:00:00Z`, detailed: true };
    await fn(page, { community_member: false, customer_race_seen: { ok: true }, customer_race_news: { ok: true, dot: false, race: { why: "post", post, links: [], medal: null, rids: [7], lids: [], slugs: [] } } });
    await page.goto("/account");
    const d = page.getByRole("dialog", { name: lang === "ar" ? "نتائج ترايثلون كاوست" : "KAUST Triathlon results" });
    await expect(d).toBeVisible({ timeout: 30000 });
    await shot(page, `race-${lang}`);
    await expect.poll(async () => (await calls(page, "customer_race_seen")).length).toBe(1);
    expect((await calls(page, "customer_race_seen"))[0].a).toMatchObject({ p_rids: [7] });
    await fn(page, { customer_race_news: { ok: true, dot: true, race: null } });
    await page.goto("/experiences");
    await expect(page.locator(".mm-nav-new").first()).toBeAttached({ timeout: 30000 });
    // seen without opening anything: on the word itself, or on the phone's menu button
    await expect(page.locator(".mm-nav-new .mm-nav-dot:visible, .mm-nav-burger .mm-nav-dot:visible").first()).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await shot(page, `dot-${lang}`);
  });

  test(`an application with our team (${lang}): read in place of Apply, and the short footer`, async ({ page }) => {
    await start(page, { lang });
    const track = "a".repeat(48);
    await fn(page, { community_member: false, customer_community_me: { ok: true, pending: true, track } });
    await page.goto(`/experiences/saturday-ride/${day(4)}`);
    await expect(page.locator(`a[href*="track=${track}"]`).first()).toBeVisible();
    await shot(page, `applied-${lang}`);
    const foot = page.locator("footer");
    await expect(foot.locator(".mm-foot-row a").first()).toBeVisible();
    await expect(foot.locator('a[href^="/shop"], a[href^="/bikes"]')).toHaveCount(0);
    await expect(foot.locator('.mm-foot-row a[href="/help"]')).toBeVisible(); // the Help Center, not an order's tracking
    await foot.scrollIntoViewIfNeeded();
    await shot(page, `footer-${lang}`);
    expect(await noSideScroll(page)).toBe(true);
    // the shop's own pages keep theirs
    await page.goto("/bikes");
    await expect(page.locator("footer .mm-foot-row")).toHaveCount(0);
  });
}

test("the other language is one tap away, on the same page", async ({ page }) => {
  const said: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|script tag while rendering/.test(m.text())) said.push(m.text().slice(0, 600)); });
  await start(page, { signedIn: false });
  await page.goto("/experiences");
  await shot(page, "language-en");
  await page.locator(".mm-lang-sw").first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page).toHaveURL(/\/experiences/);
  await shot(page, "language-ar");
  await page.locator(".mm-lang-sw").first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(said).toEqual([]);
});

test("My Account shows the badges on the page itself, and Badges does not repeat them", async ({ page }) => {
  await start(page);
  await page.goto("/account");
  await expect(page.locator(".acm-idc a.acm-bd")).toBeVisible();
  await shot(page, "badges-en");
  await page.goto("/account/badges");
  await expect(page.locator("a.acm-bd")).toHaveCount(0);
});

test("the header's buttons all fit a 320 px screen, on the pages with the bag too", async ({ page }) => {
  for (const lang of ["en", "ar"]) {
    await start(page, { lang });
    await page.setViewportSize({ width: 320, height: 640 });
    for (const at of ["/experiences", "/account", "/bikes"]) {
      await page.goto(at);
      await expect(page.locator(".mm-lang-sw").first()).toBeVisible();
      expect(await noSideScroll(page), `${lang} ${at}`).toBe(true);
    }
  }
});

test("Victory Lap: the answer to a team's code is dropped once another race is picked", async ({ page }) => {
  await start(page, { lang: "en" });
  await page.route("**/api/account/emergency", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { signedIn: true, need: false, two: true } }) : r.continue()));
  await fn(page, { vlap_member: true });
  let answer = () => {};
  const held = new Promise<void>((go) => { answer = go; });
  await page.route("**/api/booking/kind", async (r) => { await held; await r.fulfill({ json: { ok: true, race: "xd", div: "op", partner: "Omar", need: null, full: false } }).catch(() => {}); });
  await page.goto(`/experiences/victory-lap/${day(6)}/book`);
  const step = page.locator("[data-kind-step=runner]");
  await step.locator("#xpb-vl-race [data-opt=xd]").click();
  await step.locator("#xpb-vl-team [data-opt=join]").click();
  await step.locator("#xpb-vl-code").fill("4k7q");
  await step.locator(".xpb-vl-code button").click();
  await expect(page.locator(".bk-foot .bk-btn")).toBeDisabled();
  await step.locator("#xpb-vl-race [role=radio]:not([data-opt=xd])").first().click();
  const race = await step.locator("#xpb-vl-race [aria-checked=true]").getAttribute("data-opt");
  await step.locator("#xpb-vl-div [data-opt=so]").click();
  await expect(page.locator(".bk-foot .bk-btn")).toBeEnabled();
  answer();
  await page.waitForTimeout(500);
  await expect(step.locator(`#xpb-vl-race [data-opt=${race}]`)).toHaveAttribute("aria-checked", "true");
  await expect(step.locator("#xpb-vl-div [data-opt=so]")).toHaveAttribute("aria-checked", "true");
});
