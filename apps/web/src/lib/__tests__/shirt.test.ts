import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type FC, type ReactElement, type ReactNode } from "react";
// The site has no @types/react-dom; this test needs one function of it.
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import ShirtCard from "../../components/account/ShirtCard";
import ShirtSizes from "../../components/account/ShirtSizes";
import { TxProvider } from "../../i18n/TxProvider";
import { SHIRT_SIZES, asksShirt, shirtClean, shirtOf, shirtRefused } from "../shirt";
import { GET, POST } from "../../app/api/account/shirt/route";
import { SHIRT_WORDS } from "../../components/account/Shirt.words";
import { LOCALES } from "../../i18n/locales";
import { refusalOf } from "../booking";
import { FIX_PAGES, fixPageFor, onFixPage } from "../fix-pages";
import { ACC_PAGES, accountRoute } from "../account-menu";
import { toSession } from "../rides";
import { bookSessionOf } from "../booking-xp";

describe("the T-shirt size (lib/shirt.ts)", () => {
  it("is one of the database's six, smallest first, read as its _shirt_clean reads it", () => {
    expect(SHIRT_SIZES).toEqual(["XS", "S", "M", "L", "XL", "2XL"]);
    expect([" m ", "xl", "2xl", "XXL", "xs"].map(shirtClean)).toEqual(["M", "XL", "2XL", "2XL", "XS"]);
    for (const bad of ["", "XXXL", "medium", null, undefined, 3, {}]) expect(shirtClean(bad)).toBeNull();
  });
  it("reads customer_shirt's row and the database's refusal", () => {
    expect(shirtOf({ size: "L", asked: false })).toEqual({ size: "L", asked: false });
    expect(shirtOf({ size: null, asked: true })).toEqual({ size: null, asked: true });
    expect(shirtOf(undefined)).toBeNull();
    expect(shirtRefused({ message: "BAD_INPUT", details: "shirt" })).toBe(true);
    expect(shirtRefused({ message: "BAD_INPUT", details: "sport" })).toBe(false);
    expect(asksShirt({ ask_shirt: true })).toBe(true);
    expect(asksShirt({})).toBe(false);
  });
  it("is asked by the session that says so, and by no other, down to the booking steps", () => {
    const row = { id: "2026-12-26-2", session_date: "2026-12-26", status: "open", ride_kind: "saturday", event_kind: "community", bike_slots: "{}" };
    const asked = toSession({ ...row, ask_shirt: true });
    expect(asked?.askShirt).toBe(true);
    expect(toSession(row)).not.toHaveProperty("askShirt");
    expect(toSession({ ...row, ask_shirt: false })).not.toHaveProperty("askShirt");
    expect(bookSessionOf(asked!, { name: "Saturday Social Ride", day: "", time: "" }).askShirt).toBe(true);
    expect(bookSessionOf(toSession(row)!, { name: "Saturday Social Ride", day: "", time: "" })).not.toHaveProperty("askShirt");
  });
  it("is the booking's own refusal when the ride asks it and none is held (SHIRT_SIZE)", () => {
    expect(refusalOf({ code: "P0001", message: "SHIRT_SIZE" })).toBe("shirt_size");
  });
  it("has its page on My Account, where the check-up sends an owed size", () => {
    expect(ACC_PAGES).toContain("shirt");
    expect(accountRoute(["shirt"])).toEqual({ view: "account", page: "shirt" });
    expect(FIX_PAGES.shirt).toBe("/account/shirt");
    expect(fixPageFor(["shirt"])).toBe("/account/shirt");
    expect(onFixPage("/account/shirt", ["shirt"])).toBe(true);
  });
});

describe("the words", () => {
  it("are complete in every language the site speaks, and never emoji", () => {
    expect(Object.keys(SHIRT_WORDS).sort()).toEqual(LOCALES.map((l) => l.code).sort());
    const keys = Object.keys(SHIRT_WORDS.en).sort();
    for (const [loc, w] of Object.entries(SHIRT_WORDS)) {
      expect(Object.keys(w).sort(), loc).toEqual(keys);
      for (const [k, v] of Object.entries(w)) {
        expect(v.trim(), `${loc} ${k}`).not.toBe("");
        expect(v, `${loc} ${k}`).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
      }
    }
    expect(SHIRT_WORDS.en.title).toBe("T-shirt size");
  });
});

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const Tx = TxProvider as FC<{ locale: string; dict: Record<string, string> | null; children?: ReactNode }>;

describe("the sizes and the card", () => {
  it("draw the six sizes as buttons, the one held pressed", () => {
    const html = renderToStaticMarkup(createElement(ShirtSizes, { value: "XL", onPick: () => {}, labelledBy: "q" }));
    expect([...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1])).toEqual(["XS", "S", "M", "L", "XL", "2XL"]);
    expect(html).toMatch(/aria-pressed="true"[^>]*>XL</);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
  it("reads a size held as itself with Change, and asks it, optional, with none", () => {
    const held = renderToStaticMarkup(createElement(Tx, { locale: "en", dict: null }, createElement(ShirtCard, { initial: "M", asked: false })));
    expect(held).toContain(">M<");
    expect(held).toContain(">Change<");
    const none = renderToStaticMarkup(createElement(Tx, { locale: "ar", dict: null }, createElement(ShirtCard, { initial: null, asked: false })));
    expect(none).toContain(SHIRT_WORDS.ar.ask);
    expect(none).toContain(SHIRT_WORDS.ar.optional);
    expect(none).toContain('class="ac-go bt-save"');
    const owed = renderToStaticMarkup(createElement(Tx, { locale: "en", dict: null }, createElement(ShirtCard, { initial: null, asked: true })));
    expect(owed).toContain(SHIRT_WORDS.en.gateText);
    expect(owed).not.toContain(SHIRT_WORDS.en.optional);
  });
});

const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
const HEADERS = { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${TOKEN}`, "content-type": "application/json" };
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

describe("api/account/shirt", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const URL_ = "https://micromobility.sa/api/account/shirt";
  const get = (headers: Record<string, string> = HEADERS) => GET(new Request(URL_, { headers }));
  const post = (body: unknown, headers: Record<string, string> = HEADERS) => POST(new Request(URL_, { method: "POST", headers, body: JSON.stringify(body) }));
  const db = (answers: Record<string, Response>) => vi.fn(async (url: string) => {
    const a = answers[url.split("/rpc/")[1]];
    return a ? a.clone() : json({ code: "PGRST202", message: "Could not find the function" }, 404);
  });
  const sent = (fx: ReturnType<typeof db>) => fx.mock.calls.map((c) => [String(c[0]).split("/rpc/")[1], JSON.parse(String((c as unknown as [string, RequestInit])[1].body))]);

  it("reads the account's size and whether a booked ride asks it", async () => {
    const fx = db({ customer_shirt: json([{ size: null, asked: true }]) });
    vi.stubGlobal("fetch", fx);
    expect(await (await get()).json()).toEqual({ signedIn: true, size: null, asked: true });
    expect(sent(fx)).toEqual([["customer_shirt", { p_id: "c1", p_token: TOKEN }]]);
    vi.stubGlobal("fetch", db({ customer_shirt: json([{ size: "2XL", asked: false }]) }));
    expect(await (await get()).json()).toEqual({ signedIn: true, size: "2XL", asked: false });
  });
  it("holds nobody on a database without it, is signed out for a spent token, and asks nothing signed out", async () => {
    vi.stubGlobal("fetch", db({}));
    expect(await (await get()).json()).toEqual({ signedIn: true, size: null, asked: false, absent: true });
    vi.stubGlobal("fetch", db({ customer_shirt: json([]) }));
    expect(await (await get()).json()).toEqual({ signedIn: false });
    const fy = db({});
    vi.stubGlobal("fetch", fy);
    expect(await (await get({})).json()).toEqual({ signedIn: false });
    expect(fy).not.toHaveBeenCalled();
  });
  it("saves a size, or clears it, with the account's id and token", async () => {
    const fx = db({ customer_set_shirt: json(true) });
    vi.stubGlobal("fetch", fx);
    expect(await (await post({ size: "xl" })).json()).toEqual({ ok: true, size: "XL" });
    expect(await (await post({ size: "" })).json()).toEqual({ ok: true, size: null });
    expect(sent(fx).map((c) => c[1])).toEqual([{ p_id: "c1", p_token: TOKEN, p_size: "XL" }, { p_id: "c1", p_token: TOKEN, p_size: "" }]);
  });
  it("refuses a size outside the six before asking the database, and says a size a booked ride still needs", async () => {
    const fx = db({});
    vi.stubGlobal("fetch", fx);
    for (const body of [{}, { size: "XXXL" }, { size: 4 }]) {
      const r = await post(body);
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ ok: false, error: "refused", problem: "size" });
    }
    expect(fx).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", db({ customer_set_shirt: json({ code: "22023", message: "BAD_INPUT", details: "shirt" }, 400) }));
    expect(await (await post({ size: "" })).json()).toEqual({ ok: false, error: "refused", problem: "owed" });
  });
  it("says absent on a database without the function, signin for a spent session or none, and refuses another site", async () => {
    vi.stubGlobal("fetch", db({}));
    expect(await (await post({ size: "M" })).json()).toEqual({ ok: false, error: "absent" });
    vi.stubGlobal("fetch", db({ customer_set_shirt: json(false) }));
    expect(await (await post({ size: "M" })).json()).toEqual({ ok: false, error: "signin" });
    expect((await post({ size: "M" }, { ...HEADERS, cookie: "" })).status).toBe(401);
    expect((await post({ size: "M" }, { ...HEADERS, origin: "https://evil.example" })).status).toBe(403);
  });
});
