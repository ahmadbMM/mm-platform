import { describe, expect, it } from "vitest";
import { helpAnswerIds, helpAt } from "../help-links";

describe("a Help answer's own address", () => {
  it("comes from the English question, one a tab", () => {
    expect(helpAnswerIds([{ q: "Can my child ride?" }, { q: "Can my child ride" }, { q: "؟" }])).toEqual(["can-my-child-ride", "can-my-child-ride-2", "answer-3"]);
  });
  it("opens that answer, its tab when the answer is gone, and nothing for another address", () => {
    const tabs = [{ id: "faq", items: [{ id: "a" }] }, { id: "rides", items: [{ id: "b" }, { id: "c" }] }];
    expect(helpAt(tabs, "#rides/c")).toEqual({ tab: 1, item: 1, named: true });
    expect(helpAt(tabs, "#rides%2Fc")).toEqual({ tab: 1, item: 1, named: true });
    expect(helpAt(tabs, "#rides/gone")).toEqual({ tab: 1, item: 0, named: false });
    expect(helpAt(tabs, "#rides")).toEqual({ tab: 1, item: 0, named: false });
    expect(helpAt(tabs, "#message")).toBeNull();
  });
});
