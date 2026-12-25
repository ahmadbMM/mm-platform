import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { accountPlan, sameAsHeld, signinIdent } from "../account-step";
import MMAccount from "../account-shared";

// The account step every account form shares (forms/shared/account.js; the owner, 2026-10-25): the community form
// and the Defe page inline it, the Learn to ride form reads it through lib/account-step.ts. One rule for what a
// typed email or mobile becomes, and for which questions a signed-in account is asked again.

describe("the shared account step", () => {
  it("is the file the forms inline, word for word", () => {
    const src = readFileSync(new URL("../../../../../forms/shared/account.js", import.meta.url), "utf8");
    const copy = readFileSync(new URL("../account-shared.ts", import.meta.url), "utf8");
    expect(copy).toContain(src);
  });

  it("writes what was typed as customer_login takes it", () => {
    expect(signinIdent("  Sara@Example.com ")).toBe("sara@example.com");
    expect(signinIdent("055 123 4567")).toBe("+966551234567");
    expect(signinIdent("551234567")).toBe("+966551234567");
    expect(signinIdent("966551234567")).toBe("+966551234567");
    expect(signinIdent("+966 0551234567")).toBe("+966551234567");
    expect(signinIdent("00966551234567")).toBe("+966551234567");
    expect(signinIdent("+44 7700 900123")).toBe("+447700900123");
    expect(signinIdent("٠٥٥١٢٣٤٥٦٧")).toBe("+966551234567"); // Arabic-Indic digits
    expect(signinIdent("966 050 123 4567")).toBe("+966501234567"); // the code without a plus, and the trunk 0
    expect(signinIdent("")).toBe("");
  });

  // A failed sign-in says "add your country code" only when none was typed: a code typed in Arabic-Indic digits or in
  // brackets is one (2026-11-10 bug hunt).
  it("asks for the country code only when the number was typed without one", async () => {
    const none = async () => ({ data: [] });
    expect(await MMAccount.signIn(none, "٠٠٢٠١٠٠١٢٣٤٥٦٧", "pw")).toEqual({ error: "wrong", cc: false });
    expect(await MMAccount.signIn(none, "(+20) 100 123 4567", "pw")).toEqual({ error: "wrong", cc: false });
    expect(await MMAccount.signIn(none, "966 050 123 4567", "pw")).toEqual({ error: "wrong", cc: false });
    expect(await MMAccount.signIn(none, "1001234567", "pw")).toEqual({ error: "wrong", cc: true });
  });

  // A wrong password is an answer with no row. A refusal with a body (a statement timeout, the schema cache, a 5xx)
  // is "try again", never "wrong password" (2026-12-24 review).
  it("does not call a server error a wrong password", async () => {
    const fails = (error: object) => async () => ({ error });
    expect(await MMAccount.signIn(fails({ code: "57014", message: "canceling statement due to statement timeout" }), "0551234567", "pw")).toEqual({ error: "network" });
    expect(await MMAccount.signIn(fails({ code: "PGRST002", message: "Could not query the database for the schema cache" }), "0551234567", "pw")).toEqual({ error: "network" });
    expect(await MMAccount.signIn(fails({ message: "network" }), "0551234567", "pw")).toEqual({ error: "network" });
    expect(await MMAccount.signIn(fails({ code: "P0001", message: "LOCKED" }), "0551234567", "pw")).toEqual({ error: "locked" });
    expect(await MMAccount.signIn(fails({ code: "P0001", message: "RATE_LIMITED" }), "0551234567", "pw")).toEqual({ error: "busy" });
  });

  // A hand-over code is "expired" only when the server answered with no row; an error is asked once more.
  it("calls a hand-over code expired only when the server said so", async () => {
    const code = "a".repeat(48), row = { id: "c1", session_token: "t1" };
    // the tab went for the hand-over itself (the form's own link noted it), so the code signs in with no "Continue as"
    // question: that pop-up needs a page
    vi.stubGlobal("sessionStorage", { getItem: () => String(Date.now()), setItem: () => undefined, removeItem: () => undefined });
    let calls = 0;
    const once = async () => (++calls === 1 ? { error: { code: "57014", message: "timeout" } } : { data: [row] });
    expect(await MMAccount.redeem(once, code)).toEqual({ row });
    expect(calls).toBe(2);
    expect(await MMAccount.redeem(async () => ({ error: { code: "57014", message: "timeout" } }), code)).toEqual({ error: "network" });
    expect(await MMAccount.redeem(async () => ({ data: [] }), code)).toEqual({ error: "expired" });
    expect(await MMAccount.redeem(async () => ({ data: [row] }), "not-a-code")).toEqual({ error: "expired" });
    vi.unstubAllGlobals();
  });

  it("skips what the account holds, asks what it lacks, and asks again what staff flagged", () => {
    const me = { birth_date: "1994-03-12", nationality: "Egypt", instagram: "karim.rides", linkedin: null, profession: "Architect",
      workplace: "", whatsapp_same: true, heard_from: "friend", flags: ["instagram"] };
    const p = accountPlan(me, ["whatsapp", "birth_date", "nationality", "instagram", "linkedin", "profession", "workplace", "heard_from"]);
    expect(p.skip).toEqual(["whatsapp", "birth_date", "nationality", "profession", "heard_from"]);
    expect(p.ask).toEqual(["instagram", "linkedin", "workplace"]);
    expect(p.flagged).toEqual(["instagram"]);
  });

  it("asks everything of an account it knows nothing about, and a WhatsApp 'no' without its number", () => {
    expect(accountPlan(null, ["birth_date", "whatsapp"]).ask).toEqual(["birth_date", "whatsapp"]);
    expect(accountPlan({ whatsapp_same: false, whatsapp: "" }, ["whatsapp"]).ask).toEqual(["whatsapp"]);
    expect(accountPlan({ whatsapp_same: false, whatsapp: "+201001234567" }, ["whatsapp"]).skip).toEqual(["whatsapp"]);
    expect(accountPlan({ birth_date: "12/03/1994" }, ["birth_date"]).ask).toEqual(["birth_date"]); // not a date the form takes
  });

  it("asks the bike again when staff flagged it under the account's own name (type_preference)", () => {
    const p = accountPlan({ bike_type: "Road", own_bike: false, flags: ["type_preference"] }, ["bike_type", "own_bike"]);
    expect(p.ask).toEqual(["bike_type", "own_bike"]);
    expect(p.flagged).toEqual(["bike_type", "own_bike"]);
  });

  // The owner, 2026-11-09: "don't allow a flagged account field to type in the same info in the field again". The
  // booking app's _fixSame, word for word in its rules.
  it("tells a flagged answer that is what the account already holds", () => {
    const held = { name: "Sara  Alharbi", email: "Sara@Gmail.com", phone: "+966552468013", whatsapp_same: true, whatsapp: null,
      birth_date: "1994-03-12", gender: "female", nationality: "Saudi Arabia", country: "Saudi Arabia", city: "Jeddah", height: 165,
      type_preference: "Hybrid", heard_from: "friend", profession: "Architect", workplace: "Saudi Aramco", instagram: "sara.rides", x: "@SaraRides",
      emergency: { name: "Layla Alharbi", phone: "+966551234567", relation: "sibling" }, emergency2: null };
    // words: spaces tidied, the case kept
    expect(sameAsHeld("name", " Sara Alharbi ", held)).toBe(true);
    expect(sameAsHeld("name", "sara alharbi", held)).toBe(false);
    expect(sameAsHeld("profession", "Architect ", held)).toBe(true);
    expect(sameAsHeld("workplace", "Saudi  Aramco", held)).toBe(true);
    // an email in any case; a number by its last nine digits
    expect(sameAsHeld("email", " sara@gmail.com", held)).toBe(true);
    expect(sameAsHeld("phone", "0552468013", held)).toBe(true);
    expect(sameAsHeld("phone", "٠٥٥٢٤٦٨٠١٣", held)).toBe(true);
    expect(sameAsHeld("phone", "0552468014", held)).toBe(false);
    // WhatsApp: "Yes" again, and a "No" with the mobile's own number, are the same as "Yes"
    expect(sameAsHeld("whatsapp", { same: true }, held)).toBe(true);
    expect(sameAsHeld("whatsapp", { same: false, phone: "+966552468013" }, held)).toBe(true);
    expect(sameAsHeld("whatsapp", { same: false, phone: "+201001234567" }, held)).toBe(false);
    const other = { ...held, whatsapp_same: false, whatsapp: "+201001234567" };
    expect(sameAsHeld("whatsapp", { same: false, phone: "01001234567" }, other)).toBe(true);
    expect(sameAsHeld("whatsapp", { same: true }, other)).toBe(false);
    // the rest exactly; country and city as one answer
    expect(sameAsHeld("birth_date", "1994-03-12", held)).toBe(true);
    expect(sameAsHeld("birth_date", "1994-03-13", held)).toBe(false);
    expect(sameAsHeld("height", "165", held)).toBe(true);
    expect(sameAsHeld("residence", { country: "Saudi Arabia", city: "Jeddah" }, held)).toBe(true);
    expect(sameAsHeld("residence", { country: "Saudi Arabia", city: "Riyadh" }, held)).toBe(false);
    // a handle in any case and without its @
    expect(sameAsHeld("instagram", "@Sara.Rides", held)).toBe(true);
    expect(sameAsHeld("x", "sararides", held)).toBe(true);
    // a contact by name, number and relation together
    expect(sameAsHeld("emergency", { name: "Layla  Alharbi", phone: "0551234567", relation: "sibling" }, held)).toBe(true);
    expect(sameAsHeld("emergency", { name: "Layla Alharbi", phone: "0551234567", relation: "friend" }, held)).toBe(false);
    expect(sameAsHeld("emergency2", { name: "Layla Alharbi", phone: "0551234567", relation: "sibling" }, held)).toBe(false);
    // "I don't have one" (nothing) is never the same, nor is a password
    expect(sameAsHeld("linkedin", "", { linkedin: "" })).toBe(false);
    expect(sameAsHeld("password", "Ride2Work", { password: "Ride2Work" })).toBe(false);
  });
});

describe("the forms' scripted scrolling", () => {
  it("is smooth unless the phone asks for reduced motion, read at each scroll", () => {
    const M = MMAccount as unknown as { scrollBehavior: () => string };
    let reduce = false;
    vi.stubGlobal("window", { matchMedia: (q: string) => ({ matches: reduce && /prefers-reduced-motion: reduce/.test(q) }) });
    try {
      expect(M.scrollBehavior()).toBe("smooth");
      reduce = true;
      expect(M.scrollBehavior()).toBe("auto");
      vi.stubGlobal("window", {});
      expect(M.scrollBehavior()).toBe("smooth");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// A stand-in for the few parts of the DOM these helpers touch (the tests here run without a browser).
function el(tagName: string, attrs: Record<string, string> = {}, shown = true) {
  const on: Record<string, ((e: unknown) => void)[]> = {};
  const a = { ...attrs };
  return {
    tagName, type: attrs.type || "text", disabled: false, innerHTML: "", focused: 0, shown,
    getAttribute: (k: string) => a[k] ?? null,
    hasAttribute: (k: string) => k in a,
    setAttribute: (k: string, v: string) => { a[k] = v; },
    getClientRects() { return this.shown ? [1] : []; },
    focus() { this.focused++; },
    addEventListener: (k: string, f: (e: unknown) => void) => { (on[k] ||= []).push(f); },
    fire: (k: string, e: unknown = {}) => (on[k] || []).forEach((f) => f(e)),
  };
}

describe("the forms' keyboard and password boxes", () => {
  it("Enter moves to the next box shown, and the key says Next, or Go in the last", () => {
    const M = MMAccount as unknown as { enterNext: (b: unknown) => void };
    const first = el("INPUT"), hidden = el("INPUT", {}, false), last = el("INPUT", { enterkeyhint: "next" });
    const box = Object.assign(el("FORM"), { querySelectorAll: () => [first, hidden, last] });
    M.enterNext(box);
    box.fire("focusin", { target: first });
    box.fire("focusin", { target: last });
    expect(first.getAttribute("enterkeyhint")).toBe("next");
    expect(last.getAttribute("enterkeyhint")).toBe("go");
    const preventDefault = vi.fn();
    box.fire("keydown", { key: "Enter", target: first, preventDefault });
    expect(last.focused).toBe(1);
    expect(hidden.focused).toBe(0);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    box.fire("keydown", { key: "Enter", target: last, preventDefault }); // the browser sends the step
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  // An iPhone reads the word before the box's own focusin: put right only there, the last box said Next the first time,
  // and the tap that followed sent the step.
  it("the key's word is right before a box is focused, for every box shown", () => {
    const M = MMAccount as unknown as { enterNext: (b: unknown) => void };
    const first = el("INPUT", { enterkeyhint: "next" }), last = el("INPUT", { enterkeyhint: "next" }), later = el("INPUT", { enterkeyhint: "go" }, false);
    const box = Object.assign(el("FORM"), { querySelectorAll: () => [first, last, later] });
    const words = () => [first, last, later].map((b) => b.getAttribute("enterkeyhint"));
    M.enterNext(box);
    box.fire("pointerdown", { target: last });
    expect(words()).toEqual(["next", "go", "go"]);
    later.shown = true; // "Add LinkedIn"
    box.fire("pointerdown", { target: later });
    expect(words()).toEqual(["next", "next", "go"]);
    // a sign-in box inside a larger form says its own last box, whatever the form shows after it
    const inner = Object.assign(el("DIV"), { querySelectorAll: () => [first, last] });
    M.enterNext(inner);
    const e = { target: last };
    inner.fire("pointerdown", e); box.fire("pointerdown", e);
    expect(words()).toEqual(["next", "go", "go"]);
  });

  it("Enter leaves a box with suggestions too, unless an arrow key went into them", () => {
    const M = MMAccount as unknown as { enterNext: (b: unknown) => void };
    const prof = el("INPUT", { list: "prof-sugg" }), work = el("INPUT", { list: "work-sugg" });
    const box = Object.assign(el("FORM"), { querySelectorAll: () => [prof, work] });
    M.enterNext(box);
    const preventDefault = vi.fn();
    const press = (key: string) => box.fire("keydown", { key, target: prof, preventDefault });
    press("Enter");
    expect([work.focused, preventDefault.mock.calls.length]).toEqual([1, 1]);
    press("ArrowDown"); press("Enter"); // the browser picks the suggestion marked
    expect([work.focused, preventDefault.mock.calls.length]).toEqual([1, 1]);
    press("Enter"); // picked: on to the next box
    expect(work.focused).toBe(2);
    press("ArrowDown"); box.fire("input", { target: prof }); press("Enter"); // typed in again since the arrow
    expect(work.focused).toBe(3);
  });

  it("the eye shows and hides its own box and is named for what it does", () => {
    const M = MMAccount as unknown as { eyes: (r: unknown, w: (on: boolean) => string) => { hide: () => void } };
    const pwd = el("INPUT", { type: "password" });
    const eye = el("BUTTON", { "aria-controls": "pwd", "aria-pressed": "false" });
    vi.stubGlobal("document", { getElementById: (id: string) => (id === "pwd" ? pwd : null) });
    try {
      const eyes = M.eyes({ querySelectorAll: () => [eye] }, (on) => (on ? "Hide password" : "Show password"));
      expect(eye.getAttribute("aria-label")).toBe("Show password");
      eye.fire("click");
      expect([pwd.type, eye.getAttribute("aria-pressed"), eye.getAttribute("aria-label")]).toEqual(["text", "true", "Hide password"]);
      eyes.hide();
      expect([pwd.type, eye.getAttribute("aria-pressed"), eye.getAttribute("aria-label")]).toEqual(["password", "false", "Show password"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // Petromin's build puts src/live-submit.js and src/guest.js in place of design/app.js's demo submit
  // (forms/petromin/scripts/merge-design.mjs). The eye was wired in the part it replaces, so its buttons were blank and did
  // nothing; wired twice, one tap would show the password and hide it again.
  it("Petromin's page keeps the line that wires its eyes, once", () => {
    const src = (f: string) => readFileSync(new URL(`../../../../../forms/petromin/${f}`, import.meta.url), "utf8");
    const app = src("design/app.js"), cut = app.indexOf("  /* Submit: demo behaviour."), end = app.indexOf("  window.RiderRegistration");
    expect(cut > 0 && end > cut).toBe(true);
    const page = app.slice(0, cut) + src("src/live-submit.js") + src("src/guest.js") + app.slice(end);
    expect(page.match(/MMAccount\.eyes\(/g)).toHaveLength(1);
    expect(page).not.toContain('querySelectorAll(".pw-eye")');
  });
});

// The summary of a refused step the forms share: read from the source, on a box with just what it touches.
describe("the forms' error summary", () => {
  const src = readFileSync(new URL("../../../../../forms/shared/account.js", import.meta.url), "utf8");
  const make = () => {
    const list = { innerHTML: "" };
    let click: (e: unknown) => void = () => {};
    const box = { hidden: true, focused: 0, querySelector: () => list, focus() { this.focused++; }, scrollIntoView() {}, addEventListener: (_: string, f: (e: unknown) => void) => { click = f; } };
    const went: string[] = [], changed = vi.fn();
    const sum = (new Function(src + ";return MMAccount;")() as { errorSummary: (b: unknown, o: unknown) => { show: (i: unknown[]) => void; refresh: (i: unknown[]) => void; hide: () => void; on: () => boolean } })
      .errorSummary(box, { focus: (id: string) => went.push(id), changed });
    return { list, box, went, changed, sum, click: (e: unknown) => click(e) };
  };
  const a = { id: "f-name", text: "Enter <your> name" }, b = { id: "f-email", text: "Enter your email" };
  it("lists every problem as a link, takes the focus, and goes when the last one is corrected", () => {
    const { list, box, sum, changed } = make();
    sum.show([a, b]);
    expect([box.hidden, box.focused, sum.on()]).toEqual([false, 1, true]);
    expect(list.innerHTML).toBe('<li><a href="#f-name" data-f="f-name">Enter &lt;your&gt; name</a></li><li><a href="#f-email" data-f="f-email">Enter your email</a></li>');
    sum.refresh([b, { id: "f-late", text: "Not in the list" }]); // a box flagged since is not added
    expect(list.innerHTML).toBe('<li><a href="#f-email" data-f="f-email">Enter your email</a></li>');
    sum.refresh([]);
    expect([box.hidden, changed.mock.calls.length]).toEqual([true, 2]);
  });
  // Drawn again as a box is left, the line under the mouse lost its press and a screen reader read the whole list out again
  // (After the review of 2026-12-25).
  it("leaves the list alone while it says the same, and draws it again when a line's words change", () => {
    const { list, sum } = make();
    sum.show([a, b]);
    const shown = list.innerHTML;
    list.innerHTML = "untouched";
    sum.refresh([a, b]);
    expect(list.innerHTML).toBe("untouched");
    sum.refresh([a, { id: "f-email", text: "أدخل بريدك" }]); // the page's language changed
    expect(list.innerHTML).toBe(shown.replace("Enter your email", "أدخل بريدك"));
  });
  it("brings the question up from its line", () => {
    const { went, sum, click } = make(), preventDefault = vi.fn();
    sum.show([a]);
    click({ preventDefault, target: { closest: () => ({ getAttribute: () => "f-name" }) } });
    expect([went, preventDefault.mock.calls.length]).toEqual([["f-name"], 1]);
  });
});
