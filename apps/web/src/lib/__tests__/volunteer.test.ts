import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it.
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { GET } from "@/app/api/account/volunteer-portal/route";
import VolunteerCard, { volunteerCardShows } from "@/components/account/VolunteerCard";
import { VOLUNTEER_WORDS, hoursText } from "@/components/account/Volunteer.words";
import VolunteerMore from "@/components/account/VolunteerMore";
import { VOLUNTEER_PAGE_WORDS } from "@/components/account/VolunteerPage.words";
import { WORK_WORDS, levelsText } from "@/components/account/WorkPoints.words";
import { GET as readPoints, POST as redeem } from "@/app/api/account/work-points/route";
import { ACCOUNT_COOKIE, encodeSession } from "@/lib/account-core";
import { LOCALES } from "@/i18n/locales";

// My Account's volunteering card and its way to the portal (rentals 20261105120000, apps/volunteers).
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const req = (cookie?: string) => new Request("https://micromobility.sa/api/account/volunteer-portal", { headers: cookie ? { cookie } : {} });
const signedIn = `${ACCOUNT_COOKIE}=${encodeSession({ id: "c1", token: "tok-0123456789abcdef" })}`;

const LV = [{ points: 5, pct: 50 }, { points: 10, pct: 100 }]; // the work points' rewards

describe("the volunteering card", () => {
  it("shows for hours, for a volunteer, and when staff promote an open opportunity; not otherwise", () => {
    expect(volunteerCardShows(null)).toBe(false);
    expect(volunteerCardShows({ hours: 0, status: null })).toBe(false);
    expect(volunteerCardShows({ hours: 2 })).toBe(true);
    expect(volunteerCardShows({ status: "applied" })).toBe(true);
    expect(volunteerCardShows({ promote: true, open_count: 0 })).toBe(false);
    expect(volunteerCardShows({ promote: true, open_count: 1 })).toBe(true);
    expect(volunteerCardShows({ hours: 0, points: null })).toBe(false);
    expect(volunteerCardShows({ hours: 0, points: { points: 0, levels: LV } })).toBe(true); // a part-timer with nothing volunteered
  });
  it("has its words in every language the site speaks, with the hours' place kept", () => {
    for (const l of LOCALES) {
      const w = VOLUNTEER_WORDS[l.code];
      expect(w, l.code).toBeTruthy();
      for (const v of Object.values(w)) expect(v, l.code).toBeTruthy();
      expect(w.hours, l.code).toContain("{0}");
      expect(w.hrs.other, l.code).toContain("{0}");
    }
  });
  // The owner, 2026-11-09: "6 · 5 Nov 2026 · MicroMobility Blood Donation" read as anything but hours; the event, its
  // day, then the hours with their word, as the booking app's _accVolRecLi.
  it("says the hours with their word, by the language's plural", () => {
    expect([1, 6, 2.5, 2.555].map((n) => hoursText(n, "en"))).toEqual(["1 hour", "6 hours", "2.5 hours", "2.56 hours"]);
    expect([1, 2, 3, 10, 11, 100, 2.5].map((n) => hoursText(n, "ar"))).toEqual(["ساعة واحدة", "ساعتان", "3 ساعات", "10 ساعات", "11 ساعة", "100 ساعة", "2.5 ساعة"]);
    expect([1, 3, 5, 2.5].map((n) => hoursText(n, "ru"))).toEqual(["1 час", "3 часа", "5 часов", "2.5 часа"]);
    expect([1, 6].map((n) => hoursText(n, "de"))).toEqual(["1 Stunde", "6 Stunden"]);
    expect(hoursText(6, "ja")).toBe("6時間");
    expect(hoursText(6, "xx")).toBe("6 hours"); // a language the site does not speak reads English
  });
  it("says what the work points are worth, with a bar to the next discount and the code once a level is reached", () => {
    const bar = (points: number) => (renderUntyped(createElement(VolunteerCard, { locale: "en", book: "/experiences", me: { hours: 0, points: { points, levels: LV } } })) as string).match(/<div class="ac-wp">.*?<\/a>/)?.[0] ?? "";
    expect(bar(3)).toMatch(/You have 3 points\.<.*5 take 50% off a bike, 10 make it free\..*max="5" value="3" aria-label="Points: 3\/5 · 50% off a bike"/);
    expect(bar(3)).not.toContain("Get my code");
    expect(bar(1)).toContain("You have 1 point.");
    expect(bar(7)).toMatch(/max="10" value="7" aria-label="Points: 7\/10 · 100% off a bike".*Get my code.*href="\/experiences"/);
    expect(bar(12)).toMatch(/max="10" value="10" aria-label="Points: 12 · 100% off a bike"/);
    expect(levelsText(LV, "ar")).toBe("5 مقابل خصم 50% على دراجة، 10 مقابل دراجة مجانية.");
    for (const l of LOCALES) for (const [k, v] of Object.entries(WORK_WORDS[l.code])) expect(v, `${l.code} ${k}`).toBeTruthy();
  });
  it("lists a record as the event, its day, then the hours", () => {
    const render = (el: ReactElement) => renderUntyped(el) as string;
    const html = render(createElement(VolunteerCard, { locale: "en", me: { hours: 7, record: [
      { id: 1, hours: 6, on: "2026-11-05", title: "MicroMobility Blood Donation" }, { id: 2, hours: 1, on: "2026-10-31", title: null }] } }));
    const rows = [...html.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
    expect(rows).toEqual(["MicroMobility Blood Donation · 5 Nov 20266 hours", "31 Oct 20261 hour"]); // the hours stand at the row's end
    expect(html).toContain("<strong>6 hours</strong>");
  });
});

describe("the rest of the Volunteering page", () => {
  const shift = { id: "n1", title: "Harbour Clean-up", date: "2099-03-05", time: "17:00 - 19:00", status: "accepted", meet_point: "Gate 3", meet_map: "javascript:alert(1)" };
  const past = { id: "p1", title: "Blood Drive", date: "2026-11-05", status: "done", reward: { code: "VL-AAAA1111", expires_at: "2026-12-05" }, cert: { serial: "MMV-2026-00012" } };
  const opening = { id: "o 1", title: "Beach Day", date: "2099-05-01", roles: ["Marshal"], min_age: 18, gender: "female", needed: 7171, accepted: 6161 };
  const page = (me: object, open: object[] | null = [opening, { ...opening, id: "n1" }]) => renderUntyped(createElement(VolunteerMore, { locale: "en", today: "2027-01-01", title: "Volunteering", open: open as never,
    me: { hours: 12.5, status: "active", open_count: 1, sessions: 1, first_on: "2026-11-05", mine: [shift, past], ...me } })) as string;
  const ids = (html: string) => [...html.matchAll(/id="av-(\w+)"/g)].map((m) => m[1]);
  it("draws the booking app's cards, with no head count and no unsafe map link", () => {
    const html = page({});
    expect(ids(html)).toEqual(["yours", "up", "opps", "badges", "gave", "get", "how", "qs"]);
    expect(html).toContain("Free ride VL-AAAA1111 · Expired");
    expect(html).toContain('href="/api/account/volunteer-portal#o/o%201"');
    expect(html.match(/I want to help/g)).toHaveLength(1);
    expect(html).toContain('max="25" value="12.5"');
    expect(html).not.toMatch(/javascript:|7171|6161/);
  });
  it("a paused volunteer keeps the record alone; a part-timer who never volunteered sees none of it", () => {
    expect(ids(page({ status: "paused" }))).toEqual(["yours", "up", "badges", "gave"]);
    expect(page({ hours: 0, status: null, mine: [], open_count: 0 })).toBe("");
    expect(ids(page({}, null))).not.toContain("opps"); // the list did not come
  });
  it("has every word in every language, with its place kept", () => {
    for (const l of LOCALES) for (const [k, v] of Object.entries(VOLUNTEER_PAGE_WORDS[l.code])) {
      expect(v, `${l.code} ${k}`).toBeTruthy();
      expect(v.includes("{0}"), `${l.code} ${k}`).toBe(VOLUNTEER_PAGE_WORDS.en[k as "yours"].includes("{0}"));
    }
  });
});

describe("a code for the work points", () => {
  const post = (body: unknown, headers: Record<string, string> = {}) => new Request("https://micromobility.sa/api/account/work-points", { method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", origin: "https://micromobility.sa", cookie: signedIn, ...headers } });
  const db = (body: unknown, status = 200) => { const f = vi.fn(async () => new Response(JSON.stringify(body), { status })); vi.stubGlobal("fetch", f); return f; };
  it("is the booking app's own, and only this site's page may ask, signed in", async () => {
    const f = db({ ok: true, code: "WP-AAAA1111", pct: 50, expires_at: "2027-01-29" });
    const r = await redeem(post({ points: 5 }));
    expect(await r.json()).toEqual({ ok: true, code: "WP-AAAA1111", pct: 50, expires_at: "2027-01-29" });
    expect(String((f.mock.calls as unknown[][])[0][0])).toContain("customer_work_redeem");
    f.mockClear();
    expect((await redeem(post({ points: 5 }, { origin: "https://example.com" }))).status).toBe(403);
    expect((await redeem(post({ points: 5 }, { cookie: "" }))).status).toBe(401);
    expect((await redeem(post({ points: "5" }))).status).toBe(400);
    expect((await readPoints(new Request("https://micromobility.sa/api/account/work-points"))).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });
  it("says why there is none", async () => {
    for (const [reason, status, error] of [["short", 409, "short"], ["off", 409, "changed"], ["auth", 401, "signin"]] as const) {
      db({ ok: false, reason });
      const r = await redeem(post({ points: 5 }));
      expect(r.status).toBe(status);
      expect(await r.json()).toEqual({ ok: false, error });
    }
    db({ message: "x" }, 500);
    expect((await redeem(post({ points: 5 }))).status).toBe(502);
  });
});

describe("the way to the portal", () => {
  it("hands a signed-in rider over with a one-time code", async () => {
    const code = "c".repeat(48);
    const seen: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { seen.push(url); return new Response(JSON.stringify(code), { status: 200 }); }));
    const r = await GET(req(signedIn));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(`https://volunteer.micromobility.sa/?signin=${code}`);
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    expect(seen[0]).toContain("customer_handoff_create");
  });
  it("signed out, or with no code, the portal still opens, with nothing in the address", async () => {
    const f = vi.fn(async () => new Response("null", { status: 200 }));
    vi.stubGlobal("fetch", f);
    expect((await GET(req())).headers.get("location")).toBe("https://volunteer.micromobility.sa/");
    expect(f).not.toHaveBeenCalled();
    expect((await GET(req(signedIn))).headers.get("location")).toBe("https://volunteer.micromobility.sa/");
  });
  // Full review 2026-12-24: a link on another site made a sign-in code for whoever followed it.
  it("makes no code for a visit that came from another site", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify("e".repeat(48)), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const from = (site: string) => new Request("https://micromobility.sa/api/account/volunteer-portal", { headers: { cookie: signedIn, "sec-fetch-site": site } });
    expect((await GET(from("cross-site"))).headers.get("location")).toBe("https://volunteer.micromobility.sa/");
    expect(f).not.toHaveBeenCalled();
    expect((await GET(from("same-origin"))).headers.get("location")).toBe(`https://volunteer.micromobility.sa/?signin=${"e".repeat(48)}`);
  });
  // A code is made in the database of the site that serves the request: staging's means nothing to the live portal.
  it("on staging, hands over to the portal it is given, and to the live one only without a code", async () => {
    const code = "d".repeat(48);
    const f = vi.fn(async () => new Response(JSON.stringify(code), { status: 200 }));
    vi.stubGlobal("fetch", f);
    vi.stubEnv("MM_ENV", "staging");
    expect((await GET(req(signedIn))).headers.get("location")).toBe("https://volunteer.micromobility.sa/");
    expect(f).not.toHaveBeenCalled();
    vi.stubEnv("VOLUNTEER_PORTAL_URL", "https://volunteers-staging.example.workers.dev");
    expect((await GET(req(signedIn))).headers.get("location")).toBe(`https://volunteers-staging.example.workers.dev/?signin=${code}`);
    expect((await GET(req())).headers.get("location")).toBe("https://volunteers-staging.example.workers.dev/");
    vi.stubEnv("VOLUNTEER_PORTAL_URL", "http://volunteers-staging.example.workers.dev/"); // https only
    expect((await GET(req(signedIn))).headers.get("location")).toBe("https://volunteer.micromobility.sa/");
  });
});
