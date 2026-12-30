import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { T100_HOME_LANGS, t100HomeWords } from "@/components/t100/T100Home.words";

// The T100 card is lettered with its own small cut of Archivo (scripts/t100-card-font.py), and the whole 88 KB file is fetched
// only for a letter the cut does not hold: so the card's own words must all be in it.
const web = resolve(__dirname, "../../..");
const css = readFileSync(resolve(web, "src/components/t100/t100-home.css"), "utf8");
const faces = [...css.matchAll(/@font-face \{ font-family: "Archivo T100";[^}]*font-weight: ([\d ]+); font-stretch: (\d+)%;[^}]*url\((\/fonts\/t100\/[a-z]+\.([0-9a-f]{8})\.woff2)\)[^}]*unicode-range: ([^;]+);/g)]
  .map(([, weight, width, url, sum, range]) => ({ weight, width, url, sum, holds: (c: number) => range.split(",").some((r) => { const [a, b = a] = r.trim().slice(2).split("-").map((x) => parseInt(x, 16)); return c >= a && c <= b; }) }));
const face = (width: string) => faces.find((f) => f.width === width)!;
/** The letters of a text the cut should hold: a script it was never drawn in has a face of its own on the page. */
const latin = (s: string) => [...s].map((c) => c.codePointAt(0)!).filter((c) => c < 0x250);

describe("the T100 card's lettering", () => {
  it("is three small files that exist, each named by what it holds", () => {
    expect(faces.map((f) => [f.width, f.weight])).toEqual([["125", "900"], ["100", "700 800"], ["84", "700"]]);
    let all = 0;
    for (const f of faces) {
      const file = resolve(web, `public${f.url}`);
      expect(existsSync(file), f.url).toBe(true);
      const body = readFileSync(file);
      expect(createHash("sha256").update(body).digest("hex").slice(0, 8), f.url).toBe(f.sum);
      all += body.length;
    }
    expect(all).toBeLessThan(30 * 1024);
    // a browser measures each line by the first face that holds the space: a cut without one had the whole file fetched for it
    for (const f of faces) expect(f.holds(0x20), f.url).toBe(true);
  });
  it("holds every letter of the card's words, in capitals where the card sets them so", () => {
    for (const l of T100_HOME_LANGS) {
      const w = t100HomeWords(l);
      for (const c of latin(`${w.title}${w.now}`.toUpperCase() + "0123456789")) expect(face("125").holds(c), `${l}: ${String.fromCodePoint(c)}`).toBe(true);
      for (const c of latin(w.kicker + w.dates + w.who + (w.cta + w.soon).toUpperCase())) expect(face("100").holds(c), `${l}: ${String.fromCodePoint(c)}`).toBe(true);
      for (const c of latin(w.d + w.h + w.m + w.s)) expect(face("84").holds(c), `${l}: ${String.fromCodePoint(c)}`).toBe(true);
    }
  });
});
