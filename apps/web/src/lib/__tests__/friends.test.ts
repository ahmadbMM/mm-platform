import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { friendCode, friendRide, friendsOf } from "../friends";
import { refusalOf, type BookSession } from "../booking";
import { riderOfPick, riderPicks } from "../xp/party";
import { ACC_PAGES, accountRoute } from "../account-menu";
import { updateWhere } from "../account-notify";
import { FRIENDS_WORDS } from "@/components/account/Friends.words";
import { BOOK_MORE_WORDS } from "@/components/experiences/BookMore.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { POST as friends } from "../../app/api/account/friends/route";
import { POST as book } from "../../app/api/booking/route";

// Friends (2026-12-31, rentals 20261231180000): two accounts connected by a link or a code book each other, and the
// friend's place is the friend's own. Every database function is answered here; nothing is read or written.
const LINK = "0b9f6a52-1c55-4a4e-9a41-1f8f3d2b7c10", TOKEN = "a1b2c3d4e5f6a7b8c9d0";
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const jcc = { community: false, kind: "jcc", closedTypes: [], approval: false } as unknown as BookSession;
let calls: { fn: string; body: Record<string, unknown> }[] = [];
function db(answer: Record<string, unknown>) {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/rest/v1/queue_public")) return new Response(null, { status: 200, headers: { "content-range": "0-0/3" } });
    const fn = /\/rpc\/([a-z_0-9]+)/.exec(u)?.[1] ?? "";
    if (fn) calls.push({ fn, body: init?.body ? JSON.parse(String(init.body)) : {} });
    if (fn === "list_sessions" || u.includes("/rest/v1/sessions")) return json([{ id: day, session_date: day, day: "Tuesday", status: "open", capacity: 40, bike_slots: '{"_time":"21:00 - 23:00"}', event_kind: null, ride_kind: null, needs_approval: false, addons: '["a1"]' }]);
    const a = answer[fn];
    return a instanceof Response ? a.clone() : json(a ?? (fn ? true : []));
  }));
}
const req = (path: string, body: unknown, cookie = `mm_acct=c1~${TOKEN}`) =>
  new Request(`https://micromobility.sa${path}`, { method: "POST", headers: { origin: "https://micromobility.sa", cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("friends, read", () => {
  it("reads customer_friends, and anything else as none", () => {
    expect(friendsOf({ ok: true, code: "ABCD2345", friends: [{ id: LINK, name: " Omar Khalid ", height: 180, type: "Road" }, { id: "c9", name: "No link" }],
      rides: [{ id: "q1", name: "Omar Khalid", session: day, date: day, status: "waitlist", num: null, can: true }] })).toEqual({
      code: "ABCD2345", friends: [{ id: LINK, name: "Omar Khalid", heightCm: 180, bikeType: "Road" }], rides: [{ id: "q1", name: "Omar Khalid", session: day, date: day, waitlist: true, num: null, can: true }],
    });
    for (const x of [null, [], { ok: false, error: "denied" }, { code: "PGRST202" }]) expect(friendsOf(x)).toBeNull();
  });
  it("takes a code typed any way, or the whole link of either site", () => {
    for (const x of ["abcd-2345", " ABCD 2345 ", "https://experiences.micromobility.sa/?friend=ABCD2345&lang=ar", "https://micromobility.sa/account/friends?friend=abcd2345"]) expect(friendCode(x)).toBe("ABCD2345");
    expect(friendCode("  ")).toBe("");
  });
  it("offers friends on the rides the database takes them on", () => {
    for (const kind of ["jcc", "petromin", "event", "wed"]) expect(friendRide({ kind, approval: false } as BookSession)).toBe(true);
    for (const kind of ["saturday", "fri", "t100r", "rm10k", "farm", "blood"]) expect(friendRide({ kind, approval: false } as BookSession)).toBe(false);
    expect(friendRide({ kind: "event", approval: true } as BookSession)).toBe(false);
  });
  it("names a friend to tap, once, before the people of past bookings, and keeps whose place it is", () => {
    const pal = { id: LINK, name: "Omar Khalid", heightCm: 180, bikeType: "Road" as const };
    const picks = riderPicks([{ name: "" }, { name: "" }], 1, { name: "Sara Ali", height: 168, last: "" }, [{ name: "omar khalid", height: "170", type: "" }, { name: "Lina Ali", height: "130", type: "Kids" }], [pal]);
    expect(picks.map((p) => [p.name, p.sid])).toEqual([["Omar Khalid", LINK], ["Lina Ali", undefined]]);
    expect(riderOfPick(picks[0], jcc, [], [{ name: "", height: "", type: "" }, { name: "", height: "", type: "" }], 1)).toEqual({ name: "Omar Khalid", height: "180", type: "Road", sid: LINK });
  });
  it("has its page, its words in every language, and the way there from Updates", () => {
    expect(ACC_PAGES.indexOf("friends")).toBe(ACC_PAGES.indexOf("riders") + 1);
    expect(accountRoute(["friends"])).toEqual({ view: "account", page: "friends" });
    expect(updateWhere("/account/friends", { club: true })).toEqual({ to: "account", href: "/account/friends" });
    for (const l of LOCALE_CODES) {
      for (const [k, v] of Object.entries(FRIENDS_WORDS[l])) expect(v, `${l} ${k}`).toBeTruthy();
      expect(FRIENDS_WORDS[l].msg, l).toMatch(/\{0\}[\s\S]*\{1\}/);
      for (const k of ["friend", "friendGone", "friendRide"] as const) expect(BOOK_MORE_WORDS[l][k], `${l} ${k}`).toBeTruthy();
    }
  });
});

describe("POST /api/account/friends", () => {
  const send = async (body: unknown, cookie?: string) => { const r = await friends(req("/api/account/friends", body, cookie)); return [r.status, await r.json()]; };
  it("asks whose code it is and connects, as the cookie's account", async () => {
    db({ customer_friend_peek: { ok: true, first: "Omar" }, customer_friend_connect: { ok: true, first: "Omar" } });
    expect(await send({ op: "peek", code: "abcd-2345", p_id: "c9" })).toEqual([200, { ok: true, first: "Omar" }]);
    expect(await send({ op: "connect", code: "ABCD2345" })).toEqual([200, { ok: true, first: "Omar" }]);
    expect(calls).toEqual(["customer_friend_peek", "customer_friend_connect"].map((fn) => ({ fn, body: { p_id: "c1", p_token: TOKEN, p_code: "ABCD2345" } })));
  });
  it("says each refusal, and sends nothing without a code, an id or a sign-in", async () => {
    for (const e of ["none", "self", "already", "full", "busy"]) { db({ customer_friend_connect: { ok: false, error: e } }); expect(await send({ op: "connect", code: "ABCD2345" })).toEqual([400, { ok: false, error: e }]); }
    db({ customer_friend_connect: { ok: false, error: "denied" }, customer_friend_cancel: { ok: false, error: "theirs" }, customer_friend_code: json({ code: "PGRST202" }, 404) });
    expect(await send({ op: "connect", code: "ABCD2345" })).toEqual([401, { ok: false, error: "signin" }]);
    expect(await send({ op: "cancel", id: "q1" })).toEqual([400, { ok: false, error: "late" }]);
    expect(await send({ op: "new" })).toEqual([502, { ok: false, error: "generic" }]);
    const n = calls.length;
    expect((await send({ op: "peek", code: "" }))[0]).toBe(400);
    expect((await send({ op: "remove", id: "c9" }))[0]).toBe(400);
    expect((await send({ op: "peek", code: "ABCD2345" }, "x=1"))[0]).toBe(401);
    expect(calls).toHaveLength(n);
  });
});

describe("POST /api/booking with a friend", () => {
  const PROFILE = [{ id: "c1", name: "Sara Ali", height: 168, nationality: "Oman", birth_date: "1994-03-02" }];
  const made = (ids: string[]) => ids.map((id, i) => ({ id, queue_num: i + 1, status: "waiting", waitlist_num: null, price: 75 }));
  const me = { name: "Sara Ali", height: "168", type: "Road" }, pal = { name: "Omar Khalid", height: "180", type: "Road", friendId: LINK };
  const send = async (riders: unknown[]) => (await book(req("/api/booking", { sessionId: day, riders, group: null, addons: [{ id: "a1", qty: 1 }], promo: null, waiver: true, seatOnly: true, note: "hello" }))).json();
  it("sends the friend by the connection, and puts the note and the add-ons on the account's own place", async () => {
    db({ customer_profile: PROFILE, my_bookings: [], customer_create_booking: made(["q-pal", "q-me"]), booking_note_set: { ok: true } });
    const b = await send([pal, me]);
    const e = calls.find((c) => c.fn === "customer_create_booking")!.body.p_entries as Record<string, unknown>[];
    expect(e.map((x) => x.friend_id)).toEqual([LINK, undefined]);
    expect(calls.find((c) => c.fn === "customer_booking_update")?.body.p_entry_id).toBe("q-me");
    expect(calls.find((c) => c.fn === "booking_note_set")?.body.p_booking).toBe("q-me");
    expect(b).toMatchObject({ ok: true, addonsSaved: true, noteSaved: true, booked: [{ id: "q-pal", friend: true }, { id: "q-me" }] });
    expect(b.booked[1].friend).toBeUndefined();
  });
  it("for friends alone writes nothing on their places, nor a friend's height on the account", async () => {
    db({ customer_profile: [{ ...PROFILE[0], height: null }], my_bookings: [], customer_create_booking: made(["q-pal"]) });
    expect(await send([pal])).toMatchObject({ ok: true, addonsSaved: false, noteSaved: false });
    for (const fn of ["customer_booking_update", "booking_note_set", "customer_set_height", "customer_addon_stock"]) expect(calls.some((c) => c.fn === fn), fn).toBe(false);
  });
  it("says a friend who is not connected any more, or has a place already", async () => {
    expect(refusalOf({ code: "P0001", message: "FRIEND_GONE" })).toBe("friend_gone");
    db({ customer_profile: PROFILE, my_bookings: [], customer_create_booking: json({ code: "P0001", message: "FRIEND_ON_RIDE" }, 400) });
    expect(await send([me, pal])).toMatchObject({ ok: false, error: "friend_ride" });
  });
});
