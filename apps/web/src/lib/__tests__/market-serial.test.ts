import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement, type ReactElement, type ReactNode } from "react";
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TxProvider } from "@/i18n/TxProvider";
import { T as M } from "@/components/market/Market.text";
import { T as W } from "@/components/market/w1.text";
import ListingView from "@/components/market/w1/ListingView";
import MyListings from "@/components/market/w2/MyListings";
import SellForm from "@/components/market/w2/SellForm";
import { w2RefusalText } from "@/components/market/w2/say";
import { T } from "@/components/market/w2.text";
import { POST as savePost } from "../../app/api/market/listing/save/route";
import { POST as publishPost } from "../../app/api/market/listing/publish/route";
import { mkErrorOf, type MkCategory, type MkListing, type MkListingMine, type MkMe } from "../market/core";
import { W2_SHOTS, w2BodyFields, w2Changes, w2Empty, w2Fields, w2FormOf, w2FormRead, w2FormSaved, w2Place, w2SaveWhat, w2Slots, w2Stored } from "../market/w2";

// A bike's serial number on the Marketplace (2026-12-25): the photo of the number, which only our team sees, the number
// shown to buyers only once our team has matched the two, and a number on staff's list of stolen items. The database
// says which of it is there (market_me serial_photo, market_listing_get serial_ok): until then everything is as before.
const render = renderUntyped as (el: ReactElement) => string;
const wrap = (child: ReactNode, locale = "en") =>
  createElement(NextIntlClientProvider, { locale, messages: {} } as never, createElement(TxProvider, { locale, dict: null } as never, child));
const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");
const hex = (n: number) => `l7/${String(n).padStart(32, "0")}.jpg`;
const PIC = hex(9);

const cat = (over: Partial<MkCategory>): MkCategory => ({ slug: "cycling", parent: null, name_en: "Cycling", name_ar: "الدراجات", sort: 10, tier: "open", needs_serial: false, min_photos: 1, facts: [], ...over });
const ROAD = cat({ slug: "cycling-bike-road", parent: "cycling", name_en: "Road bikes", name_ar: "دراجات الطريق", needs_serial: true, min_photos: 3, facts: ["brand"] });
const HELMET = cat({ slug: "cycling-helmets", parent: "cycling", name_en: "Helmets", name_ar: "خوذ" });
const CATS = [cat({}), ROAD, HELMET];
const mine = (over: Partial<MkListingMine> = {}): MkListingMine => ({
  id: 7, status: "draft", seller_kind: "private", category: "cycling-bike-road", sport: "cycling", title: "Canyon Endurace", description: "Carbon frame, serviced last month.",
  condition: "good", faults: null, price: 2500, negotiable: true, city: "jeddah", facts: { brand: "Canyon" }, serial: "WSBC-600123", declarations: {}, photos: [hex(1), hex(2), hex(3)],
  name_mode: null, display_name: null, hold_reason: null, hidden_reason: null, published_at: null, expires_at: null, sold_at: null, sold_price: null, commission_pct: null, commission_due: null,
  commission_received: false, checked_at: null, renewable: false, threads: 0, unread: 0, created_at: "2026-11-20T09:00:00+00:00", updated_at: "2026-11-20T09:05:00+00:00", ...over,
});
const me = (over: Partial<MkMe> = {}): MkMe => ({
  on: true, adult: true, established: true, seller: { status: "ok", terms_ok: true }, terms_version: "2026-11-21", names: { short: "Sara A." }, has_whatsapp: false, shop: null,
  limits: { live: 10, live_used: 0, drafts: 10, drafts_used: 1, price_max: 500_000, threads_day: 20, threads_used: 0, wa_day: 10, wa_used: 0, messages_day: 200, messages_used: 0 },
  unread: 0, commission_pct: 1, listing_days: 60, ...over,
});

describe("the photo of a serial number", () => {
  it("is kept apart from the listing's photos, and only where the category takes a number", () => {
    expect(w2Empty().serialPhoto).toBe("");
    const f = w2FormOf(mine({ serial_photo: PIC }));
    expect(f.serialPhoto).toBe(PIC);
    expect(f.photos).not.toContain(PIC);
    expect(w2Fields(f, ROAD)).toMatchObject({ serial: "WSBC-600123", serial_photo: PIC, photos: [hex(1), hex(2), hex(3)] });
    // another kind of item takes neither: both are let go of
    expect(w2Changes(w2Stored(mine({ serial_photo: PIC })), w2Fields({ ...f, category: "cycling-helmets" }, HELMET))).toMatchObject({ serial: null, serial_photo: null });
    // added, and taken off
    expect(w2Changes(w2Stored(mine({ serial_photo: null })), w2Fields(f, ROAD))).toEqual({ serial_photo: PIC });
    expect(w2Changes(w2Stored(mine({ serial_photo: PIC })), w2Fields({ ...f, serialPhoto: "" }, ROAD))).toEqual({ serial_photo: null });
  });
  it("stays on the draft, with the number, while the sport is changed and no product type is chosen", () => {
    const l = mine({ serial_photo: PIC }), base = w2Stored(l), form = w2FormOf(l);
    const left = w2SaveWhat(l, base, { ...form, category: "" }, null);
    expect(left).toEqual({ category: null, facts: {} });
    expect(w2SaveWhat(l, { ...base, ...left }, form, ROAD)).toEqual({ category: "cycling-bike-road", facts: { brand: "Canyon" } });
    // half a number typed: held back as it is with a type chosen, so the rest is still saved
    const half = mine({ serial: null, serial_photo: PIC });
    expect(w2SaveWhat(half, w2Stored(half), { ...w2FormOf(half), serial: "ab", category: "" }, null)).toEqual({ category: null, facts: {} });
  });
  it("is let go of with a type that takes no number, and the draft can be saved again on the way back", () => {
    const l = mine({ serial_photo: PIC }), helmet = { ...w2FormOf(l), category: "cycling-helmets" };
    expect(w2SaveWhat(l, w2Stored(l), helmet, HELMET)).toEqual({ category: "cycling-helmets", facts: {}, serial: null, serial_photo: null });
    // the save is answered: the photo is gone from the storage, so the form names it no more; the number typed stays
    const saved = mine({ category: "cycling-helmets", facts: {}, serial: null, serial_photo: null });
    const after = w2FormSaved(helmet, PIC, saved);
    expect(after).toEqual({ ...helmet, serialPhoto: "" });
    expect(w2SaveWhat(saved, w2Stored(saved), { ...after, category: "cycling-bike-road" }, ROAD)).toEqual({ category: "cycling-bike-road", facts: { brand: "Canyon" }, serial: "WSBC-600123" });
    // a photo added while the save was on its way, one the listing still holds, and a listing that never had one
    const added = { ...helmet, serialPhoto: hex(8) }, plain = w2FormOf(mine());
    expect(w2FormSaved(added, PIC, saved)).toBe(added);
    expect(w2FormSaved(helmet, PIC, l)).toBe(helmet);
    expect(w2FormSaved(plain, null, mine())).toBe(plain);
    // the form asks it of every answered save, before what the listing held is forgotten
    const form = read("components/market/w2/SellForm.tsx"), asks = form.indexOf("w2FormSaved(formRef.current, baseRef.current.serial_photo, r.listing)");
    expect(asks).toBeGreaterThan(form.indexOf('"/api/market/listing/save"'));
    expect(asks).toBeLessThan(form.indexOf("const nextBase ="));
    // and a photo the database no longer takes is said in words of its own
    for (const [t, m] of [[M.en, T.en], [M.ar, T.ar]] as const) {
      expect(w2RefusalText(t, m, "input", "serial_photo")).toBe(m.need.serial_photo);
      expect(w2RefusalText(t, m, "input", "serial_photo")).not.toBe(t.errors.input);
    }
  });
  it("is never sent to a database that keeps none", () => {
    const l = mine(); // its answer has no serial_photo at all
    expect(w2Changes(w2Stored(l), w2Fields(w2FormOf(l), ROAD))).toEqual({});
    expect(w2Changes(w2Stored(l), w2Fields({ ...w2FormOf(l), category: "cycling-helmets" }, HELMET))).not.toHaveProperty("serial_photo");
  });
  it("comes back with a form this browser kept, unless it is no photo of a listing", () => {
    const base = w2FormOf(mine());
    expect(w2FormRead({ serialPhoto: PIC }, base).serialPhoto).toBe(PIC);
    expect(w2FormRead({ serialPhoto: "" }, { ...base, serialPhoto: PIC }).serialPhoto).toBe("");
    for (const bad of ["/media/market/a.jpg", `s2/${"0".repeat(32)}.jpg`, "../x.jpg", 7, null]) expect(w2FormRead({ serialPhoto: bad }, base).serialPhoto, String(bad)).toBe("");
    expect(w2BodyFields({ serial_photo: PIC })).toEqual({ serial_photo: PIC });
    expect(w2BodyFields({ serial_photo: null })).toEqual({ serial_photo: null });
    for (const bad of ["/media/market/a.jpg", `s2/${"0".repeat(32)}.jpg`, "", [PIC], true]) expect(w2BodyFields({ serial_photo: bad }), String(bad)).toBeNull();
  });
  it("takes the frame number out of the shots buyers see", () => {
    expect(w2Slots(0, ROAD, true)).toEqual(W2_SHOTS.filter((s) => s !== "frame"));
    expect(w2Slots(4, ROAD, true)).toEqual(["damage"]);
    expect(w2Slots(5, ROAD, true)).toEqual(["plain"]);
    expect(w2Slots(10, ROAD, true)).toEqual([]);
    expect(w2Slots(4, ROAD)).toEqual(["frame", "damage"]);
  });
  it("has its place beside the number once the database keeps it, and the form is as before until then", () => {
    const form = (m: MkMe, l: MkListingMine) => render(wrap(createElement(SellForm, { locale: "en", cats: CATS, me: m, listing: l })));
    const label = T.en.serialPhoto;
    // a draft that lacks nothing but its ticks opens on the last step, where the number is
    const empty = form(me({ serial_photo: true }), mine({ serial_photo: null }));
    expect(empty).toContain('value="WSBC-600123"');
    expect(empty).toContain(`>${label}</span>`);
    expect(empty.indexOf(label)).toBeGreaterThan(empty.indexOf('value="WSBC-600123"'));
    for (const b of [T.en.takePhoto, T.en.addPhoto]) expect(empty).toContain(`${b}</button>`);
    const set = form(me({ serial_photo: true }), mine({ serial_photo: PIC }));
    expect(set).toContain(`src="/mkt/${PIC}?w=480"`);
    expect(set).toContain(`aria-label="${T.en.removePhoto}"`);
    expect(set).not.toContain(`${T.en.takePhoto}</button>`);
    expect(form(me(), mine())).not.toContain(label);
    // the photo step: the frame number is a shot for buyers only while it has no place of its own
    const few = mine({ photos: [hex(1)], serial_photo: null });
    expect(form(me(), few)).toContain(`<span>${T.en.shots.frame}</span>`);
    expect(form(me({ serial_photo: true }), few)).not.toContain(`<span>${T.en.shots.frame}</span>`);
    // an item without a serial number is asked for no photo of one
    expect(form(me({ serial_photo: true }), mine({ category: "cycling-helmets", facts: {}, serial: null, serial_photo: null }))).not.toContain(label);
  });
});

describe("a serial number on a listing's page", () => {
  const listing = (over: Partial<MkListing> = {}): MkListing => ({
    id: 7, status: "live", title: "Canyon Endurace", description: "Carbon frame.", condition: "good", faults: null, price: 2500, negotiable: false, city: "jeddah", category: "cycling-bike-road",
    sport: "cycling", facts: {}, serial_masked: "•••123", declarations: {}, photos: [], seller: { kind: "private", name: null, shop: null }, checked_at: null, published_at: "2026-11-20T09:00:00+00:00",
    sold_at: null, mine: false, own: null, thread_id: null, reported: false, can_message: true, ...over,
  });
  const view = (l: MkListing) => render(wrap(createElement(ListingView, { l, cats: CATS, locale: "en", t: M.en, w: W.en, signedIn: false, companyWa: null, similar: [] })));
  it("is shown once our team has matched it with its photo, and says so", () => {
    const ok = view(listing({ serial_ok: true }));
    expect(ok).toContain("•••123");
    expect(ok.split(M.en.checked)).toHaveLength(2);
    const not = view(listing({ serial_ok: false }));
    expect(not).not.toContain("•••123");
    expect(not).not.toContain("Frame or serial number");
  });
  it("is shown as before by a database that keeps no photo of it", () => {
    const html = view(listing());
    expect(html).toContain("•••123");
    expect(html).not.toContain(M.en.checked);
  });
});

describe("a serial number on the list of stolen items", () => {
  it("is said at the number and in My listings, in English and Arabic, without naming anyone", () => {
    for (const [t, m] of [[M.en, T.en], [M.ar, T.ar]] as const) expect(w2RefusalText(t, m, "stolen", "")).toBe(t.errors.stolen);
    expect(w2Place("stolen", "")).toEqual({ step: "price", field: "serial" });
    expect(w2Place("input", "serial_photo")).toEqual({ step: "price", field: "serial_photo" });
    expect(mkErrorOf({ status: 400, message: "MKT_STOLEN" })).toEqual({ error: "stolen", status: 409, detail: "" });
    const draw = (l: MkListingMine) => render(wrap(createElement(MyListings, { locale: "en", items: [l], error: null, how: { en: "", ar: "" }, now: Date.UTC(2026, 10, 21) })));
    const held = { status: "held" as const, published_at: "2026-11-20T09:00:00+00:00", expires_at: "2027-01-19T09:00:00+00:00" };
    expect(draw(mine({ ...held, hold_reason: "stolen" }))).toContain(M.en.errors.stolen);
    for (const why of ["words", "reports", "serial", "staff"] as const) expect(draw(mine({ ...held, hold_reason: why })), why).not.toContain(M.en.errors.stolen);
    // the page after Publish says it too, over "Buyers cannot see it ..."
    const form = read("components/market/w2/SellForm.tsx");
    expect(form.indexOf('l.hold_reason === "stolen" && <p>{t.errors.stolen}</p>')).toBeGreaterThan(0);
    expect(form.indexOf('l.hold_reason === "stolen"')).toBeLessThan(form.indexOf("<p>{m.heldBody}</p>"));
  });
});

describe("the selling routes, with a serial number's photo and a stolen number", () => {
  let asked: { url: string; body: Record<string, unknown> }[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const stub = (answer: () => Response) => {
    asked = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => { asked.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> }); return answer(); }));
  };
  const post = (path: string, body: unknown) => new Request(`https://micromobility.sa/api/market/listing/${path}`, {
    method: "POST", headers: { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${"a".repeat(32)}`, "content-type": "application/json" }, body: JSON.stringify(body),
  });
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("hand the photo's name to the database, and nothing that is not one", async () => {
    stub(() => json({ listing: mine({ serial_photo: PIC }), purge: 0 }));
    const res = await savePost(post("save", { id: 7, fields: { serial_photo: PIC } }));
    expect(await res.json()).toMatchObject({ ok: true, listing: { serial_photo: PIC } });
    expect(asked[0].body).toEqual({ p_id: "c1", p_token: "a".repeat(32), p_listing: 7, p: { serial_photo: PIC } });
    stub(() => json({}));
    expect((await savePost(post("save", { id: 7, fields: { serial_photo: "https://evil.example/x.jpg" } }))).status).toBe(400);
    expect(asked).toHaveLength(0);
  });
  it("answer a listing held for a stolen number as held, and a refusal as its own", async () => {
    stub(() => json({ listing: mine({ status: "held", hold_reason: "stolen" }) }));
    const held = await publishPost(post("publish", { id: 7, nameMode: "none", consent: true }));
    expect(await held.json()).toMatchObject({ ok: true, listing: { status: "held", hold_reason: "stolen" } });
    stub(() => json({ code: "P0001", message: "MKT_STOLEN" }, 400));
    const no = await publishPost(post("publish", { id: 7, nameMode: "none", consent: true }));
    expect(no.status).toBe(409);
    expect(await no.json()).toEqual({ ok: false, error: "stolen" });
  });
});
