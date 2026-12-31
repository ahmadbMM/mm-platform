import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { El, openPage, type Answer, type Page } from "./fake-page";

// What a volunteer agrees to, reports and hears (the 2026-12-24 enhancements), on the portal's own page started in Node on
// a stand-in page, with a stubbed Worker: the conduct lines, Report a concern, a field that needs attention, a
// certificate's check, and the page's one live region.
vi.setConfig({ testTimeout: 20000 }); // each test starts the whole page afresh: seconds on a busy machine

// What fake-page.ts leaves out and these pages use: after(), toggleAttribute(), and a MutationObserver, told once of all
// that one draw put in and took out.
const eyes = new Set<() => void>();
let due = false;
const changed = () => { if (due) return; due = true; queueMicrotask(() => { due = false; eyes.forEach((look) => look()); }); };
const { append, before, removeChild } = El.prototype;
Object.assign(El.prototype, {
  append(this: El, ...nodes: Parameters<El["append"]>) { changed(); append.apply(this, nodes); },
  before(this: El, ...nodes: Parameters<El["before"]>) { changed(); before.apply(this, nodes); },
  removeChild(this: El, node: Parameters<El["removeChild"]>[0]) { changed(); return removeChild.call(this, node); },
  after(this: El, node: El) { const up = this.parent; if (!up) return; up.append(node); up.kids.pop(); up.kids.splice(up.kids.indexOf(this) + 1, 0, node); },
  toggleAttribute(this: El, k: string, on: boolean) { if (on) this.setAttribute(k, ""); else this.removeAttribute(k); },
});
class Eye { constructor(private readonly look: () => void) {} observe(): void { eyes.add(this.look); } }

const NOW = "2026-12-25T15:00:00Z"; // 18:00 in Riyadh
const shift = { id: "s1", title: "Beach clean-up", ride_kind: "event", event_kind: "community", date: "2026-12-25", time: "17:00 - 22:00", location: null, status: "accepted", role: null, lead: false,
  clock_in: "2026-12-25T14:00:00Z", clock_out: null, opens_at: "2026-12-25T13:00:00Z", starts_at: "2026-12-25T14:00:00Z", closes_at: "2026-12-25T19:00:00Z", briefing: null, can_work: true,
  contact_name: null, contact_phone: "+966500000010" };
const over = { status: "done", can_work: false, clock_out: "2026-12-25T14:30:00Z" };
const cut = { can_work: false, closes_at: "2026-12-25T14:30:00Z" }; // past its cut-off the same day, never marked finished
/** volunteer_me's answer: one shift, today, and the keys a newer database sends. */
const account = (sh: object = {}, more: object = {}): Answer => ({ body: { id: "v1", name: "Aisha Volunteer", hours: 4, account: null, status: "active", agreed: true, profile: true, unread: 0,
  mine: [{ ...shift, ...sh }], record: [], first_on: null, last_on: null, sessions: 1, cert_signer: null, cert_title: null, ...more } });
const profile = { status: "active", applied_at: null, profile_at: "2026-12-01T00:00:00Z", skills: null, days: [5], shirt: null, whatsapp: "0500000001", briefed: {}, name_ar: null, birth_date: "1995-04-02",
  emergency: { name: "Omar", phone: "+966500000001", relation: null } };
const entered = { closes_at: "2026-12-25T19:00:00Z", caps: { checkin: true }, briefing: null, hours_mode: "none", role: null, clock_in: "2026-12-25T14:00:00Z", counts: null };
const refuse = (error: string, status = 403): Answer => ({ status, body: { error } });
const REPORT = "Report a concern", CALL = "If something worries you, tell the staff contact at once";
const later = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

let says: Record<string, Answer | ((args: Record<string, unknown>) => Answer | Promise<Answer>)>;
let p: Page;
/** A stand-in page with the shell's live region (static/index.html), before anything runs on it. */
function shell(hash = ""): void {
  vi.resetModules();
  p?.close();
  eyes.clear();
  p = openPage((name, args) => { const a = says[name]; return typeof a === "function" ? a(args) : a ?? {}; }, { hash });
  const live = new El("div");
  live.id = "live";
  p.document.body.append(live);
  vi.stubGlobal("MutationObserver", Eye);
}
/** The portal opened at this address, once its first reads are in. */
async function open(hash: string): Promise<void> {
  shell(hash);
  await import("../src/client/main");
  await p.settle();
}
const one = (sel: string, inside: El = p.document.documentElement): El => {
  const el = inside.querySelector(sel);
  if (!el) throw new Error(`no ${sel} in: ${inside.textContent}`);
  return el;
};
const said = () => one("#live").textContent;
const heard = (words: string) => vi.waitFor(() => { expect(said()).toBe(words); }, { timeout: 5000 });
const ask = (): El => { const box = p.asked(); if (!box) throw new Error(`no dialog is open over: ${p.text()}`); return box; };
const press = async (words: string, inside?: El) => { p.button(words, inside).click(); await p.settle(); };
const write = (box: El, words: string) => { box.value = words; box.fire("input"); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
  says = { volunteer_me: account({}, { concern: true }), volunteer_profile: { body: profile }, volunteer_opportunities: { body: [] }, volunteer_enter: { body: entered },
    "/api/login": { body: { ok: true } } };
});
afterEach(() => { p.close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("Report a concern", () => {
  const PLACES: [string, string, object][] = [["Today's card", "#me", {}], ["the work page", "#work/s1", {}], ["Home after the shift", "#me", over],
    ["the shift's own page after it", "#o/s1", over], ["the page of a shift past its cut-off", "#o/s1", cut]];

  it.each(PLACES)("is not on %s until the database takes one, and no line sends anyone to it", async (_where, hash, sh) => {
    says.volunteer_me = account({ children: true, ...sh });
    await open(hash);
    expect(p.text()).toContain("Beach clean-up");
    expect(p.document.documentElement.textContent).not.toContain(REPORT);
    if (sh !== over) expect(p.text()).toContain(`${CALL}.`);
  });

  it.each(PLACES)("is on %s once it does", async (_where, hash, sh) => {
    says.volunteer_me = account(sh, { concern: true });
    await open(hash);
    const all = p.all("main button").map((b) => b.textContent), at = all.indexOf(REPORT);
    expect(at).toBeGreaterThan(-1);
    expect(all.indexOf(REPORT, at + 1)).toBe(-1);
    if (hash === "#work/s1") expect(at).toBeLessThan(all.indexOf("Find")); // above the search, not under the list
  });

  const TEXT = "A man followed a child to the car park";
  /** The pop-up on the work page, with what it is about picked and what happened typed. */
  async function typed(): Promise<void> {
    await open("#work/s1");
    await press(REPORT);
    ask().querySelectorAll("input").find((x) => x.value === "safety")?.fire("change");
    write(one("textarea", ask()), TEXT);
  }
  const kept = () => [one("textarea", ask()).value, ask().querySelectorAll("input").find((x) => x.checked)?.value];
  const signIn = async () => {
    one('input[name="username"]').value = "aisha@example.com";
    one('input[name="password"]').value = "pw";
    one("form.signin").fire("submit");
    await p.settle();
  };

  it("says it was sent in place of the form, and the next one starts empty", async () => {
    await typed();
    expect(ask().querySelectorAll("bdi").every((x) => x.textContent)).toBe(true); // a contact with only a number: no empty name before it
    await press("Send to staff");
    expect(p.asks("volunteer_concern").map((c) => c.args)).toEqual([{ p_session: "s1", p_kind: "safety", p_text: TEXT }]);
    expect(ask().textContent).toContain("Sent to staff.");
    expect(ask().querySelector("textarea")).toBeNull();
    expect(ask().querySelectorAll("button").map((b) => b.textContent)).toEqual(["Close"]);
    expect(p.document.activeElement === p.button("Close")).toBe(true);
    await press("Close");
    expect(p.asked()).toBeNull();
    await press(REPORT);
    expect(kept()).toEqual(["", undefined]);
  });

  it("keeps what was typed when it is closed, and when the limit is reached", async () => {
    await typed();
    ask().close(); // Escape, or the phone's Back
    await p.settle();
    await press(REPORT);
    expect(kept()).toEqual([TEXT, "safety"]);
    says.volunteer_concern = refuse("VOL_SLOW", 429);
    await press("Send to staff");
    expect(one('[role="alert"]', ask()).textContent).toBe("Too many reports in a short time. Wait a few minutes, or call the staff contact.");
    expect(kept()).toEqual([TEXT, "safety"]);
  });

  /** The pop-up closed while the concern is on its way; the test answers it. */
  async function closedOnTheWay(): Promise<(a: Answer) => Promise<void>> {
    let answer: (a: Answer) => void = () => undefined;
    says.volunteer_concern = () => new Promise<Answer>((r) => { answer = r; });
    await press("Send to staff");
    await press("Close");
    expect(p.asked()).toBeNull();
    return async (a) => { answer(a); await p.settle(); };
  }

  it("closed on its way comes back with the reason when it did not get through, and is only said to a screen reader when it did", async () => {
    await typed();
    await (await closedOnTheWay())("offline");
    expect(one('[role="alert"]', ask()).textContent).toBe("Not sent: No connection. Check your internet and try again.");
    expect(kept()).toEqual([TEXT, "safety"]);
    await (await closedOnTheWay())({ body: { ok: true } });
    expect(p.asked()).toBeNull();
    await heard("Sent to staff.");
  });

  it("opened again while it is on its way waits for the same answer: it is never sent twice", async () => {
    await typed();
    const answer = await closedOnTheWay();
    await press(REPORT);
    await answer({ body: { ok: true } });
    expect(ask().textContent).toContain("Sent to staff.");
    expect(p.asks("volunteer_concern")).toHaveLength(1);
  });

  it("not sent because the session had ended says so, and is back once the same volunteer has signed in", async () => {
    says.volunteer_concern = refuse("VOL_TOKEN", 401);
    await typed();
    await press("Send to staff");
    expect(p.asked()).toBeNull();
    expect(p.text()).toContain("Volunteer sign-in");
    expect(one("main .note").textContent).toBe("Not sent: You were signed out. Please sign in again.");
    await signIn();
    expect(p.location.hash).toBe("#work/s1");
    expect(one('[role="alert"]', ask()).textContent).toBe("Not sent");
    expect(kept()).toEqual([TEXT, "safety"]);
    says.volunteer_concern = { body: { ok: true } };
    await press("Send to staff");
    expect(ask().textContent).toContain("Sent to staff.");
  });

  it("is back too when the session was found ended behind the open pop-up", async () => {
    await typed();
    says.volunteer_me = { body: { signedIn: false } };
    vi.setSystemTime(Date.now() + 60000);
    p.document.fire("visibilitychange"); // the phone is picked up again: the page is read again
    await p.settle();
    p.asked()?.close();
    await p.go("#me");
    expect(p.text()).toContain("Volunteer sign-in");
    says.volunteer_me = account({}, { concern: true });
    await signIn();
    expect(kept()).toEqual([TEXT, "safety"]);
  });

  it("is back as well when it was closed on its way, the session ended meanwhile, and it did not get through", async () => {
    await typed();
    const answer = await closedOnTheWay();
    says.volunteer_me = { body: { signedIn: false } };
    vi.setSystemTime(Date.now() + 60000);
    p.document.fire("visibilitychange");
    await p.settle();
    await answer("offline");
    expect(p.asked()).toBeNull(); // nothing over the sign-in
    await p.go("#me");
    says.volunteer_me = account({}, { concern: true });
    await signIn();
    expect(kept()).toEqual([TEXT, "safety"]);
  });

  it("is never shown to the next volunteer on the phone", async () => {
    says.volunteer_concern = refuse("VOL_TOKEN", 401);
    await typed();
    await press("Send to staff");
    says.volunteer_me = account({}, { concern: true, id: "v2", name: "Badr Volunteer" });
    await signIn();
    expect(p.asked()).toBeNull();
    await press(REPORT);
    expect(kept()).toEqual(["", undefined]);
  });
});

describe("the conduct lines", () => {
  it("are part of the agreement only from its version that holds them, and name the button only where there is one", async () => {
    for (const [more, last] of [[{}, null], [{ conduct: true }, `${CALL}.`], [{ conduct: true, concern: true }, `${CALL}, or use ${REPORT}.`]] as const) {
      says.volunteer_me = account({}, { agreed: false, ...more });
      await open("#work/s1");
      expect(p.text()).toContain("Before you start");
      expect(p.all("#agree-conduct li").at(-1)?.textContent ?? null).toBe(last);
    }
  });

  it("fold with the briefing once it is ticked, and by hand where there is no briefing to tick", async () => {
    const folded = () => !one("details.brief-card").open;
    says.volunteer_enter = { body: { ...entered, children: true, briefing: "Meet at gate 3." } };
    says.volunteer_brief_ack = { body: { briefed_at: NOW } };
    await open("#work/s1");
    expect(folded()).toBe(false);
    one("#brief-s1").fire("change");
    await p.settle();
    expect(folded()).toBe(true);
    expect(one("details.brief-card").textContent).toContain(CALL); // one tap away
    says.volunteer_enter = { body: { ...entered, children: true } };
    await open("#work/s1");
    expect(folded()).toBe(false);
    one("details.brief-card").removeAttribute("open");
    one("details.brief-card").fire("toggle");
    await p.go("#me");
    await p.go("#work/s1");
    expect(folded()).toBe(true);
  });
});

describe("a field that needs attention", () => {
  /** The message of the field that is marked: said (an alert), and pointed at by its field. */
  const message = (field: El): El => {
    expect(field.getAttribute("aria-invalid")).toBe("true");
    const err = one(`#${field.getAttribute("aria-describedby")}`);
    expect(err.getAttribute("role")).toBe("alert");
    return err;
  };

  it("has its message under it, a group's inside the group, said each time and gone once it is put right", async () => {
    await open("#work/s1");
    await press(REPORT);
    await press("Send to staff");
    const kinds = one("fieldset", ask()), first = message(kinds);
    expect(first.textContent).toBe("Pick what it is about.");
    expect(first.parent === kinds).toBe(true); // never read as the next field's
    await press("Send to staff");
    expect(message(kinds) === first).toBe(false); // a new alert: the same words are said again
    expect(ask().querySelectorAll(".field-error")).toHaveLength(1);
    kinds.querySelectorAll("input")[0].fire("change");
    expect(ask().querySelectorAll(".field-error")).toHaveLength(0);
    await press("Send to staff");
    const box = one("textarea", ask());
    expect(message(box).textContent).toBe("Say what happened.");
    expect(p.document.activeElement === box).toBe(true);
  });

  it("on the profile: the days inside their group, a refused number under its box, Enter pressed in it or not", async () => {
    says.volunteer_profile = { body: { ...profile, days: [] } };
    await open("#profile");
    const days = one("#prof-form fieldset");
    one("#prof-form").fire("submit");
    await p.settle();
    expect(message(days).parent === days).toBe(true);
    days.querySelectorAll("button")[0].click();
    says.volunteer_apply = refuse("BAD_INPUT", 400);
    const wa = one('#prof-form input[type="tel"]');
    wa.focus(); // Enter in the box: it has the focus already
    one("#prof-form").fire("submit");
    await p.settle();
    expect(message(wa).textContent).toBe("Check what you typed and try again.");
    expect(message(wa).parent === wa.parent).toBe(true);
  });

  it("a certificate's code nobody has: under the code box itself, which is ready to be typed in again", async () => {
    says.volunteer_cert_check = { body: { ok: false } };
    await open("#check/ABCDEF123456");
    const box = one("main .field input");
    expect(message(box).textContent).toBe("No certificate has this code.");
    expect(message(box).parent === box.parent).toBe(true);
    expect(p.document.activeElement === box).toBe(true);
    write(box, "ABCDEF12345");
    expect(p.all(".field-error")).toHaveLength(0);
  });

});

describe("an event's name beside its date", () => {
  it("stays on one line with it on a certificate's check, its direction kept to itself", async () => {
    says.volunteer_cert_check = { body: { ok: true, kind: "session", name: "Aisha", initiative: "Night run (10K)", event_date: "2026-12-01", hours: 4, serial: "MMV-2026-00002", issued_at: NOW } };
    await open("#check/ABCDEF123456");
    const line = one("#check-res .meta");
    expect(line.kids).toHaveLength(1); // the row is a flex box: two children would stand side by side
    expect(one("bdi", line).textContent).toBe("Night run (10K)");
    expect(line.textContent).toMatch(/^Night run \(10K\) · .*1/);
  });

  it("is kept to itself in the volunteer record too", async () => {
    says.volunteer_me = account({}, { events: [{ session_id: "s0", hours: 4, on: "2026-12-01", title: "Night run (10K)", ride_kind: "event" }] });
    await open("#cert");
    expect(p.all("#record-rows li").map((x) => x.kids.length)).toEqual([3]); // the name, the date, the hours
    expect(one("#record-rows bdi").textContent).toBe("Night run (10K)");
  });
});

describe("the live region", () => {
  it("never says a line that went before it could be said, keeps nothing old, and says the same line again once it had gone", async () => {
    shell();
    const { announce, note } = await import("../src/client/ui");
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const wait = async (ms: number) => { await Promise.resolve(); vi.advanceTimersByTime(ms); await Promise.resolve(); };
    const draw = (words: string): El => { const line = note(words) as unknown as El; one("#app").append(line); return line; };
    draw("Loading…").remove();
    await wait(60);
    expect(said()).toBe("");
    let line = draw("No booking found");
    await wait(60);
    expect(said()).toBe("No booking found");
    line.remove(); line = draw("No booking found"); // drawn again with the same words: nothing new
    await wait(0);
    expect(said()).toBe("No booking found");
    await wait(60);
    line.remove();
    await wait(0);
    expect(said()).toBe("");
    draw("No booking found");
    await wait(60);
    expect(said()).toBe("No booking found");
    announce("Saved", true); // what went right is on no page
    await wait(60);
    expect(said()).toBe("Saved");
    await wait(5000);
    expect(said()).toBe("");
  });

  it("on a session's list: not the Loading… its rows replaced, and nobody found is said each time", async () => {
    says.volunteer_enter = { body: { ...entered, caps: { list: true } } };
    says.volunteer_list = { body: [{ id: "b1", name: "Dana Donor", number: 2, checked_in: false, donated: false, own: false, desk: null, mine_in: false, mine_donated: false }] };
    await open("#work/s1");
    await later(100);
    expect(said()).toBe("");
    for (const nobody of ["zzz", "yyy"]) {
      write(one("#w-q"), nobody);
      await heard("No booking found for this session.");
      write(one("#w-q"), "");
      await heard("");
      expect(one("#w-list").textContent).toContain("Dana Donor");
    }
  });
});
