import { createElement } from "react";
import { describe, expect, it } from "vitest";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import AskResults from "@/components/ask/results";
import { T } from "@/components/ask/Ask.text";
import type { AskQuestion } from "../ask";

const render = renderUntyped as (el: unknown) => string;
// No head counts on a customer's screen (bug hunt 2026-12-09, mod3-3): on a rider's phone a quiz's results say shares
// only - no "N answers", no "x of y got it right", no count beside an option. The big screen staff run keeps its counts.
const quiz = (look: Record<string, unknown> = {}): AskQuestion => ({
  id: 4, pos: 1, kind: "quiz", title_en: "Where?", title_ar: "", help_en: "", help_ar: "", image: null, moderated: false, results: "always" as never,
  open: false, reveal: true, started_at: null, look,
  config: { options: [{ id: "a", en: "Riyadh", ar: "" }, { id: "b", en: "Jeddah", ar: "" }], correct: ["b"] },
});
const RESULT = { n: 12, counts: { a: 4, b: 8 }, correct: ["b"] };
const html = (screen: boolean, look?: Record<string, unknown>) =>
  render(createElement(AskResults, { q: quiz(look), pageLook: {}, result: RESULT, locale: "en", t: T.en, screen })).replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); // the words on screen

describe("Ask results on a rider's phone", () => {
  it("say shares only, whatever the question's look asks for", () => {
    for (const values of ["both", "count", "percent"]) {
      const h = html(false, { values, total: true });
      expect(h, values).toContain("67% got it right");
      expect(h, values).toBe("67% got it right Riyadh 33% Jeddah Correct answer 67%");
    }
  });
  it("leave the big screen its counts", () => {
    expect(html(true)).toContain("8 of 12 got it right");
  });
});

// The same rule where a chart's own numbers do not pass through the look (full review 2026-12-24): the hidden list a
// screen reader reads says shares on a rider's page, and counts only on the big screen.
describe("Ask results a screen reader reads", () => {
  const tiles = (screen: boolean) =>
    render(createElement(AskResults, { q: { ...quiz({ viz: "tiles" }), kind: "choice" as never }, pageLook: {}, result: { n: 12, counts: { a: 4, b: 8 } }, locale: "en", t: T.en, screen }))
      .replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  it("say shares only on a rider's page", () => {
    const h = tiles(false);
    expect(h).toContain("33%");
    expect(h).not.toMatch(/\b(4|8|12)\b(?!%)/);
  });
  it("keep the counts on the big screen", () => {
    expect(tiles(true)).toContain("8 · 67%");
  });
});
