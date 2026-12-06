import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import TicketCard from "@/components/booking/TicketCard";
import { T as TICKET } from "@/components/booking/tickets.text";
import { T as RECORD } from "@/components/account/RideRecord.text";
import { serverLocalize } from "@/i18n/dicts";
import { badgeList, recordRows, type BadgeData, type RecordSession } from "../ride-record";
import { pendingRaceRegs } from "../race-reg";
import { placeLink, raceRegAsked, ticketCue, ticketRow, ticketSession, type TicketRow } from "../tickets";
import { isTriRelay, isTriVisitor, triLegsOf, triLegsToggle, triNeeded, triRaceBody, triTeamBody, triTeamErr, triTeamOf, triTeamsOf, type TriTeam } from "../ktri";
import { POST } from "../../app/api/account/tri-team/route";
import type { RideKind } from "../rides";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

// KAUST Triathlon visitors and relay teams (the user, 2026-12-01: "add an option for people to book as visitors, add staff a
// way to join relay team members and let anyone participating in a relay join his team members"; rentals 20261201170000).
const KT = {
  id: "2099-12-04-kt", session_date: "2099-12-04", day: "Friday", status: "open", event_kind: "community", ride_kind: "ktri", title: null,
  open_to_all: false, paid_ride: false, needs_approval: false, hide_queue: true, price: null, capacity: 50, spots: 50, bike_slots: '{"_time":"06:00 - 11:00"}',
  location: "KAUST Urban Beach", meet_url: null, description: null,
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the legs and the team (lib/ktri.ts)", () => {
  it("reads legs in the race's order, once each, and a team's code as the database keeps it", () => {
    expect(triLegsOf("run,swim")).toEqual(["swim", "run"]);
    expect(triLegsOf(["bike", "bike", "fly"])).toEqual(["bike"]);
    expect(triLegsOf(null)).toEqual([]);
    expect(triTeamOf("KT-7QX4")).toBe("KT-7QX4");
    expect(triTeamOf("kt-7qx4")).toBeNull();
    expect([isTriVisitor("visitor"), isTriVisitor("oly"), isTriRelay("spr_team"), isTriRelay("spr")]).toEqual([true, false, true, false]);
  });
  it("ticks two legs at most and says what is still needed", () => {
    expect(triLegsToggle([], "run")).toEqual(["run"]);
    expect(triLegsToggle(["run"], "swim")).toEqual(["swim", "run"]);
    expect(triLegsToggle(["swim", "run"], "bike")).toBeNull();
    expect(triLegsToggle(["swim", "run"], "run")).toEqual(["swim"]);
    expect(triNeeded(["swim"], [{ legs: ["run"] }])).toEqual(["bike"]);
    expect(triNeeded("swim,bike", [{ legs: "run" }])).toEqual([]);
    expect(triNeeded([], [])).toEqual(["swim", "bike", "run"]);
  });
  it("reads the rider's teams with each teammate's first name and legs, nothing more", () => {
    const m = triTeamsOf([
      { entry_id: "q1abcdef", team: "KT-AB12", legs: "swim", mates: [{ first: "Omar Haddad", legs: "bike,run", phone: "+966500000000" }, { first: null, legs: "x" }] },
      { entry_id: "bad id!", team: "KT-AB12", legs: "swim", mates: [] },
      { entry_id: "q2abcdef", team: null, legs: "swim", mates: [] },
    ]);
    expect([...m.keys()]).toEqual(["q1abcdef"]);
    expect(m.get("q1abcdef")).toEqual({ team: "KT-AB12", legs: ["swim"], mates: [{ first: "Omar", legs: ["bike", "run"] }, { first: null, legs: [] }] });
  });
  it("reads a team body safely: the op, a join's code in capitals, one or two legs", () => {
    expect(triTeamBody({ entryId: "q1abcdef", op: "new", legs: ["run", "swim"] })).toEqual({ entryId: "q1abcdef", op: "new", code: null, legs: ["swim", "run"] });
    expect(triTeamBody({ entryId: "q1abcdef", op: "join", code: " kt-7qx4 ", legs: "bike" })).toEqual({ entryId: "q1abcdef", op: "join", code: "KT-7QX4", legs: ["bike"] });
    expect(triTeamBody({ entryId: "q1abcdef", op: "leave" })).toEqual({ entryId: "q1abcdef", op: "leave", code: null, legs: [] });
    expect(triTeamBody({ entryId: "q1abcdef", op: "new", legs: ["swim", "bike", "run"] })).toBeNull();
    expect(triTeamBody({ entryId: "q1abcdef", op: "new", legs: ["swim", "swim"] })).toBeNull();
    expect(triTeamBody({ entryId: "q1abcdef", op: "legs", legs: [] })).toBeNull();
    expect(triTeamBody({ entryId: "q1abcdef", op: "join", code: "KT 7Q!", legs: ["run"] })).toBeNull();
    expect(triTeamBody({ entryId: "q1abcdef", op: "split", legs: ["run"] })).toBeNull();
    expect(triTeamBody({ entryId: "bad id!", op: "leave" })).toBeNull();
    // a visitor's place is never turned into a race from the ticket
    expect(triRaceBody({ entryId: "q1abcdef", race: "visitor" })).toBeNull();
  });
  it("maps the database's refusals", () => {
    expect(["NO_TEAM", "TEAM_FULL", "LEG_TAKEN", "NOT_RELAY", "THROTTLED", "STALE_SESSION", "NOT_FOUND", "boom"].map(triTeamErr))
      .toEqual(["noTeam", "full", "legTaken", "notRelay", "busy", "signin", "gone", "generic"]);
  });
});

describe("a KAUST Triathlon visitor's place", () => {
  const kt = ticketSession(KT)!;
  const base = { id: "q1abcdef", session_id: kt.id, session_date: kt.date, session_day: "Friday", status: "waiting", queue_num: 7, price: 0, paid: false, type_preference: "Own", name: "Sara Haddad", race_reg: null };
  const card = (rows: TicketRow[], ar = false, ktTeams: Map<string, TriTeam> | null = null) => renderToStaticMarkup(createElement(TicketCard, {
    locale: ar ? "ar" : "en", today: "2099-11-25", rows, session: kt, name: "KAUST Triathlon", cue: ticketCue(rows, kt, null), t: ar ? TICKET.ar : TICKET.en,
    gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: placeLink(kt, "https://dir.example.test/jcc") },
    now: Date.parse("2099-11-25T09:00:00Z"), ktTeams, typePrices: { Own: 0 },
  })).replace(/^(<link [^>]*>)+/, "");

  it("reads as a visitor, with no race, and is never asked whether the race was entered", () => {
    const r = ticketRow({ ...base, tri_race: "visitor" })!;
    expect(r.triVisitor).toBe(true);
    expect(r.triRace).toBeNull();
    expect(raceRegAsked(r, kt, "2099-11-25")).toBe(false);
    expect(ticketRow({ ...base, tri_race: "oly" })!.triVisitor).toBeUndefined();
    const row = { id: "q1abcdef", session_id: kt.id, session_date: kt.date, status: "waiting", customer_id: "c1", race_reg: null, tri_race: "visitor" };
    const kinds = new Map([[kt.id, { kind: "ktri" as const }]]);
    expect(pendingRaceRegs([row], kinds, "2099-11-25", "c1")).toEqual([]);
    expect(pendingRaceRegs([{ ...row, tri_race: "spr" }], kinds, "2099-11-25", "c1").map((x) => x.entryId)).toEqual(["q1abcdef"]);
  });
  it("shows Report, Coming as and the gate pass: no race picker, no bike, no race question", () => {
    const html = card([ticketRow({ ...base, tri_race: "visitor" })!]);
    expect(html).toContain('<span class="tk-kt-k">Report</span>');
    expect(html).toContain('<span class="tk-kt-k">Coming as</span><span class="tk-kt-v">Coming to watch and cheer</span>');
    expect(html).toContain('<span class="tk-kt-k">Gate pass</span>');
    expect(html).not.toContain("Pick your race");
    expect(html).not.toContain("tk-kt-opt");
    expect(html).not.toContain("tk-kt-chg");
    expect(html).not.toContain("Your bike");
    expect(html).not.toContain("Own bike");
    expect(html).not.toContain("tk-rr");
    expect(html).not.toContain("tk-kt-team");
    expect(card([ticketRow({ ...base, tri_race: "visitor" })!], true)).toContain("حضور للمشاهدة والتشجيع");
  });
});

describe("a KAUST Triathlon relay racer's team on the ticket", () => {
  const kt = ticketSession(KT)!;
  const base = { id: "q1abcdef", session_id: kt.id, session_date: kt.date, session_day: "Friday", status: "waiting", queue_num: 7, price: 0, paid: false, type_preference: "None", name: "Sara Haddad", race_reg: "yes", tri_race: "oly_team" };
  const card = (rows: TicketRow[], ktTeams: Map<string, TriTeam> | null = null) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: "2099-11-25", rows, session: kt, name: "KAUST Triathlon", cue: ticketCue(rows, kt, null), t: TICKET.en,
    gather: "Gathering", start: "Start", typeName: (x: string) => x,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null },
    now: Date.parse("2099-11-25T09:00:00Z"), ktTeams,
  })).replace(/^(<link [^>]*>)+/, "");

  it("reads the team's code and the rider's legs", () => {
    const r = ticketRow({ ...base, tri_team: "KT-AB12", tri_legs: "bike,swim" })!;
    expect([r.triTeam, r.triLegs]).toEqual(["KT-AB12", ["swim", "bike"]]);
    expect(ticketRow(base)!.triTeam).toBeUndefined(); // a read without the columns
  });
  it("shows the code with Copy, the rider and each teammate by first name with their legs, and what is still needed", () => {
    const rows = [ticketRow({ ...base, tri_team: "KT-AB12", tri_legs: "swim" })!];
    const html = card(rows, new Map([["q1abcdef", { team: "KT-AB12", legs: ["swim"] as const, mates: [{ first: "Omar", legs: ["bike"] as const }] } as unknown as TriTeam]]));
    expect(html).toContain('<b class="tk-kt-code" dir="ltr">KT-AB12</b>');
    expect(html).toContain(">Copy code<");
    expect(html).toContain("Share this code with your teammates.");
    expect(html).toContain("<li><span>You</span><span>Swim</span></li>");
    expect(html).toContain("<li><span>Omar</span><span>Bike</span></li>");
    expect(html).toContain("Still needed: Run");
    expect(html).toContain(">Change legs<");
    expect(html).toContain(">Leave team<");
    // a team not read with the page: its own code and legs, no teammates yet
    expect(card(rows)).toContain("Still needed: Bike · Run");
    // every leg covered
    const full = card(rows, new Map([["q1abcdef", { team: "KT-AB12", legs: ["swim"], mates: [{ first: "Omar", legs: ["bike", "run"] }] }]]));
    expect(full).toContain("Every leg is covered.");
  });
  it("asks a racer with no team to start or join one, with the legs", () => {
    const html = card([ticketRow({ ...base, tri_team: null, tri_legs: null })!]);
    expect(html).toContain("You are not in a relay team yet.");
    expect(html).toContain(">Start a new team<");
    expect(html).toContain(">Join a team<");
    expect(html.match(/class="tk-kt-leg[ "]/g)).toHaveLength(3);
    expect(html).toContain(">Save team<");
  });
  it("has no team box on a race that is not a relay, and shows the team without changes once done", () => {
    expect(card([ticketRow({ ...base, tri_race: "oly" })!])).not.toContain("tk-kt-team");
    const done = card([ticketRow({ ...base, status: "done", tri_team: "KT-AB12", tri_legs: "run" })!]);
    expect(done).toContain("KT-AB12");
    expect(done).not.toContain(">Leave team<");
    expect(done).not.toContain(">Copy code<");
    expect(card([ticketRow({ ...base, status: "done" })!])).not.toContain("tk-kt-team");
  });
});

describe("api/account/tri-team", () => {
  const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
  const HEADERS = { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${TOKEN}`, "content-type": "application/json" };
  const post = (body: unknown, headers: Record<string, string> = HEADERS) =>
    POST(new Request("https://micromobility.sa/api/account/tri-team", { method: "POST", headers, body: JSON.stringify(body) }));
  it("joins through customer_tri_team with the cookie's id and token, then reads the teammates' first names", async () => {
    const f = vi.fn(async (url: string) => url.endsWith("/customer_tri_team")
      ? json({ team: "KT-AB12", legs: "run", race: "spr_team" })
      : json([{ entry_id: "q1abcdef", team: "KT-AB12", legs: "run", mates: [{ first: "Omar", legs: "swim,bike" }] }]));
    vi.stubGlobal("fetch", f);
    const res = await post({ entryId: "q1abcdef", op: "join", code: "kt-ab12", legs: ["run"] });
    expect([res.status, await res.json()]).toEqual([200, { ok: true, team: "KT-AB12", legs: ["run"], race: "spr_team", mates: [{ first: "Omar", legs: ["swim", "bike"] }] }]);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://example.supabase.co/rest/v1/rpc/customer_tri_team");
    expect(JSON.parse(String(init.body))).toEqual({ p_id: "c1", p_token: TOKEN, p_entry_id: "q1abcdef", p_op: "join", p_code: "KT-AB12", p_legs: "run" });
    expect((f.mock.calls[1] as unknown as [string])[0]).toBe("https://example.supabase.co/rest/v1/rpc/customer_tri_teams");
  });
  it("leaves with no legs and reads nobody", async () => {
    const f = vi.fn(async () => json({ team: null, legs: null, race: "oly_team" }));
    vi.stubGlobal("fetch", f);
    const res = await post({ entryId: "q1abcdef", op: "leave" });
    expect([res.status, await res.json()]).toEqual([200, { ok: true, team: null, legs: [], race: "oly_team", mates: [] }]);
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toMatchObject({ p_op: "leave", p_code: null, p_legs: null });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("says the database's refusal, and refuses a body it cannot read, another site and a signed-out visitor", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ message: "LEG_TAKEN", code: "P0001" }, 400)));
    const res = await post({ entryId: "q1abcdef", op: "legs", legs: ["swim"] });
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: "legTaken" }]);
    expect((await post({ entryId: "q1abcdef", op: "new", legs: ["swim", "bike", "run"] })).status).toBe(400);
    expect((await post({ entryId: "q1abcdef", op: "leave" }, { ...HEADERS, origin: "https://evil.example" })).status).toBe(403);
    expect((await post({ entryId: "q1abcdef", op: "leave" }, { origin: HEADERS.origin, "content-type": "application/json" })).status).toBe(401);
  });
});

describe("the KAUST Triathlon Visitor badge, earned", () => {
  const empty: BadgeData = { catalog: [], weeks: null, seasons: [], mine: [] };
  const ses = new Map<string, RecordSession>([[KT.id, { kind: "ktri" as RideKind, freeRide: false, approval: false }]]);
  const row = (o: Record<string, unknown>) => ({ id: "q1abcdef", session_id: KT.id, session_date: KT.session_date, paid: false, queue_num: 1, type_preference: "Own", ...o });
  const has = (rows: Record<string, unknown>[], s = ses, mine: BadgeData["mine"] = []) =>
    badgeList(recordRows(rows), s, { ...empty, mine }, "2099-12-10", null).find((x) => x.slug === "kaust_triathlon_visitor") ?? null;
  it("comes with a visitor's check-in (on site or checked out), by the session's kind or its id", () => {
    for (const status of ["active", "done"]) expect(has([row({ status, tri_race: "visitor" })]), status).toMatchObject({ on: true });
    expect(has([row({ status: "done", tri_race: "visitor" })], new Map())).toMatchObject({ on: true }); // a session that did not load: by its -kt
  });
  it("is not earned by a visitor still waiting, by a racer, or on another kind; staff's gift is kept", () => {
    expect(has([row({ status: "waiting", tri_race: "visitor" })])).toBeNull();
    expect(has([row({ status: "done", tri_race: "oly" })])).toBeNull();
    expect(has([row({ session_id: "2099-12-04-fh", status: "done", tri_race: "visitor" })], new Map())).toBeNull();
    expect(has([], ses, [{ slug: "kaust_triathlon_visitor", at: "2099-12-04T10:00:00Z" }] as BadgeData["mine"])).toMatchObject({ on: true, given: expect.anything() });
  });
  it("says how it is earned in the booking app's words", () => {
    expect(RECORD.en.names.kaust_triathlon_visitor[2]).toBe("For coming to cheer at the KAUST Triathlon with the MicroMobility community. Earned when our team checks you in as a visitor, or given by our team.");
    expect(RECORD.ar.names.kaust_triathlon_visitor[2]).toContain("تُكتسب عندما يسجّل فريقنا حضورك كزائر");
    expect(serverLocalize(RECORD, "fr").names.kaust_triathlon_visitor[2]).toContain("comme visiteur");
  });
});
