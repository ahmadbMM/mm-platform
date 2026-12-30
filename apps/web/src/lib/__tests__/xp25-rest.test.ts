import { afterEach, describe, expect, it, vi } from "vitest";
import { ARRIVE_WORDS } from "@/components/account/ArriveHelp.words";
import { T100_BIKE_WORDS } from "@/content/t100-bike.words";
import { xpAnswers } from "@/content/xp-answers";
import { LOCALE_CODES } from "@/i18n/locales";
import { GET as helpGET, POST as helpPOST } from "../../app/api/account/help/route";
import { POST as bikePOST } from "../../app/api/account/t100-bike/route";
import { GET as circuitGET } from "../../app/api/circuit-open/route";
import { applicationHref } from "../application";
import { helpAsk, helpShown, readHelp } from "../arrive-help";
import { badgeStrip } from "../badge-strip";
import { careWaHref } from "../care";
import { fromWord, keepAsked, openedIn } from "../funnel";
import { medalNote, raceSeen, readRaceNews, viaOf, withVia } from "../race-news";
import type { RideData, RideSession } from "../rides";
import { t100Bike, t100BikeAsk, t100BikeOpen, t100BikePrice, t100BikesOut, t100Cycles, t100Next, t100Train } from "../t100";
import { ticketTypeShown } from "../tickets";
import { circuitOpenIn } from "../xp/circuit-open";

// The last enhancements of Experiences (the owner, 2026-12-25): what each card decides, with no database.
const SITE = "https://micromobility.sa", TOK = "a1b2c3d4e5f6a7b8c9d0", COOKIE = `mm_acct=c1~${TOK}`;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const post = (path: string, body: unknown, o: { origin?: string; cookie?: string } = {}) =>
  new Request(`${SITE}${path}`, { method: "POST", headers: { origin: o.origin ?? SITE, "content-type": "application/json", ...(o.cookie === "" ? {} : { cookie: o.cookie ?? COOKIE }) }, body: JSON.stringify(body) });
/** The database's answers by function; the calls made of the functions named. */
function db(answers: Record<string, unknown>) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "k");
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (u: string, init?: RequestInit) => {
    const fn = /rpc\/([a-z0-9_]+)/.exec(String(u))?.[1] ?? "";
    if (fn in answers) { calls.push({ fn, args: JSON.parse(String(init?.body)) }); return json(answers[fn]); }
    return json({ code: "PGRST202", message: `Could not find the function public.${fn}` }, 404);
  }));
  return calls;
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("help when I arrive (card 64)", () => {
  it("is read only from a whole answer, and lists what is offered or already held", () => {
    expect(readHelp({ ok: true, kinds: ["walk", "odd"], on: ["bike"] })).toEqual({ kinds: ["walk"], on: ["bike"] });
    for (const bad of [null, [], { ok: false }, { ok: true, kinds: [] }, { kinds: [], on: [] }]) expect(readHelp(bad)).toBeNull();
    expect(helpShown({ kinds: ["with"], on: ["bike"] })).toEqual(["bike", "with"]);
  });
  it("asks nothing of the database without the yes, but clears without one", () => {
    expect(helpAsk({ kinds: ["walk"] })).toBeNull();
    expect(helpAsk({ kinds: ["walk"], yes: "true" })).toBeNull();
    expect(helpAsk({ kinds: ["other"], yes: true })).toBeNull();
    expect(helpAsk({ kinds: ["walk", "walk"], yes: true })).toEqual({ kinds: ["walk"], yes: true });
    expect(helpAsk({ kinds: [], yes: true })).toEqual({ kinds: [], yes: false });
  });
  it("saves for this site's signed-in rider alone, says no success the database did not give, and logs nothing", async () => {
    const said = [vi.spyOn(console, "log"), vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
    const calls = db({ customer_help_set: { ok: true, kinds: ["walk"] } });
    expect((await helpPOST(post("/api/account/help", { kinds: ["walk"], yes: true }, { origin: "https://else.test" }))).status).toBe(403);
    expect((await helpPOST(post("/api/account/help", { kinds: ["walk"], yes: true }, { cookie: "" }))).status).toBe(401);
    expect((await helpPOST(post("/api/account/help", { kinds: ["walk"] }))).status).toBe(400);
    expect(calls).toEqual([]);
    const r = await helpPOST(post("/api/account/help", { kinds: ["walk"], yes: true }));
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(await r.json()).toEqual({ ok: true, kinds: ["walk"] });
    expect(calls).toEqual([{ fn: "customer_help_set", args: { p_id: "c1", p_token: TOK, p_kinds: ["walk"], p_yes: true } }]);
    db({ customer_help_set: { ok: false, error: "gone" } });
    expect(await (await helpPOST(post("/api/account/help", { kinds: ["walk"], yes: true }))).json()).toEqual({ ok: false, error: "gone" });
    db({});
    expect(await (await helpPOST(post("/api/account/help", { kinds: ["walk"], yes: true }))).json()).toEqual({ ok: false, error: "generic" });
    for (const s of said) expect(s).not.toHaveBeenCalled();
  });
  it("offers nothing on a database without it", async () => {
    db({});
    expect(await (await helpGET(new Request(`${SITE}/api/account/help`, { headers: { cookie: COOKIE } }))).json()).toEqual({ signedIn: true, help: null });
    expect(await (await helpGET(new Request(`${SITE}/api/account/help`))).json()).toEqual({ signedIn: false });
  });
});

describe("the T100 bike and card (card 61)", () => {
  const row = { type: "Any", status: "waiting", bikeId: null, t1Race: "sprint", triLegs: [] as string[] };
  it("is chosen on the ticket only while the prices are out, for a race with a bike leg and no bike handed over", () => {
    expect(t100BikeOpen(row, true)).toBe(true);
    for (const [r, out] of [[row, false], [{ ...row, status: "active" }, true], [{ ...row, bikeId: "B1" }, true], [{ ...row, type: "None" }, true], [{ ...row, t1Race: "run5k" }, true],
      [{ ...row, t1Race: "t100_relay", triLegs: ["swim"] }, true]] as const) expect(t100BikeOpen(r, out)).toBe(false);
    expect(t100Cycles("t100_relay", [])).toBe(true);
    expect([t100Bike("Any"), t100Bike("Road"), t100Bike("Own"), t100Bike("None"), t100Bike("")]).toEqual(["any", "rent", "own", null, null]);
    expect(ticketTypeShown("t100r", "Any")).toBe(false);
  });
  it("says the race's own price, else the usual fare, and only an explicit true is out", () => {
    const c = { "t100.prices": { Road: 210, Hybrid: "", Kids: 0 } };
    expect([t100BikePrice(c, "Road", { Road: 75 }), t100BikePrice(c, "Hybrid", { Hybrid: 60 }), t100BikePrice(c, "Kids", {}), t100BikePrice(null, "Mountain", {})]).toEqual([210, 60, 0, null]);
    expect([t100BikesOut({ "t100.bikes": true }), t100BikesOut({ "t100.bikes": "true" }), t100BikesOut(null)]).toEqual([true, false, false]);
  });
  it("sends the type, the height and the size of the owner's chart, and nothing the database would refuse outright", async () => {
    expect(t100BikeAsk({ entryId: "e1", type: "Road", height: 90 })).toBeNull();
    expect(t100BikeAsk({ entryId: "e1", type: "Any", height: 170 })).toBeNull();
    expect(t100BikeAsk({ entryId: "e1", type: "Own", height: 170 })).toEqual({ entryId: "e1", type: "Own", height: null });
    const calls = db({ customer_t100_bike: { ok: true } });
    expect(await (await bikePOST(post("/api/account/t100-bike", { entryId: "e1", type: "Hybrid", height: 168 }))).json()).toEqual({ ok: true });
    expect(calls[0].args).toMatchObject({ p_id: "c1", p_entry_id: "e1", p_type: "Hybrid", p_height: 168 });
    expect(calls[0].args.p_size).toBeTruthy();
    for (const [e, said] of [["late", "late"], ["early", "early"], ["full", "full"], ["gone", "changed"], ["denied", "signin"], ["odd", "generic"]]) {
      db({ customer_t100_bike: { ok: false, error: e } });
      expect(await (await bikePOST(post("/api/account/t100-bike", { entryId: "e1", type: "Own" }))).json()).toEqual({ ok: false, error: said });
    }
    db({});
    expect(await (await bikePOST(post("/api/account/t100-bike", { entryId: "e1", type: "Own" }))).json()).toEqual({ ok: false, error: "absent" });
  });
  it("names the next date the rider may take: never a women's pool to an account with no gender on file", () => {
    const s = (o: object) => ({ kind: "swim", date: "2027-01-10", bookable: true, status: "open", members: false, ...o });
    const women = s({ gender: "female" }), night = s({ kind: "jcc", date: "2027-01-12", gender: undefined });
    const kinds = t100Train({ "t100.train": ["swim", "jcc", 3] });
    expect(t100Next([women, night], kinds, { member: false, gender: null })).toBe(night);
    expect(t100Next([women, night], kinds, { member: false, gender: "female" })).toBe(women);
    for (const o of [{ held: "booked" }, { bookable: false }, { status: "waitlist" }, { members: true }, { date: "2027-04-24" }, { kind: "yoga" }, { byCode: true as const }]) expect(t100Next([s(o)], kinds, { member: false, gender: null })).toBeNull();
    expect(t100Train(null)).toEqual(["swim", "jcc", "saturday"]);
  });
  it("no longer says the prices come later once they are out", () => {
    expect(xpAnswers("t100r", "en", {})?.faq[1].a).toContain("announced later");
    expect(xpAnswers("t100r", "en", { bikesOut: true })?.faq[1].a).toBe(T100_BIKE_WORDS.en.rentOut);
  });
});

describe("after a race (card 53)", () => {
  const post = { id: 7, event: "Race", event_ar: "", title: "Results", title_ar: "", date: "2026-12-20", published_at: "2026-12-21T00:00:00Z" };
  it("reads what to show, and only a whole answer", () => {
    expect(readRaceNews({ ok: true, dot: true, race: null })).toEqual({ race: null, dot: true });
    expect(readRaceNews({ ok: true, race: { why: "post", post, rids: [7, 7, -1, "x"] } })?.race?.rids).toEqual([7]);
    expect(readRaceNews({ ok: true, race: { why: "medal", post } })?.race).toBeNull();
    for (const bad of [null, [], { error: "denied" }]) expect(readRaceNews(bad)).toBeNull();
  });
  it("remembers what was shown, and nothing else a page sends", () => {
    expect(raceSeen({ seen: { rids: [7], links: [], medals: ["t100", "NOT ONE"], tab: "yes" } })).toEqual({ p_rids: [7], p_links: [], p_medals: ["t100"], p_tab: false });
    expect(raceSeen({ seen: {} })).toBeNull();
    expect(medalNote({ slug: "t100", at: "", given: false }, "w")).toEqual(["mm_bdg_t100_w", "1"]);
    expect([viaOf("pop"), viaOf("elsewhere"), withVia("/results?p=7", "dot"), withVia("/results", "link")]).toEqual(["pop", "link", "/results?p=7&via=dot", "/results"]);
  });
});

describe("the application, the message, the strip and the circuit button", () => {
  it("an application that waits is opened at its own page, else the form; none leaves Apply", () => {
    const t = "a".repeat(48);
    expect(applicationHref({ pending: true, track: t })).toBe(`/community/registration?track=${t}`);
    expect(applicationHref({ pending: true, track: "x" })).toBe("/community/registration");
    for (const none of [null, {}, { pending: "true" }, { pending: false, track: t }]) expect(applicationHref(none)).toBeNull();
  });
  it("Tell us on WhatsApp carries plain lines", () => {
    const u = new URL(careWaHref(["Hello", "<b>MM-1</b>", ""]));
    expect(u.host).toBe("wa.me");
    expect(u.searchParams.get("text")).toBe("Hello\nMM-1");
  });
  it("the strip shows three badges at most, the newest given first, and none to a rider with none", () => {
    const b = (slug: string, at?: string) => ({ slug, on: true, icon: "x", color: "y", given: at ? { at } : undefined }) as never;
    const all = [b("a", "2026-01-01"), b("b", "2026-03-01"), b("c"), b("d", "2026-02-01"), { slug: "e", on: false } as never];
    const got = badgeStrip(all, [], new Map() as never, {} as never, "2026-12-25", null as never, new Map(), () => all);
    expect(got?.items.map((x) => x.slug)).toEqual(["b", "d", "a"]);
    expect([got?.n, got?.of]).toEqual([4, 5]);
    expect(badgeStrip([], [], new Map() as never, {} as never, "2026-12-25", null as never)).toBeNull();
  });
  it("Book a circuit night only while one has places for anyone", () => {
    const now = new Date("2026-12-25T10:00:00Z");
    const night = (o: object) => ({ sessions: [{ id: "s", kind: "jcc", date: "2026-12-27", times: ["20:00", "22:00"], full: false, fbk: false, few: false, left: 8, approval: false, members: false, ...o } as unknown as RideSession], prices: [] }) as unknown as RideData;
    expect(circuitOpenIn(night({}), null, now)).toBe(true);
    for (const o of [{ full: true }, { fbk: true }, { gender: "female" }, { kind: "yoga" }, { left: 0 }]) expect(circuitOpenIn(night(o), null, now)).toBe(false);
    expect(circuitOpenIn(null, null, now)).toBe(false);
  });
  it("is asked by the community form as it opens, not said by a page kept for hours; a database out of reach says no", async () => {
    db({});
    const r = await circuitGET();
    expect([r.status, r.headers.get("cache-control"), await r.json()]).toEqual([200, "public, max-age=30", { open: false }]);
  });
});

describe("the nameless counts (card 43)", () => {
  it("a link carries one word, never a phone number, and it is kept on the way", () => {
    expect([fromWord("Poster1"), fromWord("966500000001"), fromWord("a b"), fromWord(["x"]), fromWord("x".repeat(17))]).toEqual(["poster1", "", "", "", ""]);
    expect(keepAsked("/experiences", "ar", "ig")).toBe("/experiences?lang=ar&from=ig");
    expect(keepAsked("/experiences", null, "0500000001")).toBe("/experiences");
  });
  it("says where the page is open in one word", () => {
    expect(openedIn("Mozilla/5.0 (iPhone) Instagram 300")).toBe("instagram");
    expect(openedIn("Mozilla/5.0 (iPhone; CPU iPhone OS 17_2) AppleWebKit/605 Version/17 Mobile Safari/604")).toBe("web");
    expect(openedIn("Mozilla/5.0 (iPhone; CPU iPhone OS 17_2) AppleWebKit/605 Mobile/15E")).toBe("app");
  });
});

it("every new word is there in all the site's languages, with no emoji and its {0}", () => {
  for (const l of LOCALE_CODES) {
    const a = ARRIVE_WORDS[l], b = T100_BIKE_WORDS[l];
    for (const [k, v] of [...Object.entries(a), ...Object.entries(b)]) { expect(v, `${l} ${k}`).toBeTruthy(); expect(v, `${l} ${k}`).not.toMatch(/\p{Extended_Pictographic}/u); }
    expect(a.only, l).toContain("{0}");
  }
});
