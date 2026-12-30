import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATED } from "@/i18n/locales";
import * as community from "@/forms/site/community.markup";
import * as farmhouse from "@/forms/site/farmhouse.markup";
import * as lockers from "@/forms/site/lockers.markup";
import * as petromin from "@/forms/site/petromin.markup";
import * as saturday from "@/forms/site/saturday.markup";
import { markupIn } from "../form-markup";

// A form is drawn by the server in the page's language as far as it can be read before its script runs; every other word is the
// script's, in English in the markup. Its words are the ones the script puts there too: its language's own file.
const FORMS = { community, farmhouse, lockers, petromin, saturday };
const PUB = resolve(__dirname, "../../../public/forms");
const pack = (name: string, lang: string): { T: Record<string, string>; S: Record<string, string> } => {
  const dir = resolve(PUB, name, name === "petromin" ? "t" : "lang"), file = readdirSync(dir).find((f) => f.startsWith(`${lang}.`))!;
  const v = JSON.parse(readFileSync(resolve(dir, file), "utf8"));
  return name === "petromin" ? { T: v, S: {} } : v;
};
const text = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const tags = (s: string) => s.replace(/(aria-label|placeholder)="[^"]*"/g, "$1").replace(/>[^<]*/g, ">");

describe("a form's words before its script has run", () => {
  for (const [name, form] of Object.entries(FORMS)) {
    it(`${name}: in every language, with the markup as it is`, () => {
      expect(form.slots.length).toBeGreaterThan(3); // the lockers page shows its name and one line; the rest waits for its script
      expect(Object.keys(form.words).sort()).toEqual(["ar", ...TRANSLATED].sort());
      expect(markupIn(form, "en")).toBe(form.markup);
      expect(markupIn(form, "constructor")).toBe(form.markup);
      for (const lang of ["ar", ...TRANSLATED]) {
        const out = markupIn(form, lang), words = JSON.parse(form.words[lang]) as string[], p = pack(name, lang);
        expect(tags(out), lang).toBe(tags(form.markup));
        const known = new Set([...Object.values(p.T), ...Object.values(p.S)]);
        for (const w of words) expect(known.has(text(w)), `${lang}: ${w}`).toBe(true);
      }
    });
  }
  it("the first thing read is in Arabic, and the markup's own English is the words' own", () => {
    for (const [name, form] of Object.entries(FORMS)) {
      const ar = markupIn(form, "ar"), first = form.slots.map(([from, to]) => form.markup.slice(from, to));
      expect(first.every((w) => w.trim().length > 0), name).toBe(true);
      expect((JSON.parse(form.words.ar) as string[]).filter((w) => /[؀-ۿ]/.test(w)).length, name).toBeGreaterThan(3);
      expect(ar).not.toBe(form.markup);
    }
    expect(lockers.markup).toContain("Send me ride news and announcements by WhatsApp. I can stop at any time.");
    expect(lockers.markup + saturday.markup + farmhouse.markup).not.toMatch(/WhatsApp and email|with an uppercase letter/);
    expect(lockers.markup).not.toMatch(/collect the key/); // the key stays with the team, who open the locker (the owner, 2026-11-09)
  });
});
