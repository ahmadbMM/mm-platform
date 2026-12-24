import { describe, expect, it } from "vitest";
import { paySettings } from "../pay/settings";
import { storeOf } from "../store-core";
import {
  cartGoods, freeDeliveryLeft, freeDeliveryOver, inBlocks, kitsOf, marketQuery, marketSummary, onShelf, pickupCode, PRE_OWNED_HREF, preOwnedRecord,
  priceMap, productMatches, rentHref, rideHref, searchCount, searchWords, stepDays, tabbyFits, tabbyLineFor, tabbyLineOn, marketOn, warrantyUntil,
} from "../store-r2";
import { stepOfField, stepsFor } from "../store-checkout";
import { T as R2 } from "../../components/store/r2.text";

// Store + Marketplace round 2 (owner picks 2026-12-01), the store's side: the new product fields read as absent until the
// database has them, and the rules behind G02-G06, B04, B05-C, ST01, ST06-ST09, ST11, ST13, ST15 and the shell's search.
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number, slug: string, x: Record<string, unknown> = {}) => ({
  id: U(n), slug, category: "accessories", brand: null, name_en: slug.toUpperCase(), name_ar: null, tagline_en: null, tagline_ar: null,
  description_en: null, description_ar: null, specs: [], images: [`/media/store/${slug}/1.webp`], price: 100, compare_at: null, ship_ksa: true, sort: n,
  created_at: "2026-11-01T00:00:00Z", ...x,
});
const v = (n: number, pid: number, x: Record<string, unknown> = {}) => ({ id: U(100 + n), product_id: U(pid), size: null, color_en: null, color_ar: null, color_hex: null, price: null, stock: 5, sort: n, ...x });

const STORE = storeOf(
  [
    row(1, "rival", { category: "bikes", brand: "Alvas", name_en: "Alvas Rival 2", price: 4200, ex_rental: true, grade: "good", rentals_count: 14, serviced_on: "2026-11-12",
      checklist: [{ en: "Brakes bled", ar: "تنظيف الفرامل" }, { en: "" }, "x"], rental_type: "Road", kit: false }),
    row(2, "helmet", { brand: "Giro", name_en: "Giro Register helmet", tags: ["mips"], kit: true }),
    row(3, "nophoto", { images: [] }),
    row(4, "strom", { category: "bikes", price: 9000, grade: "perfect", rentals_count: -2, rental_type: "<script>" }),
  ],
  [v(1, 1, { size: "M" }), v(2, 2, { price: 120 }), v(3, 3), v(4, 4)],
);
const P = (slug: string) => STORE.products.find((p) => p.slug === slug)!;

describe("the round 2 product fields (SPEC contract item 13)", () => {
  it("reads an ex-rental product as certified pre-owned, with its grade, record, checklist, rental type and kit mark", () => {
    const r = P("rival");
    expect(r.condition).toBe("certified");
    expect(r.grade).toBe("good");
    expect(r.rentals_count).toBe(14);
    expect(r.serviced_on).toBe("2026-11-12");
    expect(r.checklist).toEqual([{ en: "Brakes bled", ar: "تنظيف الفرامل" }]);
    expect(r.rental_type).toBe("Road");
    expect(P("helmet").kit).toBe(true);
  });
  it("reads a database without the columns as products without them (every feature hidden)", () => {
    const h = storeOf([row(9, "old")], []).products[0];
    expect([h.grade, h.rentals_count, h.serviced_on, h.rental_type, h.kit, h.checklist, h.condition]).toEqual([null, null, null, null, false, [], "new"]);
  });
  it("drops a value of the wrong shape, never the product", () => {
    const s = P("strom");
    expect([s.grade, s.rentals_count]).toEqual([null, null]);
    expect(rideHref(s)).toBeNull(); // a rental type the booking app cannot have
  });
});

describe("the shelf and the list's blocks (G03, G04, G06)", () => {
  it("lists only the products with a photo; one without keeps its own page", () => {
    expect(onShelf(STORE.products).map((p) => p.slug)).toEqual(["rival", "helmet", "strom"]);
    expect(STORE.products.some((p) => p.slug === "nophoto")).toBe(true);
  });
  it("puts the bikes in a block of their own, before the rest, each in the list's order", () => {
    const b = inBlocks(STORE.products, (p) => p.category === "bikes");
    expect(b.wide.map((p) => p.slug)).toEqual(["rival", "strom"]);
    expect(b.rest.map((p) => p.slug)).toEqual(["helmet", "nophoto"]);
  });
  it("gives the header's Pre-owned the store filtered to the certified products (B03-A)", () => {
    expect(PRE_OWNED_HREF).toBe("/store?condition=certified");
  });
  it("lists the kits staff flag (ST13)", () => {
    expect(kitsOf(STORE.products).map((p) => p.slug)).toEqual(["helmet"]);
  });
});

describe("free delivery (ST01, ST09)", () => {
  const pay = (freeOver: number | null, on = true) => paySettings({ "store.delivery": { jeddah: { on, fee: 30 }, ksa: { on: false }, freeOver } });
  it("is promised from store.delivery.freeOver, what checkout charges by, while anything is delivered", () => {
    expect(freeDeliveryOver(pay(500))).toBe(500);
    expect(freeDeliveryOver(pay(null))).toBeNull();
    expect(freeDeliveryOver(pay(500, false))).toBeNull(); // nothing is delivered
  });
  it("says what the cart still needs, and nothing once it has it", () => {
    expect(freeDeliveryLeft(500, 320.5)).toBe(179.5);
    expect(freeDeliveryLeft(500, 500)).toBeNull();
    expect(freeDeliveryLeft(null, 100)).toBeNull();
  });
});

describe("Tabby's line (ST06)", () => {
  it("wants staff's own line switch on top of Tabby", () => {
    expect(tabbyLineOn({})).toBe(false);
    expect(tabbyLineOn({ "store.tabby_line": true })).toBe(true);
    expect(tabbyLineOn({ "store.tabby_line": "true" })).toBe(false);
  });
  it("is drawn under a bike's price inside Tabby's range only", () => {
    expect(tabbyFits(4200)).toBe(true);
    expect(tabbyFits(9000)).toBe(false);
    expect(tabbyLineFor(P("rival"), true, 4200)).toBe(true);
    expect(tabbyLineFor(P("rival"), false, 4200)).toBe(false);
    expect(tabbyLineFor(P("strom"), true, 9000)).toBe(false);
    expect(tabbyLineFor(P("helmet"), true, 120)).toBe(false);
  });
});

describe("a pre-owned product's record (G02)", () => {
  const t = R2.en;
  it("says what staff said, each part only when said", () => {
    expect(preOwnedRecord(P("rival"), t, () => "Thu 12 Nov")).toBe("Rented 14 times · serviced Thu 12 Nov");
    expect(preOwnedRecord({ ...P("rival"), serviced_on: null }, t, () => "")).toBe("Rented 14 times");
    expect(preOwnedRecord({ ...P("rival"), rentals_count: 1 }, t, () => "x")).toBe("Rented once · serviced x");
    expect(preOwnedRecord(P("helmet"), t, () => "x")).toBe("");
  });
});

describe("the booking app's links (B04, ST11)", () => {
  it("opens the booking app's rental of the bike's type in the visitor's language", () => {
    expect(rentHref(P("rival"), "https://experiences.micromobility.sa/?x=1", "ar")).toBe("https://experiences.micromobility.sa/?rent=Road&lang=ar");
    expect(rentHref(P("rival"), "", "en")).toBe("https://experiences.micromobility.sa/?rent=Road&lang=en");
    expect(rentHref(P("helmet"), "https://experiences.micromobility.sa/", "en")).toBeNull();
  });
  it("tries a ride only on a bike staff gave a rental type", () => {
    expect(rideHref(P("rival"))).toBe("/experiences?bike_type=Road");
    expect(rideHref({ ...P("helmet"), rental_type: "Road" })).toBeNull();
    expect(rideHref({ ...P("rival"), rental_type: null })).toBeNull();
  });
});

describe("the Added pop-up's total (ST07)", () => {
  it("totals the cart from every variant's price, whatever page added it", () => {
    const m = priceMap(STORE.products);
    expect(m[U(101)]).toBe(4200);
    expect(m[U(102)]).toBe(120);
    expect(cartGoods([{ variant: U(101).toUpperCase(), qty: 1 }, { variant: U(102), qty: 2 }, { variant: U(999), qty: 1 }], m)).toBe(4440);
  });
  it("takes a starter set's saving off first, as the free-delivery mark is checked after it", () => {
    const m = { a: 400, b: 100, c: 50 };
    const sets = [{ products: [["a"], ["b"]], price: 450 }];
    expect(cartGoods([{ variant: "A", qty: 1 }, { variant: "b", qty: 1 }, { variant: "c", qty: 1 }], m, sets)).toBe(500);
    expect(cartGoods([{ variant: "a", qty: 2 }, { variant: "b", qty: 1 }], m, sets)).toBe(850);
    expect(cartGoods([{ variant: "a", qty: 1 }], m, sets)).toBe(400);
  });
});

describe("the order page (ST15)", () => {
  it("runs a bike's warranty its term from the day it was handed over, in Riyadh", () => {
    expect(warrantyUntil(P("rival"), "2026-11-30T22:30:00Z")).toBe("2027-12-01"); // 1 Dec in Riyadh, 12 months (pre-owned)
    expect(warrantyUntil({ condition: "new", warranty_months: null }, "2026-01-31T08:00:00Z")).toBe("2028-01-31");
    expect(warrantyUntil({ condition: "new", warranty_months: 25 }, "2026-01-31T08:00:00Z")).toBe("2028-02-29");
    expect(warrantyUntil(P("rival"), null)).toBeNull();
  });
  it("gives the pickup code the Wallet pass carries", () => {
    expect(pickupCode(1042, "abcdef123456")).toBe("MMO-1042-abcdef");
    expect(pickupCode(1042, null)).toBeNull();
  });
  it("dates each step by the first time the order reached it", () => {
    const ev = [{ status: "paid", at: "2026-11-01T10:00:00Z" }, { status: "preparing", at: "2026-11-02T10:00:00Z" }, { status: "delivered", at: "2026-11-04T10:00:00Z" }];
    expect(stepDays(ev, ["paid", "preparing", "ready", "collected"])).toEqual({ paid: "2026-11-01T10:00:00Z", preparing: "2026-11-02T10:00:00Z", ready: null, collected: "2026-11-04T10:00:00Z" });
  });
});

describe("checkout in three steps (ST08)", () => {
  it("is Contact, Pickup or delivery (with the address), Pay", () => {
    expect(stepsFor("pickup")).toEqual(["contact", "delivery", "review"]);
    expect(stepsFor("jeddah")).toEqual(["contact", "delivery", "review"]);
    expect(stepsFor("digital")).toEqual(["contact", "review"]);
    expect(stepOfField("district")).toBe("delivery");
    expect(stepOfField("district_unserved")).toBe("delivery");
  });
});

describe("the store's search for the shell (B09)", () => {
  it("finds a product when every word starts a word of it, never one off the shelf", () => {
    expect(searchWords("  Giro  REGISTER helmet helmet x ")).toEqual(["giro", "register", "helmet"]);
    expect(productMatches(P("helmet"), ["giro", "reg"])).toBe(true);
    expect(productMatches(P("helmet"), ["iro"])).toBe(false);
    expect(searchCount(STORE.products, "mips")).toBe(1);
    expect(searchCount(STORE.products, "nophoto")).toBe(0);
    expect(searchCount(STORE.products, "")).toBe(0);
  });
  it("reads accents and Arabic spellings as the header's search does", () => {
    const zefal = { brand: "Zéfal", name_en: "Crème pump", name_ar: "الخوذة دراجة ٥٤", tags: [] };
    expect(productMatches(zefal, searchWords("zefal"))).toBe(true);
    expect(productMatches(zefal, searchWords("Zéfal creme"))).toBe(true);
    expect(productMatches(zefal, searchWords("دراجه"))).toBe(true); // haa for taa marbuta
    expect(productMatches(zefal, searchWords("خوذة"))).toBe(true); // without the article
    expect(productMatches(zefal, searchWords("54"))).toBe(true); // Arabic digits
    expect(productMatches(zefal, searchWords("garmin"))).toBe(false);
  });
});

describe("the Marketplace line (B05-C)", () => {
  it("asks by the brand and the model's words", () => {
    expect(marketQuery(P("rival"))).toBe("alvas rival");
    expect(marketQuery({ brand: null, name_en: "DA54 MAX 2024", kind: "item" })).toBe("da54 max 2024");
    expect(marketQuery({ brand: "Giro", name_en: "Gift card", kind: "gift_card" })).toBe("");
  });
  it("says how many and from what price, nothing for none", () => {
    expect(marketSummary({ items: [{ price: 3100 }, { price: 2900 }], next: null })).toEqual({ n: 2, more: false, from: 2900 });
    expect(marketSummary({ items: [{ price: 3100 }], next: "123.4" })).toEqual({ n: 1, more: true, from: 3100 });
    expect(marketSummary({ items: [] })).toBeNull();
    // a reserved listing cannot be bought: not counted, and its price is not the "from"
    expect(marketSummary({ items: [{ price: 2900, status: "reserved" }, { price: 3400, status: "live" }], next: null })).toEqual({ n: 1, more: false, from: 3400 });
    expect(marketSummary({ items: [{ price: 2900, status: "reserved" }] })).toBeNull();
    expect(marketSummary(null)).toBeNull();
  });
  it("is drawn only while the Marketplace is on", () => {
    expect(marketOn({})).toBe(false);
    expect(marketOn({ "marketplace.on": true })).toBe(true);
  });
});
