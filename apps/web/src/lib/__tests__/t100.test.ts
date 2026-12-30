import { T100_HOME_LANGS, T100_LEFT_LANGS, t100DaysLeft, t100HomeWords } from "../../components/t100/T100Home.words";
import { T100_EMPTY, readT100, t100Days, t100Home, t100Missing, t100Needs, t100Parts, t100Pick, t100TypeOf, type T100Form } from "../t100";
import { routing } from "../../i18n/routing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_OF, infoWho, membersOnlyDate, rentsBikes } from "../event-info";
import { FEATURE_OK, FEATURED_KINDS, kindNames, loadRides, resetRides, rideKind, sessionRows, toSession, type RideSession } from "../rides";
import { resetSiteContent } from "../site";
import { memoSettled } from "../memo";
import { isNonBike } from "../bike-kinds";
import { bookingEntries, checkBooking, liveSession, makeBooking, payableOnline, readInput } from "../booking-server";
import { NO_KIND, kindStep, readKind, t100Entry, t100Refusal } from "../booking-kinds";
import { hasDetailsStep, needsBike, regSteps, waiverKind } from "../booking";
import { bookSessionOf } from "../booking-xp";
import { t100StepWords } from "@/content/t100-step.words";
import { t100TicketWords } from "@/content/t100-ticket";
import { MEMBERS_EYES } from "../farm";
import { pendingRaceRegs } from "../race-reg";
import { isRaceRegKind, kindById, raceRegAsked, ticketRow, ticketSession } from "../tickets";
import { loadTicketSessions } from "../tickets-data";
import { T100_CODE, T100_RACES, T100_REG_URL, isT100, isT100Id, isT100Row, t100DistKey, t100On, t100RaceOf, t100RaceText, withoutT100 } from "../t100";
import { xpKindFor, xpKindOf, xpSeenBy } from "../xp/kinds";
import { xpDateAct } from "../xp/kind-view";
import { buildXpSessions, resolveXp, xpKindShown, xpPrice, xpPublic } from "../xp/session";
import { xpFacts } from "../xp/facts";
import { xpSitemapPaths } from "../xp/kind-sitemap";
import { T100_NAME, t100About, t100Name, t100Words } from "@/content/t100-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { xpSchema } from "@/content/pages/xp";
import { serverL } from "@/i18n/dicts";
import { LOCALES } from "@/i18n/locales";
import { collect } from "@/i18n/extract";

// The Saudi Arabia T100 race registration (the booking app, 2026-12-09; lib/t100.ts): the KAUST Triathlon's sibling, a
// date every visitor sees once staff switch it on (site_content 't100.on') and nobody sees before. Anyone registers, on
// this site since 2026-12-30 (components/xp/XpT100.tsx) as in the booking app.

const T1 = {
  id: "2027-04-23-t1", session_date: "2027-04-23", day: "Friday", status: "open", event_kind: "community", ride_kind: "t100r", title: "Saudi Arabia T100",
  open_to_all: false, paid_ride: false, needs_approval: false, hide_queue: true, price: null, capacity: 500, spots: null,
  bike_slots: "{}", location: null, meet_url: null, description: null, required_tag_id: null,
};
const SAT = { id: "2027-04-24", session_date: "2027-04-24", day: "Saturday", status: "open", event_kind: "community", ride_kind: "saturday", title: null, open_to_all: false, paid_ride: false, needs_approval: true, capacity: 40, bike_slots: '{"_time":"05:45 - 06:15"}' };
const NOW = Date.parse("2027-03-01T09:00:00Z");
const URL_ = "https://example.supabase.co", KEY = "anon";
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

/** The database as the site reads it: the sessions, and the switch as site_content holds it (`on`: true, false, absent
 *  for no row, or "down" for a content that cannot be read). */
const db = (rows: unknown[], sw: { on: boolean | null | "down" }) => vi.fn(async (url: string, init?: RequestInit) => {
  if (url.includes("/rpc/list_sessions")) return json(rows);
  if (url.includes("/site_content")) return sw.on === "down" ? json({ message: "down" }, 500) : json(sw.on === null ? [] : [{ key: "t100.on", value: sw.on }]);
  if (url.includes("/ride_prices")) return json([{ type: "Road", price: 75 }]);
  if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/0" } });
  return json([]);
});
const asked = (f: ReturnType<typeof db>, part: string) => f.mock.calls.filter((c) => String(c[0]).includes(part)).length;

beforeEach(() => {
  resetRides(); resetSiteContent();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", KEY);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the T100 race's kind", () => {
  it("is a community date of its own, without a bike step here, never featured as made, never paid online", () => {
    expect(rideKind({ ride_kind: "t100r", event_kind: "community" })).toBe("t100r");
    const s = toSession(T1)!;
    expect(s).toMatchObject({ kind: "t100r", members: true, gather: false, collect: null, approval: false, featured: false });
    expect(isT100(s)).toBe(true);
    expect(EVENT_OF.t100r).toBe("community");
    expect(FEATURE_OK).toContain("t100r"); // staff's switch alone
    expect(FEATURED_KINDS).not.toContain("t100r");
    expect(rentsBikes("t100r")).toBe(false);
    expect(isNonBike("t100r")).toBe(true);
    expect(isNonBike(null, T1.id)).toBe(true);
    expect(MEMBERS_EYES.has("t100r")).toBe(false); // everyone sees it
    expect(payableOnline(liveSession({ ...T1, paid_ride: true }, "2027-03-01")!)).toBe(false);
  });
  it("is told by its id's mark and by its row", () => {
    expect(kindById(T1.id)).toBe("t100r");
    expect(isT100Id(T1.id)).toBe(true);
    expect(isT100Id("2027-04-23-t1-2")).toBe(true);
    expect(isT100Id("2027-04-23-tw")).toBe(false);
    expect(isT100Id(null)).toBe(false);
    expect(isT100Row(T1)).toBe(true);
    expect(isT100Row({ id: T1.id })).toBe(true); // a read that asked for the id alone
    expect(isT100Row(SAT)).toBe(false);
    expect(withoutT100([{ id: "a", kind: "saturday" }, { id: "b", kind: "t100r" }, { id: T1.id }])).toEqual([{ id: "a", kind: "saturday" }]);
  });
  it("lists everyone its date, with no Members mark, and says who registers", () => {
    expect(membersOnlyDate({ members: true, kind: "t100r" })).toBe(false);
    const w = { all: "Everyone", members: "Community members", members18: "", petromin: "", vlap: "", t100r: "Community members and T100 tag holders" };
    expect(infoWho({ members: true, kind: "t100r" }, w)).toBe("Community members and T100 tag holders");
  });
  it("has six races, names and distances only: a relay says its race's distances", () => {
    expect([...T100_RACES]).toEqual(["t100", "t100_relay", "sprint", "sprint_relay", "run5k", "run1k"]);
    expect(t100RaceOf("sprint_relay")).toBe("sprint_relay");
    expect(t100RaceOf("oly")).toBeNull(); // the KAUST Triathlon's
    expect(t100RaceOf("visitor")).toBeNull(); // no visitor
    expect(T100_RACES.map(t100DistKey)).toEqual(["t100", "t100", "sprint", "sprint", "run5k", "run1k"]);
    const w = t100Words(serverL("en"));
    expect(t100RaceText("t100_relay", w)).toEqual({ name: "100km Triathlon Relay", dist: "2 km swim · 80 km bike · 18 km run" });
    expect(t100RaceText("sprint", w)).toEqual({ name: "Sprint Triathlon", dist: "750 m swim · 20 km bike · 5 km run" });
    expect(t100RaceText("run5k", w)?.name).toBe("5 km Run");
    expect(t100RaceText("run1k", w)?.name).toBe("1 km Run");
    expect(t100RaceText(null, w)).toBeNull();
  });
});

describe("the switch (site_content 't100.on')", () => {
  it("is on only for an explicit true", () => {
    expect(t100On({ "t100.on": true })).toBe(true);
    for (const v of [false, "true", 1, null, undefined]) expect(t100On({ "t100.on": v })).toBe(false);
    expect(t100On({})).toBe(false);
    expect(t100On(null)).toBe(false);
  });
  it("off, unset or unreadable: no sessions read gives a T100 row, whoever asks", async () => {
    for (const on of [false, null, "down"] as const) {
      resetSiteContent();
      const f = db([SAT, T1], { on });
      const rows = (await sessionRows(f as unknown as typeof fetch, URL_, KEY, "session_date=gte.2027-03-01", undefined, NOW)) as { id: string }[];
      expect(rows.map((r) => r.id), String(on)).toEqual([SAT.id]);
      // and for a signed-in account's own read, a booked session by its id
      const one = db([{ id: T1.id }], { on });
      const mine = (await sessionRows(one as unknown as typeof fetch, URL_, KEY, `id=in.(${T1.id})`, "id", NOW, { account: { id: "c1", token: "t" } })) as unknown[];
      expect(mine, String(on)).toEqual([]);
    }
  });
  it("on: the row comes back", async () => {
    const f = db([SAT, T1], { on: true });
    const rows = (await sessionRows(f as unknown as typeof fetch, URL_, KEY, "session_date=gte.2027-03-01", undefined, NOW)) as { id: string }[];
    expect(rows.map((r) => r.id)).toEqual([SAT.id, T1.id]);
  });
  it("is asked only when a T100 row came back", async () => {
    const f = db([SAT], { on: false });
    await sessionRows(f as unknown as typeof fetch, URL_, KEY, "session_date=gte.2027-03-01", undefined, NOW);
    expect(asked(f, "/site_content")).toBe(0);
  });
  it("the public rides hold the date only while it is on, and lose it within the minute staff switch it off", async () => {
    const sw: { on: boolean | null | "down" } = { on: false };
    const f = db([SAT, T1], sw);
    expect((await loadRides(f as unknown as typeof fetch, NOW))?.sessions.map((s) => s.kind)).toEqual(["saturday"]);
    sw.on = true;
    resetRides(); resetSiteContent();
    expect((await loadRides(f as unknown as typeof fetch, NOW))?.sessions.map((s) => s.kind)).toEqual(["saturday", "t100r"]);
    // switched off: the content's own minute passes, and the copy of the rides read while it was on is given without it
    sw.on = false;
    resetSiteContent();
    expect((await loadRides(f as unknown as typeof fetch, NOW + 1000))?.sessions.map((s) => s.kind)).toEqual(["saturday"]);
  });
  // One slow read of the staff's content took the race off the site for a minute, and off every neighbour at the edge: its
  // own page answered "not found" (seen on 2026-12-30). A content that does not answer says neither on nor off.
  it("a content that does not answer keeps the race a copy held, is never the edge's copy, and is asked again soon", async () => {
    const put = vi.fn(async () => {}), g = globalThis as { caches?: unknown }, had = g.caches;
    g.caches = { default: { match: async () => undefined, put } };
    const ridesPut = () => put.mock.calls.filter((c) => String((c as unknown[])[0]).includes("/rides/")).length;
    try {
      const sw: { on: boolean | null | "down" } = { on: "down" };
      const f = db([SAT, T1], sw);
      const kinds = async (at: number) => { await loadRides(f as unknown as typeof fetch, at); await memoSettled(); return (await loadRides(f as unknown as typeof fetch, at))?.sessions.map((s) => s.kind).sort(); };
      // nothing held: the race is not told, the list is no whole one, and ten seconds later it is asked again
      expect(await kinds(NOW)).toEqual(["saturday"]);
      expect(ridesPut()).toBe(0);
      sw.on = true;
      resetSiteContent();
      expect(await kinds(NOW + 5_000)).toEqual(["saturday"]);
      expect(await kinds(NOW + 11_000)).toEqual(["saturday", "t100r"]);
      expect(ridesPut()).toBe(1);
      // held: the next read's content is down, and the race stays with its date
      sw.on = "down";
      resetSiteContent();
      expect(await kinds(NOW + 80_000)).toEqual(["saturday", "t100r"]);
      expect(ridesPut()).toBe(1);
      // staff switch it off: it leaves as soon as that is read
      sw.on = false;
      resetSiteContent();
      expect(await kinds(NOW + 81_000)).toEqual(["saturday"]);
    } finally { g.caches = had; }
  });
  it("My Account's ticket has no session for it while it is off, so nothing asks about it", async () => {
    const f = db([T1], { on: false });
    const off = await loadTicketSessions([T1.id], { id: "c1", token: "t" }, f as unknown as typeof fetch);
    expect(off.size).toBe(0);
    const row = { id: "11111111-1111-4111-8111-111111111111", session_id: T1.id, session_date: T1.session_date, status: "waiting", customer_id: "c1", race_reg: null, tri_race: "sprint" };
    expect(pendingRaceRegs([row], off, "2027-03-01", "c1")).toEqual([]);
    resetSiteContent();
    const on = await loadTicketSessions([T1.id], { id: "c1", token: "t" }, db([T1], { on: true }) as unknown as typeof fetch);
    expect(on.get(T1.id)?.kind).toBe("t100r");
    expect(pendingRaceRegs([row], on, "2027-03-01", "c1").map((x) => x.entryId)).toEqual([row.id]);
  });
});

describe("the T100 race on Experiences", () => {
  const sessions = [toSession(T1), toSession(SAT)].filter((x): x is RideSession => x !== null);
  const build = (list: RideSession[], member: boolean) => buildXpSessions({
    sessions: list, prices: [{ type: "Road", price: 75 }], facts: xpFacts(null, "en", { t100: list.some((s) => s.kind === "t100r") }).kinds,
    names: { ...kindNames({}), t100r: T100_NAME, saturday: "Saturday Social Ride" }, enNames: { ...kindNames({}), t100r: T100_NAME, saturday: "Saturday Social Ride" },
    locale: "en", now: "2027-03-01T12:00", nowMs: NOW, window: null, satLink: false, circuitMap: "",
    venue: { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club" },
    viewer: { member, petromin: false, vlap: false, held: new Map() },
  });
  const nobody = { member: false, petromin: false };

  it("has a kind of its own under the community card, seen by everyone, booked here", () => {
    const k = xpKindFor("t100r");
    expect(k).toMatchObject({ slug: "saudi-arabia-t100", card: "community", seen: "all", here: true, nameKey: null, color: "#02162d", unit: null });
    expect(xpKindOf("saudi-arabia-t100")?.kind).toBe("t100r");
    expect(xpKindOf("t100")?.kind).toBe("workshop"); // the T100 workshop keeps its address
    expect(xpSeenBy(k, nobody)).toBe(true);
  });
  it("with no date (the switch off) has no page, no row and no sitemap entry", () => {
    const xp = build(sessions.filter((s) => s.kind !== "t100r"), false);
    expect(xp.some((s) => s.kind === "t100r")).toBe(false);
    const at = resolveXp(xp, "saudi-arabia-t100", null)!;
    expect(xpKindShown(at, nobody)).toBe(false);
    expect(xpSitemapPaths({ "experiences.v2.on": true }, sessions.filter((s) => s.kind !== "t100r"), "2027-03-01T12:00").join(" ")).not.toContain("saudi-arabia-t100");
    expect(xpFacts(null, "en", {}).kinds.t100r.about).toBe("");
  });
  it("with its date: named, on its day, no price, and booked here by a member and by anyone else", () => {
    for (const member of [false, true]) {
      const xp = build(sessions, member);
      const s = xp.find((x) => x.kind === "t100r")!;
      expect(s).toMatchObject({ name: "Saudi Arabia T100", date: "2027-04-23", href: "/experiences/saudi-arabia-t100/2027-04-23", free: false, bookable: true });
      expect(s.priceFrom).toBeUndefined();
      expect(s.out).toBeUndefined();
      const at = resolveXp(xp, "saudi-arabia-t100", "2027-04-23")!;
      expect(xpKindShown(at, { member, petromin: false })).toBe(true);
      expect(xpDateAct(s, at.kind, { member, petromin: false }, (x) => `app?session=${x.id}`)).toEqual({ k: "book", href: "/experiences/saudi-arabia-t100/2027-04-23/book", out: false });
      expect(xpPublic(s)).toBe(false); // no share preview or Event data: registering is not open to everyone
    }
    expect(xpPrice(toSession(T1)!, [{ type: "Road", price: 75 }], { member: true, vlap: false })).toEqual({ from: false, unit: null, free: false });
    // never in the sitemap, on or off: its name is the server's
    expect(xpSitemapPaths({ "experiences.v2.on": true }, sessions, "2027-03-01T12:00").join(" ")).not.toContain("saudi-arabia-t100");
    expect(xpFacts(null, "en", { t100: true }).kinds.t100r.about).toBe(t100About(serverL("en")));
  });
});

describe("the T100 race's ticket and question", () => {
  it("reads the race from the booking, asks the race question, and has no bike words", () => {
    const t = ticketSession(T1)!;
    expect(t).toMatchObject({ kind: "t100r", bikes: false });
    expect(isRaceRegKind(t)).toBe(true);
    const row = ticketRow({ id: "11111111-1111-4111-8111-111111111111", session_id: T1.id, session_date: T1.session_date, status: "waiting", queue_num: 3, tri_race: "t100_relay", race_reg: null })!;
    expect(row.t1Race).toBe("t100_relay");
    expect(row.triRace).toBeNull(); // not one of the KAUST Triathlon's
    expect(raceRegAsked(row, t, "2027-03-01")).toBe(true);
    expect(ticketRow({ id: "11111111-1111-4111-8111-111111111111", session_id: "2026-12-04-kt", session_date: "2026-12-04", status: "waiting", queue_num: 3, tri_race: "oly" })?.t1Race).toBeUndefined();
  });
  it("links T100's own registration and carries the community's code", () => {
    expect(T100_REG_URL).toBe("https://in.registrations.protriathletes.org/saudi-arabia-t100-2027");
    expect(T100_CODE).toBe("MICROMOBILITY15");
  });
});

describe("registering for the T100 here (the booking app's short race step)", () => {
  const f = (p: Partial<T100Form>): T100Form => ({ ...T100_EMPTY, ...p });
  const today = "2027-03-01", live = liveSession(T1, today)!;
  const acct = { name: "Sara Khalid", live: {}, rejected: [], gender: null, house: null };
  const ask = (t100: unknown) => readInput({ sessionId: T1.id, riders: [{ name: "", height: "", type: "" }], waiver: true, seatOnly: true, kind: { t100 } })!;

  it("asks its own step, no bike of the session's, the activity waiver, and is anyone's to book", () => {
    expect(kindStep({ kind: "t100r" })).toBe("t100");
    expect(needsBike({ kind: "t100r" })).toBe(false);
    expect(hasDetailsStep({ kind: "t100r" })).toBe(true);
    expect(regSteps({ kind: "t100r" })).toEqual([1, 2, 3]);
    expect(waiverKind({ kind: "t100r" })).toBe("activity");
    expect(live).toMatchObject({ kind: "t100r", open: true, members: false, free: true, approval: false });
    expect(bookSessionOf(toSession(T1)!, { name: T100_NAME, day: "", time: "" }).members).toBe(false);
  });
  it("asks about a bike for the races with a bike leg alone, and a teammate's leg on a relay alone", () => {
    expect(T100_RACES.map((r) => t100Needs(r).length)).toEqual([2, 3, 2, 3, 0, 0]);
    expect(t100Pick(f({ race: "sprint_relay", bike: "mate" }), "sprint").bike).toBeNull();
    expect(t100Pick(f({ race: "sprint_relay", bike: "rent" }), "sprint").bike).toBe("rent");
    expect(t100Pick(f({ race: "sprint", bike: "own" }), "run5k").bike).toBeNull();
  });
  it("says the first thing missing, in the booking app's order", () => {
    expect(t100Missing(f({}))).toBe("race");
    expect(t100Missing(f({ race: "t100" }))).toBe("bike");
    expect(t100Missing(f({ race: "t100", bike: "mate", must: true }))).toBe("bike"); // no teammate outside a relay
    expect(t100Missing(f({ race: "t100", bike: "rent" }))).toBe("must");
    expect(t100Missing(f({ race: "run1k" }))).toBe("must");
    expect(t100Missing(f({ race: "t100_relay", bike: "mate", must: true }))).toBeNull();
  });
  it("keeps a bike of ours as one whose type is still to choose, never a type or a height", () => {
    expect(t100TypeOf(f({ race: "t100", bike: "rent" }))).toBe("Any");
    expect(t100TypeOf(f({ race: "sprint", bike: "own" }))).toBe("Own");
    expect(t100TypeOf(f({ race: "sprint_relay", bike: "mate" }))).toBe("None");
    expect(t100TypeOf(f({ race: "run5k", bike: "rent" }))).toBe("None"); // a run has no bike, whatever was sent
    const input = ask({ race: "sprint", bike: "rent", must: true });
    expect(bookingEntries(input, input.riders, live, acct, "activity-2026-11-v4")).toHaveLength(1);
    expect(bookingEntries(input, input.riders, live, acct, "activity-2026-11-v4")[0]).toMatchObject({ type_preference: "Any", height: null, size: "", tri_race: "sprint", status: "waiting", seat_only: true, waiver_version: "activity-2026-11-v4" });
    expect(t100Entry({ kind: "ktri" }, readKind({ t100: { race: "sprint", bike: "own", must: true } }))).toEqual({});
  });
  it("cleans the request and refuses what the step would", () => {
    expect(readT100(null)).toBeNull();
    expect(readT100({ race: "oly", bike: "borrow", must: "yes" })).toEqual({ race: null, bike: null, must: false });
    expect(t100Refusal({ kind: "t100r" }, NO_KIND)).toBe("invalid");
    expect(t100Refusal({ kind: "t100r" }, readKind({ t100: { race: "sprint", bike: "own" } }))).toBe("invalid"); // no promise
    expect(t100Refusal({ kind: "t100r" }, readKind({ t100: { race: "run5k", must: true } }))).toBeNull();
    expect(t100Refusal({ kind: "yoga" }, NO_KIND)).toBeNull();
    expect(checkBooking({ ...ask({ race: "run5k", must: true }), waiver: false }, live, acct)).toEqual({ ok: false, error: "waiver" });
    expect(checkBooking(ask({ race: "run5k", must: true }), live, { ...acct, live: { [T1.id]: 1 } })).toEqual({ ok: false, error: "already" });
  });
  it("books an account that is no member, with the race on the row, and starts no team", async () => {
    const calls: { fn: string; a: Record<string, unknown> }[] = [];
    const f0 = vi.fn(async (url: string, init?: RequestInit) => {
      const fn = /\/rpc\/([a-z0-9_]+)/.exec(url)?.[1];
      if (!fn) return url.includes("/site_content") ? json([{ key: "t100.on", value: true }]) : json([]);
      calls.push({ fn, a: JSON.parse(String(init?.body ?? "{}")) });
      return json(fn === "list_sessions" ? [T1] : fn === "my_bookings" ? [] : fn === "customer_create_booking" ? [{ id: "b1", queue_num: 4, status: "waiting", waitlist_num: null, price: 0 }] : fn === "customer_set_tri_race" ? true : null);
    });
    vi.stubGlobal("fetch", f0);
    const who = { id: "c1", token: "a1b2c3d4e5f6a7b8c9d0", name: "Sara Khalid", profile: {} } as Parameters<typeof makeBooking>[0];
    expect(await makeBooking(who, ask({ race: "sprint_relay" }), today, f0 as unknown as typeof fetch)).toEqual({ ok: false, error: "invalid" });
    expect(calls.some((c) => c.fn === "customer_create_booking")).toBe(false);
    const r = await makeBooking(who, ask({ race: "sprint_relay", bike: "mate", must: true }), today, f0 as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: true, booked: [{ id: "b1", status: "waiting" }] });
    const fns = calls.map((c) => c.fn);
    expect(calls.find((c) => c.fn === "customer_create_booking")!.a.p_entries).toMatchObject([{ type_preference: "None", tri_race: "sprint_relay" }]);
    expect(calls.find((c) => c.fn === "customer_set_tri_race")!.a).toMatchObject({ p_id: "c1", p_entry_id: "b1", p_race: "sprint_relay" });
    for (const no of ["community_member", "t100_member", "customer_tri_team"]) expect(fns).not.toContain(no);
    vi.unstubAllGlobals();
  });
  it("says no bike price before staff put the prices out, and each language has every word", () => {
    const words = (content: Record<string, unknown>) => t100TicketWords({ locale: "en", tx: serverL("en"), content, fares: { Road: 75 }, typeName: (t) => t, hidden: (t) => t === "Kids" }).bike!;
    expect(words({ "t100.bikes": false, "t100.prices": { Road: 210 } })).toMatchObject({ out: false, height: null, types: [{ type: "Road", price: "" }, { type: "Hybrid", price: "" }, { type: "Mountain", price: "" }, { type: "Road Carbon", price: "" }] });
    expect(words({ "t100.bikes": true, "t100.prices": { Road: 210 } }).types[0].price).toContain("210");
    const en = t100StepWords("en");
    for (const l of LOCALES) for (const [k, v] of Object.entries(t100StepWords(l.code))) {
      expect(v.trim(), `${l.code} ${k}`).not.toBe("");
      expect(v, `${l.code} ${k}`).not.toMatch(/[–—!٠-٩۰-۹०-९০-৯]|\p{Extended_Pictographic}/u);
      if (l.code !== "en" && k === "must") expect(v, l.code).not.toBe(en.must);
    }
  });
});

describe("the T100 race's words", () => {
  it("are the booking app's in English and Arabic", () => {
    const en = t100Words(serverL("en")), ar = t100Words(serverL("ar"));
    expect(t100Name(serverL("en"))).toBe("Saudi Arabia T100");
    expect(en.name).toBe(T100_NAME);
    expect(ar.name).toBe("T100 السعودية");
    expect(en.codeNote).toBe("Don't forget to use it when you register on the T100 website.");
    expect(en.regQ).toBe("Have you registered on the T100 website?");
    expect(ar.regQ).toBe("هل سجّلت على موقع T100؟");
    expect(en.about).toContain("23-24 April 2027"); // the race moved a week (2026-12-24)
    expect(en.dates).toBe("23-24 April 2027");
  });
  it("are said in every language the site speaks, in Western digits, with no dash and no emoji", () => {
    const flat = (w: ReturnType<typeof t100Words>) => [w.name, w.about, w.who, w.whenK, w.dates, w.where, w.racesK, ...Object.values(w.races), ...Object.values(w.dist), w.codeK, w.codeNote, w.regGo, w.regQ, w.regSub, w.regNo, w.regYes];
    const en = flat(t100Words(serverL("en")));
    for (const l of LOCALES) {
      const words = flat(t100Words(serverL(l.code)));
      for (const [i, v] of words.entries()) {
        expect(v.trim(), `${l.code} ${i}`).not.toBe("");
        expect(v, `${l.code} ${i}`).not.toMatch(/[–—٠-٩۰-۹०-९০-৯]|\p{Extended_Pictographic}/u);
        // a language of its own says the sentences in its own words (names and figures may stay as they are)
        if (l.code !== "en" && en[i].length > 40) expect(v, `${l.code} ${i}`).not.toBe(en[i]);
      }
    }
    expect(t100Words(serverL("fr")).name).toBe("T100 Arabie saoudite"); // the booking app's own
  });
  it("are the server's alone: in no public schema and in no browser dictionary", async () => {
    for (const schema of [experiencesSchema, xpSchema]) {
      const s = JSON.stringify(schema);
      expect(s).not.toContain("Saudi Arabia T100");
      expect(s).not.toContain(T100_CODE);
    }
    expect(kindNames({}).t100r).toBe("");
    const { strings, client } = await collect();
    expect(strings).toContain("Saudi Arabia T100");
    for (const text of ["Saudi Arabia T100", "Have you registered on the T100 website?", "Go to T100 registration", "100km Triathlon Relay"]) expect(client, text).not.toContain(text);
  });
});

describe("the countdown on Home", () => {
  const now = Date.parse("2026-12-15T12:00:00+03:00");
  it("shows on its own switch or the race's, counts to the moment staff set, and goes two days after it", () => {
    expect(t100Home({}, now)).toBeNull();
    expect(t100Home({ "t100.countdown": "true" }, now)).toBeNull();
    expect(t100Home({ "t100.countdown": true }, now)).toEqual({ at: Date.parse("2027-04-23T00:00:00+03:00"), now, open: false });
    expect(t100Home({ "t100.on": true, "t100.at": "2027-04-24T06:00:00+03:00" }, now)).toEqual({ at: Date.parse("2027-04-24T06:00:00+03:00"), now, open: true });
    expect(t100Home({ "t100.on": true, "t100.at": "soon" }, now)!.at).toBe(Date.parse("2027-04-23T00:00:00+03:00"));
    expect(t100Home({ "t100.on": true }, Date.parse("2027-04-25T00:00:00+03:00"))).toBeNull();
  });
  it("counts days and hours until the last day, then hours and minutes, never seconds (the owner's pick 77)", () => {
    expect(t100Parts(now + 90061000, now)).toEqual([{ u: "d", n: 1 }, { u: "h", n: 1 }]);
    expect(t100Parts(now + 86400_000, now)).toEqual([{ u: "d", n: 1 }, { u: "h", n: 0 }]);
    expect(t100Parts(now + 86399_000, now)).toEqual([{ u: "h", n: 23 }, { u: "m", n: 59 }]);
    expect(t100Parts(now - 5, now)).toEqual([{ u: "h", n: 0 }, { u: "m", n: 0 }]);
  });
  it("says the days left on Home's slim row, the day's word on the last one, and that it has come (pick 1)", () => {
    const at = Date.parse("2027-04-23T00:00:00+03:00"), on = (iso: string) => t100Days(at, Date.parse(`${iso}+03:00`));
    expect([on("2026-12-30T12:00:00"), on("2027-04-21T09:00:00"), on("2027-04-22T00:00:00"), on("2027-04-22T00:01:00"), on("2027-04-22T23:59:00"), on("2027-04-23T00:00:00")]).toEqual([113, 1, 1, "tomorrow", "tomorrow", "now"]);
    expect(t100Days(Date.parse("2027-04-23T06:00:00+03:00"), Date.parse("2027-04-23T01:00:00+03:00"))).toBe("today");
    expect([1, 2, 5, 13, 100, 113].map((n) => t100DaysLeft("ar", n))).toEqual(["بقي يوم واحد", "بقي يومان", "بقيت 5 أيام", "بقي 13 يومًا", "بقي 100 يوم", "بقي 113 يومًا"]);
    expect([1, 3, 21, 113].map((n) => t100DaysLeft("ru", n))).toEqual(["Остался 1 день", "Осталось 3 дня", "Остался 21 день", "Осталось 113 дней"]);
    expect([t100DaysLeft("en", 1), t100DaysLeft("en", 113)]).toEqual(["1 day left", "113 days left"]);
    expect([...T100_LEFT_LANGS].sort()).toEqual([...routing.locales].sort());
  });
  it("speaks all the site's languages, with Latin digits", () => {
    expect([...T100_HOME_LANGS].sort()).toEqual([...routing.locales].sort());
    for (const l of T100_HOME_LANGS) for (const v of Object.values(t100HomeWords(l))) { expect(v).toBeTruthy(); expect(v).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF]/); }
  });
});
