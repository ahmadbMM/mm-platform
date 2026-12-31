import { describe, expect, it } from "vitest";
import { atJcc, jccNumbers } from "../jcc-numbers";

describe("the circuit's Lost and Found and Ambulance (2026-12-31)", () => {
  it("knows which sessions are at the circuit", () => {
    for (const s of [{ kind: "jcc", location: null }, { kind: "petromin" }, { kind: "vlap", location: "JCC", meetUrl: "https://maps.app.goo.gl/x" }, { kind: "blood", meetUrl: "https://maps.app.goo.gl/x" }, { kind: "event", location: "JCC" }]) expect(atJcc(s), JSON.stringify(s)).toBe(true);
    for (const s of [undefined, { kind: "saturday" }, { kind: "swim", meetUrl: "https://maps.app.goo.gl/x" }, { kind: "yoga", location: "SILKDEER" }, { kind: "jcc", location: "Sharafeyah Branch" }]) expect(atJcc(s), JSON.stringify(s)).toBe(false);
  });
  it("gives both numbers to call, in the page's language, and none elsewhere", () => {
    expect(jccNumbers({ kind: "jcc" }, "en").map((x) => [x.label, x.tel, x.text])).toEqual([
      ["JCC Lost and Found", "tel:920021023", "9200 21023"], ["JCC Ambulance", "tel:+966552787400", "+966 55 278 7400"]]);
    expect(jccNumbers({ kind: "jcc" }, "ar")[1].label).toBe("إسعاف JCC");
    expect(jccNumbers({ kind: "saturday" }, "en")).toEqual([]);
  });
});
