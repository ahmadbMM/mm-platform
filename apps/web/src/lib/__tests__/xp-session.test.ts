import { describe, expect, it, vi } from "vitest";
import { createElement, isValidElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import Price, { priceTemplate } from "@/components/xp/Price";
import SessionRow from "@/components/xp/SessionRow";
import StatusWord, { statusText } from "@/components/xp/StatusWord";
import { XP_WORDS, xpWords } from "@/components/xp/xp.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { toSession, type RideKind, type RidePrice, type RideSession } from "../rides";
import type { TicketRow } from "../tickets";
import { XP_SLUGS } from "../xp/kinds";
import { xpCancelledLd, xpEventLd } from "../xp/kind-meta";
import { buildXpSessions, resolveXp, xpCalledOff, xpDateOf, xpDateSlugs, xpDayLabel, xpDays, xpFill, xpKindShown, xpNext, xpOffListed, xpOldAddress, xpPrice, xpPublic, xpStatus, xpTime, xpTimes,
  xpWithOff, type XpBuildInput, type XpHeld, type XpSession, type XpStatus } from "../xp/session";
import XpBookPage from "../../app/[locale]/experiences/[kind]/[date]/book/page";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// What the booking steps' page reads for a request: the sessions a test gives it.
const read = vi.hoisted(() => ({ xp: null as unknown, rides: null as unknown }));
vi.mock("@/lib/xp/load", () => ({ loadXp: async () => read.xp }));
vi.mock("@/lib/rides-viewer", () => ({ ridesForViewer: async () => read.rides }));

// The one session record of the rebuilt Experiences (lib/xp/session.ts, the owner's pick XF20) and the pieces that draw
// it (components/xp): who sees a date, its address, its times, its status as a word, its price and unit.

const NOW = "2026-12-01T12:00", NOW_MS = Date.parse("2026-12-01T09:00:00Z"); // noon in Riyadh
const PRICES: RidePrice[] = [{ type: "Road", price: 75 }, { type: "Hybrid", price: 57.5 }, { type: "Mountain", price: 57.5 }, { type: "Kids", price: 57.5 }, { type: "Any", price: 57.5 }, { type: "Road Carbon", price: 250 }];
const NAMES = Object.fromEntries((["jcc", "saturday", "swim", "workshop", "petromin", "snd96", "event", "runher", "vlap", "defe5k", "arena", "blood", "yoga", "farm", "ktri", "paint", "wed"] as RideKind[])
  .map((k) => [k, `name:${k}`])) as Record<RideKind, string>;

type RowIn = { id: string; date: string; kind?: string | null; community?: boolean; time?: string; status?: string; slots?: Record<string, unknown> } & Record<string, unknown>;
/** A sessions row as the database gives one, then as the site reads it (lib/rides.ts toSession). */
function sess({ id, date, kind = null, community = kind !== null && kind !== "snd96", time = "21:00 - 23:00", status = "open", slots = {}, ...more }: RowIn, patch: Partial<RideSession> = {}): RideSession {
  const s = toSession({
    id, session_date: date, status, title: null, ride_kind: kind, event_kind: community ? "community" : "regular", bike_slots: JSON.stringify({ _time: time, ...slots }),
    open_to_all: true, paid_ride: !community, capacity: 40, needs_approval: false, location: null, meet_url: null, cancelled_at: null, draft: false, opens_at: null, ...more,
  }, false, true);
  if (!s) throw new Error(`no session for ${id}`);
  return { ...s, ...patch };
}
const input = (sessions: RideSession[], o: Partial<XpBuildInput> = {}): XpBuildInput => ({
  sessions, prices: PRICES, facts: {}, locale: "en", now: NOW, nowMs: NOW_MS, viewer: { member: false, petromin: false, vlap: false, held: new Map() }, window: null, satLink: false,
  names: NAMES, enNames: NAMES, venue: { meetingPoint: "Meeting point", venueCircuit: "Jeddah Corniche Circuit", venueJyc: "Jeddah Yacht Club", venueGymnation: "Gymnation, Tahlia Street" }, circuitMap: "https://maps.example/jcc",
  ...o,
});
const MEMBER = { member: true, petromin: false, vlap: false, held: new Map<string, TicketRow[]>() };
const one = (s: RideSession, o: Partial<XpBuildInput> = {}): XpSession => {
  const out = buildXpSessions(input([s], o));
  if (out.length !== 1) throw new Error(`expected one session, got ${out.length}`);
  return out[0];
};
const held = (id: string, status: TicketRow["status"], more: Partial<TicketRow> = {}) => new Map([[id, [{ status, approval: null, partner: null, sessionId: id, ...more } as TicketRow]]]);

describe("a session's address", () => {
  it("is its kind's slug and its day, with -2 and -3 for the kind's later sessions that day, in the order of their start", () => {
    const rows = [
      sess({ id: "2026-12-05-yg-2", date: "2026-12-05", kind: "yoga", time: "18:00 - 19:30" }),
      sess({ id: "2026-12-05-yg", date: "2026-12-05", kind: "yoga", time: "08:00 - 09:30" }),
      sess({ id: "2026-12-05-yg-3", date: "2026-12-05", kind: "yoga", time: "20:00 - 21:30" }),
      sess({ id: "2026-12-05-sw", date: "2026-12-05", kind: "swim", time: "07:00 - 08:00" }),
      sess({ id: "2026-12-06", date: "2026-12-06" }),
    ];
    const slugs = xpDateSlugs(rows);
    expect(slugs.get("2026-12-05-yg")).toBe("2026-12-05");
    expect(slugs.get("2026-12-05-yg-2")).toBe("2026-12-05-2");
    expect(slugs.get("2026-12-05-yg-3")).toBe("2026-12-05-3");
    expect(slugs.get("2026-12-05-sw")).toBe("2026-12-05"); // another kind's day starts over
    const xs = buildXpSessions(input(rows));
    expect(xs.map((s) => s.href)).toEqual(["/experiences/pool/2026-12-05", "/experiences/yoga/2026-12-05", "/experiences/yoga/2026-12-05-2", "/experiences/yoga/2026-12-05-3", "/experiences/open-sports-day/2026-12-06"]);
    for (const s of xs) {
      expect(s.bookHref).toBe(`${s.href}/book`);
      expect(XP_SLUGS).toContain(s.slug);
      expect(s.dateSlug.startsWith(s.date)).toBe(true);
    }
    // two sessions with one start time: by their id, so the order never flips between two reads
    const tie = xpDateSlugs([{ id: "b", kind: "yoga", date: "2026-12-07", times: ["08:00", "09:00"] }, { id: "a", kind: "yoga", date: "2026-12-07", times: ["08:00", "09:00"] }]);
    expect([tie.get("a"), tie.get("b")]).toEqual(["2026-12-07", "2026-12-07-2"]);
  });
  it("is numbered over every session read, so it is the same for a member and for anyone else", () => {
    const rows = [sess({ id: "p1", date: "2026-12-05", kind: "paint", time: "10:00 - 12:00", open_to_all: false }), sess({ id: "p2", date: "2026-12-05", kind: "paint", time: "15:00 - 18:00", open_to_all: false }), sess({ id: "y", date: "2026-12-05", kind: "yoga" })];
    expect(buildXpSessions(input(rows)).map((s) => s.href)).toEqual(["/experiences/yoga/2026-12-05"]);
    expect(buildXpSessions(input(rows, { viewer: MEMBER })).map((s) => s.href)).toEqual(["/experiences/tee-painting/2026-12-05", "/experiences/tee-painting/2026-12-05-2", "/experiences/yoga/2026-12-05"]);
    // a session already over today still counts, so the evening's address does not change at noon
    const day = [sess({ id: "am", date: "2026-12-01", kind: "swim", time: "07:00 - 08:00" }), sess({ id: "pm", date: "2026-12-01", kind: "swim", time: "19:00 - 20:00" })];
    expect(buildXpSessions(input(day)).map((s) => [s.id, s.dateSlug])).toEqual([["pm", "2026-12-01-2"]]);
  });
  it("keeps a session's number when an earlier one of its kind and day is closed or called off", () => {
    const pm = sess({ id: "pm", date: "2026-12-05", kind: "swim", time: "21:00 - 22:00" });
    const am = { id: "am", kind: "swim" as const, date: "2026-12-05", times: ["17:00", "18:00"] as [string, string] };
    expect(buildXpSessions(input([sess({ id: "am", date: "2026-12-05", kind: "swim", time: "17:00 - 18:00" }), pm])).map((s) => s.dateSlug)).toEqual(["2026-12-05", "2026-12-05-2"]);
    // staff closed the 17:00 one: it is no longer listed, and the 21:00 one keeps /2026-12-05-2
    const after = buildXpSessions(input([pm], { others: [am] }));
    expect(after.map((s) => [s.id, s.dateSlug])).toEqual([["pm", "2026-12-05-2"]]);
    expect(resolveXp(after, "pool", "2026-12-05-2")?.session?.id).toBe("pm");
    // the plain date, shared before it closed or linked by its day alone (/club's rides), opens the one still listed that day
    expect(resolveXp(after, "pool", "2026-12-05")).toMatchObject({ session: { id: "pm", href: "/experiences/pool/2026-12-05-2" }, gone: false });
    // one both listed and among the others (a copy read a moment apart) counts once
    expect(buildXpSessions(input([pm], { others: [am, { id: "pm", kind: "swim", date: "2026-12-05", times: ["21:00", "22:00"] }] })).map((s) => s.dateSlug)).toEqual(["2026-12-05-2"]);
  });
  it("says a public date staff called off is cancelled, at the address it had, and never a members' one", () => {
    const pm = sess({ id: "pm", date: "2026-12-05", kind: "swim", time: "21:00 - 22:00" });
    const off = sess({ id: "am", date: "2026-12-05", kind: "swim", time: "17:00 - 18:00" });
    const other = (s: RideSession) => ({ id: s.id, kind: s.kind, date: s.date, times: s.times, off: s });
    const c = input([pm], { others: [other(off), { id: "pm", kind: "swim", date: "2026-12-05", times: ["21:00", "22:00"] }] });
    expect(xpCalledOff(c).map((s) => [s.id, s.href])).toEqual([["am", "/experiences/pool/2026-12-05"]]);
    const ld = xpCancelledLd(xpCalledOff(c)[0], { locale: "en" });
    expect(ld).toMatchObject({ eventStatus: "https://schema.org/EventCancelled", startDate: "2026-12-05T17:00:00+03:00" });
    // every value as it was, but no word of whether a place can be had
    expect(JSON.parse(JSON.stringify(ld?.offers))).toEqual({ "@type": "Offer", url: "https://micromobility.sa/experiences/pool/2026-12-05?lang=en", price: 0, priceCurrency: "SAR" });
    expect(ld?.location).toEqual(xpEventLd(xpCalledOff(c)[0], { locale: "en" })?.location);
    expect(xpCalledOff(input([pm], { others: [other({ ...off, members: true })] }))).toEqual([]);
  });
  it("keeps a date called off in its place until it was to start, with staff's reason and nothing to book", () => {
    const pm = sess({ id: "pm", date: "2026-12-05", kind: "swim", time: "21:00 - 22:00" });
    const am = sess({ id: "am", date: "2026-12-05", kind: "swim", time: "17:00 - 18:00", members: true });
    const c = input([pm], { others: [{ id: "am", kind: "swim", date: "2026-12-05", times: ["17:00", "18:00"], off: am, why: "wind" }] });
    const off = xpOffListed(c);
    expect(off).toMatchObject([{ id: "am", status: "off", bookable: false, why: "wind" }]);
    expect(xpWithOff(buildXpSessions(c), off).map((s) => s.id)).toEqual(["am", "pm"]);
    expect(xpOffListed({ ...c, now: "2026-12-05T17:00" })).toEqual([]);
    expect(xpOffListed({ ...c, now: "2026-12-05T16:59" })).toHaveLength(1);
  });
  it("never says a night made twice is cancelled while its other session is on", () => {
    const night = { date: "2026-12-05", kind: "swim", time: "21:00 - 22:00" };
    const extra = sess({ id: "a", ...night }), kept = sess({ id: "b", ...night });
    const other = (s: RideSession, off: boolean) => ({ id: s.id, kind: s.kind, date: s.date, times: s.times, ...(off ? { off: s } : {}) });
    const told = (listed: RideSession[], others: XpBuildInput["others"]) => xpCalledOff(input(listed, { others })).map((s) => s.id);
    expect(told([kept], [other(extra, true)])).toEqual([]);
    expect(told([], [other(extra, true), other(kept, false)])).toEqual([]); // the one that is on, closed to booking
    expect(told([], [other(extra, true)])).toEqual(["a"]);
    // one at another time, on another day or of another kind is another night
    expect(told([sess({ id: "c", ...night, time: "17:00 - 18:00" }), sess({ id: "d", ...night, date: "2026-12-06" }), sess({ id: "e", ...night, kind: "yoga" })], [other(extra, true)])).toEqual(["a"]);
  });
  it("reads a date slug back, and nothing else as one", () => {
    expect(xpDateOf("2026-12-05")).toEqual({ date: "2026-12-05", n: 1 });
    expect(xpDateOf("2026-12-05-2")).toEqual({ date: "2026-12-05", n: 2 });
    expect(xpDateOf("2026-12-05-14")).toEqual({ date: "2026-12-05", n: 14 });
    for (const bad of ["", null, undefined, "2026-12-5", "2026-12-05-1", "2026-12-05-0", "2026-12-05-", "2026-12-05-yg", "2026-13-40x", "tomorrow", "2026-12-05/book", "../2026-12-05"]) expect(xpDateOf(bad), String(bad)).toBeNull();
  });
});

describe("what an address names (resolveXp)", () => {
  const rows = [
    sess({ id: "y1", date: "2026-12-05", kind: "yoga", status: "closed", slots: { _fbk: 1 } }),
    sess({ id: "y2", date: "2026-12-12", kind: "yoga" }),
    sess({ id: "y3", date: "2026-12-19", kind: "yoga", status: "full" }),
    sess({ id: "j1", date: "2026-12-06" }),
  ];
  const xs = buildXpSessions(input(rows));
  it("a kind's page, with its dates and its next date with places", () => {
    const at = resolveXp(xs, "yoga")!;
    expect(at.kind.slug).toBe("yoga");
    expect(at.session).toBeNull();
    expect(at.gone).toBe(false);
    expect(at.dates.map((s) => s.id)).toEqual(["y1", "y2", "y3"]);
    expect(at.next?.id).toBe("y2");
  });
  it("a date, and for a full one the next date of its kind with places (XF05)", () => {
    const at = resolveXp(xs, "yoga", "2026-12-05")!;
    expect(at.session?.id).toBe("y1");
    expect(at.session?.status).toBe("full");
    expect(at.gone).toBe(false);
    expect(at.next?.id).toBe("y2");
    // never the date itself, never the waitlist, never an earlier date
    expect(resolveXp(xs, "yoga", "2026-12-12")!.next).toBeNull();
    expect(xpNext(xs, "yoga", xs.find((s) => s.id === "y3"))).toBeNull();
    expect(xpNext(xs, "open-sports-day")?.id).toBe("j1");
  });
  it("a date that is past, closed, unknown or misspelt: the kind, said gone, with its next date - never an error", () => {
    for (const d of ["2020-01-01", "2026-12-04", "2026-12-05-2", "2031-01-01", "yesterday", "2026-12-05-yg", "%00", "2026-12-05/../x", "x".repeat(300)]) {
      const at = resolveXp(xs, "yoga", d);
      expect(at?.kind.slug, d).toBe("yoga");
      expect(at?.session, d).toBeNull();
      expect(at?.gone, d).toBe(true);
      expect(at?.next?.id, d).toBe("y2");
    }
    // a kind with no date at all still resolves, with nothing next
    const none = resolveXp(xs, "pool", "2026-12-05")!;
    expect([none.gone, none.next, none.dates]).toEqual([true, null, []]);
  });
  it("a plain date: that day's only listed session whatever its number, its own address first, and nothing guessed between two", () => {
    const swim = (id: string, time: string) => sess({ id, date: "2026-12-05", kind: "swim", time });
    // one staff called off (or have as a draft) comes first that day, so it holds the plain date
    const others: XpBuildInput["others"] = [{ id: "off", kind: "swim", date: "2026-12-05", times: ["06:00", "07:00"] }];
    const named = (list: XpSession[], d: string) => { const at = resolveXp(list, "pool", d)!; return [at.session?.id ?? null, at.gone, at.next?.id ?? null]; };
    const one = buildXpSessions(input([swim("a", "17:00 - 18:00")], { others }));
    expect(one.map((s) => s.dateSlug)).toEqual(["2026-12-05-2"]);
    expect(named(one, "2026-12-05")).toEqual(["a", false, null]);
    expect(named(one, "2026-12-05-2")).toEqual(["a", false, null]);
    expect(named(one, "2026-12-05-3")).toEqual([null, true, "a"]); // a number nobody holds is not that day's plain date
    expect(named(one, "2026-12-06")).toEqual([null, true, "a"]); // nor is another day
    const two = buildXpSessions(input([swim("a", "17:00 - 18:00"), swim("b", "21:00 - 22:00")], { others }));
    expect(two.map((s) => s.dateSlug)).toEqual(["2026-12-05-2", "2026-12-05-3"]);
    expect(named(two, "2026-12-05")).toEqual([null, true, "a"]);
    // with none called off before them the plain date is the first one's own
    expect(named(buildXpSessions(input([swim("a", "17:00 - 18:00"), swim("b", "21:00 - 22:00")])), "2026-12-05")).toEqual(["a", false, "b"]);
  });
  it("nothing for a word that is no kind's", () => {
    for (const bad of ["learn", "jcc", "Yoga", "", "yoga ", "s"]) expect(resolveXp(xs, bad), bad).toBeNull();
  });
  it("an old address goes to the date's own, or to its kind's page when the date is gone", () => {
    const v = { member: false, petromin: false };
    expect(xpOldAddress(xs, "community", "y2", v)).toBe("/experiences/yoga/2026-12-12");
    expect(xpOldAddress(xs, "jcc", "j1", v)).toBe("/experiences/open-sports-day/2026-12-06");
    expect(xpOldAddress(xs, null, "j1", v)).toBe("/experiences/open-sports-day/2026-12-06");
    // a circuit night that is gone: its kind's page on that day, which says so
    expect(xpOldAddress(xs, "jcc", "2026-11-01", v)).toBe("/experiences/open-sports-day/2026-11-01");
    expect(xpOldAddress(xs, "jcc", "t-jcc", v)).toBe("/experiences/open-sports-day");
    expect(xpOldAddress(xs, "jcc", null, v)).toBe("/experiences/open-sports-day");
    // the community card is many kinds: an id it does not list says nothing of which, and the list answers
    expect(xpOldAddress(xs, "community", "2026-11-01-yg", v)).toBeNull();
    expect(xpOldAddress(xs, "community", null, v)).toBeNull();
    // but one that is over is named by the mark in its id: that kind's page says so; a day still to come is left to the list
    const on = "2026-12-01";
    expect(xpOldAddress(xs, "community", "2026-11-28", v, on)).toBe("/experiences/saturday-ride/2026-11-28");
    expect(xpOldAddress(xs, "community", "2026-11-28-2", v, on)).toBe("/experiences/saturday-ride/2026-11-28");
    expect(xpOldAddress(xs, "community", "2026-11-01-df", v, on)).toBe("/experiences/defe-run/2026-11-01");
    expect(xpOldAddress(xs, "community", "2026-11-01-kt", v, on)).toBe("/experiences/kaust-triathlon/2026-11-01");
    for (const id of ["2026-12-19", "2026-11-01-fr", "2026-11-01-tt", "x", null]) expect(xpOldAddress(xs, "community", id, v, on), String(id)).toBeNull();
    expect(xpOldAddress(xs, "nothing", "nothing", v)).toBeNull();
    // Petromin Days is its tag holders' alone: nobody else is sent to a page that would name it
    expect(xpOldAddress(xs, "petromin", "2026-12-09-pw", v)).toBeNull();
    expect(xpOldAddress(xs, "petromin", "2026-12-09-pw", { member: false, petromin: true })).toBe("/experiences/petromin/2026-12-09");
  });
});

describe("the booking steps' address (app/[locale]/experiences/[kind]/[date]/book)", () => {
  const swim = (id: string, time: string) => sess({ id, date: "2026-12-05", kind: "swim", time });
  const a = swim("a", "17:00 - 18:00"), b = swim("b", "21:00 - 22:00");
  /** The session the steps in a drawn page start on, or null. */
  const startOf = (n: unknown): string | null => {
    if (Array.isArray(n)) return n.map(startOf).find((id) => id) ?? null;
    if (!isValidElement(n)) return null;
    const p = n.props as { start?: { session?: string }; children?: unknown };
    return p.start?.session ?? startOf(p.children);
  };
  /** The session whose steps an address opens, or the address its visitor is sent to instead. */
  const book = async (date: string, sessions: RideSession[], o: Partial<XpBuildInput> = {}): Promise<string | null> => {
    const c = input(sessions, o);
    read.rides = { prices: PRICES, sessions };
    read.xp = { locale: "en", content: null, site: { contact: {} }, previewing: false, hidden: [], today: c.now.slice(0, 10), nowMs: c.nowMs, viewer: c.viewer, facts: { general: { payRow: "", cancelRow: "" } }, sessions: buildXpSessions(c) };
    try {
      return startOf(await XpBookPage({ params: Promise.resolve({ locale: "en", kind: "pool", date }) }));
    } catch (e) {
      const to = /^NEXT_REDIRECT;[a-z]+;(.+);307;$/.exec((e as { digest?: string }).digest ?? "");
      if (!to) throw e;
      return to[1];
    }
  };
  it("opens the steps of the session whose own it is", async () => {
    expect([await book("2026-12-05", [a, b]), await book("2026-12-05-2", [a, b])]).toEqual(["a", "b"]);
  });
  it("of one closed or ended since the link was drawn goes to the page of the day's other session, never into its steps", async () => {
    const others: XpBuildInput["others"] = [{ id: "a", kind: "swim", date: "2026-12-05", times: ["17:00", "18:00"] }];
    expect(await book("2026-12-05", [b], { others })).toBe("/experiences/pool/2026-12-05-2"); // staff closed the 17:00 one
    expect(await book("2026-12-05", [a, b], { now: "2026-12-05T18:30", nowMs: Date.parse("2026-12-05T15:30:00Z") })).toBe("/experiences/pool/2026-12-05-2"); // it is over
    expect(await book("2026-12-05-2", [b], { others })).toBe("b"); // the 21:00 one's own address opens its steps as before
    expect(await book("2026-12-05", [], { others })).toBe("/experiences/pool/2026-12-05"); // none left that day: the date's page, which says so
  });
});

describe("a race paid on the organiser's website", () => {
  const vl = (o: Record<string, unknown> = {}) => sess({ id: "2027-01-02-vl", date: "2027-01-02", kind: "vlap", time: "16:00", open_to_all: false, paid_ride: true, price: 150, vl: { ed: 2, pay_url: "https://www.kaminsports.sa/register", ...o } });
  it("says how it is paid to those who can book it, in staff's words where they wrote them", () => {
    expect(one(vl(), { viewer: MEMBER, payThere: "Paid there." }).pay).toBe("Paid there.");
    expect(one(vl({ pay: { en: "Pay at the gate.", ar: "" } }), { viewer: MEMBER, payThere: "Paid there." }).pay).toBe("Pay at the gate.");
    expect(one(vl(), { viewer: MEMBER }).pay).toBeUndefined(); // no words given
    expect(one(vl({ pay_url: "" }), { viewer: MEMBER, payThere: "Paid there." }).pay).toBeUndefined(); // paid at the booth, as any ride
    expect(one(sess({ id: "j", date: "2026-12-08" }), { viewer: MEMBER, payThere: "Paid there." }).pay).toBeUndefined();
  });
});

describe("who is listed a date (as today's page decides)", () => {
  const rows = [
    sess({ id: "sat", date: "2026-12-05", kind: "saturday", time: "06:00 - 06:30", open_to_all: false, needs_approval: true }),
    sess({ id: "fh", date: "2026-12-06", kind: "farm", time: "16:30 - 20:30", open_to_all: false, needs_approval: true }),
    sess({ id: "tp", date: "2026-12-07", kind: "paint", time: "15:00 - 18:00", open_to_all: false, paid_ride: true, price: 130 }),
    sess({ id: "wc", date: "2026-12-09", kind: "wed", time: "18:30 - 19:00", open_to_all: false, paid_ride: true }),
    sess({ id: "pw", date: "2026-12-09", kind: "petromin", time: "20:00 - 22:00", open_to_all: false, paid_ride: true }),
    sess({ id: "bd", date: "2026-12-10", kind: "blood", time: "16:00 - 21:00" }),
    sess({ id: "vl", date: "2026-12-11", kind: "vlap", time: "16:30 - 17:15", status: "closed", slots: { _fbk: 1 }, open_to_all: false, paid_ride: true, price: 150 }),
    sess({ id: "jcc", date: "2026-12-08" }),
    sess({ id: "old", date: "2026-11-30" }),
    sess({ id: "done", date: "2026-12-01", time: "08:00 - 09:00" }),
  ];
  const ids = (v: Partial<XpBuildInput["viewer"]>) => buildXpSessions(input(rows, { viewer: { member: false, petromin: false, vlap: false, held: new Map(), ...v } })).map((s) => s.id);
  it("a visitor: every public date ahead, a members' date of a kind everyone sees, never the members' kinds nor a Petromin night", () => {
    expect(ids({})).toEqual(["sat", "jcc", "bd"]);
  });
  it("a Community member: the Farm House Night, the Tee Painting Workshop and the Wednesday ride too", () => {
    expect(ids({ member: true })).toEqual(["sat", "fh", "tp", "jcc", "wc", "bd"]);
  });
  it("a Petromin tag holder: the Petromin nights, and none of the members' kinds", () => {
    expect(ids({ petromin: true })).toEqual(["sat", "jcc", "pw", "bd"]);
  });
  it("never a date already over, nor a one-off kind whose only date is closed as fully booked", () => {
    for (const v of [{}, { member: true }, { petromin: true }]) for (const gone of ["old", "done", "vl"]) expect(ids(v), gone).not.toContain(gone);
    // a kind that always shows keeps its fully booked date in the list
    expect(buildXpSessions(input([sess({ id: "j", date: "2026-12-08", status: "closed", slots: { _fbk: 1 } })])).map((s) => [s.id, s.status])).toEqual([["j", "full"]]);
  });
  it("marks a members' date, and only a date open to everyone of a kind everyone sees is public", () => {
    const xs = buildXpSessions(input(rows, { viewer: { ...MEMBER, petromin: true } }));
    const by = Object.fromEntries(xs.map((s) => [s.id, s]));
    expect(by.sat.members).toBe(true);
    expect(by.jcc.members).toBe(false);
    expect(xs.filter(xpPublic).map((s) => s.id)).toEqual(["jcc", "bd"]);
  });
  it("a kind's page exists for those listed it; the three named by the server's words only while they have a date", () => {
    const xs = buildXpSessions(input(rows));
    const v = { member: false, petromin: false };
    expect(xpKindShown(resolveXp(xs, "yoga")!, v)).toBe(true); // between dates
    expect(xpKindShown(resolveXp(xs, "open-sports-day")!, v)).toBe(true);
    expect(xpKindShown(resolveXp(xs, "blood-donation")!, v)).toBe(true);
    expect(xpKindShown(resolveXp(buildXpSessions(input([])), "blood-donation")!, v)).toBe(false);
    for (const hidden of ["farm-night", "tee-painting", "wednesday-ride", "petromin"]) expect(xpKindShown(resolveXp(xs, hidden)!, v), hidden).toBe(false);
    const mine = buildXpSessions(input(rows, { viewer: MEMBER }));
    expect(xpKindShown(resolveXp(mine, "farm-night")!, MEMBER)).toBe(true);
    expect(xpKindShown(resolveXp(buildXpSessions(input([], { viewer: MEMBER })), "farm-night")!, MEMBER)).toBe(false);
    expect(xpKindShown(resolveXp(mine, "petromin")!, MEMBER)).toBe(false);
  });
});

describe("a session's times", () => {
  it("a start and an end of its own; the length is theirs", () => {
    expect(xpTimes({ times: ["21:00", "23:00"], gather: false }, 0)).toEqual({ start: "21:00", end: "23:00", minutes: 120 });
    expect(xpTimes({ times: ["16:00", "17:30"], gather: false }, 60)).toEqual({ start: "16:00", end: "17:30", minutes: 90 }); // its own end wins
    expect(xpTimes({ times: ["23:00", "01:00"], gather: false }, 0)).toEqual({ start: "23:00", end: "01:00", minutes: 120 }); // past midnight
  });
  it("a ride that gathers starts at its second time, and ends only when its kind says how long it lasts", () => {
    expect(xpTimes({ times: ["06:00", "06:30"], gather: true }, 0)).toEqual({ start: "06:30", end: null, minutes: null, gather: "06:00" });
    expect(xpTimes({ times: ["06:00", "06:30"], gather: true }, 150)).toEqual({ start: "06:30", end: "09:00", minutes: 150, gather: "06:00" });
  });
  it("a start alone takes its kind's minutes, and no times gives none", () => {
    expect(xpTimes({ times: ["19:00", "19:00"], gather: false }, 0)).toEqual({ start: "19:00", end: null, minutes: null });
    expect(xpTimes({ times: ["23:30", "23:30"], gather: false }, 45)).toEqual({ start: "23:30", end: "00:15", minutes: 45 });
    expect(xpTimes({ times: null, gather: true }, 90)).toEqual({ start: null, end: null, minutes: null });
  });
  it("are said from start to end in the page's clock, and fill a kind's About", () => {
    const s = one(sess({ id: "j", date: "2026-12-08" }));
    expect([s.start, s.end, s.minutes, s.collect]).toEqual(["21:00", "23:00", 120, "20:15"]);
    expect(xpTime(s, "en")).toBe("9 PM – 11 PM");
    expect(xpTime({ start: "06:30", end: null }, "en")).toBe("6:30 AM");
    expect(xpTime({ start: null, end: null }, "en")).toBe("");
    expect(xpTime(s, "ar")).not.toMatch(/[٠-٩]/); // Western digits in Arabic
    expect(xpFill("Collect your bike from {collect}; the session runs {start} to {end}. {other}", s, "en")).toBe("Collect your bike from 8:15 PM; the session runs 9 PM to 11 PM. {other}");
    const sat = one(sess({ id: "s", date: "2026-12-05", kind: "saturday", time: "06:00 - 06:30" }), { facts: { saturday: { minutes: 0, placeName: "", pin: "", host: "", photos: [] } } });
    expect(xpFill("We gather at {gather} and set off at {start}.", sat, "en")).toBe("We gather at 6 AM and set off at 6:30 AM.");
  });
  it("sit under their day: Today and Tomorrow in words, the year only when it is another", () => {
    const w = xpWords("en").day;
    expect(xpDayLabel("2026-12-01", "en", "2026-12-01", w)).toBe("Today · Tuesday · 1 Dec");
    expect(xpDayLabel("2026-12-02", "en", "2026-12-01", w)).toBe("Tomorrow · Wednesday · 2 Dec");
    expect(xpDayLabel("2026-12-05", "en", "2026-12-01", w)).toBe("Saturday · 5 Dec");
    expect(xpDayLabel("2027-01-02", "en", "2026-12-01", w)).toBe("Saturday · 2 Jan 2027");
    expect(xpDayLabel("2026-12-05", "ar", "2026-12-01", xpWords("ar").day)).not.toMatch(/[٠-٩]/);
    const xs = buildXpSessions(input([sess({ id: "a", date: "2026-12-05", kind: "yoga" }), sess({ id: "b", date: "2026-12-05" }), sess({ id: "c", date: "2026-12-06" })]));
    expect(xpDays(xs).map((d) => [d.date, d.sessions.length])).toEqual([["2026-12-05", 2], ["2026-12-06", 1]]);
    expect(xpDays([])).toEqual([]);
  });
});

describe("a session's status (XL06-B: a word, never a number)", () => {
  const ctx = (o: Partial<XpBuildInput> = {}) => input([], o);
  const st = (s: RideSession, o: Partial<XpBuildInput> = {}) => xpStatus(s, ctx(o));
  const J = (patch: Partial<RideSession> = {}, row: Partial<RowIn> = {}) => sess({ id: "j", date: "2026-12-08", ...row }, patch);
  it("open with nothing to say; few where staff say so or three or fewer are left; the waitlist once full", () => {
    expect(st(J())).toEqual({ status: "open", bookable: true });
    expect(st(J({ left: 12 }))).toEqual({ status: "open", bookable: true });
    expect(st(J({ left: 4 })).status).toBe("open");
    for (const left of [3, 2, 1]) expect(st(J({ left })), String(left)).toEqual({ status: "few", bookable: true });
    expect(st(J({ few: true })).status).toBe("few");
    expect(st(J({ few: true, left: 30 })).status).toBe("few");
    expect(st(J({ left: 0 })).status).toBe("waitlist");
    expect(st(J({}, { status: "full" }))).toEqual({ status: "waitlist", bookable: true });
  });
  it("never counts a ride staff approve, Victory Lap, Arena Heros, the Blood Donation event or the Wednesday ride", () => {
    expect(st(sess({ id: "s", date: "2026-12-05", kind: "saturday", needs_approval: true }, { left: 2 })).status).toBe("open");
    for (const kind of ["vlap", "arena", "blood", "wed"]) expect(st(sess({ id: "x", date: "2026-12-05", kind }, { left: 2 })).status, kind).toBe("open");
    expect(st(sess({ id: "x", date: "2026-12-05", kind: "vlap" }, { left: 0 })).status).toBe("waitlist");
  });
  it("in today's order: Fully booked, then not open yet, then members book first, then the waitlist and few", () => {
    const win = { days: 3, at: "09:00" }, soon = new Date(NOW_MS + 48 * 3600e3).toISOString();
    const far = { date: "2026-12-20" };
    expect(st(J({}, { status: "closed", slots: { _fbk: 1 }, ...far }), { window: win })).toEqual({ status: "full", bookable: false });
    const notOpen = st(J({ few: true, publicAt: soon }, { status: "full", ...far }), { window: win });
    expect(notOpen.status).toBe("notOpen");
    expect(notOpen.bookable).toBe(false);
    expect(notOpen.opensAt).toBe(Date.parse("2026-12-17T09:00:00+03:00"));
    expect(st(J({ publicAt: soon, few: true }, { status: "full" }))).toEqual({ status: "membersFirst", everyoneAt: Date.parse(soon), bookable: false });
    // a member books it meanwhile, and reads the mark beside the date's own status
    expect(st(J({ publicAt: soon, few: true }), { viewer: MEMBER })).toEqual({ status: "few", bookable: true, everyoneAt: Date.parse(soon), early: true });
    // once the time has passed the date is as any other
    expect(st(J({ publicAt: new Date(NOW_MS - 1000).toISOString() }))).toEqual({ status: "open", bookable: true });
    // Victory Lap and Arena Heros are booked from the day they are announced: no window holds them
    expect(st(sess({ id: "v", kind: "vlap", ...far }), { window: win }).status).toBe("open");
  });
  it("says what the visitor already holds first, beside the date's own status", () => {
    expect(st(J(), { viewer: { ...MEMBER, held: held("j", "waiting") } })).toEqual({ status: "open", bookable: true, held: "booked" });
    expect(st(J({}, { status: "full" }), { viewer: { ...MEMBER, held: held("j", "waitlist") } })).toEqual({ status: "waitlist", bookable: true, held: "waitlist" });
    const sat = sess({ id: "s", date: "2026-12-05", kind: "saturday", needs_approval: true });
    expect(st(sat, { viewer: { ...MEMBER, held: held("s", "waiting") } }).held).toBe("reserved");
    expect(st(J({}, { status: "closed", slots: { _fbk: 1 } }), { viewer: { ...MEMBER, held: held("j", "waiting") } })).toEqual({ status: "full", bookable: false, held: "booked" });
    expect(st(J(), { viewer: { ...MEMBER, held: held("other", "waiting") } }).held).toBeUndefined();
    expect(st(J(), { viewer: { ...MEMBER, held: held("j", "done") } }).held).toBeUndefined();
  });
  it("never holds a digit: not the status, not its word in any language, not a row that draws it", () => {
    const statuses: XpStatus[] = ["open", "few", "full", "waitlist", "notOpen", "membersFirst", "off"], helds: (XpHeld | undefined)[] = [undefined, "booked", "waitlist", "reserved"];
    const DIGIT = /[0-9٠-٩۰-۹०-९০-৯]/;
    for (const status of statuses) expect(status).not.toMatch(DIGIT);
    for (const locale of LOCALE_CODES) {
      const w = xpWords(locale);
      for (const status of statuses) for (const h of helds) for (const early of [undefined, true as const]) {
        const text = statusText({ status, held: h, early }, w);
        expect(text, `${locale} ${status} ${h}`).not.toMatch(DIGIT);
        if (status !== "open" || h || early) expect(text.trim(), `${locale} ${status} ${h}`).not.toBe("");
        const html = renderToStaticMarkup(createElement(StatusWord, { s: { status, held: h, early }, words: w }));
        expect(html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, ""), `${locale} ${status}`).toBe(text);
      }
      expect(statusText({ status: "open" }, w)).toBe(""); // nothing while open
      expect([w.gone, w.members, w.free, w.early, w.book, w.host.replace("{0}", ""), ...Object.values(w.gender), ...Object.values(w.day)].join(" "), locale).not.toMatch(DIGIT);
    }
    // three places left, on the record and on its row: the word, and no count anywhere
    const few = one(sess({ id: "y", date: "2026-12-05", kind: "yoga", time: "16:00 - 17:30", capacity: 15 }, { left: 3, capacity: 15 }));
    expect(few.status).toBe("few");
    expect(JSON.stringify(few)).not.toMatch(/"left"|"capacity"|"spots"|"seats"/);
    const row = renderToStaticMarkup(createElement(SessionRow, { s: few, locale: "en", words: xpWords("en") }));
    expect(row).toContain("Few spots left");
    expect(row.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ")).not.toMatch(/\b3\b|\b15\b|spots? left\s*\d|\d\s*spots?/);
  });
});

describe("a session's price and unit (XL07-B)", () => {
  const v = { member: false, vlap: false };
  it("a bike ride: from the cheapest bike type it offers, per bike; 'from' only where the type changes the price", () => {
    const jcc = sess({ id: "j", date: "2026-12-08" });
    expect(xpPrice(jcc, PRICES, v)).toEqual({ priceFrom: 57.5, from: true, unit: "bike", free: false });
    expect(xpPrice(jcc, PRICES.map((p) => ({ ...p, price: 60 })), v)).toEqual({ priceFrom: 60, from: false, unit: "bike", free: false });
    // a type staff closed on the session is not priced; nor Road Carbon on a ride without it; never Any
    expect(xpPrice({ ...jcc, closedTypes: ["Hybrid", "Mountain", "Kids"] }, PRICES, v).priceFrom).toBe(75);
    expect(xpPrice({ ...jcc, closedTypes: ["Hybrid", "Mountain", "Kids", "Road Carbon"] }, PRICES, v)).toEqual({ priceFrom: 75, from: false, unit: "bike", free: false });
    expect(xpPrice(jcc, [{ type: "Any", price: 10 }, { type: "Road", price: 75 }], v).priceFrom).toBe(75);
    // a type with a higher top fare still changes the price
    expect(xpPrice(jcc, [{ type: "Road", price: 75, max_price: 90 }], v)).toEqual({ priceFrom: 75, from: true, unit: "bike", free: false });
    // no fares read: nothing is said
    expect(xpPrice(jcc, [], v)).toEqual({ from: false, unit: null, free: false });
    const wed = sess({ id: "w", date: "2026-12-09", kind: "wed", time: "18:30 - 19:00", paid_ride: true });
    expect(xpPrice(wed, PRICES, v)).toEqual({ priceFrom: 57.5, from: true, unit: "bike", free: false });
  });
  it("a free date says Free and nothing else; the Blood Donation event and the KAUST Triathlon say nothing at all", () => {
    // the triathlon's place in our group is free, its race entry is not (lib/ktri.ts KTRI_RACES): no "Free" on its row
    expect(xpPrice(sess({ id: "k", date: "2026-12-05", kind: "ktri" }), PRICES, v)).toEqual({ from: false, unit: null, free: false });
    for (const kind of ["saturday", "swim", "yoga", "farm", "runher", "defe5k", "workshop"]) expect(xpPrice(sess({ id: "x", date: "2026-12-05", kind }), PRICES, v), kind).toEqual({ from: false, unit: null, free: true });
    expect(xpPrice(sess({ id: "b", date: "2026-12-05", kind: "blood" }), PRICES, v)).toEqual({ from: false, unit: null, free: false });
  });
  it("a place with its own price is per person; Victory Lap's and Arena Heros' only to those who may book them", () => {
    const paint = sess({ id: "p", date: "2026-12-05", kind: "paint", paid_ride: true, price: 130 });
    expect(xpPrice(paint, PRICES, v)).toEqual({ priceFrom: 130, from: false, unit: "person", free: false });
    const event = sess({ id: "e", date: "2026-12-05", kind: "event", paid_ride: true, price: 40 });
    expect(xpPrice(event, PRICES, v)).toEqual({ priceFrom: 40, from: false, unit: "person", free: false });
    const vl = sess({ id: "v", date: "2026-12-05", kind: "vlap", open_to_all: false, paid_ride: true, price: 150 });
    expect(xpPrice(vl, PRICES, v).priceFrom).toBeUndefined();
    expect(xpPrice(vl, PRICES, { member: true, vlap: false }).priceFrom).toBeUndefined();
    expect(xpPrice(vl, PRICES, { member: false, vlap: true })).toEqual({ priceFrom: 150, from: false, unit: "person", free: false });
    const ah = sess({ id: "a", date: "2026-12-05", kind: "arena", open_to_all: false, paid_ride: true, price: 140 });
    expect(xpPrice(ah, PRICES, v).priceFrom).toBeUndefined();
    expect(xpPrice(ah, PRICES, { member: true, vlap: false }).priceFrom).toBe(140);
    expect(xpPrice({ ...ah, members: false }, PRICES, v).priceFrom).toBe(140); // open to everyone: everyone is told
    // a paid session of a kind with no price of its own says nothing, as today
    expect(xpPrice(sess({ id: "s", date: "2026-12-05", kind: "swim", paid_ride: true }), PRICES, v)).toEqual({ from: false, unit: null, free: false });
  });
  it("is drawn in one form: the riyal sign and the amount, then per bike or per person; Free; or nothing", () => {
    const text = (html: string) => html.replace(/<[^>]*>/g, "");
    const en = xpWords("en");
    expect(priceTemplate({ from: true, unit: "bike" }, en.price)).toBe("from {0} per bike");
    expect(priceTemplate({ from: false, unit: "person" }, en.price)).toBe("{0} per person");
    expect(text(renderToStaticMarkup(createElement(Price, { s: { priceFrom: 57.5, from: true, unit: "bike", free: false }, words: en })))).toBe("from ⃁SAR 57.50 per bike");
    expect(text(renderToStaticMarkup(createElement(Price, { s: { priceFrom: 130, from: false, unit: "person", free: false }, words: en })))).toBe("⃁SAR 130 per person");
    expect(text(renderToStaticMarkup(createElement(Price, { s: { from: false, unit: null, free: true }, words: en })))).toBe("Free");
    expect(renderToStaticMarkup(createElement(Price, { s: { from: false, unit: null, free: false }, words: en }))).toBe("");
    // the sign is for the eye and the word for a screen reader, in every language; the amount stays in Western digits
    for (const locale of LOCALE_CODES) {
      const w = xpWords(locale);
      for (const tpl of [w.price.from, w.price.bike, w.price.person]) expect(tpl.split("{0}").length, `${locale} ${tpl}`).toBe(2);
      const html = renderToStaticMarkup(createElement(Price, { s: { priceFrom: 57.5, from: true, unit: "bike", free: false }, words: w }));
      expect(html, locale).toContain(`<bdi class="xp-amt" dir="ltr"><span aria-hidden="true">⃁</span><span class="mm-sr">${w.sar}</span> 57.50</bdi>`);
      expect(text(renderToStaticMarkup(createElement(Price, { s: { from: false, unit: null, free: true }, words: w }))), locale).toBe(w.free);
    }
  });
});

describe("the rest of the record", () => {
  it("where it is: the session's own place, else its kind's, with the kind's pin only when the date names no place", () => {
    const facts = { jcc: { minutes: 120, placeName: "The Circuit", pin: "21.624565,39.106812", host: "", photos: [] }, ktri: { minutes: 0, placeName: "KAUST Urban Beach (ar)", pin: "", host: "", photos: [] } };
    const jcc = one(sess({ id: "j", date: "2026-12-08" }), { facts });
    expect(jcc.place).toEqual({ name: "The Circuit", map: "https://maps.example/jcc", pin: "21.624565,39.106812" });
    expect(one(sess({ id: "j", date: "2026-12-08" })).place).toEqual({ name: "Jeddah Corniche Circuit", map: "https://maps.example/jcc", pin: null, city: "Jeddah" });
    const moved = one(sess({ id: "j", date: "2026-12-08", location: "Sharafeyah Branch" }), { facts });
    expect(moved.place).toEqual({ name: "Sharafeyah Branch", map: null, pin: null });
    expect(one(sess({ id: "k", date: "2026-12-04", kind: "ktri", time: "06:00 - 11:00" }), { facts }).place?.name).toBe("KAUST Urban Beach (ar)");
    const sat = one(sess({ id: "s", date: "2026-12-05", kind: "saturday", time: "06:00 - 06:30", needs_approval: true, meet_url: "https://maps.app.goo.gl/x" }), { facts: { saturday: { minutes: 0, placeName: "", pin: "21.5,39.1", host: "", photos: [] } } });
    expect(sat.place).toEqual({ name: "Meeting point", map: "https://maps.app.goo.gl/x", pin: null, meet: true }); // its own map link, never the kind's pin
    // its city, when it says one: from the place staff wrote, though a ride that meets at a map link is not named by it
    const riyadh = one(sess({ id: "r", date: "2026-12-05", kind: "saturday", time: "06:00 - 06:30", needs_approval: true, meet_url: "https://maps.app.goo.gl/x", location: "Wadi Hanifa, Riyadh" }));
    expect(riyadh.place).toMatchObject({ name: "Meeting point", city: "Riyadh" });
    expect(xpEventLd(riyadh, { locale: "en" })).toMatchObject({ location: { address: { addressLocality: "Riyadh" } } });
    expect(xpEventLd(riyadh, { locale: "ar" })).toMatchObject({ location: { address: { addressLocality: "الرياض" } } });
    // before the town staff gave its kind, which stands for a place that says none
    const town = { placeName: "", city: "Thuwal", street: "" };
    expect(xpEventLd(one(sess({ id: "j", date: "2026-12-08", location: "Obhur, Jeddah" })), { locale: "en", at: town })).toMatchObject({ location: { address: { addressLocality: "Jeddah" } } });
    expect(xpEventLd(moved, { locale: "en", at: town })).toMatchObject({ location: { address: { addressLocality: "Thuwal" } } });
  });
  it("who leads it: the date's own host, else its kind's usual one; the kind's first photo", () => {
    const facts = { yoga: { minutes: 90, placeName: "", pin: "", host: "Jassim Alsaady", photos: [{ src: "/site/yoga-1.jpg", alt: "Yoga at sunset" }, { src: "/site/yoga-2.jpg", alt: "" }] } };
    const usual = one(sess({ id: "y", date: "2026-12-05", kind: "yoga", time: "16:00 - 16:00" }), { facts });
    expect(usual.host).toBe("Jassim Alsaady");
    expect(usual.photo).toEqual({ src: "/site/yoga-1.jpg", alt: "Yoga at sunset" });
    expect([usual.start, usual.end, usual.minutes]).toEqual(["16:00", "17:30", 90]); // a start alone: its kind's ninety minutes
    expect(one(sess({ id: "y", date: "2026-12-05", kind: "yoga", slots: { _host: "  Coach  A \n" } }), { facts }).host).toBe("Coach A");
    const none = one(sess({ id: "j", date: "2026-12-08" }));
    expect("host" in none || "photo" in none).toBe(false);
    for (const bad of [{ _host: "" }, { _host: 7 }, { _host: null }, {}]) expect(sess({ id: "j", date: "2026-12-08", slots: bad }).host, JSON.stringify(bad)).toBeUndefined();
    expect(sess({ id: "j", date: "2026-12-08", slots: { _host: "x".repeat(200) } }).host).toHaveLength(60);
  });
  it("who it is for, what is featured, and where else it is booked", () => {
    const pool = one(sess({ id: "p", date: "2026-12-05", kind: "swim", gender_only: "female" }));
    expect(pool.gender).toBe("female");
    expect(one(sess({ id: "p", date: "2026-12-05", kind: "swim" })).gender).toBe("mixed");
    expect(one(sess({ id: "j", date: "2026-12-08" })).gender).toBeUndefined();
    expect(one(sess({ id: "j", date: "2026-12-08", gender_only: "male" })).gender).toBe("male");
    expect(one(sess({ id: "y", date: "2026-12-05", kind: "yoga" })).featured).toBe(true); // a special event, featured as it is made
    expect(one(sess({ id: "y", date: "2026-12-05", kind: "yoga", slots: { _feat: 0 } })).featured).toBe(false);
    expect(one(sess({ id: "j", date: "2026-12-08" })).featured).toBe(false); // a circuit night, as it is made
    expect(one(sess({ id: "j", date: "2026-12-08", slots: { _feat: 1 } })).featured).toBe(true); // once staff feature it (XF12)
    // the KAUST Triathlon: a member books a place in the group, anyone else enters on the race's own site
    const kt = sess({ id: "k", date: "2026-12-04", kind: "ktri", time: "06:00 - 11:00", open_to_all: false });
    expect(one(kt).out).toMatch(/^https:\/\//);
    expect(one(kt, { viewer: MEMBER }).out).toBeUndefined();
    // a Saturday ride taken by ride code: anyone's with a code, at /saturday
    const sat = sess({ id: "s", date: "2026-12-05", kind: "saturday", time: "06:00 - 06:30", open_to_all: false });
    expect([one(sat).members, one(sat).bookHref, one(sat).byCode]).toEqual([true, "/experiences/saturday-ride/2026-12-05/book", undefined]);
    expect([one(sat, { satLink: true, locale: "ar" }).members, one(sat, { satLink: true, locale: "ar" }).bookHref, one(sat, { satLink: true }).byCode]).toEqual([false, "/saturday?lang=ar", true]);
    // an event's own blurb rides along
    expect(one(sess({ id: "e", date: "2026-12-05", kind: "event", description: " A talk. " })).description).toBe("A talk.");
  });
});

describe("a row (SessionRow)", () => {
  const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const jcc = one(sess({ id: "j", date: "2026-12-08" }));
  it("is one link to the session's own address: its mark, its name, its time, then its price and unit", () => {
    const html = renderToStaticMarkup(createElement(SessionRow, { s: jcc, locale: "en", words: xpWords("en") }));
    expect(html.match(/<a /g)?.length).toBe(1);
    expect(html).toMatch(/^<a class="xp-row" href="\/experiences\/open-sports-day\/2026-12-08"/);
    expect(html.endsWith("</a>")).toBe(true);
    expect(html).not.toMatch(/<button|<input|onclick/i);
    expect(html).toContain("--xp-k:#2f63ad");
    expect(html).toContain("<svg");
    expect(text(html)).toBe("name:jcc 9 PM – 11 PM from ⃁ SAR 57.50 per bike");
    // an open date says nothing of its places
    expect(html).not.toContain("xp-status");
  });
  it("goes where the caller says (XL08-C), marks the one open beside the list, and says a status when there is one", () => {
    const html = renderToStaticMarkup(createElement(SessionRow, { s: { ...jcc, status: "waitlist" }, locale: "en", words: xpWords("en"), href: jcc.bookHref, current: true }));
    expect(html).toContain('href="/experiences/open-sports-day/2026-12-08/book"');
    expect(html).toContain('aria-current="true"');
    expect(text(html)).toBe("name:jcc 9 PM – 11 PM Waitlist from ⃁ SAR 57.50 per bike");
    const free = one(sess({ id: "y", date: "2026-12-05", kind: "yoga", time: "16:00 - 17:30" }));
    expect(text(renderToStaticMarkup(createElement(SessionRow, { s: free, locale: "en", words: xpWords("en") })))).toBe("name:yoga 4 PM – 5:30 PM Free");
  });
  it("reads in Arabic with Western digits and the Arabic words, and has no layout of its own to mirror", () => {
    const html = renderToStaticMarkup(createElement(SessionRow, { s: { ...jcc, status: "few" }, locale: "ar", words: xpWords("ar") }));
    expect(html).toContain("بقيت أماكن قليلة");
    expect(html).toContain("للدراجة");
    expect(html).not.toMatch(/[٠-٩]/);
    expect(html).toContain("57.50");
    expect(html).not.toMatch(/per bike|Few spots/);
  });
});

describe("the shared words (xp.words.ts)", () => {
  it("are written in every language the site speaks, each text with its values in place", () => {
    expect(Object.keys(XP_WORDS).sort()).toEqual([...LOCALE_CODES].sort());
    const keys = Object.keys(XP_WORDS.en).sort();
    for (const locale of LOCALE_CODES) {
      const w = XP_WORDS[locale] as Record<string, string>;
      expect(Object.keys(w).sort(), locale).toEqual(keys);
      for (const k of keys) {
        expect(w[k].trim(), `${locale}.${k}`).not.toBe("");
        expect((w[k].match(/\{0\}/g) ?? []).length, `${locale}.${k}`).toBe((XP_WORDS.en as Record<string, string>)[k].match(/\{0\}/g)?.length ?? 0);
      }
    }
    expect(xpWords("xx")).toEqual(xpWords("en"));
  });
  it("say Free, the booth's own names and Community as the owner asked", () => {
    const en = xpWords("en");
    expect(en.free).toBe("Free");
    expect(en.members).toBe("Community members");
    expect(en.status).toEqual({ few: "Few spots left", full: "Fully booked", waitlist: "Waitlist", notOpen: "Not open yet", membersFirst: "Members book first", off: "Called off" });
    expect(en.held).toEqual({ booked: "Booked", waitlist: "On the waitlist", reserved: "Reserved" });
    expect(en.gone).toBe("This date is no longer open.");
    expect(JSON.stringify(Object.values(XP_WORDS))).not.toMatch(/\bClub\b|\bdesk\b|Complimentary/);
  });
});
