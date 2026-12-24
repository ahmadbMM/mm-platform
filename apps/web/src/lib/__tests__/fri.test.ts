import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";
import ExperienceSteps from "@/components/experiences/ExperienceSteps";
import { EVENT_OF, infoDistance, infoWho, membersOnlyDate, rentsBikes } from "../event-info";
import { FEATURE_OK, FEATURED_KINDS, featuredOf, kindNames, loadRides, resetRides, rideKind, toSession, type RideSession } from "../rides";
import { resetSiteContent } from "../site";
import { BIKE_KINDS } from "../bike-kinds";
import { KIND_ORDER, hasKindArt } from "../kind-theme";
import { FRI_GROUPS, RIDE_GROUPS, gathers, groupKmOf, hasRideGroups, maxRiders, needsBike, refusalOf, regSteps, rgOk, rideGroupsOf, validateRiders, waiverKind } from "../booking";
import { moveRefusal } from "../booking-manage";
import { bookingAccount, liveSession, makeBooking, payableOnline, type BookInput } from "../booking-server";
import { bookingRef, codeReady, kindById, meetsAt, satNumOk, ticketCue, ticketRow, ticketSession } from "../tickets";
import { heldState } from "../held";
import { bookSessionOf } from "../booking-xp";
import { checkBooking } from "../booking-server";
import { WED_MEET_URL, wedMeetUrl } from "../wed";
import { FRI_GROUP_KM, FRI_KM, FRI_TAG, friGroupKm, isFri } from "../fri";
import { farmForMembers, MEMBERS_EYES } from "../farm";
import { xpKindFor, xpSeenBy } from "../xp/kinds";
import { buildXpSessions, resolveXp, xpKindShown, xpPublic } from "../xp/session";
import { xpFacts } from "../xp/facts";
import { xpSitemapPaths } from "../xp/kind-sitemap";
import { FRI_NAME, friAbout, friName, friWho } from "@/content/fri-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { xpSchema } from "@/content/pages/xp";
import { serverL } from "@/i18n/dicts";
import ExperiencesPage from "../../app/[locale]/experiences/page";

// The Friday Ride (the booking app, 2026-12-06; lib/fri.ts), as the user changed it on 2026-12-10: "for the friday ride i
// want it to under the micromobility experiences card and only people with the tag to be able to register for it", and
// "don't add the bike step". Its sessions carry no required_tag_id, so the public read gives them to everyone; the
// database refuses a booking on one from anyone but a Friday Ride tag holder (FRI_TAG), member or not, and fri_holder
// answers whether an account may book it. Riders bring their own bikes: no bike step, nothing rented, no charge.

// cookies() holds the account's cookie a test sets, or none; community_member answers `member`.
const jar = vi.hoisted(() => ({ account: "", member: false, holder: false }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "mm_acct" && jar.account ? { name: n, value: jar.account } : undefined) }) }));

const MAP = "https://maps.app.goo.gl/pdcMn1mGcCdabia7A?g_st=ic";
const FRI_MAP = "https://maps.app.goo.gl/C9xTPm2dJPRsnoXk8?g_st=ic";
// a Friday Ride as the booking app saves one since 2026-12-20: no tag on the row, free, its own times, its own point, two
// options (60 and 80 km), staff approving each place with the list hidden until published, as on the Saturday ride
const FR = {
  id: "2099-12-11-fr", session_date: "2099-12-11", day: "Friday", status: "open", event_kind: "community", ride_kind: "fri", title: "Friday Ride",
  title_ar: "جولة الجمعة", open_to_all: false, paid_ride: false, needs_approval: true, hide_queue: true, price: null, capacity: 500, spots: null,
  bike_slots: '{"_time":"05:30 - 06:00","_km":{"f60":60,"f80":80}}', location: null, meet_url: FRI_MAP, description: null, required_tag_id: null,
};
const SAT = { id: "2099-12-12", session_date: "2099-12-12", day: "Saturday", status: "open", event_kind: "community", ride_kind: "saturday", title: null, open_to_all: false, paid_ride: false, needs_approval: true, capacity: 40, bike_slots: '{"_time":"05:45 - 06:15"}', location: null, meet_url: null };
const ACCOUNT = "c1~a1b2c3d4e5f6a7b8c9d0";
const PRICES = [{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }, { type: "Mountain", price: 57.5 }, { type: "Kids", price: 57.5 }];
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

/** The database as the site reads it: the sessions to everyone; community_member answers `jar.member`, fri_holder
 *  `jar.holder`; a booking is stored and its entries kept in `made`. */
const made: Record<string, unknown>[][] = [];
const db = (pub: unknown[]) => vi.fn(async (url: string, init?: RequestInit) => {
  if (url.includes("/rpc/list_sessions")) return json(pub);
  if (url.includes("/rpc/community_member")) return json(!!jar.account && jar.member);
  if (url.includes("/rpc/fri_holder")) return json(jar.holder);
  if (url.includes("/rpc/customer_create_booking")) {
    const b = JSON.parse(String(init?.body ?? "{}")) as { p_entries: Record<string, unknown>[] };
    made.push(b.p_entries);
    return json([{ id: "b1", status: "waiting" }]);
  }
  if (url.includes("/ride_prices")) return json(PRICES);
  if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/0" } });
  return json([]);
});
function findAll(n: unknown, type: unknown, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(n)) { for (const x of n) findAll(x, type, out); return out; }
  if (!isValidElement(n)) return out;
  if (n.type === type) out.push(n);
  findAll((n.props as { children?: unknown }).children, type, out);
  return out;
}
type Props = Parameters<typeof ExperienceSteps>[0];
const experiences = async (pub: unknown[], locale = "en") => {
  resetRides();
  vi.stubGlobal("fetch", db(pub));
  const page = await ExperiencesPage({ params: Promise.resolve({ locale }) });
  return (findAll(page, ExperienceSteps)[0] as ReactElement<Props>).props;
};
const friOf = (p: Props) => p.events.flatMap((e) => e.sessions).find((s) => s.kind === "fri");

beforeEach(() => {
  resetRides(); resetSiteContent();
  jar.account = ""; jar.member = false; jar.holder = false;
  made.length = 0;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the Friday Ride's kind", () => {
  it("is a community ride of its own on the riders' own bikes: free, gathering then starting, never featured as made", () => {
    expect(rideKind({ ride_kind: "fri", event_kind: "community" })).toBe("fri");
    const s = toSession(FR)!;
    expect(s).toMatchObject({ kind: "fri", members: true, free: true, price: null, gather: true, collect: null, approval: true, published: false, featured: false, times: ["05:30", "06:00"], friGroupKm: { f60: 60, f80: 80 }, meetUrl: FRI_MAP });
    expect(isFri(s)).toBe(true);
    expect(FEATURE_OK).toContain("fri");
    expect(FEATURED_KINDS).not.toContain("fri");
    expect(featuredOf("fri", FR.bike_slots)).toBe(false);
    // still a ride (it counts towards Your rides), but no bike is rented on it
    expect(BIKE_KINDS.has("fri")).toBe(true);
    expect(rentsBikes("fri")).toBe(false);
    expect(EVENT_OF.fri).toBe("community");
    expect(KIND_ORDER.indexOf("fri")).toBe(KIND_ORDER.indexOf("wed") + 1); // right after the Wednesday ride, as the booking app has it
    expect(hasKindArt("fri")).toBe(true); // speed lines in its tag's coral since 2026-12-10
    expect(MEMBERS_EYES.has("fri")).toBe(false);
    expect(FRI_TAG).toBe("tag_friday");
  });
  it("rides its two options' distances as staff set them, 60 and 80 km when none is (2026-12-20)", () => {
    expect(FRI_KM).toBe(60);
    expect(FRI_GROUP_KM).toEqual({ f60: 60, f80: 80 });
    expect(friGroupKm(FR.bike_slots)).toEqual({ f60: 60, f80: 80 });
    expect(friGroupKm('{"_km":{"f60":55,"f80":85}}')).toEqual({ f60: 55, f80: 85 });
    expect(friGroupKm({ _km: { f80: "90" } })).toEqual({ f60: 60, f80: 90 });
    expect(friGroupKm(null)).toEqual({ f60: 60, f80: 80 });
    expect(friGroupKm('{"_km":{"f60":0,"f80":900}}')).toEqual({ f60: 60, f80: 80 });
    expect(friGroupKm('{"_km":{"all":45}}')).toEqual({ f60: 60, f80: 80 }); // the one distance saved before the options
    expect(toSession({ ...FR, bike_slots: '{"_time":"05:30 - 06:00"}' })?.friGroupKm).toEqual({ f60: 60, f80: 80 });
    expect(toSession(SAT)?.friGroupKm).toBeUndefined();
    expect(infoDistance("fri", "{0} km", { f60: 60, f80: 80 })).toBe("60 km · 80 km");
    expect(infoDistance("wed", "{0} km", { f60: 60, f80: 80 })).toBeNull();
  });
  it("meets at its own point, and at the Saturday ride's start point when its row names no map", () => {
    expect(toSession({ ...FR, location: null, meet_url: null })?.meetUrl).toBe(MAP);
    expect(WED_MEET_URL).toBe(MAP);
    expect(wedMeetUrl("fri", null)).toBe(MAP);
    expect(wedMeetUrl("fri", FRI_MAP)).toBe(FRI_MAP);
  });
  it("is booked with no bike step: one place, its Ride group, then the review, the activity waiver, never paid online", () => {
    const live = liveSession({ ...FR, day: "Friday" }, "2099-12-01")!;
    expect(live).toMatchObject({ kind: "fri", community: true, members: true, free: true, approval: true });
    expect(needsBike(live)).toBe(false);
    expect(regSteps(live)).toEqual([1, 2, 3]);
    expect(waiverKind(live)).toBe("activity");
    expect(gathers(live)).toBe(true);
    expect(hasRideGroups(live)).toBe(true);
    expect(maxRiders(live, 0)).toBe(1);
    expect(payableOnline(live)).toBe(false);
  });
  it("is told by its id's mark, and its ticket gathers and meets at the meeting point, with no bike handed out", () => {
    expect(kindById(FR.id)).toBe("fri");
    const t = ticketSession(FR)!;
    expect(t).toMatchObject({ kind: "fri", bikes: false, gathers: true, free: true, meetUrl: FRI_MAP });
    expect(meetsAt(t)).toBe(true);
  });
  it("says who books it (its tag's holders) and reads its Details to everyone", () => {
    const w = { all: "Everyone", members: "Community members", members18: "", petromin: "", vlap: "", fri: "Friday Ride tag holders" };
    expect(infoWho(toSession(FR)!, w)).toBe("Friday Ride tag holders");
    expect(infoWho({ kind: "fri", members: false }, w)).toBe("Friday Ride tag holders");
    expect(membersOnlyDate(toSession(FR)!)).toBe(false);
  });
  it("is named by the server's words alone, never a field of the Website editor", () => {
    const tx = serverL("en"), ar = serverL("ar");
    expect(friName(tx)).toBe("Friday Ride");
    expect(FRI_NAME).toBe("Friday Ride");
    expect(friName(ar)).toBe("جولة الجمعة");
    expect(friName(serverL("fr"))).toBe("Sortie du vendredi");
    expect(friWho(tx)).toBe("Friday Ride tag holders");
    expect(friWho(ar)).toBe("حاملو وسم جولة الجمعة");
    expect(friWho(serverL("es"))).toBe("Titulares de la etiqueta Recorrido del viernes");
    expect(friAbout(tx)).toBe("A Friday ride with the community. We meet at {gather} at the meeting point and set off at {start}.");
    for (const l of ["de", "ja", "zh", "ur"]) expect(friAbout(serverL(l)), l).toMatch(/\{gather\}.*\{start\}/s);
    // nothing about bikes or their rental (the user, 2026-12-10)
    for (const l of ["en", "ar", "de", "fr"]) expect(friAbout(serverL(l)), l).not.toMatch(/bike|rent|دراج|Rad|vélo/i);
    expect(kindNames({}).fri).toBe("");
    for (const schema of [experiencesSchema, xpSchema]) {
      const s = JSON.stringify(schema);
      expect(s).not.toContain("Friday");
      expect(s).not.toContain("الجمعة");
    }
  });
});

describe("the public read", () => {
  it("holds the Friday Ride's dates, for everyone", async () => {
    const f = db([SAT, FR]);
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2099-12-01T09:00:00Z"));
    expect(r?.sessions.map((s) => s.id).sort()).toEqual([FR.id, SAT.id].sort());
  });
});

describe("booking the Friday Ride", () => {
  const acct = { id: "c1", token: "t1", name: "Sara Ali", profile: { name: "Sara Ali" } };
  const input: BookInput = { sessionId: FR.id, riders: [{ name: "", height: "", type: "" }], group: null, addons: [], promo: null, waiver: true, payNow: false, wallet: false, seatOnly: true };
  it("tells the steps whether the account may book it (fri_holder)", async () => {
    jar.holder = true;
    expect((await bookingAccount(acct, db([FR]) as unknown as typeof fetch)).fri).toBe(true);
    jar.holder = false;
    expect((await bookingAccount(acct, db([FR]) as unknown as typeof fetch)).fri).toBe(false);
  });
  it("is refused to an account without the tag: a member by the tag, anyone else as a members' ride; nothing is booked", async () => {
    for (const member of [true, false]) {
      jar.account = ACCOUNT; jar.member = member; jar.holder = false;
      const f = db([FR]);
      const r = await makeBooking(acct, { ...input, group: "f60" }, "2099-12-01", f as unknown as typeof fetch);
      expect(r).toEqual({ ok: false, error: member ? "fri_tag" : "members" });
      expect(made).toEqual([]);
      expect(f.mock.calls.some(([u]) => String(u).includes("/rpc/fri_holder"))).toBe(true);
    }
  });
  it("is booked by a holder who is not a member, on their own bike, with the option picked: no type, no height, no price, a place staff approve", async () => {
    jar.account = ACCOUNT; jar.member = false; jar.holder = true;
    const r = await makeBooking(acct, { ...input, group: "f80" }, "2099-12-01", db([FR]) as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    expect(made).toHaveLength(1);
    expect(made[0]).toHaveLength(1);
    expect(made[0][0]).toMatchObject({ name: "Sara Ali", type_preference: "None", size: "", height: null, session_id: FR.id, status: "waiting", ride_group: "f80", approval: "pending" });
    expect(made[0][0]).not.toHaveProperty("price");
  });
  it("is refused without one of its own two options, before anything is sent (2026-12-20)", async () => {
    jar.account = ACCOUNT; jar.member = false; jar.holder = true;
    for (const group of [null, "beg", "int"] as const) {
      const r = await makeBooking(acct, { ...input, group }, "2099-12-01", db([FR]) as unknown as typeof fetch);
      expect(r, String(group)).toEqual({ ok: false, error: "invalid" });
    }
    expect(made).toEqual([]);
  });
  it("words the database's own refusal as the booking app does", () => {
    const e = { code: "P0001", message: "The Friday Ride is for Friday Ride tag holders.", details: "FRI_TAG" };
    expect(refusalOf(e)).toBe("fri_tag");
    expect(moveRefusal(e)).toBe("fri_tag");
  });
});

describe("the Friday Ride on Experiences", () => {
  it("is a date inside MicroMobility Experiences for every visitor, signed in or not, member or holder or neither", async () => {
    for (const [account, member, holder] of [["", false, false], [ACCOUNT, true, false], [ACCOUNT, false, true], [ACCOUNT, false, false], [ACCOUNT, true, true]] as const) {
      jar.account = account; jar.member = member; jar.holder = holder;
      const p = await experiences([SAT, FR]);
      const s = friOf(p);
      expect(s, `${account} ${member} ${holder}`).toBeDefined();
      expect(p.featured).toEqual([]);
      expect(s).toMatchObject({ kind: "fri", name: "Friday Ride", members: true, free: false, paid: false, left: null }); // no Free chip (the user, 2026-12-10: "hide the free chip on the friday ride")
      expect(s!.when).toEqual({ gather: true, a: "5:30 AM", b: "6 AM" });
      expect(s!.here).toMatch(/\/experiences\?ev=community&session=2099-12-11-fr$/);
      expect(s!.info.text).toBe("A Friday ride with the community. We meet at 5:30 AM at the meeting point and set off at 6 AM.");
      expect(s!.info).toMatchObject({ who: "Friday Ride tag holders", place: "Meeting point", map: FRI_MAP, distance: "60 km · 80 km", places: null });
    }
  });
  it("is named in Arabic by its Arabic title, and in German from the dictionary", async () => {
    expect(friOf(await experiences([SAT, FR], "ar"))?.name).toBe("جولة الجمعة");
    const de = friOf(await experiences([SAT, { ...FR, title: null }], "de"));
    expect(de?.name).toBe("Freitagsausfahrt");
    expect(de?.info.who).toBe("Inhaber des Freitagsausfahrt-Tags");
  });
});

describe("the Friday Ride in the rebuilt Experiences", () => {
  const NOW = "2099-12-01T09:00", NOW_MS = Date.parse("2099-12-01T06:00:00Z");
  const names = { ...kindNames({}), fri: "Friday Ride", saturday: "Saturday Social Ride" };
  const build = (sessions: RideSession[], member: boolean) => buildXpSessions({
    sessions, prices: PRICES, facts: {}, locale: "en", now: NOW, nowMs: NOW_MS, viewer: { member, petromin: false, vlap: false, held: new Map() }, window: null, satLink: false,
    names, enNames: names, venue: { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club" }, circuitMap: "https://maps.example/jcc",
  });
  const fri = toSession(FR)!, sat = toSession(SAT)!;
  it("lists its date to everyone, at its own address, never featured, with its Ride group to choose before the review", () => {
    for (const member of [false, true]) {
      const s = build([sat, fri], member).find((x) => x.kind === "fri")!;
      expect(s).toMatchObject({ slug: "friday-ride", href: "/experiences/friday-ride/2099-12-11", bookHref: "/experiences/friday-ride/2099-12-11/book", featured: false, members: true, gather: "05:30", start: "06:00" });
      expect(xpPublic(s)).toBe(false); // open_to_all false: no share preview or schema.org data, as any members' date
    }
    expect(xpKindFor("fri")).toMatchObject({ seen: "all", riders: true, here: true, unit: null });
  });
  it("has a kind page for anyone while a date of it is listed, and none between dates (its name is the server's)", () => {
    const nobody = { member: false, petromin: false };
    expect(xpSeenBy(xpKindFor("fri"), nobody)).toBe(true);
    expect(xpKindShown(resolveXp(build([sat, fri], false), "friday-ride")!, nobody)).toBe(true);
    expect(xpKindShown(resolveXp(build([sat], false), "friday-ride")!, nobody)).toBe(false);
  });
  it("is never in the sitemap", () => {
    const content = { "experiences.v2": true } as never;
    const yoga = toSession({ ...SAT, id: "2099-12-13-yg", ride_kind: "yoga", open_to_all: true })!;
    expect(xpSitemapPaths(content, [sat, yoga, { ...fri, members: false }], NOW)).toEqual(["/experiences/yoga"]);
  });
  it("says its About with a date of it listed, to anyone, and promises nothing with a bike", () => {
    expect(xpFacts(null, "en").kinds.fri.about).toBe("");
    expect(xpFacts(null, "en", { member: false, fri: true }).kinds.fri.about).toBe("A Friday ride with the community. We meet at {gather} at the meeting point and set off at {start}.");
    expect(xpFacts(null, "en").kinds.fri.included).toEqual([]);
  });
  it("is no longer in the members' lists", () => {
    expect(farmForMembers([{ id: "a", kind: "fri" }, { id: "b", kind: "saturday" }], false).map((x) => x.id)).toEqual(["a", "b"]);
    expect(farmForMembers([{ id: "a", kind: "wed" }], false)).toEqual([]);
  });
});

describe("the Friday Ride's two options (the user, 2026-12-20: \"add 2 options 60km avg of 28km/h and 80km avg of 32km/h\")", () => {
  const live = liveSession({ ...FR, day: "Friday" }, "2099-12-01")!;
  const sat = liveSession({ ...SAT, needs_approval: true }, "2099-12-01")!;
  it("are its own groups, never the Saturday ride's, and the Saturday ride keeps its two", () => {
    expect(FRI_GROUPS).toEqual(["f60", "f80"]);
    expect(rideGroupsOf(live)).toEqual(["f60", "f80"]);
    expect(rideGroupsOf(sat)).toEqual(RIDE_GROUPS);
    expect(RIDE_GROUPS).toEqual(["beg", "int"]);
    for (const g of ["f60", "f80"]) { expect(rgOk(g, live)).toBe(true); expect(rgOk(g, sat)).toBe(false); expect(rgOk(g)).toBe(true); }
    for (const g of ["beg", "int"]) { expect(rgOk(g, live)).toBe(false); expect(rgOk(g, sat)).toBe(true); }
    for (const g of [null, "", "f40", 60]) expect(rgOk(g)).toBe(false);
  });
  it("read their distances off the date, else 60 and 80 km", () => {
    expect(groupKmOf({ beg: 20, int: 40, f60: 55, f80: 85 }, "f60")).toBe(55);
    expect(groupKmOf({ beg: 20, int: 40 }, "f80")).toBe(80);
    expect(groupKmOf(null, "f60")).toBe(60);
    expect(groupKmOf({ beg: 18, int: 40 }, "beg")).toBe(18);
    const names = { name: "Friday Ride", day: "Friday", time: "5:30 AM" };
    expect(bookSessionOf(toSession({ ...FR, bike_slots: '{"_km":{"f60":62,"f80":84}}' })!, names as never).km).toMatchObject({ f60: 62, f80: 84 });
  });
  it("must be picked on its Ride group step, nothing else asked, and the server checks it too", () => {
    const me = [{ name: "", height: "", type: "" as const }];
    expect(validateRiders(live, me, null, "Sara Ali")).toEqual({ i: -1, field: "group" });
    expect(validateRiders(live, me, "beg", "Sara Ali")).toEqual({ i: -1, field: "group" });
    expect(validateRiders(live, me, "f60", "Sara Ali")).toBeNull();
    const a = { name: "Sara Ali", live: {}, rejected: [], gender: null };
    const base = { sessionId: FR.id, riders: me, addons: [], promo: null, waiver: true, payNow: false, wallet: false, seatOnly: true };
    expect(checkBooking({ ...base, group: null } as BookInput, live, a)).toMatchObject({ ok: false, error: "invalid" });
    expect(checkBooking({ ...base, group: "f60" } as BookInput, live, a)).toMatchObject({ ok: true });
  });
});

describe("the Friday Ride's approval, as the Saturday ride's (2026-12-20)", () => {
  const ts = ticketSession(FR)!;
  const row = (approval: string) => ticketRow({ id: "abcdef123456", session_id: FR.id, session_date: FR.session_date, status: "waiting", queue_num: 7, approval, ride_group: "f60", name: "Sara", type_preference: "None" })!;
  it("is read off needs_approval and hide_queue, as any approval ride", () => {
    expect(ts).toMatchObject({ kind: "fri", approval: true, published: false });
    expect(ticketSession({ ...FR, needs_approval: false })).toMatchObject({ approval: false });
    expect(row("pending").rideGroup).toBe("f60");
  });
  it("shows no booking number and no code while staff decide, a reservation received, and the Saturday number stays the Saturday ride's", () => {
    const r = row("pending");
    expect(bookingRef(r, ts)).toBe("MMC-abcdef");
    expect(codeReady([r], ts)).toBe(false);
    expect(ticketCue([r], ts, null)).toBe("underReview");
    expect(heldState([r], ts)).toBe("rsv");
    const out = { ...ts, published: true };
    expect(ticketCue([r], out, null)).toBe("pending");
    expect(codeReady([row("approved")], out)).toBe(true);
    expect(ticketCue([row("approved")], out, null)).toBe("confirmed");
    expect(satNumOk([row("approved")], out)).toBe(false);
  });
});
