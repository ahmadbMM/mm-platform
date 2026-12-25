import { describe, expect, it } from "vitest";
import {
  asHomeData, asView, cardState, check, estimate, firstOpen, homeData, homeHref, lengthOf, markBody, maxPicks, optionsFor, popDue, popKey, progressOf, rangeOf, readMine, readPopMark,
  readPublic, readSurvey, saveBody, saveRefusal, sheet, shown, shuffled, surveyIdOf, surveyPath, tx, visible,
  type Answers, type Question, type Survey,
} from "../survey";
import { SURVEY_WORDS, fillN } from "@/components/survey/Survey.words";
import { LOCALE_CODES } from "@/i18n/locales";

// Surveys (the user, 2026-12-07; rentals migration 20261208100000_surveys): what the site reads from survey_public,
// customer_survey_mine and customer_survey, which questions show, what an answer must be, the estimate, the card's
// state, the pop-up's once, what the route accepts, and the page's words in every language.
const T = (en: string, ar = "") => ({ en, ar });
const QS = [
  { id: "q1", type: "single", label: T("Heard", "سمعت"), options: [{ id: "o1", label: T("Instagram") }, { id: "o2", label: T("A friend") }, { id: "other", label: T("x") }, { id: "pnts", label: T("y") }], other: true, pnts: true },
  { id: "q2", type: "text", label: T("Which friend?"), maxlen: 20, show_if: { q: "q1", any: ["o2"] } },
  { id: "q3", type: "long", label: T("About them"), show_if: { q: "q2", any: ["Omar"] } },
  { id: "q4", type: "multi", label: T("Why"), options: [{ id: "a", label: T("A") }, { id: "b", label: T("B") }, { id: "c", label: T("C") }], max: 2, other: true, pnts: true },
  { id: "q5", type: "yesno", label: T("Again?"), required: true, pnts: true },
  { id: "q6", type: "scale", label: T("Easy?"), min: 0, max: 6, labels: [T("Zero", "صفر")] },
  { id: "q7", type: "nps", label: T("Recommend?") },
  { id: "q8", type: "text", label: T("Fix?"), show_if: { q: "q7", lte: 6 } },
  { id: "q9", type: "stars", label: T("Bikes") },
  { id: "q10", type: "number", label: T("Rides"), min: 0, max: 60 },
  { id: "q11", type: "rank", label: T("Rank"), options: [{ id: "a", label: T("A") }, { id: "b", label: T("B") }, { id: "c", label: T("C") }], max: 2, other: true },
  { type: "note", label: T("Almost done") },
  { id: "q12", type: "dropdown", label: T("Branch"), options: [{ id: "a", label: T("A") }], show_if: { q: "q7", gte: 9 } },
  { id: "bad:id", type: "text", label: T("never read") },
  { id: "q13", type: "matrix", label: T("unknown type") },
];
const ANSWER = { ok: true, version: "member", state: "partial", answers: { q1: "o2", q2: "Omar", q4: ["a"], junk: { a: 1 } }, closes_at: null,
  survey: { id: 7, title: T("Rider survey", "استبيان"), intro: T("Hello"), thanks: T(""), questions: QS, settings: { layout: "steps", progress: "bar", back: false, est_min: 4, anonymous: true, allow_edit: true, autosave: false } } };
const read = (v: unknown = ANSWER) => { const r = readSurvey(v); if (!r || !r.ok) throw new Error("not read"); return r; };
const Q = (id: string): Question => read().survey.questions.find((q) => q.id === id)!;
const PUBLIC = { id: 7, title: T("Rider survey", "استبيان"), card: null, pop: { title: T("Two minutes?"), text: T("") }, est_min: null, est_member: 1, est_other: 3, n_member: 2, n_other: 11,
  closes_at: null, audience: "all", split: true, popup: true, pop_again_days: 3, pop_when: "home", signed_out: true, card_after: false, accent: "orange" };
const MINE = { ok: true, id: 7, state: "new", eligible: true, version: "other", allow_edit: false, closed: false, pop_n: 0, pop_at: null };

describe("a survey's answers from the database", () => {
  it("reads customer_survey: the questions it can draw, the settings, the kept answers", () => {
    const r = read();
    expect(r.version).toBe("member");
    expect(r.state).toBe("partial");
    expect(r.answers).toEqual({ q1: "o2", q2: "Omar", q4: ["a"] }); // an answer that is no answer is dropped
    // a question id with ":" and an unknown type are left out; a note needs no id
    expect(r.survey.questions.map((q) => q.id || q.type)).toEqual(["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9", "q10", "q11", "note", "q12"]);
    expect(r.survey.settings).toEqual({ layout: "steps", progress: "bar", back: false, estMin: 4, anonymous: true, allowEdit: true, autosave: false });
    // "other" and "pnts" are the database's own ids, never an option; Other is not offered on a ranking
    expect(Q("q1").options.map((o) => o.id)).toEqual(["o1", "o2"]);
    expect([Q("q1").other, Q("q1").pnts, Q("q11").other, Q("q5").pnts]).toEqual([true, true, false, true]);
    expect([Q("q2").maxlen, Q("q8").maxlen, Q("q3").maxlen]).toEqual([20, 200, 2000]);
  });

  it("offers Edit only while the database still takes a second answer: can_edit false hides it, none is as before (2026-12-25)", () => {
    expect(read({ ...ANSWER, can_edit: false }).survey.settings.allowEdit).toBe(false);
    expect(read({ ...ANSWER, can_edit: true }).survey.settings.allowEdit).toBe(true);
    expect(read().survey.settings.allowEdit).toBe(true);
    // never more than the survey's own setting
    expect(read({ ...ANSWER, can_edit: true, survey: { ...ANSWER.survey, settings: {} } }).survey.settings.allowEdit).toBe(false);
  });

  it("reads the defaults: steps, a count, back, kept as the rider goes, the estimate worked out", () => {
    const r = read({ ...ANSWER, state: "x", version: "x", survey: { ...ANSWER.survey, settings: {} } });
    expect(r.survey.settings).toEqual({ layout: "steps", progress: "count", back: true, estMin: estimate(r.survey.questions), anonymous: false, allowEdit: false, autosave: true });
    expect([r.state, r.version]).toEqual(["new", "other"]);
    expect(read({ ...ANSWER, survey: { ...ANSWER.survey, settings: { progress: false, layout: "page" } } }).survey.settings).toMatchObject({ progress: "off", layout: "page" });
  });

  it("reads a refusal with its title and note, and nothing for anything else", () => {
    expect(readSurvey({ ok: false, error: "closed", id: 7, title: T("Old"), outcome: T("We did it") })).toEqual({ ok: false, error: "closed", title: T("Old"), outcome: T("We did it") });
    for (const e of ["signin", "none", "audience"]) expect(readSurvey({ ok: false, error: e })).toMatchObject({ ok: false, error: e });
    for (const v of [null, [], "x", { ok: false, error: "boom" }, { ok: true }, { ok: true, survey: { id: "x" } }]) expect(readSurvey(v)).toBeNull();
  });

  it("reads survey_public and customer_survey_mine", () => {
    const p = readPublic(PUBLIC)!;
    expect(p).toMatchObject({ id: 7, closed: false, nMember: 2, nOther: 11, estMin: null, popup: true, popAgainDays: 3, popWhen: "home", signedOut: true, cardAfter: false, accent: "orange", audience: "all", split: true });
    expect(p.card).toEqual({ kick: T(""), title: T(""), meta: T("") });
    expect(readPublic({ ...PUBLIC, pop_when: "after_booking", accent: "pink", audience: "members", popup: false, est_min: 5 })).toMatchObject({ popWhen: "after_booking", accent: null, audience: "members", popup: false, estMin: 5 });
    expect(readPublic({ id: 9, closed: true, title: T("Old"), outcome: T("Done"), audience: "all", signed_out: true })).toMatchObject({ id: 9, closed: true, outcome: T("Done") });
    for (const v of [null, {}, { id: 0 }, "x"]) expect(readPublic(v)).toBeNull();
    expect(readMine({ ...MINE, state: "partial", pop_n: 1, pop_at: "2026-12-08T10:00:00Z" })).toEqual({ id: 7, state: "partial", eligible: true, version: "other", allowEdit: false, closed: false, popN: 1, popAt: Date.parse("2026-12-08T10:00:00Z") });
    for (const v of [null, { ok: true, id: null }, { ok: false, error: "signin" }]) expect(readMine(v)).toBeNull();
  });

  it("gives Arabic to an Arabic page, English to every other language, and the page's own words when staff wrote none", () => {
    expect(tx(T("Hello", "مرحبا"), "ar")).toBe("مرحبا");
    for (const l of ["en", "fr", "ur", "ja"]) expect(tx(T("Hello", "مرحبا"), l)).toBe("Hello");
    expect(tx(T("Hello", ""), "ar")).toBe("Hello"); // an empty Arabic falls back to the English
    expect(tx(T("", ""), "ar", "own")).toBe("own");
    expect(tx(null, "en", "own")).toBe("own");
  });
});

describe("which questions show", () => {
  const qs = read().survey.questions;
  const ids = (a: Answers) => visible(qs, a).list.map((q) => q.id || "note");

  it("honours show_if: any, gte, lte; the question it names unanswered hides this one", () => {
    expect(shown(Q("q2"), {})).toBe(false);
    expect(shown(Q("q2"), { q1: "o1" })).toBe(false);
    expect(shown(Q("q2"), { q1: "o2" })).toBe(true);
    expect(shown({ ...Q("q2"), showIf: { q: "q4", any: ["b", "other"] } }, { q4: ["a", "other"] })).toBe(true); // any of several picks
    expect(shown({ ...Q("q2"), showIf: { q: "q7", any: ["9"] } }, { q7: 9 })).toBe(false); // a number is no pick
    expect([shown(Q("q8"), { q7: 6 }), shown(Q("q8"), { q7: 7 }), shown(Q("q8"), { q7: 0 })]).toEqual([true, false, true]);
    expect([shown(Q("q12"), { q7: 9 }), shown(Q("q12"), { q7: 8 }), shown(Q("q12"), {})]).toEqual([true, false, false]);
    expect(shown({ ...Q("q8"), showIf: { q: "q7", gte: 3, lte: 6 } }, { q7: 2 })).toBe(false); // every condition written must hold
  });

  it("drops a hidden question's answer, so one that hung on it hides too", () => {
    expect(ids({})).toEqual(["q1", "q4", "q5", "q6", "q7", "q9", "q10", "q11", "note"]);
    expect(ids({ q1: "o2", q2: "Omar" })).toContain("q3");
    const v = visible(qs, { q1: "o1", q2: "Omar", "q2:o": "x", q3: "kind", q5: "yes" });
    expect(v.list.map((q) => q.id)).not.toContain("q3");
    expect(v.answers).toEqual({ q1: "o1", q5: "yes" });
    expect(sheet(qs, { q1: "o1", q2: "Omar", q4: [], q5: "", q7: 0 })).toEqual({ q1: "o1", q7: 0 }); // 0 is an answer; empty ones are not sent
  });

  it("picks up at the first question without an answer, and counts only questions that take one", () => {
    const { list } = visible(qs, { q1: "o1", q4: ["a"] });
    expect(list[firstOpen(list, { q1: "o1", q4: ["a"] })].id).toBe("q5");
    expect(firstOpen(list, Object.fromEntries(list.map((q) => [q.id, "x"])))).toBe(list.length - 1);
    expect(progressOf(list, 0)).toEqual({ at: 1, of: 8 });
    expect(progressOf(list, 8)).toEqual({ at: 8, of: 8 }); // the note counts as the question before it
    expect(progressOf([], 0)).toBeNull();
  });
});

describe("what an answer must be", () => {
  const ok = (id: string, v: Answers[string], need = true) => check(Q(id), { [Q(id).id]: v }, need);

  it("asks only for what is marked required, and only when moving on", () => {
    expect(check(Q("q5"), {}, true)).toEqual({ e: "required" });
    expect(check(Q("q5"), {}, false)).toBeNull();
    expect(check(Q("q1"), {}, true)).toBeNull(); // nothing is required unless marked
    expect(check(read().survey.questions[11], {}, true)).toBeNull(); // a note
  });

  it("checks every type as the database does", () => {
    expect([ok("q1", "o1"), ok("q1", "other"), ok("q1", "pnts")]).toEqual([null, null, null]);
    expect(ok("q1", "o9")).toEqual({ e: "invalid" });
    expect([ok("q5", "yes"), ok("q5", "pnts")]).toEqual([null, null]);
    expect(ok("q5", "maybe")).toEqual({ e: "invalid" });
    expect([ok("q4", ["a", "other"]), ok("q4", ["pnts"])]).toEqual([null, null]);
    expect(ok("q4", ["a", "b", "c"])).toEqual({ e: "max", n: 2 });
    expect(ok("q4", ["a", "pnts"])).toEqual({ e: "invalid" }); // Prefer not to say only alone
    expect(ok("q4", ["a", "a"])).toEqual({ e: "invalid" });
    expect([ok("q6", 0), ok("q6", 6)]).toEqual([null, null]);
    expect([ok("q6", 7), ok("q6", 2.5), ok("q7", 11), ok("q9", 0)]).toEqual(Array(4).fill({ e: "invalid" }));
    expect([ok("q7", 0), ok("q7", 10), ok("q9", 5)]).toEqual([null, null, null]);
    expect([ok("q10", 0), ok("q10", 12.5)]).toEqual([null, null]);
    expect(ok("q10", 61)).toEqual({ e: "range", lo: 0, hi: 60 });
    expect(check({ ...Q("q10"), max: null }, { q10: -1 }, true)).toEqual({ e: "invalid" });
    expect([ok("q11", ["b", "a"]), ok("q11", ["c"])]).toEqual([null, null]); // a ranking may be partial
    expect(ok("q11", ["a", "b", "c"])).toEqual({ e: "max", n: 2 });
    expect(ok("q11", ["a", "other"])).toEqual({ e: "invalid" });
    expect(ok("q2", "x".repeat(20))).toBeNull();
    expect(ok("q2", "x".repeat(21))).toEqual({ e: "invalid" });
  });

  it("knows a scale's points and a list's most picks", () => {
    expect([rangeOf(Q("q6")), rangeOf(Q("q7")), rangeOf(Q("q9"))]).toEqual([[0, 6], [0, 10], [1, 5]]);
    expect(rangeOf({ ...Q("q6"), min: null, max: null })).toEqual([1, 5]);
    expect(rangeOf({ ...Q("q6"), min: -3, max: 40 })).toEqual([0, 10]); // kept within 0 to 10
    expect(rangeOf({ ...Q("q6"), min: 5, max: 5 })).toEqual([1, 5]);
    expect([maxPicks(Q("q4")), maxPicks(Q("q11")), maxPicks(Q("q10")), maxPicks({ ...Q("q4"), max: 0 })]).toEqual([2, 2, 0, 0]);
  });
});

describe("the estimate", () => {
  it("is a minute per four tapped answers and one per written answer, at least one; a note counts for nothing", () => {
    const q = (type: string, id = "x") => ({ ...Q("q1"), id, type } as Question);
    expect(estimate([])).toBe(1);
    expect(estimate([q("single"), q("note", "")])).toBe(1);
    expect(estimate([q("single"), q("nps"), q("stars"), q("rank"), q("number")])).toBe(2);
    expect(estimate([q("text"), q("long")])).toBe(2);
    expect(estimate([q("single"), q("text")])).toBe(2); // 0.25 + 1, rounded up
    expect(estimate(read().survey.questions)).toBe(Math.ceil(8 / 4 + 4));
  });
});

describe("a shuffled list", () => {
  const q: Question = { ...Q("q1"), id: "qs", shuffle: true, options: ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, label: T(id) })) };

  it("is in the same order for the same person every time, and differs between people", () => {
    const mine = optionsFor(q, "c-test").map((o) => o.id);
    expect(optionsFor(q, "c-test").map((o) => o.id)).toEqual(mine);
    expect([...mine].sort()).toEqual(["a", "b", "c", "d", "e", "f"]);
    const others = ["c-1", "c-2", "c-3", "c-4", "c-5"].map((w) => optionsFor(q, w).map((o) => o.id).join(""));
    expect(others.some((o) => o !== mine.join(""))).toBe(true);
  });

  it("is left as written without shuffle or under three options; the page is given the order ready", () => {
    expect(optionsFor({ ...q, shuffle: false }, "c-test").map((o) => o.id)).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(optionsFor({ ...q, options: q.options.slice(0, 2) }, "c-test").map((o) => o.id)).toEqual(["a", "b"]);
    const s: Survey = { ...read().survey, questions: [q, Q("q1")] };
    const done = shuffled(s, "c-test");
    expect(done.questions[0].options.map((o) => o.id)).toEqual(optionsFor(q, "c-test").map((o) => o.id));
    expect(done.questions[0].shuffle).toBe(false);
    expect(done.questions[1]).toBe(s.questions[1]);
  });
});

describe("Home's card and pop-up", () => {
  const pub = readPublic(PUBLIC)!, mine = (o: Record<string, unknown> = {}) => readMine({ ...MINE, ...o });

  it("shows the card to a visitor the survey is for, and says Continue on a kept answer sheet", () => {
    expect(cardState(null, null, false)).toBeNull();
    expect(cardState(pub, null, false)).toBeNull(); // never before sign-in (2026-12-22)
    expect(cardState({ ...pub, signedOut: false }, null, false)).toBeNull();
    expect(cardState({ ...pub, audience: "members" }, null, false)).toBeNull(); 
    expect(cardState(pub, mine(), true)).toBe("new");
    expect(cardState(pub, mine({ state: "partial" }), true)).toBe("partial");
    expect(cardState(pub, mine({ eligible: false }), true)).toBeNull(); // outside the audience
    expect(cardState(pub, null, true)).toBeNull(); // the account's own state not read
    expect(cardState(pub, mine({ id: 8 }), true)).toBeNull();
    expect(cardState(pub, mine({ state: "done" }), true)).toBeNull(); // answered: the card goes
    expect(cardState({ ...pub, cardAfter: true }, mine({ state: "done" }), true)).toBe("done");
    expect(cardState({ ...pub, closed: true }, mine({ state: "done" }), true)).toBe("note");
    expect(cardState({ ...pub, closed: true }, null, false)).toBeNull();
  });

  it("counts the member's questions for a member of a split survey, and uses staff's own estimate when set", () => {
    expect(lengthOf(pub, null)).toEqual({ n: 11, min: 3 });
    expect(lengthOf(pub, mine({ version: "member" }))).toEqual({ n: 2, min: 1 });
    expect(lengthOf({ ...pub, split: false }, mine({ version: "member" }))).toEqual({ n: 11, min: 3 });
    expect(lengthOf({ ...pub, estMin: 9 }, mine())).toEqual({ n: 11, min: 9 });
  });

  it("hands Home only what it draws, and leads to the sign-in and back before sign-in", () => {
    const d = homeData(pub, mine({ state: "partial", pop_n: 1 }), true, "k1")!;
    expect(d).toMatchObject({ id: 7, state: "partial", signedIn: true, who: "k1", accent: "orange", n: 11, min: 3, popup: true, popWhen: "home", popAgainDays: 3, popN: 1 });
    expect(homeData(pub, mine({ eligible: false }), true, "k1")).toBeNull();
    expect(homeData({ ...pub, closed: true }, null, false, null)).toBeNull(); // nothing before sign-in (2026-12-22)
    expect(homeData({ ...pub, closed: true }, mine(), true, "k1")).toMatchObject({ state: "note", popup: false }); // a result note never pops
    expect(homeHref(d)).toBe("/survey");
    expect(homeHref({ signedIn: false, state: "new" })).toBe("/account?next=%2Fsurvey");
    expect(homeHref({ signedIn: false, state: "note" })).toBe("/survey");
    expect(asHomeData(JSON.parse(JSON.stringify(d)))).toEqual(d);
    for (const v of [null, {}, { id: 7, state: "x", card: {}, pop: {} }]) expect(asHomeData(v)).toBeNull();
  });

  it("keeps the pop-up to once per person and survey, or twice when the survey asks again after some days", () => {
    expect(popKey(7, null)).toBe("mm_survey_pop:7:device");
    expect(popKey(7, "abc")).toBe("mm_survey_pop:7:abc");
    expect(readPopMark(null)).toEqual({ n: 0, at: 0 });
    expect(readPopMark("{bad")).toEqual({ n: 0, at: 0 });
    expect(readPopMark(JSON.stringify({ n: 1, at: 1000 }))).toEqual({ n: 1, at: 1000 });
    const day = 864e5, now = 100 * day, none = { n: 0, at: 0 };
    expect(popDue(none, null, 0, now)).toBe(true);
    expect(popDue({ n: 1, at: now - 30 * day }, null, 0, now)).toBe(false); // 0: never again
    expect(popDue({ n: 1, at: now - 2 * day }, null, 3, now)).toBe(false);
    expect(popDue({ n: 1, at: now - 3 * day }, null, 3, now)).toBe(true);
    expect(popDue({ n: 2, at: now - 30 * day }, null, 3, now)).toBe(false); // twice in all
    expect(popDue(none, { popN: 1, popAt: now - day }, 0, now)).toBe(false); // shown on another device
    expect(popDue({ n: 1, at: now - 9 * day }, { popN: 1, popAt: now - day }, 3, now)).toBe(false); // the later showing counts
  });
});

describe("what the route accepts", () => {
  it("reads the address: /survey, /survey/<id>, and nothing else", () => {
    expect(surveyIdOf(undefined)).toBeNull();
    expect(surveyIdOf([])).toBeNull();
    expect(surveyIdOf(["12"])).toBe(12);
    for (const p of [["x"], ["0"], ["1", "2"], ["-1"], ["1e3"], ["12abc"]]) expect(surveyIdOf(p)).toBe(false);
    expect([surveyPath(), surveyPath(null), surveyPath(12)]).toEqual(["/survey", "/survey", "/survey/12"]);
  });

  it("takes a save: the survey, an answer sheet of plain answers, done, the seconds and the language", () => {
    expect(saveBody({ action: "save", survey: 7, answers: { q1: "o1", "q1:o": "x", q4: ["a"], q7: 0 }, done: true, secs: 99.6, lang: "ar" }))
      .toEqual({ survey: 7, answers: { q1: "o1", "q1:o": "x", q4: ["a"], q7: 0 }, done: true, secs: 100, lang: "ar" });
    expect(saveBody({ survey: "7", answers: {} })).toEqual({ survey: 7, answers: {}, done: false, secs: null, lang: null });
    expect(saveBody({ survey: 7, answers: {}, secs: 9e9, lang: "english" })).toMatchObject({ secs: 86_400, lang: null });
    for (const v of [null, {}, { survey: 7 }, { survey: 7, answers: [] }, { survey: 0, answers: {} }, { survey: 7, answers: { q1: { a: 1 } } }, { survey: 7, answers: { q1: [1] } },
      { survey: 7, answers: { q1: "x".repeat(60_001) } }]) expect(saveBody(v)).toBeNull();
  });

  it("takes a mark, and reads a save's refusal with its question", () => {
    expect(markBody({ survey: 7, what: "skip" })).toEqual({ survey: 7, what: "skip" });
    for (const w of ["seen", "pop", "open"]) expect(markBody({ survey: 7, what: w })).not.toBeNull();
    for (const v of [null, { survey: 7, what: "x" }, { what: "pop" }]) expect(markBody(v)).toBeNull();
    expect(saveRefusal({ ok: false, error: "required", q: "q5" })).toEqual({ error: "required", q: "q5" });
    for (const e of ["signin", "none", "closed", "audience", "done", "invalid", "rate"]) expect(saveRefusal({ ok: false, error: e }).error).toBe(e);
    expect(saveRefusal({ ok: false, error: "boom" })).toEqual({ error: "generic", q: null });
    expect(saveRefusal(null)).toEqual({ error: "generic", q: null });
  });

  it("checks the page's opening answer for its shape", () => {
    const r = read();
    expect(asView({ mode: "survey", survey: r.survey, state: "new", answers: {} })).not.toBeNull();
    for (const m of ["signin", "note", "refuse", "err"]) expect(asView({ mode: m })).not.toBeNull();
    for (const v of [null, {}, { mode: "survey" }, { mode: "x" }]) expect(asView(v)).toBeNull();
  });
});

describe("the page's words", () => {
  it("has every text in every language, the placeholders kept, Latin digits, and the booking app's own wording where it speaks the language", () => {
    const keys = Object.keys(SURVEY_WORDS.en).sort();
    for (const l of LOCALE_CODES) {
      const w = SURVEY_WORDS[l as keyof typeof SURVEY_WORDS];
      expect(Object.keys(w).sort(), l).toEqual(keys);
      for (const [k, v] of Object.entries(w)) expect(v.trim(), `${l}.${k}`).not.toBe("");
      for (const k of ["meta", "ofN", "errRange"] as const) { expect(w[k], `${l}.${k}`).toContain("{0}"); expect(w[k], `${l}.${k}`).toContain("{1}"); }
      expect(w.errMax, l).toContain("{0}");
      for (const [k, v] of Object.entries(w)) if (!["meta", "ofN", "errRange", "errMax"].includes(k)) expect(v, `${l}.${k}`).not.toMatch(/\{\d\}/);
      expect(Object.values(w).join(" "), l).not.toMatch(/[٠-٩۰-۹०-९০-৯]/);
      expect(Object.values(w).join(" "), l).not.toMatch(/Micromobility|micromobility/); // MicroMobility only, when named at all
    }
    expect(SURVEY_WORDS.en.later).toBe("Not now");
    expect(SURVEY_WORDS.ar.outKick).toBe("رأيكم، وما فعلناه");
    expect(SURVEY_WORDS.ms.skip).toBe("Langkau");
    expect(fillN(SURVEY_WORDS.en.meta, 6, 2)).toBe("6 questions · about 2 min");
    expect(fillN(SURVEY_WORDS.ur.ofN, 2, 6)).toBe("6 میں سے 2");
  });
});
