import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as signUp } from "../../app/api/account/signup/route";
import { PRIVACY_VERSION } from "@/content/privacy-notice";
import { EM_EMPTY, emStillWrong, type EmFields } from "../emergency";
import { emailMeant } from "../learn";
import { normalizePhone, toAsciiDigits } from "../rpc-client";
import {
  FORGOT_WA_SHOWN, forgotWaHref, herePath, idDialShown, joinName, nameTyped, newCustomerId, safeNext, signinIdentifier, signupCheck, signupDraft, signupFieldsOf,
  signupLeft, signupOpensOn, signupProblems, signupScreenOf, signupTyped, signupRefusal, siteAuthHref, withNext,
  type SignupFields,
} from "../signup";

// Create account on micromobility.sa (the user, 2026-11-19): the booking app's doSignup, checked in its order on the
// page and again on the server (lib/signup.ts), made by api/account/signup with the booking app's own functions - and
// the way to it and to Forgot password from the site's sign-in (siteAuthHref, safeNext).
const em: EmFields = { name: "Huda Ali", cc: "+966", phone: "0559876543", rel: "sibling" };
const ok: SignupFields = {
  first: "sara", last: "al harbi", gender: "female", email: " Sara@Example.com ", cc: "+966", phone: "055 123 4567", password: "ride the corniche",
  height: "165", em1: em, em2: null, privacy: true, news: false,
};
const check = (x: Partial<SignupFields>) => signupCheck({ ...ok, ...x });
const problem = (x: Partial<SignupFields>) => {
  const r = check(x);
  return "error" in r ? r : null;
};

describe("signupCheck", () => {
  it("sends what customer_signup takes, the contacts and the ride-news answer", () => {
    expect(check({})).toEqual({
      args: { p_name: "Sara Al Harbi", p_email: "sara@example.com", p_phone: "+966551234567", p_pwd: "ride the corniche", p_height: 165, p_type_preference: "Any", p_gender: "female" },
      em1: { name: "Huda Ali", phone: "+966559876543", rel: "sibling" }, em2: null, news: false,
    });
    const r = check({ news: true, em2: { name: "Omar Saleh", cc: "+20", phone: "1012345678", rel: "friend" }, height: "١٧٠" });
    expect("args" in r && [r.news, r.em2, r.args.p_height]).toEqual([true, { name: "Omar Saleh", phone: "+201012345678", rel: "friend" }, 170]);
  });
  it("asks in the booking app's order: names, gender, email, mobile, password, contacts, the notice, then the height", () => {
    const all: Partial<SignupFields> = { first: "", last: "", gender: "", email: "", phone: "", password: "", em1: EM_EMPTY, privacy: false, height: "" };
    const order: string[] = [];
    let f = { ...all };
    const fix: [keyof SignupFields, unknown][] = [["first", "Sara"], ["last", "Ali"], ["gender", "male"], ["email", "s@x.co"], ["phone", "0551234567"], ["password", "long enough pw"], ["em1", em], ["privacy", true], ["height", "180"]];
    for (const [k, v] of fix) {
      const p = problem(f);
      order.push(p ? `${p.error}${"field" in p && p.field ? `@${p.field}` : ""}${"which" in p ? `#${p.which}` : ""}` : "none");
      f = { ...f, [k]: v };
    }
    expect(order).toEqual(["enter_name@first", "enter_name@last", "gender@gender", "email_required@email", "phone_required@phone", "password_short@password", "em_name#1", "privacy@privacy", "height@height"]);
    expect(problem(f)).toBeNull();
  });
  it("keeps the booking app's name rule: letters, marks, spaces and periods, two letters a word, two words", () => {
    expect(problem({ first: "Sara1" })).toEqual({ error: "name_chars", field: "first" });
    expect(problem({ last: "Al-Harbi" })).toEqual({ error: "name_chars", field: "last" }); // the box turns a typed dash into a space first
    expect(problem({ first: "S", last: "Ali" })).toEqual({ error: "name_short", field: "first" });
    expect(problem({ last: "A. Khan" })).toEqual({ error: "name_short", field: "last" });
    expect(problem({ first: ".Sara" })).toEqual({ error: "name_chars", field: "first" });
    expect(problem({ first: "Md.", last: "Rahman" })).toBeNull();
    expect(problem({ first: "محمد", last: "العتيبي" })).toBeNull();
    expect(problem({ first: "अनिता", last: "शर्मा" })).toBeNull(); // vowel signs are marks
    const r = check({ first: "  ahmed ", last: "ALI  bin   saeed" });
    expect("args" in r && r.args.p_name).toBe("Ahmed ALI Bin Saeed");
  });
  it("refuses an email the booking app or the database would", () => {
    for (const e of ["sara", "sara@x", "sara @x.com", "sara@x.c", "a@privaterelay.appleid.com"]) expect(problem({ email: e })?.error).toBe("email_invalid");
    // a misspelt provider is asked about, as the forms ask (their checkEmail): the account was made with it before
    for (const [typed, meant] of [["sara@gmial.com", "sara@gmail.com"], ["sara@gmail.con", "sara@gmail.com"], ["sara@gmail.co", "sara@gmail.com"], ["sara@hotmail.co", "sara@hotmail.com"], ["sara@hotmial.co.uk", "sara@hotmail.co.uk"], ["sara@yahooo.com", "sara@yahoo.com"], ["sara@company.con", "sara@company.com"]]) {
      expect(problem({ email: typed }), typed).toEqual({ error: "email_meant", field: "email" });
      expect(signupProblems({ ...ok, email: typed }), typed).toEqual([{ error: "email_meant", field: "email" }]);
      expect(emailMeant(typed)?.fix, typed).toBe(meant);
    }
    for (const ok of ["sara@gmail.com", "sara@hotmail.co.uk", "sara@yahoo.fr", "sara@outlook.sa", "sara@mail.com", "sara@live.com", "sara@me.com", "sara@example.com", "sara@micromobility.sa", "s@x.co", "not an email"]) expect(emailMeant(ok), ok).toBeNull();
    // invisible marks an Arabic keyboard brings are taken out, not kept in the address
    const r = check({ email: "‏sara@example.com‎" });
    expect("args" in r && r.args.p_email).toBe("sara@example.com");
  });
  // After the review of 2026-12-25: a real domain that only looks like a provider's was refused at every press, on the page
  // and by the server, so its owner could never sign up; the Petromin form asks once and keeps it.
  it("asks about a domain that only looks like a provider's once, and keeps the same address sent again", () => {
    for (const e of ["n@umail.iu.edu", "n@tmail.com", "n@smail.com", "n@mycloud.com", "n@yahooinc.com", "n@gmial.com", "n@hotmial.co.uk"]) {
      expect(emailMeant(e)?.soft, e).toBe(true);
      expect(problem({ email: e }), e).toEqual({ error: "email_meant", field: "email" });
      expect(problem({ email: ` ${e.toUpperCase()} `, emailKept: e }), e).toBeNull();
      expect(signupProblems({ ...ok, email: e, emailKept: e }), e).toEqual([]);
      // another address is asked about on its own
      expect(signupProblems({ ...ok, email: `x${e}`, emailKept: e }), e).toEqual([{ error: "email_meant", field: "email" }]);
    }
    // a provider with a wrong ending and an ending that does not exist are never right, however often they are sent
    for (const e of ["n@gmail.con", "n@hotmail.co", "n@yahoo.co", "n@gmial.con", "n@company.con"]) {
      expect(emailMeant(e)?.soft, e).toBe(false);
      expect(problem({ email: e, emailKept: e }), e).toEqual({ error: "email_meant", field: "email" });
      expect(signupProblems({ ...ok, email: e, emailKept: e }), e).toEqual([{ error: "email_meant", field: "email" }]);
    }
    // real mail services with a name near a provider's (the Petromin form's list) are never asked about
    for (const e of ["n@pcloud.com", "n@myyahoo.com", "n@hostmail.com", "n@postmail.com", "n@fastmail.com", "n@protonmail.com", "n@zohomail.com"]) expect(emailMeant(e), e).toBeNull();
  });
  it("reads the mobile under its dial code, as the booking app stores it", () => {
    expect(problem({ phone: "0551234" })).toEqual({ error: "phone_invalid", field: "phone" });
    expect(problem({ phone: "0451234567" })).toEqual({ error: "phone_invalid", field: "phone" }); // a Saudi number must be a mobile
    expect(problem({ cc: "+1", phone: "4155550123456789" })).toEqual({ error: "phone_invalid", field: "phone" }); // 15 digits at most with the code
    const at = (cc: string, phone: string) => { const r = check({ cc, phone }); return "args" in r ? r.args.p_phone : null; };
    expect(at("+966", "٠٥٥١٢٣٤٥٦٧")).toBe("+966551234567");
    expect(at("+966", "+20 101 234 5678")).toBe("+201012345678"); // typed with its own code
    expect(at("+20", "01012345678")).toBe("+201012345678"); // the trunk 0 goes
    expect(at("+91", "9198765432")).toBe("+919198765432"); // an Indian mobile that starts 91 is not the code twice
  });
  it("keeps the password rule: 8 characters or more, not one too easy to guess", () => {
    expect(problem({ password: "short1A" })).toEqual({ error: "password_short", field: "password" });
    expect(problem({ password: "Password123" })).toEqual({ error: "password_common", field: "password" });
    expect(problem({ password: "aaaaaaaaaa" })).toEqual({ error: "password_common", field: "password" });
    expect(problem({ password: " spaced out " })).toBeNull(); // never trimmed
  });
  it("asks the first emergency contact, and the second only when any of its boxes is filled", () => {
    expect(problem({ em1: EM_EMPTY })).toEqual({ error: "em_name", which: 1 });
    expect(problem({ em1: { ...em, phone: "055 123 4567" } })).toEqual({ error: "em_self", which: 1 });
    expect(problem({ em2: { ...EM_EMPTY } })).toBeNull();
    expect(problem({ em2: { ...EM_EMPTY, name: "Omar Saleh" } })).toEqual({ error: "em_phone", which: 2 });
    expect(problem({ em2: { ...em } })).toEqual({ error: "em_same", which: 2 });
    expect(problem({ em2: { name: "Omar Saleh", cc: "+966", phone: "0501112222", rel: "" } })).toEqual({ error: "em_relation", which: 2 });
  });
  it("needs the Privacy Notice box; ride news may stay empty", () => {
    expect(problem({ privacy: false })).toEqual({ error: "privacy", field: "privacy" });
    expect(problem({ news: false })).toBeNull();
  });
  it("takes a height of 80 to 250 cm", () => {
    for (const h of ["79", "251", "1.65", "abc", ""]) expect(problem({ height: h })).toEqual({ error: "height", field: "height" });
    expect(problem({ height: "80" })).toBeNull();
    expect(problem({ height: "250" })).toBeNull();
  });
});

describe("the name boxes as typed", () => {
  it("turn a dash into a space and drop what the rule refuses, saying so", () => {
    expect(nameTyped("Al-Harbi")).toEqual({ value: "Al Harbi", dropped: false });
    expect(nameTyped("Sara2")).toEqual({ value: "Sara", dropped: true });
    expect(nameTyped("Md..")).toEqual({ value: "Md.", dropped: false });
    expect(nameTyped("محمد")).toEqual({ value: "محمد", dropped: false });
  });
  it("are joined with every word capitalised", () => {
    expect(joinName("o'brien", "mc.donald")).toBe("O'Brien Mc.Donald");
  });
});

describe("signupFieldsOf", () => {
  it("reads only what the form sends, each to a sane length", () => {
    expect(signupFieldsOf(null)).toEqual({ first: "", last: "", gender: "", email: "", cc: "+966", phone: "", password: "", height: "", em1: EM_EMPTY, em2: null, privacy: false, news: false, emailKept: "" });
    const f = signupFieldsOf({ first: "x".repeat(500), gender: "other", privacy: "true", news: true, em1: { name: "A", rel: "boss", cc: 5 }, em2: { name: "B", cc: "+20", phone: "1", rel: "friend" } });
    expect([f.first.length, f.gender, f.privacy, f.news, f.em1, f.em2]).toEqual([80, "", false, true, { name: "A", cc: "+966", phone: "", rel: "" }, { name: "B", cc: "+20", phone: "1", rel: "friend" }]);
  });
});

// What the device keeps while Create account is typed: twelve hours since 2026-12-30 (the owner's pick; a closed tab lost it),
// with the screen it was left on and the ride it was for.
describe("signupDraft", () => {
  const at = Date.UTC(2026, 11, 25, 9);
  const typed = { first: "Sara", last: "Al Harbi", gender: "female", email: "sara@example.com", cc: "+20", phone: "010 1234 5678", height: "165", em1: em, screen: 2, next: "/experiences/open-sports-day/2027-01-06/book" };
  it("gives the boxes back within twelve hours of the last edit, and to no one after", () => {
    const text = JSON.stringify({ at, ...typed });
    expect(signupDraft(text, at + 5_000)).toEqual(typed);
    expect(signupDraft(text, at + 12 * 3_600_000)).toEqual(typed);
    expect(signupDraft(text, at + 12 * 3_600_000 + 1)).toBeNull();
    expect(signupDraft(JSON.stringify(typed), at)).toBeNull(); // no time on it
    for (const none of [null, "", "{", "null", "[]", "5"]) expect(signupDraft(none, at), String(none)).toBeNull();
  });
  it("puts back only what a box takes, never a password, a tick, a second contact or a way off the site", () => {
    const text = JSON.stringify({ at, ...typed, gender: "x", cc: "66", password: "ride the corniche", privacy: true, news: true, em1: { name: "Huda", cc: "abc", rel: "boss" }, em2: em, screen: 7, next: "//evil.example" });
    expect(signupDraft(text, at)).toEqual({ ...typed, gender: "", cc: "+966", em1: { ...EM_EMPTY, name: "Huda" }, screen: 1, next: "" });
  });
  it("is worth keeping once anything is typed", () => {
    const none = { first: " ", last: "", gender: "" as const, email: "", cc: "+20", phone: "", height: "", em1: EM_EMPTY };
    expect(signupTyped(none)).toBe(false);
    expect(signupTyped({ ...none, height: "165" })).toBe(true);
    expect(signupTyped({ ...none, em1: { ...EM_EMPTY, name: "Huda" } })).toBe(true);
  });
});

describe("the three screens of Create account", () => {
  const none: SignupFields = { first: "", last: "", gender: "", email: "", cc: "+966", phone: "", password: "", height: "", em1: EM_EMPTY, em2: null, privacy: false, news: false };
  it("ask the same answers: every problem has its screen, and they come in the screens' order", () => {
    const at = signupProblems(none).map((p) => [signupScreenOf(p), "which" in p ? p.error : p.field]);
    expect(at).toEqual([
      [1, "first"], [1, "last"], [1, "gender"], [2, "phone"], [2, "email"], [2, "password"], [3, "height"], [3, "em_name"], [3, "em_phone"], [3, "em_relation"], [3, "privacy"],
    ]);
    expect(signupScreenOf({ error: "account_taken" })).toBe(3); // beside the button that sent it
    expect(signupScreenOf({ error: "email_taken", field: "email" })).toBe(2);
  });
  it("open again where the form was left, or on an earlier one that still wants something", () => {
    expect(signupOpensOn(none, 3)).toBe(1);
    expect(signupOpensOn({ ...ok, password: "" }, 3)).toBe(2); // the password is never kept
    expect(signupOpensOn({ ...ok, password: "" }, 1)).toBe(1);
    expect(signupOpensOn(ok, 3)).toBe(3);
  });
});

describe("signupRefusal", () => {
  it("words customer_signup's refusals as the booking app does", () => {
    expect(signupRefusal({ status: 400, message: "BAD_INPUT", details: "name_chars" }, "x")).toEqual({ error: "name_chars" });
    expect(signupRefusal({ status: 400, message: "name_short" }, "x")).toEqual({ error: "name_short" });
    expect(signupRefusal({ status: 400, message: "RATE_LIMITED" }, "x")).toEqual({ error: "rate_limited" });
    // DUPLICATE is raised for a taken email OR a taken mobile: neither box is blamed unless the database says which
    expect(signupRefusal({ status: 409, code: "23505", message: "duplicate key" }, "x")).toEqual({ error: "account_taken" });
    expect(signupRefusal({ status: 400, message: "DUPLICATE" }, "x")).toEqual({ error: "account_taken" });
    expect(signupRefusal({ status: 400, message: "DUPLICATE", details: "phone" }, "x")).toEqual({ error: "phone_taken", field: "phone" });
    expect(signupRefusal({ status: 400, message: "DUPLICATE", details: "email" }, "x")).toEqual({ error: "email_taken", field: "email" });
    expect(signupRefusal({ status: 400, code: "22023", message: "BAD_INPUT", details: "phone" }, "x")).toEqual({ error: "phone_invalid", field: "phone" });
    expect(signupRefusal({ status: 500, message: "boom" }, "x")).toEqual({ error: "connection" });
    expect(signupRefusal({ status: 0 }, "x")).toEqual({ error: "connection" });
  });
  it("tells a database that still asks the old password rule from a password too easy to guess", () => {
    const weak = { status: 400, message: "WEAK_PASSWORD" };
    expect(signupRefusal(weak, "ride the corniche")).toEqual({ error: "password_old", field: "password" });
    expect(signupRefusal(weak, "Corniche2026")).toEqual({ error: "password_common", field: "password" });
    expect(signupRefusal(weak, "short")).toEqual({ error: "password_short", field: "password" });
  });
});

describe("newCustomerId", () => {
  it("is the booking app's uid(): seven random letters and digits, then the time in base 36", () => {
    const now = Date.UTC(2026, 10, 19, 9);
    expect(newCustomerId(now, new Uint8Array([0, 1, 35, 36, 71, 200, 255]))).toBe(`01z0z${(200 % 36).toString(36)}${(255 % 36).toString(36)}${now.toString(36)}`);
    const a = newCustomerId(), b = newCustomerId();
    expect(a).toMatch(/^[0-9a-z]{7}[0-9a-z]{8,9}$/);
    expect(a).not.toBe(b);
  });
});

describe("where the sign-in and the sign-up go", () => {
  it("only to a path on this site", () => {
    expect(safeNext("/ask/club-survey?x=1#q")).toBe("/ask/club-survey?x=1#q");
    expect(safeNext("/account")).toBe("/account");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/x\nLocation: y", "javascript:alert(1)", "", "ask", "/api/account", "/API/x", null, 5]) expect(safeNext(bad)).toBeNull();
  });
  it("carry ?next= (not when it is My Account) and the language", () => {
    expect(withNext("/signup", "/live")).toBe("/signup?next=%2Flive");
    expect(withNext("/signup", "/account")).toBe("/signup");
    expect(withNext("/account", "/ask/x?y=1", "ar")).toBe("/account?next=%2Fask%2Fx%3Fy%3D1&lang=ar");
    expect(withNext("/signup", "https://evil.example", "x1")).toBe("/signup");
  });
  it("come back to the page the sign-in is on, or where it was itself to go", () => {
    expect(herePath("/live", "?lang=ar")).toBe("/live");
    expect(herePath("/account", "?handoff=expired&lang=en")).toBe("/account");
    expect(herePath("/ask/club", "?q=2")).toBe("/ask/club?q=2");
    expect(herePath("/account", "?next=%2Fask%2Fclub&lang=en")).toBe("/ask/club");
    expect(herePath("/account", "?next=https%3A%2F%2Fevil.example")).toBe("/account");
  });
  it("turn the booking app's Create account and Forgot password hand-overs into the site's own pages", () => {
    const app = (auth: string) => `https://experiences.micromobility.sa/?handoff=site&auth=${auth}&lang=ar`;
    expect(siteAuthHref(app("signup"), "/live")).toBe("/signup?next=%2Flive&lang=ar");
    expect(siteAuthHref(app("forgot"), "/account")).toBe("/forgot-password?lang=ar");
    expect(siteAuthHref(app("forgot"), "")).toBe("/forgot-password?lang=ar"); // drawn on the server: no page yet
    expect(siteAuthHref("https://experiences.micromobility.sa/?handoff=site", "/live")).toBeNull(); // any other hand-over stays
    expect(siteAuthHref("https://experiences.micromobility.sa/?auth=signup", "/live")).toBeNull();
    expect(siteAuthHref("/account", "/live")).toBeNull();
  });
  it("send a forgotten password to the booking app's WhatsApp number, the message filled in", () => {
    expect(forgotWaHref("Hi MicroMobility, I forgot my password.")).toBe("https://wa.me/966579543997?text=Hi%20MicroMobility%2C%20I%20forgot%20my%20password.");
    expect(FORGOT_WA_SHOWN).toBe("+966 57 954 3997");
  });
});

// The route, with the database answered here: what it calls, in what order, and the cookie it sets.
const ORIGIN = "https://micromobility.sa";
const TOK = "a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0a1b2c3d4";
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const post = (body: unknown, headers: Record<string, string> = {}) =>
  signUp(new Request(`${ORIGIN}/api/account/signup`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));
type Db = { exists?: (a: { p_email: string; p_phone: string }) => Response; signup?: Response; em?: Response };
function db(o: Db = {}) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const fn = String(url).split("/rpc/")[1];
    const a = JSON.parse(String(init?.body ?? "{}"));
    if (fn === "customer_exists") return o.exists ? o.exists(a) : json(false);
    if (fn === "customer_signup") return o.signup ?? json([{ id: a.p_id, session_token: TOK }]);
    if (fn === "customer_consents") return json({ privacy_version: a.p_privacy, ride_news: a.p_ride_news });
    if (fn === "customer_set_emergency") return o.em ?? json(true);
    if (fn === "customer_set_emergency2") return json(true);
    return json(null, 404);
  });
  vi.stubGlobal("fetch", f);
  return f;
}
const calls = (f: ReturnType<typeof db>) => f.mock.calls.map((c) => [String(c[0]).split("/rpc/")[1], JSON.parse(String((c as unknown as [string, RequestInit])[1].body))] as [string, Record<string, unknown>]);
const BODY = { ...ok, em2: { name: "Omar Saleh", cc: "+20", phone: "1012345678", rel: "friend" }, news: true, check: "" };

beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("api/account/signup", () => {
  it("makes the account as the booking app does and signs the site in", async () => {
    const f = db();
    const res = await post(BODY);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, name: "Sara Al Harbi" });
    const c = calls(f);
    expect(c.map(([fn]) => fn)).toEqual(["customer_exists", "customer_exists", "customer_signup", "customer_consents", "customer_set_emergency", "customer_set_emergency2", "customer_keep_create"]);
    expect(c[0][1]).toEqual({ p_email: "sara@example.com", p_phone: "" });
    expect(c[1][1]).toEqual({ p_email: "", p_phone: "+966551234567" });
    const id = c[2][1].p_id as string;
    expect(id).toMatch(/^[0-9a-z]{15,16}$/);
    expect(c[2][1]).toEqual({ p_id: id, p_name: "Sara Al Harbi", p_email: "sara@example.com", p_phone: "+966551234567", p_pwd: "ride the corniche", p_height: 165, p_type_preference: "Any", p_gender: "female" });
    expect(c[3][1]).toEqual({ p_id: id, p_token: TOK, p_privacy: PRIVACY_VERSION, p_ride_news: true });
    expect(c[4][1]).toEqual({ p_id: id, p_token: TOK, p_name: "Huda Ali", p_phone: "+966559876543", p_relation: "sibling" });
    expect(c[5][1]).toEqual({ p_id: id, p_token: TOK, p_name: "Omar Saleh", p_phone: "+201012345678", p_relation: "friend" });
    expect(res.headers.getSetCookie()).toEqual([`mm_acct=${id}~${TOK}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`, "mm_acct_next=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"]);
  });
  it("says which of the email and the mobile is taken, before making anything", async () => {
    let f = db({ exists: (a) => json(a.p_email !== "") });
    let res = await post(BODY);
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: "email_taken", field: "email" }]);
    expect(calls(f).map(([fn]) => fn)).toEqual(["customer_exists"]);
    f = db({ exists: (a) => json(a.p_phone !== "") });
    res = await post(BODY);
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: "phone_taken", field: "phone" }]);
    expect(calls(f).map(([fn]) => fn)).toEqual(["customer_exists", "customer_exists"]);
    expect(res.headers.getSetCookie()).toEqual([]);
  });
  it("checks everything again whatever the page said, and asks the database nothing then", async () => {
    const f = db();
    const res = await post({ ...BODY, privacy: false });
    expect([res.status, await res.json()]).toEqual([400, { ok: false, error: "privacy", field: "privacy" }]);
    expect(await (await post({ ...BODY, em1: { ...EM_EMPTY } })).json()).toEqual({ ok: false, error: "em_name", which: 1 });
    expect(f).not.toHaveBeenCalled();
  });
  it("asks about a look-alike domain once, and makes the account when the same address is sent again", async () => {
    let f = db();
    const body = { ...BODY, email: "Sara@umail.iu.edu" };
    let res = await post(body);
    expect([res.status, await res.json()]).toEqual([400, { ok: false, error: "email_meant", field: "email" }]);
    expect(f).not.toHaveBeenCalled();
    f = db();
    res = await post({ ...body, emailKept: "sara@umail.iu.edu" });
    expect(res.status).toBe(200);
    expect(calls(f)[2]).toMatchObject(["customer_signup", { p_email: "sara@umail.iu.edu" }]);
    // an ending that does not exist is refused whatever the page says
    res = await post({ ...BODY, email: "sara@gmail.con", emailKept: "sara@gmail.con" });
    expect([res.status, await res.json()]).toEqual([400, { ok: false, error: "email_meant", field: "email" }]);
  });
  it("words customer_signup's refusals and sets no cookie", async () => {
    db({ signup: json({ message: "RATE_LIMITED" }, 400) });
    let res = await post(BODY);
    expect([res.status, await res.json()]).toEqual([429, { ok: false, error: "rate_limited" }]);
    db({ signup: json({ code: "P0001", message: "WEAK_PASSWORD" }, 400) });
    res = await post(BODY);
    expect(await res.json()).toEqual({ ok: false, error: "password_old", field: "password" });
    db({ signup: json({ message: "down" }, 503) });
    res = await post(BODY);
    expect([res.status, await res.json()]).toEqual([502, { ok: false, error: "connection" }]);
    db({ signup: json([{ id: "x" }]) }); // no session came back
    res = await post(BODY);
    expect([res.status, await res.json(), res.headers.getSetCookie()]).toEqual([502, { ok: false, error: "connection" }, []]);
  });
  // Full review 2026-12-24: the account made while its answer was lost; the next try read "email taken", signed out.
  it("signs in to the account it just made when customer_signup's answer is lost, and goes on", async () => {
    let made = "";
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      const fn = String(url).split("/rpc/")[1];
      const a = JSON.parse(String(init?.body ?? "{}"));
      if (fn === "customer_exists") return json(false);
      if (fn === "customer_signup") { made = a.p_id; return json({ message: "timeout" }, 504); }
      if (fn === "customer_login") return json([{ id: made, session_token: TOK }]);
      return json(true);
    });
    vi.stubGlobal("fetch", f);
    const res = await post(BODY);
    expect([res.status, await res.json()]).toEqual([200, { ok: true, name: "Sara Al Harbi" }]);
    const c = calls(f as unknown as ReturnType<typeof db>);
    expect(c.map(([fn]) => fn)).toEqual(["customer_exists", "customer_exists", "customer_signup", "customer_login", "customer_consents", "customer_set_emergency", "customer_set_emergency2", "customer_keep_create"]);
    expect(c[3][1]).toEqual({ p_identifier: "sara@example.com", p_pwd: "ride the corniche" });
    expect(res.headers.getSetCookie()[0]).toBe(`mm_acct=${made}~${TOK}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`);
    // another account's session (the email was someone's all along) is never taken for the one made here
    f.mockImplementation(async (url: string) => {
      const fn = String(url).split("/rpc/")[1];
      if (fn === "customer_exists") return json(false);
      if (fn === "customer_signup") return json({ message: "timeout" }, 504);
      return json([{ id: "someoneelse", session_token: TOK }]);
    });
    const no = await post(BODY);
    expect([no.status, no.headers.getSetCookie()]).toEqual([502, []]);
  });
  it("keeps the account made and signed in when a contact does not save, and saves no second one then", async () => {
    const f = db({ em: json({ message: "BAD_INPUT", details: "em_phone" }, 400) });
    const res = await post(BODY);
    expect(res.status).toBe(200);
    expect(calls(f).map(([fn]) => fn)).not.toContain("customer_set_emergency2");
  });
  it("answers only this site's own pages", async () => {
    const f = db();
    const res = await post(BODY, { origin: "https://evil.example" });
    expect([res.status, await res.json()]).toEqual([403, { ok: false, error: "origin" }]);
    expect(f).not.toHaveBeenCalled();
  });
});

// The booking app's UX round (2026-12-08): every mistake of Create account at once, each beside its box, and the
// sign-in's dial-code picker for a number typed without its country code.
describe("the form pages' name rules on the sign-up (full review 2026-12-24)", () => {
  it("refuses a name in two alphabets and a placeholder word, under the box that has it", () => {
    expect(problem({ first: "Test", last: "User" })).toEqual({ error: "name_real", field: "first" });
    expect(problem({ last: "Unknown" })).toEqual({ error: "name_real", field: "last" });
    expect(problem({ first: "محمد", last: "Ali" })).toEqual({ error: "name_alphabet", field: "last" });
    expect(problem({ first: "Saraسارة" })).toEqual({ error: "name_alphabet", field: "first" });
    expect(problem({ first: "محمد", last: "العلي" })).toBeNull();
    expect(problem({ first: "Tessa", last: "Guestner" })).toBeNull(); // a word that only holds one
    expect(signupProblems({ ...ok, first: "Test", last: "Admin" })).toEqual([{ error: "name_real", field: "first" }, { error: "name_real", field: "last" }]);
    expect(signupProblems({ ...ok, first: "محمد", last: "Ali" })).toEqual([{ error: "name_alphabet", field: "last" }]);
  });
});

describe("signupProblems", () => {
  it("is empty when signupCheck takes the fields", () => {
    expect(signupProblems(ok)).toEqual([]);
  });
  it("names every box's mistake at once, in the order the boxes stand", () => {
    const ps = signupProblems({ ...ok, first: "", last: "x", gender: "", email: "nope", phone: "12", password: "short", height: "40", em1: EM_EMPTY, privacy: false });
    expect(ps).toEqual([
      { error: "enter_name", field: "first" },
      { error: "name_short", field: "last" },
      { error: "gender", field: "gender" },
      { error: "phone_invalid", field: "phone" },
      { error: "email_invalid", field: "email" },
      { error: "password_short", field: "password" },
      { error: "height", field: "height" },
      { error: "em_name", which: 1 },
      { error: "em_phone", which: 1 },
      { error: "em_relation", which: 1 },
      { error: "privacy", field: "privacy" },
    ]);
  });
  it("checks a second contact only when any of its boxes is filled, against the rider's and the first contact's numbers", () => {
    expect(signupProblems({ ...ok, em2: EM_EMPTY })).toEqual([]);
    expect(signupProblems({ ...ok, em2: { name: "Omar Ali", cc: "+966", phone: "0559876543", rel: "" } })).toEqual([
      { error: "em_same", which: 2 }, { error: "em_relation", which: 2 },
    ]);
    expect(signupProblems({ ...ok, em1: { ...em, phone: "0551234567" } })).toEqual([{ error: "em_self", which: 1 }]);
  });
  it("reads Devanagari and Bengali digits in the mobile", () => {
    expect(signupProblems({ ...ok, phone: "०५५ १२३ ४५६७" })).toEqual([]);
    expect(signupProblems({ ...ok, phone: "০৫৫ ১২৩ ৪৫৬৭" })).toEqual([]);
  });
});

describe("the sign-in's dial-code picker", () => {
  it("shows for a number typed without + or 00, never for an email", () => {
    expect(idDialShown("0551234567")).toBe(true);
    expect(idDialShown("010 1234 5678")).toBe(true);
    expect(idDialShown("٠٥٥١٢٣٤٥٦٧")).toBe(true);
    expect(idDialShown("+201012345678")).toBe(false);
    expect(idDialShown("00201012345678")).toBe(false);
    expect(idDialShown("sara@example.com")).toBe(false);
    expect(idDialShown("05")).toBe(false);
  });
  it("sends a number under another country's code in its + form, and anything else as typed", () => {
    expect(signinIdentifier("010 1234 5678", "+20")).toBe("+201012345678");
    expect(signinIdentifier("0551234567", "+966")).toBe("0551234567");
    expect(signinIdentifier("sara@example.com", "+20")).toBe("sara@example.com");
    expect(signinIdentifier("+971501234567", "+20")).toBe("+971501234567");
    expect(signinIdentifier("07 48 29 15 36", "+225")).toBe("+2250748291536"); // its own 0, as the form pages store it
  });
  it("reads Arabic, Persian, Devanagari and Bengali digits in a mobile", () => {
    expect(toAsciiDigits("٠١۲३৪")).toBe("01234");
    expect(normalizePhone("०५५१२३४५६७")).toBe("+966551234567");
    expect(normalizePhone("০৫৫১২৩৪৫৬৭")).toBe("+966551234567");
  });
});

// After the review of 2026-12-25: the booking's details step and Learn to ride's sign-in still refused a tap made while the
// check was working, where the sign-in and the sign-up wait for its token and go by themselves (Turnstile.tsx useCheckToken).
describe("the person check", () => {
  it("is waited for by every form that draws it, never refused on the spot", () => {
    const dir = join("src", "components");
    const forms = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"))
      .map((f) => [f, readFileSync(join(dir, f), "utf8")] as const).filter(([, s]) => s.includes("<Turnstile "));
    expect(forms.length).toBeGreaterThanOrEqual(3); // a booking's Your details draws the sign-up's own form since 2026-12-30
    for (const [f, s] of forms) {
      expect(s, f).toContain("if (busy || ck.held()) return;");
      expect(s, f).toContain("if (TURNSTILE_SITE_KEY && !check) { setAgain((n) => n + 1); ck.hold(); return; }");
      expect(s, f).toContain("disabled={busy || ck.waiting}");
    }
  });
});

describe("signupLeft", () => {
  it("says a box's own mistake as it is left, and nothing about an empty one", () => {
    const empty: SignupFields = { ...ok, first: "", last: "", gender: "", email: "", phone: "", password: "", height: "", em1: EM_EMPTY, privacy: false };
    for (const at of ["first", "last", "email", "phone", "password", "height", "1-name", "1-phone", "2-name"] as const) expect(signupLeft(empty, at), at).toBeNull();
    expect(signupLeft({ ...empty, email: "nope" }, "email")).toEqual({ error: "email_invalid", field: "email" });
    expect(signupLeft({ ...empty, phone: "0551" }, "phone")).toEqual({ error: "phone_invalid", field: "phone" });
    expect(signupLeft({ ...empty, height: "40" }, "height")).toEqual({ error: "height", field: "height" });
    expect(signupLeft({ ...empty, first: "sara" }, "first")).toBeNull(); // the last name is not typed yet
    expect(signupLeft({ ...empty, em1: { ...EM_EMPTY, name: "Huda Ali", phone: "12" } }, "1-name")).toBeNull();
    expect(signupLeft({ ...empty, em1: { ...EM_EMPTY, name: "Huda Ali", phone: "12" } }, "1-phone")).toEqual({ error: "em_phone", which: 1 });
  });
  // A wrong number stopped being said once the relation below it was picked (After the review of 2026-12-25).
  it("keeps a contact's other problems while one of its boxes is corrected", () => {
    const one: EmFields = { name: "", cc: "+966", phone: "12", rel: "" }, two: EmFields = { ...em };
    const shown = [{ error: "em_name", which: 1 }, { error: "em_phone", which: 1 }, { error: "em_relation", which: 1 }, { error: "em_same", which: 2 }] as const;
    const left = (a: EmFields, b: EmFields) => emStillWrong([...shown], [one, two], [a, b]).map((p) => p.error);
    expect(left({ ...one, rel: "friend" }, two)).toEqual(["em_name", "em_phone", "em_same"]);
    expect(left({ ...one, name: "H" }, two)).toEqual(["em_phone", "em_relation", "em_same"]);
    expect(left({ ...one, cc: "+971" }, two)).toEqual(["em_name", "em_relation"]); // the code is part of the number
    expect(left(one, { ...two, phone: "0559876544" })).toEqual(["em_name", "em_phone", "em_relation"]);
    expect(left(one, { ...two, name: "Huda" })).toEqual(["em_name", "em_phone", "em_relation", "em_same"]);
  });
  it("finds nothing where the box is right", () => {
    for (const at of ["first", "last", "email", "phone", "password", "height", "1-name", "1-phone"] as const) expect(signupLeft(ok, at), at).toBeNull();
  });
});
