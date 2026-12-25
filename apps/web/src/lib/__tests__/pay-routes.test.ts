import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { TxProvider } from "@/i18n/TxProvider";
import PayChecking from "@/components/pay/PayChecking";
import PayScreen from "@/components/pay/PayScreen";
import PayPage from "../../app/[locale]/pay/[id]/page";
import { resetSiteContent } from "../site";
import { askAgain, checkingPath, knownAt, payElsewhere } from "../pay/checking";
import { GET as moyasarReturn } from "../../app/api/pay/return/route";
import { GET as tabbyReturn } from "../../app/api/pay/tabby/return/route";
import { POST as attach } from "../../app/api/pay/attach/route";
import { POST as payBooking } from "../../app/api/pay/booking/route";
import { POST as refund } from "../../app/api/pay/refund/route";
import { POST as webhook } from "../../app/api/pay/webhook/route";
import { POST as appleWallet } from "../../app/api/apple-wallet/route";
import { POST as googlePass } from "../../app/api/store/google-pass/route";
import { POST as walletPass } from "../../app/api/store/wallet-pass/route";
import { POST as claimPhoto } from "../../app/api/store/claim-photo/route";
import { GET as addressRoute } from "../../app/api/store/address/route";
import { GET as calendar } from "../../app/api/store/calendar/route";

// The pay and store routes as a request meets them (review of 2026-12-25): where a payment's return sends the rider while
// its outcome is not known, what a ride's payment page asks before it charges, whose thirty requests a minute each route
// counts in, and how much of a body each one reads.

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
// cookies() is a request's; the payment page asks it for the staff preview alone
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
// what a component leaves to run once it is on the page (nothing here is a browser), and the refs its parts go into: kept
// as it is drawn, run and filled by a test
const effects = vi.hoisted(() => ({ run: [] as (() => void | (() => void))[], refs: [] as { current: unknown }[] }));
vi.mock("react", async (importOriginal) => {
  const R = await importOriginal<typeof import("react")>();
  const useEffect: typeof R.useEffect = (f, deps) => { effects.run.push(f); R.useEffect(f, deps); };
  const useRef = ((v: unknown) => { const r = R.useRef(v); effects.refs.push(r); return r; }) as typeof R.useRef;
  return { ...R, useEffect, useRef };
});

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
const render = renderUntyped as (el: ReactElement) => string;
const wrap = (locale: string, child: ReactNode) => createElement(NextIntlClientProvider, { locale, messages: {} } as never, createElement(TxProvider, { locale, dict: null } as never, child));
/** Our payment as pay_view gives it. */
const view = (status: string, x: Record<string, unknown> = {}) => ({ id: PAY, kind: "booking", ref: "q1", amount: 75, currency: "SAR", description: "Ride", status, hold: true, ...x });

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
      net({ "/rpc/pay_view": () => json(view("expired", x)), "api.tabby.sa": () => json({ error: "down" }, 503) });
      expect(await at(tabbyReturn, tb)).toBe(`/pay/${PAY}?checking=${MID}&by=tabby`);
    }
    meter.full = [`pay:${IP}:${PAY}`];
    net({ "/rpc/pay_view": () => json(view("initiated")) });
    expect(await at(tabbyReturn, tb)).toBe(`/pay/${PAY}?checking=${MID}&by=tabby`);
    meter.full = [];
    net({ "/rpc/pay_view": () => json(view("initiated")), "api.tabby.sa": () => json({ id: MID, status: "REJECTED", amount: "75.00", currency: "SAR", order: { reference_id: PAY } }), "/rpc/pay_settle": () => json({ ok: true, status: "initiated", refund: null }) });
    expect(await at(tabbyReturn, tb)).toBe(`/pay/${PAY}?tabby=fail`);
  });
  it("says so too when our own payment could not be read, before the settle or after it: Home is for an address that names none", async () => {
    const tb = `/api/pay/tabby/return?pay=${PAY}&payment_id=${MID}`, confirming = `/pay/${PAY}?checking=${MID}`;
    // the database out, or out of reach, from the start: the gateway is not asked
    const outages: Record<string, () => Response>[] = [{ "/rpc/pay_view": OUTAGE }, {}];
    for (const routes of outages) {
      net(routes);
      expect(await at(moyasarReturn, back)).toBe(confirming);
      expect(await at(tabbyReturn, tb)).toBe(`${confirming}&by=tabby`);
      expect(calls.filter((u) => !u.includes("/rpc/pay_view"))).toEqual([]);
    }
    // settled, and our payment not read again: what it was before the settle is no outcome
    const once = (v: unknown) => { let n = 0; return () => (n++ ? OUTAGE() : json(v)); };
    const paid = () => json({ ok: true, status: "paid", refund: null });
    net({ "/rpc/pay_view": once(view("initiated")), "api.moyasar.com": card("paid"), "/rpc/pay_settle": paid });
    expect(await at(moyasarReturn, back)).toBe(confirming);
    net({ "/rpc/pay_view": once(view("initiated")), "api.tabby.sa": () => json({ id: MID, status: "CLOSED", amount: "75.00", currency: "SAR", captures: [{ amount: "75.00" }], order: { reference_id: PAY } }), "/rpc/pay_settle": paid });
    expect(await at(tabbyReturn, tb)).toBe(`${confirming}&by=tabby`);
    // one that was paid already is
    net({ "/rpc/pay_view": once(view("paid", order)), "api.moyasar.com": card("paid"), "/rpc/pay_settle": paid });
    expect(await at(moyasarReturn, back)).toBe(`/store/order/1042?k=${KEY}`);
    // no such payment (the database answers null), or no gateway's payment in the address to ask about
    net({ "/rpc/pay_view": () => json(null) });
    expect(await at(moyasarReturn, back)).toBe("/");
    expect(await at(tabbyReturn, tb)).toBe("/");
    net({ "/rpc/pay_view": OUTAGE });
    expect(await at(moyasarReturn, `/api/pay/return?pay=${PAY}&id=x`)).toBe("/");
    expect(await at(tabbyReturn, `/api/pay/tabby/return?pay=${PAY}`)).toBe("/");
  });
  it("answers the address alone to the page that asks again while it waits", async () => {
    const ask = async (path: string) => { const r = await moyasarReturn(get(path, { accept: "application/json" })); return [r.status, await r.json()]; };
    net({ "/rpc/pay_view": () => json(view("initiated")), "api.moyasar.com": () => json({}, 503) });
    expect(await ask(back)).toEqual([200, { to: `/pay/${PAY}?checking=${MID}` }]);
    net({ "/rpc/pay_view": OUTAGE });
    expect(await ask(back)).toEqual([200, { to: `/pay/${PAY}?checking=${MID}` }]);
    net({ "/rpc/pay_view": () => json(view("paid", order)), "api.moyasar.com": card("paid"), "/rpc/pay_settle": () => json({ ok: true, status: "paid", refund: null }) });
    expect(await ask(back)).toEqual([200, { to: `/store/order/1042?k=${KEY}` }]);
  });
});

describe("the page while a payment is being confirmed", () => {
  const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");
  /** The payment page as the server draws it, its components undrawn, while pay_view gives `answer`. */
  const page = async (answer: () => Response, q: Record<string, string> = { checking: MID }, id = PAY) => {
    net({ "/rpc/pay_view": answer, site_content: () => json([{ key: "pay.enabled", value: true, updated_at: "2026-12-25T00:00:00Z" }]) });
    return PayPage({ params: Promise.resolve({ locale: "en", id }), searchParams: Promise.resolve(q) });
  };
  const findAll = (n: unknown, type: unknown, out: ReactElement[] = []): ReactElement[] => {
    if (Array.isArray(n)) { for (const x of n) findAll(x, type, out); return out; }
    if (!isValidElement(n)) return out;
    if (n.type === type) out.push(n);
    return findAll((n.props as { children?: unknown }).children, type, out);
  };
  const words = (n: unknown): string[] =>
    typeof n === "string" ? [n] : Array.isArray(n) ? n.flatMap(words) : isValidElement(n) ? words((n.props as { children?: unknown }).children) : [];
  it("asks the return it came from, and goes on only once the outcome is known", () => {
    expect(checkingPath(PAY, MID)).toBe(`/pay/${PAY}?checking=${MID}`);
    expect(checkingPath(PAY, MID, "tabby")).toBe(`/pay/${PAY}?checking=${MID}&by=tabby`);
    expect(askAgain(PAY, MID, undefined)).toBe(`/api/pay/return?pay=${PAY}&id=${MID}`);
    expect(askAgain(PAY, MID, "tabby")).toBe(`/api/pay/tabby/return?pay=${PAY}&payment_id=${MID}`);
    // an older address, or one that names no payment of a gateway's: the payment page as it is
    for (const x of [undefined, "1", "", "../payments", [MID, MID]]) expect(askAgain(PAY, x, undefined)).toBeNull();
    for (const to of [`/pay/${PAY}`, `/pay/${PAY}?tried=1`, `/pay/${PAY}?tabby=fail`, `/store/order/1042?k=${KEY}`]) expect(knownAt(to)).toBe(to);
    // still being confirmed, no payment of ours (Home), no answer, or somewhere else altogether
    for (const to of [checkingPath(PAY, MID), checkingPath(PAY, MID, "tabby"), "/", undefined, null, "https://evil.example/pay/x", "//evil.example/pay/x"]) expect(knownAt(to)).toBeNull();
  });
  it("draws the confirming words in the form's place, also for a payment that ran out or was cancelled meanwhile", async () => {
    const html = render(wrap("en", createElement(PayChecking, { again: askAgain(PAY, MID, undefined)! })));
    expect(html).toContain("confirming your payment");
    expect(html).toContain(">Reload<");
    for (const status of ["initiated", "expired", "cancelled"]) {
      const p = await page(() => json(view(status)));
      expect(findAll(p, PayChecking).map((x) => x.props), status).toEqual([{ again: askAgain(PAY, MID, undefined) }]);
      expect(findAll(p, PayScreen), status).toHaveLength(0);
      expect(words(p), status).not.toContain("Nothing was charged.");
    }
    // the form without it, and what became of a payment once that is known
    expect(findAll(await page(() => json(view("initiated")), {}), PayScreen)).toHaveLength(1);
    expect(words(await page(() => json(view("expired")), {}))).toContain("Nothing was charged.");
    const paid = await page(() => json(view("paid")));
    expect(findAll(paid, PayChecking)).toHaveLength(0);
    expect(words(paid)).toContain("Payment received");
    // it never gives way to the form by itself: only the return's answer takes the rider on
    expect(src("components/pay/PayChecking.tsx")).not.toMatch(/router\.|useRouter/);
  });
  it("draws them alone while the database is still out, and says Page not found only for a payment that does not exist", async () => {
    const asks: Record<string, string>[] = [{ checking: MID }, { checking: MID, by: "tabby" }];
    for (const q of asks) {
      const p = await page(OUTAGE, q);
      expect(findAll(p, PayChecking).map((x) => x.props)).toEqual([{ again: askAgain(PAY, MID, q.by) }]);
      expect(words(p)).toEqual(["Payment"]);
    }
    // nothing to confirm (the payment page as it was opened, or once the outcome was known): asked to try again
    const other = await page(OUTAGE, { tried: "1" });
    expect([findAll(other, PayChecking), findAll(other, PayScreen)]).toEqual([[], []]);
    expect(words(other)).toEqual(["Something went wrong", "Please try again in a moment.", "Try again"]);
    // the database's answer for none, and an address that names none, which it is not asked about
    const missing = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };
    await expect(page(() => json(null))).rejects.toMatchObject(missing);
    await expect(page(OUTAGE, { checking: MID }, "-".repeat(36))).rejects.toMatchObject(missing);
    expect(calls.some((u) => u.includes("pay_view"))).toBe(false);
  });
  it("takes on a rider who waits, and never brings back one who has gone to another page", async () => {
    const again = askAgain(PAY, MID, undefined)!, known = { ok: true, json: async () => ({ to: `/pay/${PAY}` }) };
    const drawn = () => { effects.run = []; render(wrap("en", createElement(PayChecking, { again }))); expect(effects.run).toHaveLength(1); return effects.run[0] as () => () => void; };
    const waiting = drawn(), leaving = drawn();
    const asked: { url: string; signal: AbortSignal; answer: (r: unknown) => void }[] = [], replace = vi.fn();
    vi.useFakeTimers();
    try {
      vi.stubGlobal("window", { setTimeout, clearTimeout, setInterval, clearInterval, location: { replace } });
      vi.stubGlobal("document", { hidden: false });
      vi.stubGlobal("fetch", (url: string, init: { signal: AbortSignal }) => new Promise((answer) => { asked.push({ url, signal: init.signal, answer }); }));
      waiting()(); // run, undone and run again, as React does in development: still on the page
      const end = waiting();
      await vi.advanceTimersByTimeAsync(5000);
      expect(asked.map((x) => x.url)).toEqual([again]);
      asked[0].answer(known);
      await vi.advanceTimersByTimeAsync(0);
      expect(replace.mock.calls).toEqual([[`/pay/${PAY}`]]);
      end();
      // gone to Bookings while the answer is on its way: the request is left to finish its settle, and its answer goes nowhere
      const leave = leaving();
      await vi.advanceTimersByTimeAsync(5000);
      expect(asked).toHaveLength(2);
      leave();
      expect(asked[1].signal.aborted).toBe(false);
      asked[1].answer(known);
      await vi.advanceTimersByTimeAsync(60000);
      expect(replace).toHaveBeenCalledTimes(1);
      expect(asked).toHaveLength(2); // and nothing more is asked
    } finally { vi.useRealTimers(); }
  });
});

describe("a ride's payment page as Pay is tapped", () => {
  const NOW_DUE = "7c9e6679-7425-40de-944b-e07fc1f90ae7"; // the payment for what the rides owe now
  const ride = (id: string, status: string, paid = false) => ({ id, name: "Rider", type: "Road", date: "2099-11-20", title: null, kind: null, status, paid });
  const signed = { cookie: COOKIE };
  const ask = async (body: unknown, headers: Record<string, string> = signed) => { const r = await payBooking(post("/api/pay/booking", body, headers)); return [r.status, await r.json()]; };
  /** What the database was asked to start a payment for. */
  const started = () => vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes("/rpc/pay_booking_start")).map(([, i]) => JSON.parse(String(i?.body)) as Record<string, unknown>);

  it("is told the payment for what its rides owe now: this one, another once the bill changed, or nothing left to pay", async () => {
    const rides = [ride("q1", "waiting"), ride("q2", "active"), ride("q3", "cancelled"), ride("q4", "waiting", true)];
    const now = (v: unknown) => net({ "/rpc/pay_view": () => json(view("initiated", { rides })), "/rpc/pay_booking_start": () => json(v) });
    now(view("initiated"));
    expect(await ask({ pay: PAY, lang: "ar" })).toEqual([200, { ok: true, pay: PAY, url: `/pay/${PAY}` }]);
    // the rides of that payment still to pay (a paid one is the database's to skip), never holding a place or paying from the wallet
    expect(started()).toEqual([expect.objectContaining({ p_id: "c1", p_ids: ["q1", "q2", "q4"], p_hold: false, p_wallet: false, p_lang: "ar" })]);
    expect(calls).toHaveLength(2);
    // a locker added from the ticket meanwhile: the database starts another payment, for the new total
    now({ ...view("initiated"), id: NOW_DUE, amount: 100 });
    expect(await ask({ pay: PAY, lang: "en" })).toEqual([200, { ok: true, pay: NOW_DUE, url: `/pay/${NOW_DUE}` }]);
    now({ id: null, amount: 0, status: "paid" });
    expect(await ask({ pay: PAY })).toEqual([200, { ok: true, paid: true }]);
  });
  it("is told the payment it is on while the bill is the same, though that one ran out or gave way meanwhile", async () => {
    const AT = "2026-12-25T08:00:00.123456+00:00", BEFORE = "2026-12-25T07:59:58.5+00:00", AFTER = "2026-12-25T08:10:00+00:00";
    /** Which payment is answered to a page of `was`, when the database gives another one of `amount`, started AT. */
    const told = async (was: Record<string, unknown>, amount = 75) => {
      net({
        "/rpc/pay_view": () => json(view("initiated", { hold: false, expires_at: BEFORE, rides: [ride("q1", "waiting")], ...was })),
        "/rpc/pay_booking_start": () => json({ ...view("initiated", { hold: false, created_at: AT }), id: NOW_DUE, amount }),
      });
      const [status, a] = await ask({ pay: PAY, lang: "en" });
      expect([status, a]).toEqual([200, { ok: true, pay: a.pay, url: `/pay/${a.pay}` }]);
      return a.pay;
    };
    // an hour in the open tab, or the last seconds of a hold: the card typed there is charged there, and nothing is held again
    for (const hold of [false, true]) for (const status of ["initiated", "expired"]) {
      expect(await told({ hold, status }), status).toBe(PAY);
      expect(calls).toHaveLength(2);
    }
    // it gave way to one with a locker, given up since
    expect(await told({ status: "cancelled", expires_at: AFTER })).toBe(PAY);
    // another total is another bill, run out or not
    for (const expires_at of [BEFORE, AFTER]) expect(await told({ expires_at }, 100)).toBe(NOW_DUE);
    // one that took money before would be refunded as paid twice
    for (const status of ["paid", "refunded", "partly_refunded"]) expect(await told({ status }), status).toBe(NOW_DUE);
    // a ride cancelled, or paid at the desk, while the other came to owe what the two did
    for (const other of [ride("q2", "cancelled"), ride("q2", "waiting", true)]) expect(await told({ rides: [ride("q1", "waiting"), other] })).toBe(NOW_DUE);
    // two rides: while it was open the database compared them ride by ride (a locker moved from one to the other)
    const rides = [ride("q1", "waiting"), ride("q2", "active")];
    expect(await told({ rides })).toBe(PAY);
    expect(await told({ rides, expires_at: AFTER })).toBe(NOW_DUE);
  });
  it("keeps the places held when it goes to another payment: the hold of the one left behind starts again", async () => {
    const says = (message: string) => () => json({ code: "P0001", message }, 400);
    const given = (id: string, amount: number, hold: boolean, extend: () => Response = OUTAGE) => net({
      "/rpc/pay_view": () => json(view("initiated", { hold, rides: [ride("q1", "waiting")] })),
      "/rpc/pay_booking_start": () => json({ ...view("initiated", { hold: false }), id, amount }),
      "/rpc/pay_hold_extend": extend,
    });
    const extended = () => vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes("/rpc/pay_hold_extend")).map(([, i]) => JSON.parse(String(i?.body)) as Record<string, unknown>);
    const moved = [200, { ok: true, pay: NOW_DUE, url: `/pay/${NOW_DUE}` }];
    given(NOW_DUE, 100, true, () => json(view("initiated")));
    expect(await ask({ pay: PAY })).toEqual(moved);
    expect(extended()).toEqual([{ p_key: "k".repeat(40), p_pay: PAY }]);
    // the hold ran out, was kept to its limit, or cannot be asked for: the rider goes there all the same
    for (const no of [says("PAY_NOT_OPEN"), says("PAY_HOLD_MAX"), OUTAGE, () => { throw new TypeError("unreachable"); }]) {
      given(NOW_DUE, 100, true, no);
      expect(await ask({ pay: PAY })).toEqual(moved);
      expect(extended()).toHaveLength(1);
    }
    // the database moved the hold to the new payment: that one's time starts again
    net({
      "/rpc/pay_view": () => json(view("initiated", { hold: true, rides: [ride("q1", "waiting")] })),
      "/rpc/pay_booking_start": () => json({ ...view("initiated", { hold: true }), id: NOW_DUE, amount: 100 }),
      "/rpc/pay_hold_extend": () => json(view("initiated")),
    });
    expect(await ask({ pay: PAY })).toEqual(moved);
    expect(extended()).toEqual([{ p_key: "k".repeat(40), p_pay: NOW_DUE }]);
    // nothing held, or the same payment still: no hold to start again
    given(NOW_DUE, 100, false);
    expect(await ask({ pay: PAY })).toEqual(moved);
    expect(extended()).toEqual([]);
    given(PAY, 75, true);
    expect(await ask({ pay: PAY })).toEqual([200, { ok: true, pay: PAY, url: `/pay/${PAY}` }]);
    expect(extended()).toEqual([]);
  });
  it("is told nothing sure while that cannot be read, nor for a payment of someone else's or of no ride", async () => {
    net({ "/rpc/pay_view": OUTAGE });
    expect(await ask({ pay: PAY })).toEqual([400, { ok: false, error: "invalid" }]);
    net({ "/rpc/pay_view": () => json(view("initiated", { kind: "order" })) });
    expect(await ask({ pay: PAY })).toEqual([400, { ok: false, error: "invalid" }]);
    expect(started()).toEqual([]);
    net({ "/rpc/pay_view": () => json(view("initiated", { rides: [ride("q9", "waiting")] })), "/rpc/pay_booking_start": () => json({ code: "P0002", message: "NOT_FOUND" }, 500) });
    expect(await ask({ pay: PAY })).toEqual([409, { ok: false, error: "not_found" }]);
    net({});
    expect(await ask({ pay: PAY }, {})).toEqual([401, { ok: false, error: "signin" }]);
    expect(calls).toEqual([]);
  });
  it("still starts a ticket's own payment from its bookings' ids", async () => {
    net({ "/rpc/pay_booking_start": () => json(view("initiated")) });
    expect(await ask({ ids: ["q1", "../x"], lang: "en" })).toEqual([200, { ok: true, pay: PAY, url: `/pay/${PAY}` }]);
    expect(started()).toEqual([expect.objectContaining({ p_ids: ["q1"], p_hold: false })]);
    expect(calls.some((u) => u.includes("pay_view"))).toBe(false);
  });
  it("goes to that payment, or to My bookings, only on a sure answer", () => {
    expect(payElsewhere(PAY, { ok: true, pay: PAY, url: `/pay/${PAY}` })).toBeNull();
    expect(payElsewhere(PAY, { ok: true, pay: NOW_DUE, url: `/pay/${NOW_DUE}` })).toBe(`/pay/${NOW_DUE}`);
    expect(payElsewhere(PAY, { ok: true, paid: true })).toBe("/bookings");
    for (const x of [null, undefined, "", [], {}, { ok: false, error: "signin" }, { ok: false, pay: NOW_DUE }, { ok: true }, { ok: true, pay: "//evil.example" }]) expect(payElsewhere(PAY, x)).toBeNull();
  });
  it("charges nothing on a payment that is no longer the one for its rides, and goes on as it stands without an answer", async () => {
    const replace = vi.fn();
    let cfg: Record<string, unknown> = {};
    const drawn = (kind: string) => {
      effects.run = []; effects.refs = [];
      const props = { locale: "en", pay: { id: PAY, kind, ref: "q1", amount: 75, description: "Ride", hold: false, leftMs: 900000 }, publishableKey: "pk_test_x", testMode: true, formJs: "/f.js", formCss: "/f.css", formJsSri: "", formCssSri: "", declined: null, tried: false };
      render(wrap("en", createElement(PayScreen, props)));
      const { run, refs } = effects;
      /** Put on the page: the settings Moyasar's form is given, and the page left again. */
      return () => {
        for (const r of refs) if (r.current === null) r.current = { innerHTML: "", querySelector: () => null };
        const undo = run.map((f) => f()), form = cfg;
        return { form, pay: form.on_initiating as () => Promise<boolean>, leave: () => { for (const f of undo) if (typeof f === "function") f(); } };
      };
    };
    const booking = drawn("booking"), left = drawn("booking"), order = drawn("order");
    vi.useFakeTimers();
    try {
      vi.stubGlobal("window", { Moyasar: { init: (c: Record<string, unknown>) => { cfg = c; } }, setTimeout, clearTimeout, setInterval, clearInterval, location: { origin: SITE, replace } });
      vi.stubGlobal("document", { querySelector: () => ({}), addEventListener: () => undefined, removeEventListener: () => undefined });
      const page = booking();
      // the form refuses a handler that is no async function, and any answer but true or false
      expect(page.pay.constructor.name).toBe("AsyncFunction");
      const says = (v: unknown, status = 200) => { vi.stubGlobal("fetch", vi.fn(async () => json(v, status))); };
      says({ ok: true, pay: PAY, url: `/pay/${PAY}` });
      expect(await page.pay()).toBe(true);
      expect(vi.mocked(fetch).mock.calls.map(([u, i]) => [u, i?.method, JSON.parse(String(i?.body))])).toEqual([["/api/pay/booking", "POST", { pay: PAY, lang: "en" }]]);
      // signed out, not this account's, over the meter, the database out: as the page stands
      for (const [error, status] of [["signin", 401], ["not_found", 409], ["busy", 429], ["generic", 502]] as const) { says({ ok: false, error }, status); expect(await page.pay(), error).toBe(true); }
      vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
      expect(await page.pay()).toBe(true);
      vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
      expect(await page.pay()).toBe(true);
      // no answer in eight seconds
      vi.stubGlobal("fetch", vi.fn((_: string, i: RequestInit) => new Promise((_ok, no) => { i.signal!.addEventListener("abort", () => no(new Error("aborted"))); })));
      const slow = page.pay();
      await vi.advanceTimersByTimeAsync(8000);
      expect(await slow).toBe(true);
      expect(replace).not.toHaveBeenCalled();
      // another payment for the rides now, or nothing left to pay: nothing is charged here
      says({ ok: true, pay: NOW_DUE, url: `/pay/${NOW_DUE}` });
      expect(await page.pay()).toBe(false);
      says({ ok: true, paid: true });
      expect(await page.pay()).toBe(false);
      expect(replace.mock.calls).toEqual([[`/pay/${NOW_DUE}`], ["/bookings"]]);
      // one who has left the page is not brought to it
      const gone = left();
      gone.leave();
      says({ ok: true, pay: NOW_DUE, url: `/pay/${NOW_DUE}` });
      expect(await gone.pay()).toBe(false);
      expect(replace).toHaveBeenCalledTimes(2);
      // a store order's bill is its own: nothing is asked
      expect(order().form).not.toHaveProperty("on_initiating");
    } finally { vi.useRealTimers(); }
  });
});

describe("a store order's calendar entry", () => {
  it("puts a pickup slot after midnight on the day after the evening it is listed under, and every other on its own", async () => {
    const entry = async (x: Record<string, unknown>) => {
      net({
        site_content: () => json([]),
        "/rpc/store_order_get": () => json({
          id: "o1", no: 1042, status: "paid", fulfil: "pickup", name: "Sami", phone: "0500000000", subtotal: 100, total: 100, created_at: "2026-11-01T09:00:00Z",
          items: [{ id: 8, name: "Bottle", variant: null, qty: 1, unit_price: 100, product_id: "acc-1", variant_id: "v2" }], ...x,
        }),
      });
      const r = await calendar(get(`/api/store/calendar?no=1042&k=${KEY}&what=slot&lang=en`));
      expect(r.status).toBe(200);
      return (await r.text()).split("\r\n").filter((l) => /^DT(?:START|END)/.test(l));
    };
    const pickup = (at: string, to: string) => entry({ handover: { day: "2026-11-21", at, to } });
    expect(await pickup("00:20", "00:40")).toEqual(["DTSTART:20261121T212000Z", "DTEND:20261121T214000Z"]); // 00:20 on the 22nd in Riyadh
    expect(await pickup("23:40", "00:00")).toEqual(["DTSTART:20261121T204000Z", "DTEND:20261121T210000Z"]);
    expect(await pickup("10:00", "10:20")).toEqual(["DTSTART:20261121T070000Z", "DTEND:20261121T072000Z"]);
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
