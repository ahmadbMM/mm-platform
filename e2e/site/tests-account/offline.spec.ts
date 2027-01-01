import { createServer, request as ask, type IncomingMessage, type Server } from "node:http";
import { connect, type AddressInfo, type Socket } from "node:net";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// A phone with no signal (public/sw.js, public/offline/, src/lib/offline.ts): the tickets My Bookings showed last open
// marked "Saved copy" with their code changing, every other page says "No connection", and nothing of one account is
// there for the next. The browser reaches the site through a line of the test's own, which can go dead, slow or wrong: a
// browser's own "offline" switch does not reach what a service worker asks for. Nothing real is read or written.
const STUB = `http://127.0.0.1:${process.env.STUB_PORT || 8797}`;
const KEY = "0123456789abcdef0123456789abcdef"; // the circuit night's, stub-account-db.mjs
test.use({ serviceWorkers: "allow" });

type Line = { url: string; is: "ok" | "dead" | "slow" | "wrong"; server: Server };
let line: Line;
test.beforeEach(async ({ request }) => {
  await request.post(`${STUB}/__reset`, { data: {} });
  const site = new URL(test.info().project.use.baseURL as string);
  const l = { is: "ok" } as Line;
  // a page load, or a page asked for by one of the site's own links
  const pageAsked = (r: IncomingMessage) => r.headers["sec-fetch-mode"] === "navigate" || r.headers["sec-fetch-dest"] === "document" || !!r.headers.rsc;
  l.server = createServer((req, res) => {
    if (l.is === "dead") { req.socket.destroy(); return; }
    if (l.is === "slow" && pageAsked(req)) return; // taken, never answered
    if (l.is === "wrong" && pageAsked(req)) { res.writeHead(503, { "content-type": "text/html" }).end("<h1>The server's own error</h1>"); return; }
    const up = ask({ host: site.hostname, port: site.port, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
    up.on("error", () => res.destroy());
    req.pipe(up);
  });
  l.server.on("upgrade", (req, s: Socket, head) => { // the development server's own line
    if (l.is === "dead") { s.destroy(); return; }
    const up = connect(Number(site.port), site.hostname, () => {
      up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
      if (head.length) up.write(head);
      up.pipe(s); s.pipe(up);
    });
    up.on("error", () => s.destroy()); s.on("error", () => up.destroy());
  });
  await new Promise<void>((go) => l.server.listen(0, () => go()));
  l.url = `http://localhost:${(l.server.address() as AddressInfo).port}`;
  line = l;
});
test.afterEach(() => { line.server.closeAllConnections(); line.server.close(); });

async function signIn(context: BrowserContext, lang = "en") {
  await context.addCookies([{ name: "mm_acct", value: "c-test~a1b2c3d4e5f6a7b8c9d0", url: line.url }, { name: "NEXT_LOCALE", value: lang, url: line.url }]);
}
/** Away from the live address the helper runs only when asked for (lib/offline.ts TRY). */
const asked = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("mm_offline_try", "1"); } catch { /* a page with no storage */ } });
const helperReady = (page: Page) => page.evaluate(async () => {
  await navigator.serviceWorker.ready;
  for (let i = 0; i < 100; i++) { for (const k of await caches.keys()) if (k !== "mm-web-kept" && await (await caches.open(k)).match("/offline/page.js")) return true; await new Promise((go) => setTimeout(go, 100)); }
  return false;
});
const keptIds = (page: Page) => page.evaluate(() => { const k = JSON.parse(localStorage.getItem("mm_tk_kept") || "null"); return k ? (k.t as { id: string }[]).map((t) => t.id) : null; });
async function seen(page: Page) {
  await asked(page);
  await page.goto(`${line.url}/bookings`);
  await expect.poll(() => keptIds(page), { timeout: 30000 }).toEqual(["e-sat1", "e-jcc1"]);
  expect(await helperReady(page)).toBe(true);
  // the helper's word for this copy: an earlier one that has run out may still be there while the page writes its own
  await expect.poll(() => page.evaluate(async () => { const r = await (await caches.open("mm-web-kept")).match("/offline/kept"); return r ? Number(await r.text()) > Date.now() : false; }), { timeout: 30000 }).toBe(true);
}

test("with no signal My Bookings shows the saved tickets, marked, with a code that changes", async ({ page, context }) => {
  await signIn(context);
  await seen(page);
  const refused: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) refused.push(m.text()); });
  line.is = "dead";
  await page.goto(`${line.url}/bookings`);
  await expect(page.locator("h1")).toHaveText("Bookings");
  const cards = page.locator(".card"), night = page.locator('.card[data-id="e-jcc1"]');
  await expect(cards).toHaveCount(2);
  await expect(cards.locator(".saved b")).toHaveText(["Saved copy", "Saved copy"]);
  for (const c of await cards.all()) await expect(c.locator(".saved span")).toHaveText(/^Last updated \w{3},? \d{1,2} \w{3,4}, \d{1,2}(:\d\d)? (AM|PM)$/);
  // a booking without a key of its own keeps its plain reference; the night's code is the live ticket's own
  await expect(page.locator('.card[data-id="e-sat1"] canvas')).toHaveAttribute("data-code", "MMC-4-e-sat1");
  await expect(night.locator(".num b")).toHaveText("#11");
  await expect(night.locator("canvas")).toBeVisible();
  const code = await night.locator("canvas").getAttribute("data-code");
  const again = await page.evaluate(async ([key, was]) => {
    const w = was.split(".")[1], b = (s: string) => new TextEncoder().encode(s);
    const k = await crypto.subtle.importKey("raw", b(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const m = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, b(`e-jcc1.${w}`)))].map((x) => x.toString(16).padStart(2, "0")).join("");
    return `${was.split(".")[0]}.${w}.${m.slice(0, 8)}`;
  }, [KEY, code!]);
  expect(code).toBe(again);
  await expect.poll(() => night.locator("canvas").getAttribute("data-code"), { timeout: 40000 }).not.toBe(code);
  // nothing on it can change the booking
  await expect(page.locator("main button, main a")).toHaveText(["Try again"]);
  // its own files and letters, none refused by the rules its page is sent with
  await expect(page.locator(".btn")).toHaveCSS("border-radius", "999px");
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].some((f) => f.status === "loaded" && f.family.includes("Space Grotesk"))))).toBe(true);
  expect(refused).toEqual([]);
  // the signal is back: Try again is the page itself
  line.is = "ok";
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("article.tk-card").first()).toBeVisible({ timeout: 60000 });
});

test("everywhere else there is a plain No connection page, which leads to the saved tickets", async ({ page, context }) => {
  await signIn(context);
  await seen(page);
  line.is = "dead";
  await page.goto(`${line.url}/help`);
  await expect(page.locator("h1")).toHaveText("No connection");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("link", { name: "Show my ticket" }).click();
  await expect(page.locator(".card")).toHaveCount(2);
});

test("a weak signal and a server's error give the saved tickets on My Bookings, and nothing else is touched", async ({ page, context }) => {
  await signIn(context);
  await seen(page);
  line.is = "slow";
  await page.goto(`${line.url}/bookings`);
  await expect(page.locator(".card")).toHaveCount(2);
  line.is = "wrong";
  await page.goto(`${line.url}/bookings`);
  await expect(page.locator(".card")).toHaveCount(2);
  await page.goto(`${line.url}/help`);
  await expect(page.locator("h1")).toHaveText("The server's own error");
});

test("on a weak signal a tap on the header's ticket comes to the saved tickets too", async ({ page, context }) => {
  await signIn(context);
  await seen(page);
  await page.goto(`${line.url}/help`);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  line.is = "slow";
  await page.locator("a.mm-nav-tk").first().click();
  await expect(page.locator(".card")).toHaveCount(2, { timeout: 15000 });
  expect(new URL(page.url()).pathname).toBe("/bookings");
});

test("once the saved ticket's day is over the helper no longer stands in for a slow page", async ({ page, context }) => {
  await signIn(context);
  await seen(page);
  // no page of the site is open as the day ends: the copy and the helper's word for it both run out by themselves
  await page.goto(`${line.url}/robots.txt`);
  await page.evaluate(async () => {
    const k = JSON.parse(localStorage.getItem("mm_tk_kept")!); for (const t of k.t) t.u = Date.now() - 1000;
    localStorage.setItem("mm_tk_kept", JSON.stringify(k));
    await (await caches.open("mm-web-kept")).put("/offline/kept", new Response(String(Date.now() - 1000)));
  });
  line.is = "wrong";
  await page.goto(`${line.url}/bookings`);
  await expect(page.locator("h1")).toHaveText("The server's own error");
  // and a copy the page itself refuses takes that word with it
  line.is = "ok";
  await seen(page);
  await page.goto(`${line.url}/robots.txt`);
  await page.evaluate(() => localStorage.setItem("mm_auth_gen", "in.999.zz~999.zz"));
  line.is = "wrong";
  await page.goto(`${line.url}/bookings`);
  await expect(page.locator("h1")).toHaveText("No connection");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("h1")).toHaveText("The server's own error");
});

test("a second tab does not keep the last account's tickets for the next one", async ({ page, context }) => {
  await signIn(context);
  await seen(page);
  await page.locator('header a[data-nav][href="/"]').first().click();
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 60000 }).toBe("/");
  await page.waitForTimeout(1000);
  // another tab: this account signs out and another signs in (components/account/quiet.ts forgetQuiet)
  const other = await context.newPage();
  await other.goto(`${line.url}/robots.txt`);
  await other.evaluate(async () => { localStorage.removeItem("mm_tk_kept"); await caches.delete("mm-web-kept"); localStorage.setItem("mm_auth_gen", "in.999.zz~999.zz"); });
  await page.goBack();
  await expect(page.locator("article.tk-card").first()).toBeVisible({ timeout: 60000 }); // drawn again from the tab's own memory
  await page.waitForTimeout(1500);
  expect(await keptIds(page)).toBeNull();
});

test("a sign-out leaves nothing for the next person, and another sign-in never sees the last one's", async ({ page, context }) => {
  await signIn(context);
  await seen(page);
  // another sign-in on this phone that this page never heard of: the mark differs, the copy goes
  await page.evaluate(() => localStorage.setItem("mm_auth_gen", "in.999.zz~999.zz"));
  line.is = "dead";
  await page.goto(`${line.url}/bookings`);
  await expect(page.locator("h1")).toHaveText("No connection");
  await expect(page.getByRole("link", { name: "Show my ticket" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("mm_tk_kept"))).toBeNull();
  // and a sign-out by the button
  line.is = "ok";
  await seen(page);
  await page.goto(`${line.url}/account`);
  await page.getByRole("button", { name: /^(Log|Sign) out$/ }).first().click();
  const sure = page.locator("dialog[open]").getByRole("button", { name: /^(Log|Sign) out$/ });
  if (await sure.count()) await sure.click();
  // (the sign-out opens another page: a look taken while it does is taken again)
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mm_tk_kept")).catch(() => "leaving")).toBeNull();
  await expect.poll(() => page.evaluate(() => caches.has("mm-web-kept")).catch(() => "leaving")).toBe(false);
});

test("nothing of an account is ever in the helper's store, and a booking cancelled here leaves the copy", async ({ page, context, request }) => {
  await signIn(context);
  await seen(page);
  const held = await page.evaluate(async () => {
    const out: string[] = [];
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname);
    return out;
  });
  expect(held.filter((p) => !/^\/(offline|vendor|fonts|site)\//.test(p))).toEqual([]);
  await request.post(`${STUB}/rest/v1/rpc/customer_booking_update`, { data: { p_id: "c-test", p_token: "a1b2c3d4e5f6a7b8c9d0", p_entry_id: "e-jcc1", p_patch: { status: "cancelled" } } });
  await page.goto(`${line.url}/bookings`);
  await expect.poll(() => keptIds(page), { timeout: 30000 }).toEqual(["e-sat1"]);
});

test("a party and a waitlist say what they are: the waitlist shows no number", async ({ page, context, request }) => {
  await request.post(`${STUB}/__reset`, { data: { scene: "manage" } });
  await signIn(context);
  await asked(page);
  await page.goto(`${line.url}/bookings`);
  await expect.poll(async () => (await keptIds(page))?.length ?? 0, { timeout: 30000 }).toBeGreaterThan(1);
  expect(await helperReady(page)).toBe(true);
  line.is = "dead";
  await page.goto(`${line.url}/bookings`);
  await expect(page.locator(".card").filter({ hasText: "Omar Khalid" }).locator(".who li")).toHaveCount(2);
  const wait = page.locator(".card").filter({ hasText: "On the waitlist" }).first();
  await expect(wait).toBeVisible();
  await expect(wait.locator(".num")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("SAR");
});

test("in a party partly on the waitlist the saved ticket says who waits", async ({ page, context, request }) => {
  await request.post(`${STUB}/__reset`, { data: { scene: "manage", wait: "e-jcc2" } });
  await signIn(context);
  await asked(page);
  await page.goto(`${line.url}/bookings`);
  await expect.poll(() => keptIds(page), { timeout: 30000 }).toContain("e-jcc1");
  expect(await helperReady(page)).toBe(true);
  line.is = "dead";
  await page.goto(`${line.url}/bookings`);
  const card = page.locator('.card[data-id="e-jcc1"]');
  await expect(card.locator(".num b")).toHaveText("#11");
  await expect(card.locator(".who li").filter({ hasText: "Omar Khalid" }).locator(".w")).toHaveText(/^Waitlist\s+Waitlisted riders .*\d{1,2}(:\d\d)? (AM|PM)/);
  await expect(card.locator(".who li").filter({ hasText: "Sara Khalid" }).locator(".w")).toHaveCount(0);
});

test("in Arabic the page is Arabic, right to left, in the site's own letters", async ({ page, context }) => {
  await signIn(context, "ar");
  await seen(page);
  await expect.poll(() => page.evaluate(async () => { for (const k of await caches.keys()) if (await (await caches.open(k)).match("/fonts/forms/ibm-plex-sans-arabic-arabic-700.woff2?off")) return true; return false; }), { timeout: 15000 }).toBe(true);
  line.is = "dead";
  await page.goto(`${line.url}/bookings`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".saved b").first()).toHaveText("نسخة محفوظة");
  await page.goto(`${line.url}/club`);
  await expect(page.locator("h1")).toHaveText("لا يوجد اتصال بالإنترنت");
});

test("with no signal My Account shows the member card kept there, and a sign-out takes it", async ({ page, context }) => {
  const code = "MMM-0123456789abcdef";
  await page.request.post(`${STUB}/__fn`, { data: { customer_member_card: { ok: true, code, member: true, card: "member", name: "Sara Khalid", rides: 12, title: { en: "Night Rider", ar: "راكبة الليل" }, since: "2026-09", next: null } } });
  await signIn(context);
  await asked(page);
  await page.goto(`${line.url}/account`);
  const kept = () => page.evaluate(() => (JSON.parse(localStorage.getItem("mm_mc_kept") || "null") as { c: { code: string } } | null)?.c.code ?? null);
  await expect.poll(kept, { timeout: 30000 }).toBe(code);
  expect(await helperReady(page)).toBe(true);
  line.is = "dead";
  await page.goto(`${line.url}/account`);
  await expect(page.locator(".mc h2")).toHaveText("Sara Khalid");
  await expect(page.locator(".mc canvas")).toBeVisible();
  await expect(page.locator(".mc canvas")).toHaveAttribute("data-code", code);
  await expect(page.locator(".mc dt")).toHaveText(["Level", "Title", "Member since", "Next ride"]);
  if (process.env.MC_SHOTS) await page.screenshot({ path: `${process.env.MC_SHOTS}/offline-${page.viewportSize()!.width}.png`, fullPage: true });
  await page.goto(`${line.url}/club`);
  await expect(page.getByRole("link", { name: "Show my member card" })).toHaveAttribute("href", "/account");
  await page.evaluate(() => localStorage.setItem("mm_auth_gen", "out.9.z~9"));
  await page.goto(`${line.url}/account`);
  await expect(page.locator("h1")).toHaveText("No connection");
  expect(await kept()).toBeNull();
});

test("the member card kept is forgotten once the account is read and is no member", async ({ page, context }) => {
  await page.request.post(`${STUB}/__fn`, { data: { customer_member_card: { ok: true, member: false } } });
  await signIn(context);
  await asked(page);
  await page.goto(`${line.url}/club`);
  await page.evaluate(() => localStorage.setItem("mm_mc_kept", "{}"));
  await page.goto(`${line.url}/account`);
  await expect(page.locator(".acm-menu")).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mm_mc_kept")), { timeout: 30000 }).toBeNull();
});
