import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetCatalog } from "../catalog";
import { resetMemo } from "../memo";
import type { RideSession } from "../rides";
import { resetSiteContent } from "../site";
import { resetSitemapDates } from "../sitemap-dates";

// The sitemap (app/sitemap.ts) and when each of its pages last changed (lib/sitemap-dates.ts): a true date where the
// database keeps one, none where it does not, and never "now". The database here is a table of answers by address.
const NOW = "2026-12-24T12:00:00.000Z";
const state = vi.hoisted(() => ({ content: {} as Record<string, unknown>, closed: false, sessions: [] as unknown[] }));
vi.mock("@/lib/page-state", () => ({ pageState: async () => ({ content: state.content, closed: state.closed, previewing: false, hidden: [] }) }));
vi.mock("@/lib/rides", async (original) => ({ ...(await original<typeof import("../rides")>()), loadRides: async () => ({ prices: [], sessions: state.sessions }) }));
const { default: sitemap } = await import("@/app/sitemap");

const ride = (id: string, kind: string, date: string, members = false) => ({ id, kind, date, members, times: ["20:00", "22:00"] }) as RideSession;
const text = (en: string, ar = "") => ({ en, ar });
const cat = (id: string, slug: string, parent_id: string | null = null) => ({ id, parent_id, slug, name_en: slug, name_ar: "", blurb_en: "", blurb_ar: "", cover: null, sort: 0 });
const model = (id: string, slug: string, category_id: string, subtype_id: string | null = null) => ({ id, category_id, subtype_id, slug, brand: "", name: slug, specs: {}, sort: 0 });

/** The read of when each date was added, and a row of it. */
const ADDED = "rpc/list_sessions?select=created_at";
const added = (created_at: string, ride_kind: string | null, open_to_all = true) => ({ created_at, ride_kind, event_kind: ride_kind ? "community" : "regular", open_to_all });

let answers: Record<string, unknown>;
let asked: string[];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  resetSitemapDates(); resetSiteContent(); resetCatalog();
  const on = ["experiences", "help", "about", "club", "events", "journal", "bikes", "account"];
  Object.assign(state, {
    closed: false,
    content: { ...Object.fromEntries(on.map((p) => [`page.${p}.visible`, true])), "experiences.v2.on": true },
    sessions: [ride("j1", "jcc", "2026-12-25"), ride("j2", "jcc", "2026-12-29"), ride("sat", "saturday", "2026-12-26", true), ride("y", "yoga", "2026-12-27"), ride("farm", "farm", "2026-12-28")],
  });
  answers = {
    "site_content?select=key,updated_at": [
      { key: "help.faq.items", updated_at: "2026-12-20T10:00:00.123456+00:00" }, { key: "help.hero.title", updated_at: "2026-12-02T10:00:00+00:00" },
      { key: "page.about.visible", updated_at: "2026-11-19T08:00:00+00:00" }, { key: "club.hero.title", updated_at: "2026-12-21T08:00:00+00:00" },
      { key: "experiences.learn.title", updated_at: "2026-10-01T08:00:00+00:00" }, { key: "xp.yoga.pitch", updated_at: "2026-12-23T08:00:00+00:00" },
      { key: "journal.posts.items", updated_at: "2026-12-22T08:00:00+00:00" }, { key: "home.hero.title", updated_at: "2026-12-24T08:00:00+00:00" },
    ],
    "site_content?select=key,value,updated_at&key=like.journal.*": [{ key: "journal.posts.items", updated_at: "2026-12-22T08:00:00+00:00", value: [
      { title: text("First ride", "الجولة الأولى"), body: text("Text", "نص"), date: text("2026-12-18") }, { title: text("Next week"), body: text("Text"), date: text("2026-12-30") }, { title: text("No day"), body: text("Text") },
    ] }],
    "catalog_models?select=id,updated_at": [{ id: "m1", updated_at: "2026-12-15T08:00:00+00:00" }, { id: "m2", updated_at: "2026-12-05T08:00:00+00:00" }],
    catalog_categories: [cat("road", "road"), cat("carbon", "carbon", "road"), cat("kids", "kids")],
    "catalog_models?select=id,category_id": [model("m1", "da54", "road", "carbon"), model("m2", "city", "road")],
    [ADDED]: [
      added("2026-12-01T08:00:00.000Z", null), added("2026-12-19T08:00:00.000Z", null), added("2026-12-21T08:00:00.000Z", "saturday", false),
      added("2026-12-10T08:00:00.000Z", "yoga"), added("2026-12-22T08:00:00.000Z", "yoga", false), added("2026-12-24T08:00:00.000Z", "farm"), added("2026-12-24T09:00:00.000Z", "t100r"),
    ],
  };
  asked = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    const hit = Object.keys(answers).find((k) => url.includes(`/rest/v1/${k}`));
    const body = hit ? answers[hit] : [];
    return body === null ? new Response("{}", { status: 503 }) : Response.json(body);
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); resetMemo(); });

/** Each page's <lastmod>, by its address, read off its English entry. */
const dates = async () => Object.fromEntries((await sitemap()).filter((e) => e.url.endsWith("?lang=en")).map((e) => [e.url.slice("https://micromobility.sa".length, -"?lang=en".length), e.lastModified]));

describe("when a page last changed", () => {
  it("is staff's last save, a model's last edit, an article's day, the day a kind's newest public date was added - and nothing on a page whose content is live", async () => {
    expect(await dates()).toEqual({
      "/": undefined, "/club": undefined,
      "/privacy": expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      "/help": "2026-12-20T10:00:00.123Z", "/about": "2026-11-19T08:00:00.000Z",
      // the list under every kind: the members' Saturday date shows on it too, the members' kind (the farm) does not
      "/experiences": "2026-12-23T08:00:00.000Z", "/experiences/learn": "2026-10-01T08:00:00.000Z",
      "/experiences/open-sports-day": "2026-12-19T08:00:00.000Z", "/experiences/yoga": "2026-12-23T08:00:00.000Z",
      "/journal": "2026-12-22T08:00:00.000Z", "/journal/first-ride": "2026-12-18", "/journal/next-week": undefined, "/journal/no-day": undefined,
      "/bikes": "2026-12-15T08:00:00.000Z", "/bikes/road": "2026-12-15T08:00:00.000Z", "/bikes/road/carbon": "2026-12-15T08:00:00.000Z", "/bikes/kids": undefined,
      "/bikes/road/carbon/da54": "2026-12-15T08:00:00.000Z", "/bikes/road/city": "2026-12-05T08:00:00.000Z",
    });
  });
  it("lists /merch only while the collection's orders are open", async () => {
    const shop = (open: boolean) => ({ open, look: {}, items: [{ id: "tee", name: "T-shirt", name_ar: "تي شيرت", price_full: 165, price_member: 132, sizes: { black: { M: true } }, look: {} }] });
    answers["rpc/merch_public"] = shop(false) as never;
    expect(await dates()).not.toHaveProperty("/merch");
    resetMemo();
    answers["rpc/merch_public"] = shop(true) as never;
    expect(await dates()).toHaveProperty("/merch");
  });
  it("lists /events only while it is a page of its own, not the calendar view of Experiences", async () => {
    expect(await dates()).not.toHaveProperty("/events");
    state.content = { ...(state.content as object), "experiences.v2.on": false };
    expect(await dates()).toHaveProperty("/events");
    state.content = { ...(state.content as object), "experiences.v2.on": true, "page.experiences.visible": false };
    expect(await dates()).toHaveProperty("/events");
  });
  it("is the same for a page in every language, and is never a date still to come", async () => {
    answers["site_content?select=key,updated_at"] = [{ key: "help.hero.title", updated_at: "2026-12-24T12:00:01+00:00" }, { key: "about.hero.title", updated_at: "2026-12-24T11:59:59+00:00" }];
    const all = await sitemap();
    const of = (path: string) => all.filter((e) => e.url.startsWith(`https://micromobility.sa${path}?`)).map((e) => e.lastModified);
    expect(of("/about")).toEqual(Array(16).fill("2026-12-24T11:59:59.000Z"));
    expect(of("/help")).toEqual(Array(16).fill(undefined));
  });
  it("is left out, and every page still listed, when the dates cannot be read", async () => {
    const whole = Object.keys(await dates());
    resetSitemapDates();
    answers[ADDED] = null;
    const none = await dates();
    expect(Object.keys(none)).toEqual(whole);
    expect(none["/help"]).toBeUndefined();
    expect(none["/journal/first-ride"]).toBe("2026-12-18"); // the article's own day
  });
  it("stays as it was last read, on a new Worker instance too, while the database cannot be reached", async () => {
    const edge = new Map<string, Response>();
    vi.stubGlobal("caches", { default: { match: async (k: string) => edge.get(k)?.clone(), put: async (k: string, r: Response) => void edge.set(k, r) } });
    const before = await dates();
    resetSitemapDates(); // a new instance: nothing in memory
    vi.setSystemTime(Date.parse(NOW) + 5 * 60_000);
    answers["site_content?select=key,updated_at"] = null;
    expect(await dates()).toEqual(before);
  });
  it("is what the database says now, on a Worker instance that already holds an older copy", async () => {
    await dates();
    vi.setSystemTime(Date.parse(NOW) + 5 * 60_000); // the same instance, nothing forgotten
    (answers["site_content?select=key,updated_at"] as unknown[]).push({ key: "help.hero.title", updated_at: "2026-12-24T12:03:00+00:00" });
    (answers[ADDED] as unknown[]).push(added("2026-12-24T12:04:00.000Z", null));
    (answers["catalog_models?select=id,category_id"] as unknown[]).push(model("m3", "new-bike", "road"));
    (answers["site_content?select=key,value,updated_at&key=like.journal.*"] as { value: unknown[] }[])[0].value.push({ title: text("Brand new"), body: text("Text"), date: text("2026-12-24") });
    expect(await dates()).toMatchObject({
      "/help": "2026-12-24T12:03:00.000Z", "/experiences/open-sports-day": "2026-12-24T12:04:00.000Z", "/bikes/road/new-bike": undefined, "/journal/brand-new": "2026-12-24",
    });
    expect(Object.keys(await dates())).toContain("/bikes/road/new-bike");
  });
  it("never goes back when a kind's newest date has passed", async () => {
    const before = await dates();
    vi.setSystemTime(Date.parse(NOW) + 6 * 24 * 60 * 60_000);
    state.sessions = [ride("j0", "jcc", "2027-01-05"), ride("y0", "yoga", "2027-01-06")]; // the dates added last are over
    const after = await dates();
    for (const p of ["/experiences", "/experiences/open-sports-day", "/experiences/yoga"]) expect(after[p], p).toBe(before[p]);
  });
  it("moves a kind's own page when staff rewrite its name or its Details text, unless the page shows an About of its own", async () => {
    const before = await dates();
    const save = async (key: string) => {
      resetSitemapDates();
      answers["site_content?select=key,updated_at"] = [...(answers["site_content?select=key,updated_at"] as unknown[]), { key, updated_at: "2026-12-24T11:00:00+00:00" }];
      const after = await dates();
      (answers["site_content?select=key,updated_at"] as unknown[]).pop();
      return Object.keys(after).filter((p) => after[p] !== before[p]);
    };
    expect(await save("experiences.dates.aboutJcc")).toEqual(["/experiences", "/experiences/open-sports-day"]);
    expect(await save("experiences.dates.jccName")).toEqual(["/experiences", "/experiences/open-sports-day"]);
    expect(await save("experiences.dates.aboutYoga")).toEqual(["/experiences", "/experiences/yoga"]);
    state.content = { ...state.content, "xp.jcc.about": text("Our own words") };
    expect(await save("experiences.dates.aboutJcc")).toEqual(["/experiences"]);
  });
  it("costs three small reads, of ids and dates alone, shared by every sitemap asked for within the minute", async () => {
    await sitemap();
    await sitemap();
    const reads = asked.filter((u) => /select=(?:(?:key|id),updated_at|created_at,ride_kind,event_kind,open_to_all)&/.test(u)).map((u) => u.replace("https://example.supabase.co/rest/v1/", ""));
    expect(reads).toEqual([
      "site_content?select=key,updated_at&order=updated_at.desc&limit=1000",
      "catalog_models?select=id,updated_at&published=is.true&order=updated_at.desc&limit=1000",
      "rpc/list_sessions?select=created_at,ride_kind,event_kind,open_to_all&or=(status.in.(open,full),and(status.eq.closed,or(bike_slots.like.*_fbk*,cancelled_at.not.is.null,session_date.lt.2026-12-24),draft.not.is.true))&order=created_at.desc&limit=1000",
    ]);
  });
  it("says nothing at all while the site is Coming Soon", async () => {
    state.closed = true;
    expect(await sitemap()).toEqual([]);
    expect(asked.filter((u) => /select=(?:key|id|created_at),(?:updated_at|ride_kind)/.test(u))).toEqual([]);
  });
});
