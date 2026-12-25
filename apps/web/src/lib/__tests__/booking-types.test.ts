import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitPlan } from "../booking";
import { draftWho } from "../booking-draft";
import { typesLeft } from "../booking-server";
import { mainTypesFull, toSession, typePlacesOf, waitingByType } from "../rides";
import { GET as account } from "../../app/api/booking/account/route";

// The booking steps on the website (the user, 2026-11-19): a bike type whose own places are taken is its own waitlist (the
// booking app, 2026-12-15; the database's _type_full_guard), and the account is read for the steps with the cookie's id and token.
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("each type's own places", () => {
  it("are read from the session's settings, a count or a count per size, never from a fleet picked bike by bike", () => {
    expect(typePlacesOf('{"_time":"20:00-22:00","Road":10,"Hybrid":{"S":3,"M":4}}')).toEqual({ Road: 10, Hybrid: 7 });
    expect(typePlacesOf({ _bikes: ["b1"], Road: 10 })).toBeNull();
    expect(typePlacesOf('{"_time":"20:00-22:00"}')).toBeNull();
    expect(typePlacesOf('{"Road":0,"Hybrid":{"S":0}}')).toEqual({ Road: 0 }); // a typed 0 is 0; sizes adding up to none say nothing
    const s = toSession({ id: "2099-01-01", session_date: "2099-01-01", status: "open", bike_slots: '{"Road":10}', out_bikes: '{"Road":2}', event_kind: "regular", capacity: 40 })!;
    expect(s).toMatchObject({ typePlaces: { Road: 10 }, outBy: { Road: 2 } });
    // a ride staff approve counts no type
    expect(toSession({ id: "2099-01-02", session_date: "2099-01-02", status: "open", bike_slots: '{"Road":10}', event_kind: "community", ride_kind: "saturday" })!.typePlaces).toBeUndefined();
  });
  const rows = (...l: [string, string, number][]) => new Response(JSON.stringify(l.flatMap(([ty, st, n]) => Array.from({ length: n }, () => ({ type_preference: ty, status: st })))), { status: 200 });
  it("are left less the bookings, the waitlist and the bikes out, read in one request", async () => {
    const f = vi.fn<(url: string) => Promise<Response>>(async () => rows(["Road", "waiting", 6], ["Road", "waitlist", 3], ["Hybrid", "active", 1], ["Own", "waiting", 4]));
    expect(await typesLeft({ id: "s1", typePlaces: { Road: 10, Hybrid: 5, Kids: 0 }, outBy: { Road: 2 } }, f as unknown as typeof fetch)).toEqual({ Road: 0, Hybrid: 4, Kids: 0 }); // 0 places: the type waits (2026-12-22)
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain("status=not.in.(cancelled,removed,noshow)");
    // a session staff marked full, or a count not read: nothing said here (the database still decides)
    expect(await typesLeft({ id: "s1", typePlaces: { Road: 1 }, full: true }, f as unknown as typeof fetch)).toEqual({});
    const down = vi.fn(async () => { throw new Error("down"); });
    expect(await typesLeft({ id: "s1", typePlaces: { Road: 1, Hybrid: 1 } }, down as unknown as typeof fetch)).toEqual({});
  });
  // the user, 2026-12-15: "show on the bike type that it is waitlist and whatever is available make it available"
  it("keep their waiting riders off the ride's total, and the date says Waitlist only when Hybrid, Mountain and Road are full", () => {
    const s = { typePlaces: { Road: 10, Hybrid: 5 }, outBy: { Road: 2 } };
    const c = { taken: 31, by: { Road: { n: 2, w: 1 }, Hybrid: { n: 25, w: 20 } } };
    expect(waitingByType(s, c)).toBe(20); // Road's one waits for the ride, not for a full type
    expect(mainTypesFull({ Hybrid: 0, Mountain: 0, Road: 1 })).toBe(false);
    expect(mainTypesFull({ Hybrid: 0, Mountain: 0, Road: 0, Kids: 3 })).toBe(true);
    expect(mainTypesFull({ Hybrid: 0, Road: 0 })).toBe(false); // Mountain is not counted, so never full
    expect(mainTypesFull({ Hybrid: 0, Road: 0 }, ["Mountain"])).toBe(true); // staff closed it
  });
  it("make the rider who picks a full one wait while the party's others are booked", () => {
    const s = { kind: "jcc" as const, typeLeft: { Hybrid: 1, Road: 4 } };
    const r = (...types: ("Hybrid" | "Road" | "Own" | "")[]) => types.map((type) => ({ type }));
    expect(waitPlan(s, r("Hybrid", "Hybrid", "Road"))).toEqual({ tw: [false, true, false], all: false }); // the last Hybrid is the first rider's
    expect(waitPlan({ ...s, typeLeft: { Hybrid: 0 } }, r("Hybrid", "Own"))).toEqual({ tw: [true, false], all: true });
    expect(waitPlan({ ...s, typeLeft: { Hybrid: 0 } }, r("Own"))).toEqual({ tw: [false], all: false });
    expect(waitPlan({ kind: "petromin", typeLeft: { Hybrid: 0 } }, r("Hybrid")).tw).toEqual([false]); // never waited for there
  });
});

describe("GET /api/booking/account", () => {
  const req = (cookie?: string) => new Request("https://micromobility.sa/api/booking/account", { headers: cookie ? { cookie } : {} });
  it("is signed out without the cookie, or with a token the booking app no longer takes", async () => {
    expect(await (await account(req())).json()).toEqual({ ok: true, signedIn: false });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { status: 200 })));
    expect(await (await account(req("mm_acct=c1~0123456789abcdef"))).json()).toEqual({ ok: true, signedIn: false });
  });
  it("reads the account with the cookie's id and token, and says a failed read as such", async () => {
    const calls: { fn: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const fn = /\/rpc\/([a-z_]+)/.exec(String(url))?.[1] ?? "";
      calls.push({ fn, body: JSON.parse(String(init?.body ?? "{}")) });
      const answer: Record<string, unknown> = {
        customer_profile: [{ id: "c1", name: "Sara Ali", height: 168, gender: "female", nationality: "Saudi Arabia", birth_date: "1994-03-02" }],
        my_bookings: [{ id: "q1", session_id: "s1", status: "waiting" }], community_member: true, customer_fix_fields: [],
      };
      return new Response(JSON.stringify(answer[fn] ?? null), { status: 200 });
    }));
    const b = await (await account(req("mm_acct=c1~0123456789abcdef"))).json();
    expect(b).toMatchObject({ ok: true, signedIn: true, acct: { name: "Sara Ali", height: 168, member: true, live: { s1: 1 }, gender: "female", profileGate: "none" } });
    // the steps' draft is filed under the account itself, whatever its name and details become; the id stays on the server
    expect(b.who).toBe(draftWho("c1"));
    expect(calls.every((c) => c.body.p_id === "c1" && c.body.p_token === "0123456789abcdef")).toBe(true);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    expect((await account(req("mm_acct=c1~0123456789abcdef"))).status).toBe(502);
  });
});
