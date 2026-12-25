import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WALLET_ORIGIN, cleanRating, formOf, isRated, isRun, pendingRating, questionKeys, ratingErrors, relayStatus, rgLowFor, unratedRides, bfRateOf, cleanBf, withBf } from "../rating";
import { ticketSession } from "../tickets";
import { resetSessionColumns } from "../rides";
import { POST as rate } from "../../app/api/account/rate/route";
import { GET as pendingGet } from "../../app/api/account/pending-rating/route";
import { GET as walletReady, POST as wallet } from "../../app/api/google-wallet/route";
import { resetSiteContent } from "../site";
import { createElement, type FC, type ReactElement, type ReactNode } from "react";
// The site has no @types/react-dom; this test needs one function of it.
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import RatingForm from "../../components/account/RatingForm";
import { RATING_WORDS } from "../../components/account/RatingForm.words";
import { TxProvider } from "../../i18n/TxProvider";
import de from "../../i18n/tx/de.json";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const Tx = TxProvider as FC<{ locale: string; dict: Record<string, string> | null; children?: ReactNode }>;

// The post-ride rating and the Google Wallet pass, as the account page offers them: what the
// browser sends is checked as the database checks rating_detail, the account cookie supplies the
// id and token, and the ride to rate is the one the booking app would force.
const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
const HEADERS = { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${TOKEN}`, "content-type": "application/json" };
const post = (fn: (r: Request) => Promise<Response>, path: string, body: unknown, headers: Record<string, string> = HEADERS) =>
  fn(new Request(`https://micromobility.sa${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

const SOCIAL = { ride: 9, ride_checkin: 10, ride_staff: 9, ride_bike: 7, ride_route: 10, breakfast: 6, bf_restaurant: 9, bf_atmosphere: 9, bf_food: 5, bf_service: 9, overall: 9 };

describe("the questions", () => {
  it("asks by the kind of ride, without the bike or the breakfast when they do not apply", () => {
    expect(formOf("saturday")).toBe("social");
    for (const k of ["jcc", "petromin", "swim", "workshop", "event", "snd96", "runher", null, undefined]) expect(formOf(k)).toBe("rental");
    expect(questionKeys("rental")).toEqual(["service", "bike"]);
    expect(questionKeys("rental", { noBike: true })).toEqual(["service"]);
    // Run for Her has no bike (its ticket session's bikes is false), so its form never asks about one
    expect(questionKeys(formOf("runher"), { noBike: !ticketSession({ id: "r", session_date: "2099-10-17", event_kind: "community", ride_kind: "runher", needs_approval: false })!.bikes })).toEqual(["service"]);
    // Victory Lap (2026-10-17) has no bike either: the rental's form without the bike question, as the booking app asks it
    expect(formOf("vlap")).toBe("rental");
    expect(questionKeys(formOf("vlap"), { noBike: !ticketSession({ id: "v", session_date: "2099-10-26", event_kind: "community", ride_kind: "vlap", needs_approval: false, paid_ride: true })!.bikes })).toEqual(["service"]);
    expect(isRun("vlap", "2099-10-26-vl")).toBe(false); // a race, not Run for Her's run
    // the Saturday ride (2026-11-18): four questions, the bike its own; a low ride or breakfast opens its parts
    expect(questionKeys("social")).toEqual(["ride", "ride_bike", "breakfast", "overall"]);
    expect(questionKeys("social", { s: SOCIAL })).toEqual(["ride", "ride_bike", "breakfast", "bf_restaurant", "bf_atmosphere", "bf_food", "bf_service", "overall"]); // breakfast 6
    expect(questionKeys("social", { s: { ...SOCIAL, ride: 8 } })).toEqual(["ride", "ride_checkin", "ride_staff", "ride_route", "ride_bike", "breakfast", "bf_restaurant", "bf_atmosphere", "bf_food", "bf_service", "overall"]);
    expect(questionKeys("social", { s: { ...SOCIAL, ride: 8 }, low: 6 })).toEqual(["ride", "ride_bike", "breakfast", "bf_restaurant", "bf_atmosphere", "bf_food", "bf_service", "overall"]); // an 8 is not low at 6
    expect(questionKeys("social", { noBike: true, skipBf: true })).toEqual(["ride", "overall"]);
    expect(questionKeys("social", { noBike: true, skipBf: true, s: { ride: 5 } })).toEqual(["ride", "ride_checkin", "ride_staff", "ride_route", "overall"]);
  });
  it("wants every score, and a reason for 8 or under", () => {
    expect(ratingErrors(["service", "bike"], { service: 9 }, {})).toEqual({ bike: "pick" });
    expect(ratingErrors(["service", "bike"], { service: 8, bike: 10 }, { service: "  " })).toEqual({ service: "why" });
    expect(ratingErrors(["service", "bike"], { service: 8, bike: 10 }, { service: "Slow desk" })).toEqual({});
  });
});

describe("cleanRating", () => {
  it("keeps a rental rating as the booking app writes one: service and bike, rating_exp its service; a stale page's experience drops", () => {
    expect(cleanRating({ entryId: "q1abcdef", form: "rental", s: { service: 9, bike: 5, experience: 10, extra: 3 }, why: { bike: " Brakes squeaked \u0007 ", service: "ignored: a 9 has no reason" }, note: " Great night " })).toEqual({
      entryId: "q1abcdef",
      patch: { rating_bike: 5, rating_exp: 9, feedback: "Great night", rating_detail: { form: "rental", s: { service: 9, bike: 5 }, why: { bike: "Brakes squeaked" } } },
    });
    // on their own bike, or a pool session: no bike question
    expect(cleanRating({ entryId: "q1", form: "rental", s: { service: 10 }, why: {} })!.patch).toEqual({ rating_bike: null, rating_exp: 10, feedback: null, rating_detail: { form: "rental", s: { service: 10 }, why: {} } });
  });
  it("keeps a social ride's rating, the breakfast skipped or not", () => {
    const why = { ride_bike: "Seat too low", breakfast: "Crowded", bf_food: "Cold" };
    // a 9 ride: its check-in, staff and route were not asked, so a page that still sends them has them dropped
    const asked = Object.fromEntries(Object.entries(SOCIAL).filter(([k]) => !["ride_checkin", "ride_staff", "ride_route"].includes(k)));
    expect(cleanRating({ entryId: "q2", form: "social", s: SOCIAL, why })!.patch).toEqual({ rating_bike: 7, rating_exp: 9, feedback: null, rating_detail: { form: "social", s: asked, why } });
    const skipped = cleanRating({ entryId: "q2", form: "social", s: { ...SOCIAL, breakfast: 2 }, why: { ride_bike: "Seat" }, skipBf: true })!.patch.rating_detail!;
    expect(skipped.skip_bf).toBe(true);
    expect(Object.keys(skipped.s)).toEqual(["ride", "ride_bike", "overall"]);
    // a happy rider's four answers are the whole rating
    const happy = { ride: 10, ride_bike: 10, breakfast: 9, overall: 10 };
    expect(cleanRating({ entryId: "q2", form: "social", s: happy, why: {} })!.patch).toEqual({ rating_bike: 10, rating_exp: 10, feedback: null, rating_detail: { form: "social", s: happy, why: {} } });
    // a low ride must have its parts, each low one with its reason
    const low = { ride: 6, ride_bike: 10, breakfast: 10, overall: 9 };
    expect(cleanRating({ entryId: "q2", form: "social", s: low, why: { ride: "Slow" } })).toBeNull();
    expect(cleanRating({ entryId: "q2", form: "social", s: { ...low, ride_checkin: 10, ride_staff: 10, ride_route: 5 }, why: { ride: "Slow" } })).toBeNull();
    expect(cleanRating({ entryId: "q2", form: "social", s: { ...low, ride_checkin: 10, ride_staff: 10, ride_route: 5 }, why: { ride: "Slow", ride_route: "Too long" } })!.patch.rating_detail!.s)
      .toEqual({ ...low, ride_checkin: 10, ride_staff: 10, ride_route: 5 });
  });
  it("refuses a rating that is not whole", () => {
    const ok = { entryId: "q1", form: "rental", s: { service: 9 }, why: {} };
    expect(cleanRating(ok)).not.toBeNull();
    for (const bad of [
      null, {}, { ...ok, entryId: "q;1" }, { ...ok, form: "party" },
      { ...ok, s: { bike: 9 } }, // no service
      { ...ok, s: { service: 11 } }, { ...ok, s: { service: 2.5 } }, { ...ok, s: { service: "9" } },
      { ...ok, s: { service: 6 } }, // 6 or under with no reason (a rental)
      { ...ok, s: { service: 6 }, why: { service: "   " } },
      { entryId: "q2", form: "social", s: { ...SOCIAL, breakfast: undefined }, why: { ride_bike: "a", bf_food: "b" } }, // breakfast not skipped, not scored
    ]) expect(cleanRating(bad)).toBeNull();
    const long = cleanRating({ ...ok, s: { service: 3 }, why: { service: "x".repeat(400) }, note: "y".repeat(1200) })!.patch;
    expect(long.rating_detail!.why.service).toHaveLength(300);
    expect(long.feedback).toHaveLength(1000);
  });
  it("asks why of a rental only at 6 or under, of the Saturday ride at the setting (the booking app's _rgLow, 2026-10-11)", () => {
    expect(rgLowFor("rental")).toBe(6);
    expect(rgLowFor("rental", 4)).toBe(4);
    expect(rgLowFor("social")).toBe(8);
    expect(cleanRating({ entryId: "q1", form: "rental", s: { service: 7, bike: 8 }, why: { bike: "dropped: no box for an 8" } })!.patch.rating_detail!.why).toEqual({});
    expect(cleanRating({ entryId: "q2", form: "social", s: { ...SOCIAL, ride_bike: 8 }, why: { breakfast: "Crowded", bf_food: "Cold" } })).toBeNull();
  });
  it("still takes a rating from a page drawn before the detailed one", () => {
    expect(cleanRating({ entryId: "q1abcdef", exp: 9, bike: 7, tags: ["route"], note: "Thanks" })).toEqual({ entryId: "q1abcdef", patch: { rating_exp: 9, rating_bike: 7, feedback: "Thanks" } });
    expect(cleanRating({ entryId: "q1", exp: 0 })).toBeNull();
  });
});

describe("the ride to rate", () => {
  const row = (id: string, date: string, extra: Record<string, unknown> = {}) => ({ id, session_id: `s-${date}`, session_date: date, status: "done", queue_num: 1, type_preference: "Road", ...extra });
  it("counts a night rated once any of its rows is", () => {
    expect(isRated({ rating_exp: 8 })).toBe(true);
    expect(isRated({ rating_bike: 3, rating_exp: null })).toBe(true);
    expect(isRated({ rating_detail: { form: "rental" } })).toBe(true);
    expect(isRated({ rating_exp: null, rating_bike: null, rating_detail: null })).toBe(false);
    // from RATE_FROM on, a quick score with tags (the old form) is not a rating: the full form asks again
    expect(isRated({ session_date: "2026-10-03", rating_exp: 10, rating_bike: 10, rating_tags: ["route", "fun"] })).toBe(false);
    expect(isRated({ session_date: "2026-09-26", rating_exp: 10 })).toBe(true);
    expect(isRated({ session_date: "2026-10-03", rating_exp: 10, rating_detail: { form: "social" } })).toBe(true);
  });
  it("forces the oldest unrated ride from the day it went live, one per night, on its first rider", () => {
    const rows = [
      row("old", "2026-09-26"),
      row("p2", "2026-10-04", { queue_num: 5, type_preference: "Own" }), row("p1", "2026-10-04", { queue_num: 4, type_preference: "Own" }),
      row("r1", "2026-10-03", { rating_exp: 9, rating_detail: { form: "rental" } }), row("r2", "2026-10-03", { queue_num: 2 }),
      row("w", "2026-10-05", { status: "waiting" }),
      row("future", "2026-10-09"),
    ];
    expect(pendingRating(rows, "2026-10-08")).toEqual({ entryId: "p1", sessionId: "s-2026-10-04", date: "2026-10-04", ownBike: true });
    expect(unratedRides(rows, "2026-10-08").map((r) => r.entryId)).toEqual(["old", "p1"]);
    expect(pendingRating([row("old", "2026-09-26")], "2026-10-08")).toBeNull();
    expect(pendingRating([row("a", "2026-10-04"), row("b", "2026-10-04", { type_preference: "Own", queue_num: 2 })], "2026-10-08")!.ownBike).toBe(false);
  });
});

describe("api/account/rate", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("writes the rating through customer_booking_update with the cookie's id and token", async () => {
    const f = vi.fn(async () => json(true));
    vi.stubGlobal("fetch", f);
    const res = await post(rate, "/api/account/rate", { entryId: "q1abcdef", form: "rental", s: { service: 9, bike: 6 }, why: { bike: "Gears slipped" }, note: "Thanks" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    // the site's content is read first (the booking app's rg_low, lib/biz.ts), then the rating written
    const [url, init] = f.mock.calls.find((c) => String((c as unknown[])[0]).includes("/rpc/")) as unknown as [string, RequestInit];
    expect(url).toBe("https://example.supabase.co/rest/v1/rpc/customer_booking_update");
    expect(JSON.parse(String(init.body))).toEqual({ p_id: "c1", p_token: TOKEN, p_entry_id: "q1abcdef", p_patch: {
      rating_bike: 6, rating_exp: 9, feedback: "Thanks", rating_detail: { form: "rental", s: { service: 9, bike: 6 }, why: { bike: "Gears slipped" } },
    } });
  });
  it("refuses another site, a missing cookie and a malformed rating without touching the database", async () => {
    const f = vi.fn(async () => json(true));
    vi.stubGlobal("fetch", f);
    const ok = { entryId: "q1", form: "rental", s: { service: 9 } };
    expect((await post(rate, "/api/account/rate", ok, { ...HEADERS, origin: "https://evil.example" })).status).toBe(403);
    expect((await post(rate, "/api/account/rate", ok, { origin: HEADERS.origin })).status).toBe(401);
    expect((await post(rate, "/api/account/rate", { ...ok, s: { service: 4 } })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", vi.fn(async () => json(false)));
    expect((await post(rate, "/api/account/rate", ok)).status).toBe(409);
    vi.stubGlobal("fetch", vi.fn(async () => json({ message: "token mismatch" }, 400)));
    expect(await (await post(rate, "/api/account/rate", ok)).json()).toEqual({ ok: false, error: "signin" });
  });
  it("says a session that ended meanwhile, for the ride and for the restaurant alone, so the form keeps what was typed", async () => {
    const ok = { entryId: "q1", form: "rental", s: { service: 9 } };
    /** The database's "no" to the rating, and what customer_profile then has for the account. */
    const told = async (profile: Response) => {
      vi.stubGlobal("fetch", vi.fn(async (url: string) => String(url).includes("/rpc/customer_profile") ? profile.clone() : json(false)));
      const r = await post(rate, "/api/account/rate", ok);
      return [r.status, ((await r.json()) as { error: string }).error];
    };
    expect(await told(json([]))).toEqual([401, "signin"]);
    expect(await told(json([{ id: "c1", name: "Sara" }]))).toEqual([409, "refused"]);
    expect(await told(json(null, 503))).toEqual([502, "generic"]);
  });
  it("names the database's refusals of a booking change, each with its own words", async () => {
    const ok = { entryId: "q1", form: "rental", s: { service: 9 } };
    vi.stubGlobal("fetch", vi.fn(async () => json({ code: "P0001", message: "WAIVER_OUTDATED" }, 400)));
    const old = await post(rate, "/api/account/rate", ok);
    expect([old.status, await old.json()]).toEqual([409, { ok: false, error: "outdated" }]);
    vi.stubGlobal("fetch", vi.fn(async () => json({ code: "P0001", message: "PAID_MOVE" }, 400)));
    expect(await (await post(rate, "/api/account/rate", ok)).json()).toEqual({ ok: false, error: "paid_move" });
    for (const w of Object.values(RATING_WORDS)) expect([w.errors.outdated, w.errors.paid_move].every((x) => x.trim().length > 10)).toBe(true);
  });
});

describe("api/google-wallet", () => {
  beforeEach(() => { resetSiteContent(); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("GET ?ready asks the booking app whether a pass can be made, and sends nothing personal", async () => {
    const off = vi.fn(async (url: string) => json(url.endsWith("?ready") ? { ok: false, skipped: "google wallet not configured" } : {}, 501));
    vi.stubGlobal("fetch", off);
    const no = await walletReady(new Request("https://micromobility.sa/api/google-wallet?ready"));
    expect([no.status, await no.json()]).toEqual([501, { ok: false }]);
    expect(off.mock.calls.map((c) => String(c[0]))).toEqual(["https://experiences.micromobility.sa/api/google-wallet?ready"]);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => json({ ok: url.endsWith("?ready") })));
    const yes = await walletReady(new Request("https://micromobility.sa/api/google-wallet?ready"));
    expect([yes.status, await yes.json()]).toEqual([200, { ok: true }]);
    expect((await walletReady(new Request("https://micromobility.sa/api/google-wallet"))).status).toBe(405);
  });
  it("asks the booking app's own origin for the pass, with the cookie's id and token, and hands the save link back", async () => {
    expect(WALLET_ORIGIN).toBe("https://experiences.micromobility.sa");
    // an address staff set in the site's content never receives the token
    const f = vi.fn(async (url: string) => (url.includes("site_content") ? json([{ key: "site.links.booking", value: { href: "https://elsewhere.example/" } }]) : json({ ok: true, url: "https://pay.google.com/gp/v/save/eyJ" })));
    vi.stubGlobal("fetch", f);
    const res = await post(wallet, "/api/google-wallet", { bookingId: "q1abcdef", groupIds: ["q1abcdef", "q2abcdef", "bad;id"] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, url: "https://pay.google.com/gp/v/save/eyJ" });
    expect(f.mock.calls.map((c) => String(c[0]))).toEqual(["https://experiences.micromobility.sa/api/google-wallet"]);
    const call = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(call[1].body))).toEqual({ customerId: "c1", token: TOKEN, bookingId: "q1abcdef", groupIds: ["q1abcdef", "q2abcdef"] });
  });
  it("passes a 501 (not set up) and a 409 (not confirmed) on, and never a link elsewhere", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("site_content") ? json([]) : json({ ok: false, skipped: "google wallet not configured" }, 501))));
    expect((await post(wallet, "/api/google-wallet", { bookingId: "q1abcdef" })).status).toBe(501);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("site_content") ? json([]) : json({ ok: false, error: "not confirmed" }, 409))));
    const nc = await post(wallet, "/api/google-wallet", { bookingId: "q1abcdef" });
    expect(nc.status).toBe(409);
    expect(await nc.json()).toEqual({ ok: false, error: "not confirmed" });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("site_content") ? json([]) : json({ ok: true, url: "https://evil.example/save" }))));
    expect(await (await post(wallet, "/api/google-wallet", { bookingId: "q1abcdef" })).json()).toEqual({ ok: false });
  });
  it("answers a booking-app status that cannot carry a body (204) as a 502, not a crash", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("site_content") ? json([]) : new Response(null, { status: 204 }))));
    const res = await post(wallet, "/api/google-wallet", { bookingId: "q1abcdef" });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false });
    expect([200, 409, 501, 599].map(relayStatus)).toEqual([200, 409, 501, 599]);
    expect([204, 205, 304, 0, 101].map(relayStatus)).toEqual([502, 502, 502, 502, 502]);
  });
  it("refuses another site, a missing cookie and a bad id", async () => {
    const f = vi.fn(async () => json({}));
    vi.stubGlobal("fetch", f);
    expect((await post(wallet, "/api/google-wallet", { bookingId: "q1" }, { ...HEADERS, origin: "https://evil.example" })).status).toBe(403);
    expect((await post(wallet, "/api/google-wallet", { bookingId: "q1" }, { origin: HEADERS.origin })).status).toBe(401);
    expect((await post(wallet, "/api/google-wallet", { bookingId: "q 1" })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("the breakfast box's sharing line", () => {
  const SHARE = "Your breakfast answers may be shared with the restaurant, without your name.";
  const draw = (form: "social" | "rental", locale = "en", dict: Record<string, string> | null = null) =>
    renderToStaticMarkup(createElement(Tx, { locale, dict }, createElement(RatingForm, { entryId: "q1", form, noBike: false, onRated: () => {} })));

  it("sits under the Breakfast heading of the social ride's form, once", () => {
    const html = draw("social");
    expect(html.split(SHARE)).toHaveLength(2);
    // right after the breakfast question's own label, before its scale and its sub-questions
    expect(html).toMatch(/id="rg[^"]*-q1-breakfast-l">Breakfast<\/div><p class="rg-share">Your breakfast answers may be shared/);
    expect(html).not.toContain("-q1-bf_restaurant"); // the parts wait for a low breakfast (2026-11-18)
    expect(html).not.toContain("-q1-ride_checkin");
    expect(html).toContain("-q1-ride_bike-l"); // the bike is a question of its own
    expect(html).not.toMatch(/rg-sub/);
  });
  it("is not on a rental's form", () => {
    expect(draw("rental")).not.toContain("rg-share");
  });
  it("gives each form on the page its own ids, the same ride's twice included (the pop-up and a card)", () => {
    const one = () => createElement(RatingForm, { entryId: "q1", form: "rental", noBike: false, onRated: () => {} });
    const html = renderToStaticMarkup(createElement(Tx, { locale: "en", dict: null }, one(), one()));
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(2);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("speaks the page's language", () => {
    expect(draw("social", "ar")).toContain("قد نشارك إجاباتك عن الإفطار مع المطعم، دون ذكر اسمك.");
    expect(draw("social", "de", de)).toContain((de as Record<string, string>)[SHARE]);
    expect((de as Record<string, string>)[SHARE]).toBeTruthy();
  });
});

describe("the breakfast box names the restaurant (2026-10-05)", () => {
  const draw = (restaurant: string | null | undefined, locale = "en", form: "social" | "rental" = "social") =>
    renderToStaticMarkup(createElement(Tx, { locale, dict: null }, createElement(RatingForm, { entryId: "q1", form, noBike: false, restaurant, onRated: () => {} })));
  const heading = (html: string) => /id="rg[^"]*-q1-breakfast-l">(.*?)<\/div>/.exec(html)?.[1];

  it("says where the ride's breakfast was, the name in its own direction and as text", () => {
    expect(heading(draw("Bean Box"))).toBe("Breakfast at <bdi>Bean Box</bdi>");
    expect(heading(draw("<b>Cafe & Co</b>"))).toBe("Breakfast at <bdi>&lt;b&gt;Cafe &amp; Co&lt;/b&gt;</bdi>");
    // the question keeps its own sub-questions and sharing line
    expect(draw("Bean Box")).toMatch(/<\/bdi><\/div><p class="rg-share">/);
  });
  it("stays Breakfast without one", () => {
    for (const r of [undefined, null, ""]) expect(heading(draw(r))).toBe("Breakfast");
  });
  it("speaks the page's language, the name where the language puts it", () => {
    expect(heading(draw("بين بوكس", "ar"))).toBe("الإفطار في <bdi>بين بوكس</bdi>");
    expect(heading(draw("Bean Box", "ar"))).toBe("الإفطار في <bdi>Bean Box</bdi>");
    expect(heading(draw("Bean Box", "ne"))).toBe("<bdi>Bean Box</bdi> मा बिहानको खाजा");
    expect(heading(draw("Bean Box", "bn"))).toBe("<bdi>Bean Box</bdi>-এ নাশতা");
    expect(heading(draw("Bean Box", "ja"))).toBe("<bdi>Bean Box</bdi>での朝食");
  });
  it("is not on a rental's form", () => {
    expect(draw("Bean Box", "en", "rental")).not.toContain("Bean Box");
  });
  it("is the booking app's wording in its ten languages, and Experiences' own in every language", () => {
    const APP = { en: "Breakfast at {0}", ar: "الإفطار في {0}", fr: "Petit-déjeuner chez {0}", es: "Desayuno en {0}", pt: "Café da manhã em {0}",
      ur: "ناشتہ {0} میں", hi: "नाश्ता {0} में", tl: "Almusal sa {0}", ne: "{0} मा बिहानको खाजा", bn: "{0}-এ নাশতা" };
    for (const [l, s] of Object.entries(APP)) expect(RATING_WORDS[l as keyof typeof RATING_WORDS].bfAt, l).toBe(s);
    for (const [l, w] of Object.entries(RATING_WORDS)) {
      expect(w.bfAt.split("{0}"), `${l}: one {0}`).toHaveLength(2);
      if (l === "en" || l === "ar") continue; // written beside the English in the page (tx("Breakfast at {0}", "الإفطار في {0}"))
      const dict = JSON.parse(readFileSync(new URL(`../../i18n/tx/${l}.json`, import.meta.url), "utf8")) as Record<string, string>;
      expect(dict["Breakfast at {0}"], l).toBe(w.bfAt);
    }
  });
});

describe("api/account/pending-rating", () => {
  beforeEach(() => { resetSiteContent(); resetSessionColumns(); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const get = (locale: string) => pendingGet(new Request(`https://micromobility.sa/api/account/pending-rating?locale=${locale}`, { headers: HEADERS }));
  // a Saturday ride on the day the forced rating went live, done and not rated; its session as the account reads it (list_sessions)
  const done = { id: "q1", session_id: "s1", session_date: "2026-10-03", status: "done", queue_num: 1, type_preference: "Road", rating_exp: null, rating_bike: null, rating_detail: null };
  const sat = { id: "s1", session_date: "2026-10-03", event_kind: "community", ride_kind: "saturday", needs_approval: true, hide_queue: false, bike_slots: '{"_time":"05:45 - 06:15"}',
    meet_url: null, paid_ride: null, open_to_all: null, status: "closed", title: null, location: null, breakfast_name: "Bean Box", breakfast_url: null, breakfast_name_ar: "بين بوكس", breakfast_offer_en: null, breakfast_offer_ar: null };
  // a Saturday ride's restaurant is named only to a rider who was checked in on it, or let in by staff (2026-12-11)
  const rode = { ...done, checked_in_at: "2026-10-03T02:50:00Z" };
  const db = (session: Record<string, unknown>, row: Record<string, unknown> = rode) => vi.fn(async (url: string) =>
    url.includes("/rpc/my_bookings") ? json([row]) : url.includes("/rpc/list_sessions?") ? json([session]) : json([]));

  it("hands the form the restaurant a Saturday ride's breakfast was at, by its Arabic name on the Arabic page (2026-10-05)", async () => {
    vi.stubGlobal("fetch", db(sat));
    expect((await (await get("en")).json()).pending).toMatchObject({ entryId: "q1", form: "social", restaurant: "Bean Box" });
    expect((await (await get("ar")).json()).pending).toMatchObject({ entryId: "q1", form: "social", restaurant: "بين بوكس" });
    expect((await (await get("fr")).json()).pending).toMatchObject({ restaurant: "Bean Box" });
    vi.stubGlobal("fetch", db(sat, { ...done, bf_pass_at: "2026-10-03T04:00:00Z" }));
    expect((await (await get("en")).json()).pending).toMatchObject({ restaurant: "Bean Box" });
  });
  it("names no restaurant to a rider who was never checked in on the ride (2026-12-11)", async () => {
    vi.stubGlobal("fetch", db(sat, done));
    expect((await (await get("en")).json()).pending).toMatchObject({ entryId: "q1", form: "social", restaurant: null });
  });
  it("hands none for a ride with no stop yet, or any other ride", async () => {
    vi.stubGlobal("fetch", db({ ...sat, breakfast_name: null, breakfast_name_ar: null }));
    expect((await (await get("en")).json()).pending).toMatchObject({ form: "social", restaurant: null });
    vi.stubGlobal("fetch", db({ ...sat, event_kind: null, ride_kind: null, needs_approval: null }));
    expect((await (await get("en")).json()).pending).toMatchObject({ form: "rental", restaurant: null });
  });
});

// The Saturday ride's rating in two (the user, 2026-12-15): the ride alone until the session's restaurant time, then the
// restaurant alone for a rider who rated the ride, the whole form for one who did not.
describe("the restaurant apart from the ride", () => {
  const RODE = { form: "social", s: { ride: 10, ride_bike: 9, overall: 10 }, why: {} };
  it("splits the questions and writes the ride's without the breakfast", () => {
    expect(questionKeys("social", { part: "ride" })).toEqual(["ride", "ride_bike", "overall"]);
    expect(questionKeys("social", { part: "bf" })).toEqual(["breakfast"]);
    expect(questionKeys("social")).toEqual(["ride", "ride_bike", "breakfast", "overall"]);
    expect(cleanRating({ entryId: "q1", form: "social", part: "ride", s: { ...RODE.s, breakfast: 9 } })!.patch).toMatchObject({ rating_exp: 10, rating_bike: 9, rating_detail: RODE });
    expect(cleanRating({ entryId: "q1", form: "social", s: RODE.s })).toBeNull(); // the whole form still wants the breakfast
  });
  it("reads the session's own time, 10:30 when staff set none", () => {
    expect([bfRateOf('{"_bfr":"11:15"}'), bfRateOf({ _bfr: "9:5" }), bfRateOf(null), bfRateOf("x")]).toEqual(["11:15", "10:30", "10:30", "10:30"]);
  });
  it("checks the restaurant's answers and puts them beside the ride's, once", () => {
    const b = (x: object) => cleanBf({ entryId: "q1", form: "social", part: "bf", ...x });
    expect(b({ s: { breakfast: 9, ride: 1 } })).toEqual({ entryId: "q1", bf: { s: { breakfast: 9 }, why: {} } });
    expect(b({ s: { breakfast: 6 }, why: { breakfast: "Cold" } })).toBeNull(); // a low one wants its parts
    expect(b({ skipBf: true })).toEqual({ entryId: "q1", bf: { s: {}, why: {}, skip_bf: true } });
    expect(withBf(RODE, { s: { breakfast: 9 }, why: {} })).toEqual({ ...RODE, s: { ...RODE.s, breakfast: 9 } });
    expect(withBf({ ...RODE, s: { ...RODE.s, breakfast: 4 } }, { s: { breakfast: 9 }, why: {} })).toBeNull();
    expect(withBf(null, { s: { breakfast: 9 }, why: {} })).toBeNull();
  });
  describe("the two routes", () => {
    beforeEach(() => { resetSiteContent(); resetSessionColumns(); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); vi.useFakeTimers({ toFake: ["Date"] }); });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
    const row = (x: object = {}) => ({ id: "q1", session_id: "s1", session_date: "2026-12-19", status: "done", queue_num: 1, type_preference: "Road", rating_detail: null, ...x });
    const sess = (slots: string) => ({ id: "s1", session_date: "2026-12-19", event_kind: "community", ride_kind: "saturday", needs_approval: true, bike_slots: slots, status: "closed" });
    const asks = async (hm: string, r: object, slots = '{"_time":"06:00 - 06:30"}') => {
      vi.setSystemTime(new Date(`2026-12-19T${hm}:00+03:00`));
      vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("/rpc/my_bookings") ? json([r]) : url.includes("/rpc/list_sessions?") ? json([sess(slots)]) : json([]))));
      const p = (await (await pendingGet(new Request("https://micromobility.sa/api/account/pending-rating?locale=en", { headers: HEADERS }))).json()).pending;
      return p && [p.form, p.part];
    };
    it("asks at the session's time, and the whole form of a rider who had not rated the ride", async () => {
      expect(await asks("10:29", row())).toEqual(["social", "ride"]);
      expect(await asks("10:30", row())).toEqual(["social", null]);
      const rated = row({ rating_detail: RODE, rating_exp: 10, status: "active" });
      expect(await asks("10:29", rated)).toBeNull();
      expect(await asks("10:30", rated)).toEqual(["social", "bf"]);
      expect(await asks("11:00", rated, '{"_time":"06:00 - 06:30","_bfr":"11:15"}')).toBeNull();
      expect(await asks("11:15", rated, '{"_time":"06:00 - 06:30","_bfr":"11:15"}')).toEqual(["social", "bf"]);
      expect(await asks("12:00", row({ rating_detail: { ...RODE, skip_bf: true } }))).toBeNull();
    });
    it("saves the restaurant's answers beside the stored ride's, and sends nothing else", async () => {
      const f = vi.fn(async (...[url]: [string, RequestInit?]) => (url.includes("/rpc/my_bookings") ? json([row({ rating_detail: RODE })]) : url.includes("/rpc/") ? json(true) : json([])));
      vi.stubGlobal("fetch", f);
      const send = (x: object) => post(rate, "/api/account/rate", { entryId: "q1", form: "social", part: "bf", ...x });
      expect((await send({ s: { breakfast: 9 } })).status).toBe(200);
      const call = f.mock.calls.find((c) => c[0].includes("customer_booking_update"))!;
      expect(JSON.parse(String(call[1]!.body)).p_patch).toEqual({ rating_detail: { ...RODE, s: { ...RODE.s, breakfast: 9 } } });
      expect((await send({ entryId: "other", s: { breakfast: 9 } })).status).toBe(409); // not this account's booking
      expect((await send({})).status).toBe(400);
    });
  });
});

// Run for Her is a run (the owner, 2026-10-17): no bike question, even when its session did not load.
describe("Run for Her", () => {
  it("is a run by its kind or its '<date>-rh' id, and asks no bike question", async () => {
    expect(isRun("runher")).toBe(true);
    expect(isRun(null, "2026-10-17-rh")).toBe(true);
    expect(isRun(undefined, "2026-10-17-rh-2")).toBe(true);
    expect(isRun("saturday", "2026-10-17")).toBe(false);
    expect(isRun(null, "2026-10-17-pw")).toBe(false);
    expect(questionKeys(formOf("runher"), { noBike: isRun("runher") })).toEqual(["service"]);
    const { RATING_WORDS } = await import("../../components/account/RatingForm.words");
    for (const w of Object.values(RATING_WORDS)) expect(w.run.kicker && w.run.title && w.run.thanks).toBeTruthy();
    expect(RATING_WORDS.en.run.title).toBe("How was your run?");
  });
});

describe("the DEFE 5KM Run (2026-10-18)", () => {
  it("is a run by its kind or its '<date>-df' id, and asks no bike question", () => {
    expect(isRun("defe5k")).toBe(true);
    expect(isRun(null, "2026-10-22-df")).toBe(true);
    expect(isRun(undefined, "2026-10-22-df-2")).toBe(true);
    expect(isRun(null, "2026-10-22-dfx")).toBe(false);
    expect(formOf("defe5k")).toBe("rental");
    expect(questionKeys(formOf("defe5k"), { noBike: isRun("defe5k") })).toEqual(["service"]);
  });
});
