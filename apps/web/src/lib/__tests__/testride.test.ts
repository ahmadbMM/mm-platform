import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BIKE_KINDS } from "../bike-kinds";
import { EVENT_OF, rentsBikes } from "../event-info";
import { FEATURED_KINDS, UNLISTED_KINDS, kindNames, loadRides, resetRides, rideKind, toSession } from "../rides";
import { resetSiteContent } from "../site";
import { countNoun, kindById } from "../tickets";
import { XP_KINDS } from "../xp/kinds";
import { TESTRIDE_NAME, testrideName } from "@/content/testride-words";
import { serverL } from "@/i18n/dicts";
import { LOCALE_CODES } from "@/i18n/locales";

// A test ride of a shop bike (the booking app's kind 'testride'; known here since 2026-12-25, before which it read as a
// Saturday ride): booked from its own link in the booking app, listed nowhere on the site, named on a rider's ticket.

const ROW = {
  id: "2099-12-13-tr", session_date: "2099-12-13", day: "Sunday", status: "open", event_kind: "community", ride_kind: "testride", title: null,
  open_to_all: true, paid_ride: false, needs_approval: false, price: 0, capacity: 5, spots: null, bike_slots: '{"_time":"17:00 - 18:00"}', location: null, meet_url: null,
};
const SAT = { ...ROW, id: "2099-12-12", session_date: "2099-12-12", day: "Saturday", ride_kind: "saturday", needs_approval: true, open_to_all: false };
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
const reset = () => { resetRides(); resetSiteContent(); };
beforeEach(() => { reset(); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
afterEach(() => { reset(); vi.unstubAllEnvs(); });

describe("a test ride of a shop bike", () => {
  it("is its own kind: never a Saturday ride, free, open to all, with a bike", () => {
    expect(rideKind(ROW)).toBe("testride");
    expect(kindById(ROW.id)).toBe("testride");
    expect(toSession(ROW, false, true)).toMatchObject({ kind: "testride", members: false, free: true, approval: false, featured: false, gather: false, collect: "16:15" }); // bikes go out 45 minutes before, as the booking app says
    expect(BIKE_KINDS.has("testride")).toBe(true);
    expect(rentsBikes("testride")).toBe(true);
    expect(countNoun("testride")).toBe("ride");
    expect(EVENT_OF.testride).toBeTruthy();
    expect(FEATURED_KINDS).not.toContain("testride");
  });
  it("is named in every language, and by no field of the Website editor", () => {
    expect(kindNames({}).testride).toBe("");
    expect(testrideName(serverL("en"))).toBe(TESTRIDE_NAME);
    for (const l of LOCALE_CODES) expect(testrideName(serverL(l)), l).toBeTruthy();
    expect(testrideName(serverL("fr"))).toBe("Essai de vélo");
  });
  it("is in no list and has no page of its own under Experiences", async () => {
    expect(UNLISTED_KINDS).toEqual(["testride"]);
    expect(XP_KINDS.map((k) => k.kind)).not.toContain("testride");
    const f = vi.fn(async (url: string) => json(url.includes("/rpc/list_sessions") || url.includes("/sessions") ? [ROW, SAT] : []));
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2099-12-01T09:00:00Z"));
    expect(r!.sessions.map((s) => s.kind)).toEqual(["saturday"]);
  });
});
