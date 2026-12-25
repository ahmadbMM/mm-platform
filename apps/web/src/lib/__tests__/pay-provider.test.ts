import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOYASAR_FORM_CSS_SRI, MOYASAR_FORM_JS_SRI, MOYASAR_FORM_VERSION } from "../pay/config";
import { refundSeen, refusal, sendRefund } from "../pay/server";
import { POST as moyasarHook } from "../../app/api/pay/webhook/route";

// What is at the payment provider and not here (2026-12-25): the card form's two files, on a public CDN, and the refunds
// staff make on the provider's own dashboard (Tabby's are in store-checkout.test.ts, beside the rest of Tabby).
const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");

describe("Moyasar's card form", () => {
  it("is pinned by hash as well as by version: a new version needs its own hashes here and in config.ts", () => {
    // the sha384 of dist/moyasar.umd.js and dist/moyasar.css in the npm package of that version
    expect({ version: MOYASAR_FORM_VERSION, js: MOYASAR_FORM_JS_SRI, css: MOYASAR_FORM_CSS_SRI }).toEqual({
      version: "2.3.1",
      js: "sha384-Yw0SJJLPRrlQhtpLguEnZJDCfn0+hFBJ1cj1ZYGC8iUx4bZUd+qCJazzvE6lI2kw",
      css: "sha384-8xmocx41kQKlYH5d4hks2PDITkdEzjB9/md8m+PMgZITQzMzwS6IUo9xlf+RGQW7",
    });
    // the browser compares a file of another site only when it is asked for with CORS: both go on each element, before its address
    const screen = read("components/pay/PayScreen.tsx");
    expect(screen).toContain('l.integrity = formCssSri; l.crossOrigin = "anonymous"; l.href = formCss;');
    expect(screen).toContain('s.integrity = formJsSri; s.crossOrigin = "anonymous"; s.src = formJs;');
    // a file the browser refused shows the page's own "could not load", for the script and the stylesheet alike
    // and its tag goes, so that the form drawn again asks for the file once more
    expect(screen.match(/addEventListener\("error", \(\) => \{ [ls]\??\.remove\(\); setFailed\(true\); \}\)/g)).toHaveLength(2);
    expect(read("app/[locale]/pay/[id]/page.tsx")).toContain("formJsSri={MOYASAR_FORM_JS_SRI} formCssSri={MOYASAR_FORM_CSS_SRI}");
  });
});

// A refund or a void staff make on Moyasar's own dashboard: its webhook brings it here, and the database is told the total
// Moyasar has given back (pay_refund_seen), never "one more refund".
describe("a refund made at Moyasar itself", () => {
  const MID = "11111111-2222-4333-8444-555555555555", PAY = "00000000-0000-4000-8000-000000000077";
  const env = { MOYASAR_SECRET_KEY: "sk_test_x", PAY_SERVER_KEY: "k".repeat(40) };
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  type Told = { fn: string; body: Record<string, unknown> };
  /** Moyasar holding `payment` and answering a refund as `refund` says (it refuses one by itself); the database settling the
   *  payment, and answering pay_refund_seen as `seen` says. */
  function stub(payment: Record<string, unknown>, a: { seen?: () => Response; settled?: () => Response; refund?: () => Response } = {}) {
    const told: Told[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/refund")) return a.refund?.() ?? json({ message: "refund amount exceeds the payment" }, 400);
      if (u.startsWith("https://api.moyasar.com")) return json({ id: MID, status: "paid", amount: 10000, currency: "SAR", metadata: { pay_id: PAY }, ...payment });
      const fn = u.replace(/^.*\/rpc\//, ""), body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      told.push({ fn, body });
      if (fn === "pay_refund_seen") return a.seen?.() ?? json({ ok: true });
      if (fn === "pay_settle") return a.settled?.() ?? json({ ok: true, status: "paid", refund: null });
      return json({ ok: body.p_ok, status: body.p_ok ? "done" : "failed" }); // pay_refund_done
    }));
    return told;
  }
  const event = (type: string) => moyasarHook(new Request("https://staging.micromobility.sa/api/pay/webhook", { method: "POST", body: JSON.stringify({ type, live: false, secret_token: "whsec-token", data: { id: MID } }) }));
  const totals = (told: Told[]) => told.filter((c) => c.fn === "pay_refund_seen").map((c) => [c.body.p_provider, c.body.p_provider_id, c.body.p_refunded_halalas]);
  beforeEach(() => {
    for (const [k, v] of Object.entries({ ...env, MOYASAR_PUBLISHABLE_KEY: "pk_test_x", MOYASAR_WEBHOOK_SECRET: "whsec-token", NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" })) vi.stubEnv(k, v);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("is recorded from its webhook, in part or whole, by what Moyasar says and not by what the webhook says", async () => {
    let told = stub({ status: "refunded", refunded: 2500 }); // "refunded" says nothing of how much
    expect((await event("payment_refunded")).status).toBe(200);
    expect(told.map((c) => c.fn)).toEqual(["pay_settle", "pay_refund_seen"]);
    expect(told[1].body).toEqual({ p_key: env.PAY_SERVER_KEY, p_provider: "moyasar", p_provider_id: MID, p_refunded_halalas: 2500 });
    told = stub({ status: "refunded", refunded: 10000 });
    expect((await event("payment_refunded")).status).toBe(200);
    expect(totals(told)).toEqual([["moyasar", MID, 10000]]);
    // a void gives all of it back, and its refunded total stays 0
    told = stub({ status: "voided", refunded: 0 });
    expect((await event("payment_voided")).status).toBe(200);
    expect(totals(told)).toEqual([["moyasar", MID, 10000]]);
    // nothing given back: nothing told
    told = stub({});
    expect((await event("payment_paid")).status).toBe(200);
    expect(totals(told)).toEqual([]);
  });
  it("is asked for again when it could not be recorded, and never for a database without the function yet", async () => {
    stub({ status: "refunded", refunded: 2500 }, { seen: () => json({ message: "canceling statement due to statement timeout" }, 500) });
    expect((await event("payment_refunded")).status).toBe(503);
    stub({ status: "refunded", refunded: 2500 }, { settled: () => json({ code: "PGRST002", message: "Could not query the database for the schema cache. Retrying." }, 503) });
    expect((await event("payment_refunded")).status).toBe(503);
    stub({ status: "refunded", refunded: 2500 }, { seen: () => json({ code: "PGRST202", message: "Could not find the function public.pay_refund_seen" }, 404) });
    expect((await event("payment_refunded")).status).toBe(200);
    // another payment on the same Moyasar account, not one of ours: nothing to record, and not sent again
    const told = stub({ status: "refunded", refunded: 2500, metadata: null });
    expect((await event("payment_refunded")).status).toBe(200);
    expect(told).toEqual([]);
    // a payment's own events are answered at once, as before: the reconcile run settles what this missed
    stub({}, { settled: () => json({ message: "canceling statement" }, 500) });
    expect((await event("payment_paid")).status).toBe(200);
  });
  it("is recorded when staff send here what was already given back there, and Moyasar refuses it", async () => {
    const told = stub({ status: "refunded", refunded: 10000 });
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 100 }, env)).toBe(false);
    expect(told.map((c) => [c.fn, c.body.p_ok, c.body.p_refunded_halalas])).toEqual([["pay_refund_done", false, 0], ["pay_refund_seen", undefined, 10000]]);
  });
  it("is recorded after a refund of ours that went through beside it, and nothing is told when ours is all Moyasar gave back", async () => {
    let told = stub({ status: "refunded", refunded: 2500 }, { refund: () => json({ id: MID, status: "refunded", amount: 10000, currency: "SAR", refunded: 6500 }) });
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 40 }, env)).toBe(true);
    expect(told.map((c) => [c.fn, c.body.p_refunded_halalas])).toEqual([["pay_refund_done", 6500], ["pay_refund_seen", 6500]]);
    told = stub({}, { refund: () => json({ id: MID, status: "refunded", amount: 10000, currency: "SAR", refunded: 4000 }) });
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 40 }, env)).toBe(true);
    expect(told.map((c) => [c.fn, c.body.p_refunded_halalas])).toEqual([["pay_refund_done", 4000]]);
  });
  it("tells a total only when there is one, and says whether it was told", async () => {
    let told = stub({});
    expect(await refundSeen("tabby", MID, 0, env)).toBe(true);
    expect(told).toEqual([]);
    expect(await refundSeen("tabby", MID, 4000, env)).toBe(true);
    expect(totals(told)).toEqual([["tabby", MID, 4000]]);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect(await refundSeen("moyasar", MID, 4000, env)).toBe(false);
    told = stub({}, { seen: () => json({ message: "NOT_AUTHORIZED" }, 403) });
    expect(await refundSeen("moyasar", MID, 4000, env)).toBe(true); // the database's last word
    expect(told).toHaveLength(1);
  });
  it("is not taken for refused when the database could not be asked: a refusal is a code, and a sentence's first letter is not one", () => {
    expect(refusal({ message: "PAY_PROVIDER: another payment's" })).toBe("PAY_PROVIDER");
    expect(refusal({ message: "Could not query the database for the schema cache. Retrying." })).toBe("");
  });
});
