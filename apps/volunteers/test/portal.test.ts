import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openPage, type Answer, type El, type Page, type Tab } from "./fake-page";

// The portal's own page (src/client/main.ts and everything behind it), started in Node on a stand-in page with a stubbed
// Worker: what a volunteer is told, and where they are left, when the database answers late, refuses or cannot be reached.
vi.setConfig({ testTimeout: 20000 }); // each test starts the whole page afresh: seconds on a busy machine
const NOW = "2026-12-25T15:00:00Z"; // 18:00 in Riyadh
const shift = (id: string, title: string) => ({ id, title, ride_kind: "event", event_kind: "community", date: "2026-12-25", time: "17:00 - 22:00", location: null, status: "accepted",
  role: null, lead: false, clock_in: "2026-12-25T14:00:00Z", clock_out: null, opens_at: "2026-12-25T13:00:00Z", starts_at: "2026-12-25T14:00:00Z", closes_at: "2026-12-25T19:00:00Z",
  briefing: null, can_work: true });
const account = (id: string, name: string) => ({ id, name, hours: 4, account: null, status: "active", agreed: true, profile: true, unread: 0, mine: [shift("s1", "Beach clean-up"), shift("s2", "Night run")],
  record: [], events: [{ session_id: "s0", hours: 4, on: "2026-12-01", title: "Tree planting", ride_kind: "event" }], first_on: null, last_on: null, sessions: 1, cert_signer: null, cert_title: null });
const profile = { status: "active", applied_at: null, profile_at: "2026-12-01T00:00:00Z", skills: "First aid", days: [5, 6], shirt: null, whatsapp: null, briefed: {}, name_ar: null,
  birth_date: "1995-04-02", emergency: { name: "Omar", phone: "+966500000001", relation: null } };
const booking = (id: string, name: string, number: number, more: object = {}) => ({ id, name, number, checked_in: false, donated: false, own: false, desk: null, mine_in: false, mine_donated: false, phone: null, ...more });
const refuse = (error: string, status = 403, detail?: string): Answer => ({ status, body: { error, detail } });
const SIGNED_OUT = "You were signed out. Please sign in again.";
const CLOSED = "This session is no longer open to volunteers.";
const NO_HANDOFF = "We could not sign you in from the booking app. Please sign in here.";

let says: Record<string, Answer | ((args: Record<string, unknown>) => Answer | Promise<Answer>)>;
let p: Page;
/** The portal opened at this address, once its first reads are in. */
async function open(at: { search?: string; hash?: string; tab?: Tab } = {}): Promise<void> {
  vi.resetModules();
  p = openPage((name, args) => { const a = says[name]; return typeof a === "function" ? a(args) : a ?? {}; }, at);
  await import("../src/client/main");
  await p.settle();
}
const rowOf = (name: string): El => {
  const row = p.all("#w-list .row").find((r) => r.textContent.includes(name));
  if (!row) throw new Error(`no row for ${name} in: ${p.text()}`);
  return row;
};
/** Taps a row's main button. */
async function tap(name: string, words = "Check in"): Promise<void> { p.button(words, rowOf(name)).click(); await p.settle(); }
const signInShown = () => p.text().includes("Volunteer sign-in") && !p.one("nav.tabs");
/** Answers the dialog that is open with this button. */
async function choose(words: string): Promise<void> {
  const box = p.asked();
  if (!box) throw new Error(`no dialog is open over: ${p.text()}`);
  p.button(words, box).click();
  await p.settle();
}
/** What the open pop-up lists, line by line. */
const listed = () => p.asked()?.querySelectorAll(".note").map((n) => n.textContent);
/** The phone is picked up again after a while: the page is read again behind what is on it. */
async function comeBack(): Promise<void> { vi.setSystemTime(Date.now() + 60000); p.document.fire("visibilitychange"); await p.settle(); }
const entered = { closes_at: "2026-12-25T19:00:00Z", caps: { checkin: true, undo: true, list: true, phone: true }, briefing: null, hours_mode: "none", role: null,
  clock_in: "2026-12-25T14:00:00Z", counts: { booked: 2, in: 0, donated: 0 } };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
  says = {
    volunteer_me: { body: account("v1", "Aisha Volunteer") },
    volunteer_profile: { body: profile },
    volunteer_opportunities: { body: [] },
    volunteer_enter: { body: entered },
    volunteer_list: (a) => ({ body: a.p_session === "s1" ? [booking("b1", "Dana Donor", 2), booking("b2", "Omar Rider", 3)] : [booking("b9", "Huda Runner", 9)] }),
    "/api/logout": { body: { ok: true } },
  };
});
afterEach(() => { p.close(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock("../src/client/scan"); });

describe("a mark waiting as Not sent that the database then refuses", () => {
  /** Two check-ins made with no connection, on the first session's page. */
  async function twoWaiting(): Promise<void> {
    await open({ hash: "#work/s1" });
    says.volunteer_checkin = "offline";
    await tap("Dana");
    await tap("Omar");
    expect(rowOf("Dana").textContent).toContain("Not sent");
  }

  it("is said on whatever page the volunteer is now, every one of them by name, and they stay there", async () => {
    await twoWaiting();
    await p.go("#profile");
    says.volunteer_checkin = refuse("VOL_CLOSED");
    p.window.fire("online");
    await p.settle();
    const box = p.asked();
    expect(box?.querySelector("h2")?.textContent).toBe("Not sent");
    expect(box?.querySelectorAll(".note").map((n) => n.textContent)).toEqual([`Beach clean-up · Dana Donor · Check in: ${CLOSED}`, `Beach clean-up · Omar Rider · Check in: ${CLOSED}`]);
    expect(p.location.hash).toBe("#profile");
    expect(p.one("#prof-form")).not.toBeNull();
    expect(p.asks("volunteer_checkin")).toHaveLength(3); // the two tries with no connection, and one answer for both
    p.button("Close", box ?? undefined).click();
    await p.settle();
    expect(p.asked()).toBeNull();
  });

  it("is said over another session's page, which stays open and never takes it for its own", async () => {
    await twoWaiting();
    await p.go("#me");
    await p.go("#work/s2");
    expect(rowOf("Huda").textContent).toContain("Check in");
    says.volunteer_checkin = (a) => (a.p_entry_id === "b1" ? refuse("VOL_ASK_DESK", 409, "waiver") : { body: {} });
    p.window.fire("online");
    await p.settle();
    expect(p.asked()?.textContent).toContain("Beach clean-up · Dana Donor · Check in: Please send this person to the desk: the waiver is not signed.");
    expect(p.asked()?.textContent).not.toContain("Omar"); // his went through
    expect(p.location.hash).toBe("#work/s2");
    expect(p.one("#w-msg")?.textContent).toBe("");
    expect(rowOf("Huda").textContent).toContain("Check in");
  });

  it("is never dropped in silence when its own page closes: the marks go out again, and each refusal is said", async () => {
    await twoWaiting();
    says.volunteer_checkin = refuse("VOL_CLOSED");
    says.volunteer_find = refuse("VOL_CLOSED");
    const box = p.one("#w-q");
    if (box) box.value = "77";
    p.one("form.find")?.fire("submit");
    await p.settle();
    expect(p.location.hash).toBe("#me");
    expect(p.one("main .note")?.textContent).toBe(CLOSED); // why they are on Home
    expect(p.asked()?.textContent).toContain("Dana Donor");
    expect(p.asked()?.textContent).toContain("Omar Rider");
  });

  const BIKE = "Please send this person to the desk: they have a bike reserved.";
  const WAIVER = "Please send this person to the desk: the waiver is not signed.";

  it("is said by name over its own page too, every one of them, and the next look-up does not take it away", async () => {
    await twoWaiting();
    says.volunteer_checkin = (a) => refuse("VOL_ASK_DESK", 409, a.p_entry_id === "b1" ? "bike" : "waiver");
    p.window.fire("online");
    await p.settle();
    const both = [`Beach clean-up · Dana Donor · Check in: ${BIKE}`, `Beach clean-up · Omar Rider · Check in: ${WAIVER}`];
    expect(listed()).toEqual(both);
    expect(p.document.activeElement).toBe(p.asked()); // not its Close: the Enter of a search being typed does not press it
    expect(p.one("#w-msg")?.textContent).toBe(""); // never a line that names nobody above somebody else's row
    expect(p.location.hash).toBe("#work/s1");
    expect(rowOf("Dana").textContent).not.toContain("Not sent");
    p.one("form.find")?.fire("submit"); // the camera reads on under the pop-up, and looks somebody up
    await p.settle();
    expect(listed()).toEqual(both);
    await choose("Close");
    expect(p.asked()).toBeNull();
  });

  it("at its first try is the page's own line, with the person's name", async () => {
    await open({ hash: "#work/s1" });
    says.volunteer_checkin = refuse("VOL_ASK_DESK", 409, "bike");
    await tap("Dana");
    expect(p.asked()).toBeNull();
    expect(p.one("#w-msg")?.textContent).toBe(`Dana Donor: ${BIKE}`);
  });

  it("says which of a lead's marks on the team it was", async () => {
    says.volunteer_team = { body: [{ shift: 7, name: "Omar Saleh", role: null, status: "accepted", me: false, lead: false, clock_in: "2026-12-25T14:00:00Z", clock_out: null, clock_in_by: "lead", clock_out_by: null, briefed: false }] };
    says.volunteer_team_clock = "offline";
    await open({ hash: "#team/s1" });
    p.button("Check out").click();
    await p.settle();
    expect(p.one("#t-list")?.textContent).toContain("Not sent");
    says.volunteer_team_clock = refuse("NOT_FOUND", 404);
    p.window.fire("online");
    await p.settle();
    expect(listed()).toEqual(["Beach clean-up · Omar Saleh · Check out: This person is no longer on the team."]);
  });

  it("tells the lead who runs late, until they are in", async () => {
    const mate = { shift: 7, name: "Omar Saleh", role: null, status: "accepted", me: false, lead: false, clock_in: null, clock_out: null, clock_in_by: null, clock_out_by: null, briefed: false, late_min: 20 };
    says.volunteer_team = { body: [mate] };
    await open({ hash: "#team/s1" });
    expect(p.one("#t-list")?.textContent).toContain("20 min late");
    says.volunteer_team = { body: [{ ...mate, clock_in: "2026-12-25T14:00:00Z" }] };
    await open({ hash: "#team/s1" });
    expect(p.one("#t-list")?.textContent).not.toContain("late");
  });

  it("stops I have finished until it was read", async () => {
    says.volunteer_enter = { body: { ...entered, hours_mode: "clock" } };
    await twoWaiting();
    says.volunteer_checkin = (a) => (a.p_entry_id === "b1" ? refuse("VOL_ASK_DESK", 409, "bike") : { body: {} });
    const finish = async () => { p.button("I have finished").click(); await p.settle(); await choose("I have finished"); };
    await finish();
    expect(listed()).toEqual([`Beach clean-up · Dana Donor · Check in: ${BIKE}`]);
    expect(p.asks("volunteer_clock_out")).toHaveLength(0);
    await choose("Close");
    expect(p.asked()).toBeNull();
    await finish();
    expect(p.asks("volunteer_clock_out")).toHaveLength(1);
    expect(p.location.hash).toBe("#me");
  });

  it("nor is one refused as its page closes, two quick ones both by name", async () => {
    await open({ hash: "#work/s1" });
    says.volunteer_checkin = refuse("VOL_CLOSED");
    const both = [p.button("Check in", rowOf("Dana")), p.button("Check in", rowOf("Omar"))];
    for (const b of both) b.click();
    await p.settle();
    expect(p.all("dialog[open]")).toHaveLength(1);
    expect(p.asked()?.querySelectorAll(".note").map((n) => n.textContent)).toEqual([`Beach clean-up · Dana Donor · Check in: ${CLOSED}`, `Beach clean-up · Omar Rider · Check in: ${CLOSED}`]);
    expect(p.location.hash).toBe("#me");
    expect(p.one("main .note")?.textContent).toBe(CLOSED);
  });

  it("is said by its own answer when it was on its way as another was refused", async () => {
    await open({ hash: "#work/s1" });
    says.volunteer_checkin = "offline";
    await tap("Dana");
    let answer: (a: Answer) => void = () => undefined;
    says.volunteer_checkin = (a) => (a.p_entry_id === "b1" ? new Promise<Answer>((r) => { answer = r; }) : refuse("VOL_CLOSED"));
    p.window.fire("online");
    p.button("Check in", rowOf("Omar")).click();
    await p.settle();
    expect(p.asked()?.querySelectorAll(".note").map((n) => n.textContent)).toEqual([`Beach clean-up · Omar Rider · Check in: ${CLOSED}`]);
    answer({ body: {} }); // hers was in time
    await p.settle();
    expect(p.asked()?.textContent).not.toContain("Dana");
    p.window.fire("online");
    await p.settle();
    expect(p.asks("volunteer_checkin").filter((c) => c.args.p_entry_id === "b1")).toHaveLength(2); // no longer waiting
  });

  it("nor is a mark whose refusal lands after its page was left", async () => {
    await open({ hash: "#work/s1" });
    let answer: (a: Answer) => void = () => undefined;
    says.volunteer_checkin = () => new Promise<Answer>((r) => { answer = r; });
    await tap("Dana");
    await p.go("#updates");
    answer(refuse("VOL_CLOSED"));
    await p.settle();
    expect(p.asked()?.textContent).toContain("Dana Donor");
    expect(p.location.hash).toBe("#updates");
  });
});

describe("a session found ended", () => {
  it("by a mark sent again from another page: the sign-in is drawn, with why, and that marks were waiting", async () => {
    await open({ hash: "#work/s1" });
    says.volunteer_checkin = "offline";
    await tap("Dana");
    await p.go("#me");
    // the Worker clears the cookie with this answer, and "who am I" then finds nobody
    says.volunteer_checkin = () => { says.volunteer_me = { body: { signedIn: false } }; return refuse("VOL_TOKEN", 401); };
    p.window.fire("online");
    await p.settle();
    expect(signInShown()).toBe(true);
    expect(p.one("main .note")?.textContent).toBe(`Not sent: ${SIGNED_OUT}`);
    expect(p.document.documentElement.textContent).not.toContain("Dana"); // no rider is named on a signed-out phone
  });

  it("by a read behind the page: drawn even while something is being typed", async () => {
    await open({ hash: "#profile" });
    p.one("#prof-form textarea")?.focus();
    says.volunteer_me = { body: { signedIn: false } };
    vi.setSystemTime(new Date("2026-12-25T15:01:00Z"));
    p.document.fire("visibilitychange");
    await p.settle();
    expect(signInShown()).toBe(true);
    expect(p.one("main .note")?.textContent).toBe(SIGNED_OUT);
  });

  it("closes the pop-up that names the riders whose marks were refused, and says marks were not sent", async () => {
    await open({ hash: "#work/s1" });
    says.volunteer_checkin = "offline";
    await tap("Dana");
    await p.go("#me");
    says.volunteer_checkin = refuse("VOL_CLOSED");
    p.window.fire("online");
    await p.settle();
    expect(p.asked()?.textContent).toContain("Dana Donor"); // and the phone is put down as it is
    says.volunteer_me = { body: { signedIn: false } };
    await comeBack();
    expect(signInShown()).toBe(true);
    expect(p.asked()).toBeNull();
    expect(p.document.documentElement.textContent).not.toContain("Dana");
    expect(p.one("main .note")?.textContent).toBe(`Not sent: ${SIGNED_OUT}`);
  });

  it.each([["a row's menu", {}, "More for Dana Donor"], ["Has Dana donated?", { donated: true }, "Mark donated"]])("closes %s", async (_what, caps, words) => {
    says.volunteer_me = { body: { ...account("v1", "Aisha Volunteer"), mine: [{ ...shift("s1", "Blood night"), ride_kind: "blood" }] } };
    says.volunteer_enter = { body: { ...entered, caps: { ...entered.caps, ...caps } } };
    says.volunteer_list = { body: [booking("b1", "Dana Donor", 2, { checked_in: true, mine_in: true })] };
    await open({ hash: "#work/s1" });
    await tap("Dana", words);
    expect(p.asked()?.textContent).toContain("Dana Donor");
    says.volunteer_me = { body: { signedIn: false } };
    await comeBack();
    expect(signInShown()).toBe(true);
    expect(p.document.documentElement.textContent).not.toContain("Dana");
    expect(p.one("main .note")?.textContent).toBe(SIGNED_OUT);
  });

  it.each([["Get certificate", "#cert", "volunteer_cert_issue_session"], ["Make certificate", "#cert", "volunteer_cert_issue"], ["Updates", "#updates", "volunteer_updates"]])(
    "by %s: the page signs out too", async (words, hash, name) => {
      await open({ hash: "#me" });
      says[name] = refuse("VOL_TOKEN", 401);
      says.volunteer_me = "offline"; // the read behind the page does not find it out first
      await p.go(hash);
      if (hash === "#cert") { p.button(words).click(); await p.settle(); }
      expect(p.asks(name)).toHaveLength(1);
      expect(signInShown()).toBe(true);
      expect(p.one("main .note")?.textContent).toBe(SIGNED_OUT);
    });

  it("a visitor who was not signed in is told nothing about it", async () => {
    says.volunteer_me = { body: { signedIn: false } };
    await open();
    expect(signInShown()).toBe(true);
    expect(p.one("main .note")).toBeNull();
  });
});

describe("a hand-over from the booking app", () => {
  const at = { search: `?signin=${"a".repeat(48)}` };

  it("said yes to over somebody's open page shows nothing of theirs when the first read fails", async () => {
    says["/api/handoff"] = { body: { ok: true, ask: true, name: "Badr" } };
    says["/api/handoff/take"] = () => { says.volunteer_me = refuse("SERVER", 502); return { body: { ok: true } }; };
    await open(at);
    expect(p.text()).toContain("Aisha");
    expect(p.asked()?.textContent).toContain("Continue as Badr?");
    p.button("Continue").click();
    await p.settle();
    expect(p.asked()).toBeNull();
    expect(p.one("#boot-err")).not.toBeNull();
    expect(p.text()).not.toContain("Aisha");
    says.volunteer_me = { body: account("v2", "Badr Volunteer") };
    p.button("Try again").click();
    await p.settle();
    expect(p.text()).toContain("Badr");
  });

  it("nor their profile when only the profile's read fails", async () => {
    says["/api/handoff"] = { body: { ok: true, ask: true, name: "Badr" } };
    says["/api/handoff/take"] = () => { says.volunteer_me = { body: account("v2", "Badr Volunteer") }; says.volunteer_profile = refuse("SERVER", 502); return { body: { ok: true } }; };
    await open(at);
    p.button("Continue").click();
    await p.settle();
    expect(p.text()).toContain("Badr");
    await p.go("#profile");
    expect(p.document.documentElement.textContent).not.toContain("First aid");
  });

  it("said yes to that then fails says so, and asks about the account still open", async () => {
    says["/api/handoff"] = { body: { ok: true, ask: true, name: "Badr" } };
    says["/api/handoff/take"] = refuse("BAD_CODE", 400);
    await open(at);
    p.button("Continue").click();
    await p.settle();
    expect(p.one("main .note")?.textContent).toBe(NO_HANDOFF);
    expect(p.asked()?.textContent).toContain("Continue as Aisha Volunteer?");
    p.button("Not me").click();
    await p.settle();
    expect(p.asked()).toBeNull();
    expect(p.one(".signin .err")?.textContent).toBe(NO_HANDOFF);
    expect(p.one("main .note")).toBeNull(); // said once
  });

  it("that failed asks about the account open on this phone, signs nobody out by itself, and No does", async () => {
    says["/api/handoff"] = refuse("BAD_CODE", 400);
    await open(at);
    expect(p.asked()?.textContent).toContain("Continue as Aisha Volunteer?");
    expect(p.asks("/api/logout")).toHaveLength(0);
    // a sign-out that did not get through is said there, and the account stays open
    says["/api/logout"] = "offline";
    p.button("Not me").click();
    await p.settle();
    expect(p.asked()?.textContent).toContain("No connection. Check your internet and try again.");
    expect(p.one("nav.tabs")).not.toBeNull();
    says["/api/logout"] = { body: { ok: true } };
    p.button("Not me").click();
    await p.settle();
    expect(p.asked()).toBeNull();
    expect(signInShown()).toBe(true);
    expect(p.one(".signin .err")?.textContent).toBe(NO_HANDOFF);
  });

  it("that failed leaves the open account as it is on Continue", async () => {
    says["/api/handoff"] = refuse("RATE_LIMIT", 429);
    await open(at);
    p.button("Continue").click();
    await p.settle();
    expect(p.asked()).toBeNull();
    expect(p.text()).toContain("Aisha");
    expect(p.asks("/api/logout")).toHaveLength(0);
  });

  it("stays asked about when the session behind it ends; the question about that account goes with it", async () => {
    says["/api/handoff"] = { body: { ok: true, ask: true, name: "Badr" } };
    await open(at);
    says.volunteer_me = { body: { signedIn: false } };
    await comeBack();
    expect(signInShown()).toBe(true);
    expect(p.asked()?.textContent).toContain("Continue as Badr?"); // who comes next
    p.close();
    says.volunteer_me = { body: account("v1", "Aisha Volunteer") };
    says["/api/handoff"] = refuse("BAD_CODE", 400);
    await open(at);
    expect(p.asked()?.textContent).toContain("Continue as Aisha Volunteer?");
    says.volunteer_me = { body: { signedIn: false } };
    await comeBack();
    expect(signInShown()).toBe(true);
    expect(p.document.documentElement.textContent).not.toContain("Aisha");
  });

  /** A tab whose sign-in form's "Forgot your password?" was tapped: it went to the booking app for a code itself. */
  async function wentForOne(): Promise<Tab> {
    const me = says.volunteer_me;
    says.volunteer_me = { body: { signedIn: false } };
    await open();
    p.all("a").find((a) => a.textContent === "Forgot your password?")?.click();
    says.volunteer_me = me;
    p.close();
    return p.tab;
  }

  it("that this tab went for itself signs in without a question", async () => {
    const tab = await wentForOne();
    says.volunteer_me = { body: { signedIn: false } };
    says["/api/handoff"] = () => { says.volunteer_me = { body: account("v2", "Badr Volunteer") }; return { body: { ok: true } }; };
    await open({ ...at, tab });
    expect(p.asks("/api/handoff").map((c) => c.args)).toEqual([{ code: "a".repeat(48) }]);
    expect(p.asked()).toBeNull();
    expect(p.text()).toContain("Badr");
  });

  it.each([["no connection", "offline", "No connection. Check your internet and try again."], ["a fault on our side", refuse("SERVER", 502), "Something went wrong on our side. Try again in a minute."], ["a used code", refuse("BAD_CODE", 400), NO_HANDOFF]] satisfies [string, Answer, string][])(
    "that this tab went for itself and that failed (%s) asks about the open account too, and signs nobody out", async (_why, answer, words) => {
      const tab = await wentForOne();
      says["/api/handoff"] = answer;
      await open({ ...at, tab });
      expect(p.asks("/api/handoff").map((c) => c.args)).toEqual([{ code: "a".repeat(48) }]);
      expect(p.asks("/api/logout")).toHaveLength(0);
      expect(p.asked()?.textContent).toContain("Continue as Aisha Volunteer?");
      await choose("Not me");
      expect(p.asks("/api/logout")).toHaveLength(1);
      expect(signInShown()).toBe(true);
      expect(p.one(".signin .err")?.textContent).toBe(words);
    });

  it("is asked about again once somebody signed in on the form instead", async () => {
    const tab = await wentForOne();
    says.volunteer_me = { body: { signedIn: false } };
    says["/api/login"] = () => { says.volunteer_me = { body: account("v1", "Aisha Volunteer") }; return { body: { ok: true } }; };
    await open({ tab });
    for (const [name, value] of [["username", "aisha@example.com"], ["password", "pw"]]) { const box = p.one(`input[name="${name}"]`); if (box) box.value = value; }
    p.one("form.signin")?.fire("submit");
    await p.settle();
    expect(p.text()).toContain("Aisha");
    p.close();
    says["/api/handoff"] = { body: { ok: true, ask: true, name: "Badr" } };
    await open({ ...at, tab });
    expect(p.asks("/api/handoff").map((c) => c.args)).toEqual([{ code: "a".repeat(48), ask: true }]);
    expect(p.asked()?.textContent).toContain("Continue as Badr?");
  });

  it("with no code in it at all asks nothing of anyone", async () => {
    await open({ search: "?signin=x" });
    expect(p.asked()).toBeNull();
    expect(p.text()).toContain("Aisha");
    expect(p.calls.filter((c) => c.name.startsWith("/api/"))).toEqual([]);
  });
});

describe("a ticket held in front of the camera", () => {
  it("is asked for again 2.5 seconds after a look-up that never got through, and 30 after one that was answered", async () => {
    let see: (txt: string) => void = () => undefined;
    vi.doMock("../src/client/scan", async (real) => ({ ...await real<object>(), startScanner: async (_v: unknown, onText: (txt: string) => void) => { see = onText; return { stop: () => undefined }; } }));
    await open({ hash: "#work/s1" });
    p.button("Scan tickets").click();
    /** The ticket stays in view for this long: read five times a second, as the camera does. */
    const hold = async (ms: number) => { for (let i = 0; i < ms / 200; i++) { vi.setSystemTime(Date.now() + 200); see("MMC-2-qqqq1111"); await Promise.resolve(); if (i % 5 === 0) await p.settle(); } await p.settle(); };
    says.volunteer_find = "offline";
    await hold(1000);
    expect(p.asks("volunteer_find")).toHaveLength(1);
    expect(p.one("#w-msg")?.textContent).toBe("No connection. Check your internet and try again.");
    says.volunteer_find = { body: [booking("b1", "Dana Donor", 2)] };
    await hold(3000);
    expect(p.asks("volunteer_find")).toHaveLength(2);
    expect(p.one("#w-found")?.textContent).toContain("Dana Donor");
    await hold(20000);
    expect(p.asks("volunteer_find")).toHaveLength(2); // answered: not asked for every few seconds
    await hold(12000);
    expect(p.asks("volunteer_find")).toHaveLength(3);
    // too many searches is an answer too
    says.volunteer_find = refuse("VOL_SLOW", 429);
    await hold(40000);
    const n = p.asks("volunteer_find").length;
    await hold(10000);
    expect(p.asks("volunteer_find").length - n).toBeLessThanOrEqual(1);
  });
});

describe("Find, with the session's list on the phone", () => {
  const find = async (words: string) => { const q = p.one("#w-q"); if (q) q.value = words; p.one("form.find")?.fire("submit"); await p.settle(); };

  it("asks the database for someone the list still sends to the desk, and for nobody else on it", async () => {
    says.volunteer_list = { body: [booking("b1", "Dana Donor", 2, { desk: "waiver" }), booking("b2", "Omar Rider", 3), booking("b3", "Rana Rider", 4, { desk: "bike", checked_in: true })] };
    says.volunteer_find = { body: [booking("b1", "Dana Donor", 2)] }; // the desk has just had it signed
    await open({ hash: "#work/s1" });
    await find("3");
    await find("4"); // in already: the desk has nothing left to do
    expect(p.asks("volunteer_find")).toHaveLength(0);
    expect(p.one("#w-found")?.textContent).toContain("Rana Rider");
    await find("2");
    expect(p.asks("volunteer_find").map((c) => c.args)).toEqual([{ p_session: "s1", p_number: 2 }]);
    expect(p.one("#w-found")?.textContent).not.toContain("Please send this person to the desk");
    expect(p.one("#w-found")?.textContent).toContain("Check in");
  });

  const huda = booking("b1", "Huda Runner", 2, { desk: "waiver", phone: "+966512345678" });
  const omar = booking("b2", "Omar Rider", 3, { phone: "+966551112223" });
  const found = () => p.one("#w-found")?.textContent;

  it("finds someone sent to the desk by part of her mobile: the database compares whole ones, so it is asked for her number", async () => {
    says.volunteer_list = { body: [huda, omar] };
    says.volunteer_find = (a) => ({ body: a.p_number === 2 ? [{ ...huda, desk: null }] : [] });
    await open({ hash: "#work/s1" });
    await find("1234567");
    expect(p.asks("volunteer_find").map((c) => c.args)).toEqual([{ p_session: "s1", p_number: 2 }]);
    expect(p.one("#w-msg")?.textContent).toBe("");
    expect(found()).toContain("Huda Runner");
    expect(found()).toContain("Check in"); // the desk has just had it signed
  });

  it("shows the list's rows for part of a mobile that several have", async () => {
    says.volunteer_list = { body: [huda, booking("b3", "Rana Rider", 4, { phone: "0512345699" }), omar] };
    says.volunteer_find = { body: [] };
    await open({ hash: "#work/s1" });
    await find("5123456");
    expect(p.asks("volunteer_find")).toHaveLength(0);
    expect(p.one("#w-msg")?.textContent).toBe("");
    expect(found()).toContain("Huda Runner");
    expect(found()).toContain("Rana Rider");
  });

  it.each([["no connection", "offline", "No connection. Check your internet and try again."], ["too many searches", refuse("VOL_SLOW", 429), "Too many searches. Wait a few minutes, or scan the ticket."]] satisfies [string, Answer, string][])(
    "shows the list's row for them under the reason when the database did not answer: %s", async (_why, answer, words) => {
      says.volunteer_list = { body: [huda, omar] };
      says.volunteer_find = answer;
      await open({ hash: "#work/s1" });
      for (const typed of ["2", "966512345678", "1234567"]) {
        await find("3");
        expect(found()).toContain("Omar Rider");
        await find(typed);
        expect(p.one("#w-msg")?.textContent).toBe(words);
        expect(found()).toContain("Huda Runner");
        expect(found()).not.toContain("Omar Rider"); // the person looked for before, with their Check in button
      }
      await find("3");
      await find("0507778889"); // nobody on the list: the reason alone
      expect(p.one("#w-msg")?.textContent).toBe(words);
      expect(found()).toBe("");
    });

  it("says so when the database no longer has the booking number or the whole mobile", async () => {
    says.volunteer_list = { body: [huda, omar] };
    says.volunteer_find = { body: [] };
    await open({ hash: "#work/s1" });
    for (const typed of ["2", "966512345678", "512345678"]) {
      await find(typed);
      expect(p.one("#w-msg")?.textContent).toBe("No booking found for this session.");
      expect(found()).toBe("");
    }
    expect(p.asks("volunteer_find").map((c) => c.args)).toEqual([{ p_session: "s1", p_number: 2 }, { p_session: "s1", p_mobile: "966512345678" }, { p_session: "s1", p_mobile: "512345678" }]);
  });
});

describe("Sign out with marks still waiting as Not sent", () => {
  /** Two check-ins that did not get through, and the volunteer on Profile, whose Sign out they tap. */
  async function twoWaiting(): Promise<void> {
    await open({ hash: "#work/s1" });
    says.volunteer_checkin = refuse("SERVER", 502);
    await tap("Dana");
    await tap("Omar");
    await p.go("#profile");
  }
  const signOut = async () => { p.one("#sign-out")?.click(); await p.settle(); };
  const checkins = () => p.asks("volunteer_checkin").map((c) => c.args.p_entry_id);

  it("sends them once more, and asks by name before the ones left are lost: Close keeps everything", async () => {
    await twoWaiting();
    await signOut();
    expect(checkins()).toEqual(["b1", "b2", "b1"]); // still no way through: the second was not tried
    expect(p.asked()?.querySelector("h2")?.textContent).toBe("Not sent");
    expect(p.asked()?.textContent).toContain("Some marks are not sent yet.");
    expect(p.asked()?.querySelectorAll("li").map((x) => x.textContent)).toEqual(["Beach clean-up · Dana Donor · Check in", "Beach clean-up · Omar Rider · Check in"]);
    await choose("Close");
    expect(p.asks("/api/logout")).toHaveLength(0);
    expect(p.one("#prof-form")).not.toBeNull();
    says.volunteer_checkin = { body: {} };
    p.window.fire("online");
    await p.settle();
    expect(checkins()).toEqual(["b1", "b2", "b1", "b1", "b2"]);
    await signOut(); // nothing left to ask about
    expect(p.asked()).toBeNull();
    expect(signInShown()).toBe(true);
  });

  it("signs out on Sign out there, and names nobody on the signed-out phone", async () => {
    await twoWaiting();
    await signOut();
    await choose("Sign out");
    expect(p.asks("/api/logout")).toHaveLength(1);
    expect(signInShown()).toBe(true);
    expect(p.asked()).toBeNull();
    expect(p.document.documentElement.textContent).not.toContain("Dana");
    const n = checkins().length;
    p.window.fire("online");
    await p.settle();
    expect(checkins()).toHaveLength(n); // gone with the volunteer who made them
  });

  it("names nobody there either when one is refused while the sign-out is on its way", async () => {
    await twoWaiting();
    let out: (a: Answer) => void = () => undefined;
    says["/api/logout"] = () => new Promise<Answer>((r) => { out = r; });
    await signOut();
    await choose("Sign out");
    says.volunteer_checkin = refuse("VOL_CLOSED");
    p.window.fire("online");
    await p.settle();
    expect(p.asked()?.textContent).toContain("Dana Donor");
    out({ body: { ok: true } });
    await p.settle();
    expect(signInShown()).toBe(true);
    expect(p.document.documentElement.textContent).not.toContain("Dana");
  });

  it("asks once, however often Sign out was tapped while they went out", async () => {
    await twoWaiting();
    let answer: (a: Answer) => void = () => undefined;
    says.volunteer_checkin = () => new Promise<Answer>((r) => { answer = r; });
    await signOut();
    await p.go("#me");
    await p.go("#profile");
    await signOut();
    answer("offline");
    await p.settle();
    expect(p.all("dialog[open]")).toHaveLength(1);
    await choose("Close");
    expect(p.asked()).toBeNull();
    expect(p.asks("/api/logout")).toHaveLength(0);
  });

  it("asks nothing when they get through", async () => {
    await twoWaiting();
    says.volunteer_checkin = { body: {} };
    await signOut();
    expect(checkins()).toEqual(["b1", "b2", "b1", "b2"]);
    expect(p.asked()).toBeNull();
    expect(p.asks("/api/logout")).toHaveLength(1);
    expect(signInShown()).toBe(true);
  });

  it("says one the database refuses, and goes on once it was read", async () => {
    await twoWaiting();
    says.volunteer_checkin = refuse("VOL_CLOSED");
    await signOut();
    expect(listed()).toEqual([`Beach clean-up · Dana Donor · Check in: ${CLOSED}`, `Beach clean-up · Omar Rider · Check in: ${CLOSED}`]);
    expect(p.asks("/api/logout")).toHaveLength(0);
    await choose("Close");
    expect(p.asks("/api/logout")).toHaveLength(1);
    expect(signInShown()).toBe(true);
    expect(p.document.documentElement.textContent).not.toContain("Dana");
  });

  it("waits for a mark whose first try is still on its way", async () => {
    await open({ hash: "#work/s1" });
    let answer: (a: Answer) => void = () => undefined;
    says.volunteer_checkin = () => new Promise<Answer>((r) => { answer = r; });
    await tap("Dana");
    await p.go("#profile");
    await signOut();
    expect(p.asks("/api/logout")).toHaveLength(0);
    says.volunteer_checkin = refuse("SERVER", 502);
    answer("offline");
    await p.settle();
    expect(p.asked()?.querySelectorAll("li").map((x) => x.textContent)).toEqual(["Beach clean-up · Dana Donor · Check in"]);
    expect(p.asks("/api/logout")).toHaveLength(0);
  });

  it("found ended meanwhile: the sign-in says why, and that marks were waiting", async () => {
    await twoWaiting();
    says.volunteer_checkin = refuse("VOL_TOKEN", 401);
    await signOut();
    expect(p.asks("/api/logout")).toHaveLength(0);
    expect(p.asked()).toBeNull();
    expect(signInShown()).toBe(true);
    expect(p.one("main .note")?.textContent).toBe(`Not sent: ${SIGNED_OUT}`);
  });
});

describe("a certificate already fetched on this page", () => {
  it("still opens once the day's ten are used up; one never fetched says so", async () => {
    says.volunteer_cert_issue_session = { body: { ok: true, kind: "session", serial: "MMV-0001", code: "ABCDEF123456", name: "Aisha Volunteer", hours: 4 } };
    await open({ hash: "#cert" });
    const share = async () => { p.button("Share").click(); await p.settle(); };
    await share();
    expect(p.asked()?.textContent).toContain("Share your certificate");
    p.button("Close").click();
    await p.settle();
    says.volunteer_cert_issue_session = refuse("VOL_SLOW", 429);
    await share();
    expect(p.asks("volunteer_cert_issue_session")).toHaveLength(2); // the database is still asked first
    expect(p.asked()?.textContent).toContain("Share your certificate");
    expect(p.one("main .note")).toBeNull();
    p.close();
    await open({ hash: "#cert" }); // a new visit has no copy
    await share();
    expect(p.asked()).toBeNull();
    expect(p.one("main .note")?.textContent).toBe("Ten certificates were made in the last day. Try again tomorrow.");
  });
});

describe("the shell page", () => {
  it("never waits for boot.js, which the service worker does not keep", () => {
    const html = readFileSync(join(__dirname, "..", "static", "index.html"), "utf8");
    // async, not defer: deferred scripts and the app's module run in the page's order, one after the other
    expect(html).toContain('<script src="/boot.js" async></script>');
    expect(readFileSync(join(__dirname, "..", "static", "sw.js"), "utf8")).not.toContain("boot.js");
  });
});

describe("the work points on Home", () => {
  const levels = [{ points: 5, pct: 50 }, { points: 10, pct: 100 }];
  const home = async (points: unknown) => { says.volunteer_me = { body: { ...account("v1", "Aisha Volunteer"), points } }; await open({ hash: "#me" }); return p.one("#points"); };
  it("are a bar to the next discount, with Redeem only once one is reached", async () => {
    const low = await home({ points: 3, levels });
    expect(low?.textContent).toContain("You have 3 points.");
    expect(low?.textContent).toContain("5 take 50% off a bike, 10 make it free.");
    expect(low?.textContent).toContain("50% off a bike");
    expect(low?.querySelectorAll("i")[0].className).toBe("w60");
    expect(p.one("#points-code")).toBeNull();
    p.close();
    const mid = await home({ points: 7, levels });
    expect(mid?.querySelector("[role=\"progressbar\"]")?.getAttribute("aria-valuetext")).toBe("Points: 7/10 · 100% off a bike");
    expect(p.one("#points-code")).not.toBeNull();
    // the code itself: what it uses first, then the code in the same pop-up
    says.customer_work_points = { body: { points: 7, levels, until: "2027-01-24", codes: [] } };
    says.customer_work_redeem = { body: { ok: true, code: "WP-AAAA1111", pct: 50, expires_at: "2027-01-24" } };
    p.one("#points-code")?.click();
    await p.settle();
    expect(p.asked()?.textContent).toContain("Points used: 5. You get a code for 50% off your own bike");
    p.one("#points-get")?.click();
    await p.settle();
    expect(p.asks("customer_work_redeem").map((c) => c.args)).toEqual([{ p_points: 5 }]);
    expect(p.asked()?.textContent).toContain("WP-AAAA1111");
    expect(p.one("#points-get")).toBeNull();
  });
  it("are not there on a database without them, or while the rule is off", async () => {
    expect(await home(undefined)).toBeNull();
    p.close();
    expect(await home(null)).toBeNull();
  });
});

describe("what a scanned ticket was, over the camera", () => {
  let see: (txt: string) => void = () => undefined;
  const scan = async (txt: string) => { vi.setSystemTime(Date.now() + 5000); see(txt); await p.settle(); };
  const card = () => p.one("#w-hit .hit");
  beforeEach(() => {
    vi.doMock("../src/client/scan", async (real) => ({ ...await real<object>(), startScanner: async (_v: unknown, onText: (txt: string) => void) => { see = onText; return { stop: () => undefined }; } }));
  });
  async function scanning(): Promise<void> { await open({ hash: "#work/s1" }); p.button("Scan tickets").click(); await p.settle(); }

  it("is green with the name and Check in, and says Checked in once it is done", async () => {
    says.volunteer_find = { body: [booking("b1", "Dana Donor", 2, { bike: "Hybrid", size: "M" })] };
    says.volunteer_checkin = { body: { ok: true } };
    await scanning();
    await scan("MMC-2-qqqq1111");
    expect(card()?.classList.contains("hit-go")).toBe(true);
    expect(card()?.textContent).toBe("Dana DonorHybrid MCheck in");
    p.one("#w-hit-act")?.click();
    await p.settle();
    expect(p.asks("volunteer_checkin").map((c) => c.args)).toEqual([{ p_session: "s1", p_entry_id: "b1", p_on: true }]);
    expect(card()?.textContent).toBe("Dana DonorChecked in");
  });

  it("is amber with why for the desk, also when only the check-in finds out, and for somebody in already", async () => {
    says.volunteer_find = { body: [booking("b2", "Omar Rider", 3, { desk: "waiver" })] };
    await scanning();
    await scan("MMC-3-qqqq2222");
    expect(card()?.classList.contains("hit-desk")).toBe(true);
    expect(card()?.textContent).toBe("To the deskOmar Rider: waiver missing");
    says.volunteer_find = { body: [booking("b1", "Dana Donor", 2)] };
    says.volunteer_checkin = refuse("VOL_ASK_DESK", 409, "bike");
    await scan("MMC-2-qqqq1111");
    p.one("#w-hit-act")?.click();
    await p.settle();
    expect(card()?.textContent).toBe("To the deskDana Donor: bike reserved");
    says.volunteer_find = { body: [booking("b1", "Dana Donor", 2, { checked_in: true })] };
    await scan("MMC-4-qqqq3333");
    expect(card()?.textContent).toBe("Already checked inDana Donor");
  });

  it("is red for a ticket not on the list, with its day, and nothing of the person before stays", async () => {
    says.volunteer_find = { body: [booking("b1", "Dana Donor", 2)] };
    await scanning();
    await scan("MMC-2-qqqq1111");
    says.volunteer_find = { body: [] };
    says.volunteer_ticket_day = { body: { ok: true, date: "2027-01-05" } };
    await scan("MMC-9-zzzz9999");
    expect(card()?.classList.contains("hit-no")).toBe(true);
    expect(card()?.textContent).toBe("Not on tonight’s listTicket for Tue, Jan 5");
    says.volunteer_ticket_day = refuse("NOT_BUILT", 501); // a database without it
    await scan("MMC-8-yyyy9999");
    expect(card()?.textContent).toBe("Not on tonight’s list");
    says.volunteer_find = "offline";
    await scan("MMC-2-qqqq1111");
    expect(card()).toBeNull();
    expect(p.one("#w-msg")?.textContent).toBe("No connection. Check your internet and try again.");
  });
});

describe("the day of a shift", () => {
  const place = { say: "Corniche Circuit, gate 2", say_ar: null, aid: "Beside the kiosk", aid_ar: null, asks: [{ q: "Where is water?", q_ar: null, a: "At the tent", a_ar: null }, { q: "Empty", q_ar: null, a: null, a_ar: null }] };
  const mine = (more: object = {}) => ({ ...account("v1", "Aisha Volunteer"), mine: [{ ...shift("s1", "Beach clean-up"), clock_in: null, role: "Water", late_min: null, scans: true, meet_point: "Gate 2",
    contact_name: "Huda", contact_phone: "+966500000002", briefing: "Bring a hat", role_says: { Water: { en: "Hand out water", ar: null } }, place, ...more }] });
  const signed = () => { says.volunteer_enter = { body: { ...entered, clock_in: null } }; };
  /** Every call fails for want of a connection, or works again. */
  const kept = new Map<string, Answer | ((args: Record<string, unknown>) => Answer | Promise<Answer>)>();
  const offline = () => { for (const [k, v] of Object.entries(says)) { kept.set(k, v); says[k] = "offline"; } for (const k of ["volunteer_arrive", "volunteer_arrive_kept"]) says[k] = "offline"; };
  const online = async () => { for (const [k, v] of kept) says[k] = v; says.volunteer_arrive_kept = { body: { ok: true, clock_in: "2026-12-25T15:00:00Z" } }; p.window.fire("online"); await p.settle(); };
  const stored = () => p.tab && localStorage.getItem("mm_vol_next");
  beforeEach(() => { kept.clear(); signed(); });

  it("the emergency card has the ambulance, the contact, where you are and first aid, and nothing staff did not write", async () => {
    says.volunteer_me = { body: mine() };
    await open({ hash: "#me" });
    p.button("Emergency").click();
    expect(p.asked()?.querySelectorAll("a").map((a) => a.getAttribute("href"))).toEqual(["tel:997", "tel:+966500000002"]);
    expect(p.asked()?.textContent).toBe("EmergencyCall the ambulance, 997Call Huda, MicroMobilitySay where you areCorniche Circuit, gate 2First aidBeside the kiosk");
    says.volunteer_me = { body: mine({ place: null, contact_name: null, contact_phone: null }) };
    await open({ hash: "#me" });
    p.button("Emergency").click();
    expect(p.asked()?.textContent).toBe("EmergencyCall the ambulance, 997");
    expect(p.text()).not.toContain("Riders ask");
  });

  it("says the role's sentence, what riders ask, and how late they run, which a second tap takes back", async () => {
    says.volunteer_me = { body: mine() };
    says.volunteer_late = (a) => ({ body: { ok: true, late_min: a.p_min } });
    await open({ hash: "#me" });
    expect(p.text()).toContain("Hand out water");
    expect(p.all(".asks-one").map((x) => x.textContent)).toEqual(["Where is water?At the tent"]);
    p.button("20 min").click();
    await p.settle();
    expect(p.button("20 min").getAttribute("aria-pressed")).toBe("true");
    p.button("20 min").click();
    await p.settle();
    expect(p.asks("volunteer_late").map((c) => c.args)).toEqual([{ p_session: "s1", p_min: 20 }, { p_session: "s1", p_min: null }]);
    says.volunteer_me = { body: mine({ starts_at: "2026-12-25T18:30:00Z" }) }; // three and a half hours to go
    await open({ hash: "#me" });
    expect(p.one("#late")).toBeNull();
  });

  it("I have arrived without a connection keeps its time and goes by itself, ahead of anything that clocks them in", async () => {
    says.volunteer_me = { body: mine() };
    await open({ hash: "#work/s1" });
    offline();
    p.one("#w-arrive")?.click();
    await p.settle();
    expect(p.text()).toContain("Arrived 6:00 PM, will be sent");
    vi.setSystemTime(Date.now() + 30 * 60000);
    await online();
    expect(p.asks("volunteer_arrive_kept").at(-1)?.args).toEqual({ p_session: "s1", p_ago: 1800 });
    expect(p.text()).toContain("You arrived 6:00 PM");
    expect(localStorage.getItem("mm_vol_arrived")).toBeNull();
  });

  it("a tap older than two hours is not sent, and says so", async () => {
    says.volunteer_me = { body: mine({ closes_at: "2026-12-25T21:00:00Z" }) };
    await open({ hash: "#work/s1" });
    offline();
    p.one("#w-arrive")?.click();
    await p.settle();
    const tries = p.asks("volunteer_arrive_kept").length;
    vi.setSystemTime(Date.now() + 121 * 60000);
    await online();
    expect(p.asks("volunteer_arrive_kept")).toHaveLength(tries);
    expect(p.text()).toContain("Your arrival at 6:00 PM was not sent in time. Please tell the team.");
  });

  it("the next shift is kept on the phone, and gone at sign-out and once it is over", async () => {
    says.volunteer_me = { body: mine() };
    await open({ hash: "#me" });
    const saved = stored() ?? "";
    expect(saved).toContain("Gate 2");
    expect(saved).not.toContain("Aisha"); // the shift, never the person
    // opened again without a connection
    const again = async (at: string) => {
      vi.setSystemTime(new Date(at));
      vi.resetModules();
      p.close();
      p = openPage(() => "offline", { hash: "#me" });
      localStorage.setItem("mm_vol_next", saved);
      await import("../src/client/main");
      await p.settle();
    };
    await again("2026-12-25T16:20:00Z");
    for (const s of ["Saved at 6:00 PM", "Beach clean-up", "Gate 2", "Huda", "Water", "Bring a hat", "No connection"]) expect(p.text(), s).toContain(s);
    p.button("I have arrived").click();
    expect(p.text()).toContain("Arrived 7:20 PM, will be sent");
    await again("2026-12-25T19:30:00Z");
    expect(p.one("#saved-shift")).toBeNull();
    expect(localStorage.getItem("mm_vol_next")).toBeNull();
    vi.setSystemTime(new Date(NOW));
    await open({ hash: "#profile" });
    expect(stored()).not.toBeNull();
    p.one("#sign-out")?.click();
    await p.settle();
    expect(signInShown()).toBe(true);
    expect(stored()).toBeNull();
  });

  it("the scanner can be tried the day before by a team that scans, and says how to allow the camera", async () => {
    let why: string | null = null;
    vi.doMock("../src/client/scan", async (real) => ({ ...await real<object>(), readsSample: async () => true, startScanner: async (_v: unknown, _t: unknown, onFail: (w: string) => void) => { if (why) onFail(why); return { stop: () => undefined }; } }));
    const next = { date: "2026-12-26", starts_at: "2026-12-26T14:00:00Z", opens_at: "2026-12-26T13:00:00Z", closes_at: "2026-12-26T19:00:00Z", can_work: false, coming_at: "2026-12-24T10:00:00Z", plan_leave: "17:00" };
    says.volunteer_me = { body: mine(next) };
    await open({ hash: "#me" });
    expect(p.text()).not.toContain("Emergency"); // not the day yet
    p.one("#try-scan")?.click();
    await p.settle();
    expect(p.one("#try-ready")?.textContent).toBe("Ready");
    p.asked()?.close();
    why = "denied";
    p.one("#try-scan")?.click();
    await p.settle();
    expect(p.asked()?.textContent).toContain("Tap the mark beside the address, then Permissions, then Camera");
    why = null;
    p.one("#try-again")?.click();
    await p.settle();
    expect(p.one("#try-ready")).not.toBeNull();
    says.volunteer_me = { body: mine({ ...next, scans: false }) };
    await open({ hash: "#me" });
    expect(p.one("#try-scan")).toBeNull();
  });
});
