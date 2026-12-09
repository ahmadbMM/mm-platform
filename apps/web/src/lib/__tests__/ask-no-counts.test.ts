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
