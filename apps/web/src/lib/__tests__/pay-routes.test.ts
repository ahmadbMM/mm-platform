import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement, type ReactNode } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { TxProvider } from "@/i18n/TxProvider";
import PayChecking from "@/components/pay/PayChecking";
import { resetSiteContent } from "../site";
import { askAgain, checkingPath, knownAt } from "../pay/checking";
import { GET as moyasarReturn } from "../../app/api/pay/return/route";
import { GET as tabbyReturn } from "../../app/api/pay/tabby/return/route";
import { POST as attach } from "../../app/api/pay/attach/route";
import { POST as refund } from "../../app/api/pay/refund/route";
import { POST as webhook } from "../../app/api/pay/webhook/route";
import { POST as appleWallet } from "../../app/api/apple-wallet/route";
import { POST as googlePass } from "../../app/api/store/google-pass/route";
import { POST as walletPass } from "../../app/api/store/wallet-pass/route";
import { POST as claimPhoto } from "../../app/api/store/claim-photo/route";
import { GET as addressRoute } from "../../app/api/store/address/route";
import { GET as calendar } from "../../app/api/store/calendar/route";

// The pay and store routes as a request meets them (review of 2026-12-25): where a payment's return sends the rider while
// its outcome is not known, whose thirty requests a minute each route counts in, and how much of a body each one reads.

// Cloudflare's limiters as the Worker has them: every key counted is kept, and a key in `full` is held
const meter = vi.hoisted(() => ({ keys: [] as string[], full: [] as string[] }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({
    env: {
      API_LIMIT: { limit: async ({ key }: { key: string }) => { meter.keys.push(key); return { success: !meter.full.includes(key) }; } },
      API_WIDE_LIMIT: { limit: async () => ({ success: true }) },
    },
    ctx: { waitUntil: () => undefined },
  }),
}));

const SITE = "https://staging.micromobility.sa", IP = "203.0.113.9";
const PAY = "0f8fad5b-d9cb-469f-a165-70867728950e", MID = "760878ec-d1d3-5f72-9056-191683f55872", KEY = "a".repeat(32);
const COOKIE = "mm_acct=c1~a1b2c3d4e5f6a7b8c9d0";
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const OUTAGE = () => json({ code: "PGRST002", message: "Could not query the database for the schema cache. Retrying." }, 503);
let calls: string[] = [];
/** The database, Moyasar, Tabby and the booking app, by a part of their address; any other address is unreachable. */
const net = (routes: Record<string, () => Response>) => {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    calls.push(String(url));
    const at = Object.keys(routes).find((k) => String(url).includes(k));
    if (!at) throw new TypeError("unreachable");
    return routes[at]();
  }));
};
const get = (path: string, headers: Record<string, string> = {}) => new Request(`${SITE}${path}`, { headers: { "cf-connecting-ip": IP, ...headers } });
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${SITE}${path}`, { method: "POST", headers: { "cf-connecting-ip": IP, origin: SITE, "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

beforeEach(() => {
  meter.keys = []; meter.full = [];
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("MOYASAR_PUBLISHABLE_KEY", "pk_test_x"); vi.stubEnv("MOYASAR_SECRET_KEY", "sk_test_x");
  vi.stubEnv("PAY_SERVER_KEY", "k".repeat(40)); vi.stubEnv("MOYASAR_WEBHOOK_SECRET", "whsec-token");
  for (const k of ["TABBY_SECRET_KEY", "TABBY_PUBLIC_KEY", "TABBY_MERCHANT_CODE", "TABBY_WEBHOOK_SECRET"]) vi.stubEnv(k, "tb");
  resetSiteContent();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); resetSiteContent(); });

describe("a payment's return", () => {
  const view = (status: string, x: Record<string, unknown> = {}) => ({ id: PAY, kind: "booking", ref: "q1", amount: 75, currency: "SAR", description: "Ride", status, hold: true, ...x });
  const order = { kind: "order", order_no: 1042, order_key: KEY };
  const at = async (fn: (r: Request) => Promise<Response>, path: string) => {
    const res = await fn(get(path));
    expect(res.status).toBe(303);
    return (res.headers.get("location") ?? "").replace(SITE, "");
  };
  const back = `/api/pay/return?pay=${PAY}&id=${MID}`;
  const card = (status: string) => () => json({ id: MID, status, amount: 7500, currency: "SAR", metadata: { pay_id: PAY } });

  it("says it is being confirmed whenever its outcome is not known, whatever became of our payment meanwhile", async () => {
    for (const status of ["initiated", "expired", "cancelled"]) {
      // Moyasar could not be reached
      net({ "/rpc/pay_view": () => json(view(status)), "api.moyasar.com": () => json({ message: "down" }, 503) });
      expect(await at(moyasarReturn, back), status).toBe(`/pay/${PAY}?checking=${MID}`);
      // the money is taken and the database is out: PostgREST's sentence is no refusal
      net({ "/rpc/pay_view": () => json(view(status)), "api.moyasar.com": card("paid"), "/rpc/pay_settle": OUTAGE });
      expect(await at(moyasarReturn, back), status).toBe(`/pay/${PAY}?checking=${MID}`);
    }
    // a store order that ran out goes there too, not to its page, which says nothing was charged
    net({ "/rpc/pay_view": () => json(view("expired", order)), "api.moyasar.com": () => json({ message: "down" }, 503) });
    expect(await at(moyasarReturn, back)).toBe(`/pay/${PAY}?checking=${MID}`);
    // over the meter the settle is not tried
    meter.full = [`pay:${IP}:${PAY}`];
    net({ "/rpc/pay_view": () => json(view("expired")) });
    expect(await at(moyasarReturn, back)).toBe(`/pay/${PAY}?checking=${MID}`);
    expect(calls.some((u) => u.includes("moyasar"))).toBe(false);
  });
  it("says what is known once it is: not through, run out, or paid", async () => {
    const settled = (status: string) => () => json({ ok: status === "paid", status, refund: null });
    net({ "/rpc/pay_view": () => json(view("initiated")), "api.moyasar.com": card("failed"), "/rpc/pay_settle": settled("initiated") });
    expect(await at(moyasarReturn, back)).toBe(`/pay/${PAY}?tried=1`);
    net({ "/rpc/pay_view": () => json(view("expired")), "api.moyasar.com": card("failed"), "/rpc/pay_settle": settled("expired") });
    expect(await at(moyasarReturn, back)).toBe(`/pay/${PAY}`);
    net({ "/rpc/pay_view": () => json(view("paid", order)), "api.moyasar.com": card("paid"), "/rpc/pay_settle": settled("paid") });
    expect(await at(moyasarReturn, back)).toBe(`/store/order/1042?k=${KEY}`);
    // paid already (the webhook), though Moyasar cannot be reached now: paid is what it says
    net({ "/rpc/pay_view": () => json(view("paid")), "api.moyasar.com": () => json({}, 503) });
    expect(await at(moyasarReturn, back)).toBe(`/pay/${PAY}`);
    // an address with no Moyasar payment in it asks nothing
    net({ "/rpc/pay_view": () => json(view("initiated")) });
    expect(await at(moyasarReturn, `/api/pay/return?pay=${PAY}&id=x`)).toBe(`/pay/${PAY}?tried=1`);
  });
  it("does the same for Tabby, which nothing else asks about an open payment", async () => {
    const tb = `/api/pay/tabby/return?pay=${PAY}&payment_id=${MID}`;
    for (const x of [{}, order]) {
      net({ "/rpc/pay_view": () => json(view("expired", x)), "api.tabby.ai": () => json({ error: "down" }, 503) });
      expect(await at(tabbyReturn, tb)).toBe(`/pay/${PAY}?checking=${MID}&by=tabby`);
    }
    meter.full = [`pay:${IP}:${PAY}`];
    net({ "/rpc/pay_view": () => json(view("initiated")) });
    expect(await at(tabbyReturn, tb)).toBe(`/pay/${PAY}?checking=${MID}&by=tabby`);
    meter.full = [];
    net({ "/rpc/pay_view": () => json(view("initiated")), "api.tabby.ai": () => json({ id: MID, status: "REJECTED", amount: "75.00", currency: "SAR", order: { reference_id: PAY } }), "/rpc/pay_settle": () => json({ ok: true, status: "initiated", refund: null }) });
    expect(await at(tabbyReturn, tb)).toBe(`/pay/${PAY}?tabby=fail`);
  });
  it("answers the address alone to the page that asks again while it waits", async () => {
    const ask = async (path: string) => { const r = await moyasarReturn(get(path, { accept: "application/json" })); return [r.status, await r.json()]; };
    net({ "/rpc/pay_view": () => json(view("initiated")), "api.moyasar.com": () => json({}, 503) });
    expect(await ask(back)).toEqual([200, { to: `/pay/${PAY}?checking=${MID}` }]);
    net({ "/rpc/pay_view": () => json(view("paid", order)), "api.moyasar.com": card("paid"), "/rpc/pay_settle": () => json({ ok: true, status: "paid", refund: null }) });
    expect(await ask(back)).toEqual([200, { to: `/store/order/1042?k=${KEY}` }]);
  });
});

describe("the page while a payment is being confirmed", () => {
  const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");
  it("asks the return it came from, and goes on only once the outcome is known", () => {
    expect(checkingPath(PAY, MID)).toBe(`/pay/${PAY}?checking=${MID}`);
    expect(checkingPath(PAY, MID, "tabby")).toBe(`/pay/${PAY}?checking=${MID}&by=tabby`);
    expect(askAgain(PAY, MID, undefined)).toBe(`/api/pay/return?pay=${PAY}&id=${MID}`);
    expect(askAgain(PAY, MID, "tabby")).toBe(`/api/pay/tabby/return?pay=${PAY}&payment_id=${MID}`);
    // an older address, or one that names no payment of a gateway's: the payment page as it is
    for (const x of [undefined, "1", "", "../payments", [MID, MID]]) expect(askAgain(PAY, x, undefined)).toBeNull();
    for (const to of [`/pay/${PAY}`, `/pay/${PAY}?tried=1`, `/pay/${PAY}?tabby=fail`, `/store/order/1042?k=${KEY}`]) expect(knownAt(to)).toBe(to);
    // still being confirmed, our own payment not read (Home), no answer, or somewhere else altogether
    for (const to of [checkingPath(PAY, MID), checkingPath(PAY, MID, "tabby"), "/", undefined, null, "https://evil.example/pay/x", "//evil.example/pay/x"]) expect(knownAt(to)).toBeNull();
  });
  it("draws the confirming words in the form's place, also for a payment that ran out or was cancelled meanwhile", () => {
    const render = renderUntyped as (el: ReactElement) => string;
    const wrap = (locale: string, child: ReactNode) => createElement(NextIntlClientProvider, { locale, messages: {} } as never, createElement(TxProvider, { locale, dict: null } as never, child));
    const html = render(wrap("en", createElement(PayChecking, { again: askAgain(PAY, MID, undefined)! })));
    expect(html).toContain("confirming your payment");
    expect(html).toContain(">Reload<");
    const page = src("app/[locale]/pay/[id]/page.tsx");
    expect(page).toContain("const again = askAgain(v.id, q.checking, q.by);");
    expect(page).toContain('(v.status === "expired" || v.status === "cancelled") && !again');
    expect(page).toMatch(/\{again \? \(\s*<PayChecking again=\{again\} \/>\s*\) : open \? \(/);
    // it never gives way to the form by itself: only the return's answer takes the rider on
    expect(src("components/pay/PayChecking.tsx")).not.toMatch(/router\.|useRouter/);
  });
});

describe("whose thirty requests a minute", () => {
  it("counts the payment's id being saved by that payment, and asks Moyasar only for a payment of ours", async () => {
    net({ "/rpc/pay_view": () => json({ id: PAY, status: "initiated" }), "api.moyasar.com": () => json({ id: MID, status: "initiated", amount: 7500, currency: "SAR", metadata: { pay_id: PAY } }), "/rpc/pay_settle": () => json({ ok: true, status: "initiated", refund: null }) });
    const res = await attach(post("/api/pay/attach", { pay: PAY.toUpperCase(), id: MID }, { cookie: COOKIE }));
    expect(meter.keys).toEqual([`pay:${IP}:${PAY}`]);
    expect(res.status).toBe(200);
    // the connection's shared thirty used up by the others there no longer holds it
    meter.full = [`pay:${IP}`]; meter.keys = [];
    expect((await attach(post("/api/pay/attach", { pay: PAY, id: MID }))).status).toBe(200);
    // its own used up: held, and nothing asked
    meter.full = [`pay:${IP}:${PAY}`];
    net({});
    expect((await attach(post("/api/pay/attach", { pay: PAY, id: MID }))).status).toBe(429);
    expect(calls).toEqual([]);
    // a made-up payment never reaches Moyasar
    meter.full = [];
    net({ "/rpc/pay_view": () => json(null) });
    expect((await attach(post("/api/pay/attach", { pay: PAY, id: MID }))).status).toBe(404);
    expect(calls.some((u) => u.includes("moyasar"))).toBe(false);
    // no body, or one that is not ours to read
    for (const b of [null, {}, { pay: PAY, id: "x" }]) expect((await attach(post("/api/pay/attach", b))).status).toBe(400);
  });
  it("counts an order's passes, calendar and photos by the signed-in account, and a guest by the connection", async () => {
    net({});
    const asks: [string, (cookie: Record<string, string>) => Promise<Response>][] = [
      ["google-pass", (c) => googlePass(post("/api/store/google-pass", {}, c))],
      ["wallet-pass", (c) => walletPass(post("/api/store/wallet-pass", {}, c))],
      ["claim-photo", (c) => claimPhoto(post("/api/store/claim-photo", {}, c))],
      ["calendar", (c) => calendar(get("/api/store/calendar", c))],
    ];
    for (const [name, ask] of asks) {
      meter.keys = []; meter.full = [];
      expect((await ask({ cookie: COOKIE })).status, name).toBe(400);
      expect((await ask({})).status, name).toBe(400);
      expect(meter.keys, name).toEqual([`pay:${IP}:c1`, `pay:${IP}`]);
      meter.full = [`pay:${IP}`]; // the guests' thirty is used up: the account's is its own
      expect((await ask({ cookie: COOKIE })).status, name).toBe(400);
      expect((await ask({})).status, name).toBe(429);
    }
  });
  it("counts the address lookups apart, thirty for the connection whoever is signed in: each one is paid for", async () => {
    net({ site_content: () => json([]) });
    const visitors: Record<string, string>[] = [{}, { cookie: COOKIE }];
    for (const c of visitors) expect((await addressRoute(get("/api/store/address?short=RCMA7933", c))).status).toBe(503); // off
    expect(meter.keys).toEqual([`pay:${IP}:address`, `pay:${IP}:address`]);
  });
});

describe("a body read to its limit", () => {
  const pad = "x".repeat(70 * 1024);
  it("treats a body over 64 KB as none, and asks nobody anything for it", async () => {
    net({});
    const staff = { origin: "https://staff-staging.micromobility.sa", authorization: `Bearer ${"j".repeat(40)}` };
    const sent: [string, Promise<Response>][] = [
      ["attach", attach(post("/api/pay/attach", { pay: PAY, id: MID, pad }))],
      ["apple-wallet", appleWallet(post("/api/apple-wallet", { bookingId: "q1abcdef", pad }, { cookie: COOKIE }))],
      ["google-pass", googlePass(post("/api/store/google-pass", { no: 1042, key: KEY, pad }))],
      ["wallet-pass", walletPass(post("/api/store/wallet-pass", { no: 1042, key: KEY, pad }))],
      ["refund", refund(post("/api/pay/refund", { payment: PAY, dest: "wallet", pad }, staff))],
      ["webhook", webhook(post("/api/pay/webhook", { type: "payment_paid", secret_token: "whsec-token", data: { id: MID }, pad }))],
    ];
    for (const [name, res] of sent) expect((await res).status, name).toBe(400);
    expect(calls).toEqual([]);
  });
  it("leaves no route that parses a body of any size", () => {
    const api = join(__dirname, "..", "..", "app", "api");
    const files = readdirSync(api, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter((f) => /\breq(?:uest)?\.(?:json|text|arrayBuffer)\(\)/.test(readFileSync(join(api, f), "utf8")))).toEqual([]);
  });
});

describe("a staff refund the database did not answer", () => {
  it("reads as an error, and a refusal by its name", async () => {
    const ask = async (answer: () => Response) => {
      net({ staff_pay_refund_begin: answer });
      const r = await refund(post("/api/pay/refund", { payment: PAY, dest: "wallet" }, { origin: "https://staff-staging.micromobility.sa", authorization: `Bearer ${"j".repeat(40)}` }));
      return ((await r.json()) as { error?: string }).error;
    };
    expect(await ask(OUTAGE)).toBe("generic");
    expect(await ask(() => json({ message: "PIN_REQUIRED" }, 403))).toBe("PIN_REQUIRED");
  });
});
