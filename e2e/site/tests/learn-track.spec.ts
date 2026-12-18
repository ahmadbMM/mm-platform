import { test, expect, type Page, type Route } from "@playwright/test";

// A Learn to ride sign-up's status page (/experiences/learn?track=<token>; the user, 2026-12-17, as the community
// form's "track your application"), the thank-you's link to it and the link a signed-in visitor with an open sign-up
// gets. The site's routes and the database are stubbed here: nothing is read or written anywhere.
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const TOK = "a".repeat(48);
const FIX = "b".repeat(36);
const BASE = { ok: true, first: "Lina", lang: "en", status: "pending", learners: 1, sent_at: "2026-12-16T09:00:00Z", updated_at: null, decided_at: null, lesson: null, fix: null, fix_done_at: null };

async function stub(page: Page, o: { track?: unknown; items?: unknown[] } = {}) {
  const posts: Record<string, unknown>[] = [];
  await page.route(/cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  await page.route("**/api/account/emergency", (r) => json(r, { signedIn: false }));
  await page.route("**/api/account/learn-track", (r) => {
    if (r.request().method() !== "POST") return json(r, o.items ? { signedIn: true, items: o.items } : { signedIn: false });
    posts.push(JSON.parse(r.request().postData() || "{}"));
    return json(r, o.track ?? BASE);
  });
  return posts;
}

test("a waiting sign-up with changes asked shows them and their link", async ({ page }) => {
  const posts = await stub(page, { track: { ...BASE, fix: { asked_at: "2026-12-17T08:00:00Z", fields: ["nationality", "height"], note: "Please check your height", token: FIX } } });
  await page.goto(`/experiences/learn?track=${TOK}`);
  const card = page.locator(".ln-track");
  await expect(card.getByRole("heading")).toHaveText("Lina, your sign-up");
  await expect(card).toContainText("Sent on Wednesday · 16 Dec 2026");
  await expect(card).toContainText("Received");
  await expect(card).toContainText("Our team asked you to change: Nationality and Height (cm)");
  await expect(card).toContainText("Please check your height");
  const go = card.getByRole("link", { name: "Make the changes" });
  await expect(go).toHaveAttribute("href", new RegExp(`\\?learnfix=${FIX}&lang=en$`));
  expect(posts).toEqual([{ track: TOK }]);
  // the form is not on the page
  await expect(page.getByRole("button", { name: "No, I'm new" })).toHaveCount(0);
});

test("a booked lesson says when and where, in Riyadh's clock", async ({ page }) => {
  await stub(page, { track: { ...BASE, status: "scheduled", lesson: { at: "2026-12-20T16:00:00Z", place: "Jeddah Corniche Circuit" } } });
  await page.goto(`/experiences/learn?track=${TOK}`);
  const card = page.locator(".ln-track");
  await expect(card).toContainText("Lesson booked");
  await expect(card).toContainText("Sunday · 20 Dec 2026 · 7 PM · Jeddah Corniche Circuit");
  await expect(card.getByRole("link", { name: "Make the changes" })).toHaveCount(0);
});

test("a link that is not one, or a network asking too often, says so", async ({ page }) => {
  await stub(page, { track: { ok: false, error: "gone" } });
  await page.goto(`/experiences/learn?track=${TOK}`);
  await expect(page.locator(".ln-track").getByRole("alert")).toHaveText("We could not find this sign-up. The link may be incomplete.");
  await page.unroute("**/api/account/learn-track");
  await page.route("**/api/account/learn-track", (r) => json(r, { ok: false, error: "throttled" }));
  await page.goto(`/experiences/learn?track=${TOK}`);
  await expect(page.locator(".ln-track").getByRole("alert")).toHaveText("Too many tries from this network. Please try again in a few minutes.");
});

test("a signed-in visitor with an open sign-up is pointed to it", async ({ page }) => {
  await stub(page, { items: [{ track: "c".repeat(48), status: "done", sent_at: "2026-12-15T09:00:00Z" }, { track: TOK, status: "pending", sent_at: "2026-12-10T09:00:00Z" }] });
  await page.goto("/experiences/learn");
  const card = page.locator(".ln-card").first();
  test.skip(!(await card.getByRole("button", { name: "No, I'm new" }).count()), "sign-ups are switched off on this database");
  await expect(card.locator(".ln-open")).toContainText("You have a sign-up from Thursday · 10 Dec 2026.");
  await expect(card.locator(".ln-open").getByRole("link", { name: "See its status" })).toHaveAttribute("href", `/experiences/learn?track=${TOK}&lang=en`);
});

test("after a sign-up the thank-you links to its status, opened in the page with the form's session", async ({ page }) => {
  const posts = await stub(page, { track: { ...BASE, fix: null } });
  await page.route("**/api/account", (r) => (r.request().method() === "POST" ? json(r, { ok: true, id: "c-lina", token: "tok-in", name: "Lina Saleh", email: "lina@example.com" }) : r.continue()));
  let sent = false;
  await page.route(/supabase\.co\/rest\/v1\/rpc\//, (r) => {
    const fn = r.request().url().split("/rpc/")[1].split("?")[0];
    const a: Record<string, unknown> = {
      customer_community_me: { name: "Lina Saleh", email: "lina@example.com", phone: "+966552468013", gender: "female", height: 165,
        birth_date: "1994-03-12", nationality: "Egypt", instagram: "lina", linkedin: "lina-saleh", profession: "Architect", workplace: "Saudi Aramco",
        heard_from: "friend", whatsapp_same: true, flags: [] },
      customer_consents: { privacy_version: "2026-10-23", ride_news: false },
      customer_emergency: [{ emergency_name: "Omar Saleh", emergency_phone: "+966551234567", emergency_relation: "spouse", emergency2_name: null, emergency2_phone: null, emergency2_relation: null }],
      customer_learn_apply: { ok: true },
      customer_learn_track: { ok: true, items: sent ? [{ track: TOK, status: "pending", sent_at: "2026-12-17T09:00:00Z" }] : [] },
    };
    if (fn === "customer_learn_apply") sent = true;
    return fn in a ? json(r, a[fn]) : json(r, { code: "PGRST202", message: "Could not find the function" }, 404);
  });
  await page.route(/supabase\.co(?!\/rest\/v1\/rpc\/)/, (r) => r.abort());
  await page.goto("/experiences/learn");
  const card = page.locator(".ln-card").first();
  test.skip(!(await card.getByRole("button", { name: "Yes, I have an account" }).count()), "sign-ups are switched off on this database");
  await card.getByRole("button", { name: "Yes, I have an account" }).click();
  await card.getByLabel("Email or mobile number").fill("0552468013");
  await card.getByLabel("Password", { exact: true }).fill("Ride2Work");
  await card.getByRole("button", { name: "Sign in", exact: true }).click();
  await card.getByRole("radio", { name: "Me", exact: true }).click();
  await card.getByRole("radio", { name: "Never ridden a bike" }).click();
  await card.getByRole("button", { name: "Sign up", exact: true }).click();
  const link = page.getByRole("link", { name: "Track your sign-up" });
  await expect(link).toHaveAttribute("href", `/experiences/learn?track=${TOK}&lang=en`);
  await link.click();
  await expect(page.locator(".ln-track").getByRole("heading")).toHaveText("Lina, your sign-up");
  await expect(page).toHaveURL(new RegExp(`\\?track=${TOK}&lang=en$`));
  expect(posts).toEqual([{ track: TOK, id: "c-lina", token: "tok-in" }]);
  // Back comes back to the thank-you
  await page.goBack();
  await expect(page.getByRole("link", { name: "Track your sign-up" })).toBeVisible();
});
