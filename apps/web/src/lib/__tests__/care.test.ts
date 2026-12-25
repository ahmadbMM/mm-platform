import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type FC, type ReactElement, type ReactNode } from "react";
// The site has no @types/react-dom; this test needs one function of it (as tickets.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import {
  CARE_CAUSES, anyLow, asksGotBooked, careMineOf, cleanCauses, cleanFeedback, cleanSecs, feedbackAnswer, isLowRating, lowestOf, reviewUrl, riderScoreOf,
} from "../care";
import { riderScore } from "../care-server";
import { cleanRating } from "../rating";
import { bizOf } from "../biz";
import { resetMemo } from "../memo";
import { resetSiteContent } from "../site";
import { resetSessionColumns } from "../rides";
import { ticketRow, ticketSession } from "../tickets";
import { POST as rate } from "../../app/api/account/rate/route";
import { GET as pendingGet } from "../../app/api/account/pending-rating/route";
import { POST as feedback } from "../../app/api/feedback/route";
import RatingForm from "../../components/account/RatingForm";
import RiderScore from "../../components/care/RiderScore";
import { CARE_WORDS } from "../../components/care/Care.words";
import TicketCard from "../../components/booking/TicketCard";
import { T as TICKET } from "../../components/booking/tickets.text";
import { TxProvider } from "../../i18n/TxProvider";
import { LOCALE_CODES } from "../../i18n/locales";
import { serverLocalize } from "../../i18n/dicts";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const Tx = TxProvider as FC<{ locale: string; dict: Record<string, string> | null; children?: ReactNode }>;

// Care (the user, 2026-12-03; rentals migration 20261203160000): the website's part - the rating's new questions and keys
// (W01, the same as the booking app's), the feedback page (W03) and the rider score on Experiences (W04). Invented people.
const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
const HEADERS = { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${TOKEN}`, "content-type": "application/json" };
const post = (fn: (r: Request) => Promise<Response>, path: string, body: unknown, headers: Record<string, string> = HEADERS) =>
  fn(new Request(`https://micromobility.sa${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
/** The database: the site's content (biz.public as staff set it) and each function's answer. */
const db = (biz: Record<string, unknown> | null, rpc: Record<string, unknown | (() => Response)>) => vi.fn(async (url: string) => {
  if (url.includes("/rest/v1/site_content")) return json(biz ? [{ key: "biz.public", value: biz }] : []);
  const m = /\/rpc\/([a-z_]+)/.exec(url);
  if (m && m[1] in rpc) { const v = rpc[m[1]]; return typeof v === "function" ? (v as () => Response)() : json(v); }
  return m ? json({ code: "PGRST202", message: "not found" }, 404) : json([]);
});
const rpcBody = (f: ReturnType<typeof vi.fn>, fn: string) => {
  const c = f.mock.calls.find((x) => String((x as unknown[])[0]).includes(`/rpc/${fn}`)) as unknown as [string, RequestInit] | undefined;
  return c ? JSON.parse(String(c[1].body)) : undefined;
};

describe("the plain rules (lib/care.ts)", () => {
  it("keeps known causes once each, in the chips' order", () => {
    expect(CARE_CAUSES).toEqual(["bike_fault", "size", "not_booked", "seat", "waiting", "staff", "other"]);
    expect(cleanCauses(["other", "size", "size", "nope", 3, "bike_fault"])).toEqual(["bike_fault", "size", "other"]);
    expect(cleanCauses("size")).toEqual([]);
  });
  it("takes whole seconds up to a day", () => {
    expect(cleanSecs(41.6)).toBe(42);
    expect(cleanSecs(0)).toBe(0);
    for (const v of [-1, 86_401, NaN, "9", null]) expect(cleanSecs(v)).toBeNull();
  });
  it("calls a score low at or under the line, and a rating low by its lowest as the booking app opens a case", () => {
    expect(anyLow({ service: 7, bike: 6 })).toBe(true);
    expect(anyLow({ service: 7, bike: 7 })).toBe(false);
    expect(anyLow({ service: 7 }, 7)).toBe(true);
    expect(lowestOf("rental", { service: 9, bike: 4 })).toBe(4);
    expect(lowestOf("rental", { service: 5 })).toBe(5);
    // the Saturday ride by its overall score alone
    expect(lowestOf("social", { ride: 3, overall: 8 })).toBe(8);
    expect(isLowRating("social", { ride: 3, overall: 8 })).toBe(false);
    expect(isLowRating("rental", { service: 9, bike: 6 })).toBe(true);
    expect(isLowRating("rental", { service: 9, bike: 6 }, 5)).toBe(false);
  });
  it("asks for the bike booked on a circuit or Petromin night on one of our bikes only", () => {
    expect(asksGotBooked("jcc", false)).toBe(true);
    expect(asksGotBooked("petromin", false)).toBe(true);
    expect(asksGotBooked("jcc", true)).toBe(false);
    expect(asksGotBooked("saturday", false)).toBe(false);
    expect(asksGotBooked(undefined, false)).toBe(false);
  });
  it("takes a Google review link over https only", () => {
    expect(reviewUrl(" https://g.page/r/abc123/review ")).toBe("https://g.page/r/abc123/review");
    for (const v of ["http://g.page/r/x", "javascript:alert(1)", "https://a b", "", null, 3]) expect(reviewUrl(v)).toBeNull();
  });
  it("reads the settings staff set, the defaults otherwise", () => {
    expect(bizOf(null)).toMatchObject({ careLow: 6, googleReviewUrl: null });
    expect(bizOf({ "biz.public": { care_low: 5, google_review_url: "https://maps.app.goo.gl/abc" } })).toMatchObject({ careLow: 5, googleReviewUrl: "https://maps.app.goo.gl/abc" });
    expect(bizOf({ "biz.public": { care_low: 10, google_review_url: "ftp://x" } })).toMatchObject({ careLow: 6, googleReviewUrl: null });
    expect(bizOf({ "biz.public": { care_low: 5.5 } }).careLow).toBe(6);
  });
});

describe("the rating's new keys (W01)", () => {
  it("stores causes under a low score only, got_booked when answered, and secs", () => {
    const low = cleanRating({ entryId: "q1", form: "rental", s: { service: 9, bike: 5 }, why: { bike: "Chain fell off" }, causes: ["bike_fault", "nope"], gotBooked: false, secs: 37 });
    expect(low?.patch.rating_detail).toEqual({ form: "rental", s: { service: 9, bike: 5 }, why: { bike: "Chain fell off" }, causes: ["bike_fault"], got_booked: false, secs: 37 });
    const high = cleanRating({ entryId: "q1", form: "rental", s: { service: 9, bike: 8 }, why: {}, causes: ["seat"], gotBooked: "yes", secs: -4 });
    expect(high?.patch.rating_detail).toEqual({ form: "rental", s: { service: 9, bike: 8 }, why: {} });
    // the line staff set: 8 is low when care_low is 8
    expect(cleanRating({ entryId: "q1", form: "rental", s: { service: 9, bike: 8 }, why: {}, causes: ["seat"] }, 8, 8)?.patch.rating_detail?.causes).toEqual(["seat"]);
    expect(cleanRating({ entryId: "q1", form: "rental", s: { service: 9, bike: 8 }, why: {}, causes: ["seat"] }, 8, 7)?.patch.rating_detail?.causes).toBeUndefined();
  });
});

describe("api/account/rate and pending-rating", () => {
  beforeEach(() => { resetSiteContent(); resetSessionColumns(); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("writes the causes, the bike booked and the seconds into rating_detail", async () => {
    const f = db({ care_low: 6 }, { customer_booking_update: true });
    vi.stubGlobal("fetch", f);
    const res = await post(rate, "/api/account/rate", { entryId: "q1abcdef", form: "rental", s: { service: 4, bike: 9 }, why: { service: "We waited forty minutes" }, causes: ["waiting", "staff"], gotBooked: true, secs: 52 });
    expect(await res.json()).toEqual({ ok: true });
    expect(rpcBody(f, "customer_booking_update").p_patch.rating_detail).toEqual({
      form: "rental", s: { service: 4, bike: 9 }, why: { service: "We waited forty minutes" }, causes: ["waiting", "staff"], got_booked: true, secs: 52,
    });
  });

  const done = { id: "q1", session_id: "2026-11-30", session_date: "2026-11-30", status: "done", queue_num: 1, type_preference: "Road", rating_exp: null, rating_bike: null, rating_detail: null };
  const jcc = { id: "2026-11-30", session_date: "2026-11-30", event_kind: null, ride_kind: null, needs_approval: null, hide_queue: null, bike_slots: '{"_time":"21:00 - 23:00"}', meet_url: null, paid_ride: null, open_to_all: null, status: "closed", title: null, location: null };
  const get = async () => (await (await pendingGet(new Request("https://micromobility.sa/api/account/pending-rating?locale=en", { headers: HEADERS }))).json()).pending;

  it("hands the pop-up the low line, the bike question on a circuit night with our bike, and the Google link", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url.includes("/rest/v1/site_content") ? json([{ key: "biz.public", value: { care_low: 5, google_review_url: "https://g.page/r/mm/review" } }])
        : url.includes("/rpc/my_bookings") ? json([done]) : url.includes("/rpc/list_sessions?") ? json([jcc]) : json([])));
    expect(await get()).toMatchObject({ entryId: "q1", form: "rental", careLow: 5, askBooked: true, googleReviewUrl: "https://g.page/r/mm/review" });
  });
  it("asks nothing about the bike booked on the rider's own bike, and has no link while staff set none", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url.includes("/rpc/my_bookings") ? json([{ ...done, type_preference: "Own" }]) : url.includes("/rpc/list_sessions?") ? json([jcc]) : json([])));
    expect(await get()).toMatchObject({ careLow: 6, askBooked: false, googleReviewUrl: null });
  });
});

describe("the rating form (W01)", () => {
  const draw = (o: Record<string, unknown>, locale = "en") =>
    renderToStaticMarkup(createElement(Tx, { locale, dict: null }, createElement(RatingForm, { entryId: "q1", form: "rental", noBike: false, onRated: () => {}, ...o })));
  it("asks whether the rider got the bike they booked only when told to, and no causes before a low score", () => {
    expect(draw({ askBooked: true })).toContain("Did you get the bike you booked?");
    expect(draw({ askBooked: true }, "ar")).toContain("هل استلمت الدراجة التي حجزتها؟");
    expect(draw({})).not.toContain("Did you get the bike you booked?");
    expect(draw({ askBooked: true })).not.toContain("What went wrong?");
  });
});

describe("the feedback page's send (W03)", () => {
  const TODAY = "2026-12-03";
  const ok = { name: "Lina Haddad", phone: "+966500000123", date: "2026-12-02", kind: "circuit", score: 4, causes: ["waiting", "nope"], text: "  The queue was long.  ", lang: "fr" };
  it("checks each field in the form's order", () => {
    expect(cleanFeedback(ok, TODAY)).toEqual({ p: { name: "Lina Haddad", phone: "+966500000123", ride_date: "2026-12-02", kind: "circuit", score: 4, causes: ["waiting"], text: "The queue was long.", lang: "fr" } });
    expect(cleanFeedback({ ...ok, name: " L " }, TODAY)).toEqual({ error: "name" });
    expect(cleanFeedback({ ...ok, name: "12345" }, TODAY)).toEqual({ error: "name" });
    expect(cleanFeedback({ ...ok, phone: "0500000123" }, TODAY)).toEqual({ error: "phone" });
    expect(cleanFeedback({ ...ok, kind: "saturday" }, TODAY)).toEqual({ error: "kind" });
    expect(cleanFeedback({ ...ok, date: "2026-12-04" }, TODAY)).toEqual({ error: "date" });
    expect(cleanFeedback({ ...ok, date: "3 Dec" }, TODAY)).toEqual({ error: "date" });
    expect(cleanFeedback({ ...ok, date: "2026-02-30" }, TODAY)).toEqual({ error: "date" }); // a day the month does not have
    expect(cleanFeedback({ ...ok, score: 11 }, TODAY)).toEqual({ error: "score" });
    expect(cleanFeedback({ ...ok, score: 0 }, TODAY)).toEqual({ error: "score" });
  });
  it("needs no date, drops the causes above the low line, and keeps the text to 1000", () => {
    const r = cleanFeedback({ ...ok, date: "", score: 9, text: "x".repeat(1200), lang: "xx-YY" }, TODAY);
    expect(r).toMatchObject({ p: { ride_date: null, score: 9, causes: [], lang: "en" } });
    expect("p" in r && r.p.text.length).toBe(1000);
    expect(cleanFeedback({ ...ok, score: 7 }, TODAY, 7)).toMatchObject({ p: { causes: ["waiting"] } });
  });
  it("thanks 'limit' like 'ok'", () => {
    expect(feedbackAnswer("ok")).toBe("ok");
    expect(feedbackAnswer("limit")).toBe("ok");
    expect(feedbackAnswer("bad")).toBe("bad");
    expect(feedbackAnswer(null)).toBeNull();
  });

  describe("api/feedback", () => {
    beforeEach(() => { resetSiteContent(); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
    const H = { origin: "https://micromobility.sa", "content-type": "application/json" };
    const body = { ...ok, date: "" };
    it("sends the checked form to public_feedback_send, no account needed", async () => {
      const f = db(null, { public_feedback_send: "ok" });
      vi.stubGlobal("fetch", f);
      const res = await post(feedback, "/api/feedback", body, H);
      expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
      expect(rpcBody(f, "public_feedback_send")).toEqual({ p: { name: "Lina Haddad", phone: "+966500000123", ride_date: null, kind: "circuit", score: 4, causes: ["waiting"], text: "The queue was long.", lang: "fr" } });
    });
    it("thanks a day's limit, says check the details on 'bad', and fails without the function", async () => {
      vi.stubGlobal("fetch", db(null, { public_feedback_send: "limit" }));
      expect(await (await post(feedback, "/api/feedback", body, H)).json()).toEqual({ ok: true });
      vi.stubGlobal("fetch", db(null, { public_feedback_send: "bad" }));
      expect(await (await post(feedback, "/api/feedback", body, H)).json()).toEqual({ ok: false, error: "bad" });
      vi.stubGlobal("fetch", db(null, {}));
      const gone = await post(feedback, "/api/feedback", body, H);
      expect([gone.status, await gone.json()]).toEqual([502, { ok: false, error: "generic" }]);
    });
    it("refuses another site and a form with a problem without calling the database", async () => {
      const f = db(null, { public_feedback_send: "ok" });
      vi.stubGlobal("fetch", f);
      expect((await post(feedback, "/api/feedback", body, { ...H, origin: "https://evil.example" })).status).toBe(403);
      const bad = await post(feedback, "/api/feedback", { ...body, phone: "123" }, H);
      expect([bad.status, await bad.json()]).toEqual([400, { ok: false, error: "phone" }]);
      expect(rpcBody(f, "public_feedback_send")).toBeUndefined();
    });
  });
});

describe("the rider score (W04)", () => {
  beforeEach(() => { resetMemo("care:"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); resetMemo("care:"); });
  it("reads the percent and the count, and hides under 30 ratings or with nothing", () => {
    expect(riderScoreOf({ pct: 91.6, n: 140 })).toEqual({ pct: 92, n: 140 });
    expect(riderScoreOf([{ pct: 88, n: 30 }])).toEqual({ pct: 88, n: 30 });
    for (const v of [null, {}, { pct: 90, n: 29 }, { pct: 120, n: 50 }, "90"]) expect(riderScoreOf(v)).toBeNull();
  });
  it("is read once an hour from public_rider_score, null on a database without it", async () => {
    const f = db(null, { public_rider_score: { pct: 93, n: 212 } });
    vi.stubGlobal("fetch", f);
    expect(await riderScore()).toEqual({ pct: 93, n: 212 });
    expect(await riderScore()).toEqual({ pct: 93, n: 212 });
    expect(f.mock.calls.filter((c) => String((c as unknown[])[0]).includes("public_rider_score"))).toHaveLength(1);
    resetMemo("care:");
    vi.stubGlobal("fetch", db(null, {}));
    expect(await riderScore()).toBeNull();
    resetMemo("care:");
    vi.stubGlobal("fetch", db(null, { public_rider_score: null }));
    expect(await riderScore()).toBeNull();
  });
  it("says it in the page's language, and nothing without a score", () => {
    expect(renderToStaticMarkup(createElement(RiderScore, { score: { pct: 93, n: 212 }, locale: "en", className: "x" }))).toContain("93% of riders gave us 9 or 10 last month · from 212 ratings");
    expect(renderToStaticMarkup(createElement(RiderScore, { score: { pct: 93, n: 212 }, locale: "ar", className: "x" }))).toContain("93% من الراكبين");
    expect(renderToStaticMarkup(createElement(RiderScore, { score: null, locale: "en", className: "x" }))).toBe("");
  });
});

describe("the rider's next ticket (customer_care_mine)", () => {
  it("takes the latest case with a promise or an unused code", () => {
    expect(careMineOf([
      { reply: "Sorry", replied_at: "2026-11-20T10:00:00Z", remedy: "half", remedy_code: "CR2ABCDE", promise: null },
      { reply: "Sorry again", replied_at: "2026-12-01T10:00:00Z", remedy: "hold", remedy_code: null, promise: "Hold a Road M" },
    ])).toEqual({ promise: "Hold a Road M", code: null, remedy: "hold" });
    expect(careMineOf({ rows: [{ remedy: "free", remedy_code: "CR9XYZ23", promise: "" }] })).toEqual({ promise: null, code: "CR9XYZ23", remedy: "free" });
    // a used code, a reply alone or nothing: no line
    expect(careMineOf([{ remedy: "half", remedy_code: "CR2ABCDE", remedy_used_at: "2026-12-01T10:00:00Z" }])).toBeNull();
    expect(careMineOf([{ reply: "Thanks for telling us" }])).toBeNull();
    expect(careMineOf(null)).toBeNull();
  });
  it("is drawn on the ticket handed it", () => {
    const s = ticketSession({ id: "2099-03-01", session_date: "2099-03-01", event_kind: null, ride_kind: null, needs_approval: null, hide_queue: null, bike_slots: '{"_time":"21:00 - 23:00"}', meet_url: null, paid_ride: null })!;
    const row = ticketRow({ id: "q1abcdef", session_id: s.id, session_date: s.date, session_day: "Sunday", status: "waiting", queue_num: 4, price: 75, paid: true, name: "Ann", type_preference: "Road" })!;
    const card = (care: unknown, locale = "en") => renderToStaticMarkup(createElement(TicketCard, {
      locale, today: "2099-02-20", rows: [row], session: s, name: "Circuit night", cue: null, t: serverLocalize(TICKET, locale), gather: "Gathering", start: "Start", typeName: (x: string) => x,
      links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-02-20T10:00:00Z"), care: care as never,
    }));
    const html = card({ promise: "Hold a Road M", code: "CR2ABCDE", remedy: "half" });
    expect(html).toContain('class="tk-line tk-care"');
    expect(html).toContain("From our team");
    expect(html).toContain("Hold a Road M");
    expect(html).toMatch(/Code <bdi[^>]*>CR2ABCDE<\/bdi>: half price/);
    expect(card({ promise: null, code: "CR2ABCDE", remedy: "free" })).toContain(": a free ride");
    expect(card(null)).not.toContain("tk-care");
  });
});

describe("the words", () => {
  it("are there in every language the site speaks, with their placeholders", () => {
    const keys = (o: unknown, p = ""): string[] => Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    const en = keys(CARE_WORDS.en).sort();
    for (const l of LOCALE_CODES) {
      const w = CARE_WORDS[l as keyof typeof CARE_WORDS];
      expect(keys(w).sort(), l).toEqual(en);
      for (const k of en) {
        const v = k.split(".").reduce<unknown>((o, x) => (o as Record<string, unknown>)[x], w) as string;
        expect(v.trim(), `${l} ${k}`).not.toBe("");
      }
      for (const k of ["codeHalf", "codeFree"] as const) expect(w[k].split("{0}"), `${l} ${k}`).toHaveLength(2);
      expect(w.score.includes("{0}") && w.score.includes("{1}"), l).toBe(true);
      expect(w.google, l).toContain(l === "ar" ? "مايكروموبيليتي" : "MicroMobility");
    }
  });
});
