import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as pendingGet } from "../../app/api/account/pending-rating/route";
import { POST as rate } from "../../app/api/account/rate/route";
import { CARE_WORDS } from "@/components/care/Care.words";
import { RIDERS_WORDS } from "@/components/account/Riders.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { deskRide, deskRides } from "../desk-rating";
import { safetyAfterRating } from "../safety-feedback";
import { resetSessionColumns } from "../rides";
import { resetSiteContent } from "../site";
import { ticketSession, type TicketSession } from "../tickets";
import { riyadhClock } from "../workshop-days";

// The return desk's code (lib/desk-rating.ts), the safety form after "Bike problem" (api/account/rate) and the words of
// Riders I book for. Invented people; nothing reaches a database.
const TODAY = "2026-12-30", YEST = "2026-12-29";
const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+03:00`);
const row = (o: Record<string, unknown> = {}) => ({ id: "q1", session_id: "s1", session_date: TODAY, status: "active", queue_num: 4, type_preference: "Hybrid", rating_detail: null, ...o });
const session = (o: Record<string, unknown> = {}) => ticketSession({ id: "s1", session_date: TODAY, event_kind: "regular", ride_kind: null, status: "open", bike_slots: '{"_time":"20:00-23:00"}', ...o })!;
const map = (...s: TicketSession[]) => new Map(s.map((x) => [x.id, x]));

describe("tonight's ride", () => {
  it("is one the rider is checked in on or back from, the night closed or not; a party rates on its first rider", () => {
    const rides = deskRides([row({ id: "q2", queue_num: 5, type_preference: "Own" }), row(), row({ id: "q3", session_id: "s2", status: "waiting" }), row({ id: "q4", session_id: "s3", status: "cancelled" })], TODAY);
    expect(rides).toEqual([{ entryId: "q1", sessionId: "s1", date: TODAY, ownBike: false, rated: false }]);
    expect(deskRide(rides, map(session()), TODAY, at(TODAY, "21:00"))?.entryId).toBe("q1");
    expect(deskRide(deskRides([row({ status: "done" })], TODAY), map(session({ status: "closed" })), TODAY, at(TODAY, "23:30"))?.entryId).toBe("q1");
  });
  it("is never a Saturday ride, a session without bikes, or one that could not be read", () => {
    const rides = deskRides([row()], TODAY), now = at(TODAY, "21:00");
    expect(deskRide(rides, map(session({ event_kind: "community", ride_kind: "saturday" })), TODAY, now)).toBeNull();
    expect(deskRide(rides, map(session({ event_kind: "community", ride_kind: "swim" })), TODAY, now)).toBeNull();
    expect(deskRide(rides, new Map(), TODAY, now)).toBeNull();
  });
  it("is yesterday's until three hours after its end, for a night that ran past midnight", () => {
    const rides = deskRides([row({ session_date: YEST })], TODAY), s = map(session({ session_date: YEST, bike_slots: '{"_time":"21:00-00:30"}' }));
    expect(deskRide(rides, s, TODAY, at(TODAY, "03:20"))?.entryId).toBe("q1");
    expect(deskRide(rides, s, TODAY, at(TODAY, "03:40"))).toBeNull();
    expect(deskRides([row({ session_date: "2026-12-28" })], TODAY)).toEqual([]);
  });
  it("of two in a day is the later one still to rate, else the later one, rated", () => {
    const s = map(session(), session({ id: "s2", bike_slots: '{"_time":"17:00-19:00"}' })), done = { rating_detail: { form: "rental", s: { service: 9 } } }, now = at(TODAY, "22:00");
    const pick = (a: Record<string, unknown>, b: Record<string, unknown>) => deskRide(deskRides([row(a), row({ id: "q2", session_id: "s2", ...b })], TODAY), s, TODAY, now);
    expect(pick({}, {})).toMatchObject({ entryId: "q1", rated: false });
    expect(pick(done, {})).toMatchObject({ entryId: "q2", rated: false });
    expect(pick(done, done)).toMatchObject({ entryId: "q1", rated: true });
  });
});

describe("the return desk's address (proxy.ts)", () => {
  const go = async (path: string, cookie = "") => {
    const { default: run } = await import("../../proxy");
    const { NextRequest } = await import("next/server");
    const res = await run(new NextRequest("https://micromobility.sa" + path, { headers: cookie ? { cookie } : {} }));
    return [res.headers.get("location"), res.headers.get("cache-control")];
  };
  const APP = "https://experiences.micromobility.sa/my-bookings?rate=tonight";
  it("sends a phone signed in to the booking app alone on to it, once, in the language asked for", async () => {
    expect(await go("/feedback", "mm_in=b")).toEqual([APP, "private, no-store"]);
    expect((await go("/feedback/?lang=ar", "mm_in=bw"))[0]).toBe(APP + "&lang=ar");
    expect((await go("/feedback?from=app", "mm_in=b"))[0]).not.toBe(APP);
  });
  it("leaves everyone else on the page: signed out, signed in here, logged out in the app", async () => {
    for (const c of ["", "mm_in=w", "mm_in=b; mm_acct=c1~a1b2c3d4e5f6a7b8c9d0", "mm_in=b; __Host-mm_off=1"]) expect(String((await go("/feedback", c))[0]), c).not.toContain("experiences.");
  });
});

describe("a fleet bike's own tag (proxy.ts, the owner's pick 58)", () => {
  const go = async (path: string, cookie = "") => {
    const { default: run } = await import("../../proxy");
    const { NextRequest } = await import("next/server");
    const res = await run(new NextRequest("https://micromobility.sa" + path, { headers: cookie ? { cookie } : {} }));
    return [res.headers.get("location"), res.headers.get("cache-control")];
  };
  const APP = "https://experiences.micromobility.sa/my-bookings?bikeproblem=42";
  it("opens Problem with the bike in the app on a phone signed in there, once, with the bike and the language", async () => {
    expect(await go("/bikes/42", "mm_in=b")).toEqual([APP, "private, no-store"]);
    expect((await go("/bikes/042/?lang=ar", "mm_in=bw"))[0]).toBe(APP + "&lang=ar");
  });
  it("leaves the bike's page to everyone else, and to a phone the app sent back", async () => {
    for (const c of ["", "mm_in=w", "mm_in=b; __Host-mm_off=1"]) expect(String((await go("/bikes/42", c))[0]), c).not.toContain("bikeproblem");
    expect(String((await go("/bikes/42?from=app", "mm_in=b"))[0])).not.toContain("bikeproblem");
    expect(String((await go("/bikes", "mm_in=b"))[0])).not.toContain("bikeproblem");
  });
});

const HEADERS = { "content-type": "application/json", origin: "https://micromobility.sa", cookie: "mm_acct=c-1~a1b2c3d4e5f6a7b8c9d0" };
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const db = (answers: Record<string, unknown>) => vi.fn(async (url: string) => {
  const fn = Object.keys(answers).find((k) => url.includes(k));
  return fn ? json(answers[fn]) : json([]);
});

describe("the routes", () => {
  beforeEach(() => { resetSiteContent(); resetSessionColumns(); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const today = riyadhClock(new Date()).slice(0, 10);
  const S = { id: "s1", session_date: today, event_kind: null, ride_kind: null, status: "open", bike_slots: '{"_time":"20:00-23:00"}', title: null };
  const pending = async (q = "") => (await (await pendingGet(new Request(`https://micromobility.sa/api/account/pending-rating?locale=en${q}`, { headers: HEADERS }))).json()) as { signedIn: boolean; pending: { entryId: string; later: string | null } | null };

  it("pending-rating hands over tonight's ride only when the desk's code asks, and an older one that waits before it", async () => {
    vi.stubGlobal("fetch", db({ "/rpc/my_bookings": [row({ session_date: today })], "/rpc/list_sessions": [S] }));
    expect((await pending()).pending).toBeNull();
    expect((await pending("&rate=tonight")).pending).toMatchObject({ entryId: "q1", form: "rental", askBooked: true, later: "Cancel" }); // still going on: not forced
    vi.stubGlobal("fetch", db({ "/rpc/my_bookings": [row({ session_date: today, rating_detail: { form: "rental" } })], "/rpc/list_sessions": [S] }));
    expect((await pending("&rate=tonight")).pending).toBeNull();
    vi.stubGlobal("fetch", db({ "/rpc/my_bookings": [row({ session_date: today }), row({ id: "q0", session_id: "s0", session_date: "2026-11-30", status: "done" })], "/rpc/list_sessions": [S, { ...S, id: "s0", session_date: "2026-11-30" }] }));
    expect((await pending("&rate=tonight")).pending).toMatchObject({ entryId: "q0", later: null }); // closed: forced, as ever
  });

  const send = async (o: object) => (await rate(new Request("https://micromobility.sa/api/account/rate", { method: "POST", headers: HEADERS,
    body: JSON.stringify({ entryId: "q1", form: "rental", s: { service: 9, bike: 3 }, why: { bike: "The brakes were loose" }, causes: ["bike_fault"], locale: "ar", ...o }) }))).json();
  it("rate offers the safety form after a bike problem alone, for a ride it can be sent about", async () => {
    const mine = { ok: true, items: [], entries: [{ entry_id: "q1", session_id: "s1" }] };
    let f = db({ "/rpc/customer_booking_update": true, "/rpc/safety_mine": mine });
    vi.stubGlobal("fetch", f);
    expect(await send({})).toEqual({ ok: true, safety: "https://experiences.micromobility.sa/account/safety?b=q1&lang=ar" });
    f = db({ "/rpc/customer_booking_update": true, "/rpc/safety_mine": mine });
    vi.stubGlobal("fetch", f);
    expect(await send({ causes: ["seat"] })).toEqual({ ok: true });
    expect(f.mock.calls.some(([u]) => u.includes("safety_mine"))).toBe(false);
    for (const none of [{ ok: true, items: [], entries: [] }, { ok: false, error: "signin" }, null]) {
      vi.stubGlobal("fetch", db({ "/rpc/customer_booking_update": true, "/rpc/safety_mine": none }));
      expect(await send({})).toEqual({ ok: true });
    }
  });
});

describe("safety_mine's answer after a rating", () => {
  it("names the rated entry, else another rider's of the same session, never another ride's", () => {
    const entries = [{ entry_id: "a", session_id: "s1" }, { entry_id: "z", session_id: "s9" }];
    expect(safetyAfterRating({ ok: true, entries }, "a")).toBe("a");
    expect(safetyAfterRating({ ok: true, entries, items: [{ entry_id: "b", session_id: "s1" }] }, "b")).toBe("a");
    expect(safetyAfterRating({ ok: true, entries }, "b")).toBeNull();
  });
});

describe("the words", () => {
  it("are there in every language, each with its place for the name", () => {
    for (const l of LOCALE_CODES) {
      const r = RIDERS_WORDS[l as keyof typeof RIDERS_WORDS], c = CARE_WORDS[l as keyof typeof CARE_WORDS];
      expect([r?.title, r?.none, c?.sfyBtn, c?.fb.rated].every(Boolean), l).toBe(true);
      expect(r.ask.split("{0}"), l).toHaveLength(2);
    }
  });
});
