import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCALE_CODES } from "@/i18n/locales";
import { XP_BOOK_WORDS, xpBookWords } from "@/components/xp/XpBook.words";
import { DELETE as ridersRemove, GET as ridersList } from "../../app/api/booking/riders/route";
import { POST as book } from "../../app/api/booking/route";
import { validateRiders, type BookSession } from "../booking";
import {
  barFixed, bookSessionOf, keyboardUp, noteOf, orderRiders, payDue, riderIdOk, riderOfSaved, ridersToSave, savedRidersOf, saveRidersOf, startType, ticksRiders, xpSteps,
  NOTE_MAX, type SavedRider, type XpPartyRider,
} from "../booking-xp";
import type { RideSession } from "../rides";

// The rebuilt booking steps' own rules (lib/booking-xp.ts; the owner's picks of 2026-12-01), their words, and the two
// routes they add to: the riders an account keeps, and the note and the new riders saved with a booking.
const jcc: BookSession = {
  id: "s1", date: "2026-12-08", kind: "jcc", name: "Open Sports Day", full: false, community: false, members: false, free: false, approval: false, seat: null,
  capacity: 40, left: null, wlCap: null, km: { beg: 20, int: 40 }, addons: [], meetUrl: null, location: "JCC", routeSlug: null,
  day: "Tuesday · 8 Dec", near: null, time: "9 PM – 11 PM", collect: null, opens: null, description: null,
};
const sat: BookSession = { ...jcc, id: "s2", kind: "saturday", community: true, members: true, free: true, approval: true };
const ID1 = "7b0c1e52-4a11-4c1b-9a53-0d1f6f2a9c11", ID2 = "0f3d2a10-1111-4222-8333-444455556666";

describe("the steps (XK01-B, XK02-B, XL08-C)", () => {
  it("are Riders then Review where the kind asks who is coming, the Review alone where there is nothing to choose", () => {
    expect(xpSteps({ kind: "jcc" }, false)).toEqual(["riders", "review"]);
    expect(xpSteps({ kind: "saturday" }, false)).toEqual(["riders", "review"]);
    expect(xpSteps({ kind: "event" }, false)).toEqual(["riders", "review"]); // an event's seats
    expect(xpSteps({ kind: "farm" }, false)).toEqual(["riders", "review"]); // the family by name
    for (const kind of ["swim", "yoga", "workshop", "paint"] as const) expect(xpSteps({ kind }, false), kind).toEqual(["review"]);
  });
  it("start with Your details for a visitor who is not signed in, and never hold a date step", () => {
    expect(xpSteps({ kind: "jcc" }, true)).toEqual(["details", "riders", "review"]);
    expect(xpSteps({ kind: "yoga" }, true)).toEqual(["details", "review"]);
  });
});

describe("the bar (XB04-C)", () => {
  it("is fixed only while there is something to continue: every rider answered, or the Review", () => {
    expect(barFixed("riders", false)).toBe(false);
    expect(barFixed("riders", true)).toBe(true);
    expect(barFixed("review", false)).toBe(true);
    for (const v of ["details", "booked", "blocked", "wait"] as const) expect(barFixed(v, true), v).toBe(false);
  });
  it("steps aside while the keyboard is up: a box in focus and the visual viewport well short of the layout's", () => {
    expect(keyboardUp(844, 844, true)).toBe(false);
    expect(keyboardUp(844, 520, true)).toBe(true);
    expect(keyboardUp(844, 520, false)).toBe(false); // a pinch zoom shrinks it too: no box holds the focus
    expect(keyboardUp(844, 760, true)).toBe(false); // a toolbar's worth is not a keyboard
    expect(keyboardUp(0, 0, true)).toBe(false);
  });
});

describe("saved riders (XK03-B)", () => {
  it("reads customer_riders_list's array, and anything else as no saved riders here", () => {
    expect(savedRidersOf([{ id: ID1, name: " Omar Khalid ", height_cm: 180, bike_type: "Mountain" }, { id: ID2, name: "Lina", height_cm: null, bike_type: null }]))
      .toEqual([{ id: ID1, name: "Omar Khalid", heightCm: 180, bikeType: "Mountain" }, { id: ID2, name: "Lina", heightCm: null, bikeType: null }]);
    // a height outside 100-250 and a type no rider picks ("Any" is staff's) are left empty; a row without an id or a name is dropped
    expect(savedRidersOf([{ id: ID1, name: "Omar", height_cm: 20, bike_type: "Any" }, { id: "nope", name: "X" }, { id: ID2, name: "" }, null]))
      .toEqual([{ id: ID1, name: "Omar", heightCm: null, bikeType: null }]);
    expect(savedRidersOf([])).toEqual([]);
    for (const bad of [null, undefined, {}, "x", { code: "PGRST202" }]) expect(savedRidersOf(bad)).toBeNull();
    expect(savedRidersOf(Array.from({ length: 20 }, (_, i) => ({ id: ID1.replace(/11$/, String(10 + i)), name: `Rider ${"abcdefghijklmnopqrst"[i]}` })))).toHaveLength(12);
    expect(riderIdOk(ID1)).toBe(true);
    expect(riderIdOk("1; drop")).toBe(false);
  });
  it("never carries a frame size", () => {
    const one = savedRidersOf([{ id: ID1, name: "Omar", height_cm: 180, bike_type: "Road", size: "L", frame: "L" }])![0];
    expect(Object.keys(one).sort()).toEqual(["bikeType", "heightCm", "id", "name"]);
    expect(Object.keys(riderOfSaved(one, jcc, [])).sort()).toEqual(["height", "name", "sid", "type"]);
  });
  it("ticks riders on a ride with bikes that takes several, and nowhere else", () => {
    expect(ticksRiders(jcc)).toBe(true);
    expect(ticksRiders({ kind: "snd96", community: false })).toBe(true);
    expect(ticksRiders(sat)).toBe(false); // a members' ride takes one rider: no list
    expect(ticksRiders({ kind: "wed", community: true })).toBe(true); // the member and a guest, as a Petromin night
    expect(ticksRiders({ kind: "petromin", community: true })).toBe(true);
    expect(ticksRiders({ kind: "event", community: true })).toBe(false); // seats keep their count and names
    expect(ticksRiders({ kind: "farm", community: true })).toBe(false);
    expect(ticksRiders(jcc, 1)).toBe(false); // an account allowed one rider a night
  });
  it("starts a rider on Kids by the height rule, else on their usual type when the date has it, else on none", () => {
    expect(startType(jcc, [], "138", "Hybrid")).toBe("Kids");
    expect(startType(jcc, [], "180", "Mountain")).toBe("Mountain");
    expect(startType(jcc, [], "180", "Kids")).toBe(""); // Kids is for riders up to 144 cm
    expect(startType(jcc, [], "180", null)).toBe("");
    expect(startType({ ...jcc, closedTypes: ["Mountain"] }, [], "180", "Mountain")).toBe(""); // closed on this date
    expect(startType({ ...jcc, typeLeft: { Mountain: 0 } }, [], "180", "Mountain")).toBe(""); // its places are taken
    expect(startType({ ...jcc, typeLeft: { Kids: 0 } }, [], "138", "Hybrid")).toBe("Hybrid");
    expect(startType(jcc, ["Road Carbon"], "180", "Road Carbon")).toBe(""); // hidden on the account
    expect(startType(jcc, [], "180", "Own")).toBe(""); // no own bike on a circuit night
    expect(riderOfSaved({ id: ID1, name: "Omar", heightCm: null, bikeType: "Road" }, jcc, [])).toEqual({ name: "Omar", height: "", type: "Road", sid: ID1 });
  });
  it("lists the account holder first, then the saved riders in their order, then the ones added here", () => {
    const saved: SavedRider[] = [{ id: ID1, name: "Omar", heightCm: 180, bikeType: null }, { id: ID2, name: "Lina", heightCm: 138, bikeType: null }];
    const you: XpPartyRider = { name: "", height: "168", type: "", you: true };
    const a: XpPartyRider = { name: "Omar", height: "180", type: "", sid: ID1 }, b: XpPartyRider = { name: "Lina", height: "138", type: "Kids", sid: ID2 };
    const n1: XpPartyRider = { name: "Noor", height: "", type: "", fresh: true }, n2: XpPartyRider = { name: "Zed", height: "", type: "", fresh: true };
    expect(orderRiders([n1, b, you, n2, a], saved)).toEqual([you, a, b, n1, n2]);
    expect(orderRiders([b, a], saved)).toEqual([a, b]);
    expect(orderRiders([], saved)).toEqual([]);
  });
  it("keeps on the account only the riders added here, cleaned again on the server", () => {
    const riders: XpPartyRider[] = [{ name: "", height: "168", type: "Hybrid", you: true }, { name: "Omar", height: "180", type: "Road", sid: ID1 },
      { name: " Lina Mai ", height: "138", type: "Kids", fresh: true }, { name: "X", height: "150", type: "Hybrid", fresh: true }];
    expect(ridersToSave(riders)).toEqual([{ name: "Lina Mai", height_cm: 138, bike_type: "Kids" }]);
    expect(saveRidersOf([{ name: "  Lina   Mai ", height_cm: 138, bike_type: "Kids" }, { name: "A" }, { name: "Bo", height_cm: 999, bike_type: "Any" }, 7, null]))
      .toEqual([{ name: "Lina Mai", height_cm: 138, bike_type: "Kids" }, { name: "Bo", height_cm: null, bike_type: null }]);
    expect(saveRidersOf(Array.from({ length: 9 }, () => ({ name: "Rider Name" })))).toHaveLength(3);
    for (const bad of [null, "x", {}, 4]) expect(saveRidersOf(bad)).toEqual([]);
  });
  it("leaves the booking's own checks as they are: a rider beside the account holder needs a name", () => {
    expect(validateRiders(jcc, [{ name: "", height: "168", type: "Hybrid" }, { name: "", height: "180", type: "Road" }], null, "Sara")).toEqual({ i: 1, field: "name" });
  });
});

describe("the note for the booth", () => {
  it("is one trimmed line of 200 characters at most", () => {
    expect(noteOf("  first time\n on a   road bike ")).toBe("first time on a road bike");
    expect(noteOf("x".repeat(500))).toHaveLength(NOTE_MAX);
    for (const none of [null, undefined, 4, {}, "   "]) expect(noteOf(none)).toBe("");
  });
});

describe("the booked screen's Pay row (XA01-B)", () => {
  it("says what is paid at the booth: the database's price of each place held, the add-ons saved and the locker reserved", () => {
    expect(payDue({ free: false, booked: [{ status: "waiting", price: 75 }, { status: "waiting", price: 57.5 }], addons: 16, locker: 10 })).toBe(158.5);
    expect(payDue({ free: false, booked: [{ status: "waiting", price: 57.5 }], addons: 0, locker: 0 })).toBe(57.5);
  });
  it("says nothing on a free booking, a waitlisted one, a place that costs nothing, or a price not given", () => {
    expect(payDue({ free: true, booked: [{ status: "waiting", price: 0 }], addons: 0, locker: 0 })).toBeNull();
    expect(payDue({ free: false, booked: [{ status: "waitlist", price: 75 }], addons: 8, locker: 0 })).toBeNull();
    expect(payDue({ free: false, booked: [{ status: "waiting", price: 0 }], addons: 0, locker: 0 })).toBeNull(); // on the house, or their own bike
    expect(payDue({ free: false, booked: [{ status: "waiting", price: null }], addons: 0, locker: 0 })).toBeNull();
    expect(payDue({ free: false, booked: [], addons: 0, locker: 0 })).toBeNull();
    // one rider seated and one waitlisted: the seated one's
    expect(payDue({ free: false, booked: [{ status: "waiting", price: 75 }, { status: "waitlist", price: 75 }], addons: 0, locker: 0 })).toBe(75);
  });
});

describe("the date as the steps read it", () => {
  const ride = {
    id: "s1", date: "2026-12-08", full: false, title: null, kind: "jcc", members: false, free: false, times: ["21:00", "23:00"], gather: false, noCarbon: false, description: null,
    price: null, seats: null, routeSlug: null, collect: "20:15", capacity: 40, left: 2, addons: ["g1"], closedTypes: ["Kids"], gender: null,
  } as unknown as RideSession;
  it("is today's booking session, bookable here and now, said without the year", () => {
    const s = bookSessionOf(ride, { name: "Open Sports Day", day: "Tuesday · 8 Dec", time: "9 PM – 11 PM", typeLeft: { Road: 0 } });
    expect(s).toMatchObject({ id: "s1", kind: "jcc", name: "Open Sports Day", community: false, free: false, seat: null, capacity: 40, addons: ["g1"], closedTypes: ["Kids"], typeLeft: { Road: 0 },
      day: "Tuesday · 8 Dec", time: "9 PM – 11 PM", opens: null, fbk: false, near: null });
    expect(s).not.toHaveProperty("handoff");
    expect(s).not.toHaveProperty("satLink");
    expect(bookSessionOf(ride, { name: "x", day: "d", time: "t" })).not.toHaveProperty("typeLeft");
  });
  it("prices a seat only where the session carries its own price, and counts a ride staff approve by its own places", () => {
    expect(bookSessionOf({ ...ride, kind: "paint", price: 130 } as RideSession, { name: "x", day: "d", time: "t" })).toMatchObject({ seat: 130, community: true });
    expect(bookSessionOf({ ...ride, kind: "event", price: null } as RideSession, { name: "x", day: "d", time: "t" }).seat).toBe(0);
    expect(bookSessionOf({ ...ride, kind: "saturday", approval: true, spots: 60, capacity: 200 } as RideSession, { name: "x", day: "d", time: "t" })).toMatchObject({ capacity: 60, approval: true, community: true });
    expect(bookSessionOf({ ...ride, capacity: null } as RideSession, { name: "x", day: "d", time: "t" }).capacity).toBe(12);
  });
});

describe("the steps' own words (XpBook.words.ts)", () => {
  it("are written in every language the site speaks, each text with its values in place", () => {
    expect(Object.keys(XP_BOOK_WORDS).sort()).toEqual([...LOCALE_CODES].sort());
    const keys = Object.keys(XP_BOOK_WORDS.en).sort();
    for (const locale of LOCALE_CODES) {
      const w = XP_BOOK_WORDS[locale] as Record<string, string>;
      expect(Object.keys(w).sort(), locale).toEqual(keys);
      for (const k of keys) {
        expect(w[k].trim(), `${locale}.${k}`).not.toBe("");
        expect((w[k].match(/\{0\}/g) ?? []).length, `${locale}.${k}`).toBe((XP_BOOK_WORDS.en as Record<string, string>)[k].match(/\{0\}/g)?.length ?? 0);
        expect(w[k], `${locale}.${k}`).not.toMatch(/[٠-٩۰-۹०-९০-৯]/); // Western digits in every language
      }
    }
    expect(xpBookWords("xx")).toEqual(xpBookWords("en"));
  });
  it("say the booth, never the desk, and no sentence that explains", () => {
    const en = xpBookWords("en");
    expect(en).toMatchObject({ details: "Your details", review: "Review", pay: "Pay", cancel: "Cancel", note: "Note for the booth", payAt: "{0} at the booth", another: "Book another" });
    expect(JSON.stringify(XP_BOOK_WORDS.en)).not.toMatch(/\bdesk\b|Complimentary|\bClub\b/i);
    // a non-bike session never reads a cycling word from here, but for the labels a bike ride's own screens use
    const { addRider, collect, compare, alsoErr, ...rest } = en;
    expect(`${addRider} ${collect} ${compare} ${alsoErr}`).toMatch(/rider|bikes/i);
    expect(Object.values(rest).join(" ")).not.toMatch(/\b(riders?|rides?|bikes?|cycling)\b/i);
  });
});

// ── The routes ─────────────────────────────────────────────────────────────────────────────
const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
const HEADERS = { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${TOKEN}`, "content-type": "application/json" };
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const future = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const SESSION = { id: future, session_date: future, day: "Tuesday", status: "open", capacity: 40, bike_slots: '{"_time":"21:00 - 23:00"}', event_kind: null, ride_kind: null, needs_approval: false, addons: "[]" };
type Call = { fn: string; body: Record<string, unknown> };
function db(over: Record<string, (body: Record<string, unknown>) => Response> = {}) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/rest/v1/sessions") || u.includes("/rpc/list_sessions")) return json([SESSION]);
    if (u.includes("/rest/v1/queue_public")) return new Response(null, { status: 200, headers: { "content-range": "0-0/3" } });
    const fn = /\/rpc\/([a-z_0-9]+)/.exec(u)?.[1] ?? "";
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
    calls.push({ fn, body });
    if (over[fn]) return over[fn](body);
    if (fn === "customer_profile") return json([{ id: "c1", name: "Sara Ali", height: 168 }]);
    if (fn === "my_bookings") return json(calls.some((c) => c.fn === "customer_create_booking")
      ? [{ id: "q1", session_id: future, session_date: future, status: "waiting", queue_num: 7, price: 75, paid: false, name: "Sara Ali", type_preference: "Road", rider_note: null }] : []);
    if (fn === "customer_create_booking") return json([{ id: "q1", queue_num: 7, status: "waiting", waitlist_num: null, price: 75 }]);
    if (fn === "booking_note_set") return json({ ok: true, note: body.p_note });
    if (fn === "customer_riders_list") return json([{ id: ID1, name: "Omar Khalid", height_cm: 180, bike_type: "Mountain" }]);
    if (fn === "customer_rider_save") return json({ id: ID2, ...(body.p_rider as object) });
    return json(true);
  }));
  return calls;
}
const req = (method: string, path: string, body?: unknown, headers: Record<string, string> = HEADERS) =>
  new Request(`https://micromobility.sa${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

describe("api/booking/riders", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); vi.stubEnv("MM_TEST_SITE_OPEN", "1"); /* saved riders are on in test mode (lib/xp/riders-on.ts) */ });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("lists the account's riders with the cookie's id and token", async () => {
    const calls = db();
    expect(await (await ridersList(req("GET", "/api/booking/riders"))).json()).toEqual({ ok: true, riders: [{ id: ID1, name: "Omar Khalid", heightCm: 180, bikeType: "Mountain" }] });
    expect(calls).toEqual([{ fn: "customer_riders_list", body: { p_id: "c1", p_token: TOKEN } }]);
  });
  it("answers not ok, and nothing more, without a sign-in, on a database without the function, or on a refusal", async () => {
    const calls = db();
    expect(await (await ridersList(req("GET", "/api/booking/riders", undefined, {}))).json()).toEqual({ ok: false });
    expect(calls).toEqual([]);
    db({ customer_riders_list: () => json({ code: "PGRST202", message: "Could not find the function public.customer_riders_list" }, 404) });
    expect(await (await ridersList(req("GET", "/api/booking/riders"))).json()).toEqual({ ok: false });
    db({ customer_riders_list: () => json({ code: "42501", message: "NOT_AUTHORIZED" }, 403) });
    expect(await (await ridersList(req("GET", "/api/booking/riders"))).json()).toEqual({ ok: false });
    db({ customer_riders_list: () => json({ not: "a list" }) });
    expect(await (await ridersList(req("GET", "/api/booking/riders"))).json()).toEqual({ ok: false });
  });
  it("removes one rider, from this site's pages alone, by an id that is one", async () => {
    let calls = db();
    expect((await ridersRemove(req("DELETE", "/api/booking/riders", { id: ID1 }, { ...HEADERS, origin: "https://evil.example" }))).status).toBe(403);
    expect((await ridersRemove(req("DELETE", "/api/booking/riders", { id: ID1 }, { origin: HEADERS.origin, "content-type": "application/json" }))).status).toBe(401);
    expect((await ridersRemove(req("DELETE", "/api/booking/riders", { id: "x' or 1=1" }))).status).toBe(400);
    expect(calls).toEqual([]);
    calls = db();
    expect(await (await ridersRemove(req("DELETE", "/api/booking/riders", { id: ID1 }))).json()).toEqual({ ok: true });
    expect(calls).toEqual([{ fn: "customer_rider_remove", body: { p_id: "c1", p_token: TOKEN, p_rider_id: ID1 } }]);
    db({ customer_rider_remove: () => json({ code: "PGRST202", message: "no such function" }, 404) });
    expect(await (await ridersRemove(req("DELETE", "/api/booking/riders", { id: ID1 }))).json()).toEqual({ ok: false });
  });
});

describe("api/booking, with what the rebuilt steps add", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); vi.stubEnv("MM_TEST_SITE_OPEN", "1"); /* saved riders are on in test mode (lib/xp/riders-on.ts) */ });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const body = { sessionId: future, riders: [{ name: "", height: "168", type: "Road" }], group: null, addons: [], promo: null, waiver: true, seatOnly: false };

  it("books exactly as before when neither is sent: no note, no rider kept", async () => {
    const calls = db();
    const b = await (await book(req("POST", "/api/booking", body))).json();
    expect(b.ok).toBe(true);
    expect(b).not.toHaveProperty("noteSaved");
    expect(calls.map((c) => c.fn).filter((fn) => fn === "booking_note_set" || fn === "customer_rider_save")).toEqual([]);
  });
  it("saves the note on the booking's first row and keeps the riders added, once the booking stands", async () => {
    const calls = db();
    const b = await (await book(req("POST", "/api/booking", { ...body, note: "  first time\non a road bike ", saveRiders: [{ name: "Lina Mai", height_cm: 138, bike_type: "Kids" }, { name: "A" }] }))).json();
    expect(b).toMatchObject({ ok: true, noteSaved: true });
    expect(b.tickets[0]).toMatchObject({ id: "q1", riderNote: "first time on a road bike" });
    const fns = calls.map((c) => c.fn);
    expect(fns.indexOf("booking_note_set")).toBeGreaterThan(fns.indexOf("customer_create_booking"));
    expect(calls.find((c) => c.fn === "booking_note_set")!.body).toEqual({ p_id: "c1", p_token: TOKEN, p_booking: "q1", p_note: "first time on a road bike" });
    expect(calls.filter((c) => c.fn === "customer_rider_save").map((c) => c.body)).toEqual([{ p_id: "c1", p_token: TOKEN, p_rider: { name: "Lina Mai", height_cm: 138, bike_type: "Kids" } }]);
  });
  it("keeps the other bikes of a rider who waits, by size, once the booking stands, and never says so when it did not", async () => {
    const wait = () => json([{ id: "q1", queue_num: 0, status: "waitlist", waitlist_num: 3, price: 75 }]);
    let calls = db({ customer_create_booking: wait, booking_wl_also: () => json({ ok: true, status: "waitlist" }) });
    const ask = { ...body, also: [["Hybrid", "Road", "Any"]] };
    let b = await (await book(req("POST", "/api/booking", ask))).json();
    expect(b.ok).toBe(true);
    expect(b).not.toHaveProperty("alsoSaved");
    expect(calls.find((c) => c.fn === "booking_wl_also")!.body).toMatchObject({ p_id: "c1", p_token: TOKEN, p_entry_id: "q1", p_also: { Hybrid: expect.any(String) } });
    expect(Object.keys(calls.find((c) => c.fn === "booking_wl_also")!.body.p_also as object)).toEqual(["Hybrid"]);
    // a database without the function: the waitlist place stands, and the steps are told the bikes were not kept
    db({ customer_create_booking: wait, booking_wl_also: () => json({ code: "PGRST202", message: "no such function" }, 404) });
    b = await (await book(req("POST", "/api/booking", ask))).json();
    expect(b).toMatchObject({ ok: true, alsoSaved: false });
    // seated at once: told as it now stands
    db({ customer_create_booking: wait, booking_wl_also: () => json({ ok: true, status: "waiting", type_preference: "Hybrid", size: "M", price: 57.5 }) });
    b = await (await book(req("POST", "/api/booking", ask))).json();
    expect(b.booked[0]).toMatchObject({ id: "q1", status: "waiting", price: 57.5 });
    // a rider with a place is asked nothing
    calls = db();
    await book(req("POST", "/api/booking", ask));
    expect(calls.map((c) => c.fn)).not.toContain("booking_wl_also");
  });
  it("still answers the booking when the note or a rider cannot be saved", async () => {
    db({ booking_note_set: () => json({ ok: false, error: "none" }), customer_rider_save: () => json({ code: "PGRST202", message: "no such function" }, 404) });
    const b = await (await book(req("POST", "/api/booking", { ...body, note: "hello", saveRiders: [{ name: "Lina Mai" }] }))).json();
    expect(b).toMatchObject({ ok: true, noteSaved: false });
    expect(b.tickets).toHaveLength(1);
    expect(b.tickets[0].riderNote ?? null).toBeNull();
  });
  it("saves the T-shirt size to the account before the booking on a ride that asks it, and says a size refused (2026-12-18)", async () => {
    let calls = db();
    expect((await (await book(req("POST", "/api/booking", { ...body, shirt: "xxl" }))).json()).ok).toBe(true);
    const fns = calls.map((c) => c.fn);
    expect(fns.indexOf("customer_set_shirt")).toBeGreaterThanOrEqual(0);
    expect(fns.indexOf("customer_set_shirt")).toBeLessThan(fns.indexOf("customer_create_booking"));
    expect(calls.find((c) => c.fn === "customer_set_shirt")!.body).toEqual({ p_id: "c1", p_token: TOKEN, p_size: "2XL" });
    // nothing sent, or nothing that is a size: nothing saved
    calls = db();
    await book(req("POST", "/api/booking", { ...body, shirt: "huge" }));
    expect(calls.map((c) => c.fn)).not.toContain("customer_set_shirt");
    calls = db({ customer_set_shirt: () => json({ code: "22023", message: "BAD_INPUT", details: "shirt" }, 400) });
    expect(await (await book(req("POST", "/api/booking", { ...body, shirt: "M" }))).json()).toEqual({ ok: false, error: "shirt_size" });
    expect(calls.map((c) => c.fn)).not.toContain("customer_create_booking");
    // a database without the function books as before; one that refuses the booking for want of a size says so
    db({ customer_set_shirt: () => json({ code: "PGRST202", message: "Could not find the function" }, 404) });
    expect((await (await book(req("POST", "/api/booking", { ...body, shirt: "M" }))).json()).ok).toBe(true);
    db({ customer_create_booking: () => json({ code: "P0001", message: "SHIRT_SIZE" }, 400) });
    expect(await (await book(req("POST", "/api/booking", body))).json()).toMatchObject({ ok: false, error: "shirt_size" });
  });
  it("saves nothing of either when the booking is refused", async () => {
    const calls = db({ customer_create_booking: () => json({ code: "P0001", message: "PLACE_GONE" }, 400) });
    const b = await (await book(req("POST", "/api/booking", { ...body, seatOnly: true, note: "hello", saveRiders: [{ name: "Lina Mai" }] }))).json();
    expect(b).toMatchObject({ ok: false, error: "place_gone" });
    expect(calls.map((c) => c.fn).filter((fn) => fn === "booking_note_set" || fn === "customer_rider_save")).toEqual([]);
  });
});
