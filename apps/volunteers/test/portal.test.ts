import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openPage, type Answer, type El, type Page } from "./fake-page";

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
async function open(at: { search?: string; hash?: string } = {}): Promise<void> {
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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
  says = {
    volunteer_me: { body: account("v1", "Aisha Volunteer") },
    volunteer_profile: { body: profile },
    volunteer_opportunities: { body: [] },
    volunteer_enter: { body: { closes_at: "2026-12-25T19:00:00Z", caps: { checkin: true, undo: true, list: true, phone: true }, briefing: null, hours_mode: "none", role: null,
      clock_in: "2026-12-25T14:00:00Z", counts: { booked: 2, in: 0, donated: 0 } } },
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

  it("is that page's own line while the page is open", async () => {
    await twoWaiting();
    says.volunteer_checkin = (a) => (a.p_entry_id === "b1" ? refuse("VOL_ASK_DESK", 409, "bike") : { body: {} });
    p.window.fire("online");
    await p.settle();
    expect(p.asked()).toBeNull();
    expect(p.one("#w-msg")?.textContent).toBe("Check in: Please send this person to the desk: they have a bike reserved.");
    expect(rowOf("Dana").textContent).not.toContain("Not sent");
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
    expect(p.asked()?.textContent).toContain("Connection problem. Please try again.");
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
    expect(p.one("#w-msg")?.textContent).toBe("Connection problem. Please try again.");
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
    expect(p.one("main .note")?.textContent).toBe("Too many searches. Wait a few minutes, or scan the ticket.");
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
