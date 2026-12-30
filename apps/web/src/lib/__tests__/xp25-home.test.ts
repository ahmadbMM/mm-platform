import { describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import NewRoute from "@/components/experiences/NewRoute";
import { newRouteWords } from "@/components/experiences/NewRoute.words";
import { NextIntlClientProvider } from "next-intl";
import XpAppHome from "@/components/xp/XpAppHome";
import { xpGreeting, xpAppHomeWords } from "@/components/xp/XpAppHome.words";
import { xpHomeMoreWords } from "@/components/xp/XpHomeMore.words";
import { weeklyLine } from "@/components/xp/weekly-line";
import { xpWords } from "@/components/xp/xp.words";
import { xpSchema } from "@/content/pages/xp";
import { withServerKinds } from "@/content/pages/xp-server";
import { XP_ANSWER_KINDS, xpAnswers } from "@/content/xp-answers";
import { XP_ANSWER_WORDS } from "@/content/xp-answers.words";
import { LOCALE_CODES } from "@/i18n/locales";
import type { BookingRow } from "../account-core";
import { bizOf } from "../biz";
import { groupTurns, newRouteDraw, newRouteOf, newRouteView } from "../new-route";
import { loadPastRides, type PastRide } from "../rides";
import { seasonNow, seasonOf, type Season } from "../season";
import { againBikes, xpAgain } from "../xp/again";
import { xpFacts } from "../xp/facts";
import { xpCircuit, xpCircuitCard, xpNextFree } from "../xp/home";
import type { XpPage } from "../xp/load";
import { xpWeekly } from "../xp/weekly";
import type { XpSession } from "../xp/session";

// The owner's Experiences improvements of 2026-12-25 on this site (the booking app's Home, ride page, new route, Ramadan).
const render = renderUntyped as (el: ReactElement) => string;
vi.mock("next/navigation", () => ({ usePathname: () => "/experiences", useRouter: () => ({}), useSearchParams: () => new URLSearchParams(), redirect: vi.fn(), notFound: vi.fn(), permanentRedirect: vi.fn() }));
const TODAY = "2026-12-25";
const xs = (p: Partial<XpSession> & { id: string; date: string }): XpSession => ({
  kind: "jcc", name: "Open Sports Day", href: `/experiences/open-sports-day/${p.date}`, bookHref: `/experiences/open-sports-day/${p.date}/book`, dateSlug: p.date,
  start: "21:00", end: "23:00", minutes: 120, from: true, unit: "bike", free: false, priceFrom: 57.5, status: "open", bookable: true, members: false, featured: false, ...p,
} as XpSession);
const RAM: Season = { from: "2027-02-08", to: "2027-03-09" };

describe("the circuit's card", () => {
  const full = xs({ id: "a", date: "2026-12-26", status: "full", bookable: false }), b = xs({ id: "b", date: "2026-12-28" }), wl = xs({ id: "w", date: "2026-12-27", status: "waitlist" });
  it("names the next night the visitor holds nothing on, full or not, and the next with places", () => {
    expect(xpCircuit([full, wl, b])).toEqual({ nt: full, nx: b });
    expect(xpCircuit([xs({ id: "h", date: "2026-12-25", held: "booked" }), b])).toEqual({ nt: b, nx: b });
    expect(xpCircuit([xs({ id: "n", date: "2026-12-26", status: "notOpen", bookable: false }), b]).nt).toBe(b);
  });
  it("stands at the top on the night's own day and for an account that never booked; in Ramadan only while a night can be booked", () => {
    const card = (s: XpSession[], today: string, never = false) => xpCircuitCard(xpCircuit(s), { today, season: RAM, never });
    expect(card([b], TODAY)).toEqual({ on: true, up: false });
    expect(card([b], "2026-12-28")).toEqual({ on: true, up: true });
    expect(card([b], TODAY, true)).toEqual({ on: true, up: true });
    expect(card([], "2027-02-20", true)).toEqual({ on: false, up: false });
    expect(card([{ ...full, date: "2027-02-21" }], "2027-02-20").on).toBe(false);
    expect(card([{ ...b, date: "2027-02-21" }], "2027-02-20").on).toBe(true);
  });
  it("a Fully booked date names the kind's next with places, or the next to open", () => {
    const n = xs({ id: "n", date: "2027-01-02", status: "notOpen", bookable: false, opensAt: 5 });
    expect(xpNextFree([full, b, n], full, { member: false })).toBe(b);
    expect(xpNextFree([full, n], full, { member: false })).toBeNull();
    expect(xpNextFree([full, n], full, { member: false }, true)).toBe(n);
    expect(xpNextFree([full, { ...b, members: true }], full, { member: false })).toBeNull();
  });
});

describe("Experiences drawn", () => {
  const home = (sessions: XpSession[], o: Record<string, unknown> = {}, extras: Record<string, unknown> = {}) => render(createElement(NextIntlClientProvider, { locale: "en", messages: {} } as never, createElement(XpAppHome, {
    title: "Experiences", extras: { firstName: "Sara", t100: null, t100Href: null, merch: null, survey: null, ...extras },
    xp: { locale: "en", today: TODAY, nowMs: Date.parse(`${TODAY}T09:00:00Z`), viewer: { member: false, petromin: false, vlap: false, held: new Map(), signedIn: true }, names: { jcc: "Open Sports Day", saturday: "Saturday Social Ride", wed: "Wednesday Community Ride" }, sessions, mine: null, own: null, weekly: [], season: null, ...o } as unknown as XpPage,
  })));
  const words = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  it("a full night offers its waitlist and the next night by its day; a Fully booked one the next night alone", () => {
    const b = xs({ id: "b", date: "2026-12-28" });
    const wl = home([xs({ id: "a", date: "2026-12-26", status: "waitlist" }), b]);
    expect(words(wl)).toContain(xpWords("en").status.waitlist);
    expect([...wl.matchAll(/data-go="(\w+)" href="([^"]*)"/g)].map((m) => [m[1], m[2]])).toEqual([["go", "/experiences/open-sports-day/2026-12-26/book"], ["nx", "/experiences/open-sports-day/2026-12-28/book"]]);
    expect(wl).toContain("Book Mon 28 Dec");
    const fb = home([xs({ id: "a", date: "2026-12-26", status: "full", bookable: false }), b]);
    expect([...fb.matchAll(/data-go="(\w+)"/g)].map((m) => m[1])).toEqual(["nx"]);
    expect(fb).not.toContain('class="xh-d '); // neither night is said again in Coming up
  });
  it("the rider's own booking is first, a full waitlist place said as one", () => {
    const own = { id: "s", kind: "saturday", date: "2026-12-26", start: "05:30", name: "Saturday Social Ride", held: "waitlist", place: "" };
    const h = home([xs({ id: "a", date: TODAY })], { own });
    expect(h.indexOf('class="xh-next"')).toBeGreaterThan(0);
    expect(h.indexOf('class="xh-next"')).toBeLessThan(h.indexOf("xh-hero-w"));
    expect(words(h)).toContain(xpWords("en").held.waitlist);
  });
  it("the first night again: its bikes said, its Book opening filled in", () => {
    const h = home([xs({ id: "a", date: "2026-12-26" })], {}, { again: { id: "a", riders: [{ name: "Sara", height: "170", type: "Road", you: true }, { name: "Omar", height: "180", type: "Road" }] } });
    expect(words(h)).toContain(againBikes([{ type: "Road" }, { type: "Road" }], (t) => t, false));
    expect(h).toContain("/experiences/open-sports-day/2026-12-26/book?again=1");
  });
  it("a weekly ride keeps its row, last, and a members' one steps back for anyone else", () => {
    const h = home([xs({ id: "a", date: "2026-12-28", kind: "yoga", name: "Yoga" })], { weekly: [{ kind: "saturday", date: "2026-12-19", start: "05:30", members: true, off: null }] });
    expect(h.indexOf('data-kind="saturday"')).toBeGreaterThan(h.indexOf('data-kind="yoga"'));
    expect(/<a class="([^"]*)"[^>]*data-kind="saturday"/.exec(h)?.[1]).toContain("lock");
  });
  it("greets in Ramadan, and leaves the circuit's card out while no night can be booked", () => {
    const h = home([], { today: "2027-02-20", nowMs: Date.parse("2027-02-20T09:00:00Z"), season: RAM });
    expect(words(h)).toContain("Ramadan Kareem, Sara");
    expect(h).not.toContain("xh-hero-w");
  });
});

describe("a weekly ride in a week without a date", () => {
  const past = (...d: string[]): PastRide[] => d.map((date) => ({ kind: "saturday", date, start: "05:30", members: false }));
  const run = past("2026-12-05", "2026-12-12", "2026-12-19");
  it("stays three weeks after three dates a week apart, and no longer", () => {
    expect(xpWeekly(run, [], [], { member: false }, TODAY)).toMatchObject([{ kind: "saturday", date: "2026-12-19", off: null }]);
    expect(xpWeekly(run, [], [], { member: false }, "2027-01-10")).toEqual([]);
    expect(xpWeekly(run.slice(1), [], [], { member: false }, TODAY)).toEqual([]);
    expect(xpWeekly(run, [{ kind: "saturday" }], [], { member: false }, TODAY)).toEqual([]);
    expect(xpWeekly(run.map((x) => ({ ...x, kind: "wed" as const })), [], [], { member: false }, TODAY)).toEqual([]); // the members' alone
  });
  it("says its day and hour, the day called off, and no hour across Ramadan's edge", () => {
    const [w] = xpWeekly(run, [], [], { member: false }, TODAY);
    expect(weeklyLine(w, "en", TODAY, null)).toBe("Every Saturday, 5:30 AM");
    expect(weeklyLine({ ...w, off: "2026-12-26" }, "en", TODAY, null)).toBe("No ride on Sat 26 Dec");
    expect(weeklyLine({ ...w, kind: "yoga", off: "2026-12-26" }, "en", TODAY, null)).toBe("No session on Sat 26 Dec");
    expect(weeklyLine({ ...w, date: "2027-02-06" }, "en", "2027-02-10", RAM)).toBe("Every Saturday");
  });
  it("is read from the dates that ran: never a draft or one called off", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.test"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "k");
    const row = (id: string, more = {}) => ({ id, session_date: id.slice(0, 10), status: "open", ride_kind: null, event_kind: "community", bike_slots: '{"_time":"05:30 - 06:00"}', open_to_all: true, paid_ride: false, capacity: 40, ...more });
    const f = vi.fn(async () => new Response(JSON.stringify([row("2026-12-19-comm"), row("2026-12-12-comm", { draft: true }), row("2026-12-05-comm", { cancelled_at: "2026-12-01T00:00:00Z" })]), { status: 200 }));
    expect((await loadPastRides(f as unknown as typeof fetch, Date.parse(`${TODAY}T09:00:00Z`))).map((r) => r.date)).toEqual(["2026-12-19"]);
    vi.unstubAllEnvs();
  });
});

describe("Ride again", () => {
  const row = (p: Record<string, unknown> = {}) => ({ id: "q1", session_id: "2026-12-20", session_date: "2026-12-20", status: "done", name: "Sara", height: 170, type_preference: "Road", queue_num: 1, paid: true, rating_bike: 9, rating_detail: { got_booked: true }, checked_in_at: "2026-12-20T18:00:00Z", ...p }) as unknown as BookingRow;
  const o = { kinds: new Map([["2026-12-20", { kind: "jcc" as const, freeRide: false }]]), bikes: new Map<string, string>(), s: { id: "b", date: "2026-12-26", left: 9, cap: 3 }, name: "Sara", today: TODAY };
  it("only after one good night, with nothing ahead, for a night at most two days away", () => {
    expect(xpAgain([row({ rating_bike: 6 })], o)).toBeNull();
    expect(xpAgain([row({ rating_detail: { got_booked: false } })], o)).toBeNull();
    expect(xpAgain([row(), row({ id: "q2", status: "waiting", session_id: "2026-12-26", session_date: "2026-12-26" })], o)).toBeNull();
    expect(xpAgain([row()], { ...o, s: { ...o.s, date: "2026-12-29" } })).toBeNull();
    expect(xpAgain([row()], { ...o, s: { ...o.s, left: 0 } })).toBeNull();
  });
  it("gives the same rider, height and bike", () => {
    expect(xpAgain([row()], o)?.riders).toEqual([{ name: "Sara", height: "170", type: "Road", you: true }]);
  });
});

describe("a new route", () => {
  const track = { pts: [[21.5, 39.1], [21.55, 39.1], [21.6, 39.1], [21.7, 39.1]] as [number, number][], turns: [{ km: 10.2, en: "Fakieh", ar: "فقيه" }, { km: 19.8, en: "Obhur", ar: "أبحر" }] };
  it("is the Saturday ride's alone, by staff's tick", () => {
    expect(newRouteOf("saturday", '{"_nrt":1}')).toBe(true);
    expect([newRouteOf("saturday", "{}"), newRouteOf("saturday", "x"), newRouteOf("wed", { _nrt: 1 })]).toEqual([false, false, false]);
  });
  it("gives each group the stored turn nearest half its distance, never one to both", () => {
    expect(groupTurns(track.turns, [20, 40]).map((t) => t?.en)).toEqual(["Fakieh", "Obhur"]);
    expect(groupTurns([{ km: 11, en: "One", ar: "" }], [20, 24]).filter(Boolean)).toHaveLength(1);
    expect(groupTurns(track.turns, [60, 80])).toEqual([null, null]);
  });
  it("draws the stored line with each distance, and the groups in words", () => {
    const w = { beg: "Beginners", int: "Intermediates", km: "{0} km", turn: "Turns at {0}" };
    const h = render(createElement(NewRoute, { v: newRouteView(track, { beg: 20, int: 40 }, w, "en") }));
    expect(h.match(/class="sr-tn"/g)).toHaveLength(2);
    expect(h).toContain("Turns at Fakieh");
    expect(render(createElement(NewRoute, { v: newRouteView(null, { beg: 20, int: 40 }, w, "ar") }))).not.toContain("<svg");
    expect(newRouteDraw([[21, 39]], [])).toBeNull();
  });
});

describe("a newcomer's words", () => {
  it("are three answers a kind, figures from the date, one without them left out", () => {
    expect(xpAnswers("jcc", "en", { cap: 3 })?.faq.map((x) => x.a)[2]).toBe("Yes, up to 3 riders per account each evening.");
    expect(xpAnswers("jcc", "en", { cap: 1 })?.faq.map((x) => x.q)).not.toContain("Can I book for other people?");
    expect(xpAnswers("saturday", "en", { km: ["20 km", "40 km"] })?.faq[0].a).toContain("Beginners 20 km");
    expect(xpAnswers("saturday", "en", {})?.faq).toHaveLength(3); // the bike, its size, the confirmation
    expect(xpAnswers("fri", "en", { one: "55 km" })?.faq[0].a).toBe("55 km");
    expect([xpAnswers("swim", "en", { free: true })?.faq.length, xpAnswers("swim", "en", {})?.faq.length]).toEqual([3, 2]);
    expect(xpAnswers("yoga", "en", {})).toBeNull();
  });
  it("are in every language with the same places to fill, and the pool's and the Friday Ride's rent no bike", () => {
    for (const l of LOCALE_CODES) {
      const w = XP_ANSWER_WORDS[l] as Record<string, string>, more = { ...xpHomeMoreWords(l), ...newRouteWords(l) } as Record<string, string>, en = { ...xpHomeMoreWords("en"), ...newRouteWords("en") } as Record<string, string>;
      const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
      for (const [k, v] of Object.entries(XP_ANSWER_WORDS.en)) { expect(w[k], `${l} ${k}`).toBeTruthy(); expect(holes(w[k]), `${l} ${k}`).toBe(holes(v)); expect(w[k], `${l} ${k}`).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF—–]/); }
      for (const [k, v] of Object.entries(en)) expect(holes(more[k]), `${l} ${k}`).toBe(holes(v));
      for (const k of XP_ANSWER_KINDS) expect(xpAnswers(k, l, {})?.pitch, `${l} ${k}`).toBeTruthy();
    }
    expect(JSON.stringify(xpAnswers("swim", "en", { free: true }))).not.toMatch(/bike|ride\b|helmet/i);
    expect(JSON.stringify(xpAnswers("fri", "en", {}))).not.toMatch(/rent|helmet/i);
  });
  it("staff can write the Friday Ride's and, while it is on, the T100 race's too", () => {
    const ids = (t: boolean) => withServerKinds([xpSchema], t)[0].sections.map((s) => s.id);
    expect(ids(false)).toContain("fri"); expect(ids(false)).not.toContain("t100r"); expect(ids(true)).toContain("t100r");
    const c = { "xp.fri.pitch": { en: "Our own line", ar: "سطرنا" } };
    expect(xpFacts(c, "en", { fri: true }).kinds.fri.pitch).toBe("Our own line");
    expect(xpFacts(c, "en").kinds.fri.pitch).toBe("");
  });
});

describe("Ramadan", () => {
  it("is read from the account's own answer, and nothing without it", () => {
    expect(seasonOf({ status: 200, data: { ok: true, starts_on: RAM.from, ends_on: RAM.to } })).toEqual(RAM);
    for (const r of [{ status: 404, data: null }, { status: 200, data: { ok: false, error: "denied" } }, { status: 200, data: { ok: true, starts_on: null, ends_on: null } }]) expect(seasonOf(r)).toBeNull();
    expect(["2027-02-07", "2027-02-08", "2027-03-09", "2027-03-12", "2027-03-13"].map((d) => seasonNow(RAM, d))).toEqual(["", "ramadan", "ramadan", "eid", ""]);
  });
  it("greets by name and without one, in every language", () => {
    for (const l of LOCALE_CODES) for (const g of [xpHomeMoreWords(l).ram, xpHomeMoreWords(l).eid]) {
      expect(xpGreeting(xpAppHomeWords(l), "Sara", 0, g), l).toContain("Sara");
      expect(xpGreeting(xpAppHomeWords(l), "", 0, g), l).not.toMatch(/\{0\}|[,،、，]\s*$|さん/);
    }
  });
  it("its hours are read beside the everyday ones", () => {
    expect(bizOf({ "biz.public": { hours_ram: { en: "9 PM to 2 AM", ar: "" } } }).hoursRam).toEqual({ en: "9 PM to 2 AM" });
    expect(bizOf({}).hoursRam).toBeNull();
  });
});
