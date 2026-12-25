import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import {
  addLine, asMerch, hasLiveOrder, cartTotal, newRef, proposedRef, colorLeft, colorsOf, ibanGroups, inStockAt, itemLeft, sizesFor, merchOn, merchRefusal, orderBody, popKey, readMerch, refOf, setQty, soldOutLines, stockLines, tierKind,
  type CartLine,
} from "../merch";
import Merch from "@/components/merch/Merch";
import { MERCH_WORDS } from "@/components/merch/Merch.words";
import { MERCH_KEPT } from "@/components/account/quiet";
import { LOCALE_CODES } from "@/i18n/locales";

// The server draws the page without its effects: here they are gathered, for a test to run.
const effects = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("react", async (importOriginal) => ({ ...(await importOriginal<typeof import("react")>()), useEffect: (f: () => unknown) => void effects.push(f) }));
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// The MMC x KAUST collection (the owner, 2026-12-02; rentals migration 2026120212xxxx_merch_kaust): what the site reads
// from merch_public and customer_merch, the order put together in the browser, what the route accepts, the refusals.
const PUBLIC = {
  open: true, ktri_open: true, vat_no: "", cr_no: null,
  items: [
    { id: "tee", name: "T-shirt", name_ar: "تيشيرت", price_full: 165, price_member: 132, sizes: { black: { S: true, M: true, L: false, XL: true, "2XL": false }, white: { S: false, M: false, L: false, XL: false, "2XL": false } } },
    { id: "hoodie", name: "Hoodie", name_ar: "هودي", price_full: "275.00", price_member: "220.00", sizes: { black: { S: 0, M: 3 }, white: {} } },
  ],
};
const PDF = "data:application/pdf;base64," + Buffer.from("%PDF-1.4\n%%EOF").toString("base64");

describe("the collection's answers", () => {
  it("reads merch_public: prices, in stock or sold out per colour and size, never a count; no rider parts", () => {
    const m = readMerch(PUBLIC)!;
    expect(m.open).toBe(true);
    expect(m.ktriOpen).toBe(true);
    expect(m.items.map((x) => [x.id, x.full, x.member, x.unit])).toEqual([["tee", 165, 132, null], ["hoodie", 275, 220, null]]);
    expect(m.items[0].sizes.black).toEqual({ S: true, M: true, L: false, XL: true, "2XL": false });
    expect(m.items[1].sizes.black).toEqual({ S: false, M: true }); // a count above 0 is "in stock"; only the sizes it lists
    expect(colorsOf(m.items[1])).toEqual(["black"]); // an empty colour is not one the item comes in
    expect(colorLeft(m.items[0], "white")).toBe(false);
    expect(itemLeft(m.items[1])).toBe(true);
    expect(m.tier).toBeNull();
    expect(m.bank).toBeNull();
    expect(m.orders).toBeNull();
    expect(m.vatNo).toBe("");
    expect(m.chart).toBeNull();
    expect(merchOn(m)).toBe(true);
    expect(merchOn(readMerch({ ...PUBLIC, open: false }))).toBe(false);
    expect(merchOn(null)).toBe(false);
    expect(readMerch(null)).toBeNull();
    expect(readMerch({ open: true })).toBeNull();
  });

  it("reads customer_merch: the rider's tier and own prices, the bank details and their orders newest first", () => {
    const m = readMerch({
      ...PUBLIC, tier: "attendee", units: { tee: 82.5, hoodie: 137.5 }, vat_no: "300000000000003",
      bank: { bank_name: "Alinma Bank", bank_name_ar: "مصرف الإنماء", beneficiary: "Altnql Aldqyq Almhdwdt Company", beneficiary_ar: "شركة التنقل الدقيق المحدودة", iban: "SA82 0500 0068 2062 0017 5000", account_no: "68206200175000" },
      orders: [
        { ref: "MK-1111", lines: [{ item: "tee", color: "black", size: "M", qty: 2, unit: 82.5 }], total: 165, pickup: "ktri", status: "approved", created_at: "2026-12-02T08:00:00Z", reply: null },
        { ref: "MK-2222", lines: JSON.stringify([{ item: "hoodie", color: "white", size: "XL", qty: 1, unit: 137.5 }]), total: "137.50", pickup: "jcc", status: "pending", created_at: "2026-12-02T10:00:00Z" },
        { ref: "MK-3333", lines: [], total: 1, pickup: "moon", status: "pending" }, // an unknown place: left out
      ],
    })!;
    expect(m.tier).toBe("attendee");
    expect(tierKind(m.tier)).toBe("event");
    expect(tierKind("member")).toBe("member");
    expect(tierKind("full")).toBeNull();
    expect(m.items.map((x) => x.unit)).toEqual([82.5, 137.5]);
    expect(m.bank).toEqual({ bank: "Alinma Bank", bankAr: "مصرف الإنماء", beneficiary: "Altnql Aldqyq Almhdwdt Company", beneficiaryAr: "شركة التنقل الدقيق المحدودة", iban: "SA8205000068206200175000", accountNo: "68206200175000" });
    expect(m.orders!.map((o) => [o.ref, o.status, o.total, o.lines.length])).toEqual([["MK-2222", "pending", 137.5, 1], ["MK-1111", "approved", 165, 1]]);
    expect(m.vatNo).toBe("300000000000003");
    // the account menu keeps its row while an order waits or is reserved
    expect(hasLiveOrder(m)).toBe(true);
    expect(hasLiveOrder({ ...m, orders: m.orders!.map((o) => ({ ...o, status: "handed" as const })) })).toBe(false);
    expect(hasLiveOrder(readMerch(PUBLIC))).toBe(false);
    // the size chart: staff's free text per size, none until they fill it in
    expect(readMerch({ ...PUBLIC, size_chart: { tee: { S: "Chest 50 cm", M: "" }, hoodie: null } })!.chart).toEqual({ tee: { S: "Chest 50 cm" } });
    // whether the database compares an order's total (2026-12-25): a copy from before says nothing
    expect(m).not.toHaveProperty("checksTotal");
    expect(readMerch({ ...PUBLIC, checks_total: true })!.checksTotal).toBe(true);
    // the route's answer, already read, is taken as it is
    expect(asMerch(m)).toBe(m);
    expect(asMerch(PUBLIC)).not.toBeNull();
    expect(asMerch({ items: [] })).toBeNull();
    // the own price on the item itself works too
    expect(readMerch({ ...PUBLIC, tier: "member", items: [{ ...PUBLIC.items[0], unit: 132 }] })!.items[0].unit).toBe(132);
  });

  it("takes each item's colours and sizes from its stock, in order, before and after the white hoodie and the new sizes (2026-12-02)", () => {
    // after the migration: the T-shirt XS to 2XL in black and white, the hoodie S to 3XL in black only
    const after = readMerch({ ...PUBLIC, items: [
      { ...PUBLIC.items[0], sizes: { white: { "2XL": true, XS: false, S: true }, black: { XS: true, S: false, M: true, L: true, XL: true, "2XL": false } } },
      { ...PUBLIC.items[1], sizes: { black: { "3XL": true, S: false, M: true, L: false, XL: false, "2XL": true } } },
    ] })!;
    const [tee, hoodie] = after.items;
    expect(colorsOf(tee)).toEqual(["black", "white"]);
    expect(sizesFor(tee, "black")).toEqual(["XS", "S", "M", "L", "XL", "2XL"]);
    expect(sizesFor(tee, "white")).toEqual(["XS", "S", "2XL"]);
    expect(colorsOf(hoodie)).toEqual(["black"]);
    expect(sizesFor(hoodie, "black")).toEqual(["S", "M", "L", "XL", "2XL", "3XL"]);
    expect(sizesFor(hoodie, "white")).toEqual([]);
    // a colour or size it does not come in is never in stock, and nothing throws
    expect(inStockAt(hoodie, "white", "M")).toBe(false);
    expect(colorLeft(hoodie, "white")).toBe(false);
    expect(inStockAt(hoodie, "black", "3XL")).toBe(true);
    expect(inStockAt(tee, "black", "3XL")).toBe(false);
    // a cart line for a white hoodie (added before the change) reads as sold out
    expect(soldOutLines([{ item: "hoodie", color: "white", size: "M", qty: 1 }], after.items)).toHaveLength(1);
    // before the migration: the white hoodie still listed, all at 0 - shown, sold out
    const before = readMerch({ ...PUBLIC, items: [{ ...PUBLIC.items[1], sizes: { black: { S: 1 }, white: { S: 0, M: 0, L: 0, XL: 0, "2XL": 0 } } }] })!;
    expect(colorsOf(before.items[0])).toEqual(["black", "white"]);
    expect(colorLeft(before.items[0], "white")).toBe(false);
    expect(readMerch({ ...PUBLIC, size_chart: { hoodie: { "3XL": "Chest 66 cm" }, tee: { XS: "Chest 46 cm" } } })!.chart).toEqual({ hoodie: { "3XL": "Chest 66 cm" }, tee: { XS: "Chest 46 cm" } });
  });

  it("shows the IBAN in groups of four", () => {
    expect(ibanGroups("SA8205000068206200175000")).toBe("SA82 0500 0068 2062 0017 5000");
  });
});

describe("the order in the browser", () => {
  const m = readMerch({ ...PUBLIC, tier: "member", units: { tee: 132, hoodie: 220 } })!;
  it("adds to a line of the same item, colour and size (10 at most), else a new one (20 at most), and totals at the rider's prices", () => {
    let c: CartLine[] = [];
    c = addLine(c, { item: "tee", color: "black", size: "M", qty: 2 });
    c = addLine(c, { item: "tee", color: "black", size: "M", qty: 9 });
    expect(c).toEqual([{ item: "tee", color: "black", size: "M", qty: 10 }]);
    c = addLine(c, { item: "hoodie", color: "black", size: "M", qty: 1 });
    expect(cartTotal(c, m.items)).toBe(10 * 132 + 220);
    expect(setQty(c, 0, 0)).toEqual([{ item: "hoodie", color: "black", size: "M", qty: 1 }]);
    let many: CartLine[] = [];
    for (let i = 0; i < 25; i++) many = addLine(many, { item: `i${String.fromCharCode(97 + i)}x`, color: "black", size: "S", qty: 1 });
    expect(many).toHaveLength(20);
    // a size that sold out since it was added
    expect(soldOutLines([{ item: "tee", color: "black", size: "L", qty: 1 }, ...c], m.items)).toEqual([{ item: "tee", color: "black", size: "L", qty: 1 }]);
  });
});

describe("the route's checks", () => {
  const ok = { lines: [{ item: "tee", color: "black", size: "M", qty: 2, unit: 1 }], pickup: "branch", proof: PDF, proofName: "receipt\u0007.pdf" };
  it("takes 1 to 20 lines of 1 to 10, a known place and a receipt, and never a price", () => {
    expect(orderBody(ok)).toEqual({ lines: [{ item: "tee", color: "black", size: "M", qty: 2 }], pickup: "branch", proof: PDF, proofName: "receipt.pdf", ref: null, total: null });
    // the total the page showed, posted only when the database compares it (2026-12-25)
    expect(orderBody({ ...ok, total: 165 })?.total).toBe(165);
    expect(orderBody({ ...ok, total: "165" })?.total).toBeNull();
    // the reference the page made for the transfer note, when it is one
    expect(orderBody({ ...ok, ref: "MK-4K7Q" })?.ref).toBe("MK-4K7Q");
    expect(orderBody({ ...ok, ref: "MK-4K0Q" })?.ref).toBeNull(); // 0 is never in one
    expect(newRef(() => 0)).toBe("MK2222");
    expect(proposedRef("MK4K7Q")).toBe("MK4K7Q");
    expect(proposedRef(newRef())).not.toBeNull();
    expect(orderBody({ ...ok, proof: undefined })).toBeNull(); // the receipt is required
    expect(orderBody({ ...ok, proof: "data:text/plain;base64,AAAA" })).toBeNull();
    expect(orderBody({ ...ok, pickup: "home" })).toBeNull();
    expect(orderBody({ ...ok, lines: [] })).toBeNull();
    expect(orderBody({ ...ok, lines: [{ ...ok.lines[0], qty: 11 }] })).toBeNull();
    expect(orderBody({ ...ok, lines: [{ ...ok.lines[0], qty: 1.5 }] })).toBeNull();
    expect(orderBody({ ...ok, lines: [{ ...ok.lines[0], size: "4XL" }] })).toBeNull();
    expect(orderBody({ ...ok, lines: [{ ...ok.lines[0], item: "hoodie", size: "3XL" }] })?.lines[0].size).toBe("3XL");
    expect(orderBody({ ...ok, lines: [{ ...ok.lines[0], color: "red" }] })).toBeNull();
    expect(orderBody({ ...ok, lines: Array.from({ length: 21 }, () => ok.lines[0]) })).toBeNull();
    expect(refOf(" mk-4821 ")).toBe("MK-4821");
    expect(refOf("MK 4821; drop")).toBeNull();
  });

  it("names the database's refusals, from an answer or a raised message", () => {
    expect(merchRefusal({ ok: false, error: "token" })).toBe("signin");
    for (const e of ["closed", "stock", "proof", "reused", "ref", "pickup", "limit"]) expect(merchRefusal({ ok: false, error: e })).toBe(e);
    expect(merchRefusal({ ok: false, error: "price", total: 190 })).toBe("price");
    expect(merchRefusal(null, "price")).toBe("generic"); // from an answer alone
    expect(merchRefusal({ ok: false, error: "state" })).toBe("gone");
    expect(merchRefusal(null, "reused")).toBe("reused");
    expect(merchRefusal(null, "BAD_TOKEN")).toBe("signin");
    expect(merchRefusal(null, "something else")).toBe("generic");
    expect(stockLines({ ok: false, error: "stock", lines: [{ item: "tee", color: "white", size: "S" }] })).toEqual([{ item: "tee", color: "white", size: "S" }]);
  });

  it("keeps the pop-up's mark per device before sign-in and per account after", () => {
    expect(popKey(null)).toBe("mm_merch_pop");
    expect(popKey("abc")).toBe("mm_merch_pop_abc");
  });
});

describe("the collection's words", () => {
  it("has every text in every language, MMC x KAUST in the title, {0} kept, three return rules, Latin digits", () => {
    const keys = Object.keys(MERCH_WORDS.en).sort();
    for (const l of LOCALE_CODES) {
      const w = MERCH_WORDS[l as keyof typeof MERCH_WORDS];
      expect(Object.keys(w).sort(), l).toEqual(keys);
      for (const [k, v] of Object.entries(w)) expect(v.trim(), `${l}.${k}`).not.toBe("");
      expect(w.title, l).toContain("MMC x KAUST");
      expect(w.memberLine, l).toContain("{0}");
      expect(w.sent, l).toContain("{0}");
      expect(w.eLimit, l).toMatch(/3/);
      expect(w.returnsTxt.split("\n"), l).toHaveLength(3);
      expect(w.returnsTxt, l).toMatch(/7/);
      expect(Object.values(w).join(" "), l).not.toMatch(/[٠-٩۰-۹०-९০-৯]/);
    }
  });
});

describe("an order that takes no more, and an order kept across a sign-in (full review 2026-12-24)", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("refuses a line that would pass 10 of one colour and size, or a 21st line, and lets the rest in", async () => {
    const { addRefused } = await import("../merch");
    const cart: Parameters<typeof addLine>[0] = [{ item: "tee", color: "black", size: "M", qty: 8 }];
    expect(addRefused(cart, { item: "tee", color: "black", size: "M", qty: 5 })).toBe("qty");
    expect(addRefused(cart, { item: "tee", color: "black", size: "M", qty: 2 })).toBeNull();
    expect(addRefused(cart, { item: "tee", color: "white", size: "M", qty: 10 })).toBeNull();
    let many: typeof cart = [];
    for (let i = 0; i < 20; i++) many = addLine(many, { item: `i${String.fromCharCode(97 + i)}x`, color: "black", size: "S", qty: 1 });
    expect(many).toHaveLength(20);
    expect(addRefused(many, { item: "tee", color: "black", size: "M", qty: 1 })).toBe("full");
    expect(addRefused(many, { ...many[0], qty: 1 })).toBeNull();
  });
  it("reads a kept order back whole, with the same reference, and nothing from a text that is not one", async () => {
    const { readDraft, newRef: mk } = await import("../merch");
    const ref = mk(), proof = { url: "data:image/jpeg;base64,AAAA", kind: "image", name: "r.jpg" }, at = Date.UTC(2026, 11, 25, 9);
    const text = (x: object) => JSON.stringify({ who: "k1", at, lines: [{ item: "tee", color: "black", size: "M", qty: 3 }], pickup: "branch", ref, proof, ...x });
    expect(readDraft(text({}), "k1", at + 5_000)).toEqual({ lines: [{ item: "tee", color: "black", size: "M", qty: 3 }], pickup: "branch", ref, proof });
    expect(readDraft(text({ pickup: "moon", ref: "X", proof: { url: "javascript:1" } }), "k1", at))
      .toEqual({ lines: [{ item: "tee", color: "black", size: "M", qty: 3 }], pickup: null, ref: "", proof: null });
    for (const bad of [null, "", "{", "[]", text({ lines: [] }), text({ lines: [{ item: "tee", color: "black", size: "M", qty: 11 }] }), text({ lines: [{ item: "tee", color: "pink", size: "M", qty: 1 }] })]) {
      expect(readDraft(bad, "k1", at), String(bad)).toBeNull();
    }
  });
  // After the review of 2026-12-25: whoever signed in next on the tab was given the order, with a stranger's bank receipt.
  it("gives a kept order back only to the account that wrote it, and only within the hour", async () => {
    const { readDraft } = await import("../merch");
    const at = Date.UTC(2026, 11, 25, 9);
    const text = (x: object) => JSON.stringify({ who: "k1", at, lines: [{ item: "tee", color: "black", size: "M", qty: 1 }], pickup: "branch", ref: "", ...x });
    expect(readDraft(text({}), "k1", at + 60 * 60_000)?.lines).toHaveLength(1);
    expect(readDraft(text({}), "k1", at + 60 * 60_000 + 1)).toBeNull();
    expect(readDraft(text({}), "k2", at)).toBeNull();
    expect(readDraft(text({ who: "" }), "", at)).toBeNull();
    for (const old of [text({ who: undefined }), text({ at: undefined })]) expect(readDraft(old, "k1", at), old).toBeNull(); // kept by the page before this
  });
  // After the second reading of 2026-12-25: a page that could not be read took the order out of the tab, had no items to match
  // its lines with and lost it, with the receipt and the reference already in the transfer's note.
  it("leaves a kept order in the tab while the page cannot be read, and takes it out for the page that can", () => {
    const order = JSON.stringify({ who: "k1", at: Date.now(), lines: [{ item: "tee", color: "black", size: "M", qty: 1 }], pickup: "branch", ref: "MK4K7Q" });
    const store = new Map([[MERCH_KEPT, order]]);
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, removeItem: (k: string) => void store.delete(k) });
    vi.stubGlobal("requestAnimationFrame", (frame: () => void) => { frame(); return 0; });
    const open = (merch: ReturnType<typeof readMerch>) => {
      effects.length = 0;
      const html = renderToStaticMarkup(createElement(Merch, { locale: "en", merch, signedIn: true, who: "k1" }));
      for (const run of effects) run();
      return html;
    };
    expect(open(null)).toContain(MERCH_WORDS.en.loadErr);
    expect(store.get(MERCH_KEPT)).toBe(order);
    expect(open(readMerch(PUBLIC))).toContain(MERCH_WORDS.en.tee);
    expect(store.has(MERCH_KEPT)).toBe(false);
  });
});
