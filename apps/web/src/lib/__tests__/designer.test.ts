import { describe, expect, it } from "vitest";
import { T } from "@/components/designer/Designer.text";
import { ACCESSORIES, ANGLES, BASE_PRICE, COLORS, FINISHES, GROUPSETS, PATTERNS, PRESETS, SADDLE_COLORS, STRIPES, TAPE_COLORS, colorOf, isColor } from "@/lib/designer/config";
import { STOCK, cleanDecal, decode, encode, isOpen, order, requestPayload, sanitize, type Design } from "@/lib/designer/design";
import { patternAt, prepare, render, rgb } from "@/lib/designer/paint";

// The custom bike designer (micromobility.sa/custom-bike): its catalogue, a design's code in a link, its two orders and
// their prices, what the request sends, and the repaint itself.

const FULL: Design = {
  ...STOCK, size: "L", scheme: "three", c1: "186", c2: "blk", c3: "white", pattern: "camo", pc: "5753", finish: "matte", la: "white", lDown: true, lFork: false,
  ld: "116", lModel: true, stripes: "two", sc: "116", name: "محمد Ali 7", groupset: "rival", wheels: "dd7", tyres: "gp", saddle: "alvasc", saddleColor: "white", bar: "420", tape: "186",
  acc: ["lights", "edge"],
};

describe("the designer's catalogue", () => {
  it("gives every colour its own id, a Pantone reference and a screen colour", () => {
    expect(new Set(COLORS.map((c) => c.id)).size).toBe(COLORS.length);
    for (const c of COLORS) {
      expect(c.id).toMatch(/^[a-z0-9]+$/);
      expect(c.code).toMatch(/^PANTONE \S/);
      expect(c.hex).toMatch(/^#[0-9A-F]{6}$/);
    }
    for (const id of [...SADDLE_COLORS, ...TAPE_COLORS]) expect(isColor(id)).toBe(true);
  });
  it("uses ids a link can carry: letters and digits only", () => {
    for (const list of [PATTERNS, FINISHES, STRIPES, GROUPSETS, PRESETS, ACCESSORIES]) for (const o of list) expect(o.id).toMatch(/^[a-z0-9]+$/);
  });
  it("names every choice in English and Arabic", () => {
    for (const t of [T.en, T.ar]) {
      for (const p of PATTERNS) expect(t.patterns[p.id as keyof typeof t.patterns]).toBeTruthy();
      for (const f of FINISHES) expect(t.finishes[f.id as keyof typeof t.finishes]).toBeTruthy();
      for (const s of STRIPES) expect(t.stripeOpts[s.id as keyof typeof t.stripeOpts]).toBeTruthy();
      for (const p of PRESETS) expect(t.presetNames[p.id as keyof typeof t.presetNames]).toBeTruthy();
      for (const a of ACCESSORIES) expect(a.name ?? t.acc[a.id as keyof typeof t.acc]).toBeTruthy();
      for (const a of ANGLES) expect(t.views[a.id]).toBeTruthy();
    }
  });
  it("keeps every preset a design the catalogue allows", () => {
    for (const p of PRESETS) {
      const d = sanitize({ preset: p.id });
      for (const [k, v] of Object.entries(p.set)) expect(d[k as keyof Design]).toBe(v);
    }
  });
});

describe("a design's code", () => {
  it("carries the whole design through a link and back", () => {
    expect(decode(encode(STOCK))).toEqual(STOCK);
    expect(decode(encode(FULL))).toEqual(FULL);
  });
  it("is made only of characters a link and the database accept, and stays short", () => {
    const code = encode({ ...FULL, name: "عععععععععععععععع".slice(0, 16), acc: ACCESSORIES.map((a) => a.id) });
    expect(code).toMatch(/^[A-Za-z0-9._~-]+$/);
    expect(code.length).toBeLessThanOrEqual(600);
  });
  it("opens the stock bike for anything it cannot read", () => {
    for (const bad of ["", null, undefined, "2.da54", "1.da54.0.M", "<script>", "1." + "x.".repeat(400)]) expect(decode(bad)).toEqual(STOCK);
  });
  it("replaces a choice the catalogue no longer has with the stock one", () => {
    const f = encode(FULL).split(".");
    f[5] = "nocolour"; f[17] = "campagnolo"; f[24] = "lights_teapot";
    const d = decode(f.join("."));
    expect(d.c1).toBe(STOCK.c1);
    expect(d.groupset).toBe(STOCK.groupset);
    expect(d.acc).toEqual(["lights"]);
    expect(d.c2).toBe(FULL.c2);
  });
});

describe("what a design may be", () => {
  it("keeps the ALVAS logo in at least one place", () => {
    const d = sanitize({ lDown: false, lFork: false });
    expect(d.lDown || d.lFork).toBe(true);
  });
  it("locks a preset's paint, logos and graphics, and opens only what the preset lists", () => {
    const d = sanitize({ ...FULL, preset: "night" });
    expect(d.c1).toBe("blk");
    expect(d.finish).toBe("matte");
    expect(d.name).toBe("");
    expect(d.groupset).toBe("rival"); // parts stay the customer's
    expect(d.acc).toEqual(["lights", "edge"]);
    expect(isOpen(d, "paint")).toBe(false);
    expect(isOpen(d, "parts")).toBe(true);
    expect(isOpen(d, "name")).toBe(false);
    expect(isOpen(STOCK, "paint")).toBe(true);
  });
  it("keeps a name the factory can print: letters, digits and spaces, sixteen at most", () => {
    expect(cleanDecal("  <b>Ali_K!</b> 7 ")).toBe("bAliKb 7 ");
    expect([...cleanDecal("a".repeat(40))].length).toBe(16);
    expect(sanitize({ name: "Sara  Ahmed " }).name).toBe("Sara Ahmed");
  });
});

describe("a design's two orders", () => {
  it("prices the stock bike at the store's price, with nothing left to quote", () => {
    const o = order(STOCK, T.en);
    expect(o.factoryTotal).toBe(BASE_PRICE);
    expect(o.shop).toEqual([]);
    expect(o.total).toBe(BASE_PRICE);
    expect(o.open).toBe(false);
  });
  it("adds a priced part and keeps accessories out of the factory order", () => {
    const o = order({ ...STOCK, groupset: "rival", acc: ["lights", "varia"] }, T.en);
    expect(o.factoryTotal).toBe(BASE_PRICE + 6869);
    expect(o.shop.map((l) => l.k)).toEqual(["Light set", "Garmin Varia RTL515"]);
    expect(o.shopTotal).toBe(240 + 799);
    expect(o.total).toBe(BASE_PRICE + 6869 + 240 + 799);
    expect(o.factory.some((l) => /Light|Garmin/.test(l.k))).toBe(false);
  });
  it("gives every painted part its Pantone reference", () => {
    const o = order(FULL, T.en);
    const by = (k: string) => o.factory.find((l) => l.k === k);
    expect(by("Frame colour")?.pantone).toBe("PANTONE 186 C");
    expect(by("Fork colour")?.pantone).toBe("PANTONE Black 6 C");
    expect(by("Rear stays colour")?.pantone).toBe(colorOf("white").code);
    expect(by("Pattern")?.pantone).toBe("PANTONE 5753 C");
    expect(by("ALVAS logo")).toMatchObject({ v: "Down tube · Bright White", pantone: colorOf("white").code });
    expect(by("DA54 mark")?.pantone).toBe("PANTONE 116 C");
    expect(by("Stripes")?.pantone).toBe("PANTONE 116 C");
    expect(by("Name on the top tube")?.v).toBe("محمد Ali 7");
    expect(o.open).toBe(true); // custom paint is priced in the quote
  });
  it("reads in the page's language", () => {
    expect(order(STOCK, T.ar).factory.map((l) => l.k)).toContain("مقاس الهيكل");
  });
});

describe("what the request sends", () => {
  it("fits custom_bike_request: its code, its design and its lines", () => {
    const p = requestPayload({ ...FULL, acc: ACCESSORIES.map((a) => a.id) }, T.en);
    expect(p.model).toBe("da54");
    expect(p.code).toMatch(/^[A-Za-z0-9._~-]{1,600}$/);
    expect(JSON.stringify(p.design).length).toBeLessThan(6000);
    expect(p.factory.length).toBeGreaterThan(0);
    expect(p.factory.length).toBeLessThanOrEqual(40);
    expect(p.shop.length).toBeLessThanOrEqual(30);
    for (const l of [...p.factory, ...p.shop]) {
      expect(l.k.length).toBeLessThanOrEqual(60);
      expect(l.v.length).toBeLessThanOrEqual(160);
      expect(typeof l.p).toBe("number");
      expect(`${l.k}${l.v}${l.pantone ?? ""}`).not.toMatch(/[<>`]/);
    }
    expect(p.factory_total).toBe(BASE_PRICE + 6869);
    expect(p.factory.find((l) => l.k === "Wheelset")?.v).toBe("HELUX DD7 Carbon (price in quote)");
  });
});

describe("the repaint", () => {
  // four pixels: backdrop; frame in full light; fork in half light; a down-tube logo on painted frame
  const px = (...v: number[][]) => Uint8ClampedArray.from(v.flat());
  const base = px([200, 205, 215, 255], [246, 246, 246, 255], [123, 123, 123, 255], [20, 20, 20, 255]);
  const a = px([0, 0, 0, 255], [255, 0, 246, 255], [255, 100, 123, 255], [255, 0, 246, 255]);
  const b = px([0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255], [255, 0, 0, 255]);
  const c = px([0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255]);
  const L = prepare(4, 1, base, a, b, c);
  const paint = (d: Partial<Design>) => { const out = new Uint8ClampedArray(16); render(L, sanitize({ ...STOCK, ...d }), ANGLES[0], out); return out; };

  it("leaves the backdrop alone and draws only where there is paint, a logo or a part", () => {
    expect([...L.idx]).toEqual([1, 2, 3]);
    expect([...paint({ c1: "186" }).slice(0, 4)]).toEqual([200, 205, 215, 255]);
  });
  it("lays a matte colour on the photo's shading: full light is the colour, shade is darker", () => {
    const out = paint({ c1: "186", finish: "matte", lDown: false });
    const [r, g, bl] = rgb(colorOf("186").hex);
    expect(Math.abs(out[4] - r)).toBeLessThanOrEqual(6);
    expect(out[5]).toBeLessThanOrEqual(g + 6);
    expect(out[6]).toBeLessThanOrEqual(bl + 6);
    expect(out[8]).toBeLessThan(out[4]); // the fork pixel is in shade
  });
  it("paints the fork its own colour when the design has two", () => {
    const one = paint({ c1: "186", finish: "matte" }), two = paint({ scheme: "two", c1: "186", c2: "300", finish: "matte" });
    expect(one[10]).toBeLessThan(one[8]); // red: little blue
    expect(two[10]).toBeGreaterThan(two[8]); // blue fork
  });
  it("draws a logo in its colour, and paint in its place when it is switched off", () => {
    const on = paint({ c1: "186", la: "white", finish: "matte" }), off = paint({ c1: "186", la: "white", lDown: false, lFork: true, finish: "matte" });
    expect([...on.slice(12, 15)]).toEqual(rgb(colorOf("white").hex));
    expect(Math.abs(off[12] - off[4])).toBeLessThanOrEqual(1);
  });
  it("keeps every pattern between the paint's colour and the pattern's", () => {
    for (const p of PATTERNS) for (let i = 0; i < 400; i++) {
      const v = patternAt(p.id, (i * 37) % 1600, (i * 91) % 1067, i / 400);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(patternAt("fade", 0, 0, 0)).toBe(0);
    expect(patternAt("fade", 0, 0, 1)).toBe(1);
  });
});
