// A custom bike design: its state, the short code that carries it in a link (?d=...), its price, and the order it
// becomes - split in two as the brief asks: the factory order (design, customization, components) and the
// MicroMobility order (accessories, supplied locally). Pure functions: the page, the tests and the request all use them.
import {
  ACCESSORIES, BARS, BASE_PRICE, CUSTOM_PAINT_PRICE, FINISHES, GROUPSETS, NAME_MAX, NAME_PRICE, PART_COLOR_PRICE, PATTERNS, PRESETS, SADDLES, SADDLE_COLORS,
  SCHEMES, SIZES, STRIPES, TAPE_COLORS, TYRES, WHEELSETS, colorOf, isColor, type Opt, type Preset, type Price, type Scheme,
} from "./config";
import type { DesignerText } from "@/components/designer/Designer.text";

export type Design = {
  model: "da54";
  /** A MicroMobility design ("" for the customer's own): its paint, logos and graphics are locked. */
  preset: string;
  size: string;
  scheme: Scheme;
  /** Frame; fork (and rear stays when two-tone); rear stays (three colours). */
  c1: string; c2: string; c3: string;
  pattern: string; pc: string;
  finish: string;
  /** ALVAS logo colour and where it sits; the DA54 mark and its colour. */
  la: string; lDown: boolean; lFork: boolean;
  ld: string; lModel: boolean;
  stripes: string; sc: string;
  name: string;
  groupset: string; wheels: string; tyres: string; saddle: string; saddleColor: string; bar: string; tape: string;
  acc: string[];
};

/** The bike in the photos: white, black logos, Shimano 105, HELUX DD5. */
export const STOCK: Design = {
  model: "da54", preset: "", size: "M", scheme: "one", c1: "white", c2: "white", c3: "white", pattern: "none", pc: "blk", finish: "gloss",
  la: "blk", lDown: true, lFork: true, ld: "blk", lModel: true, stripes: "none", sc: "blk", name: "",
  groupset: "105", wheels: "dd5", tyres: "us", saddle: "alvas", saddleColor: "blk", bar: "400", tape: "blk", acc: [],
};

export const presetOf = (id: string): Preset | null => PRESETS.find((p) => p.id === id) ?? null;

const has = (list: readonly { id: string }[], id: unknown): id is string => typeof id === "string" && list.some((o) => o.id === id);
const col = (v: unknown, d: string) => (typeof v === "string" && isColor(v) ? v : d);
const flag = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

/** A name for the top tube as the factory can print it: letters, digits and spaces, at most NAME_MAX characters. */
export function cleanDecal(raw: string): string {
  return raw.replace(/[^\p{L}\p{M}\p{N} .]/gu, "").replace(/\s+/g, " ").trimStart().slice(0, NAME_MAX);
}

/** Any object as a design the catalogue allows: an unknown or missing choice falls back to the stock bike's, a preset's
 *  locked choices are put back, and the ALVAS logo keeps at least one place. */
export function sanitize(raw: Partial<Record<keyof Design, unknown>> | null | undefined): Design {
  const r = raw ?? {};
  const d: Design = {
    model: "da54",
    preset: has(PRESETS, r.preset) ? r.preset : "",
    size: typeof r.size === "string" && (SIZES as readonly string[]).includes(r.size) ? r.size : STOCK.size,
    scheme: typeof r.scheme === "string" && (SCHEMES as readonly string[]).includes(r.scheme) ? (r.scheme as Scheme) : STOCK.scheme,
    c1: col(r.c1, STOCK.c1), c2: col(r.c2, STOCK.c2), c3: col(r.c3, STOCK.c3),
    pattern: has(PATTERNS, r.pattern) ? r.pattern : STOCK.pattern, pc: col(r.pc, STOCK.pc),
    finish: has(FINISHES, r.finish) ? r.finish : STOCK.finish,
    la: col(r.la, STOCK.la), lDown: flag(r.lDown, true), lFork: flag(r.lFork, true),
    ld: col(r.ld, STOCK.ld), lModel: flag(r.lModel, true),
    stripes: has(STRIPES, r.stripes) ? r.stripes : STOCK.stripes, sc: col(r.sc, STOCK.sc),
    name: typeof r.name === "string" ? cleanDecal(r.name).trimEnd() : "",
    groupset: has(GROUPSETS, r.groupset) ? r.groupset : STOCK.groupset,
    wheels: has(WHEELSETS, r.wheels) ? r.wheels : STOCK.wheels,
    tyres: has(TYRES, r.tyres) ? r.tyres : STOCK.tyres,
    saddle: has(SADDLES, r.saddle) ? r.saddle : STOCK.saddle,
    saddleColor: typeof r.saddleColor === "string" && SADDLE_COLORS.includes(r.saddleColor) ? r.saddleColor : STOCK.saddleColor,
    bar: has(BARS, r.bar) ? r.bar : STOCK.bar,
    tape: typeof r.tape === "string" && TAPE_COLORS.includes(r.tape) ? r.tape : STOCK.tape,
    acc: Array.isArray(r.acc) ? ACCESSORIES.map((a) => a.id).filter((id) => (r.acc as unknown[]).includes(id)) : [],
  };
  if (!d.lDown && !d.lFork) d.lDown = true;
  const p = presetOf(d.preset);
  if (p) {
    Object.assign(d, p.set);
    if (!p.open.includes("name")) d.name = "";
  }
  return d;
}

/** Whether the customer may change this part of the design (a preset opens only what it lists). */
export function isOpen(d: Design, what: "paint" | "size" | "parts" | "accessories" | "name"): boolean {
  const p = presetOf(d.preset);
  if (!p) return true;
  return what !== "paint" && p.open.includes(what);
}

// ── The code in a link ──
// "1" then the choices in a fixed order, joined by dots; every id is letters and digits. The name travels as base64url.
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
  } catch { return ""; }
};
const bit = (b: boolean) => (b ? "1" : "0");

export function encode(d: Design): string {
  return ["1", d.model, d.preset || "0", d.size, d.scheme, d.c1, d.c2, d.c3, d.pattern, d.pc, d.finish, d.la, bit(d.lDown) + bit(d.lFork) + bit(d.lModel), d.ld,
    d.stripes, d.sc, d.name ? b64(d.name) : "0", d.groupset, d.wheels, d.tyres, d.saddle, d.saddleColor, d.bar, d.tape, d.acc.length ? d.acc.join("_") : "0"].join(".");
}

/** A link's code as a design; anything unreadable gives the stock bike. */
export function decode(code: string | null | undefined): Design {
  if (!code || code.length > 600 || !/^[A-Za-z0-9._~-]+$/.test(code)) return sanitize(null);
  const f = code.split(".");
  if (f[0] !== "1" || f.length < 25) return sanitize(null);
  const flags = f[12] ?? "";
  return sanitize({
    preset: f[2] === "0" ? "" : f[2], size: f[3], scheme: f[4], c1: f[5], c2: f[6], c3: f[7], pattern: f[8], pc: f[9], finish: f[10], la: f[11],
    lDown: flags[0] !== "0", lFork: flags[1] !== "0", lModel: flags[2] !== "0", ld: f[13], stripes: f[14], sc: f[15], name: f[16] === "0" ? "" : unb64(f[16]),
    groupset: f[17], wheels: f[18], tyres: f[19], saddle: f[20], saddleColor: f[21], bar: f[22], tape: f[23], acc: f[24] === "0" ? [] : f[24].split("_"),
  });
}

// ── The order ──
/** One line of an order: what it is, what was chosen, its price (null: priced in the quote), and the Pantone
 *  reference when the choice is a colour. */
export type Line = { k: string; v: string; p: Price; pantone?: string };
export type Order = { factory: Line[]; shop: Line[]; factoryTotal: number; shopTotal: number; total: number; open: boolean };

/** A choice's price: null stays null (not priced yet), which `??` would have turned into free. */
const priceOf = (list: readonly Opt[], id: string): Price => { const o = list.find((x) => x.id === id); return o ? o.price : 0; };
const nameOf = (list: readonly { id: string; name?: string }[], id: string) => list.find((o) => o.id === id)?.name ?? id;
const paintIsStock = (d: Design) => d.scheme === "one" && d.c1 === STOCK.c1 && d.pattern === "none" && d.finish === STOCK.finish && d.la === STOCK.la && d.ld === STOCK.ld && d.lDown && d.lFork && d.lModel;

/** The design as its two orders, in the words of `t` (the page's language for the customer, English for staff). */
export function order(d: Design, t: DesignerText): Order {
  const preset = presetOf(d.preset);
  const paint = (k: string, id: string, p: Price = 0): Line => ({ k, v: colorOf(id).name, p, pantone: colorOf(id).code });
  const f: Line[] = [{ k: t.ln.model, v: t.bike, p: BASE_PRICE }];
  if (preset) f.push({ k: t.ln.preset, v: t.presetNames[preset.id as keyof typeof t.presetNames] ?? preset.id, p: preset.price });
  f.push({ k: t.ln.size, v: d.size, p: 0 });
  const custom: Price = preset || paintIsStock(d) ? 0 : CUSTOM_PAINT_PRICE;
  if (d.scheme === "one") f.push(paint(t.ln.paintAll, d.c1, custom));
  else if (d.scheme === "two") f.push(paint(t.ln.paintMain, d.c1, custom), paint(t.ln.paintForkRear, d.c2));
  else f.push(paint(t.ln.paintMain, d.c1, custom), paint(t.ln.paintFork, d.c2), paint(t.ln.paintRear, d.c3));
  if (d.pattern !== "none") f.push({ k: t.ln.pattern, v: `${t.patterns[d.pattern as keyof typeof t.patterns]} · ${colorOf(d.pc).name}`, p: preset ? 0 : priceOf(PATTERNS, d.pattern), pantone: colorOf(d.pc).code });
  f.push({ k: t.ln.finish, v: t.finishes[d.finish as keyof typeof t.finishes], p: preset ? 0 : priceOf(FINISHES, d.finish) });
  const where = d.lDown && d.lFork ? t.downAndFork : d.lDown ? t.placeDown : t.placeFork;
  f.push({ k: t.ln.logoAlvas, v: `${where} · ${colorOf(d.la).name}`, p: 0, pantone: colorOf(d.la).code });
  f.push(d.lModel ? { k: t.ln.logoModel, v: colorOf(d.ld).name, p: 0, pantone: colorOf(d.ld).code } : { k: t.ln.logoModel, v: t.none, p: 0 });
  if (d.stripes !== "none") f.push({ k: t.ln.stripes, v: `${t.stripeOpts[d.stripes as keyof typeof t.stripeOpts]} · ${colorOf(d.sc).name}`, p: preset ? 0 : priceOf(STRIPES, d.stripes), pantone: colorOf(d.sc).code });
  if (d.name) f.push({ k: t.ln.name, v: d.name, p: NAME_PRICE });
  f.push({ k: t.ln.groupset, v: nameOf(GROUPSETS, d.groupset), p: priceOf(GROUPSETS, d.groupset) });
  f.push({ k: t.ln.wheels, v: nameOf(WHEELSETS, d.wheels), p: priceOf(WHEELSETS, d.wheels) });
  f.push({ k: t.ln.tyres, v: nameOf(TYRES, d.tyres), p: priceOf(TYRES, d.tyres) });
  const partColor = (id: string, stock: string): Price => (id === stock || preset ? 0 : PART_COLOR_PRICE);
  f.push({ k: t.ln.saddle, v: `${nameOf(SADDLES, d.saddle)} · ${colorOf(d.saddleColor).name}`, p: add(priceOf(SADDLES, d.saddle), partColor(d.saddleColor, STOCK.saddleColor)) });
  f.push({ k: t.ln.bar, v: t.mm(d.bar), p: priceOf(BARS, d.bar) });
  f.push({ k: t.ln.tape, v: colorOf(d.tape).name, p: partColor(d.tape, STOCK.tape) });
  const s: Line[] = d.acc.map((id) => {
    const a = ACCESSORIES.find((x) => x.id === id);
    return { k: a?.name ?? t.acc[id as keyof typeof t.acc] ?? id, v: "", p: a?.price ?? null };
  });
  const sum = (ls: Line[]) => ls.reduce((n, l) => n + (l.p ?? 0), 0);
  const factoryTotal = sum(f), shopTotal = sum(s);
  return { factory: f, shop: s, factoryTotal, shopTotal, total: factoryTotal + shopTotal, open: [...f, ...s].some((l) => l.p === null) };
}
/** Two prices together: not priced yet if either is. */
function add(a: Price, b: Price): Price { return a === null || b === null ? null : a + b; }

/** What the request sends (custom_bike_request): the design, its code, and the two orders in English. A line that is
 *  not priced yet travels with price 0 and the words "in quote" in its value's place for staff. */
export function requestPayload(d: Design, en: DesignerText) {
  const o = order(d, en);
  const line = (l: Line) => ({ k: l.k.slice(0, 60), v: (l.p === null ? `${l.v}${l.v ? " " : ""}(price in quote)` : l.v).slice(0, 160), p: l.p ?? 0, ...(l.pantone ? { pantone: l.pantone } : {}) });
  return { model: d.model, code: encode(d), design: d, factory: o.factory.map(line), shop: o.shop.map(line), factory_total: o.factoryTotal, shop_total: o.shopTotal };
}
