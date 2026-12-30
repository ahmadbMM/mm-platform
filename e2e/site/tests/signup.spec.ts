import { test, expect, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// Create account and Forgot password on micromobility.sa itself (the user, 2026-11-19: "make sure all customers can do
// everything they want in the booking app to do it on the main website"): /signup with the booking app's fields, order
// and words, the sign-in's "New to MicroMobility? Create account" and "Forgot password?", the WhatsApp panel, and the
// booking app's hand-overs turned into the site's own pages. The site's /api/account/signup is answered here and the
// database is blocked: no account is ever made anywhere.
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function axe(page: Page, root = "main") {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async (sel) => {
    const w = window as unknown as { axe: { run(d: Element, o: object): Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } };
    const r = await w.axe.run(document.querySelector(sel) ?? document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id} x${v.nodes.length}`);
  }, root);
}

/** Nothing leaves the page but to the site, and the sign-up's answers come from `answer`. */
async function stub(page: Page, answer: (body: Record<string, unknown>) => { status?: number; body: unknown } = () => ({ body: { ok: true, name: "Sara Al Harbi" } })) {
  const sent: Record<string, unknown>[] = [];
  await page.route(/supabase\.co|cloudflareinsights\.com|challenges\.cloudflare\.com|google\.com\/maps|gstatic\.com|googleapis\.com/, (r) => r.abort());
  await page.route("**/api/account/signup", (r) => {
    const b = JSON.parse(r.request().postData() || "{}");
    sent.push(b);
    const a = answer(b);
    return json(r, a.body, a.status ?? 200);
  });
  return sent;
}

const W = {
  en: {
    title: "Create account", have: "Already have an account?", signIn: "Sign in", male: "Male", female: "Female",
    enterName: "Enter a first and last name.", gender: "Choose your gender.", email: "That email address doesn’t look right.", pwd: "Use at least 8 characters.",
    em: "Enter your contact’s name.", privacy: "Tick to confirm you’ve read the Privacy Notice.", taken: "An account with this email already exists.",
    cont: "Continue", prev: "Back", of: ["You 1 of 3", "Sign-in details 2 of 3", "Safety 3 of 3"],
    newTo: "New to MicroMobility?", create: "Create account", forgot: "Forgot password?", reset: "Reset your password", wa: "Message us on WhatsApp", back: "Back to sign in",
    waText: "Hi MicroMobility, I forgot my password. Please send me a link to sign in.",
  },
  ar: {
    title: "إنشاء حساب", have: "لديك حساب بالفعل؟", signIn: "تسجيل الدخول", male: "ذكر", female: "أنثى",
    enterName: "يُرجى إدخال الاسم الكامل (الاسم الأول والأخير).", gender: "يُرجى اختيار الجنس.", email: "يُرجى إدخال بريد إلكتروني صحيح.", pwd: "يُرجى استخدام 8 أحرف على الأقل.",
    em: "يُرجى إدخال اسم جهة الاتصال.", privacy: "يرجى تأكيد قراءتك لإشعار الخصوصية.", taken: "يوجد حساب بهذا البريد الإلكتروني مسبقاً.",
    cont: "متابعة", prev: "رجوع", of: ["معلوماتك الشخصية 1 من 3", "بيانات تسجيل الدخول 2 من 3", "السلامة 3 من 3"],
    newTo: "أول مرة في مايكروموبيليتي؟", create: "إنشاء حساب", forgot: "نسيت كلمة المرور؟", reset: "إعادة تعيين كلمة المرور", wa: "مراسلتنا عبر واتساب", back: "العودة إلى تسجيل الدخول",
    waText: "مرحبًا مايكروموبيليتي، نسيت كلمة المرور. أرجو إرسال رابط لتسجيل الدخول.",
  },
} as const;

for (const lang of ["en", "ar"] as const) {
  const w = W[lang];
  test(`create account: the form's own refusals, an email already taken, then signed in and on to next (${lang})`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let reply: { status?: number; body: unknown } = { status: 409, body: { ok: false, error: "email_taken", field: "email" } };
    const sent = await stub(page, () => reply);
    await page.goto(`/signup?next=%2Flive&lang=${lang}`, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    await expect(page.locator("h1")).toHaveText(w.title);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    // "Already have an account? Sign in", to the site's sign-in, carrying next
    await expect(page.locator(".su-card > .su-switch")).toHaveText(`${w.have} ${w.signIn}`);
    await expect(page.locator(".su-card > a.su-switch")).toHaveAttribute("href", "/account?next=%2Flive");
    // no Google or Apple sign-in, no emoji
    await expect(page.locator(".su-card")).not.toContainText(/Google|Apple/);
    expect(await page.locator(".su-card").innerText()).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(await axe(page)).toEqual([]);

    const form = page.locator("form.su-form");
    const go = form.locator(".su-go"), head = form.locator("[data-su-head]");
    const said = (sel: string) => form.locator(sel);
    /** The screen it turned to, the keyboard on its name; a second press on the button within a moment counts once. */
    const turned = async (n: 1 | 2 | 3) => { await expect(head).toHaveText(w.of[n - 1]); await expect(head).toBeFocused(); await page.waitForTimeout(450); };
    await expect(head).toHaveText(w.of[0]);
    await expect(go).toHaveText(w.cont);
    await go.click();
    // every mistake of the screen at once, each beside its box and tied to it (the booking app's UX round, 2026-12-08); the keyboard on the first
    await expect(said("[data-su=first] + .su-ferr")).toHaveText(w.enterName);
    await expect(said("[data-su=last] + .su-ferr")).toHaveText(w.enterName);
    await expect(form.locator("[data-su=first]")).toBeFocused();
    await expect(form.locator("[data-su=first]")).toHaveAttribute("aria-invalid", "true");
    await expect(form.locator("[data-su=first]")).toHaveAttribute("aria-required", "true");
    await expect(form.locator("[data-su=first]")).toHaveAttribute("enterkeyhint", "next");
    await expect(form.getByRole("alert")).toHaveCount(3); // the two names and the gender: nothing of the screens ahead
    await expect(form.getByRole("alert").filter({ hasText: w.gender })).toHaveCount(1);
    // a typed dash becomes a space, as the booking app's
    await form.locator("[data-su=first]").fill("Sara");
    await form.locator("[data-su=last]").fill("Al-Harbi");
    await expect(form.locator("[data-su=last]")).toHaveValue("Al Harbi");
    await form.getByRole("button", { name: w.female, exact: true }).click();
    await expect(form.getByRole("button", { name: w.female, exact: true })).toHaveAttribute("aria-pressed", "true");
    await go.click();

    // Sign-in details: Enter in a box moves to the next one, as the keyboard's Next
    await turned(2);
    await form.locator("[data-su=phone]").fill("0551234567");
    await form.locator("[data-su=phone]").press("Enter");
    await expect(form.locator("[data-su=email]")).toBeFocused();
    await form.locator("[data-su=email]").fill("sara@");
    // the new password is shown as typed; the eye hides it
    const pwd = form.locator("[data-su=password]");
    await expect(pwd).toHaveAttribute("type", "text");
    await form.locator(".pw-eye").click();
    await expect(pwd).toHaveAttribute("type", "password");
    await form.locator(".pw-eye").click();
    await pwd.fill("short");
    await go.click();
    await expect(said("[data-su=email] + .su-ferr")).toHaveText(w.email);
    await expect(form.getByRole("alert").filter({ hasText: w.pwd })).toHaveCount(1);
    await expect(form.locator("[data-su=email]")).toBeFocused();
    await form.locator("[data-su=email]").fill("sara.harbi@example.com");
    await pwd.fill("corniche at dawn");
    expect(await axe(page)).toEqual([]);
    await go.click();

    // Safety: the height, the first emergency contact and the notice are required; a second contact is My Account's
    await turned(3);
    await expect(pwd).toHaveAttribute("type", "password"); // out of sight, and as the form is sent
    await expect(go).toHaveText(w.title);
    await expect(form.locator("[data-em=add2]")).toHaveCount(0);
    expect(await axe(page)).toEqual([]);
    await form.locator("[data-su=height]").fill("165");
    await go.click();
    await expect(form.getByRole("alert").first()).toHaveText(w.em);
    await expect(form.locator("[data-em='1-name']")).toBeFocused();
    await form.locator("[data-em='1-name']").fill("Huda Ali");
    await form.locator("[data-em='1-phone']").fill("0559876543");
    await form.locator("[data-em='1-rel']").selectOption("sibling");
    await go.click();
    await expect(form.getByRole("alert")).toHaveText(w.privacy);
    expect(sent).toEqual([]);
    await form.locator("[data-su=privacy]").check();

    // Back, the page's and the browser's, keeps what was typed; Forward goes on
    await form.getByRole("button", { name: w.prev, exact: true }).click();
    await turned(2);
    await expect(pwd).toHaveValue("corniche at dawn");
    await page.goBack();
    await turned(1);
    await expect(form.locator("[data-su=first]")).toHaveValue("Sara");
    await page.goForward();
    await turned(2);
    await go.click();
    await turned(3);
    await expect(form.locator("[data-su=privacy]")).toBeChecked();
    await go.click();
    // the server's answer, in the booking app's words, under the email, on its screen
    await expect(said("[data-su=email] + .su-ferr")).toHaveText(w.taken);
    await expect(head).toHaveText(w.of[1]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      first: "Sara", last: "Al Harbi", gender: "female", email: "sara.harbi@example.com", cc: "+966", phone: "0551234567", password: "corniche at dawn",
      height: "165", em1: { name: "Huda Ali", cc: "+966", phone: "0559876543", rel: "sibling" }, em2: null, privacy: true, news: false,
    });
    reply = { body: { ok: true, name: "Sara Al Harbi" } };
    await form.locator("[data-su=email]").fill("sara.alharbi@example.com");
    await go.click();
    await turned(3);
    await go.click();
    await page.waitForURL(/\/live$/);
    expect(sent).toHaveLength(2);
    expect(await page.evaluate(() => localStorage.getItem("mm-signup-draft"))).toBeNull();
    expect(errors).toEqual([]);
  });

  test(`forgot password: the sign-in's link shows the WhatsApp panel, and Back to sign in (${lang})`, async ({ page }) => {
    await stub(page);
    await page.goto(`/account?lang=${lang}`, { waitUntil: "networkidle" });
    const form = page.locator("form.ac-form");
    // "New to MicroMobility? Create account" right above the form, to the site's own sign-up
    await expect(form.locator(".su-switch")).toHaveText(`${w.newTo} ${w.create}`);
    await expect(form.locator("a.su-switch")).toHaveAttribute("href", "/signup");
    await form.getByRole("button", { name: w.forgot }).click();
    const h = page.getByRole("heading", { name: w.reset });
    await expect(h).toBeVisible();
    await expect(h).toBeFocused();
    const wa = page.getByRole("link", { name: w.wa, exact: true });
    await expect(wa).toHaveAttribute("href", `https://wa.me/966579543997?text=${encodeURIComponent(w.waText)}`);
    await expect(wa).toHaveAttribute("target", "_blank");
    await expect(page.locator(".su-fg-num")).toHaveText("+966 57 954 3997");
    expect(await axe(page)).toEqual([]);
    await page.getByRole("button", { name: w.back }).click();
    await expect(page.locator("form.ac-form input[autocomplete=username]")).toBeVisible();
  });
}

test("the sign-in's own Create account and the forgot page come back where they started; no second list under the form", async ({ page }) => {
  await stub(page);
  await page.goto("/live?lang=en", { waitUntil: "networkidle" });
  await expect(page.locator(".ac-notes")).toHaveCount(0);
  await expect(page.locator("form.ac-form a.su-switch")).toHaveAttribute("href", "/signup?next=%2Flive");
  // the booking app's hand-over for a forgotten password (HandoffLink, still on pages that pass one) lands here
  await page.goto("/forgot-password?next=%2Flive&lang=en");
  await expect(page.locator("h1")).toHaveText("Reset your password");
  await expect(page.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/live");
  expect(await axe(page)).toEqual([]);
  await page.goto("/forgot-password?lang=en&next=https%3A%2F%2Fevil.example");
  await expect(page.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/account");
});

test("a half-filled form and the ride it was for outlive the tab, never the password nor the ticks; twelve hours at most", async ({ page, context }) => {
  const sent = await stub(page);
  await page.goto("/signup?lang=en&next=%2F%2Fevil.example", { waitUntil: "networkidle" });
  await expect(page.locator("a.su-switch")).toHaveAttribute("href", "/account"); // a next that leaves the site is not followed
  await page.goto("/signup?lang=en&next=%2Flive", { waitUntil: "networkidle" });
  const first = page.locator("form.su-form");
  await first.locator("[data-su=first]").fill("Omar");
  await first.locator("[data-su=last]").fill("Saleh");
  await first.getByRole("button", { name: "Male", exact: true }).click();
  await first.locator(".su-go").click();
  await first.locator("[data-su=phone]").fill("0551112222");
  await first.locator("[data-su=email]").fill("omar.saleh@example.com");
  await first.locator("[data-su=password]").fill("corniche at dawn");
  await page.waitForTimeout(450);
  await first.locator(".su-go").click();
  await expect(first.locator("[data-su-head]")).toHaveText("Safety 3 of 3");
  await first.locator("[data-su=height]").fill("180");
  await first.locator("[data-su=privacy]").check();
  const kept = await page.evaluate(() => localStorage.getItem("mm-signup-draft") ?? "");
  expect(kept).toContain("omar.saleh@example.com");
  expect(kept).not.toMatch(/corniche|privacy|news/);
  await page.close();

  // another tab, with no ride in its address: the form stands on the screen that still wants something
  const tab = await context.newPage();
  const sent2 = await stub(tab);
  await tab.goto("/signup?lang=en", { waitUntil: "networkidle" });
  const form = tab.locator("form.su-form");
  await expect(form.locator("[data-su-head]")).toHaveText("Sign-in details 2 of 3");
  await expect(form.locator("[data-su=email]")).toHaveValue("omar.saleh@example.com");
  await expect(form.locator("[data-su=password]")).toHaveValue("");
  await expect(tab.locator("a.su-switch")).toHaveAttribute("href", "/account?next=%2Flive"); // signing in instead goes on to that ride too
  await form.getByRole("button", { name: "Back", exact: true }).click(); // no history of its own yet
  await expect(form.locator("[data-su=first]")).toHaveValue("Omar");
  await tab.waitForTimeout(450);
  await form.locator(".su-go").click();
  await form.locator("[data-su=password]").fill("corniche at dawn");
  await tab.waitForTimeout(450);
  await form.locator(".su-go").click();
  await expect(form.locator("[data-su=height]")).toHaveValue("180");
  await expect(form.locator("[data-su=privacy]")).not.toBeChecked();
  await form.locator("[data-em='1-name']").fill("Huda Saleh");
  await form.locator("[data-em='1-phone']").fill("0559876543");
  await form.locator("[data-em='1-rel']").selectOption("spouse");
  await form.locator("[data-su=privacy]").check();
  await form.locator(".su-tick input").nth(1).check(); // ride news
  await tab.waitForTimeout(450);
  await form.locator(".su-go").click();
  await tab.waitForURL(/\/live$/); // the ride the first link named
  expect(sent).toHaveLength(0);
  expect(sent2).toHaveLength(1);
  expect(sent2[0]).toMatchObject({ em2: null, news: true });

  // thirteen hours later nothing is left of one
  await tab.evaluate(() => localStorage.setItem("mm-signup-draft", JSON.stringify({ at: Date.now() - 13 * 3600e3, first: "Omar" })));
  await tab.goto("/signup?lang=en", { waitUntil: "networkidle" });
  await expect(form.locator("[data-su=first]")).toHaveValue("");
  expect(await tab.evaluate(() => localStorage.getItem("mm-signup-draft"))).toBeNull();
});

test("the sign-in: Mobile first with the number pad and the dial code, Email with neither, and this device remembers the one picked", async ({ page }) => {
  await stub(page);
  await page.goto("/account?lang=en", { waitUntil: "networkidle" });
  await expect(page.locator("h1")).toHaveText("Sign in");
  await expect(page.locator(".ac-eyebrow, .ac-text")).toHaveCount(0); // the booking app's plain page: no small label, no line under the title
  const form = page.locator("form.ac-form"), box = form.locator("input[autocomplete=username]"), dial = form.locator("select.em-cc");
  const mobile = form.getByRole("button", { name: "Mobile", exact: true }), email = form.getByRole("button", { name: "Email", exact: true });
  await expect(mobile).toHaveAttribute("aria-pressed", "true");
  await expect(box).toHaveAttribute("inputmode", "tel");
  await expect(dial).toBeVisible();
  await email.click();
  await expect(box).toHaveAttribute("inputmode", "email");
  await expect(box).toBeFocused();
  await expect(dial).toHaveCount(0);
  expect(await axe(page)).toEqual([]);
  await page.reload({ waitUntil: "networkidle" });
  await expect(email).toHaveAttribute("aria-pressed", "true");
  // a saved sign-in fills whichever is picked: the switch follows what came
  await box.fill("0551234567");
  await expect(mobile).toHaveAttribute("aria-pressed", "true");
  await expect(box).toHaveValue("0551234567");
  await box.fill("sara@example.com");
  await expect(email).toHaveAttribute("aria-pressed", "true");
});

for (const by of ["the form's Back", "the phone's Back"]) {
  test(`a misspelt email is asked about after ${by} from its box`, async ({ page }) => {
    await stub(page);
    await page.goto("/signup?lang=en", { waitUntil: "networkidle" });
    const form = page.locator("form.su-form"), go = form.locator(".su-go");
    const on = async (n: number) => { await expect(form).toHaveAttribute("data-screen", String(n)); await page.waitForTimeout(450); };
    await form.locator("[data-su=first]").fill("Sara");
    await form.locator("[data-su=last]").fill("Harbi");
    await form.getByRole("button", { name: "Female", exact: true }).click();
    await go.click();
    await on(2);
    await form.locator("[data-su=phone]").fill("0551234567");
    await form.locator("[data-su=password]").fill("corniche at dawn");
    await form.locator("[data-su=email]").fill("sara@gmial.com");
    if (by === "the form's Back") await form.getByRole("button", { name: "Back", exact: true }).click(); else await page.goBack();
    await on(1);
    await go.click();
    await on(2);
    await go.click();
    await expect(form.getByRole("alert")).toContainText("sara@gmail.com");
    await expect(form).toHaveAttribute("data-screen", "2");
    await page.waitForTimeout(450);
    await go.click(); // asked once: sent again as it is, it is kept
    await on(3);
  });
}

test("the phone's Back while the form is being sent changes nothing, and the screens stay in step after a lost answer", async ({ page }) => {
  await stub(page);
  let sent = () => {}, lose = () => {};
  const out = new Promise<void>((f) => { sent = f; }), lost = new Promise<void>((f) => { lose = f; });
  await page.route("**/api/account/signup", async (r) => { sent(); await lost; await r.abort(); });
  await page.goto("/signup?lang=en", { waitUntil: "networkidle" });
  const form = page.locator("form.su-form"), go = form.locator(".su-go");
  const on = async (n: number) => { await expect(form).toHaveAttribute("data-screen", String(n)); await page.waitForTimeout(450); };
  await form.locator("[data-su=first]").fill("Sara");
  await form.locator("[data-su=last]").fill("Harbi");
  await form.getByRole("button", { name: "Female", exact: true }).click();
  await go.click();
  await on(2);
  await form.locator("[data-su=phone]").fill("0551234567");
  await form.locator("[data-su=email]").fill("sara.harbi@example.com");
  await form.locator("[data-su=password]").fill("corniche at dawn");
  await go.click();
  await on(3);
  await form.locator("[data-su=height]").fill("165");
  await form.locator("[data-em='1-name']").fill("Huda Ali");
  await form.locator("[data-em='1-phone']").fill("0559876543");
  await form.locator("[data-em='1-rel']").selectOption("sibling");
  await form.locator("[data-su=privacy]").check();
  await go.click();
  await out;
  await page.evaluate(() => window.history.back());
  await page.waitForTimeout(600);
  await on(3);
  expect(await page.evaluate(() => (window.history.state as { suScreen?: number }).suScreen)).toBe(3);
  lose();
  await expect(form.locator("[data-su=err]")).toBeVisible();
  await form.getByRole("button", { name: "Back", exact: true }).click();
  await on(2);
});
