import { afterEach, describe, expect, it, vi } from "vitest";
import { GOAL_WORDS } from "@/components/account/Goal.words";
import { T as RECORD } from "@/components/account/RideRecord.text";
import { LOCALE_CODES } from "@/i18n/locales";
import { POST } from "@/app/api/account/goal/route";
import { ACCOUNT_COOKIE, encodeSession } from "../account-core";
import { cheersOf } from "../badge-cheer";
import { goalAsked, goalDown, goalEnds, goalOf } from "../goal";
import { badgeList, recordRows, type BadgeData, type BadgeRow } from "../ride-record";

const TODAY = "2026-12-30";
const ok = (goal: unknown, o: Record<string, unknown> = {}) => ({ status: 200, data: { ok: true, goal, season_end: null, today: TODAY, new_badge: false, ...o } });

// My goal on Stats (lib/goal.ts; the owner's pick 65, 2026-12-30).
describe("the rider's own goal", () => {
  it("reads customer_goal: running, none, reached, and gone once its day passed short of it", () => {
    expect(goalOf(ok({ target: 8, done: 5, starts_on: "2026-12-01", ends_on: "2027-02-28", reached: false }, { season_end: "2027-02-28" }), TODAY))
      .toEqual({ goal: { target: 8, done: 5, to: "2027-02-28", reached: false }, season: "2027-02-28", fresh: false });
    expect(goalOf(ok(null), TODAY)).toEqual({ goal: null, season: "", fresh: false });
    expect(goalOf(ok({ target: 8, done: 10, ends_on: "2026-12-20", reached: true }, { new_badge: true }), TODAY)).toMatchObject({ goal: { target: 8, done: 8, reached: true }, fresh: true });
    expect(goalOf(ok({ target: 8, done: 7, ends_on: "2026-12-29", reached: false }), TODAY)?.goal).toBeNull();
    expect(goalOf(ok({ target: 8, done: 7, ends_on: TODAY, reached: false }), TODAY)?.goal).toMatchObject({ done: 7 }); // its last day still counts
  });

  it("is no tile at all where the database has no such function, or it could not be read", () => {
    for (const r of [null, { status: 404, data: null }, { status: 0, data: null }, { status: 200, data: { ok: false, error: "auth" } }, { status: 200, data: null }]) expect(goalOf(r, TODAY)).toBeNull();
  });

  it("tells a read that did not answer from a database without the function", () => {
    for (const status of [0, 500, 503]) expect(goalDown({ status })).toBe(true);
    for (const r of [null, { status: 404 }, { status: 200 }]) expect(goalDown(r)).toBe(false);
  });

  it("offers the season's end first, then three month ends a week or more away, and a running goal's own day", () => {
    const days = (...a: Parameters<typeof goalEnds>) => goalEnds(...a).map((e) => (e.season ? "*" : "") + e.d);
    expect(days(TODAY, "2027-02-28")).toEqual(["*2027-02-28", "2027-01-31", "2027-03-31", "2027-04-30"]);
    expect(days(TODAY, "")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(days("2026-12-24", "2026-12-24", "2027-01-15")).toEqual(["2026-12-31", "2027-01-31", "2027-02-28", "2027-01-15"]);
    expect(days("2028-01-31", "")).toEqual(["2028-02-29", "2028-03-31", "2028-04-30"]);
  });

  it("takes a whole number from 1 to 99 and a day from tomorrow to 366 days on", () => {
    expect(goalAsked({ target: 8, ends: "2027-02-28" }, TODAY)).toEqual({ target: 8, ends: "2027-02-28" });
    for (const target of [0, 100, 2.5, "8", null]) expect(goalAsked({ target, ends: "2027-02-28" }, TODAY)).toBeNull();
    expect(goalAsked({ target: 8, ends: "2027-12-31" }, TODAY)).not.toBeNull();
    for (const ends of [TODAY, "2028-01-01", "2027-02-30", "", 7]) expect(goalAsked({ target: 8, ends }, TODAY)).toBeNull();
  });

  it("has every word in every language, with its places", () => {
    for (const l of LOCALE_CODES) {
      const w = GOAL_WORDS[l];
      for (const [k, v] of Object.entries(w)) {
        expect(v.trim(), `${l} ${k}`).not.toBe("");
        expect((v.match(/\{\d\}/g) ?? []).sort(), `${l} ${k}`).toEqual((GOAL_WORDS.en[k as keyof typeof w].match(/\{\d\}/g) ?? []).sort());
      }
    }
  });
});

describe("the Goal reached badge", () => {
  const empty: BadgeData = { catalog: [{ slug: "goal_reached", icon: "target", color: "green", system: true, auto: false, held_only: true }] as BadgeRow[], weeks: null, seasons: [], mine: [] };
  const list = (mine: BadgeRow[]) => badgeList(recordRows([]), new Map(), { ...empty, mine }, TODAY, null);
  it("shows to its holder alone, and pops up as new without saying the team gave it", () => {
    expect(list([]).some((x) => x.slug === "goal_reached")).toBe(false);
    const items = list([{ slug: "goal_reached", at: `${TODAY}T10:00:00Z` } as BadgeRow]);
    expect(items.find((x) => x.slug === "goal_reached")).toMatchObject({ on: true, icon: "target", color: "green" });
    const c = cheersOf(items, {}, () => ["Goal reached", "", ""], () => "given by the team").find((x) => x.slug === "goal_reached");
    expect(c).toMatchObject({ kind: "given", given: null });
    expect(RECORD.en.names.goal_reached[0]).toBe("Goal reached");
    expect(RECORD.ar.names.goal_reached[0]).toBe(GOAL_WORDS.ar.reached);
  });
});

describe("POST /api/account/goal", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const cookie = `${ACCOUNT_COOKIE}=${encodeSession({ id: "c-1", token: "a".repeat(48) })}`;
  const send = async (body: unknown, answer: unknown, o: { status?: number; cookie?: string; origin?: string } = {}) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => { calls.push({ url: String(url), body: JSON.parse(init.body) }); return new Response(JSON.stringify(answer), { status: o.status ?? 200 }); });
    const r = await POST(new Request("https://site.test/api/account/goal", { method: "POST", headers: { "content-type": "application/json", origin: o.origin ?? "https://site.test", cookie: o.cookie ?? cookie }, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json(), calls };
  };
  const soon = new Date(Date.now() + 3 * 3600e3 + 40 * 864e5).toISOString().slice(0, 10);

  it("keeps the goal for the cookie's account, whatever the body names", async () => {
    const r = await send({ target: 8, ends: soon, p_id: "someone-else" }, { ok: true, goal: { target: 8, done: 0, ends_on: soon, reached: false } });
    expect(r.body).toMatchObject({ ok: true, goal: { target: 8, done: 0, to: soon } });
    expect(r.calls[0].url).toContain("/rpc/customer_goal_set");
    expect(r.calls[0].body).toEqual({ p_id: "c-1", p_token: "a".repeat(48), p_target: 8, p_ends: soon });
  });
  it("takes it away, and passes each refusal on in its own word", async () => {
    expect((await send({ remove: true }, { ok: true, goal: null })).body).toEqual({ ok: true, goal: null });
    expect(await send({ target: 5, ends: soon }, { ok: false, error: "low", done: 5 })).toMatchObject({ status: 409, body: { error: "low", done: 5 } });
    expect(await send({ target: 5, ends: soon }, { ok: false, error: "auth" })).toMatchObject({ status: 401, body: { error: "signin" } });
    expect(await send({ target: 5, ends: soon }, { code: "PGRST202", message: "Could not find the function" }, { status: 404 })).toMatchObject({ status: 404, body: { error: "absent" } });
    expect((await send({ target: 0, ends: soon }, {})).calls).toHaveLength(0);
  });
  it("answers this site's signed-in riders alone", async () => {
    expect((await send({ target: 8, ends: soon }, {}, { cookie: "" })).status).toBe(401);
    expect((await send({ target: 8, ends: soon }, {}, { origin: "https://other.test" })).status).toBe(403);
  });
});
