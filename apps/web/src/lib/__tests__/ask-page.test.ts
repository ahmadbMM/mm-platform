import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import AskPage from "@/components/ask/AskPage";
import { askLive, askView, type AskView, type LiveAnswer } from "../ask";

// An Ask page open on a rider's phone (components/ask/AskPage.tsx): which polls of the results make it read the page
// itself again (GET /api/ask/<slug>), and what it does about a read that fails. The page is drawn once here, the polls'
// answers are handed to it, and its reads are counted; it is never drawn again, so it goes on holding the page it
// opened with.
const render = renderUntyped as (el: unknown) => string;
type OnAnswer = (a: LiveAnswer, meta: { sentAt: number; gotAt: number }) => void;
const polls = vi.hoisted(() => ({ on: null as OnAnswer | null }));
vi.mock("@/components/ask/useAskLive", () => ({ useAskLive: (_slug: string, _mode: string, _at: unknown, onAnswer: OnAnswer) => { polls.on = onAnswer; return () => {}; } }));

type Pace = "self" | "live";
const QUIZ = {
  id: 11, pos: 1, kind: "quiz", title_en: "Which loop is longer?", title_ar: "", help_en: "", help_ar: "", image: null, moderated: false, results: "answered",
  open: true, reveal: false, started_at: null, look: {}, config: { options: [{ id: "a", en: "The canal", ar: "" }, { id: "b", en: "The coast", ar: "" }] },
};
const live = (pace: Pace, over: Record<string, unknown> = {}) => ({
  ok: true, ver: 7, now: null, state: "ok", open: true, pace, current_q: 11, round: 1, q: { "11": { open: true, reveal: false, started_at: null } }, results: {}, reactions: {}, stats: null, ...over,
});
const page = (pace: Pace, state: "ok" | "closed" = "ok", over: Record<string, unknown> = {}) => askView({
  state, signed: true, can_answer: state === "ok", rk: "rk1", mine: {}, voted: [], reacted: {}, me: null, questions: [QUIZ], live: live(pace, { state, open: state === "ok", ...over }),
  page: { id: 1, slug: "farm-quiz", title_en: "Farm quiz", title_ar: "", pace, current_q: 11, round: 1, open: state === "ok", look: {} },
});
const revealed = (pace: Pace) => live(pace, { ver: 8, q: { "11": { open: false, reveal: true, started_at: null } }, results: { "11": { n: 2, counts: { a: 1, b: 1 }, correct: ["b"] } } });
// staff show the next question, 12, which the page does not hold
const next = live("live", { ver: 9, current_q: 12, q: { "11": { open: false, reveal: true, started_at: null }, "12": { open: true, reveal: false, started_at: null } } });
// ... or start a new round and show the same question again before the next poll: the reader's answer is the old round's
const newRound = live("live", { ver: 9, round: 2 });
const same = (state: "ok" | "closed") => ({ ok: true, same: true, ver: 7, state, open: state === "ok", now: null });

const open = (initial: AskView) => render(createElement(AskPage, { locale: "en", slug: "farm-quiz", initial, pageKey: null, create: "https://experiences.micromobility.sa/" }));
const poll = async (raw: unknown) => { polls.on!(askLive(raw), { sentAt: Date.now(), gotAt: Date.now() }); await vi.advanceTimersByTimeAsync(0); };
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
// what each read of the page is answered, in order; every one after them lands
type Answer = (init?: RequestInit) => Response | Promise<Response>;
const lands: Answer = () => new Response(JSON.stringify({ ok: true, page: { state: "none" } }));
const busy: Answer = () => new Response(JSON.stringify({ ok: false, error: "busy" }), { status: 429 });
const offline: Answer = () => { throw new TypeError("Failed to fetch"); };
const slow: Answer = () => new Promise<Response>((yes) => { setTimeout(() => yes(lands()), 7900); });
// a connection that stalls: no answer and no error, until the page itself gives the read up
const stalls: Answer = (init) => new Promise<Response>((_, no) => { init?.signal?.addEventListener("abort", () => no(new DOMException("Aborted", "AbortError"))); });
const reads = (...answers: Answer[]) => {
  const f = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (_url, init) => (answers.shift() ?? lands)(init));
  vi.stubGlobal("fetch", f);
  return f;
};

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(Math, "random").mockReturnValue(0); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("an Ask page read again after a reveal", () => {
  // a reveal's right answer and the reader's own points come with this read alone: every later poll says "same"
  it.each([
    ["a reveal", page("live"), revealed("live")],
    ["a question on screen that the page still does not hold", page("live", "ok", { current_q: 12 }), next],
  ])("asks three times more when the read for %s is refused or out of reach, further apart each time, and then stops", async (_what, initial, news) => {
    const f = reads(busy, offline, busy, busy);
    open(initial);
    await poll(news);
    expect(f).toHaveBeenCalledTimes(1);
    for (const [ms, n] of [[2000, 2], [4000, 3], [8000, 4]]) {
      await poll(same("ok"));
      await poll(news); // asked for again meanwhile: the read already due brings it too
      await wait(ms - 1);
      expect(f, `before ${ms} ms`).toHaveBeenCalledTimes(n - 1);
      await wait(1);
      expect(f, `after ${ms} ms`).toHaveBeenCalledTimes(n);
    }
    await wait(120_000);
    expect(f).toHaveBeenCalledTimes(4);
  });
  it("stops at the first read that lands", async () => {
    const f = reads(busy);
    open(page("live"));
    await poll(revealed("live"));
    await wait(2000);
    expect(f).toHaveBeenCalledTimes(2);
    await wait(120_000);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it.each([["the next question staff show", next], ["a new round", newRound]])("reads the page for %s at once, not after the delay of the reveal before it, with three tries of its own", async (_what, news) => {
    const f = reads(busy, busy, busy, busy, busy, busy, busy);
    open(page("live"));
    await poll(revealed("live"));
    await wait(6000);
    expect(f).toHaveBeenCalledTimes(3); // the reveal's last try is eight seconds away
    await wait(1000);
    await poll(news);
    await wait(500);
    expect(f).toHaveBeenCalledTimes(4); // a second and a half after the last
    for (const [ms, n] of [[2000, 5], [4000, 6], [8000, 7]]) {
      await wait(ms - 1);
      expect(f, `before ${ms} ms`).toHaveBeenCalledTimes(n - 1);
      await wait(1);
      expect(f, `after ${ms} ms`).toHaveBeenCalledTimes(n);
    }
    await wait(120_000);
    expect(f).toHaveBeenCalledTimes(7);
  });
  it("gives up a read that gets no answer at all after eight seconds, and asks again", async () => {
    const f = reads(stalls);
    open(page("live"));
    await poll(revealed("live"));
    await wait(5000);
    await poll(next); // waits for the read on its way
    await wait(4999);
    expect(f).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(f).toHaveBeenCalledTimes(2);
    await wait(120_000);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("waits for a read that is only slow", async () => {
    const f = reads(slow);
    open(page("live"));
    await poll(revealed("live"));
    await wait(120_000);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][1]?.signal?.aborted).toBe(false);
  });
  it("asks at each phone's own moment: a room refused together does not ask together again", async () => {
    vi.mocked(Math.random).mockReturnValue(0.75);
    const f = reads(busy);
    open(page("live"));
    await poll(revealed("live"));
    await wait(3499);
    expect(f).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("asks again at the next half minute on a page at its own pace", async () => {
    const f = reads(busy);
    open(page("self"));
    await poll(revealed("self"));
    expect(f).toHaveBeenCalledTimes(1);
    await wait(29_999);
    expect(f).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(f).toHaveBeenCalledTimes(2);
    await wait(120_000);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe("an Ask page that closes by the clock", () => {
  // the version does not move, and the results kept until an answer are in the page read again alone
  it("is read again by the poll that finds it closed, and by no other", async () => {
    const f = reads();
    open(page("self"));
    await poll(same("ok"));
    await wait(60_000);
    expect(f).not.toHaveBeenCalled();
    await poll(same("closed"));
    expect(f.mock.calls.map((c) => c[0])).toEqual(["/api/ask/farm-quiz"]);
    // a page that was closed when it was opened came with them
    open(page("self", "closed"));
    await poll(same("closed"));
    await wait(60_000);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
