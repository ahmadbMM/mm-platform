import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { t100BikeWords } from "@/content/t100-bike.words";
import { xpWhen } from "@/lib/xp/when";
import { T100_HOME_LANGS, t100HomeWords } from "@/components/t100/T100Home.words";
import { xpWords } from "@/components/xp/xp.words";

// The T100 card is lettered with its own small cut of Archivo (scripts/t100-card-font.py), and the whole 88 KB file is fetched
// only for a letter the cut does not hold: so the card's own words must all be in it.
const web = resolve(__dirname, "../../..");
const css = readFileSync(resolve(web, "src/components/t100/t100-home.css"), "utf8");
const faces = [...css.matchAll(/@font-face \{ font-family: "Archivo T100";[^}]*font-weight: ([\d ]+); font-stretch: (\d+)%;[^}]*url\((\/fonts\/t100\/[a-z]+\.([0-9a-f]{8})\.woff2)\)[^}]*unicode-range: ([^;]+);/g)]
  .map(([, weight, width, url, sum, range]) => ({ weight, width, url, sum, holds: (c: number) => range.split(",").some((r) => { const [a, b = a] = r.trim().slice(2).split("-").map((x) => parseInt(x, 16)); return c >= a && c <= b; }) }));
const face = (width: string, weight: string) => faces.find((f) => f.width === width && f.weight === weight)!;
/** The letters of a text the cut should hold: a script it was never drawn in has a face of its own on the page. */
const latin = (s: string) => [...s].map((c) => c.codePointAt(0)!).filter((c) => c < 0x250);

describe("the T100 card's lettering", () => {
  it("is small files that exist, each named by what it holds", () => {
    expect(faces.map((f) => [f.width, f.weight])).toEqual([["125", "900"], ["100", "700 800"], ["84", "700"], ["100", "400"]]);
    let all = 0;
    for (const f of faces) {
      const file = resolve(web, `public${f.url}`);
      expect(existsSync(file), f.url).toBe(true);
      const body = readFileSync(file);
      expect(createHash("sha256").update(body).digest("hex").slice(0, 8), f.url).toBe(f.sum);
      if (f.weight !== "400") all += body.length; // the 400 is fetched for a registered rider's next training alone
    }
    expect(all).toBeLessThan(30 * 1024);
    // a browser measures each line by the first face that holds the space: a cut without one had the whole file fetched for it
    for (const f of faces) expect(f.holds(0x20), f.url).toBe(true);
  });
  it("holds every letter of the card's words, in capitals where the card sets them so", () => {
    for (const l of T100_HOME_LANGS) {
      const w = t100HomeWords(l);
      for (const c of latin(`${w.title}${w.now}`.toUpperCase() + "0123456789")) expect(face("125", "900").holds(c), `${l}: ${String.fromCodePoint(c)}`).toBe(true);
      for (const c of latin(w.kicker + w.dates + w.who + (w.cta + w.soon).toUpperCase())) expect(face("100", "700 800").holds(c), `${l}: ${String.fromCodePoint(c)}`).toBe(true);
      for (const c of latin(w.d + w.h + w.m)) expect(face("84", "700").holds(c), `${l}: ${String.fromCodePoint(c)}`).toBe(true);
    }
  });
  it("holds a registered rider's next training: its label in bold, the date and hours in the regular weight", () => {
    for (const l of T100_HOME_LANGS) {
      for (const c of latin(t100BikeWords(l).train)) expect(face("100", "700 800").holds(c), `${l}: ${String.fromCodePoint(c)}`).toBe(true);
      // every month and weekday as the card writes them, and Today and Tomorrow
      const dates = Array.from({ length: 12 }, (_, m) => new Date(Date.UTC(2027, m, m + 1)).toISOString().slice(0, 10));
      const when = [...dates.map((date) => xpWhen({ date, start: "21:00" }, l, "2026-12-30", xpWords(l).day)), ...Object.values(xpWords(l).day)].join("");
      // (Arabic's hours hold an unbreakable space, 2026-12-30: Arabic and Urdu have a face of their own on this card)
      for (const c of latin(l === "ar" ? when.replaceAll("\u00a0", " ") : when)) expect(face("100", "400").holds(c), `${l}: ${String.fromCodePoint(c)}`).toBe(true);
    }
  });
});
