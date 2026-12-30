import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FEATURE_OK, FEATURED_KINDS, bfMembersOf, fbkOf, featuredOf, kindNames, loadRides, loadSessionsById, oneTime, readSessions, resetRides, rideKind, routeSlugOf, sessionGenders, sessionName, sessionRows, SESSION_COLS, slotTimes, timesText, toSession, upcoming, withoutPetromin, type RideData, type RideSession, collectTime } from "../rides";
import { memoSettled } from "../memo";
import { typeOffered } from "../bike-kinds";

// The read of the sessions the lists show; the read that only numbers a day's addresses (the closed and called-off ones,
// lib/rides.ts sessionsNotShown) asks for other columns and is told apart by them.
const LISTED = "/rpc/list_sessions?select=id,session_date,status,";

// /experiences shows the booking system's own prices and sessions. The rules mirror the booking
// app and the database, so the page never promises a ride someone cannot book.

const row = (o: Record<string, unknown>) => ({ id: "2026-09-27", session_date: "2026-09-27", status: "open", title: null, ride_kind: null, event_kind: null, bike_slots: '{"_time":"21:00 - 23:00","_total":150,"_collect":"20:15"}', open_to_all: false, paid_ride: false, ...o });

describe("rideKind", () => {
  it("reads the kind the way the booking app does", () => {
    expect(rideKind({ event_kind: null, ride_kind: null })).toBe("jcc");
    expect(rideKind({ event_kind: "community", ride_kind: "snd96" })).toBe("snd96");
    expect(rideKind({ event_kind: null, ride_kind: "snd96" })).toBe("snd96");
    expect(rideKind({ event_kind: "community", ride_kind: "swim" })).toBe("swim");
    expect(rideKind({ event_kind: "community", ride_kind: "workshop" })).toBe("workshop");
    expect(rideKind({ event_kind: "community", ride_kind: "petromin" })).toBe("petromin");
    expect(rideKind({ event_kind: "community", ride_kind: "saturday" })).toBe("saturday");
    expect(rideKind({ event_kind: "community", ride_kind: null })).toBe("saturday");
    expect(rideKind({ event_kind: "community", ride_kind: "event" })).toBe("event"); // a ticketed event (2026-09-28)
    expect(rideKind({ event_kind: null, ride_kind: "event" })).toBe("jcc");
    // Run for Her (2026-10-05) is a kind of its own, never read as the Saturday ride
    expect(rideKind({ event_kind: "community", ride_kind: "runher" })).toBe("runher");
    expect(rideKind({ event_kind: null, ride_kind: "runher" })).toBe("jcc");
    // Victory Lap (2026-10-17) too
    expect(rideKind({ event_kind: "community", ride_kind: "vlap" })).toBe("vlap");
    expect(rideKind({ event_kind: null, ride_kind: "vlap" })).toBe("jcc");
    // and Arena Heros (2026-10-28), which read as the Saturday ride before the site knew it
    expect(rideKind({ event_kind: "community", ride_kind: "arena" })).toBe("arena");
    expect(rideKind({ event_kind: null, ride_kind: "arena" })).toBe("jcc");
    // a kind that is not a community event is a circuit night, whatever it says
    expect(rideKind({ event_kind: null, ride_kind: "swim" })).toBe("jcc");
    expect(rideKind({ event_kind: "community", ride_kind: "wed" })).toBe("wed"); // the Wednesday Community Ride (2026-11-25)
    expect(rideKind({ event_kind: null, ride_kind: "wed" })).toBe("jcc");
  });
});

describe("slotTimes", () => {
  it("reads the two times from the session settings", () => {
    expect(slotTimes('{"_time":"21:00 - 23:00"}')).toEqual(["21:00", "23:00"]);
    expect(slotTimes({ _time: "9:00-11:30" })).toEqual(["09:00", "11:30"]);
  });
  it("answers null for anything else", () => {
    for (const v of [null, undefined, "", "not json", "{}", '{"_time":"evening"}', 42]) expect(slotTimes(v)).toBeNull();
  });
});

describe("toSession", () => {
  it("shows a circuit night as open to all and paid", () => {
    expect(toSession(row({}))).toEqual({ id: "2026-09-27", date: "2026-09-27", full: false, fbk: false, title: null, kind: "jcc", members: false, free: false, times: ["21:00", "23:00"], gather: false, noCarbon: false, description: null, price: null, seats: null, routeSlug: null, collect: "20:15", approval: false, capacity: null, left: null, gender: null, closedTypes: [], featured: false });
  });
  it("marks a community ride members-only and free, unless the session says otherwise", () => {
    const sat = toSession(row({ event_kind: "community", ride_kind: "saturday", title: "Saturday Social Ride", bike_slots: '{"_time":"05:45 - 06:15"}' }));
    expect(sat).toMatchObject({ kind: "saturday", members: true, free: true, gather: true, title: "Saturday Social Ride", times: ["05:45", "06:15"], noCarbon: true });
    expect(toSession(row({ event_kind: "community", ride_kind: "workshop", open_to_all: true }))).toMatchObject({ members: false, free: true, gather: false });
    expect(toSession(row({ event_kind: "community", ride_kind: "saturday", paid_ride: true }))).toMatchObject({ members: true, free: false });
  });
  it("treats the National Day ride as a paid ride that gathers, members-only only where the row says so", () => {
    expect(toSession(row({ ride_kind: "snd96" }))).toMatchObject({ kind: "snd96", members: false, free: false, gather: true });
    // the database's members gate reads event_kind alone
    expect(toSession(row({ ride_kind: "snd96", event_kind: "community" }))).toMatchObject({ members: true, free: false });
    // not a ride staff approve either (the booking app's _isApprovalRide leaves it out, as _isCommunity does)
    expect(toSession(row({ ride_kind: "snd96", event_kind: "community", needs_approval: true }))).toMatchObject({ approval: false });
  });
  it("reads a ticketed event: its blurb, its seat price only when it is a paid ride, its seats, who may book", () => {
    const ev = { id: "2026-10-05-ev", event_kind: "community", ride_kind: "event", title: "Bike maintenance 101", description: "  Two hours on brakes, gears and flats.  ", price: 50, paid_ride: true, open_to_all: true, capacity: 40, bike_slots: '{"_time":"19:00 - 21:00"}' };
    expect(toSession(row(ev))).toMatchObject({ kind: "event", title: "Bike maintenance 101", description: "Two hours on brakes, gears and flats.", price: 50, seats: 40, members: false, free: false, gather: false });
    // a free event: the database charges nothing whatever the price column says (_fare_now)
    expect(toSession(row({ ...ev, paid_ride: false }))).toMatchObject({ free: true, price: null, seats: 40 });
    // a members' event, and one with no seats or blurb set
    expect(toSession(row({ ...ev, open_to_all: false }))).toMatchObject({ members: true });
    expect(toSession(row({ ...ev, capacity: null, description: "", price: "50" }))).toMatchObject({ seats: null, description: null, price: 50 });
    // seats and a price mean nothing on a ride
    expect(toSession(row({ capacity: 150, price: 75, paid_ride: true }))).toMatchObject({ kind: "jcc", price: null, seats: null });
  });
  it("reads Run for Her: members only, free, first come first served (nobody approves it), gathering then the start, no bike collection", () => {
    const run = { id: "2026-10-17-rh", session_date: "2026-10-17", event_kind: "community", ride_kind: "runher", title: "Run for Her", open_to_all: false, paid_ride: false, needs_approval: false, capacity: 80, bike_slots: '{"_time":"06:00 - 06:30"}' };
    expect(toSession(row(run))).toMatchObject({ id: "2026-10-17-rh", date: "2026-10-17", full: false, title: "Run for Her", kind: "runher", members: true, free: true, times: ["06:00", "06:30"], gather: true, noCarbon: true, description: null, price: null, seats: null, routeSlug: null, collect: null, approval: false, capacity: 80, left: null });
    // a _collect on the session means nothing on a run, and a full run still shows (its waitlist)
    expect(toSession(row({ ...run, bike_slots: '{"_time":"06:00 - 06:30","_collect":"05:15"}' }))!.collect).toBeNull();
    expect(toSession(row({ ...run, status: "full" }))).toMatchObject({ kind: "runher", full: true });
  });
  it("reads Victory Lap: members only (the database lets its tag holders in too), paid at its own price per athlete, doors then the first heat, no bikes", () => {
    const vl = { id: "2026-10-26-vl", session_date: "2026-10-26", event_kind: "community", ride_kind: "vlap", title: "Victory Lap", open_to_all: false, paid_ride: true, needs_approval: false, capacity: 300, price: 150, bike_slots: '{"_time":"16:30 - 17:15"}' };
    expect(toSession(row(vl))).toMatchObject({ id: "2026-10-26-vl", kind: "vlap", members: true, free: false, times: ["16:30", "17:15"], gather: true, price: 150, seats: null, collect: null, approval: false, capacity: 300 });
    // its settings ride along only when the read asked for them (SESSION_COLS_VL)
    expect("vl" in toSession(row(vl))!).toBe(false);
    expect(toSession(row({ ...vl, vl: { races: ["ws"] } }))!.vl).toEqual({ races: ["ws"] });
    expect("vl" in toSession(row({ ride_kind: "event", event_kind: "community", vl: { races: ["ws"] } }))!).toBe(false);
    // a price set on a free one means nothing
    expect(toSession(row({ ...vl, paid_ride: false }))).toMatchObject({ free: true, price: null });
  });
  it("reads where a session meets only when the read asked for it: the place, and a map link only when it is https (2026-10-05)", () => {
    expect(toSession(row({ event_kind: "community", ride_kind: "runher", location: " JYC ", meet_url: "https://maps.app.goo.gl/abc" }))).toMatchObject({ location: "JYC", meetUrl: "https://maps.app.goo.gl/abc" });
    expect(toSession(row({ location: "", meet_url: "http://maps.example/x" }))).toMatchObject({ location: null, meetUrl: null });
    expect(toSession(row({ location: null, meet_url: "javascript:alert(1)" }))).toMatchObject({ location: null, meetUrl: null });
    // a read without the columns (a database that does not have them yet) has neither field
    const bare = toSession(row({}))!;
    expect("location" in bare || "meetUrl" in bare).toBe(false);
  });
  it("reads the breakfast stop only when the read asked for it: trimmed, at most 80 characters, null when blank (2026-10-05)", () => {
    const sat = { event_kind: "community", ride_kind: "saturday" };
    expect(toSession(row({ ...sat, breakfast_name: "  Bean Box ", breakfast_name_ar: " بين بوكس " }))).toMatchObject({ breakfast: "Bean Box", breakfastAr: "بين بوكس" });
    expect(toSession(row({ ...sat, breakfast_name: "Bean Box", breakfast_name_ar: null }))).toMatchObject({ breakfast: "Bean Box", breakfastAr: null });
    expect(toSession(row({ ...sat, breakfast_name: "   ", breakfast_name_ar: "" }))).toMatchObject({ breakfast: null, breakfastAr: null });
    expect(toSession(row({ ...sat, breakfast_name: 42, breakfast_name_ar: ["x"] }))).toMatchObject({ breakfast: null, breakfastAr: null });
    expect(toSession(row({ ...sat, breakfast_name: "y".repeat(120) }))).toMatchObject({ breakfast: "y".repeat(80), breakfastAr: null });
    // cut at 80, with no space left at the end
    expect(toSession(row({ ...sat, breakfast_name: `${"x".repeat(79)} and more` }))!.breakfast).toBe("x".repeat(79));
    // a read without the columns (a database that does not have them yet) has neither field
    const bare = toSession(row(sat))!;
    expect("breakfast" in bare || "breakfastAr" in bare).toBe(false);
  });
  it("reads when riders are told where the ride meets only when the read asked for it, and only a real time (2026-10-06)", () => {
    expect("revealAt" in toSession(row({}))!).toBe(false);
    expect(toSession(row({ reveal_at: "2026-10-09T17:00:00+00:00" }))!.revealAt).toBe("2026-10-09T17:00:00+00:00");
    expect(toSession(row({ reveal_at: null }))!.revealAt).toBeNull();
    expect(toSession(row({ reveal_at: "soon" }))!.revealAt).toBeNull();
  });
  it("carries the route a ride follows, when the slug is one the Routes page could hold", () => {
    expect(toSession(row({ route_slug: "obhur-coast" }))?.routeSlug).toBe("obhur-coast");
    for (const bad of ["Obhur Coast", "-x", "a--b", "", null, 42, "x".repeat(61)]) expect(routeSlugOf(bad), String(bad)).toBeNull();
  });
  it("shows a full session, and leaves out closed, deleted and Petromin ones", () => {
    expect(toSession(row({ status: "full" }))?.full).toBe(true);
    for (const status of ["closed", "deleted", null]) expect(toSession(row({ status }))).toBeNull();
    expect(toSession(row({ event_kind: "community", ride_kind: "petromin" }))).toBeNull();
    // unless asked for (Experiences' Petromin Days, 2026-10-12): members-only, with Road Carbon
    expect(toSession(row({ event_kind: "community", ride_kind: "petromin", paid_ride: true }), false, true)).toMatchObject({ kind: "petromin", members: true, free: false, noCarbon: false });
    expect(toSession(row({ event_kind: "community", ride_kind: "petromin", status: "closed" }), false, true)).toBeNull();
    // the KAUST Triathlon rents Road Carbon too (the user, 2026-11-25)
    expect(toSession(row({ event_kind: "community", ride_kind: "ktri" }))?.noCarbon).toBe(false);
    expect(toSession(row({ session_date: "27/09/2026" }))).toBeNull();
  });
});

// Full, no waitlist (the user, 2026-11-13: "add an option to show that a session is fully booked see you on the next
// session/saturday without hiding the session so people don't think it has cancelled"; the booking app's _sessFb): a
// closed session whose settings carry _fbk, beside _time, and that is not called off, not a draft and not on its timer.
describe("Full, no waitlist (bike_slots._fbk on a closed session, 2026-11-13)", () => {
  // the read asks for the three columns that tell it from a night called off (SESSION_COLS_FBK)
  const FB = { status: "closed", bike_slots: '{"_time":"21:00 - 23:00","_fbk":1}', cancelled_at: null, draft: false, opens_at: null };
  const SAT_FB = { ...FB, event_kind: "community", ride_kind: "saturday", needs_approval: true, bike_slots: '{"_time":"05:45 - 06:15","_fbk":1}' };

  it("shows an open session and a full one as before, neither fully booked", () => {
    expect(toSession(row({ cancelled_at: null, draft: false, opens_at: null }))).toMatchObject({ full: false, fbk: false });
    expect(toSession(row({ status: "full", cancelled_at: null, draft: false, opens_at: null }))).toMatchObject({ full: true, fbk: false });
    // the mark on a session still open or full means nothing until staff close it
    expect(toSession(row({ ...FB, status: "open" }))).toMatchObject({ full: false, fbk: false });
    expect(toSession(row({ ...FB, status: "full" }))).toMatchObject({ full: true, fbk: false });
  });
  it("shows a closed session staff marked, as fully booked and never as full with a waitlist", () => {
    expect(toSession(row(FB))).toMatchObject({ id: "2026-09-27", kind: "jcc", full: false, fbk: true, times: ["21:00", "23:00"] });
    expect(toSession(row(SAT_FB))).toMatchObject({ kind: "saturday", full: false, fbk: true, approval: true });
    // the settings as an object too, and any true mark
    expect(toSession(row({ ...FB, bike_slots: { _time: "21:00 - 23:00", _fbk: true } }))?.fbk).toBe(true);
    expect(fbkOf(row(FB))).toBe(true);
  });
  it("leaves out a closed session without the mark, as before", () => {
    for (const bike_slots of ['{"_time":"21:00 - 23:00"}', '{"_time":"21:00 - 23:00","_fbk":0}', '{"_time":"21:00 - 23:00","_fbk":null}', '{"_fbk_x":1}', "not json", null]) {
      expect(toSession(row({ ...FB, bike_slots })), String(bike_slots)).toBeNull();
    }
  });
  it("never shows a night called off, a draft or one waiting on its timer as fully booked", () => {
    expect(toSession(row({ ...FB, cancelled_at: "2026-09-26T10:00:00+00:00" }))).toBeNull();
    expect(toSession(row({ ...FB, draft: true }))).toBeNull();
    expect(toSession(row({ ...FB, opens_at: "2026-09-26T18:00:00+00:00" }))).toBeNull();
    expect(toSession(row({ ...SAT_FB, cancelled_at: "2026-09-26T10:00:00+00:00" }))).toBeNull();
  });
  it("never takes a row read without those three columns for one: a database that refused them shows no closed session", () => {
    for (const col of ["cancelled_at", "draft", "opens_at"]) {
      const bare = Object.fromEntries(Object.entries(row(FB)).filter(([k]) => k !== col));
      expect(toSession(bare), col).toBeNull();
      expect(fbkOf(bare), col).toBe(false);
    }
  });
  it("leaves a Petromin night closed as fully booked to Experiences alone, as every Petromin night", () => {
    const pm = row({ ...FB, event_kind: "community", ride_kind: "petromin", paid_ride: true });
    expect(toSession(pm)).toBeNull();
    expect(toSession(pm, false, true)).toMatchObject({ kind: "petromin", fbk: true, full: false });
  });
  it("says so on a session read by id whatever its state, when the read asked for the columns", () => {
    expect(toSession(row(FB), true)?.fbk).toBe(true);
    expect(toSession(row({ status: "closed" }), true)?.fbk).toBe(false);
  });
});

describe("the breakfast spot for members only (bike_slots._bfm, 2026-11-13)", () => {
  it("reads the mark from JSON text or an object, and sets bfMembers only when it is on", () => {
    expect(bfMembersOf('{"_time":"06:00 - 06:30","_bfm":1}')).toBe(true);
    expect(bfMembersOf({ _bfm: 1 })).toBe(true);
    expect(bfMembersOf('{"_time":"06:00 - 06:30"}')).toBe(false);
    expect(bfMembersOf("not json")).toBe(false);
    expect(bfMembersOf(null)).toBe(false);
    const row = { id: "2099-10-24", session_date: "2099-10-24", status: "open", event_kind: "community", ride_kind: "saturday" };
    expect(toSession({ ...row, bike_slots: '{"_time":"06:00 - 06:30","_bfm":1}' })!.bfMembers).toBe(true);
    expect(toSession({ ...row, bike_slots: '{"_time":"06:00 - 06:30"}' })!).not.toHaveProperty("bfMembers");
  });
});

describe("when bikes go out", () => {
  it("is the session's own time, or 45 minutes before the start, as the booking app's", () => {
    expect(collectTime('{"_time":"21:00 - 23:00","_collect":"20:15"}')).toBe("20:15");
    expect(collectTime('{"_time":"21:00 - 23:00"}')).toBe("20:15");
    expect(collectTime({ _time: "6:30 - 8:00" })).toBe("05:45");
    expect(collectTime({ _time: "00:20 - 02:00" })).toBe("00:00");
    expect(collectTime("{}")).toBeNull();
    expect(collectTime("not json")).toBeNull();
  });
  it("is said only on a ride with bikes that does not gather", () => {
    expect(toSession(row({ bike_slots: '{"_time":"21:00 - 23:00"}' }))!.collect).toBe("20:15");
    expect(toSession(row({ event_kind: "community", ride_kind: "saturday", bike_slots: '{"_time":"05:45 - 06:15"}' }))!.collect).toBeNull();
    expect(toSession(row({ event_kind: "community", ride_kind: "swim", bike_slots: '{"_time":"18:00 - 19:00"}' }))!.collect).toBeNull();
  });
});

describe("upcoming", () => {
  const s = (date: string, times: [string, string] | null, id = date): RideSession => ({ id, date, full: false, title: null, kind: "jcc", members: false, free: false, times, gather: false, noCarbon: false, description: null, price: null, seats: null, routeSlug: null, collect: null });
  it("keeps what is still ahead, soonest first", () => {
    const got = upcoming([s("2026-09-29", ["21:00", "23:00"]), s("2026-09-23", ["21:00", "23:00"]), s("2026-09-27", ["21:00", "23:00"]), s("2026-09-27", ["18:00", "19:00"], "pool")], "2026-09-24T22:30");
    expect(got.map((x) => x.id)).toEqual(["pool", "2026-09-27", "2026-09-29"]);
  });
  it("drops tonight's session once it is over", () => {
    const tonight = [s("2026-09-24", ["18:00", "19:00"], "pool"), s("2026-09-24", ["21:00", "23:00"], "circuit"), s("2026-09-24", ["22:00", "01:00"], "late"), s("2026-09-24", null, "untimed")];
    expect(upcoming(tonight, "2026-09-24T18:30").map((x) => x.id)).toEqual(["untimed", "pool", "circuit", "late"]);
    expect(upcoming(tonight, "2026-09-24T22:30").map((x) => x.id)).toEqual(["untimed", "circuit", "late"]);
    expect(upcoming(tonight, "2026-09-24T23:00").map((x) => x.id)).toEqual(["untimed", "late"]);
  });
});

describe("loadRides", () => {
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  const PRICES = [{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }, { type: "bad", price: "free" }];
  const ok = () => vi.fn(async (url: string) => json(url.includes("ride_prices") ? PRICES : [row({}), row({ id: "p", event_kind: "community", ride_kind: "petromin" })]));

  beforeEach(() => {
    resetRides();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("asks for the prices and today's sessions on, and keeps them for a minute", async () => {
    const f = ok();
    const at = Date.parse("2026-09-24T21:30:00Z"); // 00:30 on the 25th in Riyadh
    const a = await loadRides(f as unknown as typeof fetch, at);
    expect(a?.prices).toEqual([{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }]);
    expect(a?.sessions.map((x) => x.id)).toEqual(["2026-09-27", "p"]); // the Petromin night too, for Experiences alone (withoutPetromin)
    expect(withoutPetromin(a!.sessions).map((x) => x.id)).toEqual(["2026-09-27"]);
    const urls = f.mock.calls.map((c) => c[0] as string);
    expect(urls).toContain("https://example.supabase.co/rest/v1/ride_prices?select=*");
    // open and full sessions, and the closed ones marked Full, no waitlist (fbkOf; the rest of its rule is toSession's)
    expect(urls.find((u) => u.includes(LISTED))).toContain("&session_date=gte.2026-09-25&or=(status.in.(open,full),and(status.eq.closed,bike_slots.like.*_fbk*))&order=session_date.asc,id.asc&limit=200&offset=0");
    expect(await loadRides(f as unknown as typeof fetch, at + 30_000)).toBe(a);
    expect(f).toHaveBeenCalledTimes(4); // the prices, the sessions, the ones not listed (for the addresses' numbers), and the open night's places
    expect(await loadRides(f as unknown as typeof fetch, at + 61_000)).toBe(a); // past the minute: served as it is, refreshed behind
    await memoSettled();
    expect(f).toHaveBeenCalledTimes(8);
  });

  it("reads the sessions ahead that are not listed too, only to number a day's addresses, and keeps the copy held when that read fails", async () => {
    const J = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    const shown = { id: "2026-09-27-sw-2", session_date: "2026-09-27", status: "open", title: null, ride_kind: "swim", event_kind: "community", bike_slots: JSON.stringify({ _time: "21:00 - 22:00" }), open_to_all: true, paid_ride: true, capacity: null, needs_approval: false };
    const closed = { id: "2026-09-27-sw", session_date: "2026-09-27", ride_kind: "swim", event_kind: "community", bike_slots: JSON.stringify({ _time: "17:00 - 18:00" }) };
    const van = { id: "2026-09-27-kv", session_date: "2026-09-27", ride_kind: "ktbus", event_kind: "community", bike_slots: JSON.stringify({ _time: "05:00", _veh: "van" }) };
    let down = false;
    const f = vi.fn(async (url: string) => (url.includes("ride_prices") ? J([]) : url.includes("status=not.in.(open,full,deleted)") ? (down ? J({}, 503) : J([closed, van])) : url.includes(LISTED) ? J([shown]) : J([])));
    const at = Date.parse("2026-09-24T21:30:00Z");
    const a = await loadRides(f as unknown as typeof fetch, at);
    expect(a?.sessions.map((x) => x.id)).toEqual(["2026-09-27-sw-2"]); // never listed
    expect(a?.others).toEqual([{ id: "2026-09-27-sw", kind: "swim", date: "2026-09-27", times: ["17:00", "18:00"] }]); // the transport's two vehicles are one entry: left out
    // never the ones staff deleted (empty, made by mistake: the row stays): one held the plain date, and the one made in its place got -2
    const other = f.mock.calls.map((c) => String(c[0])).find((u) => u.includes("status=not.in."));
    expect(other).toContain("/rpc/list_sessions?select=id,session_date,ride_kind,event_kind,bike_slots,title,title_ar,open_to_all,paid_ride,price,needs_approval,closed_types,location,meet_url,reveal_at,cancelled_at,draft,opens_at,ride_status,off_reason&session_date=gte.2026-09-25&status=not.in.(open,full,deleted)&order=session_date.asc,id.asc&limit=200");
    down = true;
    await loadRides(f as unknown as typeof fetch, at + 61_000);
    await memoSettled();
    expect((await loadRides(f as unknown as typeof fetch, at + 62_000))?.others).toEqual(a?.others);
  });

  it("shares a whole read alone with the other Worker instances: one that half worked stays with its own, and the edge keeps the last whole copy", async () => {
    type Part = "prices" | "sessions" | "others" | "places" | "types";
    /** The database with Road at this price, one part of the read not answering. */
    const db = (road: number, down?: Part) => vi.fn(async (url: string, init?: RequestInit) => {
      const part: Part = init?.method === "HEAD" ? "places" : url.includes("/queue_public?") ? "types" : url.includes("ride_prices") ? "prices" : url.includes(LISTED) ? "sessions" : "others";
      if (part === down) return json({ message: "down" }, 503);
      if (part === "places") return new Response(null, { status: 200, headers: { "content-range": "0-0/3" } });
      if (part === "sessions") return json([row({}), row({ id: "2026-09-28", session_date: "2026-09-28", bike_slots: '{"_time":"21:00 - 23:00","Road":10,"Hybrid":5}' })]);
      return json(part === "prices" ? [{ type: "Road", price: road }] : []);
    });
    const edge = new Map<string, Response>();
    vi.stubGlobal("caches", { default: { match: async (k: string) => edge.get(k)?.clone(), put: async (k: string, r: Response) => { edge.set(k, r); } } });
    const copy = async () => { const r = [...edge.values()][0].clone(); return { at: Number(r.headers.get("x-mm-read-at")), road: ((await r.json()) as RideData).prices[0].price }; };
    const read = async (f: ReturnType<typeof db>, now: number) => { const r = await loadRides(f as unknown as typeof fetch, now); await memoSettled(); return r; };
    const at = Date.parse("2026-09-24T21:30:00Z");
    for (const part of ["prices", "sessions", "others", "places", "types"] as const) {
      edge.clear();
      resetRides();
      expect((await read(db(75), at))?.sessions.map((x) => x.left), part).toEqual([9, 12]);
      expect(await copy(), part).toEqual({ at, road: 75 });
      // its minute is up, and a part of the read does not answer: what came back is this instance's alone
      await read(db(80, part), at + 61_000);
      expect(await copy(), part).toEqual({ at, road: 75 });
      // another instance a moment later finds nothing fresh at the edge, so it asks the database, and shares what it read
      resetRides();
      expect((await read(db(90), at + 70_000))?.prices, part).toEqual([{ type: "Road", price: 90 }]);
      expect(await copy(), part).toEqual({ at: at + 70_000, road: 90 });
    }
    // a new instance with no copy anywhere, its prices not answering: it shows its dates without them, and shares nothing
    edge.clear();
    resetRides();
    const cold = await read(db(75, "prices"), at);
    expect([cold?.prices, cold?.sessions.length, edge.size]).toEqual([[], 2, 0]);
  });

  it("marks one staff called off, never a draft, and still numbers the day when the database lacks those columns", async () => {
    const J = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    const row = { id: "2026-09-27-sw", session_date: "2026-09-27", ride_kind: "swim", event_kind: "community", bike_slots: "{}", open_to_all: true, paid_ride: true, draft: false, opens_at: null, cancelled_at: "2026-09-20T10:00:00Z" };
    const others = (old: boolean) => async (url: string) => (!url.includes("status=not.in.") ? J([])
      : old && url.includes("cancelled_at") ? J({ code: "42703", message: "column sessions.cancelled_at does not exist" }, 400) : J(old ? [{ ...row, cancelled_at: undefined }] : [row, { ...row, id: "d", draft: true }]));
    const at = Date.parse("2026-09-24T21:30:00Z");
    const a = await loadRides(others(false) as unknown as typeof fetch, at);
    expect(a?.others?.map((o) => [o.id, !!o.off])).toEqual([["2026-09-27-sw", true], ["d", false]]);
    expect(a?.others?.[0].off?.free).toBe(false); // a paid night called off is never said to have been free
    await loadRides(others(true) as unknown as typeof fetch, at + 61_000);
    await memoSettled();
    expect((await loadRides(others(true) as unknown as typeof fetch, at + 62_000))?.others?.map((o) => [o.id, !!o.off])).toEqual([["2026-09-27-sw", false]]);
  });

  it("reads every session ahead, a page at a time, and keeps the last copy when a page fails (bug hunt 2026-11-18)", async () => {
    const day = (i: number) => new Date(Date.UTC(2026, 9, 1) + i * 864e5).toISOString().slice(0, 10);
    const all = Array.from({ length: 250 }, (_, i) => row({ id: `${day(Math.floor(i / 3))}-${i}`, session_date: day(Math.floor(i / 3)), status: "full" }));
    const paged = (failSecond = false) => vi.fn(async (url: string) => {
      if (url.includes("ride_prices")) return json(PRICES);
      const from = Number(url.match(/offset=(\d+)/)?.[1] ?? 0), n = Number(url.match(/limit=(\d+)/)?.[1] ?? 1e9);
      return failSecond && from > 0 ? json({ message: "down" }, 503) : json(all.slice(from, from + n));
    });
    const at = Date.parse("2026-09-24T21:30:00Z");
    const f = paged();
    const a = await loadRides(f as unknown as typeof fetch, at);
    expect(a?.sessions).toHaveLength(250);
    expect(a?.sessions.at(-1)?.id).toBe(all[249].id);
    expect(f.mock.calls.filter((c) => String(c[0]).includes(LISTED))).toHaveLength(2);
    resetRides();
    const b = await loadRides(paged(true) as unknown as typeof fetch, at);
    // a half list never stands for the whole, and on an instance with no copy the prices alone are not kept (and written
    // to the edge) as a whole copy with no dates: nothing read, so the edge's last good copy stands in (full review 2026-12-24)
    expect(b).toBeNull();
  });

  it("counts the places left on an open night nobody approves, as a number only", async () => {
    const taken = (n: number) => new Response(null, { status: 200, headers: { "content-range": `0-0/${n}` } });
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return taken(url.includes("session_id=eq.2026-09-27") ? 148 : 0);
      if (url.includes("ride_prices")) return json(PRICES);
      return json([row({ capacity: 150 }), row({ id: "2026-09-28", session_date: "2026-09-28" }), row({ id: "full", session_date: "2026-09-29", status: "full" }),
        row({ id: "sat", session_date: "2026-09-30", event_kind: "community", ride_kind: "saturday" })]);
    });
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    expect(Object.fromEntries(r!.sessions.map((x) => [x.id, x.left]))).toEqual({ "2026-09-27": 2, "2026-09-28": 12, full: null, sat: null });
    const head = f.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "HEAD").map((c) => c[0] as string);
    expect(head).toHaveLength(2);
    expect(head[0]).toMatch(/queue_public\?select=id&session_id=eq\.2026-09-27&status=not\.in\.\(cancelled,removed,noshow\)&or=\(type_preference\.is\.null,type_preference\.neq\.Own\)/);
    await memoSettled();
  });

  it("takes the bikes out of service off the places left, as the booking app's spotsLeft and the database's _out_bikes_guard (2026-11-06)", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/10" } });
      if (url.includes("ride_prices")) return json(PRICES);
      return json([row({ capacity: 12, out_bikes: { Hybrid: 2 } }), row({ id: "2026-09-28", session_date: "2026-09-28", out_bikes: { Road: 1.7, Kids: -3, Gravel: "x" } }),
        row({ id: "2026-09-29", session_date: "2026-09-29", capacity: 12, out_bikes: { Road: 5 } }), row({ id: "2026-09-30", session_date: "2026-09-30", out_bikes: {} })]);
    });
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads[0]).toContain(",closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&");
    // 12 less 2 out less 10 booked: none left, where the cards said 2; 12 - 1 - 10; never below none; nothing out
    expect(r!.sessions.map((x) => [x.id, x.out, x.left])).toEqual([["2026-09-27", 2, 0], ["2026-09-28", 1, 1], ["2026-09-29", 5, 0], ["2026-09-30", 0, 2]]);
    await memoSettled();
  });

  it("counts the bikes booked for service (svc_out) as out too, the larger of the two for each type, as the database's _out_eff", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/8" } });
      if (url.includes("ride_prices")) return json(PRICES);
      return json([row({ capacity: 12, out_bikes: {}, svc_out: { Road: 3 } }), row({ id: "2026-09-28", session_date: "2026-09-28", capacity: 12, out_bikes: { Road: 2, Hybrid: 1 }, svc_out: '{"Road":1,"Hybrid":2}' })]);
    });
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    // 12 less 3 for service less 8 booked; 12 less (Road 2 + Hybrid 2) less 8 booked
    expect(r!.sessions.map((x) => [x.id, x.out, x.left])).toEqual([["2026-09-27", 3, 1], ["2026-09-28", 4, 0]]);
    await memoSettled();
  });

  it("reads on without the bikes out of service on a database that does not have the column, counting none", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/10" } });
      if (url.includes("ride_prices")) return json(PRICES);
      return url.includes("out_bikes") ? json({ code: "42703", message: "column list_sessions.out_bikes does not exist" }, 400) : json([row({ capacity: 12 })]);
    });
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads).toHaveLength(2);
    expect(reads[1]).toContain(",gender_only,closed_types,title_ar,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-09-25");
    expect(r!.sessions.map((x) => [x.id, "out" in x, x.left])).toEqual([["2026-09-27", false, 2]]);
    await memoSettled();
  });

  // Full, no waitlist (2026-11-13): the closed sessions marked _fbk come back with what tells one from a night called off
  const FBK = { status: "closed", bike_slots: '{"_time":"21:00 - 23:00","_fbk":1}', cancelled_at: null, draft: false, opens_at: null };
  it("lists a session closed as fully booked, with no places counted, and leaves out a night called off, a draft and one on its timer", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/3" } });
      if (url.includes("ride_prices")) return json(PRICES);
      return json([row({ cancelled_at: null, draft: false, opens_at: null }), row({ ...FBK, id: "fb", session_date: "2026-09-28" }),
        row({ ...FBK, id: "off", session_date: "2026-09-29", cancelled_at: "2026-09-25T09:00:00+00:00" }), row({ ...FBK, id: "draft", session_date: "2026-09-29", draft: true }),
        row({ ...FBK, id: "timed", session_date: "2026-09-29", opens_at: "2026-09-28T18:00:00+00:00" }), row({ id: "shut", session_date: "2026-09-30", status: "closed", cancelled_at: null, draft: false, opens_at: null })]);
    });
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads).toHaveLength(1);
    expect(reads[0]).toContain(",out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-09-25&or=(status.in.(open,full),and(status.eq.closed,bike_slots.like.*_fbk*))&");
    expect(r!.sessions.map((x) => [x.id, x.full, x.fbk, x.left])).toEqual([["2026-09-27", false, false, 9], ["fb", false, true, null]]);
    // the places are counted on the open night alone: nobody books the closed one
    const head = f.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "HEAD").map((c) => String(c[0]));
    expect(head).toEqual([expect.stringContaining("session_id=eq.2026-09-27&")]);
    await memoSettled();
  });

  it("reads on without those columns on a database that does not have them, and then shows no closed session", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/0" } });
      if (url.includes("ride_prices")) return json(PRICES);
      if (url.includes("opens_at")) return json({ code: "42703", message: "column list_sessions.opens_at does not exist" }, 400);
      // the database's answer to the read without them: the marked session comes back, without its three columns
      return json([row({}), row({ id: "fb", session_date: "2026-09-28", status: "closed", bike_slots: '{"_time":"21:00 - 23:00","_fbk":1}' })]);
    });
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads).toHaveLength(2);
    expect(reads[1]).toContain(",title_ar,out_bikes,svc_out,hide_queue,spots,public_at,addons,ask_shirt&session_date=gte.2026-09-25&or=(");
    expect(r!.sessions.map((x) => [x.id, x.fbk])).toEqual([["2026-09-27", false]]);
    await memoSettled();
  });

  it("counts a rider on their own bike on a Petromin night, where they hold a place (_ownTakesPlace)", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/10" } });
      return json(url.includes("ride_prices") ? PRICES : [row({ id: "pm", event_kind: "community", ride_kind: "petromin", needs_approval: false, capacity: 40 })]);
    });
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    expect(r!.sessions.map((x) => [x.id, x.left])).toEqual([["pm", 30]]);
    const head = f.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === "HEAD")![0] as string;
    expect(head).toBe("https://example.supabase.co/rest/v1/queue_public?select=id&session_id=eq.pm&status=not.in.(cancelled,removed,noshow)");
    await memoSettled();
  });

  it("keeps the last good copy of each through a failed read", async () => {
    const a = await loadRides(ok() as unknown as typeof fetch, 0);
    const half = vi.fn(async (url: string) => (url.includes("ride_prices") ? json({ message: "down" }, 503) : json([])));
    expect(await loadRides(half as unknown as typeof fetch, 70_000)).toBe(a); // served as it was while the refresh runs
    await memoSettled();
    const b = await loadRides(half as unknown as typeof fetch, 80_000);
    expect(b?.prices).toHaveLength(2); // the prices' read failed: kept
    expect(b?.sessions).toEqual([]); // the sessions' read answered: taken
    const down = vi.fn(async () => { throw new Error("offline"); });
    expect(await loadRides(down as unknown as typeof fetch, 140_000)).toBe(b);
    await memoSettled();
    expect((await loadRides(down as unknown as typeof fetch, 150_000))?.prices).toHaveLength(2);
  });

  it("asks where each session meets as a group of its own, and reads on without it on a database that does not have it", async () => {
    const f = vi.fn(async (url: string) => (url.includes("ride_prices") ? json(PRICES)
      : url.includes("meet_url") ? json({ code: "42703", message: "column sessions.meet_url does not exist" }, 400) : json([row({})])));
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads[0]).toContain("needs_approval,description,price,route_slug,location,meet_url,breakfast_name,breakfast_name_ar,reveal_at,vl,gender_only,closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-09-25");
    // the place alone is left out: the breakfast stop and the announce time are groups of their own
    expect(reads[1]).toContain("needs_approval,description,price,route_slug,breakfast_name,breakfast_name_ar,reveal_at,vl,gender_only,closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-09-25");
    expect(r?.sessions.map((x) => x.id)).toEqual(["2026-09-27"]);
    await memoSettled();
  });

  const SAT = row({ id: "sat", session_date: "2026-09-26", event_kind: "community", ride_kind: "saturday", bike_slots: '{"_time":"05:45 - 06:15"}', location: null, meet_url: null });
  it("asks for the breakfast stop as a group of its own, and carries it on each session (2026-10-05)", async () => {
    const f = vi.fn(async (url: string) => (url.includes("ride_prices") ? json(PRICES)
      : json([{ ...SAT, breakfast_name: " Bean Box ", breakfast_name_ar: "بين بوكس" }, row({ location: null, meet_url: null, breakfast_name: null, breakfast_name_ar: null })])));
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads).toHaveLength(1);
    expect(reads[0]).toContain("select=id,session_date,status,title,ride_kind,event_kind,bike_slots,open_to_all,paid_ride,capacity,needs_approval,description,price,route_slug,location,meet_url,breakfast_name,breakfast_name_ar,reveal_at,vl,gender_only,closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&");
    expect(r?.sessions.map((x) => [x.id, x.breakfast, x.breakfastAr])).toEqual([["sat", "Bean Box", "بين بوكس"], ["2026-09-27", null, null]]);
    await memoSettled();
  });

  it("reads on without Victory Lap's settings on a database that does not have them (rentals 20261017210000)", async () => {
    const VL = row({ id: "2026-10-26-vl", session_date: "2026-10-26", event_kind: "community", ride_kind: "vlap", paid_ride: true, price: 150, bike_slots: '{"_time":"16:30 - 17:15"}' });
    const f = vi.fn(async (url: string) => (url.includes("ride_prices") ? json(PRICES)
      : url.includes(",vl,") ? json({ code: "42703", message: "column sessions.vl does not exist" }, 400) : json([VL])));
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads).toHaveLength(2);
    expect(reads[1]).toContain("location,meet_url,breakfast_name,breakfast_name_ar,reveal_at,gender_only,closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-09-25");
    expect(r!.sessions[0]).toMatchObject({ id: "2026-10-26-vl", kind: "vlap", price: 150 });
    expect("vl" in r!.sessions[0]).toBe(false);
    await memoSettled();
  });

  it("reads on without the breakfast stop on a database that does not have it, keeping the place", async () => {
    const f = vi.fn(async (url: string) => (url.includes("ride_prices") ? json(PRICES)
      : url.includes("breakfast_name_ar") ? json({ code: "42703", message: "column sessions.breakfast_name_ar does not exist" }, 400) : json([SAT])));
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2026-09-24T21:30:00Z"));
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads).toHaveLength(2);
    expect(reads[1]).toContain("needs_approval,description,price,route_slug,location,meet_url,reveal_at,vl,gender_only,closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-09-25");
    const s = r!.sessions[0];
    expect(s).toMatchObject({ id: "sat", kind: "saturday", location: null, meetUrl: null });
    expect("breakfast" in s || "breakfastAr" in s).toBe(false);
    await memoSettled();
  });

  it("answers null when it never read anything", async () => {
    const down = vi.fn(async () => { throw new Error("offline"); });
    expect(await loadRides(down as unknown as typeof fetch, 0)).toBeNull();
  });
});

describe("sessionRows", () => {
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  beforeEach(() => resetRides());
  it("asks for the new columns, and asks again without them when the database does not have them yet", async () => {
    // PostgREST refuses the whole read (400, 42703) for a column that does not exist
    const f = vi.fn(async (url: string) => (url.includes("route_slug") ? json({ code: "42703", message: "column sessions.route_slug does not exist" }, 400) : json([{ id: "a" }])));
    expect(await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", undefined, 1000)).toEqual([{ id: "a" }]);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f.mock.calls[0][0]).toContain("select=id,session_date,status,title,ride_kind,event_kind,bike_slots,open_to_all,paid_ride,capacity,needs_approval,description,price,route_slug&id=eq.a");
    expect(f.mock.calls[1][0]).toContain("select=id,session_date,status,title,ride_kind,event_kind,bike_slots,open_to_all,paid_ride,capacity,needs_approval&id=eq.a");
    // for the next ten minutes the old columns are asked for straight away; then the new ones are tried again
    expect(await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", undefined, 2000)).toEqual([{ id: "a" }]);
    expect(f).toHaveBeenCalledTimes(3);
    expect(f.mock.calls[2][0]).not.toContain("route_slug");
    await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", undefined, 1000 + 11 * 60_000);
    expect(f.mock.calls[3][0]).toContain("route_slug");
  });
  it("takes the new columns when the database has them, and passes any other failure on", async () => {
    const ok = vi.fn(async () => json([{ id: "a", route_slug: "obhur-coast" }]));
    expect(await sessionRows(ok as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a")).toEqual([{ id: "a", route_slug: "obhur-coast" }]);
    expect(ok).toHaveBeenCalledTimes(1);
    const down = vi.fn(async () => json({ message: "down" }, 503));
    await expect(sessionRows(down as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a")).rejects.toThrow("503");
    expect(down).toHaveBeenCalledTimes(1);
  });

  const BF = "breakfast_name_ar,breakfast_offer_en,breakfast_offer_ar";
  const missingCol = (name: string) => json({ code: "42703", details: null, hint: null, message: `column sessions.${name} does not exist` }, 400);
  const urls = (f: { mock: { calls: unknown[][] } }) => f.mock.calls.map((c) => String(c[0]));

  it("leaves out only the group of columns the database does not have, and only that group for ten minutes", async () => {
    // the breakfast stop's columns are not there yet; the 2026-09-28 ones are
    const f = vi.fn(async (url: string) => (url.includes("breakfast_name_ar") ? missingCol("breakfast_name_ar") : json([{ id: "a" }])));
    expect(await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", "id", 1000, { optional: [BF] })).toEqual([{ id: "a" }]);
    expect(urls(f)).toEqual([
      `https://x.supabase.co/rest/v1/rpc/list_sessions?select=id,description,price,route_slug,${BF}&id=eq.a`,
      "https://x.supabase.co/rest/v1/rpc/list_sessions?select=id,description,price,route_slug&id=eq.a",
    ]);
    // every other read keeps the prices, descriptions and routes (the Experiences page's among them)
    await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "status=eq.open", undefined, 2000);
    expect(urls(f)[2]).toContain("description,price,route_slug&status=eq.open");
    // the breakfast columns are left out straight away for ten minutes, then asked for again
    await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", "id", 3000, { optional: [BF] });
    expect(urls(f)[3]).toBe("https://x.supabase.co/rest/v1/rpc/list_sessions?select=id,description,price,route_slug&id=eq.a");
    await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", "id", 1000 + 11 * 60_000, { optional: [BF] });
    expect(urls(f)[4]).toContain(BF);
  });

  it("leaves out one group after the other when neither is there", async () => {
    const f = vi.fn(async (url: string) => (url.includes("description") ? missingCol("description") : url.includes("breakfast") ? missingCol("breakfast_offer_en") : json([])));
    expect(await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", "id", 1000, { optional: [BF] })).toEqual([]);
    expect(urls(f)).toEqual([
      `https://x.supabase.co/rest/v1/rpc/list_sessions?select=id,description,price,route_slug,${BF}&id=eq.a`,
      `https://x.supabase.co/rest/v1/rpc/list_sessions?select=id,${BF}&id=eq.a`,
      "https://x.supabase.co/rest/v1/rpc/list_sessions?select=id&id=eq.a",
    ]);
  });

  it("never leaves a column out for any other refusal", async () => {
    // a 400 that is not a missing column (a filter PostgREST cannot read) is passed on, and nothing is left out after it
    const bad = vi.fn(async () => json({ code: "PGRST100", message: "failed to parse filter" }, 400));
    await expect(sessionRows(bad as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", undefined, 1000)).rejects.toThrow("400");
    expect(bad).toHaveBeenCalledTimes(1);
    // a column missing from the columns that have always been asked for is passed on too
    const base = vi.fn(async () => missingCol("hide_queue"));
    await expect(sessionRows(base as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", "id,hide_queue", 1000)).rejects.toThrow("400");
    expect(base).toHaveBeenCalledTimes(1);
    const ok = vi.fn(async () => json([]));
    await sessionRows(ok as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", undefined, 2000);
    expect(urls(ok)[0]).toContain("route_slug");
  });

  it("asks once more without the optional columns when the refusal does not say which is missing, keeping nothing out after", async () => {
    const f = vi.fn(async (url: string) => (url.includes("route_slug") ? json({ code: "42703", message: "undefined column" }, 400) : json([{ id: "a" }])));
    expect(await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", "id", 1000)).toEqual([{ id: "a" }]);
    expect(urls(f)).toEqual(["https://x.supabase.co/rest/v1/rpc/list_sessions?select=id,description,price,route_slug&id=eq.a", "https://x.supabase.co/rest/v1/rpc/list_sessions?select=id&id=eq.a"]);
    await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=eq.a", "id", 2000);
    expect(urls(f)[2]).toContain("route_slug");
  });

  it("reads for a signed-in account through list_sessions, the columns going the same way", async () => {
    const f = vi.fn(async (url: string) => (url.includes("breakfast_name_ar") ? json({ code: "42703", message: "column list_sessions.breakfast_name_ar does not exist" }, 400) : json([{ id: "p" }])));
    const rows = await sessionRows(f as unknown as typeof fetch, "https://x.supabase.co", "anon", "id=in.(p)", "id", 1000, { optional: [BF], account: { id: "c1", token: "tok" } });
    expect(rows).toEqual([{ id: "p" }]);
    expect(urls(f)).toEqual([
      `https://x.supabase.co/rest/v1/rpc/list_sessions?select=id,description,price,route_slug,${BF}&id=in.(p)`,
      "https://x.supabase.co/rest/v1/rpc/list_sessions?select=id,description,price,route_slug&id=in.(p)",
    ]);
  });
});

describe("readSessions", () => {
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  const read = (f: unknown, account?: { id: string; token: string } | null) => readSessions(f as typeof fetch, "https://x.supabase.co", "anon", "select=id&id=in.(a,b)", account);

  it("reads a signed-in account's sessions through list_sessions with its id and token (a private ride too)", async () => {
    const f = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => json([{ id: "a" }, { id: "b" }]));
    expect(await read(f, { id: "c1", token: "tok" })).toEqual([{ id: "a" }, { id: "b" }]);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://x.supabase.co/rest/v1/rpc/list_sessions?select=id&id=in.(a,b)");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ p_id: "c1", p_token: "tok" });
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
  });

  it("reads through list_sessions(null, null) without an account (2026-10-06), and the table only on a database without the function", async () => {
    // a Saturday ride whose meeting point is told later is hidden from the table's direct read until then
    const plain = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => json([{ id: "a" }]));
    await read(plain, null);
    expect(plain.mock.calls.map((c) => [c[0], c[1]?.method])).toEqual([["https://x.supabase.co/rest/v1/rpc/list_sessions?select=id&id=in.(a,b)", "POST"]]);
    expect(JSON.parse(String(plain.mock.calls[0][1]?.body))).toEqual({ p_id: null, p_token: null });
    const old = vi.fn(async (url: string) => (url.includes("/rpc/") ? json({ code: "PGRST202", message: "Could not find the function public.list_sessions(p_id, p_token)" }, 404) : json([{ id: "a" }])));
    expect(await read(old, { id: "c1", token: "tok" })).toEqual([{ id: "a" }]);
    expect(old).toHaveBeenCalledTimes(2);
    expect(String(old.mock.calls[1][0])).toBe("https://x.supabase.co/rest/v1/sessions?select=id&id=in.(a,b)");
    const oldAnon = vi.fn(async (url: string) => (url.includes("/rpc/") ? json({ code: "PGRST202", message: "Could not find the function" }, 404) : json([{ id: "a" }])));
    expect(await read(oldAnon, null)).toEqual([{ id: "a" }]);
  });

  it("passes any other failure on, never falling back to a read that cannot see a private ride", async () => {
    const down = vi.fn(async () => json({ message: "down" }, 503));
    await expect(read(down, { id: "c1", token: "tok" })).rejects.toThrow("503");
    expect(down).toHaveBeenCalledTimes(1);
  });
});

describe("sessionName", () => {
  const en = kindNames({ jccName: "Evening Circuit Session", satName: "Saturday Social Ride", swimName: "Triathlon Pool Session", workshopName: "T100 Triathlon Prep", snd96Name: "National Day Ride", eventName: "Event" });
  const ar = kindNames({ jccName: "جلسة الحلبة المسائية", satName: "جولة السبت الاجتماعية", swimName: "جلسة المسبح", workshopName: "T100", snd96Name: "اليوم الوطني" });
  it("names a circuit night by its fixed name and any other session by its title, else its kind", () => {
    expect(sessionName({ kind: "jcc", title: "Special night" }, en, en, false)).toBe("Evening Circuit Session");
    expect(sessionName({ kind: "saturday", title: "Founders ride" }, en, en, false)).toBe("Founders ride");
    expect(sessionName({ kind: "swim", title: null }, en, en, false)).toBe("Triathlon Pool Session");
    expect(sessionName({ kind: "event", title: "Bike maintenance 101" }, en, en, false)).toBe("Bike maintenance 101");
    expect(sessionName({ kind: "event", title: null }, en, en, false)).toBe("Event");
  });
  it("reads a title that is just the kind's English name in Arabic on the Arabic page", () => {
    expect(sessionName({ kind: "saturday", title: "saturday social ride" }, ar, en, true)).toBe("جولة السبت الاجتماعية");
    expect(sessionName({ kind: "saturday", title: "Founders ride" }, ar, en, true)).toBe("Founders ride");
  });
  it("names Victory Lap by its own name (Experiences > Dates: vlName), in Arabic too", () => {
    const enV = kindNames({ vlName: "Victory Lap" }), arV = kindNames({ vlName: "فيكتوري لاب" });
    expect(sessionName({ kind: "vlap", title: null }, enV, enV, false)).toBe("Victory Lap");
    expect(sessionName({ kind: "vlap", title: "Victory Lap" }, arV, enV, true)).toBe("فيكتوري لاب");
  });
  it("names Run for Her by its own name (Experiences > Dates: runHerName), in Arabic too", () => {
    const enR = kindNames({ runHerName: "Run for Her" }), arR = kindNames({ runHerName: "نركض لأجلها" });
    expect(enR.runher).toBe("Run for Her");
    expect(sessionName({ kind: "runher", title: null }, enR, enR, false)).toBe("Run for Her");
    expect(sessionName({ kind: "runher", title: "Run for Her" }, arR, enR, true)).toBe("نركض لأجلها");
    expect(sessionName({ kind: "runher", title: "Run for Her 2026" }, arR, enR, true)).toBe("Run for Her 2026");
  });
});

describe("the DEFE 5KM Run (ride_kind 'defe5k', 2026-10-18)", () => {
  const df = { id: "2026-10-22-df", session_date: "2026-10-22", event_kind: "community", ride_kind: "defe5k", title: "DEFE 5KM Run", open_to_all: false, paid_ride: false, needs_approval: false, capacity: 300, bike_slots: '{"_time":"19:00"}', location: "JCC", meet_url: "https://maps.app.goo.gl/aWjWgoxHX1W28JB26" };
  it("is a kind of its own on a community session only", () => {
    expect(rideKind({ event_kind: "community", ride_kind: "defe5k" })).toBe("defe5k");
    expect(rideKind({ event_kind: null, ride_kind: "defe5k" })).toBe("jcc");
  });
  it("reads members only, free, nobody approving it, one start time and no gathering, no bike collection", () => {
    expect(toSession(row(df))).toMatchObject({ id: "2026-10-22-df", kind: "defe5k", members: true, free: true, times: ["19:00", "19:00"], gather: false, price: null, seats: null, collect: null, approval: false, capacity: 300, location: "JCC" });
    expect(toSession(row({ ...df, status: "full" }))).toMatchObject({ kind: "defe5k", full: true });
  });
  it("reads a session's one start time, and says it once", () => {
    expect(slotTimes('{"_time":"19:00"}')).toEqual(["19:00", "19:00"]);
    expect(slotTimes({ _time: " 7:30 " })).toEqual(["07:30", "07:30"]);
    expect(oneTime(["19:00", "19:00"])).toBe(true);
    expect(oneTime(["21:00", "23:00"])).toBe(false);
    expect(oneTime(null)).toBe(false);
    const clock = (x: string) => `<${x}>`, w = { gather: "Gathering", start: "Start" };
    expect(timesText(["19:00", "19:00"], false, clock, w)).toBe("<19:00>");
    expect(timesText(["19:00", "19:00"], true, clock, w)).toBe("<19:00>");
    expect(timesText(["21:00", "23:00"], false, clock, w)).toBe("<21:00> – <23:00>");
    expect(timesText(["05:45", "06:15"], true, clock, w)).toBe("Gathering <05:45> · Start <06:15>");
    expect(timesText(null, false, clock, w)).toBe("");
  });
  it("stays on the list until its start has passed", () => {
    const s = toSession(row(df))!;
    expect(upcoming([s], "2026-10-22T18:30").map((x) => x.id)).toEqual(["2026-10-22-df"]);
    expect(upcoming([s], "2026-10-22T19:00")).toEqual([]);
  });
  it("is named by its own name (Experiences > Dates: defeName), in Arabic too", () => {
    const en = kindNames({ defeName: "DEFE 5KM Run" }), ar = kindNames({ defeName: "سباق دفء 5 كم" });
    expect(sessionName({ kind: "defe5k", title: null }, en, en, false)).toBe("DEFE 5KM Run");
    expect(sessionName({ kind: "defe5k", title: "DEFE 5KM Run" }, ar, en, true)).toBe("سباق دفء 5 كم");
  });
});

describe("yoga (ride_kind 'yoga', 2026-11-12)", () => {
  // the booking app's session script (supabase/checks/yoga-session-2026-11-21.sql): Hatha Yoga for Cyclists, 15 places
  const yg = { id: "2026-11-21-yg", session_date: "2026-11-21", event_kind: "community", ride_kind: "yoga", title: null, open_to_all: false, paid_ride: false, needs_approval: false, capacity: 15, bike_slots: '{"_time":"16:00 - 17:30"}', location: "SILKDEER", meet_url: "https://maps.app.goo.gl/TfCSEPEPxA4C5f7d7" };
  it("is a kind of its own on a community session only", () => {
    expect(rideKind({ event_kind: "community", ride_kind: "yoga" })).toBe("yoga");
    expect(rideKind({ event_kind: null, ride_kind: "yoga" })).toBe("jcc");
  });
  it("reads members only, free, nobody approving it, a start and an end, no gathering, no bike collection", () => {
    expect(toSession(row(yg))).toMatchObject({ id: "2026-11-21-yg", kind: "yoga", members: true, free: true, times: ["16:00", "17:30"], gather: false, price: null, seats: null, collect: null, approval: false, capacity: 15, location: "SILKDEER", meetUrl: "https://maps.app.goo.gl/TfCSEPEPxA4C5f7d7", noCarbon: true });
    expect(toSession(row({ ...yg, status: "full" }))).toMatchObject({ kind: "yoga", full: true });
  });
  it("stays on the list until its end has passed", () => {
    const s = toSession(row(yg))!;
    expect(upcoming([s], "2026-11-21T17:00").map((x) => x.id)).toEqual(["2026-11-21-yg"]);
    expect(upcoming([s], "2026-11-21T17:30")).toEqual([]);
  });
  it("is named by its own name (Experiences > Dates: yogaName), in Arabic too", () => {
    const en = kindNames({ yogaName: "Hatha Yoga for Cyclists" }), ar = kindNames({ yogaName: "هاثا يوغا لراكبي الدراجات" });
    expect(sessionName({ kind: "yoga", title: null }, en, en, false)).toBe("Hatha Yoga for Cyclists");
    expect(sessionName({ kind: "yoga", title: "Hatha Yoga for Cyclists" }, ar, en, true)).toBe("هاثا يوغا لراكبي الدراجات");
    expect(sessionName({ kind: "yoga", title: "Sunset Flow" }, ar, en, true)).toBe("Sunset Flow");
  });
});

// Featured (the user, 2026-11-13: "create a new featured section under micromobility experiences in the booking app to
// put featured sessions and special events such as hatha yoga class"): the booking app's _featured, read from the same
// settings blob as the session's times. No column and no migration.
describe("featured (bike_slots._feat, 2026-11-13)", () => {
  const ALL = ["jcc", "saturday", "swim", "workshop", "petromin", "snd96", "event", "runher", "vlap", "defe5k", "rm10k", "arena", "blood", "yoga", "farm", "ktri", "paint", "wed", "ktbus", "fri", "t100r", "tyouth", "alula"] as const;
  it("can be said of any kind of date (XF12, 2026-12-01): a circuit night and the kinds with a card of their own too, on staff's switch alone", () => {
    expect([...FEATURE_OK].sort()).toEqual([...ALL].sort());
    for (const k of ALL) expect(featuredOf(k, '{"_feat":1}'), k).toBe(true);
    // a circuit night, the T100 day, a ticketed event, Run for Her, Victory Lap, Arena Heros, the Blood Donation event and
    // the National Day ride are never featured as made: only once staff switch it on
    for (const k of ["jcc", "workshop", "event", "runher", "vlap", "arena", "blood", "snd96"] as const) {
      for (const v of ['{"_time":"21:00 - 23:00"}', "{}", null, '{"_feat":0}', '{"_feat":null}']) expect(featuredOf(k, v), `${k} ${v}`).toBe(false);
      for (const v of ['{"_time":"21:00 - 23:00","_feat":1}', '{"_feat":true}', { _feat: 1 }]) expect(featuredOf(k, v), `${k} ${JSON.stringify(v)}`).toBe(true);
      expect(FEATURED_KINDS).not.toContain(k);
    }
  });
  it("is what staff switched on: _feat truthy, as text or as an object, beside the times", () => {
    for (const k of FEATURE_OK) {
      expect(featuredOf(k, '{"_time":"05:45 - 06:15","_feat":1}'), k).toBe(true);
      expect(featuredOf(k, { _time: "05:45 - 06:15", _feat: 1 }), k).toBe(true);
      expect(featuredOf(k, '{"_feat":true}'), k).toBe(true);
    }
  });
  it("is off when staff switched it off: _feat 0, on a special event too", () => {
    for (const k of FEATURE_OK) {
      expect(featuredOf(k, '{"_time":"16:00 - 17:30","_feat":0}'), k).toBe(false);
      expect(featuredOf(k, { _feat: 0 }), k).toBe(false);
      expect(featuredOf(k, '{"_feat":false}'), k).toBe(false);
    }
  });
  it("is the kind's own answer with no _feat at all: yoga, the DEFE 5KM Run, the Farm House Night, the KAUST Triathlon, the Tee Painting Workshop and KAUST Triathlon Transport are featured as made, the others not (never the Wednesday Community Ride)", () => {
    expect([...FEATURED_KINDS].sort()).toEqual(["alula", "defe5k", "farm", "ktbus", "ktri", "paint", "rm10k", "yoga"]); // the Riyadh Marathon Build Up Race too (2026-12-24), the AlUla Trail Race Trip (2026-12-28)
    for (const v of ['{"_time":"16:00 - 17:30"}', "{}", { _time: "19:00" }, '{"_feat":null}', null, undefined, "", "not json", 42, "[]"]) {
      for (const k of FEATURE_OK) expect(featuredOf(k, v), `${k} ${String(v)}`).toBe(k === "yoga" || k === "defe5k" || k === "farm" || k === "ktri" || k === "paint" || k === "ktbus" || k === "rm10k" || k === "alula");
    }
  });
  it("is on every session the site reads, from its row", () => {
    const comm = (o: Record<string, unknown>) => toSession(row({ event_kind: "community", ...o }), false, true);
    expect(comm({ ride_kind: "yoga", bike_slots: '{"_time":"16:00 - 17:30"}' })).toMatchObject({ kind: "yoga", featured: true, times: ["16:00", "17:30"] });
    expect(comm({ ride_kind: "yoga", bike_slots: '{"_time":"16:00 - 17:30","_feat":0}' })).toMatchObject({ kind: "yoga", featured: false });
    expect(comm({ ride_kind: "defe5k", bike_slots: '{"_time":"19:00"}' })).toMatchObject({ kind: "defe5k", featured: true });
    expect(comm({ ride_kind: "saturday", bike_slots: '{"_time":"05:45 - 06:15"}' })).toMatchObject({ kind: "saturday", featured: false });
    expect(comm({ ride_kind: "saturday", bike_slots: '{"_time":"05:45 - 06:15","_feat":1}' })).toMatchObject({ kind: "saturday", featured: true, times: ["05:45", "06:15"] });
    expect(comm({ ride_kind: "swim", bike_slots: '{"_time":"07:00 - 08:00","_feat":1}' })).toMatchObject({ kind: "swim", featured: true });
    expect(comm({ ride_kind: "petromin", bike_slots: '{"_time":"19:00 - 21:00","_feat":1}' })).toMatchObject({ kind: "petromin", featured: true });
    // a circuit night and a kind with a card of its own, once staff switch it on (XF12, 2026-12-01), and not before
    expect(toSession(row({ bike_slots: '{"_time":"21:00 - 23:00","_feat":1}' }))).toMatchObject({ kind: "jcc", featured: true });
    expect(toSession(row({ bike_slots: '{"_time":"21:00 - 23:00"}' }))).toMatchObject({ kind: "jcc", featured: false });
    expect(comm({ ride_kind: "runher", bike_slots: '{"_time":"05:30 - 06:00","_feat":1}' })).toMatchObject({ kind: "runher", featured: true });
    expect(comm({ ride_kind: "event", bike_slots: '{"_time":"18:00 - 20:00","_feat":1}' })).toMatchObject({ kind: "event", featured: true });
    expect(comm({ ride_kind: "event", bike_slots: '{"_time":"18:00 - 20:00"}' })).toMatchObject({ kind: "event", featured: false });
  });
  it("asks the database for nothing new: the settings the times come from", () => {
    expect(SESSION_COLS.split(",")).toContain("bike_slots");
    expect(SESSION_COLS).not.toMatch(/feat/);
  });
});

describe("men only, women only or mixed (the owner, 2026-10-27; rentals 20261027150000)", () => {
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  const POOL = { id: "2026-10-29-sw", session_date: "2026-10-29", event_kind: "community", ride_kind: "swim", needs_approval: true, bike_slots: '{"_time":"18:00 - 19:30"}' };
  const ACCT = { id: "c1", token: "tok" };
  const AT = Date.parse("2026-10-27T12:00:00Z"); // 15:00 in Riyadh
  beforeEach(() => {
    resetRides();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("reads sessions.closed_types as a list of types, and anything else as nothing closed", () => {
    expect(toSession(row({ ...POOL, closed_types: ["Road", "Kids"] }))!.closedTypes).toEqual(["Road", "Kids"]);
    expect(toSession(row({ ...POOL, closed_types: ["Road", 3, null] }))!.closedTypes).toEqual(["Road"]);
    for (const v of [null, undefined, "", "Road", 1, {}]) expect(toSession(row({ ...POOL, closed_types: v }))!.closedTypes).toEqual([]);
    expect(toSession(row(POOL))!.closedTypes).toEqual([]); // a read that did not ask for the column
  });

  it("does not offer a closed type, nor Road Carbon on a no-carbon ride, and an old copy with no list offers them all", () => {
    expect(typeOffered({ closedTypes: ["Road"] }, "Road")).toBe(false);
    expect(typeOffered({ closedTypes: ["Road"] }, "Hybrid")).toBe(true);
    expect(typeOffered({ noCarbon: true, closedTypes: [] }, "Road Carbon")).toBe(false);
    expect(typeOffered({ noCarbon: false, closedTypes: [] }, "Road Carbon")).toBe(true);
    expect(typeOffered({}, "Road")).toBe(true);
  });

  it("reads sessions.gender_only as 'male' or 'female', and anything else as mixed", () => {
    expect(toSession(row({ ...POOL, gender_only: "female" }))!.gender).toBe("female");
    expect(toSession(row({ ...POOL, gender_only: "male" }))!.gender).toBe("male");
    for (const v of [null, undefined, "", "Female", "both", 1]) expect(toSession(row({ ...POOL, gender_only: v }))!.gender).toBeNull();
    expect(toSession(row(POOL))!.gender).toBeNull(); // a read that did not ask for the column
  });

  it("asks the public read for the column as a group of its own, and reads on without it on a database that does not have it", async () => {
    const f = vi.fn(async (url: string) => (url.includes("ride_prices") ? json([])
      : url.includes("gender_only") ? json({ code: "42703", message: "column list_sessions.gender_only does not exist" }, 400) : json([row(POOL)])));
    const r = await loadRides(f as unknown as typeof fetch, AT);
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads).toHaveLength(2);
    expect(reads[0]).toContain(",vl,gender_only,closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-10-27");
    expect(reads[1]).toContain(",reveal_at,vl,closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-10-27");
    expect(r!.sessions.map((s) => [s.id, s.gender])).toEqual([["2026-10-29-sw", null]]);
    await memoSettled();
  });

  it("asks for the closed bike types as a group of its own, and reads on with every type open on a database that does not have them", async () => {
    const f = vi.fn(async (url: string) => (url.includes("ride_prices") ? json([])
      : url.includes("closed_types") ? json({ code: "42703", message: "column list_sessions.closed_types does not exist" }, 400) : json([row(POOL)])));
    const r = await loadRides(f as unknown as typeof fetch, AT);
    const reads = f.mock.calls.map((c) => String(c[0])).filter((u) => u.includes(LISTED));
    expect(reads).toHaveLength(2);
    expect(reads[0]).toContain(",gender_only,closed_types,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-10-27");
    expect(reads[1]).toContain(",vl,gender_only,title_ar,out_bikes,svc_out,hide_queue,cancelled_at,draft,opens_at,spots,public_at,addons,ask_shirt&session_date=gte.2026-10-27");
    expect(r!.sessions.map((s) => [s.id, s.closedTypes])).toEqual([["2026-10-29-sw", []]]);
    await memoSettled();
  });

  it("lists the men-only and women-only sessions to every visitor, as the mixed ones: the public read has them, each with its rule (the owner, 2026-10-28)", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/4" } });
      if (url.includes("ride_prices")) return json([]);
      return json([row({ ...POOL, gender_only: "female" }), row({ ...POOL, id: "2026-10-30-sw", session_date: "2026-10-30", gender_only: "male" }), row({ ...POOL, id: "2026-10-31-sw", session_date: "2026-10-31", gender_only: null })]);
    });
    const r = await loadRides(f as unknown as typeof fetch, AT);
    const all = upcoming(r!.sessions, "2026-10-27T15:00"); // what Experiences and Events list, signed in or not
    expect(all.map((s) => [s.id, s.kind, s.gender])).toEqual([["2026-10-29-sw", "swim", "female"], ["2026-10-30-sw", "swim", "male"], ["2026-10-31-sw", "swim", null]]);
    const reads = (f.mock.calls as unknown as [string, RequestInit][]).filter(([u]) => u.includes(LISTED));
    expect(reads).toHaveLength(1); // one read, for everyone: none of its own for a signed-in account
    expect(JSON.parse(String(reads[0][1].body))).toEqual({ p_id: null, p_token: null });
    expect(reads[0][0]).not.toContain("gender_only=");
    await memoSettled();
  });

  it("names each members' ride's rule, read through list_sessions for the account, and nothing when it cannot be read", async () => {
    const f = vi.fn(async () => json([{ id: "a", gender_only: "female" }, { id: "b", gender_only: null }, { id: "c", gender_only: "male" }]));
    const got = await sessionGenders(["a", "b", "c", "bad id"], ACCT, f as unknown as typeof fetch, AT);
    expect(got && [...got]).toEqual([["a", "female"], ["b", null], ["c", "male"]]);
    const [url, init] = (f.mock.calls as unknown as [string, RequestInit][])[0];
    expect(url).toBe("https://example.supabase.co/rest/v1/rpc/list_sessions?select=id,description,price,route_slug,gender_only&id=in.(a,b,c)");
    expect(JSON.parse(String(init.body))).toEqual({ p_id: "c1", p_token: "tok" });
    expect(await sessionGenders(["a"], ACCT, vi.fn(async () => json({ message: "down" }, 503)) as unknown as typeof fetch, AT)).toBeNull();
    expect(await sessionGenders([], ACCT, f as unknown as typeof fetch, AT)).toEqual(new Map());
  });

  it("reads every members' ride as mixed on a database without the column", async () => {
    const old = vi.fn(async (url: string) => (url.includes("gender_only") ? json({ code: "42703", message: "column list_sessions.gender_only does not exist" }, 400) : json([{ id: "a" }])));
    const got = await sessionGenders(["a"], ACCT, old as unknown as typeof fetch, AT);
    expect(got && [...got]).toEqual([["a", null]]);
  });

  it("reads booked sessions by id with their rule, for the signed-in account when one is given", async () => {
    const f = vi.fn(async () => json([row({ ...POOL, gender_only: "female", status: "closed" })]));
    const got = await loadSessionsById(["2026-10-29-sw"], f as unknown as typeof fetch, ACCT);
    expect(got.map((s) => [s.id, s.gender])).toEqual([["2026-10-29-sw", "female"]]);
    const [url, init] = (f.mock.calls as unknown as [string, RequestInit][])[0];
    expect(url).toContain(",gender_only&id=in.(2026-10-29-sw)");
    expect(JSON.parse(String(init.body))).toEqual({ p_id: "c1", p_token: "tok" });
  });
});
