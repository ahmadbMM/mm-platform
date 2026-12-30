import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as blood.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import RainBand from "@/components/site/RainBand";
import RainWarning from "@/components/site/RainWarning";
import TicketCard from "@/components/booking/TicketCard";
import { T as TICKET } from "@/components/booking/tickets.text";
import { clientDict, serverLocalize } from "@/i18n/dicts";
import { TxProvider } from "@/i18n/TxProvider";
import { TRANSLATED } from "@/i18n/locales";
import { RAIN_STALE_MS, rainAhead, rainAny, rainList, rainNext, rainOf, rainOn, rainStale, rainWatch, rainWindow, type RainWindow } from "../rain-warning";
import { loadRainWindows, rainQuery, readRainWindows, resetRainWindows } from "../rain-warning-data";
import { GET as rainRoute } from "@/app/api/rain/route";
import { ticketRow, ticketSession, type TicketRow } from "../tickets";

// The rain warning (the owner, 2026-12-27: "put a warning today in the website until 11 pm that not to speed today in the
// circuit because of the rain ... put it as a warning on the website and on all booking cards and make sure it is clear
// for all people to read it"; then, 2026-12-28: "add a button on the website on all sessions to do this on demand on any
// session whenever this happens and make me choose the start time and date and end time and date"): staff set it on a
// session with the moment it starts and the moment it ends (bike_slots._rain). A band at the top of every page while any
// session's is on, a box on a booking's ticket while its own session's is; each comes and goes by the clock.
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const SRC = fileURLToPath(new URL("../..", import.meta.url));
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const EN = "Rain warning: ride slowly today";
const AR = "تنبيه أمطار: يُرجى تخفيف السرعة اليوم";
const AR_BODY = "الحلبة مبتلة بسبب المطر. يُرجى عدم الإسراع اليوم، والبقاء على الطريق قدر الإمكان، والابتعاد عن المناطق الملوّنة: فيها ماء كثير وقد تكون زلقة.";
const inWords = (el: ReactElement, locale = "en") =>
  renderToStaticMarkup(createElement(TxProvider, { locale, dict: clientDict(locale) } as Parameters<typeof TxProvider>[0], el));

// A wet evening: the warning runs from 18:00 until 23:00 in Jeddah on 28 December 2026.
const F = Date.parse("2026-12-28T15:00:00.000Z"), U = Date.parse("2026-12-28T20:00:00.000Z");
const W: RainWindow = { f: F, u: U };
const slots = (o: Record<string, unknown> = {}) => JSON.stringify({ _time: "21:00 - 23:00", _total: 40, _rain: { f: "2026-12-28T15:00:00.000Z", u: "2026-12-28T20:00:00.000Z" }, ...o });

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); resetRainWindows(); });

describe("a session's rain warning", () => {
  it("is the two moments its settings carry, as text or already read", () => {
    expect(rainWindow(slots())).toEqual(W);
    expect(rainWindow(JSON.parse(slots()))).toEqual(W);
    expect(rainWindow({ _rain: { f: "2026-12-28T18:00:00+03:00", u: "2026-12-28T23:00:00+03:00" } })).toEqual(W);
  });

  it("is none with no warning, or one that does not say a start and a later end", () => {
    for (const bad of [null, undefined, "", "not json", 7, "[]", JSON.stringify({ _time: "21:00 - 23:00" }), slots({ _rain: null }), slots({ _rain: 1 }), slots({ _rain: "on" }),
      slots({ _rain: {} }), slots({ _rain: { f: "2026-12-28T15:00:00.000Z" } }), slots({ _rain: { u: "2026-12-28T20:00:00.000Z" } }),
      slots({ _rain: { f: "soon", u: "later" } }), slots({ _rain: { f: "", u: "2026-12-28T20:00:00.000Z" } }), slots({ _rain: { f: F, u: U } }),
      slots({ _rain: { f: "2026-12-28T20:00:00.000Z", u: "2026-12-28T15:00:00.000Z" } }), slots({ _rain: { f: "2026-12-28T15:00:00.000Z", u: "2026-12-28T15:00:00.000Z" } })]) {
      expect(rainWindow(bad), String(bad)).toBeNull();
    }
  });

  it("counts on a session of any status but a deleted one, and never on one called off", () => {
    for (const status of ["open", "full", "closed"]) expect(rainOf({ status, bike_slots: slots(), cancelled_at: null }), status).toEqual(W);
    expect(rainOf({ bike_slots: slots() })).toEqual(W); // a read without the two columns
    expect(rainOf({ status: "deleted", bike_slots: slots(), cancelled_at: null })).toBeNull();
    expect(rainOf({ status: "closed", bike_slots: slots(), cancelled_at: "2026-12-28T12:00:00.000Z" })).toBeNull();
    expect(rainOf({ status: "open", bike_slots: JSON.stringify({ _time: "21:00 - 23:00" }), cancelled_at: null })).toBeNull();
  });

  it("is on from its start until its end, and at no other moment", () => {
    expect(rainOn(W, F - 1)).toBe(false);
    expect(rainOn(W, F)).toBe(true);
    expect(rainOn(W, F + 3_600_000)).toBe(true);
    expect(rainOn(W, U - 1)).toBe(true);
    expect(rainOn(W, U)).toBe(false);
    expect(rainOn(W, U + 60_000)).toBe(false);
    expect(rainOn(null, F)).toBe(false);
    expect(rainOn(undefined, F)).toBe(false);
  });
});

describe("the band's rule", () => {
  const late: RainWindow = { f: U + 3_600_000, u: U + 7_200_000 }; // another session, from midnight until 01:00

  it("is on while any session's warning is", () => {
    expect(rainAny([], F)).toBe(false);
    expect(rainAny([W, late], F - 1)).toBe(false);
    expect(rainAny([W, late], F)).toBe(true);
    expect(rainAny([late, W], U - 1)).toBe(true);
    expect(rainAny([W, late], U)).toBe(false); // between the two
    expect(rainAny([W, late], late.f)).toBe(true);
    expect(rainAny([W, late], late.u)).toBe(false);
  });

  it("hands a page the warnings on or still to come, soonest first, and none that ended", () => {
    expect(rainAhead([late, W], F - 86_400_000)).toEqual([W, late]);
    expect(rainAhead([late, W], U - 1)).toEqual([W, late]);
    expect(rainAhead([late, W], U)).toEqual([late]);
    expect(rainAhead([late, W], late.u)).toEqual([]);
  });

  it("knows how long until the next start or end", () => {
    expect(rainNext([W, late], F - 5_000)).toBe(5_000);
    expect(rainNext([W, late], F)).toBe(U - F);
    expect(rainNext([W, late], U)).toBe(3_600_000);
    expect(rainNext([W, late], late.f + 1)).toBe(3_600_000 - 1);
    expect(rainNext([W, late], late.u)).toBeNull();
    expect(rainNext([], F)).toBeNull();
  });

  it("is heard at a warning's start and again at its end on a page left open, then no more", () => {
    vi.useFakeTimers();
    vi.setSystemTime(F - 10_000);
    const heard: boolean[] = [];
    const stop = rainWatch([W], () => { heard.push(rainAny([W], Date.now())); });
    vi.advanceTimersByTime(9_000);
    expect(heard).toEqual([]); // not yet
    vi.advanceTimersByTime(2_000); // the start, and a moment
    expect(heard).toEqual([true]);
    vi.advanceTimersByTime(U - F - 2_000);
    expect(heard).toEqual([true]); // still on, nothing to say
    vi.advanceTimersByTime(2_000); // the end, and a moment
    expect(heard).toEqual([true, false]);
    vi.advanceTimersByTime(30 * 86_400_000);
    expect(heard).toEqual([true, false]);
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });

  it("stops listening when the page lets go, and sets no timer when nothing is left to happen", () => {
    vi.useFakeTimers();
    vi.setSystemTime(F - 10_000);
    const fn = vi.fn();
    rainWatch([W], fn)();
    vi.advanceTimersByTime(86_400_000);
    expect(fn).not.toHaveBeenCalled();
    vi.setSystemTime(U + 1);
    rainWatch([W], fn);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("looks again when a start is further off than a timer can wait", () => {
    vi.useFakeTimers();
    vi.setSystemTime(F - 40 * 86_400_000);
    const fn = vi.fn();
    const stop = rainWatch([W], fn);
    vi.advanceTimersByTime(2 ** 31 - 1);
    expect(fn).toHaveBeenCalledTimes(1); // only a look: nothing has started
    expect(rainAny([W], Date.now())).toBe(false);
    vi.advanceTimersByTime(40 * 86_400_000);
    expect(rainAny([W], Date.now())).toBe(false); // past its end by now
    expect(fn.mock.calls.length).toBeGreaterThanOrEqual(3); // the look, the start, the end
    stop();
  });
});

describe("the rain warning as drawn", () => {
  it("is a band of its own words when the server drew it, and nothing when it did not", () => {
    const band = inWords(createElement(RainWarning, { windows: [W], drawn: true }));
    expect(band).toContain('class="mm-rain" role="status" data-rain="page"');
    expect(band).toContain(`<strong>${EN}</strong>`);
    expect(band).toContain("Do not speed today.");
    expect(band).toContain("avoid the coloured areas");
    expect(band).toContain('aria-hidden="true"'); // the drawn sign, never an emoji
    expect(band).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(inWords(createElement(RainWarning, { windows: [W], drawn: false }))).toBe("");
    expect(inWords(createElement(RainWarning, { windows: [], drawn: false }))).toBe("");
  });

  it("reads in Arabic as written, to women and men alike, and in every other language through its dictionary", () => {
    const ar = inWords(createElement(RainWarning, { windows: [W], drawn: true }), "ar");
    expect(ar).toContain(`<strong>${AR}</strong>`);
    expect(ar).toContain(AR_BODY);
    for (const one of ["خفّف", "لا تسرع", "ابقَ", "تجنب"]) expect(ar, one).not.toContain(one); // never an order to one man
    for (const code of TRANSLATED) {
      const html = inWords(createElement(RainWarning, { windows: [W], drawn: true }), code);
      expect(html, code).toContain('data-rain="page"');
      expect(html, code).not.toContain(EN);
      expect(html, code).not.toContain("The circuit is wet");
    }
  });

  it("stands at the top of every page, under the header, and no longer hangs on the layout", () => {
    expect(read("components/site/PageShell.tsx")).toContain('<main id="mm-main" style={{ paddingTop: 52 }}><RainBand />{children}</main>');
    expect(read("components/home/HomePage.tsx")).toMatch(/<main id="mm-main" style=\{\{ paddingTop: 52 \}\}>\n\s*\{\/\*[^\n]*\*\/\}\n\s*<RainBand \/>/);
    expect(read("app/[locale]/layout.tsx")).not.toMatch(/rain/i);
    // the moments are the session's own: no date is written into the site
    for (const f of ["lib/rain-warning.ts", "lib/rain-warning-data.ts", "components/site/RainWarning.tsx", "components/site/RainBand.tsx"]) expect(read(f), f).not.toMatch(/RAIN_UNTIL|Date\.parse\("20\d\d/);
  });

  it("is amber with black words, on the scale's own colours and sizes", () => {
    // in the frame's own sheet, which every page that draws it has from its first download (on-demand.test.ts)
    const css = read("components/site/site.css");
    const own = css.slice(css.indexOf("/* The rain warning"));
    expect(own).toContain(".mm-rain { background: var(--mm-warning); color: var(--mm-black);");
    expect(own).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(own).not.toMatch(/font-size: \d/);
    expect(own).toContain("@media print { .mm-rain { display: none; } }");
    expect(read("components/site/RainWarning.tsx")).not.toMatch(/import\s+["'][^"']+\.css["']/);
  });
});

describe("the band's read", () => {
  const NOW = F + 60_000; // 18:01 in Jeddah on the 28th
  const J = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const rowOf = (o: Record<string, unknown> = {}) => ({ id: "2026-12-28", status: "open", cancelled_at: null, bike_slots: slots(), ...o });
  const db = (rows: unknown, status = 200) => vi.fn(async (url: string, init?: RequestInit) => { void url; void init; return J(rows, status); });
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubEnv("MM_TEST_SITE_OPEN", "");
    resetRainWindows();
  });

  it("asks, as any visitor, for the sessions from yesterday on whose settings name a warning, deleted ones aside", async () => {
    const f = db([rowOf()]);
    expect(await loadRainWindows(f as unknown as typeof fetch, NOW)).toEqual([W]);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(`https://example.supabase.co/rest/v1/rpc/list_sessions?${rainQuery("id,status,cancelled_at,bike_slots", "2026-12-27")}`);
    expect(url).toContain("bike_slots=like.*_rain*");
    expect(url).toContain("session_date=gte.2026-12-27");
    expect(url).toContain("status=neq.deleted");
    expect(url).toMatch(/&limit=\d+$/);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ p_id: null, p_token: null }); // no account: one copy for everyone
  });

  it("is read once and kept a minute, however many pages ask", async () => {
    const f = db([rowOf()]);
    for (let i = 0; i < 5; i++) expect(await loadRainWindows(f as unknown as typeof fetch, NOW + i * 10_000)).toEqual([W]);
    expect(f).toHaveBeenCalledTimes(1);
    const none = db([]);
    expect(await loadRainWindows(none as unknown as typeof fetch, NOW + 59_000)).toEqual([W]); // still the copy held
    expect(none).not.toHaveBeenCalled();
  });

  it("keeps the answer that there is none for the minute too", async () => {
    const f = db([]);
    for (let i = 0; i < 4; i++) expect(await loadRainWindows(f as unknown as typeof fetch, NOW + i * 15_000)).toEqual([]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("gives the warnings on or still to come, soonest first, and reads each row by the rule", async () => {
    const later = { f: "2026-12-29T15:00:00.000Z", u: "2026-12-29T20:00:00.000Z" };
    const f = db([
      rowOf({ id: "tomorrow", bike_slots: slots({ _rain: later }) }),
      rowOf(),
      rowOf({ id: "gone", status: "deleted" }),
      rowOf({ id: "off", cancelled_at: "2026-12-28T10:00:00.000Z" }),
      rowOf({ id: "terrain", bike_slots: JSON.stringify({ _time: "06:00 - 08:00", _more: { n: "rough terrain" } }) }), // the word, in another setting
      rowOf({ id: "bad", bike_slots: slots({ _rain: { f: "x", u: "y" } }) }),
      rowOf({ id: "over", bike_slots: slots({ _rain: { f: "2026-12-27T15:00:00.000Z", u: "2026-12-27T20:00:00.000Z" } }) }), // last night's, ended
      null, "row",
    ]);
    expect(await loadRainWindows(f as unknown as typeof fetch, NOW)).toEqual([W, { f: Date.parse(later.f), u: Date.parse(later.u) }]);
    // the copy is the same a while later, and the page is given what is left of it by the clock
    expect(await loadRainWindows(f as unknown as typeof fetch, NOW + 30_000)).toHaveLength(2);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("is none, and tried again only a minute later, when the database cannot be read", async () => {
    const down = db({ message: "down" }, 503);
    expect(await loadRainWindows(down as unknown as typeof fetch, NOW)).toEqual([]);
    expect(await loadRainWindows(down as unknown as typeof fetch, NOW + 30_000)).toEqual([]);
    expect(down).toHaveBeenCalledTimes(1);
    const up = db([rowOf()]);
    expect(await loadRainWindows(up as unknown as typeof fetch, NOW + 61_000)).toEqual([W]);
    expect(up).toHaveBeenCalledTimes(1);
  });

  it("keeps the copy it holds when a later read fails: its warnings still end by the clock", async () => {
    expect(await loadRainWindows(db([rowOf()]) as unknown as typeof fetch, NOW)).toEqual([W]);
    const down = vi.fn(async () => { throw new Error("offline"); });
    expect(await loadRainWindows(down as unknown as typeof fetch, NOW + 61_000)).toEqual([W]); // the copy, refreshed behind
    await Promise.resolve();
    expect(await loadRainWindows(down as unknown as typeof fetch, U + 1)).toEqual([]); // ended, whatever is held
  });

  it("asks a database without the called-off column for the rest", async () => {
    const f = vi.fn(async (url: string) => (url.includes("cancelled_at")
      ? J({ code: "42703", message: "column sessions.cancelled_at does not exist" }, 400)
      : J([rowOf({ cancelled_at: undefined })])));
    expect(await loadRainWindows(f as unknown as typeof fetch, NOW)).toEqual([W]);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f.mock.calls[1][0]).toContain("select=id,status,bike_slots&");
  });

  it("is never asked under the browser checks, whose pages are the same at any hour, in any weather", async () => {
    vi.stubEnv("MM_TEST_SITE_OPEN", "1");
    const f = db([rowOf()]);
    expect(await loadRainWindows(f as unknown as typeof fetch, NOW)).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("is never asked without a database to ask", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const f = db([rowOf()]);
    expect(await loadRainWindows(f as unknown as typeof fetch, NOW)).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("draws the band on a page while a warning is on, hands a page drawn before it the moments to come, and nothing with none", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // on now: drawn, with its moments
    vi.setSystemTime(NOW);
    vi.stubGlobal("fetch", db([rowOf()]));
    const on = await RainBand();
    expect(on).not.toBeNull();
    expect((on as ReactElement<{ windows: RainWindow[]; drawn: boolean }>).props).toEqual({ windows: [W], drawn: true, at: NOW });
    expect(inWords(on as ReactElement)).toContain(`<strong>${EN}</strong>`);
    // an hour before it starts: not drawn, but the page knows when to
    resetRainWindows();
    vi.setSystemTime(F - 3_600_000);
    const before = await RainBand();
    expect((before as ReactElement<{ windows: RainWindow[]; drawn: boolean }>).props).toEqual({ windows: [W], drawn: false, at: F - 3_600_000 });
    expect(inWords(before as ReactElement)).toBe("");
    // after it ended, and with no warning at all: nothing to see, and the page's browser may still ask for one set later
    resetRainWindows();
    vi.setSystemTime(U);
    expect(inWords((await RainBand()) as ReactElement)).toBe("");
    resetRainWindows();
    vi.stubGlobal("fetch", db([]));
    vi.setSystemTime(NOW);
    const none = (await RainBand()) as ReactElement<{ windows: RainWindow[]; drawn: boolean; at: number }>;
    expect(none.props).toEqual({ windows: [], drawn: false, at: NOW });
    expect(inWords(none)).toBe("");
    // a site that reads none (the browser checks) draws nothing at all
    vi.stubEnv("MM_TEST_SITE_OPEN", "1");
    expect(await RainBand()).toBeNull();
  });
});

describe("a page whose warnings are old asks for them again", () => {
  const NOW = F + 60_000;
  it("once they are over two minutes old, or its clock is wrong", () => {
    expect(RAIN_STALE_MS).toBe(120_000);
    expect(rainStale(NOW, NOW + 120_000)).toBe(false);
    expect(rainStale(NOW, NOW + 120_001)).toBe(true);
    expect(rainStale(NOW, NOW - 300_000)).toBe(true);
  });
  it("reads an answer's warnings, and changes nothing for anything that is not one", () => {
    expect(rainList({ w: [W] })).toEqual([W]);
    expect(rainList({ w: [W, { f: U, u: F }, { f: "x", u: U }, null] })).toEqual([W]);
    expect(rainList({ w: [] })).toEqual([]);
    for (const bad of [null, "w", {}, { ok: false }, { w: "x" }]) expect(rainList(bad)).toBeNull();
  });
  it("GET /api/rain gives them as they are now, for half a minute, and a 503 when nothing could be read", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubEnv("MM_TEST_SITE_OPEN", "");
    const row = (o: Record<string, unknown> = {}) => ({ id: "2026-12-28", status: "open", cancelled_at: null, bike_slots: slots(), ...o });
    let rows: unknown[] = [];
    vi.stubGlobal("fetch", async () => Response.json(rows));
    const first = await rainRoute();
    expect([first.status, first.headers.get("cache-control"), await first.json()]).toEqual([200, "public, max-age=30", { w: [] }]);
    // staff set one: a minute later the same instance answers with it, though it still holds the copy without
    rows = [row()];
    vi.setSystemTime(NOW + 61_000);
    expect(await (await rainRoute()).json()).toEqual({ w: [W] });
    // unreadable, with no copy held: the page keeps what it has
    resetRainWindows();
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 }));
    const down = await rainRoute();
    expect([down.status, down.headers.get("cache-control"), await down.json()]).toEqual([503, "no-store", { ok: false }]);
    resetRainWindows();
    expect(await readRainWindows()).toBeNull();
    expect(await loadRainWindows()).toEqual([]);
  });
});

describe("the rain warning on a booking", () => {
  const JCC = { id: "2026-12-28", session_date: "2026-12-28", day: "Monday", status: "open", title: null, ride_kind: null, event_kind: "regular",
    bike_slots: slots(), open_to_all: true, paid_ride: true, capacity: 40, needs_approval: false, cancelled_at: null };
  const row = (o: Record<string, unknown> = {}) => ticketRow({ id: "b7", session_id: JCC.id, session_date: JCC.session_date, session_day: "Monday", status: "waiting", queue_num: 7, price: 75, paid: false, name: "Sara Khalid", type_preference: "Hybrid", ...o }) as TicketRow;
  const card = (rows: TicketRow[], now: number, o: { session?: Record<string, unknown>; past?: boolean; locale?: string } = {}) => {
    const locale = o.locale ?? "en";
    return inWords(createElement(TicketCard, {
      locale, today: "2026-12-28", rows, session: ticketSession({ ...JCC, ...o.session }) ?? undefined, name: "Corniche Circuit", cue: null, t: serverLocalize(TICKET, locale), gather: "Gathering", start: "Start",
      typeName: (x: string) => x, links: { edit: null, manage: "/bookings", place: null }, now, past: o.past ?? false,
    }), locale);
  };

  it("comes with the ticket's session: its two moments, and none on a session without one, deleted or called off", () => {
    expect(ticketSession(JCC)?.rain).toEqual(W);
    expect(ticketSession({ ...JCC, bike_slots: JSON.stringify({ _time: "21:00 - 23:00" }) })).not.toHaveProperty("rain");
    expect(ticketSession({ ...JCC, status: "deleted" })).not.toHaveProperty("rain");
    expect(ticketSession({ ...JCC, cancelled_at: "2026-12-28T12:00:00.000Z" })).not.toHaveProperty("rain");
  });

  it("is a box on a ticket still ahead while its session's warning is on, a waitlist's too, first in its body", () => {
    for (const html of [card([row()], F), card([row()], U - 1), card([row({ status: "waitlist" })], F + 1)]) {
      expect(html).toContain('<div class="tk-body"><div class="mm-rain mm-rain-card" role="note" data-rain="card">');
      expect(html).toContain(`<strong>${EN}</strong>`);
    }
    const ar = card([row()], F, { locale: "ar" });
    expect(ar).toContain(AR);
    expect(ar).toContain(AR_BODY);
  });

  it("stands under the code and the time, and for the page's band on Bookings when its ticket is drawn whole (2026-12-30)", () => {
    const html = card([row()], F);
    for (const above of ["tk-qr-big", "tk-when-d", "tk-when-p"]) expect(html.indexOf(above), above).toBeLessThan(html.indexOf("mm-rain-card"));
    expect(html.indexOf("tk-qr-big")).toBeGreaterThan(-1);
    // by the page's own rule, so the two come and go together by the clock; a ticket folded in its row leaves the band
    expect(read("components/booking/booking.css")).toContain("main:has(.bk-grid > .tk-card .mm-rain-card) > .mm-rain { display: none; }");
    expect(read("app/[locale]/bookings/page.tsx")).toContain('className="tk-grid bk-grid"');
  });

  it("is not drawn before its start nor after its end", () => {
    expect(card([row()], F - 1)).not.toContain("mm-rain");
    expect(card([row()], U)).not.toContain("mm-rain");
    expect(card([row()], U + 86_400_000)).not.toContain("mm-rain");
  });

  it("is on no ticket of another session, and on none of a session deleted or called off", () => {
    expect(card([row()], F, { session: { bike_slots: JSON.stringify({ _time: "21:00 - 23:00" }) } })).not.toContain("mm-rain");
    expect(card([row()], F, { session: { status: "deleted" } })).not.toContain("mm-rain");
    expect(card([row()], F, { session: { cancelled_at: "2026-12-28T12:00:00.000Z" } })).not.toContain("mm-rain");
  });

  it("is on no past ticket", () => {
    expect(card([row({ status: "done" })], F, { past: true })).not.toContain("mm-rain");
  });

  it("is handed its session's moments, so the browser's clock starts and ends it on a page left open", () => {
    const src = read("components/booking/TicketCard.tsx");
    expect(src).toContain("{!past && s?.rain && now < s.rain.u && <RainWarning card windows={[s.rain]} drawn={rainOn(s.rain, now)} />}");
  });
});
