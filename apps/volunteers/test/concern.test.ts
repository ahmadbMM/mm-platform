import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CONCERN_MAX, concernArgs, concernButton, concernWhy } from "../src/client/concern";
import { conductLines } from "../src/client/shift";
import { S, type Me, type Mine } from "../src/client/state";
import { RPCS } from "../src/worker/app";

const dir = join(__dirname, "..", "src", "lang");
const langs = readdirSync(dir).map((f) => [f, JSON.parse(readFileSync(join(dir, f), "utf8")) as Record<string, string>] as const);
afterEach(() => { S.me = null; });

describe("Report a concern", () => {
  it("needs what it is about, from the list, and what happened", () => {
    expect(concernArgs("s1", null, "x")).toEqual({ ok: false, field: "kind" });
    expect(concernArgs("s1", "money", "x")).toEqual({ ok: false, field: "kind" });
    expect(concernArgs("s1", "safety", "   ")).toEqual({ ok: false, field: "text" });
  });
  it("sends the session, the kind and the words trimmed and cut to the limit", () => {
    expect(concernArgs("s1", "behaviour", "  a man shouted  ")).toEqual({ ok: true, args: { p_session: "s1", p_kind: "behaviour", p_text: "a man shouted" } });
    const long = concernArgs("s1", "other", "y".repeat(CONCERN_MAX + 50));
    expect(long.ok && long.args.p_text.length).toBe(CONCERN_MAX);
  });
  it("goes through the Worker", () => {
    expect(RPCS.has("volunteer_concern")).toBe(true);
  });

  it("has no button, and no conduct line that names it, until volunteer_me sends its key", () => {
    const shift = { id: "s1" } as Mine;
    for (const me of [{ id: "v1" }, { id: "v1", concern: null }, { id: "v1", concern: false }]) {
      S.me = me as Me;
      expect(concernButton(shift)).toBeNull();
      expect(conductLines()).toEqual(["conduct1", "conduct2", "conduct3", "conduct4"]);
    }
    S.me = { id: "v1", concern: true } as Me;
    expect(conductLines()).toEqual(["conduct1", "conduct2", "conduct3", "conduct4Btn"]);
  });

  it("says in its own words why it was not sent", () => {
    expect(concernWhy({ code: "NOT_BUILT", status: 501 })).toBe("This cannot be sent from here yet. Call the staff contact.");
    expect(concernWhy({ code: "VOL_SLOW", status: 429 })).toBe("Too many reports in a short time. Wait a few minutes, or call the staff contact."); // no searches, no ticket
    expect(concernWhy({ code: "NETWORK", status: 0 })).toBe("No connection. Check your internet and try again.");
  });

  it("is called by its button's own name in every language, and only in the line for where there is one", () => {
    for (const [f, L] of langs) {
      expect(L.conduct4Btn, f).toContain(L.concernBtn);
      expect(L.conduct4, f).not.toContain(L.concernBtn);
    }
  });

  it("and the conduct lines have no riders in them: a blood drive or a yoga morning has none", () => {
    const en = langs.find(([f]) => f === "en.json")![1];
    for (const [k, v] of Object.entries(en)) if (/^(conduct|concern|kids)/.test(k)) expect(v, k).not.toMatch(/rider/i);
  });
});
