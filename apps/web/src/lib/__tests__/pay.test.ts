import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { payReady, payMode, MOYASAR_FORM_JS, MOYASAR_FORM_CSS, MOYASAR_FORM_VERSION } from "../pay/config";
import { givenBack, MOYASAR_ID, safeEqual, sourceInfo, toHalalas, verifyWebhook, voidable } from "../pay/moyasar";
import { isBoothCard, withoutBoothLine } from "../pay/booth";
import { NOT_PAID_ONLINE, deliveryFee, paySettings, refundable } from "../pay/settings";
import { payableOnline } from "../booking-server";
import { sar } from "../pay/money";
import { payError, refusedVariant } from "../pay/http";
import { confirmRefunds, holdsGiftCard, refusal, sendRefund, settle, unsettled, type PendingRefund } from "../pay/server";

// Online payments (2026-11-10, rentals 20261110150000): the parts that are plain logic.

describe("payment settings (site_content pay.* and store.*)", () => {
  it("reads what is missing or out of range as the database's defaults", () => {
    const s = paySettings({});
    expect(s).toMatchObject({ enabled: false, bookings: "required", holdMinutes: 15, refundDays: 1, topup: false, storeOpen: false, orderMinutes: 30 });
    expect(paySettings({ "pay.holdMinutes": 500, "pay.bookings": "maybe", "pay.refundDays": -1 })).toMatchObject({ holdMinutes: 15, bookings: "required", refundDays: 1 });
    expect(paySettings({ "pay.enabled": true, "pay.bookings": "optional", "pay.holdMinutes": 20 })).toMatchObject({ enabled: true, bookings: "optional", holdMinutes: 20 });
  });
  it("prices delivery as _store_delivery_fee does: pickup free, a way switched off refused, free over the threshold", () => {
    const s = paySettings({ "store.delivery": { jeddah: { on: true, fee: 30, days: "1-2" }, ksa: { on: false, fee: 45 }, freeOver: 500 } });
    expect(deliveryFee(s, "pickup", 100)).toBe(0);
    expect(deliveryFee(s, "jeddah", 100)).toBe(30);
    expect(deliveryFee(s, "jeddah", 500)).toBe(0);
    expect(deliveryFee(s, "ksa", 100)).toBeNull();
  });
  it("drops only the default pay-at-the-booth words while rides are paid when booking", () => {
    const body = "- Rides and rentals are booked in our booking app.\n- At the Corniche Circuit, payment is collected at our booth when you arrive. Please have your queue number ready.\n- Bikes are assigned first come, first served.";
    expect(withoutBoothLine(body)).toBe("- Rides and rentals are booked in our booking app.\n- Bikes are assigned first come, first served.");
    const rewritten = "- Pay at our booth, or online when you book.";
    expect(withoutBoothLine(rewritten)).toBe(rewritten);
    expect(withoutBoothLine("- في حلبة الكورنيش، يتم الدفع عند الكشك عند وصولك. يرجى إحضار رقم طابورك.\n- سطر")).toBe("- سطر");
    expect(isBoothCard("Pay at the booth")).toBe(true);
    expect(isBoothCard("الدفع عند الكشك")).toBe(true);
    expect(isBoothCard("Come early")).toBe(false);
  });
  it("refunds a cancel made at least refundDays before the ride day (by Riyadh's date)", () => {
    expect(refundable("2026-11-12", "2026-11-11", 1)).toBe(true);
    expect(refundable("2026-11-12", "2026-11-12", 1)).toBe(false);
    expect(refundable("2026-11-12", "2026-11-12", 0)).toBe(true);
    expect(refundable("2026-11-12", "2026-11-10", 3)).toBe(false);
    expect(refundable("bad", "2026-11-10", 1)).toBe(false);
  });
});

describe("instalments and stored value", () => {
  it("an order with a gift card line is never offered on instalments (full review 2026-12-24)", () => {
    const line = { name: "Helmet", variant: null, qty: 1, unit_price: 200, image: null };
    expect(holdsGiftCard({ items: [line] })).toBe(false);
    expect(holdsGiftCard({ items: [line, { ...line, name: "Gift card", gift_card: true }] })).toBe(true);
    expect(holdsGiftCard({})).toBe(false);
  });
});

describe("Moyasar", () => {
  it("counts in halalas exactly", () => {
    expect(toHalalas(57.5)).toBe(5750);
    expect(toHalalas(0.1 + 0.2)).toBe(30);
    expect(toHalalas(8435)).toBe(843500);
  });
  it("keeps only how it was paid and the last four digits", () => {
    expect(sourceInfo({ id: "x", status: "paid", amount: 1, currency: "SAR", source: { type: "creditcard", company: "master", number: "5421-08XX-XXXX-0000", message: "APPROVED" } }))
      .toEqual({ method: "creditcard", brand: "mastercard", last4: "0000", message: "APPROVED" });
    expect(sourceInfo({ id: "x", status: "paid", amount: 1, currency: "SAR", source: { type: "stcpay" } })).toEqual({ method: "stcpay", brand: null, last4: null, message: null });
  });
  it("compares the webhook's secret in constant time, and only equal strings pass", () => {
    expect(safeEqual("secret-token", "secret-token")).toBe(true);
    expect(safeEqual("secret-token", "secret-tokem")).toBe(false);
    expect(safeEqual("secret", "secret-token")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
  it("takes payments only with both keys of one mode, the database's key and the webhook's secret", () => {
    const key = "k".repeat(40), hook = "whsec-token";
    expect(payReady({ MOYASAR_PUBLISHABLE_KEY: "pk_test_a", MOYASAR_SECRET_KEY: "sk_test_b", PAY_SERVER_KEY: key, MOYASAR_WEBHOOK_SECRET: hook })).toBe(true);
    expect(payReady({ MOYASAR_PUBLISHABLE_KEY: "pk_test_a", MOYASAR_SECRET_KEY: "sk_test_b", PAY_SERVER_KEY: key })).toBe(false); // every webhook would be refused
    expect(payReady({ MOYASAR_PUBLISHABLE_KEY: "pk_test_a", MOYASAR_SECRET_KEY: "sk_live_b", PAY_SERVER_KEY: key, MOYASAR_WEBHOOK_SECRET: hook })).toBe(false);
    expect(payReady({ MOYASAR_PUBLISHABLE_KEY: "pk_live_a", MOYASAR_SECRET_KEY: "sk_live_b", PAY_SERVER_KEY: "short", MOYASAR_WEBHOOK_SECRET: hook })).toBe(false);
    expect(payReady({})).toBe(false);
    expect(payMode({ MOYASAR_PUBLISHABLE_KEY: "pk_live_a" })).toBe("live");
    expect(payMode({ MOYASAR_PUBLISHABLE_KEY: "pk_test_a" })).toBe("test");
  });
  it("reads a Moyasar payment id as a UUID only", () => {
    expect(MOYASAR_ID.test("760878ec-d1d3-5f72-9056-191683f55872")).toBe(true);
    expect(MOYASAR_ID.test("../payments")).toBe(false);
  });
  it("loads the pinned form, the same version for the script and the style", () => {
    expect(MOYASAR_FORM_JS).toBe(`https://cdn.jsdelivr.net/npm/moyasar-payment-form@${MOYASAR_FORM_VERSION}/dist/moyasar.umd.js`);
    expect(MOYASAR_FORM_CSS).toBe(`https://cdn.jsdelivr.net/npm/moyasar-payment-form@${MOYASAR_FORM_VERSION}/dist/moyasar.css`);
  });
});

describe("the pages' words for the database's refusals", () => {
  it("maps each refusal to a short code and keeps the variant a stock refusal names", () => {
    expect(payError({ status: 400, message: "STORE_STOCK: 00000000-0000-4000-8000-0000000000a1" })).toEqual({ error: "stock", status: 409 });
    expect(refusedVariant("STORE_STOCK: 00000000-0000-4000-8000-0000000000a1")).toBe("00000000-0000-4000-8000-0000000000a1");
    expect(payError({ status: 401, message: "NOT_AUTHORIZED" })).toEqual({ error: "signin", status: 401 });
    expect(payError({ status: 400, message: "PAY_HOLD_MAX" })).toEqual({ error: "hold_max", status: 409 });
    expect(payError({ status: 400, message: "PAY_NOT_OPEN" })).toEqual({ error: "not_open", status: 409 });
    // pay_hold_extend not on the database yet: PostgREST's own 404, never a code the page has words for
    expect(payError({ status: 404, message: "Could not find the function public.pay_hold_extend(p_key, p_pay) in the schema cache" })).toEqual({ error: "generic", status: 502 });
    expect(payError({ status: 0, message: "" })).toEqual({ error: "generic", status: 502 });
    expect(payError({ status: 400, message: "SOMETHING_NEW" })).toEqual({ error: "generic", status: 502 });
    // NOT_FOUND is raised with errcode P0002, which PostgREST answers 500
    expect(payError({ status: 500, message: "NOT_FOUND" })).toEqual({ error: "not_found", status: 409 });
    expect(payError({ status: 503, message: "upstream connect error" })).toEqual({ error: "generic", status: 502 });
  });
  it("writes amounts with the riyal sign on the left, isolated, halalas only when there are some", () => {
    expect(sar(57.5)).toBe("⁦⃁ 57.50⁩");
    expect(sar(75)).toBe("⁦⃁ 75⁩");
    // grouped, as the store's prices and Moyasar's own Pay button write it
    expect(sar(5823)).toBe("⁦⃁ 5,823⁩");
    expect(sar(1100.2)).toBe("⁦⃁ 1,100.20⁩");
  });
  it("answers a webhook's verification with the secret key, and sends nothing for a bad id or code", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: "c4bc247d-5288-4673-9b40-39c082ac7fbb", verified: true }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await verifyWebhook("sk_test_x", "c4bc247d-5288-4673-9b40-39c082ac7fbb", "482913", f);
    expect(r.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.moyasar.com/v1/webhooks/c4bc247d-5288-4673-9b40-39c082ac7fbb/verify");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ code: "482913" });
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Basic " + btoa("sk_test_x:"));
    expect((await verifyWebhook("sk_test_x", "../payments", "482913", f)).ok).toBe(false);
    expect((await verifyWebhook("sk_test_x", "c4bc247d-5288-4673-9b40-39c082ac7fbb", "48291", f)).ok).toBe(false);
    expect(calls).toHaveLength(1);
  });
});

// Card refunds against Moyasar's one refunded total, as the database judges them (rentals 20261110235200): each pending
// refund's 'already' is the card refunds done on that Moyasar payment and those pending sent before it; a refund is done
// only once pay_refund_done recorded it so.
describe("refunds against Moyasar's one total", () => {
  const MID = "11111111-2222-4333-8444-555555555555";
  const env = { MOYASAR_SECRET_KEY: "sk_test_x", PAY_SERVER_KEY: "k".repeat(40) };
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  /** Moyasar holding `refunded` halalas refunded (and growing by a refund it is sent), the database recording each answer. */
  function stub(refunded: number, record: (b: Record<string, unknown>) => Response = (b) => json({ ok: true, status: b.p_ok ? "done" : "failed" })) {
    const told: Record<string, unknown>[] = [];
    let total = refunded;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/refund")) { total += Number(JSON.parse(String(init?.body)).amount); return json({ id: MID, status: "refunded", amount: 10000, currency: "SAR", refunded: total }); }
      if (u.startsWith("https://api.moyasar.com")) return json({ id: MID, status: "paid", amount: 10000, currency: "SAR", refunded: total });
      const b = JSON.parse(String(init?.body)) as Record<string, unknown>;
      told.push(b);
      return record(b);
    }));
    return told;
  }
  const rf = (id: string, amount: number, already: number, at: string): PendingRefund => ({ id, provider_id: MID, amount, already, created_at: at });
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("confirms two pending refunds that both went through, each once, from the refunds done", async () => {
    // 10 SAR done before; 20 and 30 pending (their 'already': 10, then 10 + 20); Moyasar shows 60
    const told = stub(6000);
    expect(await confirmRefunds([rf("b", 30, 30, "2026-11-10T10:01:00Z"), rf("a", 20, 10, "2026-11-10T10:00:00Z")], env)).toBe(2);
    expect(told.map((b) => [b.p_refund, b.p_ok, b.p_refunded_halalas])).toEqual([["a", true, 3000], ["b", true, 6000]]);
  });
  it("never confirms a second refund by the first one's money", async () => {
    const told = stub(3000); // only the first (20 SAR) reached Moyasar
    expect(await confirmRefunds([rf("a", 20, 10, "2026-11-10T10:00:00Z"), rf("b", 30, 30, "2026-11-10T10:01:00Z")], env)).toBe(1);
    expect(told.map((b) => [b.p_refund, b.p_ok])).toEqual([["a", true], ["b", false]]);
  });
  it("confirms a later refund that went through when an earlier one never left", async () => {
    const told = stub(4000); // 10 done, then only the 30 SAR one reached Moyasar
    expect(await confirmRefunds([rf("a", 50, 10, "2026-11-10T10:00:00Z"), rf("b", 30, 60, "2026-11-10T10:01:00Z")], env)).toBe(1);
    expect(told.map((b) => [b.p_refund, b.p_ok])).toEqual([["a", false], ["b", true]]);
  });
  it("never confirms an older refund that never left by a newer one's money", async () => {
    const told = stub(7000); // 50 SAR never reached Moyasar, then 70 SAR did
    expect(await confirmRefunds([rf("a", 50, 0, "2026-11-10T10:00:00Z"), rf("b", 70, 50, "2026-11-10T10:01:00Z")], env)).toBe(1);
    expect(told.map((b) => [b.p_refund, b.p_ok, b.p_refunded_halalas])).toEqual([["a", false, 0], ["b", true, 7000]]);
  });
  it("judges nothing while no set of the refunds adds up to Moyasar's total, and an hour on asks staff to check", async () => {
    const recent = new Date(Date.now() - 5 * 60000).toISOString();
    let told = stub(2500);
    expect(await confirmRefunds([rf("a", 20, 0, recent), rf("b", 30, 20, recent)], env)).toBe(0);
    expect(told).toEqual([]);
    told = stub(2500);
    expect(await confirmRefunds([rf("a", 20, 0, "2026-11-10T10:00:00Z"), rf("b", 30, 20, "2026-11-10T10:01:00Z")], env)).toBe(0);
    // both failed, and what Moyasar did give back is told as given back there
    expect(told.map((b) => [b.p_refund, b.p_ok, b.p_provider_id, b.p_refunded_halalas])).toEqual([["a", false, undefined, 0], ["b", false, undefined, 0], [undefined, undefined, MID, 2500]]);
  });
  it("hands a refund on a payment Moyasar does not know to the provider that holds it (Tabby; bug hunt 2026-11-18)", async () => {
    const told: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).startsWith("https://api.moyasar.com")) return json({ type: "not_found", message: "Object not found" }, 404);
      told.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return json({ ok: true, status: "failed" });
    }));
    const there = vi.fn(async () => true);
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 20 }, env, there)).toBe(true);
    expect(there).toHaveBeenCalledTimes(1);
    expect(told).toEqual([]); // nothing marked failed here
    // not held there either: failed, as before
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 20 }, env, async () => null)).toBe(false);
    expect(told.map((b) => [b.p_refund, b.p_ok])).toEqual([["r1", false]]);
    // the reconcile run: sent there again (one refund by its reference); one still unanswered an hour on is failed
    told.length = 0;
    const recent = new Date(Date.now() - 5 * 60000).toISOString();
    expect(await confirmRefunds([rf("a", 20, 0, recent), rf("b", 30, 0, recent)], env, async (x) => x.id === "a")).toBe(1);
    expect(told).toEqual([]);
    expect(await confirmRefunds([rf("a", 20, 0, "2026-11-10T10:00:00Z")], env, async () => false)).toBe(0);
    expect(told.map((b) => [b.p_refund, b.p_ok])).toEqual([["a", false]]);
    told.length = 0;
    expect(await confirmRefunds([rf("a", 20, 0, "2026-11-10T10:00:00Z")], env)).toBe(0); // no other provider: asked again
    expect(told).toEqual([]);
  });
  it("leaves a refund that failed pending when another refund of the same payment landed at that moment", async () => {
    // Moyasar's total is one number per payment: it grew by 20 between this refund's two readings, by the other one's money
    const told: Record<string, unknown>[] = [];
    let reads = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/refund")) return json({ type: "invalid_request_error", message: "refused" }, 400);
      if (u.startsWith("https://api.moyasar.com")) return json({ id: MID, status: "paid", amount: 10000, currency: "SAR", refunded: reads++ ? 2000 : 0 });
      told.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return json({ ok: true, status: "done" });
    }));
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 20 }, env)).toBe(false);
    expect(told).toEqual([]); // neither done nor failed: the reconcile run judges it by the amounts
  });
  it("says a refund done only when the database recorded it", async () => {
    stub(0);
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 20 }, env)).toBe(true);
    stub(0, () => json({ message: "boom" }, 500));
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 20 }, env)).toBe(false);
    stub(0, () => json({ ok: true, status: "failed" }));
    expect(await sendRefund({ id: "r1", provider_id: MID, amount: 20 }, env)).toBe(false);
  });
});

// Paid twice, the wrong amount, a place no longer held, a cancel right after paying: a payment made in the last two hours is
// voided whole (Moyasar: the money is back at once, no fee), and anything Moyasar will not void is refunded as before.
describe("a whole payment just made is voided, not refunded", () => {
  const MID = "11111111-2222-4333-8444-555555555555";
  const env = { MOYASAR_SECRET_KEY: "sk_test_x", PAY_SERVER_KEY: "k".repeat(40) };
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  /** Moyasar holding one 100 SAR payment; `onVoid` is what it does with a void: "voids" it, or answers this, or nothing
   *  (null: a timeout; "late": a timeout, though the void went through). */
  function moyasar(x: { status?: string; refunded?: number; created?: string; onVoid?: "voids" | "late" | Response | null }) {
    const pay = { id: MID, status: x.status ?? "paid", amount: 10000, currency: "SAR", refunded: x.refunded ?? 0, created_at: x.created ?? ago(5) };
    const sent: string[] = [], told: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (!u.startsWith("https://api.moyasar.com")) { told.push(JSON.parse(String(init?.body)) as Record<string, unknown>); return json({ ok: true, status: told.at(-1)!.p_ok ? "done" : "failed" }); }
      if (init?.method === "POST") sent.push(u.replace(/^.*\//, ""));
      if (u.endsWith("/void")) {
        if (x.onVoid === "voids" || x.onVoid === "late") pay.status = "voided";
        if (x.onVoid === null || x.onVoid === "late") throw new Error("The operation was aborted due to timeout");
        if (x.onVoid instanceof Response) return x.onVoid;
      }
      if (u.endsWith("/refund")) { pay.refunded += Number(JSON.parse(String(init?.body)).amount); pay.status = "refunded"; }
      return json(pay);
    }));
    return { sent, told: () => told.map((b) => [b.p_refund, b.p_ok, b.p_refunded_halalas]) };
  }
  const whole = { id: "r1", provider_id: MID, amount: 100 };
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("voids it and records the refund done with the payment's amount", async () => {
    const m = moyasar({ onVoid: "voids" });
    expect(await sendRefund(whole, env)).toBe(true);
    expect(m.sent).toEqual(["void"]);
    expect(m.told()).toEqual([["r1", true, 10000]]);
  });
  it("refunds as before what Moyasar will not void: refused, or its own error with the payment read again as still paid", async () => {
    for (const status of [400, 503]) {
      const m = moyasar({ onVoid: json({ type: "invalid_request", message: "not voidable" }, status) });
      expect(await sendRefund(whole, env)).toBe(true);
      expect(m.sent).toEqual(["void", "refund"]);
      expect(m.told()).toEqual([["r1", true, 10000]]);
    }
  });
  it("never asks to void a part, a payment over two hours old, captured apart, refunded in part, or with no time on it", async () => {
    const part = moyasar({ onVoid: "voids" });
    expect(await sendRefund({ ...whole, amount: 40 }, env)).toBe(true);
    expect(part.sent).toEqual(["refund"]);
    for (const x of [{ created: ago(121) }, { status: "captured" }, { created: "" }]) {
      const m = moyasar({ ...x, onVoid: "voids" });
      expect(await sendRefund(whole, env)).toBe(true);
      expect(m.sent).toEqual(["refund"]);
    }
    const p = { id: MID, status: "paid", amount: 10000, currency: "SAR", created_at: ago(5) };
    expect(voidable(p)).toBe(true);
    expect(voidable({ ...p, refunded: 2000 })).toBe(false);
    expect(voidable({ ...p, created_at: ago(119) })).toBe(true);
    expect(voidable({ ...p, created_at: undefined })).toBe(false);
  });
  it("sends no refund beside a void without an answer: done when it is read as voided, else left for the reconcile run", async () => {
    const late = moyasar({ onVoid: "late" });
    expect(await sendRefund(whole, env)).toBe(true);
    expect([late.sent, late.told()]).toEqual([["void"], [["r1", true, 10000]]]);
    const lost = moyasar({ onVoid: null });
    expect(await sendRefund(whole, env)).toBe(false);
    expect([lost.sent, lost.told()]).toEqual([["void"], []]);
    // answered, but not as voided: not known either
    const odd = moyasar({ onVoid: json({ id: MID, status: "paid", amount: 10000, currency: "SAR" }) });
    expect(await sendRefund(whole, env)).toBe(false);
    expect([odd.sent, odd.told()]).toEqual([["void"], []]);
  });
  it("refunds from the reconcile run a payment whose void was lost and did not happen, and fails it only when Moyasar refuses", async () => {
    const m = moyasar({ onVoid: null });
    expect(await sendRefund(whole, env)).toBe(false);
    // the run, minutes later (the database's list carries no created_at)
    expect(await confirmRefunds([{ ...whole, already: 0 }], env)).toBe(1);
    expect([m.sent, m.told()]).toEqual([["void", "refund"], [["r1", true, 10000]]]); // never a second void
    // the void landed between the two: nothing is sent, and it is confirmed
    const late = moyasar({ status: "voided" });
    expect(await confirmRefunds([{ ...whole, already: 0 }], env)).toBe(1);
    expect(late.sent).toEqual([]);
  });
  it("leaves that refund for the next run when it is not known how it ended, and sends none beside money already given back", async () => {
    /** Moyasar's answers to each reading of the payment, and to the refund. */
    const stub = (reads: (Record<string, unknown> | null)[], refund: Response | null) => {
      const sent: string[] = [], told: unknown[][] = [];
      let n = 0;
      vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        if (!u.startsWith("https://api.moyasar.com")) { const b = JSON.parse(String(init?.body)) as Record<string, unknown>; told.push([b.p_refund, b.p_ok]); return json({ ok: true, status: b.p_ok ? "done" : "failed" }); }
        if (init?.method === "POST") { sent.push(u.replace(/^.*\//, "")); if (!refund) throw new Error("timeout"); return refund; }
        const r = reads[Math.min(n++, reads.length - 1)];
        return r ? json({ id: MID, status: "paid", amount: 10000, currency: "SAR", refunded: 0, created_at: ago(5), ...r }) : json({}, 503);
      }));
      return { sent, told };
    };
    const run = (list: PendingRefund[] = [{ ...whole, already: 0 }]) => confirmRefunds(list, env);
    const refused = () => json({ message: "refused" }, 400);
    let s = stub([{}], null); // no answer to the refund
    expect(await run()).toBe(0);
    expect(s).toEqual({ sent: ["refund"], told: [] });
    s = stub([{}, {}, { status: "voided" }], refused()); // the void went through at that very moment: the refund is refused
    expect(await run()).toBe(0);
    expect(s).toEqual({ sent: ["refund"], told: [] });
    s = stub([{}, null], refused()); // the payment could not be read again
    expect(await run()).toBe(0);
    expect(s).toEqual({ sent: [], told: [] });
    s = stub([{}, { status: "refunded", refunded: 10000 }], refused()); // given back between the two readings
    expect(await run()).toBe(0);
    expect(s).toEqual({ sent: [], told: [] });
    s = stub([{}], refused()); // refused, and still paid: staff look at it
    expect(await run()).toBe(0);
    expect(s).toEqual({ sent: ["refund"], told: [["r1", false]] });
    // a part of the payment, two refunds, or one Moyasar holds apart: never sent again, as before
    for (const list of [[{ ...whole, amount: 40, already: 0 }], [{ ...whole, amount: 60, already: 0 }, { id: "r2", provider_id: MID, amount: 40, already: 60 }]]) {
      s = stub([{}], json({}));
      expect(await run(list)).toBe(0);
      expect(s.sent).toEqual([]);
      expect(s.told).toEqual(list.map((r) => [r.id, false]));
    }
    s = stub([{ status: "captured" }], json({}));
    expect(await run()).toBe(0);
    expect(s).toEqual({ sent: [], told: [["r1", false]] });
  });
  it("reads a voided payment as given back whole: a retry sends nothing more, and the reconcile run confirms it", async () => {
    expect(givenBack({ id: MID, status: "voided", amount: 10000, currency: "SAR", refunded: 0 })).toBe(10000);
    expect(givenBack({ id: MID, status: "refunded", amount: 10000, currency: "SAR", refunded: 3000 })).toBe(3000);
    const again = moyasar({ status: "voided" });
    expect(await sendRefund(whole, env)).toBe(true);
    expect([again.sent, again.told()]).toEqual([[], [["r1", true, 10000]]]);
    const run = moyasar({ status: "voided" });
    expect(await confirmRefunds([{ ...whole, already: 0, created_at: ago(5) }], env)).toBe(1);
    expect([run.sent, run.told()]).toEqual([[], [["r1", true, 10000]]]);
  });
});

describe("a settle whose outcome is not known (the return routes, Tabby's webhook)", () => {
  it("is one that was not tried, or could not reach the gateway or the database: never a payment that was refused", () => {
    expect(unsettled(null)).toBe(true);
    for (const error of ["gateway", "generic", "config"]) expect(unsettled({ ok: false, status: "unknown", error }), error).toBe(true);
    for (const error of ["not_paid", "rejected", "expired", "closed", "amount", "metadata", "not_found"]) expect(unsettled({ ok: false, status: "initiated", error }), error).toBe(false);
    expect(unsettled({ ok: true, status: "paid" })).toBe(false);
  });
  // PostgREST and the gateway say an outage in a sentence: its first letter read as a refusal the database named (review of
  // 2026-12-25), so a payment already taken was told as one that did not go through
  const OUTAGES = [
    "Could not query the database for the schema cache. Retrying.", "Timed out acquiring connection from connection pool.", "Database connection error. Retrying the connection.",
    "Could not find the function public.pay_settle(p_key, p_pay) in the schema cache", "An invalid response was received from the upstream server", "JWT expired", "API rate limit exceeded",
    "canceling statement due to statement timeout", "",
  ];
  it("reads a refusal only from a code the database names, never from a sentence", () => {
    for (const message of OUTAGES) expect(refusal({ message }), message).toBe("");
    expect(refusal({ message: "NOT_FOUND" })).toBe("NOT_FOUND");
    expect(refusal({ message: "PAY_TOO_SMALL" })).toBe("PAY_TOO_SMALL");
    expect(refusal({ message: "STORE_STOCK: 00000000-0000-4000-8000-0000000000a1" })).toBe("STORE_STOCK");
    expect(refusal({ message: "LOCKER_TAKEN: 7" })).toBe("LOCKER_TAKEN");
  });
  it("is one the database could not record for an outage, and never one it refused by name", async () => {
    const env = { MOYASAR_SECRET_KEY: "sk_test_x", PAY_SERVER_KEY: "k".repeat(40) }, PAY = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const taken = { id: "760878ec-d1d3-5f72-9056-191683f55872", status: "paid", amount: 7500, currency: "SAR", metadata: { pay_id: PAY } };
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const says = (status: number, message: string) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message }), { status })));
    try {
      for (const [i, message] of OUTAGES.entries()) {
        says(i % 2 ? 504 : 503, message);
        const s = await settle(PAY, taken, "return", env);
        expect(s, message).toEqual({ ok: false, status: "unknown", error: "generic" });
        expect(unsettled(s), message).toBe(true);
      }
      // NOT_FOUND is raised with errcode P0002, which PostgREST answers 500: named, so final
      says(500, "NOT_FOUND");
      const named = await settle(PAY, taken, "return", env);
      expect(named.error).toBe("NOT_FOUND");
      expect(unsettled(named)).toBe(false);
    } finally { vi.unstubAllEnvs(); vi.unstubAllGlobals(); }
  });
});

// One list says which rides are never paid online, for the booking's review and the ticket's Pay now alike (full review
// 2026-12-24: the ticket had a shorter list of its own and offered Pay now on a transport seat awaiting its transfer).
describe("the rides never paid online", () => {
  it("names the kinds the review never takes a payment for, and the review reads the same list", () => {
    type S = Parameters<typeof payableOnline>[0];
    for (const kind of ["vlap", "arena", "petromin", "paint", "wed", "ktbus", "fri", "t100r", "alula"]) {
      expect(NOT_PAID_ONLINE).toContain(kind);
      expect(payableOnline({ kind, free: false } as S)).toBe(false);
    }
    expect(NOT_PAID_ONLINE).not.toContain("jcc");
    expect(payableOnline({ kind: "jcc", free: false })).toBe(true);
    expect(payableOnline({ kind: "jcc", free: true })).toBe(false);
  });
});
