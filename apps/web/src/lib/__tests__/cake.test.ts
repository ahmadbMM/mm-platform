import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type FC, type ReactElement, type ReactNode } from "react";
// The site has no @types/react-dom; this test needs one function of it.
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import CakeCard from "../../components/account/CakeCard";
import { TxProvider } from "../../i18n/TxProvider";
import { CAKE_MAX_BYTES, CAKE_STEPS, cakeChoice, cakeFit, cakeOf, cakePicOk, cakePicPath, cakeProblem, cakeRefusal, cakeShown } from "../cake";
import { GET, POST } from "../../app/api/account/cake/route";
import { POST as PICTURE } from "../../app/api/account/cake/picture/route";
import { CAKE_WORDS } from "../../components/account/Cake.words";
import { ACC_WORDS } from "../../components/account/AccountMenu.words";
import { LOCALES } from "../../i18n/locales";
import { FIX_PAGES, fixPageFor, onFixPage } from "../fix-pages";
import { ACC_PAGES, accountRoute, pageTitle } from "../account-menu";

// The database's project address has a 20-letter name, as the database's own check of a picture's address asks.
const PROJECT = "https://abcdefghij0123456789.supabase.co";
const PIC = `${PROJECT}/storage/v1/object/public/photos/p/ck0123456789abcdef0123456789abcdef.jpg`;

describe("the birthday cake (lib/cake.ts)", () => {
  it("is a picture or the name, read from customer_cake's row", () => {
    expect(cakeChoice("pic")).toBe("pic");
    expect(cakeChoice("name")).toBe("name");
    for (const bad of ["", "Pic", "photo", null, undefined, 1]) expect(cakeChoice(bad)).toBeNull();
    expect(cakeOf({ choice: "pic", pic: PIC, asked: false })).toEqual({ choice: "pic", pic: PIC, asked: false });
    expect(cakeOf({ choice: "name", pic: PIC, asked: false })).toEqual({ choice: "name", pic: null, asked: false });
    expect(cakeOf({ choice: null, pic: null, asked: true })).toEqual({ choice: null, pic: null, asked: true });
    expect(cakeOf(undefined)).toBeNull();
  });
  it("is shown to a member who is asked, or anyone who has answered", () => {
    expect(cakeShown({ choice: null, asked: true })).toBe(true);
    expect(cakeShown({ choice: "name", asked: false })).toBe(true);
    expect(cakeShown({ choice: null, asked: false })).toBe(false);
    expect(cakeShown(null)).toBe(false);
  });
  it("takes only a picture of the public photos bucket under p/, as the database does", () => {
    expect(cakePicOk(PIC)).toBe(true);
    expect(cakePicOk(PIC, `${PROJECT}/storage/v1/object/public/photos/`)).toBe(true);
    expect(cakePicOk(PIC, "https://zzzzzzzzzzzzzzzzzzzz.supabase.co/storage/v1/object/public/photos/")).toBe(false);
    for (const bad of [
      PIC.replace("https:", "http:"), PIC.replace("/p/", "/q/"), PIC.replace(".jpg", ".gif"), PIC.replace("public/photos", "public/other"),
      PIC.replace("abcdefghij0123456789", "short"), `${PROJECT}/storage/v1/object/public/photos/p/a.b.jpg`, "", null, 3,
    ]) expect(cakePicOk(bad), String(bad)).toBe(false);
  });
  it("says what an answer lacks, and reads the database's refusal", () => {
    expect(cakeProblem({ choice: null, pic: null })).toBe("pick");
    expect(cakeProblem({ choice: "pic", pic: null })).toBe("pic");
    expect(cakeProblem({ choice: "pic", pic: PIC })).toBeNull();
    expect(cakeProblem({ choice: "name", pic: null })).toBeNull();
    expect(cakeRefusal({ message: "BAD_INPUT", details: "cake" })).toBe("pick");
    expect(cakeRefusal({ message: "BAD_INPUT", details: "cake_pic" })).toBe("pic");
    expect(cakeRefusal({ message: "BAD_INPUT cake_pic" })).toBe("pic");
    expect(cakeRefusal({ message: "BAD_INPUT", details: "sport" })).toBeNull();
    expect(cakeRefusal({ message: "RATE_LIMITED" })).toBeNull();
  });
  it("shrinks a picture as the booking app does: 1600 px on its longer side at most, never made larger", () => {
    expect(CAKE_MAX_BYTES).toBe(1_000_000);
    expect(CAKE_STEPS).toEqual([[1600, 0.9], [1600, 0.8], [1280, 0.8], [1024, 0.75]]);
    expect(cakeFit(4000, 3000, 1600)).toEqual([1600, 1200]);
    expect(cakeFit(3000, 4000, 1024)).toEqual([768, 1024]);
    expect(cakeFit(800, 600, 1600)).toEqual([800, 600]);
    expect(cakeFit(0, 600, 1600)).toEqual([0, 0]);
    expect(cakePicPath("0123456789abcdef")).toBe("p/ck0123456789abcdef.jpg");
    expect(cakePicPath("../x")).toBeNull();
  });
  it("has its page on My Account, where the check-up sends an owed cake", () => {
    expect(ACC_PAGES.indexOf("cake")).toBe(ACC_PAGES.indexOf("sport") + 1);
    expect(ACC_PAGES.indexOf("shirt")).toBe(ACC_PAGES.indexOf("cake") + 1);
    expect(accountRoute(["cake"])).toEqual({ view: "account", page: "cake" });
    expect(pageTitle("cake", ACC_WORDS.en, { calendar: "", notifications: "", updates: "", learn: "", results: "", shirt: "", riders: "", friends: "", cake: CAKE_WORDS.en.title })).toBe("Birthday cake");
    expect(FIX_PAGES.cake).toBe("/account/cake");
    expect(fixPageFor(["cake"])).toBe("/account/cake");
    expect(onFixPage("/account/cake", ["cake"])).toBe(true);
  });
});

describe("the words", () => {
  it("are complete in every language the site speaks, and never emoji", () => {
    expect(Object.keys(CAKE_WORDS).sort()).toEqual(LOCALES.map((l) => l.code).sort());
    const keys = Object.keys(CAKE_WORDS.en).sort();
    for (const [loc, w] of Object.entries(CAKE_WORDS)) {
      expect(Object.keys(w).sort(), loc).toEqual(keys);
      for (const [k, v] of Object.entries(w)) {
        expect(v.trim(), `${loc} ${k}`).not.toBe("");
        expect(v, `${loc} ${k}`).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
      }
    }
  });
  it("are the user's own in English and Arabic", () => {
    expect(CAKE_WORDS.en).toMatchObject({ title: "Birthday cake", optPic: "My picture", optName: "Just my name", errNoPic: "Choose a picture, or pick Just my name.", errRead: "That picture could not be read. Try another one." });
    expect(CAKE_WORDS.ar).toMatchObject({ title: "كعكة عيد الميلاد", optPic: "صورتي", optName: "اسمي فقط" });
  });
});

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const Tx = TxProvider as FC<{ locale: string; dict: Record<string, string> | null; children?: ReactNode }>;
const card = (locale: string, initial: { choice: "pic" | "name" | null; pic: string | null }, name = "Sara Ali") =>
  renderToStaticMarkup(createElement(Tx, { locale, dict: null }, createElement(CakeCard, { initial, name })));

describe("the card", () => {
  it("reads a picture on file as its thumbnail with Change, and the name as Just my name and the name", () => {
    const pic = card("en", { choice: "pic", pic: PIC });
    expect(pic).toContain(`src="${PIC}"`);
    expect(pic).toContain(">Change<");
    expect(pic).not.toContain(CAKE_WORDS.en.ask);
    const nm = card("en", { choice: "name", pic: null });
    expect(nm).toContain(">Just my name<");
    expect(nm).toContain(">Sara Ali<");
    expect(nm).toContain(">Change<");
  });
  it("asks with no answer: the question, its explanation, the two choices and Save", () => {
    const html = card("ar", { choice: null, pic: null });
    for (const t of [CAKE_WORDS.ar.ask, CAKE_WORDS.ar.sub, CAKE_WORDS.ar.optPic, CAKE_WORDS.ar.optName, ACC_WORDS.ar.save]) expect(html).toContain(t);
    expect(html.match(/aria-pressed="true"/g)).toBeNull();
    expect(html).toContain('class="ac-go bt-save"');
    expect(html).not.toContain('type="file"');
    expect(html).not.toContain(ACC_WORDS.ar.cancel);
  });
});

const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
const HEADERS = { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${TOKEN}`, "content-type": "application/json" };
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const db = (answers: Record<string, Response>, storage?: Response) => vi.fn(async (url: string) => {
  if (url.includes("/storage/v1/")) return storage ? storage.clone() : json({ Key: "photos/p/x.jpg" });
  const a = answers[url.split("/rpc/")[1]];
  return a ? a.clone() : json({ code: "PGRST202", message: "Could not find the function" }, 404);
});
const sent = (fx: ReturnType<typeof db>) => fx.mock.calls.map((c) => [String(c[0]).split("/rpc/")[1] ?? String(c[0]), (c as unknown as [string, RequestInit])[1].body]);

describe("api/account/cake", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROJECT); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const URL_ = "https://micromobility.sa/api/account/cake";
  const get = (headers: Record<string, string> = HEADERS) => GET(new Request(URL_, { headers }));
  const post = (body: unknown, headers: Record<string, string> = HEADERS) => POST(new Request(URL_, { method: "POST", headers, body: JSON.stringify(body) }));

  it("reads the account's answer and whether it is asked", async () => {
    const fx = db({ customer_cake: json([{ choice: null, pic: null, asked: true }]) });
    vi.stubGlobal("fetch", fx);
    expect(await (await get()).json()).toEqual({ signedIn: true, asked: true, choice: null, pic: null });
    expect(sent(fx).map((c) => [c[0], JSON.parse(String(c[1]))])).toEqual([["customer_cake", { p_id: "c1", p_token: TOKEN }]]);
    vi.stubGlobal("fetch", db({ customer_cake: json([{ choice: "pic", pic: PIC, asked: false }]) }));
    expect(await (await get()).json()).toEqual({ signedIn: true, asked: false, choice: "pic", pic: PIC });
  });
  it("holds nobody on a database without it, is signed out for a spent token, and asks nothing signed out", async () => {
    vi.stubGlobal("fetch", db({}));
    expect(await (await get()).json()).toEqual({ signedIn: true, asked: false, choice: null, pic: null, absent: true });
    vi.stubGlobal("fetch", db({ customer_cake: json([]) }));
    expect(await (await get()).json()).toEqual({ signedIn: false });
    const fy = db({});
    vi.stubGlobal("fetch", fy);
    expect(await (await get({})).json()).toEqual({ signedIn: false });
    expect(fy).not.toHaveBeenCalled();
  });
  it("saves a picture or the name with the account's id and token", async () => {
    const fx = db({ customer_set_cake: json(true) });
    vi.stubGlobal("fetch", fx);
    expect(await (await post({ choice: "pic", pic: PIC })).json()).toEqual({ ok: true });
    expect(await (await post({ choice: "name", pic: PIC })).json()).toEqual({ ok: true });
    expect(sent(fx).map((c) => JSON.parse(String(c[1])))).toEqual([
      { p_id: "c1", p_token: TOKEN, p_choice: "pic", p_pic: PIC },
      { p_id: "c1", p_token: TOKEN, p_choice: "name", p_pic: null },
    ]);
  });
  it("refuses no choice, or a picture that is not this site's bucket's, before asking the database", async () => {
    const fx = db({});
    vi.stubGlobal("fetch", fx);
    for (const [body, problem] of [[{}, "pick"], [{ choice: "photo" }, "pick"], [{ choice: "pic" }, "pic"], [{ choice: "pic", pic: "https://evil.example/x.jpg" }, "pic"],
      [{ choice: "pic", pic: PIC.replace("abcdefghij0123456789", "zzzzzzzzzzzzzzzzzzzz") }, "pic"]] as const) {
      const r = await post(body);
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ ok: false, error: "refused", problem });
    }
    expect(fx).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", db({ customer_set_cake: json({ code: "22023", message: "BAD_INPUT", details: "cake_pic" }, 400) }));
    expect(await (await post({ choice: "pic", pic: PIC })).json()).toEqual({ ok: false, error: "refused", problem: "pic" });
  });
  it("says absent on a database without the function, signin for a spent session or none, and refuses another site", async () => {
    vi.stubGlobal("fetch", db({}));
    expect(await (await post({ choice: "name" })).json()).toEqual({ ok: false, error: "absent" });
    vi.stubGlobal("fetch", db({ customer_set_cake: json(false) }));
    expect(await (await post({ choice: "name" })).json()).toEqual({ ok: false, error: "signin" });
    expect((await post({ choice: "name" }, { ...HEADERS, cookie: "" })).status).toBe(401);
    expect((await post({ choice: "name" }, { ...HEADERS, origin: "https://evil.example" })).status).toBe(403);
  });
});

describe("api/account/cake/picture", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROJECT); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const URL_ = "https://micromobility.sa/api/account/cake/picture";
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  const send = (body: BodyInit, headers: Record<string, string> = { ...HEADERS, "content-type": "image/jpeg" }) => PICTURE(new Request(URL_, { method: "POST", headers, body }));
  const signedIn = () => db({ customer_cake: json([{ choice: null, pic: null, asked: true }]) });

  it("stores a JPEG in the photos bucket as p/ck<letters>.jpg and answers its address, which the cake then takes", async () => {
    const fx = signedIn();
    vi.stubGlobal("fetch", fx);
    const b = (await (await send(JPEG)).json()) as { ok: boolean; pic: string };
    expect(b.ok).toBe(true);
    expect(b.pic).toMatch(new RegExp(`^${PROJECT.replace(/\./g, "\\.")}/storage/v1/object/public/photos/p/ck[0-9a-f]{32}\\.jpg$`));
    expect(cakePicOk(b.pic)).toBe(true);
    const up = fx.mock.calls.find((c) => String(c[0]).includes("/storage/v1/"))!;
    expect(String(up[0])).toBe(`${PROJECT}/storage/v1/object/photos/${b.pic.split("/public/photos/")[1]}`);
    expect((up as unknown as [string, RequestInit])[1].headers).toMatchObject({ "content-type": "image/jpeg", "x-upsert": "false" });
  });
  it("stores nothing for bytes that are not an image, a picture over 1,000,000 bytes, or a spent session", async () => {
    const fx = signedIn();
    vi.stubGlobal("fetch", fx);
    expect(await (await send(new Uint8Array([1, 2, 3, 4, 5]))).json()).toEqual({ ok: false, error: "invalid" });
    const big = new Uint8Array(CAKE_MAX_BYTES + 1); big.set(JPEG);
    expect((await send(big)).status).toBe(413);
    expect(fx).not.toHaveBeenCalled();
    const fy = db({ customer_cake: json([]) });
    vi.stubGlobal("fetch", fy);
    expect(await (await send(JPEG)).json()).toEqual({ ok: false, error: "signin" });
    expect(fy.mock.calls.some((c) => String(c[0]).includes("/storage/"))).toBe(false);
  });
  it("says absent on a database without the cake, refuses another site or no cookie, and says a refused upload", async () => {
    vi.stubGlobal("fetch", db({}));
    expect(await (await send(JPEG)).json()).toEqual({ ok: false, error: "absent" });
    expect((await send(JPEG, { ...HEADERS, origin: "https://evil.example" })).status).toBe(403);
    expect((await send(JPEG, { ...HEADERS, cookie: "" })).status).toBe(401);
    vi.stubGlobal("fetch", db({ customer_cake: json([{ choice: null, pic: null, asked: true }]) }, json({ error: "too big" }, 413)));
    expect(await (await send(JPEG)).json()).toEqual({ ok: false, error: "generic" });
  });
});
