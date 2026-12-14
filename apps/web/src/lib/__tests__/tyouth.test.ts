import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";
import ExperienceSteps from "@/components/experiences/ExperienceSteps";
import { EVENT_OF, infoWho, rentsBikes } from "../event-info";
import { FEATURED_KINDS, featuredOf, kindNames, loadRides, resetRides, rideKind, taggedRides, toSession, withTagged, withoutTagged, type RideSession } from "../rides";
import { resetSiteContent } from "../site";
import { BIKE_KINDS } from "../bike-kinds";
import { needsBike, waiverKind } from "../booking";
import { bookSessionOf } from "../booking-xp";
import { makeBooking, type BookInput } from "../booking-server";
import { countNoun, kindById, meetsAt } from "../tickets";
import { TYOUTH_TAG, isTyouth } from "../tyouth";
import { xpKindFor, xpSeenBy } from "../xp/kinds";
import { buildXpSessions, resolveXp, xpKindShown, xpPublic } from "../xp/session";
import { xpFacts } from "../xp/facts";
import { xpSitemapPaths } from "../xp/kind-sitemap";
import { TYOUTH_NAME, tyouthFree, tyouthName, tyouthWho } from "@/content/tyouth-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { xpSchema } from "@/content/pages/xp";
import { serverL } from "@/i18n/dicts";
import ExperiencesPage from "../../app/[locale]/experiences/page";

// The Triathlon Youth Session (the booking app, 2026-12-14; lib/tyouth.ts): a hidden session for the holders of the
// national team's tag (tag_tri_nt), member or not. The database gives a tag-gated row to its holders alone (list_sessions
// with the account's token; the table's RLS to staff alone), so the site lists one only from the account's own read and
// never from the public copy kept for everyone. Its bike step shows each type's JCC fare crossed out, free.

// cookies() holds the account's cookie a test sets, or none; list_sessions with the account's token gives the tyouth
// rows to a holder alone, as the database does.
const jar = vi.hoisted(() => ({ account: "", member: false, holder: false }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "mm_acct" && jar.account ? { name: n, value: jar.account } : undefined) }) }));

const MAP = "https://maps.app.goo.gl/2wA81n7CxXCaJaP38";
const TY = {
  id: "2099-12-13-ty", session_date: "2099-12-13", day: "Sunday", status: "open", event_kind: "community", ride_kind: "tyouth", title: "Triathlon Youth Session",
  title_ar: "جلسة الترايثلون للناشئين", open_to_all: true, paid_ride: false, needs_approval: false, hide_queue: true, price: 0, capacity: 20, spots: null,
  bike_slots: '{"_time":"05:15 - 06:30"}', location: null, meet_url: MAP, description: null, required_tag_id: TYOUTH_TAG,
};
const SAT = { id: "2099-12-12", session_date: "2099-12-12", day: "Saturday", status: "open", event_kind: "community", ride_kind: "saturday", title: null, open_to_all: false, paid_ride: false, needs_approval: true, capacity: 40, bike_slots: '{"_time":"05:45 - 06:15"}', location: null, meet_url: null };
const ACCOUNT = "c1~a1b2c3d4e5f6a7b8c9d0";
const PRICES = [{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }, { type: "Mountain", price: 57.5 }, { type: "Kids", price: 57.5 }];
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

/** The database as the site reads it: `pub` is what list_sessions gives with no account (or the table to the public key),
 *  and with the account's token the tyouth rows come back only while `jar.holder` is set. */
const db = (pub: unknown[], gated: unknown[] = [TY]) => vi.fn(async (url: string, init?: RequestInit) => {
  if (url.includes("/rpc/list_sessions")) {
    const body = JSON.parse(String(init?.body ?? "{}")) as { p_id?: string | null };
    if (body.p_id && url.includes("required_tag_id=not.is.null")) return json(jar.holder ? gated : []);
    if (body.p_id && url.includes(`id=eq.${TY.id}`)) return json(jar.holder ? [TY] : []);
    return json(pub);
  }
  if (url.includes("/rpc/community_member")) return json(!!jar.account && jar.member);
  if (url.includes("/rpc/my_bookings")) return json([]);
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
const tyOf = (p: Props) => p.events.flatMap((e) => e.sessions).find((s) => s.kind === "tyouth");

beforeEach(() => {
  resetRides(); resetSiteContent();
  jar.account = ""; jar.member = false; jar.holder = false;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the Triathlon Youth Session's kind", () => {
  it("is a free community bike ride of its own, open to its holders with no membership, never featured", () => {
    expect(rideKind({ ride_kind: "tyouth", event_kind: "community" })).toBe("tyouth");
    expect(rideKind({ ride_kind: "tyouth", event_kind: null })).toBe("jcc");
    const s = toSession(TY)!;
    expect(s).toMatchObject({ kind: "tyouth", members: false, free: true, gather: false, collect: null, approval: false, featured: false, times: ["05:15", "06:30"], noCarbon: true });
    expect(isTyouth(s)).toBe(true);
    expect(FEATURED_KINDS).not.toContain("tyouth");
    expect(featuredOf("tyouth", TY.bike_slots)).toBe(false);
    expect(BIKE_KINDS.has("tyouth")).toBe(true);
    expect(rentsBikes("tyouth")).toBe(true);
    expect(needsBike(s)).toBe(true);
    expect(waiverKind(s)).toBe("bike");
    expect(EVENT_OF.tyouth).toBe("community");
  });
  it("is told by its id's mark, meets at its own point and counts as a ride", () => {
    expect(kindById(TY.id)).toBe("tyouth");
    expect(meetsAt({ approval: false, kind: "tyouth" })).toBe(true);
    expect(countNoun("tyouth")).toBe("ride");
  });
  it("is named by the server's words alone, in every language the site has", () => {
    expect(kindNames({}).tyouth).toBe("");
    const schemas = JSON.stringify([experiencesSchema, xpSchema]);
    expect(schemas).not.toContain("Triathlon Youth");
    expect(TYOUTH_NAME).toBe("Triathlon Youth Session");
    expect(tyouthName(serverL("en"))).toBe("Triathlon Youth Session");
    expect(tyouthName(serverL("ar"))).toBe("جلسة الترايثلون للناشئين");
    expect(tyouthFree(serverL("ar"))).toBe("مجانًا · خصم 100%");
    for (const l of ["bn", "de", "es", "fr", "hi", "id", "ja", "ms", "ne", "pt", "ru", "tl", "ur", "zh"]) {
      expect(tyouthName(serverL(l)), l).toBeTruthy();
      expect(tyouthFree(serverL(l)), l).toContain("100");
    }
    expect(tyouthName(serverL("de"))).toBe("Triathlon-Jugendtraining");
    expect(infoWho(toSession(TY)!, { all: "Everyone", members: "Members", members18: "", petromin: "", vlap: "", tyouth: tyouthWho(serverL("en")) })).toBe("Triathlon KSA Federation National Team");
  });
});

describe("the public read", () => {
  it("never holds a Triathlon Youth Session, even one saved without its tag", async () => {
    const f = db([SAT, { ...TY, required_tag_id: null }]);
    const r = await loadRides(f as unknown as typeof fetch, Date.parse("2099-12-01T09:00:00Z"));
    expect(r?.sessions.map((s) => s.id)).toEqual([SAT.id]);
    expect(withoutTagged([{ kind: "tyouth" }, { kind: "fri" }])).toEqual([{ kind: "fri" }]);
  });
});

describe("the account's own read (taggedRides)", () => {
  const at = Date.parse("2099-12-01T09:00:00Z");
  it("is never made without an account", async () => {
    const f = db([SAT]);
    expect(await taggedRides(null, f as unknown as typeof fetch, at)).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
  it("asks list_sessions with the account's token for the gated dates ahead, and keeps only those", async () => {
    jar.holder = true;
    const f = db([SAT], [TY, SAT]);
    const got = await taggedRides({ id: "c1", token: "t1" }, f as unknown as typeof fetch, at);
    expect(got.map((s) => s.id)).toEqual([TY.id]);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/rest/v1/rpc/list_sessions?");
    expect(url).toContain("ride_kind=in.(tyouth)");
    expect(url).toContain("required_tag_id=not.is.null");
    expect(url).toContain("session_date=gte.2099-12-01");
    expect(JSON.parse(String(init.body))).toEqual({ p_id: "c1", p_token: "t1" });
  });
  it("gives a non-holder nothing, and a failed read reads as nothing", async () => {
    expect(await taggedRides({ id: "c1", token: "t1" }, db([SAT]) as unknown as typeof fetch, at)).toEqual([]);
    const down = vi.fn(async () => json({ message: "down" }, 500));
    expect(await taggedRides({ id: "c1", token: "t1" }, down as unknown as typeof fetch, at)).toEqual([]);
  });
  it("is added to the public copy, once, in date order", () => {
    const sat = toSession(SAT)!, ty = toSession(TY)!, stray = { ...ty, id: "2099-12-06-ty", date: "2099-12-06" };
    expect(withTagged({ prices: [], sessions: [sat] }, [])).toEqual({ prices: [], sessions: [sat] });
    expect(withTagged({ prices: [], sessions: [sat, stray] }, [ty])?.sessions.map((s) => s.id)).toEqual([SAT.id, TY.id]);
    expect(withTagged(null, [ty])?.sessions.map((s) => s.id)).toEqual([TY.id]);
  });
});

describe("the Triathlon Youth Session on Experiences", () => {
  it("is nowhere for a visitor not signed in, or signed in without the tag, member or not", async () => {
    for (const [account, member] of [["", false], [ACCOUNT, true], [ACCOUNT, false]] as const) {
      jar.account = account; jar.member = member; jar.holder = false;
      const p = await experiences([SAT]);
      expect(tyOf(p), `${account} ${member}`).toBeUndefined();
      const all = JSON.stringify(p);
      expect(all).not.toContain("Triathlon Youth");
      expect(all).not.toContain(TY.id);
      expect(all).not.toContain("national team");
    }
  });
  it("is a date inside MicroMobility Experiences for a holder, member or not: free, booked here, no members' gate", async () => {
    for (const member of [false, true]) {
      jar.account = ACCOUNT; jar.member = member; jar.holder = true;
      const p = await experiences([SAT]);
      expect(p.featured).toEqual([]);
      const s = tyOf(p)!;
      expect(s, String(member)).toMatchObject({ kind: "tyouth", name: "Triathlon Youth Session", members: false, free: true });
      expect(s.here).toMatch(/\/experiences\?ev=community&session=2099-12-13-ty$/);
      expect(s.info.text).toMatch(/^A training session for the national team's young triathletes\. We start at 5:15 AM\./);
      expect(s.info).toMatchObject({ who: "Triathlon KSA Federation National Team", place: "Meeting point", map: MAP });
    }
  });
  it("is named in Arabic by its Arabic title", async () => {
    jar.account = ACCOUNT; jar.holder = true;
    expect(tyOf(await experiences([SAT], "ar"))?.name).toBe("جلسة الترايثلون للناشئين");
  });
});

describe("booking the Triathlon Youth Session", () => {
  it("shows each type's fare crossed out with the 100% discount, and charges nothing", () => {
    const s = bookSessionOf(toSession(TY)!, { name: "Triathlon Youth Session", day: "Sun", time: "5:15 AM", struckFree: "Free · 100% discount" });
    expect(s).toMatchObject({ kind: "tyouth", free: true, members: false, community: true, struckFree: "Free · 100% discount" });
    // only this kind carries the words
    const sat = bookSessionOf(toSession(SAT)!, { name: "Saturday", day: "Sat", time: "", struckFree: "Free · 100% discount" });
    expect(sat.struckFree).toBeUndefined();
  });
  it("is closed to an account the database does not give the session to (no tag): nothing is booked", async () => {
    jar.holder = false;
    const f = db([SAT]);
    const input: BookInput = { sessionId: TY.id, riders: [{ name: "A", type: "Road", height: 150 }], waiver: true } as unknown as BookInput;
    const r = await makeBooking({ id: "c1", token: "t1", name: "A", profile: {} }, input, "2099-12-01", f as unknown as typeof fetch);
    expect(r).toEqual({ ok: false, error: "closed" });
    expect(f.mock.calls.some(([u]) => String(u).includes("customer_create_booking"))).toBe(false);
  });
});

describe("the Triathlon Youth Session in the rebuilt Experiences", () => {
  const NOW = "2099-12-01T09:00", NOW_MS = Date.parse("2099-12-01T06:00:00Z");
  const names = { ...kindNames({}), tyouth: "Triathlon Youth Session", saturday: "Saturday Social Ride" };
  const build = (sessions: RideSession[], member: boolean) => buildXpSessions({
    sessions, prices: PRICES, facts: {}, locale: "en", now: NOW, nowMs: NOW_MS, viewer: { member, petromin: false, vlap: false, held: new Map() }, window: null, satLink: false,
    names, enNames: names, venue: { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club" }, circuitMap: "https://maps.example/jcc",
  });
  const ty = toSession(TY)!, sat = toSession(SAT)!;
  it("lists a holder's date (from their own read) to them, member or not, at its own address, never featured or public", () => {
    for (const member of [false, true]) {
      const s = build([sat, ty], member).find((x) => x.kind === "tyouth")!;
      expect(s).toMatchObject({ slug: "triathlon-youth", href: "/experiences/triathlon-youth/2099-12-13", bookHref: "/experiences/triathlon-youth/2099-12-13/book", featured: false, members: false });
      expect(xpPublic(s)).toBe(false);
    }
    expect(xpKindFor("tyouth")).toMatchObject({ seen: "tag", public: false, here: true, nameKey: null, unit: "bike", riders: true });
  });
  it("has a kind page only while a date of it is listed: never for anyone else, nor between dates", () => {
    const nobody = { member: false, petromin: false };
    expect(xpKindShown(resolveXp(build([sat, ty], false), "triathlon-youth")!, nobody)).toBe(true);
    const noDate = resolveXp(build([sat], true), "triathlon-youth")!;
    expect(noDate.kind.kind).toBe("tyouth");
    expect(xpKindShown(noDate, { member: true, petromin: true })).toBe(false);
    expect(xpSeenBy(xpKindFor("tyouth"), nobody)).toBe(true); // the dates decide: its holders' own read alone holds one
  });
  it("is never in the sitemap", () => {
    const content = { "experiences.v2": true } as never;
    const yoga = toSession({ ...SAT, id: "2099-12-13-yg", ride_kind: "yoga", open_to_all: true })!;
    expect(xpSitemapPaths(content, [sat, yoga, ty], NOW)).toEqual(["/experiences/yoga"]);
  });
  it("says its About only to a visitor listed a date of it", () => {
    expect(xpFacts(null, "en").kinds.tyouth.about).toBe("");
    expect(xpFacts(null, "en", { member: true }).kinds.tyouth.about).toBe("");
    expect(xpFacts(null, "en", { tyouth: true }).kinds.tyouth.about).toMatch(/^A training session for the national team/);
  });
});

describe("own bike", () => {
  it("is never offered on the Triathlon Youth Session, still on other community rides", async () => {
    const { ownOffered } = await import("../booking");
    expect(ownOffered({ community: true, kind: "tyouth" })).toBe(false);
    expect(ownOffered({ community: true, kind: "wed" })).toBe(true);
  });
});
