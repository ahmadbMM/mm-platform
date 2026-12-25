import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement, type ReactNode } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { TxProvider } from "@/i18n/TxProvider";
import { storeOf, type Store } from "../store";
import { cartLines } from "../cart";
import { paySettings } from "../pay/settings";
import { payError } from "../pay/http";
import { EMPTY_ADDRESS, refusalPlace } from "../store-form";
import { DEFAULT_SLOTS, slotDays } from "../store-settings";
import {
  buyLinesOf, checkoutMoney, checkoutProblems, dateLabel, dayLabel, digitalOnly, districtOutcome, fieldCheck, firstOpen, giftCodeOf, giftCodeOk,
  goesWithCart, hasBike, hasGiftCard, nextStep, onlyChoice, promoCodeOf, stepOfField, stepState, stepsFor, tabbyQuarter, takeOf, timeLabel, type CheckoutState,
} from "../store-checkout";

// The cart, checkout and payment page's rules (store build 2026-11-15, chain w4): checkout's steps (O12-C), the checks a
// field gets as it is left (F77), what the order costs with a starter set, a code, a gift card and the wallet (F31,
// F67, F57, F72), the scheduled day (F78), the district switch (F79), what goes with a bike (F66), buy now's lines (F35),
// the address lookup (F76) and Tabby (F84). The database decides everything again; these keep the pages saying the same.
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const product = (id: string, slug: string, x: Record<string, unknown> = {}) => ({
  id, slug, category: "accessories", brand: null, name_en: slug.toUpperCase(), name_ar: null, tagline_en: null, tagline_ar: null, description_en: null, description_ar: null,
  specs: [], images: [], price: 100, compare_at: null, ship_ksa: true, sort: 0, created_at: "2026-11-01T00:00:00Z", ...x,
});
const variant = (n: number, pid: string, x: Record<string, unknown> = {}) => ({ id: U(100 + n), product_id: pid, size: null, color_en: null, color_ar: null, color_hex: null, price: null, stock: 5, sort: n, ...x });
const BIKE = U(1), HELMET = U(2), LIGHTS = U(3), CARD = U(4), GLOVES = U(5), BOTTLE = U(6);
const STORE: Store = storeOf(
  [
    product(BIKE, "da54", { category: "bikes", price: 8000, ship_ksa: false, sort: 1, goes_with: [HELMET, LIGHTS, GLOVES, CARD, BOTTLE], bundle: { items: [HELMET], price: 8300 } }),
    product(HELMET, "helmet", { price: 450, sort: 2 }),
    product(LIGHTS, "lights", { price: 120, sort: 3 }),
    product(CARD, "gift-card", { category: "gift", kind: "gift_card", sort: 4 }),
    product(GLOVES, "gloves", { price: 90, sort: 5 }),
    product(BOTTLE, "bottle", { price: 40, sort: 6 }),
  ],
  [
    variant(1, BIKE, { size: "M", stock: 2 }), variant(2, BIKE, { size: "L", stock: 1 }),
    variant(3, HELMET, { stock: 3 }), variant(4, LIGHTS, { stock: 0 }),
    variant(5, CARD, { size: "100", price: 100, stock: 999 }), variant(6, CARD, { size: "500", price: 500, stock: 999 }),
    variant(7, GLOVES, { size: "S", stock: 2 }), variant(8, GLOVES, { size: "M", stock: 2 }), variant(9, BOTTLE, { stock: 4 }),
  ],
);
const ID = (n: number) => U(100 + n);
const settings = paySettings({
  "pay.enabled": true,
  "store.delivery": { pickup: { on: true, days: "1" }, jeddah: { on: true, fee: 30, days: "1-2" }, ksa: { on: true, fee: 45, days: "3-5" }, freeOver: 1000 },
});
const lines = (items: [number, number][]) => cartLines(items.map(([n, qty]) => ({ variant: ID(n), qty })), STORE);
const contact = { name: "Sami Rider", phone: "0501112233", email: "" };
const at = (x: Partial<CheckoutState> = {}): CheckoutState => ({
  way: "pickup", contact, address: { ...EMPTY_ADDRESS }, slot: null, slots: null, today: "2026-11-15", districts: null, ...x,
});

describe("checkout's steps (O12-C)", () => {
  it("leave out the delivery step for gift cards alone; the address is filled in the delivery step (round 2, ST08-A)", () => {
    expect(stepsFor("digital")).toEqual(["contact", "review"]);
    expect(stepsFor("pickup")).toEqual(["contact", "delivery", "review"]);
    expect(stepsFor("jeddah")).toEqual(["contact", "delivery", "review"]);
    expect(digitalOnly(lines([[5, 1], [6, 2]]))).toBe(true);
    expect(digitalOnly(lines([[5, 1], [3, 1]]))).toBe(false);
    expect(hasGiftCard(lines([[5, 1], [3, 1]]))).toBe(true);
    expect(hasBike(lines([[1, 1]]))).toBe(true);
  });
  it("open on the first step with something to fix, and Continue goes to the next one not yet done", () => {
    const empty = at({ contact: { name: "", phone: "", email: "" }, way: "jeddah" });
    const p = checkoutProblems(empty);
    expect(p.slice(0, 2)).toEqual(["name", "phone"]);
    expect(firstOpen(stepsFor("jeddah"), p)).toBe("contact");
    const signedIn = checkoutProblems(at({ way: "jeddah" }));
    expect(firstOpen(stepsFor("jeddah"), signedIn)).toBe("delivery"); // nothing to fix in contact; the address is the delivery step's
    expect(firstOpen(stepsFor("pickup"), checkoutProblems(at()))).toBe("review");
    const steps = stepsFor("jeddah");
    expect(nextStep(steps, "contact", ["contact"], signedIn)).toBe("delivery");
    // editing the contact again, with delivery seen: back to it, its address still needs fixing
    expect(nextStep(steps, "contact", ["contact", "delivery"], signedIn)).toBe("delivery");
    expect(nextStep(steps, "delivery", ["contact", "delivery"], [])).toBe("review");
    // contact left with a mistake through Edit: it is not drawn done, and Continue on a later step goes back to it
    const noName = checkoutProblems(at({ way: "jeddah", contact: { ...contact, name: "" }, address: { ...EMPTY_ADDRESS, district: "Al Rawdah", street: "Main St" } }));
    expect(stepState("contact", "delivery", ["contact"], noName)).toBe("todo");
    expect(stepState("contact", "delivery", ["contact"], [])).toBe("done");
    expect(stepState("delivery", "delivery", [], noName)).toBe("open");
    expect(stepState("address", "delivery", [], [])).toBe("todo");
    expect(nextStep(steps, "delivery", ["contact", "delivery"], noName)).toBe("contact");
    expect(stepOfField("slot")).toBe("delivery");
    expect(stepOfField("district_unserved")).toBe("delivery");
    expect(stepOfField("giftCard")).toBe("review");
  });
  it("need a scheduled day and time for Jeddah while staff schedule them (F78), listed with the delivery step", () => {
    const slots = { ...DEFAULT_SLOTS, on: true };
    const day = slotDays(slots, "2026-11-15")[0];
    const a = { ...EMPTY_ADDRESS, district: "Al Rawdah", street: "Prince Sultan" };
    expect(checkoutProblems(at({ way: "jeddah", slots, address: a }))).toEqual(["slot"]);
    expect(checkoutProblems(at({ way: "jeddah", slots, address: a, slot: { day, time: "pm" } }))).toEqual([]);
    expect(checkoutProblems(at({ way: "jeddah", slots, address: a, slot: { day, time: "night" } }))).toEqual(["slot"]);
    expect(checkoutProblems(at({ way: "ksa", slots, address: { ...a, city: "Riyadh", short: "RCMA7933" } }))).toEqual([]); // the courier is not scheduled
    expect(checkoutProblems(at({ way: "jeddah", slots, contact: { ...contact, name: "" }, address: { ...EMPTY_ADDRESS } }))).toEqual(["name", "slot", "district", "street"]);
  });
  it("switch a Jeddah district the shop does not serve to collecting it (F79), or refuse it without pickup", () => {
    const list = [{ en: "Al Rawdah", ar: "الروضة" }, { en: "Al Shati", ar: null }];
    const a = (district: string) => ({ ...EMPTY_ADDRESS, district, street: "Main St" });
    expect(checkoutProblems(at({ way: "jeddah", districts: list, address: a("  al rawdah ") }))).toEqual([]);
    expect(checkoutProblems(at({ way: "jeddah", districts: list, address: a("الروضة") }))).toEqual([]);
    expect(checkoutProblems(at({ way: "jeddah", districts: list, address: a("Obhur") }))).toEqual(["district_unserved"]);
    expect(districtOutcome(list, "jeddah", "Obhur", true)).toBe("switch");
    expect(districtOutcome(list, "jeddah", "Obhur", false)).toBe("refuse");
    expect(districtOutcome(list, "ksa", "Obhur", true)).toBe("ok");
    expect(districtOutcome(null, "jeddah", "Obhur", true)).toBe("ok");
  });
});

describe("the checks as a field is left (F77)", () => {
  it("say what is wrong with a mobile number", () => {
    expect(fieldCheck("phone", "050 111 2233", "pickup")).toBeNull();
    expect(fieldCheck("phone", "٠٥٠١١١٢٢٣٣", "pickup")).toBeNull();
    expect(fieldCheck("phone", "", "pickup")).toEqual({ code: "phone" });
    expect(fieldCheck("phone", "05abc", "pickup")).toEqual({ code: "phone_chars" });
    expect(fieldCheck("phone", "0401112233", "pickup")).toEqual({ code: "phone_start" });
    expect(fieldCheck("phone", "401112233", "pickup")).toEqual({ code: "phone_start" });
    expect(fieldCheck("phone", "050111223", "pickup")).toEqual({ code: "phone_len", n: 9 });
    expect(fieldCheck("phone", "+96650111", "pickup")).toEqual({ code: "phone" });
  });
  it("say what is wrong with an email, which may be left empty", () => {
    expect(fieldCheck("email", "", "pickup")).toBeNull();
    expect(fieldCheck("email", "sami@example.com", "pickup")).toBeNull();
    expect(fieldCheck("email", "sami example.com", "pickup")).toEqual({ code: "email_space" });
    expect(fieldCheck("email", "sami.example.com", "pickup")).toEqual({ code: "email_at" });
    expect(fieldCheck("email", "sami@example", "pickup")).toEqual({ code: "email_domain" });
    expect(fieldCheck("email", "@example.com", "pickup")).toEqual({ code: "email" });
  });
  it("count the numbers of a postal code and an additional number, and read the short address's two halves", () => {
    expect(fieldCheck("postal", "", "jeddah")).toBeNull();
    expect(fieldCheck("postal", "234", "jeddah")).toEqual({ code: "postal_len", n: 3 });
    expect(fieldCheck("extra", "73831", "jeddah")).toEqual({ code: "extra_len", n: 5 });
    expect(fieldCheck("short", "", "jeddah")).toBeNull();
    expect(fieldCheck("short", "", "ksa")).toEqual({ code: "short" });
    expect(fieldCheck("short", "RCMA7933", "ksa")).toBeNull();
    expect(fieldCheck("short", "RCM7933", "ksa")).toEqual({ code: "short_letters" });
    expect(fieldCheck("short", "RCMA793", "ksa")).toEqual({ code: "short_digits" });
    expect(fieldCheck("district", "", "jeddah")).toEqual({ code: "district" });
    expect(fieldCheck("district", "", "pickup")).toBeNull();
    expect(fieldCheck("city", "", "jeddah")).toBeNull();
    expect(fieldCheck("city", "", "ksa")).toEqual({ code: "city" });
    expect(fieldCheck("name", " S ", "pickup")).toEqual({ code: "name" });
  });
});

describe("what the order costs", () => {
  it("takes a starter set's saving and a code only beside the licence, the fee on what is left (F31, F67)", () => {
    const l = lines([[1, 1], [3, 1]]); // the bike and its set's helmet: 8450, the set 8300
    const no = checkoutMoney({ lines: l, settings, way: "jeddah", licence: null, code: 500 });
    expect([no.subtotal, no.setOff, no.codeOff, no.fee, no.total]).toEqual([8450, 0, 0, 0, 8450]);
    const yes = checkoutMoney({ lines: l, settings, way: "jeddah", licence: "LIC-1", code: 500 });
    expect([yes.setOff, yes.codeOff, yes.discount, yes.total]).toEqual([150, 500, 650, 7800]);
    // under the free-delivery line once the discounts are taken
    const small = checkoutMoney({ lines: lines([[3, 2]]), settings, way: "jeddah", licence: "LIC-1", code: 50 });
    expect([small.subtotal, small.fee, small.total]).toEqual([900, 30, 880]);
    expect(checkoutMoney({ lines: lines([[3, 2]]), settings, way: "ksa", licence: "LIC-1", code: 9999 }).codeOff).toBe(900);
    expect(checkoutMoney({ lines: lines([[5, 1]]), settings, way: "digital", licence: null }).fee).toBe(0);
  });
  it("lets a gift card pay first and the wallet the rest, never leaving the card less than 1 SAR (F57, F72)", () => {
    expect(takeOf(100, 450)).toBe(100);
    expect(takeOf(449.5, 450)).toBe(449);
    expect(takeOf(900, 450)).toBe(450);
    expect(takeOf(null, 450)).toBe(0);
    const m = checkoutMoney({ lines: lines([[3, 1]]), settings, way: "pickup", licence: null, gift: 200, wallet: 1000 });
    expect([m.total, m.gift, m.wallet, m.due]).toEqual([450, 200, 250, 0]);
    const m2 = checkoutMoney({ lines: lines([[3, 1]]), settings, way: "pickup", licence: null, gift: 449.5, wallet: 0 });
    expect([m2.gift, m2.due]).toEqual([449, 1]);
  });
});

describe("the cart", () => {
  it("offers two products that go with the bike, in stock and not in the cart, never a gift card (F66)", () => {
    const l = lines([[1, 1], [9, 1]]);
    expect(goesWithCart(STORE.products, l).map((p) => p.slug)).toEqual(["helmet", "gloves"]); // lights sold out, the bottle in the cart
    expect(goesWithCart(STORE.products, lines([[3, 1]]))).toEqual([]); // no bike
    expect(goesWithCart(STORE.products, lines([[1, 1], [3, 1]])).map((p) => p.slug)).toEqual(["gloves", "bottle"]);
    // the helmet just added from the row stays in it, saying Added
    expect(goesWithCart(STORE.products, lines([[1, 1], [3, 1]]), 2, [HELMET]).map((p) => p.slug)).toEqual(["helmet", "gloves"]);
    const P = (slug: string) => STORE.products.find((p) => p.slug === slug)!;
    expect(onlyChoice(P("helmet"))?.id).toBe(ID(3));
    expect(onlyChoice(P("gloves"))).toBeNull(); // two sizes: chosen on its page
    expect(onlyChoice(P("lights"))).toBeNull(); // sold out
  });
  it("reads buy now's line with its extras, each once (F35)", () => {
    expect(buyLinesOf({ buy: ID(1).toUpperCase(), qty: "2", with: `${ID(3)},${ID(3)},${ID(1)},junk,${ID(9)}` }))
      .toEqual([{ variant: ID(1), qty: 2 }, { variant: ID(3), qty: 1 }, { variant: ID(9), qty: 1 }]);
    expect(buyLinesOf(new URLSearchParams(`buy=${ID(1)}&qty=40`))).toEqual([{ variant: ID(1), qty: 1 }]);
    expect(buyLinesOf({ buy: "nope" })).toEqual([]);
  });
  it("writes codes the way the database keeps them", () => {
    expect(giftCodeOf("gc abcd efgh jkmn")).toBe("GC-ABCD-EFGH-JKMN");
    expect(giftCodeOf("ABCDEFGHJKMN")).toBe("GC-ABCD-EFGH-JKMN");
    // a code whose own 12 start with GC, typed with or without its prefix (bug hunt 2026-11-18)
    expect(giftCodeOf("GCK7ABCD2345")).toBe("GC-GCK7-ABCD-2345");
    expect(giftCodeOf("GCK7-ABCD-2345")).toBe("GC-GCK7-ABCD-2345");
    expect(giftCodeOf("GC-GCK7-ABCD-2345")).toBe("GC-GCK7-ABCD-2345");
    expect(giftCodeOk("GC-ABCD-EFGH-JKMN")).toBe(true);
    expect(giftCodeOk("GC-ABCD-EFGH-JKM0")).toBe(false); // no 0, O, 1 or I in a code
    expect(promoCodeOf(" ride 10 ")).toBe("RIDE10");
    expect(tabbyQuarter(1001)).toBe(254.01); // Saudi Arabia's four carry Tabby's 1.5% (lib/store-pdp.ts tabbyPart)
  });
});

describe("dates and times in the page's language", () => {
  it("write a delivery day, a slot's hours and an expiry date with Latin digits in Arabic too", () => {
    expect(dayLabel("2026-11-21", "en-GB")).toBe("Sat 21 Nov");
    expect(timeLabel({ id: "am", from: "09:00", to: "13:00" }, "en-GB")).toMatch(/^0?9:00 – 13:00$/);
    const ar = timeLabel({ id: "pm", from: "16:00", to: "21:00" }, "ar-SA-u-nu-latn-ca-gregory");
    expect(ar).toMatch(/4:00.*9:00/);
    expect(ar).not.toMatch(/[٠-٩]/);
    expect(dateLabel("2027-11-15T09:00:00Z", "en-GB")).toBe("15 Nov 2027");
    expect(dateLabel("nonsense", "en-GB")).toBe("");
  });
});

describe("the server's calls (gift cards, the address lookup, Tabby)", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const db = (answers: Record<string, unknown>, others: (url: string, init?: RequestInit) => Response | null = () => null) => {
    const calls: { url: string; body: Record<string, unknown>; headers: Record<string, string> }[] = [];
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); vi.stubEnv("PAY_SERVER_KEY", "k".repeat(40));
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : {}, headers: (init?.headers ?? {}) as Record<string, string> });
      const other = others(url, init);
      if (other) return other;
      const fn = url.replace(/^.*\/rpc\//, "");
      const a = answers[fn];
      return a instanceof Response ? a : new Response(JSON.stringify(a ?? null), { status: 200 });
    }));
    return calls;
  };

  it("say until when a gift card holds its balance, and an expired one as such", async () => {
    const api = await import("../store-api");
    db({ store_gift_card_check: { code: "GC-ABCD-EFGH-JKMN", balance: "120.50", expires_at: "2027-11-15T09:00:00+03:00" } });
    expect(await api.giftCardCheck("gc-abcd-efgh-jkmn")).toEqual({ ok: true, data: { code: "GC-ABCD-EFGH-JKMN", balance: 120.5, expires_at: "2027-11-15T09:00:00+03:00" } });
    db({ store_gift_card_check: new Response(JSON.stringify({ message: "STORE_GIFT_EXPIRED" }), { status: 400 }) });
    expect(await api.giftCardCheck("GC-ABCD-EFGH-JKMN")).toEqual({ ok: false, error: "gift_expired", status: 409 });
    expect(payError({ status: 400, message: "STORE_GIFT_EXPIRED: 2027-01-01" })).toEqual({ error: "gift_expired", status: 409 });
    expect(refusalPlace("gift_expired")).toEqual({ field: "giftCard" });
  });

  it("meter a code's and a gift card's checks per shopper, by the address Cloudflare saw (db addition 7)", async () => {
    const api = await import("../store-api");
    vi.stubEnv("MM_SITE_KEY", "site-key");
    const calls = db({ store_promo_check: { code: "RIDE10", kind: "percent", value: 10, discount: 45, eligible: 450 }, store_gift_card_check: { code: "GC-ABCD-EFGH-JKMN", balance: 50, expires_at: null } });
    const req = new Request("https://staging.micromobility.sa/api/store/promo", { headers: { "cf-connecting-ip": "203.0.113.7" } });
    await api.promoCheck("RIDE10", [{ variant: ID(3), qty: 1 }], req);
    await api.giftCardCheck("GC-ABCD-EFGH-JKMN", req);
    for (const c of calls) expect(new Headers(c.headers).get("x-mm-visitor-ip")).toBe("203.0.113.7");
  });

  it("ask the national address service with its key, and read its answer (F76)", async () => {
    const api = await import("../store-api");
    const env = { NATIONAL_ADDRESS_KEY: "na-key" };
    const answer = { success: true, Addresses: [{ BuildingNumber: "2979", Street: "Prince Sultan Rd", District: "Al Rawdah", City: "Jeddah", PostCode: "23435", AdditionalNumber: "7383" }] };
    const calls = db({}, (url) => (url.startsWith(api.NATIONAL_ADDRESS_URL) ? new Response(JSON.stringify(answer), { status: 200 }) : null));
    expect(await api.addressLookup("RCMA7933", true, env, "ar")).toEqual({ ok: true, data: { city: "Jeddah", district: "Al Rawdah", street: "Prince Sultan Rd", building: "2979", postal: "23435", extra: "7383" } });
    expect(calls[0].url).toContain("shortaddress=RCMA7933");
    expect(calls[0].url).toContain("language=A");
    expect(calls[0].headers.api_key).toBe("na-key");
    db({}, () => new Response(JSON.stringify({ success: true, Addresses: [] }), { status: 200 }));
    expect(await api.addressLookup("RCMA7933", true, env)).toEqual({ ok: false, error: "not_found", status: 404 });
    expect(await api.addressLookup("RCMA7933", false, env)).toEqual({ ok: false, error: "lookup_off", status: 503 });
    expect(await api.addressLookup("RCMA79", true, env)).toEqual({ ok: false, error: "invalid", status: 400 });
    expect(api.nationalAddressOf({ addresses: [{ district: "Obhur", street: "Corniche", postCode: 2345 }] })).toEqual({ city: "", district: "Obhur", street: "Corniche", building: "", postal: "", extra: "" });
  });

  const TB = { TABBY_SECRET_KEY: "sk_test_x", TABBY_PUBLIC_KEY: "pk_test_x", TABBY_MERCHANT_CODE: "MM", TABBY_WEBHOOK_SECRET: "whsec-token" };
  const PAY = U(77), TID = "11111111-2222-4333-8444-555555555555";
  const view = {
    id: PAY, kind: "order", ref: U(9), amount: 400, currency: "SAR", description: "Order MM-1042", status: "initiated", hold: true, expires_at: "", paid_at: null,
    method: null, brand: null, last4: null, message: null, refunded: 0, receipt_no: null, created_at: "2026-11-15T08:00:00Z", order_no: 1042, order_key: "a".repeat(32),
    delivery_fee: 30, wallet_paid: 100, gift_paid: 0, total: 500, items: [{ name: "Helmet", variant: null, qty: 1, unit_price: 470, image: "/media/store/h/1.webp" }],
    buyer: { name: "Sami Rider", phone: "966501112233", email: "sami@example.com" }, ship: { city: "Jeddah", district: "Al Rawdah", street: "Main St", postal: "23435" },
  };

  const rejected = (reason?: string) => new Response(JSON.stringify({ status: "rejected", configuration: { available_products: {}, products: { installments: { rejection_reason: reason } } } }), { status: 200 });

  it("open Tabby's checkout for an order still to pay, with the buyer and the part the card would pay (F84)", async () => {
    const api = await import("../store-api");
    // Saudi merchants' own host, and the secret key: a call this server makes (Tabby's Base URLs and its testing checklist)
    const session = { id: "s1", status: "created", payment: { id: TID, status: "CREATED" }, configuration: { available_products: { installments: [{ web_url: "https://checkout.tabby.sa/x" }] } } };
    const calls = db({ pay_view: view, pay_attach: { ok: true, status: "initiated" } }, (url) => (url === "https://api.tabby.sa/api/v2/checkout"
      ? new Response(JSON.stringify(session), { status: 200 }) : null));
    expect(await api.tabbySession(PAY, true, TB, { origin: "https://staging.micromobility.sa", lang: "ar", showroom: "Thu Al-Nurayn St" })).toEqual({ ok: true, data: { url: "https://checkout.tabby.sa/x" } });
    // Tabby's id for the payment is kept against ours before the shopper leaves, for the reconcile run
    expect(calls.find((c) => c.url.endsWith("/pay_attach"))?.body).toEqual({ p_key: "k".repeat(40), p_pay: PAY, p_provider_id: TID, p_status: "created", p_amount_halalas: 40000, p_method: "tabby" });
    const s = calls.find((c) => c.url.endsWith("/checkout"))!;
    expect(s.headers.authorization).toBe("Bearer sk_test_x");
    const pay = s.body.payment as Record<string, Record<string, unknown>>;
    expect(pay.amount).toBe("400.00");
    expect(pay.buyer).toMatchObject({ name: "Sami Rider", phone: "+966501112233" });
    // the VAT in the order's total (500 x 15 / 115), as its invoice says it, not 0.00
    expect(pay.order).toMatchObject({ reference_id: PAY, shipping_amount: "30.00", discount_amount: "100.00", tax_amount: "65.22" });
    expect(s.body).toMatchObject({ lang: "ar", merchant_code: "MM", merchant_urls: { success: `https://staging.micromobility.sa/api/pay/tabby/return?pay=${PAY}` } });
    // refused at this point: why, for the tile to say; a reason Tabby does not list is its general one
    db({ pay_view: view }, (url) => (url.endsWith("/checkout") ? rejected("order_amount_too_high") : null));
    expect(await api.tabbySession(PAY, true, TB)).toEqual({ ok: false, error: "tabby_rejected", status: 409, reason: "order_amount_too_high" });
    db({ pay_view: view }, (url) => (url.endsWith("/checkout") ? rejected("something_new") : null));
    expect(await api.tabbySession(PAY, true, TB)).toEqual({ ok: false, error: "tabby_rejected", status: 409, reason: "not_available" });
    // an id that cannot be kept (or that Tabby did not give) never keeps the shopper from paying
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    db({ pay_view: view, pay_attach: new Response(JSON.stringify({ message: "boom" }), { status: 500 }) }, (url) => (url.endsWith("/checkout") ? new Response(JSON.stringify(session), { status: 200 }) : null));
    expect((await api.tabbySession(PAY, true, TB)).ok).toBe(true);
    expect(said).toHaveBeenCalledWith("tabby checkout: the payment id for MM-1042 was not kept");
    said.mockRestore();
    db({ pay_view: { ...view, status: "paid" } });
    expect(await api.tabbySession(PAY, true, TB)).toEqual({ ok: false, error: "not_open", status: 409 });
    expect(await api.tabbySession(PAY, true, { TABBY_SECRET_KEY: "s" })).toEqual({ ok: false, error: "tabby_off", status: 503 });
    // without the webhook's secret Tabby is not offered: a shopper who approved and never came back would never be settled
    expect(await api.tabbySession(PAY, true, { ...TB, TABBY_WEBHOOK_SECRET: "" })).toEqual({ ok: false, error: "tabby_off", status: 503 });
    // an order without an email is not sent to Tabby (its checkout needs one), and never reaches it
    const none = db({ pay_view: { ...view, buyer: { ...view.buyer, email: null } } });
    expect(await api.tabbySession(PAY, true, TB)).toEqual({ ok: false, error: "tabby_off", status: 503 });
    expect(none.some((c) => c.url.endsWith("/checkout"))).toBe(false);
    // a call Tabby would not take is not the shopper being refused: a wrong key reads as off, a bad body as an error
    db({ pay_view: view }, (url) => (url.endsWith("/checkout") ? new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 }) : null));
    expect(await api.tabbySession(PAY, true, TB)).toEqual({ ok: false, error: "tabby_off", status: 503 });
    db({ pay_view: view }, (url) => (url.endsWith("/checkout") ? new Response(JSON.stringify({ error: "bad request" }), { status: 400 }) : null));
    expect(await api.tabbySession(PAY, true, TB)).toEqual({ ok: false, error: "generic", status: 502 });
  });

  it("send Tabby the buyer's real record with the store, and leave out what is not known (never an empty string or a placeholder)", async () => {
    const { tabbyBody } = await import("../pay/tabby");
    const body = (v: Record<string, unknown>) => JSON.parse(JSON.stringify(tabbyBody(v as never, { origin: "https://staging.micromobility.sa", lang: "en", merchant: "MM", showroom: "Thu Al-Nurayn St" }))).payment as Record<string, unknown>;
    // a returning rider: since when they have an account, how many orders they paid, and the last of them in Tabby's words
    const known = body({ ...view, buyer: { ...view.buyer, since: "2025-03-01T09:00:00Z", paid_orders: 3, orders: [
      { at: "2026-10-02T10:00:00.5+00:00", amount: 1450, status: "delivered", method: "applepay" },
      { at: "2026-08-20T07:30:00+03:00", amount: 90, status: "refunded", method: "creditcard" },
      { at: "2026-05-11T12:00:00Z", amount: 240.5, status: "cancelled", method: "stcpay" },
      { at: "2026-04-01T12:00:00Z", amount: 60, status: "shipped", method: null },
    ] } });
    expect(known.buyer_history).toEqual({ registered_since: "2025-03-01T09:00:00.000Z", loyalty_level: 3 });
    expect(known.order_history).toEqual([
      { purchased_at: "2026-10-02T10:00:00.500Z", amount: "1450.00", status: "complete", payment_method: "card" },
      { purchased_at: "2026-08-20T04:30:00.000Z", amount: "90.00", status: "refunded", payment_method: "card" },
      { purchased_at: "2026-05-11T12:00:00.000Z", amount: "240.50", status: "canceled" }, // Tabby knows card and cash only
      { purchased_at: "2026-04-01T12:00:00.000Z", amount: "60.00", status: "processing" },
    ]);
    // a first order of an account: a real nought, and no history
    expect(body({ ...view, buyer: { ...view.buyer, since: "2026-11-15T07:00:00Z", paid_orders: 0, orders: [] } })).toMatchObject({ buyer_history: { registered_since: "2026-11-15T07:00:00.000Z", loyalty_level: 0 } });
    // a guest, or a database that does not say yet: when this order began, and nothing made up
    const guest = body({ ...view, buyer: { name: " ", phone: "966501112233", email: "" }, ship: { city: "Jeddah", district: "Al Rawdah", street: "Main St" } });
    expect(guest.buyer).toEqual({ phone: "+966501112233" });
    expect(guest.shipping_address).toEqual({ city: "Jeddah", address: "Main St, Al Rawdah", zip: "" }); // Tabby requires the field: never missing
    expect(guest.buyer_history).toEqual({ registered_since: "2026-11-15T08:00:00.000Z" });
    expect(guest).not.toHaveProperty("order_history");
    expect(body({ ...view, ship: { city: "Jeddah", street: "Main St", postal: "23434" } }).shipping_address).toEqual({ city: "Jeddah", address: "Main St", zip: "23434" });
    // collected: the showroom's, its postal code read out of the address staff keep
    expect(body({ ...view, ship: null }).shipping_address).toEqual({ city: "Jeddah", address: "Thu Al-Nurayn St", zip: "23218" });
    const moved = tabbyBody({ ...view, ship: null } as never, { origin: "", lang: "en", merchant: "MM", showroom: "King Rd 1234567, Jeddah 23999" });
    expect(moved.payment).toMatchObject({ shipping_address: { zip: "23999" } });
  });

  it("ask Tabby about the buyer and amount as the payment page opens, and hide it only when Tabby itself says no", async () => {
    const { tabbyRefusal } = await import("../pay/tabby");
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const ask = async (answer: () => Response, v: unknown = view) => { const calls = db({}, () => answer()); return { no: await tabbyRefusal(v as never, "ar", TB), calls }; };
    const yes = await ask(() => new Response(JSON.stringify({ status: "created", configuration: { products: { installments: { rejection_reason: null } } } }), { status: 200 }),
      { ...view, buyer: { ...view.buyer, since: "2025-03-01T09:00:00Z", paid_orders: 2, orders: [] } });
    expect(yes.no).toBeNull();
    expect(yes.calls).toHaveLength(1);
    expect(yes.calls[0].url).toBe("https://api.tabby.sa/api/v2/checkout");
    expect(yes.calls[0].headers.authorization).toBe("Bearer sk_test_x");
    // its minimal request and the buyer's record: no order, no address, no name, nowhere to come back to
    expect(yes.calls[0].body).toEqual({ lang: "ar", merchant_code: "MM", payment: {
      amount: "400.00", currency: "SAR", buyer: { phone: "+966501112233", email: "sami@example.com" }, buyer_history: { registered_since: "2025-03-01T09:00:00.000Z", loyalty_level: 2 },
    } });
    for (const why of ["not_available", "order_amount_too_high", "order_amount_too_low"]) expect((await ask(() => rejected(why))).no).toBe(why);
    expect((await ask(() => rejected())).no).toBe("not_available");
    expect(quiet).not.toHaveBeenCalled(); // a refusal is Tabby's answer, not a fault to log
    // an error, no answer, or an answer that cannot be read: offered, as Tabby's guide asks, and never thrown
    expect((await ask(() => new Response(JSON.stringify({ error: "internal" }), { status: 500 }))).no).toBeNull();
    expect((await ask(() => { throw new Error("timeout"); })).no).toBeNull();
    expect((await ask(() => new Response("<html>", { status: 200 }))).no).toBeNull();
    expect(quiet).toHaveBeenCalled();
    quiet.mockRestore();
    const off = db({});
    expect(await tabbyRefusal(view as never, "en", { ...TB, TABBY_SECRET_KEY: "" })).toBeNull();
    expect(off).toHaveLength(0);
  });

  it("tell the payment page why Tabby refused the checkout a press opened", async () => {
    const { POST } = await import("@/app/api/pay/tabby/route");
    for (const [k, v] of Object.entries({ ...TB, MOYASAR_PUBLISHABLE_KEY: "pk_test_m", MOYASAR_SECRET_KEY: "sk_test_m", MOYASAR_WEBHOOK_SECRET: "hook-secret" })) vi.stubEnv(k, v);
    db({ pay_view: view }, (url) => (url.includes("/rest/v1/site_content") ? new Response(JSON.stringify([{ key: "store.tabby.on", value: true, updated_at: "2026-12-25T00:00:00Z" }]), { status: 200 })
      : url.endsWith("/checkout") ? rejected("order_amount_too_low") : null));
    const r = await POST(new Request("https://staging.micromobility.sa/api/pay/tabby", { method: "POST", headers: { "content-type": "application/json", origin: "https://staging.micromobility.sa" }, body: JSON.stringify({ pay: PAY, lang: "ar" }) }));
    expect({ status: r.status, body: await r.json() }).toEqual({ status: 409, body: { ok: false, error: "tabby_rejected", reason: "order_amount_too_low" } });
  }, 30_000); // the route reads the whole site's content as it loads

  it("settles a Tabby payment the other caller captured first, and asks the database again when its answer was lost", async () => {
    const { tabbySettle } = await import("../pay/tabby");
    // the webhook took the capture: ours is refused, the payment read again is closed with its capture
    let reads = 0;
    let calls = db({ pay_settle: { ok: true, status: "paid", refund: null } }, (url) => {
      if (url.endsWith(`/payments/${TID}`)) return new Response(JSON.stringify({ id: TID, status: reads++ ? "CLOSED" : "AUTHORIZED", amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures: reads > 1 ? [{ amount: "400.00" }] : [] }), { status: 200 });
      if (url.endsWith("/captures")) return new Response(JSON.stringify({ error: "already captured" }), { status: 400 });
      return null;
    });
    expect(await tabbySettle(PAY, TID, "return", view as never, TB)).toEqual({ ok: true, status: "paid", error: undefined });
    expect(calls.find((c) => c.url.endsWith("/pay_settle"))?.body).toMatchObject({ p_status: "captured", p_amount_halalas: 40000 });
    // refused and still only approved: nothing settled, tried again later
    calls = db({}, (url) => {
      if (url.endsWith(`/payments/${TID}`)) return new Response(JSON.stringify({ id: TID, status: "AUTHORIZED", amount: "400.00", currency: "SAR", order: { reference_id: PAY } }), { status: 200 });
      if (url.endsWith("/captures")) return new Response(JSON.stringify({ error: "busy" }), { status: 500 });
      return null;
    });
    expect((await tabbySettle(PAY, TID, "return", view as never, TB)).error).toBe("gateway");
    expect(calls.some((c) => c.url.endsWith("/pay_settle"))).toBe(false);
  });

  it("asks the database again when an outage answered for it, in PostgREST's own words, and never after a refusal it named", async () => {
    const { tabbySettle } = await import("../pay/tabby");
    const { unsettled } = await import("../pay/server");
    const held = (url: string) => (url.endsWith(`/payments/${TID}`)
      ? new Response(JSON.stringify({ id: TID, status: "CLOSED", amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures: [{ amount: "400.00" }] }), { status: 200 }) : null);
    const settles = (calls: { url: string }[]) => calls.filter((c) => c.url.endsWith("/pay_settle")).length;
    for (const [status, message] of [[503, "Could not query the database for the schema cache. Retrying."], [504, "Timed out acquiring connection from connection pool."]] as const) {
      const calls = db({}, (url) => held(url) ?? (url.endsWith("/pay_settle") ? new Response(JSON.stringify({ message }), { status }) : null));
      const s = await tabbySettle(PAY, TID, "webhook", view as never, TB);
      expect(s.error, message).toBe("gateway");
      expect(unsettled(s), message).toBe(true); // the webhook answers 503 and is sent again
      expect(settles(calls), message).toBe(3);
    }
    // the outage over at the second asking: the capture is recorded
    let asked = 0;
    let calls = db({}, (url) => held(url) ?? (url.endsWith("/pay_settle") ? (asked++ ? new Response(JSON.stringify({ ok: true, status: "paid", refund: null }), { status: 200 })
      : new Response(JSON.stringify({ message: "Timed out acquiring connection from connection pool." }), { status: 504 })) : null));
    expect(await tabbySettle(PAY, TID, "webhook", view as never, TB)).toEqual({ ok: true, status: "paid", error: undefined });
    expect(settles(calls)).toBe(2);
    calls = db({}, (url) => held(url) ?? (url.endsWith("/pay_settle") ? new Response(JSON.stringify({ message: "NOT_FOUND" }), { status: 500 }) : null));
    expect((await tabbySettle(PAY, TID, "webhook", view as never, TB)).error).toBe("NOT_FOUND");
    expect(settles(calls)).toBe(1);
  });

  it("lets go of an approval for an order that ran out and can no longer be filled, and captures one that still can (pay_can_apply)", async () => {
    const { tabbySettle } = await import("../pay/tabby");
    const tabby = (url: string) => {
      if (url.endsWith(`/payments/${TID}`)) return new Response(JSON.stringify({ id: TID, status: "AUTHORIZED", amount: "400.00", currency: "SAR", order: { reference_id: PAY } }), { status: 200 });
      if (url.endsWith("/captures")) return new Response(JSON.stringify({ id: TID, status: "CLOSED", amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures: [{ amount: "400.00" }] }), { status: 200 });
      if (url.endsWith("/close")) return new Response(JSON.stringify({ id: TID, status: "CLOSED" }), { status: 200 });
      return null;
    };
    const did = (calls: { url: string; body: Record<string, unknown> }[]) => ({
      asked: calls.filter((c) => c.url.endsWith("/pay_can_apply")).map((c) => c.body.p_pay), captured: calls.some((c) => c.url.endsWith("/captures")),
      closed: calls.some((c) => c.url.endsWith("/close")), settled: calls.filter((c) => c.url.endsWith("/pay_settle")).map((c) => c.body.p_status),
    });
    for (const status of ["expired", "cancelled"]) {
      const calls = db({ pay_can_apply: false, pay_settle: { ok: true, status, refund: null } }, tabby);
      expect(await tabbySettle(PAY, TID, "webhook", { ...view, status } as never, TB), status).toEqual({ ok: false, status, error: "closed" });
      expect(did(calls), status).toEqual({ asked: [PAY], captured: false, closed: true, settled: ["failed"] });
    }
    // still there: taken, as before
    let calls = db({ pay_can_apply: true, pay_settle: { ok: true, status: "paid", refund: null } }, tabby);
    expect((await tabbySettle(PAY, TID, "webhook", { ...view, status: "expired" } as never, TB)).ok).toBe(true);
    expect(did(calls)).toEqual({ asked: [PAY], captured: true, closed: false, settled: ["captured"] });
    // no answer, or a database without the function: taken as before, never let go on a guess
    calls = db({ pay_settle: { ok: true, status: "paid", refund: null } }, (url) =>
      (url.endsWith("/pay_can_apply") ? new Response(JSON.stringify({ code: "PGRST202", message: "Could not find the function public.pay_can_apply(p_key, p_pay) in the schema cache" }), { status: 404 }) : tabby(url)));
    expect((await tabbySettle(PAY, TID, "webhook", { ...view, status: "expired" } as never, TB)).ok).toBe(true);
    expect(did(calls)).toMatchObject({ captured: true, closed: false });
    // an open payment is not asked about
    calls = db({ pay_can_apply: false, pay_settle: { ok: true, status: "paid", refund: null } }, tabby);
    expect((await tabbySettle(PAY, TID, "return", view as never, TB)).ok).toBe(true);
    expect(did(calls)).toEqual({ asked: [], captured: true, closed: false, settled: ["captured"] });
  });

  it("captures an approved Tabby payment of the right amount and settles it, and closes one of another amount", async () => {
    const { tabbySettle } = await import("../pay/tabby");
    const tabby = (status: string, amount = "400.00") => (url: string, init?: RequestInit) => {
      if (url.endsWith(`/payments/${TID}`)) return new Response(JSON.stringify({ id: TID, status, amount, currency: "SAR", order: { reference_id: PAY } }), { status: 200 });
      if (url.endsWith("/captures")) return new Response(JSON.stringify({ id: TID, status: "CLOSED", amount, currency: "SAR", order: { reference_id: PAY }, captures: [{ amount: JSON.parse(String(init?.body)).amount }] }), { status: 200 });
      if (url.endsWith("/close")) return new Response(JSON.stringify({ id: TID, status: "CLOSED" }), { status: 200 });
      return null;
    };
    let calls = db({ pay_settle: { ok: true, status: "paid", refund: null } }, tabby("AUTHORIZED"));
    expect(await tabbySettle(PAY, TID, "return", view as never, TB)).toEqual({ ok: true, status: "paid", error: undefined });
    const settle = calls.find((c) => c.url.endsWith("/pay_settle"))!;
    expect(settle.body).toMatchObject({ p_pay: PAY, p_provider_id: TID, p_status: "captured", p_amount_halalas: 40000, p_currency: "SAR", p_info: { provider: "tabby" }, p_source: "return" });
    expect(calls.some((c) => c.url.endsWith("/captures") && c.headers.authorization === "Bearer sk_test_x")).toBe(true);
    calls = db({ pay_settle: { ok: true, status: "initiated", refund: null } }, tabby("AUTHORIZED", "350.00"));
    expect((await tabbySettle(PAY, TID, "webhook", view as never, TB)).error).toBe("amount");
    expect(calls.some((c) => c.url.endsWith("/close"))).toBe(true);
    expect(calls.some((c) => c.url.endsWith("/captures"))).toBe(false);
    calls = db({}, (url) => (url.endsWith(`/payments/${TID}`) ? new Response(JSON.stringify({ id: TID, status: "AUTHORIZED", amount: "400.00", currency: "SAR", order: { reference_id: U(5) } }), { status: 200 }) : null));
    expect((await tabbySettle(PAY, TID, "return", view as never, TB)).error).toBe("metadata"); // another payment's
  });

  it("never counts a Tabby payment closed without a capture as paid, and never closes one because our own read failed", async () => {
    const { tabbySettle } = await import("../pay/tabby");
    // closed by this server (another amount, or paid another way), then its webhook: nothing was taken
    let calls = db({ pay_settle: { ok: true, status: "initiated", refund: null } }, (url) =>
      (url.endsWith(`/payments/${TID}`) ? new Response(JSON.stringify({ id: TID, status: "CLOSED", amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures: [] }), { status: 200 }) : null));
    expect(await tabbySettle(PAY, TID, "webhook", view as never, TB)).toEqual({ ok: false, status: "initiated", error: "closed" });
    const settled = calls.filter((c) => c.url.endsWith("/pay_settle")).map((c) => c.body.p_status);
    expect(settled).toEqual(["failed"]);
    // a closed payment that was captured is paid by what its captures took
    calls = db({ pay_settle: { ok: true, status: "paid", refund: null } }, (url) =>
      (url.endsWith(`/payments/${TID}`) ? new Response(JSON.stringify({ id: TID, status: "CLOSED", amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures: [{ amount: "400.00" }] }), { status: 200 }) : null));
    expect((await tabbySettle(PAY, TID, "webhook", null, TB)).ok).toBe(true);
    expect(calls.find((c) => c.url.endsWith("/pay_settle"))?.body).toMatchObject({ p_status: "captured", p_amount_halalas: 40000 });
    // approved at Tabby, but our payment could not be read: left as it is for the next try, not closed
    calls = db({}, (url) =>
      (url.endsWith(`/payments/${TID}`) ? new Response(JSON.stringify({ id: TID, status: "AUTHORIZED", amount: "400.00", currency: "SAR", order: { reference_id: PAY } }), { status: 200 }) : null));
    expect((await tabbySettle(PAY, TID, "webhook", null, TB)).error).toBe("gateway");
    expect(calls.some((c) => c.url.endsWith("/close") || c.url.endsWith("/captures") || c.url.endsWith("/pay_settle"))).toBe(false);
  });

  it("asks Tabby itself about an open payment whose return and webhook were both lost, and gives the shopper the order", async () => {
    const { tabbyReconcile } = await import("../pay/tabby");
    const MOY = "22222222-2222-4333-8444-555555555555", TID2 = "33333333-2222-4333-8444-555555555555";
    const at = (id: string, status: string, x: Record<string, unknown> = {}) => new Response(JSON.stringify({ id, status, amount: "400.00", currency: "SAR", order: { reference_id: PAY }, ...x }), { status: 200 });
    const tabby = (states: Record<string, string>) => (url: string) => {
      const m = /\/api\/v2\/payments\/([0-9a-f-]+)(\/\w+)?$/.exec(url);
      if (!m) return null;
      if (m[2] === "/captures") return at(m[1], "CLOSED", { captures: [{ amount: "400.00" }] });
      if (m[2] === "/close") return at(m[1], "CLOSED");
      return states[m[1]] ? at(m[1], states[m[1]]) : new Response("{}", { status: 404 });
    };
    const did = (calls: { url: string }[]) => calls.map((c) => c.url.replace(/^.*\/(rpc|v2)\//, ""));
    // approved: captured once (the same reference as the return and the webhook) and settled; Moyasar's own id is not asked about
    let calls = db({ pay_view: { ...view, provider_ids: [MOY, TID] }, pay_settle: { ok: true, status: "paid", refund: null } }, tabby({ [TID]: "AUTHORIZED" }));
    expect(await tabbyReconcile(PAY, new Set([MOY]), TB)).toBe(true);
    expect(did(calls)).toEqual(["pay_view", `payments/${TID}`, `payments/${TID}/captures`, "pay_settle"]);
    expect(calls[2].body).toEqual({ amount: "400.00", reference_id: `cap-${PAY}` });
    expect(calls[3].body).toMatchObject({ p_pay: PAY, p_provider_id: TID, p_status: "captured", p_amount_halalas: 40000, p_info: { provider: "tabby" }, p_source: "reconcile" });
    // let go while the shopper was approving: the database still decides (it takes the order back, or answers a refund)
    calls = db({ pay_view: { ...view, status: "expired", provider_ids: [TID] }, pay_settle: { ok: true, status: "paid", refund: null } }, tabby({ [TID]: "AUTHORIZED" }));
    expect(await tabbyReconcile(PAY, new Set(), TB)).toBe(true);
    // two sessions approved: one pays, the other is let go at Tabby and never captured
    calls = db({ pay_view: { ...view, provider_ids: [TID, TID2] }, pay_settle: { ok: true, status: "paid", refund: null } }, tabby({ [TID]: "AUTHORIZED", [TID2]: "AUTHORIZED" }));
    expect(await tabbyReconcile(PAY, new Set(), TB)).toBe(true);
    expect(did(calls).filter((x) => /captures|close/.test(x))).toEqual([`payments/${TID}/captures`, `payments/${TID2}/close`]);
    // still on Tabby's page, or ended there without money: nothing is written, run after run
    for (const st of ["CREATED", "EXPIRED", "REJECTED", "CLOSED"]) {
      calls = db({ pay_view: { ...view, provider_ids: [TID] } }, tabby({ [TID]: st }));
      expect(await tabbyReconcile(PAY, new Set(), TB), st).toBe(false);
      expect(did(calls), st).toEqual(["pay_view", `payments/${TID}`]);
    }
    // an id Tabby does not know (Moyasar's, when Moyasar could not be read), another kind of payment, Tabby off
    calls = db({ pay_view: { ...view, provider_ids: [MOY] } }, tabby({}));
    expect(await tabbyReconcile(PAY, new Set(), TB)).toBe(false);
    calls = db({ pay_view: { ...view, kind: "booking", provider_ids: [TID] } }, tabby({ [TID]: "AUTHORIZED" }));
    expect(await tabbyReconcile(PAY, new Set(), TB)).toBe(false);
    expect(did(calls)).toEqual(["pay_view"]);
    calls = db({});
    expect(await tabbyReconcile(PAY, new Set(), {})).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("lets go at Tabby of an approval never heard of once the order is paid another way, and never captures one", async () => {
    vi.stubEnv("MOYASAR_SECRET_KEY", "sk_test_x"); vi.stubEnv("MOYASAR_WEBHOOK_SECRET", "hook");
    vi.stubEnv("TABBY_SECRET_KEY", "sk_test_x"); vi.stubEnv("TABBY_WEBHOOK_SECRET", TB.TABBY_WEBHOOK_SECRET);
    const CARD = U(66), LOST = U(67), O = "https://staging.micromobility.sa";
    const tabbyPay = (id: string, status: string, captures: { amount: string }[] = []) => new Response(JSON.stringify({ id, status, amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures }), { status: 200 });
    /** Our payment reads as `now` once it was settled; the lost approval is still AUTHORIZED at Tabby. */
    const world = (now: string, kind = "order") => {
      let settled = false;
      const v = () => ({ ...view, kind, status: settled ? now : "initiated", provider_ids: [LOST, CARD, TID] });
      const calls = db({}, (url, init) => {
        const at = url.replace(/^https:\/\/[^/]+/, "");
        if (url.startsWith("https://api.moyasar.com")) return new Response(JSON.stringify({ id: CARD, status: "paid", amount: 40000, currency: "SAR", metadata: { pay_id: PAY } }), { status: 200 });
        if (at.endsWith("/rpc/pay_view")) return new Response(JSON.stringify(v()), { status: 200 });
        if (at.endsWith("/rpc/pay_settle")) { if (/"p_status":"(paid|captured)"/.test(String(init?.body))) settled = true; return new Response(JSON.stringify({ ok: true, status: now, refund: null }), { status: 200 }); }
        if (at.endsWith(`/payments/${TID}/captures`)) return tabbyPay(TID, "CLOSED", [{ amount: "400.00" }]);
        if (at.endsWith(`/payments/${LOST}/close`)) return tabbyPay(LOST, "CLOSED");
        if (at.endsWith(`/payments/${TID}`)) return tabbyPay(TID, "AUTHORIZED");
        if (at.endsWith(`/payments/${LOST}`)) return tabbyPay(LOST, "AUTHORIZED");
        return null;
      });
      return { at: () => calls.map((c) => c.url).filter((u) => /tabby\./.test(u) && /\/(captures|close)$/.test(u)).map((u) => u.replace(/^.*\/payments\//, "")), asked: () => calls.filter((c) => /tabby\./.test(c.url)) };
    };
    const ways: [string, () => Promise<Response>, string[]][] = [
      ["the card's return", async () => (await import("@/app/api/pay/return/route")).GET(new Request(`${O}/api/pay/return?pay=${PAY}&id=${CARD}`)), []],
      ["the form's attach", async () => (await import("@/app/api/pay/attach/route")).POST(new Request(`${O}/api/pay/attach`, { method: "POST", headers: { origin: O }, body: JSON.stringify({ pay: PAY, id: CARD }) })), []],
      ["Moyasar's webhook", async () => (await import("@/app/api/pay/webhook/route")).POST(new Request(`${O}/api/pay/webhook`, { method: "POST", body: JSON.stringify({ type: "payment_paid", secret_token: "hook", data: { id: CARD } }) })), []],
      ["Tabby's return", async () => (await import("@/app/api/pay/tabby/return/route")).GET(new Request(`${O}/api/pay/tabby/return?pay=${PAY}&payment_id=${TID}`)), [`${TID}/captures`]],
      ["Tabby's webhook", async () => (await import("@/app/api/pay/tabby/webhook/route")).POST(new Request(`${O}/api/pay/tabby/webhook`, { method: "POST", headers: { "x-webhook-secret": TB.TABBY_WEBHOOK_SECRET }, body: JSON.stringify({ id: TID, status: "authorized", order: { reference_id: PAY } }) })), [`${TID}/captures`]],
    ];
    for (const [who, go, own] of ways) {
      const w = world("paid");
      await go();
      const own2 = w.at().filter((x) => !x.startsWith(LOST) && x !== `${TID}/close`);
      expect(own2, who).toEqual(own);
      expect(w.at(), who).toContain(`${LOST}/close`);
      expect(w.at(), who).not.toContain(`${LOST}/captures`);
      // the one that paid is never let go by its own settle
      if (own.length) expect(w.at(), who).not.toContain(`${TID}/close`);
    }
    // not paid by it (still open, or let go): nothing is asked, so nothing can be captured or closed
    const { tabbyLetGo } = await import("../pay/tabby");
    for (const s of [null, { ok: false, status: "paid", error: "amount" }, { ok: true, status: "initiated" }]) {
      const w = world("initiated");
      await tabbyLetGo(PAY, CARD, s, TB);
      expect(w.asked()).toEqual([]);
    }
    const stale = world("initiated"); // our payment does not read as paid: left alone
    await tabbyLetGo(PAY, CARD, { ok: true, status: "paid" }, TB);
    expect(stale.asked()).toEqual([]);
  });

  it("the 5-minute reconcile run settles a shopper Tabby approved, also when Moyasar does not answer", async () => {
    const { POST } = await import("@/app/api/pay/reconcile/route");
    vi.stubEnv("MOYASAR_SECRET_KEY", "sk_test_x"); vi.stubEnv("TABBY_SECRET_KEY", "sk_test_x");
    const at = (status: string, captures: { amount: string }[] = []) => new Response(JSON.stringify({ id: TID, status, amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures }), { status: 200 });
    for (const moyasar of [new Response(JSON.stringify({ payments: [{ id: U(66), status: "failed", amount: 40000, currency: "SAR" }] }), { status: 200 }), new Response("{}", { status: 503 })]) {
      const calls = db({ pay_reconcile_list: { payments: [PAY], refunds: [] }, pay_view: { ...view, provider_ids: [U(66), TID] }, pay_settle: { ok: true, status: "paid", refund: null } }, (url) =>
        url.startsWith("https://api.moyasar.com") ? moyasar : url.endsWith("/captures") ? at("CLOSED", [{ amount: "400.00" }]) : url.endsWith(`/payments/${TID}`) ? at("AUTHORIZED") : url.endsWith(`/payments/${U(66)}`) ? new Response("{}", { status: 404 }) : null);
      const res = await POST(new Request("https://staging.micromobility.sa/api/pay/reconcile", { method: "POST", headers: { "x-pay-key": "k".repeat(40) } }));
      expect(await res.json()).toEqual({ checked: 1, settled: 1, refunds: 0 });
      expect(calls.filter((c) => c.url.endsWith("/pay_settle")).map((c) => [c.body.p_provider_id, c.body.p_status, c.body.p_source])).toEqual([[TID, "captured", "reconcile"]]);
      expect(calls.at(-1)).toMatchObject({ url: expect.stringMatching(/\/pay_checked$/), body: { p_pays: [PAY] } });
      // Moyasar's own id is asked of Tabby only when Moyasar could not say which are its own
      expect(calls.some((c) => c.url.endsWith(`/payments/${U(66)}`))).toBe(!moyasar.ok);
    }
  });

  it("sends a refund the database answers through Tabby", async () => {
    const { tabbySettle } = await import("../pay/tabby");
    const calls = db({ pay_settle: { ok: true, status: "paid", refund: { id: U(88), provider_id: TID, amount: 400 } }, pay_refund_done: { ok: true, status: "done" } }, (url) => {
      if (url.endsWith(`/payments/${TID}`)) return new Response(JSON.stringify({ id: TID, status: "CLOSED", amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures: [{ amount: "400.00" }] }), { status: 200 });
      if (url.endsWith("/refunds")) return new Response(JSON.stringify({ id: TID, refunds: [{ amount: "400.00" }] }), { status: 200 });
      return null;
    });
    await tabbySettle(PAY, TID, "webhook", { ...view, status: "expired" } as never, TB);
    expect(calls.find((c) => c.url.endsWith("/refunds"))?.body).toEqual({ amount: "400.00", reference_id: U(88) });
    expect(calls.find((c) => c.url.endsWith("/pay_refund_done"))?.body).toMatchObject({ p_refund: U(88), p_ok: true, p_refunded_halalas: 40000 });
  });

  it("records a refund made on Tabby's own dashboard by what Tabby has given back in all, in any order and however often it is told (2026-12-25)", async () => {
    const { tabbyRefund, tabbySettle } = await import("../pay/tabby");
    const { POST } = await import("../../app/api/pay/tabby/webhook/route");
    for (const [k, v] of Object.entries(TB)) vi.stubEnv(k, v);
    const paid = { ...view, status: "paid", refunded: 0 };
    const held = (refunds: unknown[]) => (url: string) => (url.endsWith(`/payments/${TID}`) ? new Response(JSON.stringify({ id: TID, status: "CLOSED", amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures: [{ amount: "400.00" }], refunds }), { status: 200 }) : null);
    const two = [{ amount: "50.00", created_at: "2026-12-02T10:00:00Z", reference_id: "b" }, { amount: "25.50", created_at: "2026-12-01T10:00:00Z", reference_id: "a" }];
    const settled = { ok: true, status: "paid", refund: null };
    let calls = db({ pay_settle: settled, pay_refund_seen: { ok: true } }, held(two));
    expect(await tabbySettle(PAY, TID, "webhook", paid as never, TB)).toEqual({ ok: true, status: "paid", error: undefined });
    expect(calls.find((c) => c.url.endsWith("/pay_refund_seen"))?.body).toMatchObject({ p_provider: "tabby", p_provider_id: TID, p_refunded_halalas: 7550 });
    // none made: nothing told
    calls = db({ pay_settle: settled }, held([]));
    expect((await tabbySettle(PAY, TID, "webhook", paid as never, TB)).ok).toBe(true);
    expect(calls.some((c) => c.url.endsWith("/pay_refund_seen"))).toBe(false);
    // a refund of ours: Tabby's total is told after it when it holds more than that one, and not when it does not
    for (const [refunds, total] of [[two, 7550], [[two[0]], null]] as const) {
      calls = db({ pay_refund_done: { ok: true, status: "done" }, pay_refund_seen: { ok: true } }, (url) => (url.endsWith("/refunds") ? new Response(JSON.stringify({ id: TID, refunds }), { status: 200 }) : null));
      expect(await tabbyRefund({ id: U(88), provider_id: TID, amount: 50 }, TB)).toBe(true);
      expect(calls.find((c) => c.url.endsWith("/pay_refund_seen"))?.body.p_refunded_halalas ?? null).toBe(total);
    }
    // one Tabby refuses is recorded failed, then Tabby is asked what it has given back and that is told; nothing is told when
    // it gave nothing back or could not be asked, nor when it gave no clear answer (that refund stays pending)
    const refused = (status: number, refunds: unknown[] | null) => (url: string) => {
      if (url.endsWith("/refunds")) return new Response(JSON.stringify({ error: "nothing left to refund" }), { status });
      if (!refunds) return url.endsWith(`/payments/${TID}`) ? new Response("{}", { status: 503 }) : null;
      return held(refunds)(url);
    };
    for (const [status, refunds, told] of [
      [400, [{ amount: "50.00" }], [["pay_refund_done", false, 0], ["pay_refund_seen", undefined, 5000]]],
      [400, [], [["pay_refund_done", false, 0]]],
      [400, null, [["pay_refund_done", false, 0]]],
      [503, [{ amount: "50.00" }], []],
    ] as [number, unknown[] | null, unknown[]][]) {
      calls = db({ pay_refund_done: { ok: true, status: "failed" }, pay_refund_seen: { ok: true } }, refused(status, refunds));
      expect(await tabbyRefund({ id: U(88), provider_id: TID, amount: 50 }, TB)).toBe(false);
      expect(calls.filter((c) => c.url.includes("/rpc/")).map((c) => [c.url.replace(/^.*\/rpc\//, ""), c.body.p_ok, c.body.p_refunded_halalas])).toEqual(told);
    }
    // Tabby posts a refund as "closed" once more; one that could not be recorded is asked for again
    const hook = () => POST(new Request("https://staging.micromobility.sa/api/pay/tabby/webhook", { method: "POST", headers: { "x-webhook-secret": TB.TABBY_WEBHOOK_SECRET }, body: JSON.stringify({ id: TID, status: "closed", order: { reference_id: PAY } }) }));
    db({ pay_view: paid, pay_settle: settled, pay_refund_seen: { ok: true } }, held(two));
    expect((await hook()).status).toBe(200);
    db({ pay_view: paid, pay_settle: settled, pay_refund_seen: new Response(JSON.stringify({ message: "canceling statement" }), { status: 500 }) }, held(two));
    expect((await hook()).status).toBe(503);
  });

  it("sends a staff refund of a Tabby-paid order through Tabby, once Moyasar does not know its payment (bug hunt 2026-11-18)", async () => {
    const { tabbyRefundHeld } = await import("../pay/tabby");
    const held = (url: string) => {
      if (url.endsWith(`/payments/${TID}`)) return new Response(JSON.stringify({ id: TID, status: "CLOSED", amount: "400.00", currency: "SAR", order: { reference_id: PAY }, captures: [{ amount: "400.00" }] }), { status: 200 });
      if (url.endsWith("/refunds")) return new Response(JSON.stringify({ id: TID, refunds: [{ amount: "150.00" }] }), { status: 200 });
      return null;
    };
    let calls = db({ pay_refund_done: { ok: true, status: "done" } }, held);
    expect(await tabbyRefundHeld({ id: U(89), provider_id: TID, amount: 150 }, TB)).toBe(true);
    expect(calls.find((c) => c.url.endsWith("/refunds"))?.body).toEqual({ amount: "150.00", reference_id: U(89) });
    // Tabby does not hold it either: left to the caller
    calls = db({}, (url) => (url.endsWith(`/payments/${TID}`) ? new Response("{}", { status: 404 }) : null));
    expect(await tabbyRefundHeld({ id: U(89), provider_id: TID, amount: 150 }, TB)).toBeNull();
    expect(calls.some((c) => c.url.endsWith("/refunds"))).toBe(false);
    expect(await tabbyRefundHeld({ id: U(89), provider_id: TID, amount: 150 }, {})).toBeNull(); // Tabby off
  });
});

const render = renderUntyped as (el: ReactElement) => string;
const wrap = (locale: string, child: ReactNode) =>
  createElement(NextIntlClientProvider, { locale, messages: {} } as never, createElement(TxProvider, { locale, dict: null } as never, child));
const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

describe("Tabby's tile on the payment page (F84)", () => {
  const ALL = { amount: 400, agreed: true, busy: false, onGo: () => {} };
  /** The tile as the page first draws it, and as it stands once the answer is here. */
  const first = async (x: Record<string, unknown> = {}) => {
    const { default: TabbyTile } = await import("@/components/pay/TabbyTile");
    return render(wrap("en", createElement(TabbyTile, { check: new Promise<never>(() => {}), refused: null, ...ALL, ...x })));
  };
  const tile = async (no: string | null, x: Record<string, unknown> = {}, locale = "en") => {
    const { TabbyDrawn } = await import("@/components/pay/TabbyTile");
    return render(wrap(locale, createElement(TabbyDrawn, { no, ...ALL, ...x })));
  };
  it("waits for Tabby's answer on its own button alone, then offers four payments of the amount", async () => {
    const waiting = await first();
    expect(waiting).toMatch(/<button[^>]*disabled=""[^>]*aria-busy="true"[^>]*>Continue with Tabby</);
    const open = await tile(null);
    expect(open).toMatch(/4 payments of .*101\.50/);
    expect(open).toMatch(/<button[^>]*>Continue with Tabby</);
    expect(open).not.toContain("disabled");
    expect(open).not.toContain("inert");
    expect(await tile(null, { agreed: false })).toContain('class="py-tb off" inert=""'); // behind the tick, as the card form
  });
  it("says why Tabby cannot take the order in Tabby's own words, with no button, and readable before the tick", async () => {
    const no = await tile("order_amount_too_high", { agreed: false });
    expect(no).toContain("This purchase is above your current spending limit with Tabby, try a smaller cart or use another payment method");
    expect(no).not.toContain("<button");
    expect(no).not.toContain("inert");
    expect(await tile("order_amount_too_low", {}, "ar")).toContain("قيمة الطلب أقل من الحد الأدنى المطلوب لاستخدام خدمة تابي. يُرجى زيادة قيمة الطلب أو استخدام وسيلة دفع أخرى.");
    // refused only when the press opened the checkout, whatever the first answer was
    expect(await first({ refused: "not_available" })).toContain("Sorry, Tabby is unable to approve this purchase. Please use an alternative payment method for your order.");
  });
  it("offers Tabby when the answer is cut off or never comes, and never waits on it for the page", async () => {
    const { tabbyAnswer } = await import("@/components/pay/TabbyTile");
    expect(await tabbyAnswer(Promise.resolve("not_available"))).toBe("not_available");
    expect(await tabbyAnswer(Promise.resolve(null))).toBeNull();
    expect(await tabbyAnswer(Promise.reject(new Error("Connection closed.")))).toBeNull();
    expect(await tabbyAnswer(new Promise(() => {}), 5)).toBeNull();
    // as the browser holds a streamed one: its `then` gives nothing back to chain on
    expect(await tabbyAnswer({ then: (ok: (v: string) => void) => { ok("order_amount_too_low"); } } as never)).toBe("order_amount_too_low");
    // read by an effect: `use` would throw a cut answer at the whole page, card form included
    expect(src("components/pay/TabbyTile.tsx")).not.toMatch(/\buse\(|<Suspense/);
  });
  it("stands under the card form, and a shopper back from Tabby without paying reads Tabby's sentence above it", async () => {
    const { default: PayScreen } = await import("@/components/pay/PayScreen");
    const page = (tabbyBack: string, locale = "en") => render(wrap(locale, createElement(PayScreen, {
      locale, pay: { id: U(77), kind: "order", ref: U(9), amount: 400, description: "Order MM-1042", hold: false, leftMs: 0 }, publishableKey: "pk_test_x", testMode: false, formJs: "", formCss: "", formJsSri: "", formCssSri: "",
      declined: null, tried: false, tabby: Promise.resolve(null), tabbyBack,
    })));
    const back = page("cancel");
    expect(back).toContain("You aborted the payment. Please retry or choose another payment method.");
    expect(back.indexOf("py-form")).toBeLessThan(back.indexOf("py-tb"));
    expect(page("fail", "ar")).toContain("نأسف، تابي غير قادرة على الموافقة على هذه العملية. الرجاء استخدام طريقة دفع أخرى.");
  });
});

describe("the pages", () => {
  it("draw the gift card page's amounts, its year of validity and Buy now, in English and Arabic (F57)", async () => {
    const { default: GiftCardBuy } = await import("@/components/store/GiftCardBuy");
    const card = STORE.products.find((p) => p.kind === "gift_card")!;
    const en = render(wrap("en", createElement(GiftCardBuy, { p: card, locale: "en", about: [], named: false })));
    expect(en).toContain("500");
    expect(en).toContain("Valid for 1 year from purchase");
    expect(en).toContain(`/store/checkout?buy=${ID(5)}&amp;qty=1`);
    expect(en).not.toMatch(/\p{Extended_Pictographic}/u);
    const ar = render(wrap("ar", createElement(GiftCardBuy, { p: card, locale: "ar", about: [], named: false })));
    expect(ar).toContain("صالحة لمدة سنة");
    expect(ar).not.toMatch(/[٠-٩]/);
    // no line under the page's heading, and a sold-out amount is never struck through (a struck amount reads as a former price)
    expect(src("app/[locale]/store/gift-card/page.tsx")).not.toContain('className="st-lead"');
    expect(src("components/store/store.css")).not.toMatch(/\.st-gc-amts button:disabled \{[^}]*line-through/);
  });
  it("write a code taken as one left-to-right unit inside an Arabic line (F67)", async () => {
    const { CodeRow } = await import("@/components/store/CheckoutBits");
    const { T: W4 } = await import("@/components/store/w4.text");
    const { T: ST } = await import("@/components/store/Store.text");
    const promo = { hit: { code: "SUMMER-25", discount: 50 }, want: "SUMMER-25", err: "", busy: false, apply: () => {}, remove: () => {} };
    const html = render(wrap("ar", createElement(CodeRow, { promo, off: 50, t: ST.ar, w: W4.ar } as never)));
    expect(html).toContain("⁦SUMMER-25⁩");
  });
  it("mark needed fields and optional ones, with no line that only helps (F74, X12)", async () => {
    const { Field } = await import("@/components/store/CheckoutFields");
    const html = render(wrap("en", createElement("div", null,
      createElement(Field, { id: "st-name", label: "Full name", required: true, requiredLabel: "required", value: "", onValue: () => {} }),
      createElement(Field, { id: "st-email", label: "Email", optional: "(optional)", value: "", onValue: () => {} }))));
    expect(html).toMatch(/Full name<span class="st-req" aria-hidden="true">\*<\/span>/);
    expect(html).toContain('aria-required="true"');
    expect(html).toContain("(optional)");
    const store = src("components/store/Store.text.ts");
    for (const line of ["No account needed", "We call you about your order", "Find it in Absher", "Bikes go by our own Jeddah delivery only"]) expect(store).not.toContain(line);
    const w4 = src("components/store/w4.text.ts");
    expect(w4).toContain('phoneDriver: "Mobile for the driver"');
  });
  it("close finished steps into what was given, with Edit (O12-C)", async () => {
    const { Step } = await import("@/components/store/CheckoutBits");
    const { T } = await import("@/components/store/w4.text");
    const done = render(wrap("en", createElement(Step, { id: "contact", n: 1, of: 4, title: "Contact", state: "done", summary: "Sami · 0501112233", onEdit: () => {}, w: T.en } as never, createElement("input", { id: "st-name" }))));
    expect(done).toContain("Sami · 0501112233");
    expect(done).toContain('aria-label="Edit: Contact"');
    expect(done).not.toContain('id="st-name"');
    const open = render(wrap("en", createElement(Step, { id: "contact", n: 1, of: 4, title: "Contact", state: "open", onEdit: () => {}, onContinue: () => {}, w: T.en } as never, createElement("input", { id: "st-name" }))));
    expect(open).toContain('id="st-name"');
    expect(open).toContain(">Continue<");
  });
  it("say the one return sentence on the payment page, with Terms and Returns beside Place order (X03, L05, L07)", () => {
    const pay = src("components/pay/Pay.text.ts");
    expect(pay).not.toContain("returned within 7 days of delivery");
    const page = src("app/[locale]/pay/[id]/page.tsx");
    expect(page).toContain("serverLocalize(POLICY, locale).returnSentence");
    expect(page).toContain('kind === "order" ? "/returns"');
    // the checkout page and a quote's link draw one form (components/store/sx-b3-checkout.tsx, 2026-11-18)
    const checkout = src("components/store/sx-b3-checkout.tsx");
    expect(checkout).toContain('returns: "/returns"');
    const form = src("components/store/CheckoutForm.tsx");
    expect(form.indexOf("st-co-legal")).toBeLessThan(form.indexOf("st-place"));
    expect(form).toContain("t.oblige");
    // A09-B: phone and code fields type and read from the left on Arabic pages
    expect(src("components/store/store.css")).toContain('[dir="rtl"] .st-field input[dir="ltr"] { text-align: left; }');
  });
});
