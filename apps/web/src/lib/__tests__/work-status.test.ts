import { describe, expect, it } from "vitest";
import { WORK, WORK_KEPT, workBoxes, workOf } from "../work-status";

describe("the five answers above profession and company", () => {
  it("keeps the answer in both boxes for somebody without a job, and empties them for one who works", () => {
    expect(workBoxes("student", { profession: "", workplace: "" })).toEqual({ profession: "Student", workplace: "Student" });
    expect(workBoxes("working", { profession: "At Home", workplace: "At home" })).toEqual({ profession: "", workplace: "" });
    expect(workBoxes("working", { profession: "Designer", workplace: "Own studio" })).toEqual({ profession: "Designer", workplace: "Own studio" });
  });
  it("leaves a company the account holds and the form is not asking about", () => {
    expect(workBoxes("retired", { profession: "", workplace: "Own studio" }, true)).toEqual({ profession: "Retired", workplace: "Own studio" });
    expect(workBoxes("retired", { profession: "", workplace: "Own studio" })).toEqual({ profession: "Retired", workplace: "Retired" });
  });
  it("reads a kept profession back, whatever its capitals", () => {
    expect(workOf("")).toBe("");
    expect(workOf("Looking for Work")).toBe("looking");
    expect(workOf("Student nurse")).toBe("working");
    for (const w of WORK) if (w !== "working") expect(workOf(WORK_KEPT[w])).toBe(w);
  });
});
