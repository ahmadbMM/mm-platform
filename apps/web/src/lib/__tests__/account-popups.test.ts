import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement, Fragment, type ComponentType, type ReactElement, type ReactNode } from "react";
import { miniPage } from "./mini-dom";
import { popKey as merchKey } from "../merch";
import { popKey, readPopMark, type SurveyHomeData } from "../survey";

// The account's pop-ups and a survey's, run for real on a small page (./mini-dom.ts) with React's own effects (review
// 2026-12-25): a pop-up whose code did not come is asked for again, a race result is marked seen only once it is on the
// screen, a survey's pop-up waits behind an account's and comes back, the race question can always be answered, a rating
// the server refuses lets the rider go, and a ticket's locker dialog keeps its last word. There is no server here: every
// answer is stubbed.
const place = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), usePathname: () => place.path, useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/i18n/navigation", () => ({ Link: ({ children }: { children?: ReactNode }) => createElement("span", null, children) }));

vi.setConfig({ testTimeout: 30_000 });
const realTimeout = globalThis.setTimeout; // the fake clock takes its place in every test
type Root = { render: (el: ReactElement | null) => void; unmount: () => void };
let root: Root | null = null;
const faked: string[] = []; // the pop-ups' files a test has put its own download in place of

beforeEach(() => {
  vi.resetModules(); // a page load: what the pop-ups keep in memory starts empty
  miniPage();
  place.path = "/";
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"], now: Date.parse("2026-12-25T10:00:00Z") });
});
afterEach(async () => {
  await act(async () => { root?.unmount(); });
  root = null;
  for (const file of faked.splice(0)) vi.doUnmock(file);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Draws `el` in the page (its own part of the body, as the site's page is), or draws it again. */
async function draw(el: ReactElement) {
  if (!root) {
    const { createRoot } = await vi.importActual<{ createRoot: (at: Element) => Root }>("react-dom/client");
    root = createRoot(document.body.appendChild(document.createElement("div")));
  }
  await act(async () => { root!.render(el); });
}
/** The page's clock moves on. */
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
/** Lets a download finish (it takes real time; the page's clock stands still). */
const settle = () => act(async () => { await new Promise((r) => realTimeout(r, 5)); });
async function until(ok: () => boolean) {
  const end = performance.now() + 8_000;
  while (!ok() && performance.now() < end) await settle();
  expect(ok()).toBe(true);
  await settle();
}
const press = (label: string) => act(async () => {
  const at = Array.from(document.querySelectorAll<HTMLElement>("button")).find((b) => b.textContent === label);
  if (!at) throw new Error(`no ${label} button`);
  at.click();
});
const popups = () => document.querySelectorAll(".rg-gate").length;
const stuck = () => document.querySelectorAll("[inert]").length;

/** The site's server: what each route answers (or a function that says); the asks it had, in order. */
function server(answers: Record<string, unknown>) {
  const had: { path: string; sent?: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.split("?")[0];
    had.push({ path, ...(init?.body ? { sent: JSON.parse(String(init.body)) as unknown } : {}) });
    const a = answers[path];
    return { ok: true, status: 200, json: async () => ((typeof a === "function" ? await a() : a) as unknown) ?? {} };
  });
  return had;
}
/** A pop-up's own file as a download whose first `fails` tries are lost; how often it was asked for. */
function download(file: string, code: () => unknown, fails: number) {
  const net = { asked: 0 };
  faked.push(file);
  vi.doMock(file, async () => {
    net.asked++;
    if (net.asked <= fails) throw new Error("offline");
    return (await code()) as object;
  });
  return net;
}
const POPUP = () => ({ default: () => createElement("div", { className: "rg-gate" }) });

describe("the code of a pop-up that must show", () => {
  it("is asked for again after 5 seconds, then 15, then once a minute, and no more once told to stop", async () => {
    const { fetchCode } = await import("../../components/account/gate-code");
    const from = Date.now(), at: number[] = [], got = vi.fn();
    const stop = fetchCode(async () => { at.push(Date.now() - from); throw new Error("offline"); }, got);
    await vi.advanceTimersByTimeAsync(200_000);
    expect(at).toEqual([0, 5_000, 20_000, 80_000, 140_000, 200_000]);
    stop();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(at).toHaveLength(6);
    expect(got).not.toHaveBeenCalled();
  });
  it("is handed over once, and not at all when it comes after the stop", async () => {
    const { fetchCode } = await import("../../components/account/gate-code");
    const got = vi.fn();
    fetchCode(async () => "code", got);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(got.mock.calls).toEqual([["code"]]);
    let come: (code: string) => void = () => {};
    fetchCode(() => new Promise<string>((r) => { come = r; }), got)();
    come("late");
    await vi.advanceTimersByTimeAsync(100_000);
    expect(got).toHaveBeenCalledTimes(1);
  });

  const LOADERS: [string, () => Promise<{ default: ComponentType<{ locale: string }> }>, Record<string, unknown>][] = [
    ["EmergencyGate", () => import("../../components/account/EmergencyGateLoader"), { "/api/account/emergency": { signedIn: true, need: true, two: true } }],
    ["SportGate", () => import("../../components/account/SportGateLoader"), { "/api/account/sport": { signedIn: true, need: true, options: [] } }],
    ["WaiverGate", () => import("../../components/account/WaiverGateLoader"), { "/api/account/pending": { signedIn: true, any: { waiver: true } }, "/api/account/pending-waiver": { signedIn: true, pending: { sessionId: "s1" } } }],
    ["ShareGate", () => import("../../components/account/ShareGateLoader"), { "/api/account/pending": { signedIn: true, any: { share: true } }, "/api/account/pending-share": { signedIn: true, pending: { sessionId: "s1" } } }],
    ["ClubGate", () => import("../../components/account/ClubGateLoader"), { "/api/account/pending": { signedIn: true, any: { club: true } }, "/api/account/pending-club": { signedIn: true, pending: { sessionId: "s1" } } }],
    ["RaceGate", () => import("../../components/account/RaceGateLoader"), { "/api/account/pending": { signedIn: true, any: { race: true } }, "/api/account/pending-race-reg": { signedIn: true, pending: { entryId: "q1" } } }],
    ["RatingGate", () => import("../../components/account/RatingGateLoader"), { "/api/account/pending": { signedIn: true, any: { rating: true } }, "/api/account/pending-rating": { signedIn: true, pending: { entryId: "q1" } } }],
    ["FixGate", () => import("../../components/account/FixGateLoader"), { "/api/account/pending-fix": { signedIn: true, owed: 1, asks: ["shirt"] } }],
    ["TestimonialAsk", () => import("../../components/account/TestimonialAskLoader"), { "/api/account/testimonial-ask": { signedIn: true, ok: true, who: "c1", on: true, ask: { entry: "q1", body: "Good", meta: "" } } }],
  ];
  it.each(LOADERS)("%s: lost twice, it still shows once it comes, and no pop-up after it comes meanwhile", async (file, loader, answers) => {
    const had = server(answers), net = download(`../../components/account/${file}`, POPUP, 2);
    await draw(createElement((await loader()).default, { locale: "en" }));
    await until(() => net.asked >= 1);
    await pass(5_000);
    await until(() => net.asked >= 2);
    expect(popups()).toBe(0);
    await pass(15_000);
    await until(() => popups() === 1);
    expect(net.asked).toBe(3);
    expect(had.map((h) => h.path)).toEqual(Object.keys(answers)); // the loaders after this one asked nothing
    expect(vi.getTimerCount()).toBe(0);
  });
  it("is asked for at once on the next page, and never after the pop-up is no longer needed", async () => {
    server({ "/api/account/sport": { signedIn: true, need: true, options: [] } });
    const net = download("../../components/account/SportGate", POPUP, 99);
    const { default: Loader } = await import("../../components/account/SportGateLoader");
    await draw(createElement(Loader, { locale: "en" }));
    await until(() => net.asked >= 1);
    const before = net.asked;
    place.path = "/club";
    await draw(createElement(Loader, { locale: "en" }));
    await until(() => net.asked === before + 1);
    expect([popups(), vi.getTimerCount()]).toEqual([0, 1]); // one wait at a time: the first page's is gone
    await act(async () => { root!.unmount(); });
    root = null;
    expect(vi.getTimerCount()).toBe(0);
  });
  it("is not asked for on an owed detail's own page, nor on the next one until that page's own answer comes", async () => {
    const had = server({ "/api/account/pending-fix": { signedIn: true, owed: 1, asks: ["shirt"] } });
    const net = download("../../components/account/FixGate", POPUP, 0);
    const { default: Loader } = await import("../../components/account/FixGateLoader");
    place.path = "/account/shirt";
    await draw(createElement(Loader, { locale: "en" }));
    await settle();
    expect([had.length, net.asked, popups()]).toEqual([1, 0, 0]);
    place.path = "/club";
    await draw(createElement(Loader, { locale: "en" }));
    await until(() => popups() === 1);
    expect(net.asked).toBe(1);
  });
});

describe("race results' pop-up", () => {
  const POST = { id: 7, event: "Race Arabia", title: "Race Arabia 2026", date: "2026-11-28", published_at: "2026-11-30T10:00:00Z", body: "Well done.", standings: [] };
  const LINKED = {
    link: 31, status: "linked", legs: [], result: { id: 5, event: "KAUST Triathlon", title: "KAUST Triathlon 2026 results", date: "2026-12-04" },
    contest: { k: "oly", name: "Individual Olympic", team: false, legs: [] }, row: { id: "p2", k: "oly", n: "Sara Khalid", r: 2, t: "2:39:45", legs: {} },
  };
  const real = () => vi.importActual("../../components/account/ResultsPopup");
  const loader = async () => createElement((await import("../../components/account/ResultsPopupLoader")).default);

  it.each([
    ["the newest post", { item: POST }, { path: "/api/account/results", sent: { id: 7 } }],
    ["a result linked to the account", { linked: LINKED }, { path: "/api/account/results/links", sent: { do: "seen", link: 31 } }],
  ])("%s is marked seen when it is on the screen, not before: a download that is lost loses nothing", async (_, answer, seen) => {
    const had = server({ "/api/account/results": { signedIn: true, ...answer } }), net = download("../../components/account/ResultsPopup", real, 2);
    await draw(await loader());
    await until(() => net.asked >= 1);
    expect(had).toEqual([{ path: "/api/account/results" }]);
    await pass(5_000);
    await until(() => net.asked >= 2);
    expect(had).toEqual([{ path: "/api/account/results" }]);
    await pass(15_000);
    await until(() => popups() === 1);
    expect(had).toEqual([{ path: "/api/account/results" }, seen]);
    await press("Close");
    await pass(120_000);
    expect(popups()).toBe(0);
    expect(had).toHaveLength(2); // once, and not asked again on this page load
  });
  it("one that was taken down before it was ever on the screen is asked for again", async () => {
    const had = server({ "/api/account/results": { signedIn: true, item: POST } });
    download("../../components/account/ResultsPopup", real, 1);
    await draw(await loader());
    await until(() => had.length === 1);
    await draw(createElement("p")); // an earlier pop-up came up and took this loader down
    await draw(await loader());
    await until(() => popups() === 1);
    expect(had.map((h) => h.sent)).toEqual([undefined, undefined, { id: 7 }]);
  });
});

describe("a survey's pop-up and an account's", () => {
  const none = { en: "", ar: "" };
  const DATA: SurveyHomeData = {
    id: 1, state: "new", signedIn: true, who: "c1", accent: null, title: { en: "Community survey", ar: "" }, card: { kick: none, title: none, meta: none }, pop: { title: none, text: none }, outcome: none,
    n: 5, min: 2, popup: true, popWhen: "home", popAgainDays: 0, popN: 0, popAt: 0,
  };
  const words = { cardTitle: "Survey", close: "Close", popText: "", meta: "{0} questions", cont: "Continue", start: "Start", later: "Not now" };
  const race = (entryId: string) => ({ signedIn: true, pending: {
    entryId, answer: null, name: "DEFE 5KM Run", when: "Fri 1 Jan", time: "06:00", venue: "Jeddah", t: { q: "Registered?", sub: "", noNote: "", code: "", link: "Register", yes: "Yes", no: "No", failed: "" },
  } });
  const later = <V>(ms: number, v: V) => new Promise<V>((r) => { setTimeout(() => r(v), ms); });
  const marks = (had: { path: string; sent?: unknown }[]) => had.filter((h) => h.path === "/api/account/survey").map((h) => (h.sent as { what: string }).what);
  const survey = () => document.querySelectorAll("[data-survey-pop]").length;
  const locks = () => ["rg-lock", "wg-lock"].filter((c) => document.documentElement.classList.contains(c));

  it("waits behind the gates that come up after it, and is back once the last is answered, with nothing marked again", async () => {
    // the race question for one place, and a second place's a moment after the first is answered
    const places = [() => later(2_000, race("q1")), () => later(1_000, race("q2")), () => ({ signedIn: true, pending: null })];
    const had = server({ "/api/account/pending": { signedIn: true, any: { race: true } }, "/api/account/pending-race-reg": () => places.shift()!(), "/api/account/race-reg": { ok: true } });
    const { default: SurveyPop } = await import("../../components/survey/SurveyPop");
    const { default: RaceGateLoader } = await import("../../components/account/RaceGateLoader");
    await draw(createElement(Fragment, null,
      createElement("main", null, createElement("p", null, "Home"), createElement(SurveyPop, { locale: "en", data: DATA, words })), createElement(RaceGateLoader, { locale: "en" })));
    await pass(900);
    expect([survey(), locks()]).toEqual([1, ["rg-lock"]]);
    expect(readPopMark(localStorage.getItem(popKey(1, "c1"))).n).toBe(1);
    await pass(1_100);
    await until(() => popups() === 1 && survey() === 0); // the gate has the page to itself
    expect(localStorage.getItem(popKey(1, "c1"))).toBeNull(); // barely seen: a rider who leaves from the gate meets it next time
    await pass(60_000); // the runner takes a minute
    expect([survey(), popups()]).toEqual([0, 1]);
    await press("Yes");
    expect([popups(), stuck(), locks()]).toEqual([0, 0, []]); // the page is whole again
    await pass(900);
    expect(survey()).toBe(0); // a look with nothing up, and the next gate comes
    await pass(100);
    await until(() => popups() === 1);
    await pass(5_000);
    expect(survey()).toBe(0);
    await press("Yes");
    await pass(3_600);
    expect([survey(), popups(), locks()]).toEqual([1, 1, ["rg-lock"]]);
    expect(marks(had)).toEqual(["seen"]);
    expect(readPopMark(localStorage.getItem(popKey(1, "c1"))).n).toBe(1);
    await pass(4_000);
    expect(marks(had)).toEqual(["seen", "pop"]);
    await press("Not now");
    await pass(60_000);
    expect([survey(), stuck(), locks(), vi.getTimerCount()]).toEqual([0, 0, [], 0]);
    expect(marks(had)).toEqual(["seen", "pop", "skip"]);
  });

  it.each([["a moment after the survey's", 600], ["in the same moment", 0]])("on the booked screen the race question that comes %s can be answered", async (_, after) => {
    server({ "/api/account/pending-race-reg": () => later(900 + after, race("q1")), "/api/account/race-reg": { ok: true } });
    const { default: SurveyPop } = await import("../../components/survey/SurveyPop");
    const { default: XpRaceAsk } = await import("../../components/xp/XpRaceAsk");
    await draw(createElement("div", null,
      createElement("section", null, createElement(XpRaceAsk, { locale: "en", ids: ["q1"] })), createElement(SurveyPop, { locale: "en", data: { ...DATA, popWhen: "after_booking" }, when: "booked", words })));
    await pass(900);
    if (after) {
      expect(survey()).toBe(1);
      await pass(after);
    }
    const gate = document.querySelector(".rr-gate")!;
    expect([survey(), popups(), !!gate.closest("[inert]"), gate.parentElement === document.body]).toEqual([0, 1, false, true]);
    await press("Yes");
    expect([popups(), stuck(), locks()]).toEqual([0, 0, []]);
    await pass(3_600);
    expect(survey()).toBe(1);
  });

  it("the collection's pop-up lets the race question that comes in the same moment be answered, and is left for the next visit", async () => {
    server({ "/api/account/pending": { signedIn: true, booked: true }, "/api/account/pending-race-reg": () => later(600, race("q1")), "/api/account/race-reg": { ok: true } });
    document.cookie = ""; // this small page has none, and the pop-up reads it
    const kept = vi.spyOn(localStorage, "setItem");
    const { default: MerchPop } = await import("../../components/merch/MerchPop");
    const { merchPopWords } = await import("../../components/merch/Merch.words");
    const { default: XpRaceAsk } = await import("../../components/xp/XpRaceAsk");
    await draw(createElement("div", null,
      createElement("section", null, createElement(XpRaceAsk, { locale: "en", ids: ["q1"] })), createElement(MerchPop, { locale: "en", who: "c1", words: merchPopWords("en") })));
    await pass(600);
    expect(kept).toHaveBeenCalledWith(merchKey("c1"), "1"); // it did open
    const gate = document.querySelector(".rr-gate")!;
    expect([document.querySelectorAll(".mch-pop").length, popups(), !!gate.closest("[inert]")]).toEqual([0, 1, false]);
    expect(localStorage.getItem(merchKey("c1"))).toBeNull(); // so it is not marked shown
    await press("Yes");
    expect([popups(), stuck(), locks()]).toEqual([0, 0, []]);
  });
});

describe("a page change under a pop-up that cannot be skipped", () => {
  it("makes the new page inert too, leaves the country search alone, and gives all back once the pop-up closes", async () => {
    server({ "/api/account/emergency": { signedIn: false } });
    const { default: EmergencyGateLoader } = await import("../../components/account/EmergencyGateLoader");
    const put = (tag: string, cls: string) => { const el = document.createElement(tag); el.setAttribute("class", cls); document.body.appendChild(el); return el; };
    await draw(createElement(EmergencyGateLoader, { locale: "en" }));
    const gate = put("div", "rg-gate"), page = put("div", "mm-site"), search = put("div", "cpk-back");
    expect(page.hasAttribute("inert")).toBe(false);
    place.path = "/club";
    await draw(createElement(EmergencyGateLoader, { locale: "en" }));
    expect([page, search, gate].map((el) => el.hasAttribute("inert"))).toEqual([true, false, false]);
    gate.remove();
    await settle();
    expect(stuck()).toBe(0);
    place.path = "/";
    page.remove(); search.remove();
  });
});

describe("a rating the server refuses", () => {
  const RIDE = { entryId: "q1", name: "Circuit", when: "Thu 24 Dec", form: "rental", noBike: true };
  const ratings = (had: { path: string }[]) => had.map((h) => h.path).filter((p) => /rat/.test(p));
  const send = async () => {
    await press("9");
    await act(async () => { document.querySelector("form")!.requestSubmit(); });
    await settle();
  };

  it("lets the rider go: the pop-up leaves, and what waits is asked again", async () => {
    let waits: unknown = RIDE;
    const had = server({
      "/api/account/pending": { signedIn: true, any: { rating: true } }, "/api/account/pending-rating": () => ({ signedIn: true, pending: waits }),
      "/api/account/rate": () => { waits = null; return { ok: false, error: "refused" }; },
    });
    await draw(createElement((await import("../../components/account/RatingGateLoader")).default, { locale: "en" }));
    await until(() => popups() === 1);
    await send();
    expect([popups(), stuck()]).toEqual([0, 0]);
    expect(ratings(had)).toEqual(["/api/account/pending-rating", "/api/account/rate", "/api/account/pending-rating"]);
  });
  it("lets the rider go when the ride goes on waiting too: its pop-up does not come back, the next ones have their turn, and another ride's still comes", async () => {
    let waits = RIDE; // a rule of the database refuses the row itself: nothing is saved, so the ride is named every time
    const had = server({
      "/api/account/pending": { signedIn: true, any: { rating: true } }, "/api/account/pending-rating": () => ({ signedIn: true, pending: waits }),
      "/api/account/rate": { ok: false, error: "refused" },
    });
    const { default: Loader } = await import("../../components/account/RatingGateLoader");
    const page = async (path: string) => { place.path = path; await draw(createElement(Loader, { locale: "en" })); await settle(); };
    await page("/");
    await until(() => popups() === 1);
    await send();
    expect([popups(), stuck()]).toEqual([0, 0]);
    expect(ratings(had)).toEqual(["/api/account/pending-rating", "/api/account/rate", "/api/account/pending-rating"]);
    expect(had.map((h) => h.path)).toContain("/api/account/pending-fix");
    await page("/club");
    await pass(9 * 60_000);
    await page("/");
    expect([ratings(had).length, popups()]).toEqual([3, 0]); // nothing more is asked for ten minutes
    await pass(2 * 60_000);
    await draw(createElement("p")); // an earlier pop-up came up and took this loader down
    await page("/club");
    expect([ratings(had).length, popups()]).toEqual([4, 0]); // asked, and the same ride is not put up again
    waits = { ...RIDE, entryId: "q2" };
    await pass(11 * 60_000);
    await page("/");
    await until(() => popups() === 1);
  });
});

describe("a ticket's Add a locker", () => {
  it("says which door was held instead until the rider closes it, with no rider left to give one", async () => {
    Object.assign(HTMLElement.prototype, { showModal(this: HTMLDialogElement) { this.open = true; }, close(this: HTMLDialogElement) { this.open = false; } }); // all a dialog does here
    const each = <V>(v: V) => ({ early: v, late: v, both: v, pm: v });
    const offer = { kind: "jcc", one: 10, both: 15, left: each(5), ended: each(false) };
    const rentals: { bookingId: string; status: string }[] = [];
    const had = server({
      "/api/booking/manage": () => ({
        ok: true, name: "Sara Khalid", party: true, reasons: [], addons: [], session: { bike: true }, rows: [{ id: "e1", name: "Sara Khalid", paid: false }], lockers: { kind: "jcc", offer, rentals: [...rentals] },
      }),
      "/api/booking/locker": () => {
        if ((had[had.length - 1].sent as { action: string }).action === "board") return { ok: true, offer, board: { units: ["5", "7"].map((code) => ({ code, out: false })), taken: { e: [], l: [] } } };
        rentals.push({ bookingId: "e1", status: "reserved" });
        return { ok: true, swap: true, lockers: [{ bookingId: "e1", code: "7" }] };
      },
    });
    const { default: TicketManage } = await import("../../components/booking/TicketManage");
    const { MANAGE_WORDS: { en: w } } = await import("../../components/booking/Manage.words");
    const t = { edit: "Edit", cancel: "Cancel", leaveWl: "Leave waitlist", vlEdit: "", cancelled: "Cancelled", sarWord: "SAR", more: "More", calendar: "Calendar", share: "Share", copied: "Copied", close: "Close menu" };
    await draw(createElement(TicketManage, {
      sessionId: "s1", day: "2099-03-01", ids: ["e1"], locale: "en", allWl: false, noBike: false, can: { edit: false, farm: false, move: false, extras: false }, likely: { addons: false, locker: true }, vlEdit: null, t, w, typeNames: {}, title: "Circuit",
    }));
    const dialog = () => document.querySelector<HTMLDialogElement>(".tk-lk-dlg");
    const reads = () => had.filter((h) => h.path === "/api/booking/manage").length;
    await press("More");
    await until(() => reads() === 1);
    await press(w.lkAdd);
    await until(() => document.querySelectorAll(".tk-lk-p").length > 0);
    await act(async () => { document.querySelector<HTMLElement>(".tk-lk-p")!.click(); });
    await press("5"); // taken by someone else as it is asked for
    await press(w.lkAddGo);
    await until(() => reads() === 2); // the booking is read again, and its one rider holds a locker now
    expect(had.map((h) => h.sent).filter((x) => (x as { action?: string }).action === "reserve")).toEqual([{ action: "reserve", ids: ["e1"], period: "early", codes: ["5"] }]);
    expect([dialog()?.open, dialog()?.textContent]).toEqual([true, expect.stringContaining(w.lkGotOther.replace("{0}", "7"))]);
    await press(w.done);
    expect(dialog()?.open).toBe(false); // closed as any dialog is, so the focus goes back to More
    await press("More");
    await settle();
    expect(document.querySelector(".tk-acts-dlg")?.textContent).not.toContain(w.lkAdd);
  });
});

describe("Cancel on a circuit booking, which offers the other dates first", () => {
  type Move = { list?: boolean; to?: string };
  const free = { one: "Free {0} place", two: "Free 2 places", few: "", many: "", other: "Free {0} places" };
  /** The dialog open on a booking, one rider's or a party's; `move` answers /api/booking/move. */
  async function cancel(party: boolean, move: (sent: Move) => unknown) {
    Object.assign(HTMLElement.prototype, { showModal(this: HTMLDialogElement) { this.open = true; }, close(this: HTMLDialogElement) { this.open = false; } }); // all a dialog does here
    const said: string[] = [];
    const had = server({ "/api/booking/cancel": { ok: true }, "/api/booking/move": () => move(had[had.length - 1].sent as Move) });
    const { default: ManageCancel } = await import("../../components/booking/ManageCancel");
    const { MANAGE_WORDS: { en: w } } = await import("../../components/booking/Manage.words");
    await draw(createElement(ManageCancel, {
      open: true, onClose: () => said.push("closed"), onDone: () => said.push("cancelled"), booking: "a", count: party ? 2 : 1, allWl: false, noBike: false, reasons: [{ code: "plans" }], w, what: "Open Sports Day",
      party: party ? { rows: [{ id: "a", name: "Sara" }, { id: "b", name: "Omar" }], t: { who: "Who can’t come?", pick: "Choose who can’t come.", everyone: "Everyone", free } } : null,
      move: { from: "n1", typeNames: {}, sarWord: "SAR", onMoved: () => said.push("moved"), onPartial: () => {} },
    }));
    await settle();
    return { had, said, w, sent: (path: string) => had.filter((h) => h.path === path).map((h) => h.sent) };
  }
  const text = () => document.querySelector("dialog")?.textContent ?? "";
  const boxes = (type: string) => Array.from(document.querySelectorAll<HTMLInputElement>("input")).filter((i) => i.type === type);
  const off = () => Array.from(document.querySelectorAll<HTMLButtonElement>("button")).filter((b) => b.hasAttribute("disabled")).map((b) => b.textContent);

  it("a party with no other date after all still ticks who cannot come, over the reasons, and cancels", async () => {
    const { said, w, sent } = await cancel(true, () => ({ ok: true, targets: [] }));
    expect([text().includes("Who can’t come?"), boxes("checkbox").length, boxes("radio").length]).toEqual([true, 3, 1]);
    expect(text()).not.toContain(w.rsTitle);
    await act(async () => { boxes("checkbox")[2].click(); });
    await act(async () => { boxes("radio")[0].click(); });
    await press(w.cancelAll.replace("{0}", "2"));
    await settle();
    expect(sent("/api/booking/cancel")).toEqual([{ booking: "a", reason: "plans", note: null }]);
    expect(said).toEqual(["cancelled"]);
  });

  it("waits for the answer of a date tapped: neither the cancel nor the close button acts before it", async () => {
    let answer: (v: unknown) => void = () => {};
    const { said, w, sent } = await cancel(false, (x) => (x.list ? { ok: true, targets: [{ id: "n2", day: "Mon 4 Jan", time: "9 PM", full: true }] } : new Promise((r) => { answer = r; })));
    await act(async () => { document.querySelector<HTMLElement>(".mg-rs-o")!.click(); });
    expect(off()).toEqual(expect.arrayContaining([w.cancelOne, w.keep]));
    await act(async () => { document.querySelector<HTMLElement>(".tk-dlg-x")!.click(); });
    expect([said, boxes("radio").length]).toEqual([[], 0]);
    await act(async () => { answer({ ok: false, error: "confirm", facts: { rows: [{ id: "a", name: "Sara", was: { status: "waiting", type: "Hybrid", price: 57.5 }, now: { status: "waitlist", type: "Hybrid", price: 57.5 }, why: "date" }], wait: ["a"], more: 0, lockers: 0 } }); });
    await settle();
    expect(text()).toContain(w.bkcWlT);
    await press(w.keep); // back to the two choices, both live again
    expect(off()).toEqual([]);
    await press(w.cancelOne);
    expect(boxes("radio").length).toBe(1);
    expect(sent("/api/booking/cancel")).toEqual([]);
  });
});
