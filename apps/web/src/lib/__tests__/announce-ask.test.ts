import { describe, expect, it } from "vitest";
import { announceAnswer, announceBody } from "../announce-ask";

describe("Tell me when it is announced", () => {
  it("reads a post safely, and no kind behind a tag", () => {
    expect(announceBody({ op: "mine" })).toEqual({ op: "mine" });
    expect(announceBody({ op: "set", kind: "swim", on: true })).toEqual({ op: "set", kind: "swim", on: true });
    for (const b of [null, {}, { op: "set", kind: "swim" }, { op: "set", kind: "tyouth", on: true }, { op: "set", kind: "t100r", on: true }]) expect(announceBody(b)).toBeNull();
  });
  it("says the database's answer in the route's words", () => {
    expect(announceAnswer("set", { ok: true, on: true })).toEqual({ ok: true, on: true });
    expect(announceAnswer("mine", { ok: true, kinds: ["swim", "x"] })).toEqual({ ok: true, kinds: ["swim"] });
    expect(announceAnswer("set", { ok: false, error: "denied" })).toEqual({ ok: false, error: "signin" });
    expect(announceAnswer("set", { ok: false, error: "none" })).toEqual({ ok: false, error: "none" });
    expect(announceAnswer("mine", null)).toEqual({ ok: false, error: "generic" });
  });
});
