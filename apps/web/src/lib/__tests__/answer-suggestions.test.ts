import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANSWER_SUGG_TTL, answerSuggestions, cleanSuggestions, resetAnswerSuggestions } from "../answer-suggestions";

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => m.clear(),
  };
}

const answer = (body: unknown, ok = true) =>
  vi.fn(async () => ({ ok, status: ok ? 200 : 404, json: async () => body }) as unknown as Response);

describe("answerSuggestions", () => {
  let store: ReturnType<typeof memoryStorage>;
  beforeEach(() => {
    store = memoryStorage();
    vi.stubGlobal("localStorage", store);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    resetAnswerSuggestions();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("asks the database once per field and keeps the answer for a day", async () => {
    const f = answer(["Engineer", "Doctor"]);
    vi.stubGlobal("fetch", f);
    expect(await answerSuggestions("profession")).toEqual(["Engineer", "Doctor"]);
    expect(await answerSuggestions("profession")).toEqual(["Engineer", "Doctor"]);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://db.example/rest/v1/rpc/answer_suggestions");
    expect(JSON.parse(String(init.body))).toEqual({ p_field: "profession" });
    const kept = JSON.parse(store.getItem("mm-ans-sugg-profession")!);
    expect(kept.list).toEqual(["Engineer", "Doctor"]);
    expect(typeof kept.at).toBe("number");
  });

  it("uses the device's copy under a day old without asking", async () => {
    store.setItem("mm-ans-sugg-workplace", JSON.stringify({ at: Date.now() - 60_000, list: ["Aramco", "KAUST"] }));
    const f = answer(["Other"]);
    vi.stubGlobal("fetch", f);
    expect(await answerSuggestions("workplace")).toEqual(["Aramco", "KAUST"]);
    expect(f).not.toHaveBeenCalled();
  });

  it("asks again once the device's copy is a day old", async () => {
    store.setItem("mm-ans-sugg-workplace", JSON.stringify({ at: Date.now() - ANSWER_SUGG_TTL - 1, list: ["Old"] }));
    const f = answer(["New"]);
    vi.stubGlobal("fetch", f);
    expect(await answerSuggestions("workplace")).toEqual(["New"]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.parse(store.getItem("mm-ans-sugg-workplace")!).list).toEqual(["New"]);
  });

  it("gives [] when the function is missing or the network fails, and keeps nothing", async () => {
    vi.stubGlobal("fetch", answer({ code: "PGRST202", message: "not found" }, false));
    expect(await answerSuggestions("profession")).toEqual([]);
    expect(store.getItem("mm-ans-sugg-profession")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network"); }));
    expect(await answerSuggestions("workplace")).toEqual([]);
  });

  it("asks again in the same visit after a read that failed, and once more only until names came", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network"); }));
    expect(await answerSuggestions("profession")).toEqual([]);
    await Promise.resolve();
    const f = answer(["Engineer"]);
    vi.stubGlobal("fetch", f);
    expect(await answerSuggestions("profession")).toEqual(["Engineer"]);
    expect(await answerSuggestions("profession")).toEqual(["Engineer"]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("gives [] when storage itself is refused and the database is out of reach", async () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network"); }));
    expect(await answerSuggestions("profession")).toEqual([]);
  });
});

describe("cleanSuggestions", () => {
  it("keeps trimmed strings once, in order, at most 400", () => {
    expect(cleanSuggestions([" Engineer ", "Engineer", "", null, 3, "Doctor"])).toEqual(["Engineer", "Doctor"]);
    expect(cleanSuggestions({})).toEqual([]);
    expect(cleanSuggestions(Array.from({ length: 500 }, (_, i) => `n${i}`))).toHaveLength(400);
  });
});
