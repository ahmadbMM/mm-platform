import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";
import ExperienceSteps from "@/components/experiences/ExperienceSteps";
import { EVENT_OF, rentsBikes } from "../event-info";
import { FEATURE_OK, FEATURED_KINDS, featuredOf, kindNames, loadRides, resetRides, rideKind, TAGGED_KINDS, taggedRides, toSession, withTagged, withoutTagged, type RideSession } from "../rides";
import { resetSiteContent } from "../site";
import { BIKE_KINDS } from "../bike-kinds";
import { KIND_ORDER, hasKindArt } from "../kind-theme";
import { gathers, hasRideGroups, maxRiders } from "../booking";
import { liveSession, payableOnline } from "../booking-server";
import { kindById, meetsAt, ticketSession } from "../tickets";
import { WED_MEET_URL, wedMeetUrl } from "../wed";
import { FRI_TAG, isFri } from "../fri";
import { farmForMembers, MEMBERS_EYES } from "../farm";
import { xpKindFor, xpSeenBy } from "../xp/kinds";
import { buildXpSessions, resolveXp, xpKindShown, xpPublic } from "../xp/session";
import { xpFacts } from "../xp/facts";
import { xpSitemapPaths } from "../xp/kind-sitemap";
import { FRI_NAME, friAbout, friName } from "@/content/fri-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { xpSchema } from "@/content/pages/xp";
import { serverL } from "@/i18n/dicts";
import ExperiencesPage from "../../app/[locale]/experiences/page";

// The Friday Ride (the booking app, 2026-12-06; lib/fri.ts): the Wednesday Community Ride's twin for the holders of the
// Friday Ride tag who are community members. The database gives a tag-gated row to its holders alone (list_sessions with
// the account's token; the table's RLS to staff alone), so the site lists one only from the account's own read and never
// from the public copy kept for everyone; and to a holder who is not a member, nothing.

// cookies() holds the account's cookie a test sets, or none; community_member answers `member`, and list_sessions with the
// account's token gives the Friday rows to a holder alone, as the database does.
const jar = vi.hoisted(() => ({ account: "", member: false, holder: false }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "mm_acct" && jar.account ? { name: n, value: jar.account } : undefined) }) }));

const MAP = "https://maps.app.goo.gl/pdcMn1mGcCdabia7A?g_st=ic";
const FR = {
  id: "2099-12-11-fr", session_date: "2099-12-11", day: "Friday", status: "open", event_kind: "community", ride_kind: "fri", title: "Friday Ride",
  title_ar: "جولة الجمعة", open_to_all: false, paid_ride: true, needs_approval: false, hide_queue: true, price: null, capacity: 500, spots: null,
  bike_slots: '{"_time":"06:00 - 06:30"}', location: null, meet_url: null, description: null, required_tag_id: FRI_TAG,
};
const SAT = { id: "2099-12-12", session_date: "2099-12-12", day: "Saturday", status: "open", event_kind: "community", ride_kind: "saturday", title: null, open_to_all: false, paid_ride: false, needs_approval: true, capacity: 40, bike_slots: '{"_time":"05:45 - 06:15"}', location: null, meet_url: null };
const ACCOUNT = "c1~a1b2c3d4e5f6a7b8c9d0";
const PRICES = [{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }, { type: "Mountain", price: 57.5 }, { type: "Kids", price: 57.5 }];
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

/** The database as the site reads it: `pub` is what list_sessions gives with no account (or the table to the public key),
 *  and with the account's token the Friday rows come back only while `jar.holder` is set. */
const db = (pub: unknown[], gated: unknown[] = [FR]) => vi.fn(async (url: string, init?: RequestInit) => {
  if (url.includes("/rpc/list_sessions")) {
    const body = JSON.parse(String(init?.body ?? "{}")) as { p_id?: string | null };
    if (body.p_id && url.includes("required_tag_id=not.is.null")) return json(jar.holder ? gated : []);
    return json(pub);
  }
  if (url.includes("/rpc/community_member")) return json(!!jar.account && jar.member);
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
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the Friday Ride's kind", () => {
  it("is a community bike ride of its own, members only, paid by the bike, gathering then starting, never featured as made", () => {
    expect(rideKind({ ride_kind: "fri", event_kind: "community" })).toBe("fri");
    expect(rideKind({ ride_kind: "fri", event_kind: null })).toBe("jcc");
    const s = toSession(FR)!;
    expect(s).toMatchObject({ kind: "fri", members: true, free: false, price: null, gather: true, collect: null, approval: false, featured: false, times: ["06:00", "06:30"], noCarbon: true });
    expect(isFri(s)).toBe(true);
    expect(FEATURE_OK).toContain("fri"); // staff's switch alone, as the Wednesday ride
    expect(FEATURED_KINDS).not.toContain("fri");
    expect(featuredOf("fri", '{"_time":"06:00 - 06:30"}')).toBe(false);
    expect(BIKE_KINDS.has("fri")).toBe(true);
    expect(rentsBikes("fri")).toBe(true);
    expect(EVENT_OF.fri).toBe("community");
    expect(KIND_ORDER.at(-1)).toBe("fri");
    expect(hasKindArt("fri")).toBe(false);
    expect(MEMBERS_EYES.has("fri")).toBe(true);
    expect(TAGGED_KINDS).toEqual(["fri"]);
    expect(FRI_TAG).toBe("tag_friday");
  });
  it("meets at the Saturday ride's start point when its row names no map, and at its own when it does", () => {
    expect(toSession({ ...FR, location: null, meet_url: null })?.meetUrl).toBe(MAP);
    expect(WED_MEET_URL).toBe(MAP);
    expect(wedMeetUrl("fri", null)).toBe(MAP);
    expect(wedMeetUrl("fri", "https://maps.example.test/x")).toBe("https://maps.example.test/x");
  });
  it("is booked as the Wednesday ride: one place a member, no ride groups, paid at the desk, never online", () => {
    const live = liveSession({ ...FR, day: "Friday" }, "2099-12-01")!;
    expect(live).toMatchObject({ kind: "fri", community: true, members: true, free: false, approval: false });
    expect(gathers(live)).toBe(true);
    expect(hasRideGroups(live)).toBe(false);
    expect(maxRiders(live, 0)).toBe(1);
    expect(payableOnline(live)).toBe(false);
  });
  it("is told by its id's mark, and its ticket gathers, rides a bike and meets at the meeting point", () => {
    expect(kindById(FR.id)).toBe("fri");
    const t = ticketSession(FR)!;
    expect(t).toMatchObject({ kind: "fri", bikes: true, gathers: true, free: false, meetUrl: MAP });
    expect(meetsAt(t)).toBe(true);
  });
  it("is named by the server's words alone: never a field of the Website editor, whose schema is public", () => {
    const tx = serverL("en"), ar = serverL("ar");
    expect(friName(tx)).toBe("Friday Ride");
    expect(FRI_NAME).toBe("Friday Ride");
    expect(friName(ar)).toBe("جولة الجمعة");
    expect(friName(serverL("fr"))).toBe("Sortie du vendredi");
    expect(friAbout(tx)).toMatch(/^A Friday ride with the community .* We meet at \{gather\} and ride at \{start\}\./);
    expect(kindNames({}).fri).toBe("");
    for (const schema of [experiencesSchema, xpSchema]) {
      const s = JSON.stringify(schema);
      expect(s).not.toContain("Friday");
      expect(s).not.toContain("الجمعة");
    }
  });
});

describe("the public read", () => {
  it("never holds a Friday Ride, even one saved without its tag", async () => {
    const f = db([SAT, { ...FR, required_tag_id: null }]);
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2099-12-01T09:00:00Z"));
    expect(r?.sessions.map((s) => s.id)).toEqual([SAT.id]);
    expect(withoutTagged([{ kind: "fri" }, { kind: "wed" }])).toEqual([{ kind: "wed" }]);
  });
});

describe("the account's own read (taggedRides)", () => {
  const at = Date.parse("2099-12-01T09:00:00Z");
  it("is never made without an account", async () => {
    const f = db([SAT]);
    expect(await taggedRides(null, f as unknown as typeof fetch, at)).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
  it("asks list_sessions with the account's token for the gated Friday dates ahead, and keeps only those", async () => {
    jar.holder = true;
    const f = db([SAT], [FR, SAT]); // a row of another kind the answer should not carry is dropped all the same
    const got = await taggedRides({ id: "c1", token: "t1" }, f as unknown as typeof fetch, at);
    expect(got.map((s) => s.id)).toEqual([FR.id]);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/rest/v1/rpc/list_sessions?");
    expect(url).toContain("ride_kind=in.(fri)");
    expect(url).toContain("required_tag_id=not.is.null");
    expect(url).toContain("session_date=gte.2099-12-01");
    expect(JSON.parse(String(init.body))).toEqual({ p_id: "c1", p_token: "t1" });
  });
  it("gives a non-holder nothing, and a failed read reads as nothing", async () => {
    expect(await taggedRides({ id: "c1", token: "t1" }, db([SAT]) as unknown as typeof fetch, at)).toEqual([]);
    const down = vi.fn(async () => json({ message: "down" }, 500));
    expect(await taggedRides({ id: "c1", token: "t1" }, down as unknown as typeof fetch, at)).toEqual([]);
  });
  it("is added to the public copy, once, in date order, for that request alone", () => {
    const sat = toSession(SAT)!, fri = toSession(FR)!, stray = { ...fri, id: "2099-12-04-fr", date: "2099-12-04" };
    expect(withTagged({ prices: [], sessions: [sat] }, [])).toEqual({ prices: [], sessions: [sat] });
    expect(withTagged({ prices: [], sessions: [sat, stray] }, [fri])?.sessions.map((s) => s.id)).toEqual([FR.id, SAT.id]);
    expect(withTagged(null, [fri])?.sessions.map((s) => s.id)).toEqual([FR.id]);
  });
});

describe("the Friday Ride on Experiences", () => {
  it("is nowhere for a visitor not signed in, a member without the tag, or a holder who is not a member", async () => {
    for (const [account, member, holder] of [["", false, false], [ACCOUNT, true, false], [ACCOUNT, false, true], [ACCOUNT, false, false]] as const) {
      jar.account = account; jar.member = member; jar.holder = holder;
      const p = await experiences([SAT]);
      expect(friOf(p), `${account} ${member} ${holder}`).toBeUndefined();
      const all = JSON.stringify(p);
      expect(all).not.toContain("Friday Ride");
      expect(all).not.toContain(FR.id);
      expect(all).not.toContain("A Friday ride");
    }
  });
  it("is a date inside MicroMobility Experiences for a member who holds the tag: not featured, booked here, gathering then starting", async () => {
    jar.account = ACCOUNT; jar.member = true; jar.holder = true;
    const p = await experiences([SAT]);
    expect(p.featured).toEqual([]);
    const s = friOf(p)!;
    expect(s).toMatchObject({ kind: "fri", name: "Friday Ride", members: true, free: false, paid: true, left: null });
    expect(s.when).toEqual({ gather: true, a: "6 AM", b: "6:30 AM" });
    expect(s.here).toMatch(/\/experiences\?ev=community&session=2099-12-11-fr$/);
    expect(s.info.text).toBe("A Friday ride with the community from the Saturday Social Ride’s start point. We meet at 6 AM and ride at 6:30 AM. Pick your bike when you book and pay its standard ride fare at the desk; your own bike rides free, and a helmet comes with every bike.");
    expect(s.info).toMatchObject({ place: "Meeting point", map: MAP, distance: null, places: null });
  });
  it("is named in Arabic by its Arabic title, and in German from the dictionary", async () => {
    jar.account = ACCOUNT; jar.member = true; jar.holder = true;
    expect(friOf(await experiences([SAT], "ar"))?.name).toBe("جولة الجمعة");
    resetRides();
    vi.stubGlobal("fetch", db([SAT], [{ ...FR, title: null }]));
    const de = (findAll(await ExperiencesPage({ params: Promise.resolve({ locale: "de" }) }), ExperienceSteps)[0] as ReactElement<Props>).props;
    expect(friOf(de)?.name).toBe("Freitagsausfahrt");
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
  it("lists a holder's date to a member alone, at its own address, never featured or public", () => {
    expect(build([sat, fri], false).map((s) => s.kind)).toEqual(["saturday"]);
    const xs = build([sat, fri], true);
    const s = xs.find((x) => x.kind === "fri")!;
    expect(s).toMatchObject({ slug: "friday-ride", href: "/experiences/friday-ride/2099-12-11", bookHref: "/experiences/friday-ride/2099-12-11/book", featured: false, members: true, gather: "06:00", start: "06:30" });
    expect(xpPublic(s)).toBe(false);
  });
  it("has a kind page only for a member listed a date of it: never for anyone else, nor between dates", () => {
    const member = { member: true, petromin: false }, nobody = { member: false, petromin: false };
    const withDate = resolveXp(build([sat, fri], true), "friday-ride")!;
    expect(xpKindShown(withDate, member)).toBe(true);
    const noDate = resolveXp(build([sat], true), "friday-ride")!;
    expect(noDate.kind.kind).toBe("fri");
    expect(xpKindShown(noDate, member)).toBe(false);
    expect(xpKindShown(resolveXp(build([sat, fri], false), "friday-ride")!, nobody)).toBe(false);
    expect(xpSeenBy(xpKindFor("fri"), nobody)).toBe(false);
    // the Wednesday ride, a members' kind with a name of its own, keeps its page between dates
    expect(xpKindShown(resolveXp(build([sat], true), "wednesday-ride")!, member)).toBe(true);
  });
  it("is never in the sitemap", () => {
    const content = { "experiences.v2": true } as never;
    const yoga = toSession({ ...SAT, id: "2099-12-13-yg", ride_kind: "yoga", open_to_all: true })!;
    // even a Friday date open to all (never saved so) names no page: its kind is no public kind
    const open = { ...fri, members: false };
    expect(xpSitemapPaths(content, [sat, yoga, open], NOW)).toEqual(["/experiences/yoga"]);
  });
  it("says its About only to a member listed a date of it, and a helmet with every bike", () => {
    expect(xpFacts(null, "en").kinds.fri.about).toBe("");
    expect(xpFacts(null, "en", { member: true }).kinds.fri.about).toBe("");
    expect(xpFacts(null, "en", { member: false, fri: true }).kinds.fri.about).toBe("");
    expect(xpFacts(null, "en", { member: true, fri: true }).kinds.fri.about).toMatch(/^A Friday ride with the community/);
    expect(xpFacts(null, "en").kinds.fri.included).toEqual(["Helmet"]);
    expect(xpFacts(null, "ar").kinds.fri.included).toEqual(["خوذة"]);
  });
  it("leaves the members' lists as they were for the other kinds", () => {
    expect(farmForMembers([{ id: "a", kind: "fri" }, { id: "b", kind: "saturday" }], false).map((x) => x.id)).toEqual(["b"]);
  });
});
