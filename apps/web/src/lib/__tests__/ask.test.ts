import { describe, expect, it } from "vitest";
import { T } from "../../components/ask/Ask.text";
import { RESULT_VIEWS } from "../../components/ask/results";
import {
  ASK_DRAWN, ASK_ERRORS, ASK_PALETTES, POLL_MS, REREAD_MS,
  answerState, applyLive, applySame, askBack, askErrorKey, askLang, askList, askLive, askNum, askPalette, askPct, askScreen, askSent, askSlugOk, askText, askTheme, askView, askViz, askWhen,
  charCount, choiceConfig, choiceRows, cloudResult, hasPending, isDrawn, isWritten, itemsResult, streamResult, numberConfig, numberResult, optionsOf, pageOpen, paletteVars, pointRows, pointsConfig, pollDelay, rankRows,
  rereadDue, resultsShown, scaleRows, scalesConfig, screenAt, screenStep, sentMarks, sentNumber, sentOrder, sentPicks, shapeChoice, shapeNumber, shapePoints, shapeRanking, shapeScales, shapeWritten,
  withMine, withVote, withoutMine, writtenConfig, ASK_TEXT_MAX, type AskFull, type AskQuestion,
  resultCount, stepAt,
  POLL_LIVE_MS, isQuiz,
} from "../ask";
import { isAskScreen } from "../ask-screen";

// "Ask" (micromobility.sa/ask): the logic the pages stand on (lib/ask.ts). The payloads here are made up to the
// contract's shapes - the database's functions are read through these and nothing else.
const opt = (id: string, en: string, ar = "") => ({ id, en, ar });
const OPTIONS = [opt("a", "Pony rides", "ركوب المهر"), opt("b", "Kites", "طائرات ورقية"), opt("c", "Bonfire")];
const question = (over: Record<string, unknown> = {}) => ({
  id: 11, pos: 1, kind: "cloud", title_en: "Your ideas", title_ar: "أفكاركم", help_en: "", help_ar: "", image: null, config: { max_len: 40, per_person: 3 },
  moderated: true, results: "live", open: true, reveal: false, started_at: null, look: {}, ...over,
});
const page = (over: Record<string, unknown> = {}) => ({
  id: 1, slug: "farm-ideas", code: "482913", title_en: "What would you like to see at the farm?", title_ar: "ماذا تحب أن ترى في المزرعة؟", intro_en: "A private farm.", intro_ar: "",
  audience: "link", pace: "self", current_q: null, opens_at: null, closes_at: "2026-11-18T21:00:00+03:00", round: 1, open: true, look: {}, ...over,
});
const live = (over: Record<string, unknown> = {}) => ({
  ok: true, ver: 7, now: "2026-11-13T10:00:00+03:00", state: "ok", open: true, pace: "self", current_q: null, round: 1,
  q: { "11": { open: true, reveal: false, started_at: null } }, results: { "11": { n: 3, people: 2, words: [{ w: "Kites", n: 2 }, { w: "BBQ", n: 1 }] } }, reactions: {}, stats: { answers: 3, people: 2 }, ...over,
});
const payload = (over: Record<string, unknown> = {}) => ({
  state: "ok", signed: true, can_answer: true, now: "2026-11-13T10:00:00+03:00", rk: "rk1", page: page(), questions: [question()], mine: {}, voted: [], reacted: {}, me: null, live: live(), ...over,
});
const fullOf = (over: Record<string, unknown> = {}): AskFull => {
  const v = askView(payload(over));
  if (!v.full) throw new Error("no page");
  return v.full;
};
const liveOfTest = (raw: unknown) => { const a = askLive(raw); if (a.kind !== "full") throw new Error("not a full answer"); return a.live; };
const mine = (id: number, status = "pending", value: unknown = { t: "Kites" }) => ({ id, value, body: "Kites", status, answered: false, score: null, votes: 0, created_at: "2026-11-13T10:00:00+03:00" });

describe("addresses and words", () => {
  it("knows a page's link part: lower-case letters, digits and single dashes, 3 to 40 characters", () => {
    for (const s of ["farm-ideas", "q4-2026", "abc", "a".repeat(40)]) expect(askSlugOk(s), s).toBe(true);
    for (const s of ["ab", "Farm-Ideas", "farm_ideas", "-farm", "farm-", "farm--ideas", "a".repeat(41), "farm ideas", "", null, 12]) expect(askSlugOk(s), String(s)).toBe(false);
  });
  it("shows what staff wrote: the Arabic to Arabic readers, the English to everyone else, each falling back to the other", () => {
    expect(askText("ar", "Your ideas", "أفكاركم")).toBe("أفكاركم");
    expect(askText("ar", "Your ideas", "")).toBe("Your ideas");
    expect(askText("en", "Your ideas", "أفكاركم")).toBe("Your ideas");
    expect(askText("en", "", "أفكاركم")).toBe("أفكاركم");
    // every other language reads the English: staff's words are never translated
    for (const l of ["fr", "ur", "zh"]) expect(askText(l, "Your ideas", "أفكاركم"), l).toBe("Your ideas");
    expect(askText("ur", "  ", " أفكاركم ")).toBe("أفكاركم");
    expect(askText("en", null, undefined)).toBe("");
  });
  it("sends an answer's language as one of the site's, English otherwise", () => {
    expect(askLang("ar")).toBe("ar");
    expect(askLang("bn")).toBe("bn");
    expect(askLang("xx")).toBe("en");
    expect(askLang(undefined)).toBe("en");
  });
  it("writes a time in Jeddah's time and the reader's language, with Latin digits in every language", () => {
    expect(askWhen("2026-11-18T21:00:00+03:00", "en")).toBe("Wed 18 Nov, 9 PM");
    expect(askWhen("2026-11-18T18:00:00Z", "en")).toBe("Wed 18 Nov, 9 PM"); // the same moment, said in UTC
    expect(askWhen("2026-11-18T18:30:00Z", "en")).toBe("Wed 18 Nov, 9:30 PM");
    for (const l of ["ar", "ur", "hi", "ne", "bn", "zh", "ja", "ru", "fr"]) {
      const s = askWhen("2026-11-18T21:00:00+03:00", l);
      expect(s, l).toMatch(/18/);
      expect(s, l).not.toMatch(/[٠-٩۰-۹०-९০-৯]/);
    }
    expect(askWhen(null, "en")).toBe("");
    expect(askWhen("not a date", "en")).toBe("");
  });
  it("writes numbers and shares the reader's way, in Latin digits, with the one percent sign the site uses", () => {
    expect(askNum(3.44, "en")).toBe("3.4");
    expect(askNum(3, "en")).toBe("3");
    expect(askNum(25.8, "de")).toBe("25,8");
    expect(askNum(25.8, "ar")).toBe("25.8");
    expect(askPct(0.4, "en")).toBe("40%");
    expect(askPct(0.4, "ar")).toMatch(/40/);
    expect(askPct(0.4, "ar")).toContain("%");
    expect(askPct(0.4, "ar")).not.toMatch(/[٠-٩٪]/);
    expect(askPct(1.7, "en")).toBe("100%");
    expect(askPct(-1, "en")).toBe("0%");
  });
});

describe("the look", () => {
  it("reads the page's theme in one place: one of the four, the light page otherwise", () => {
    expect(askTheme({})).toBe("light");
    for (const t of ["light", "dark", "green", "sand"]) expect(askTheme({ theme: t })).toBe(t);
    expect(askTheme({ theme: "neon" })).toBe("light");
    expect(askTheme({ theme: 3 })).toBe("light");
  });
  it("takes a question's chart colours from its own palette, else the page's, else the brand's", () => {
    expect(askPalette({}, {})).toBe("brand");
    expect(askPalette({ palette: "ocean" }, { palette: "berry" })).toBe("ocean");
    expect(askPalette({}, { palette: "berry" })).toBe("berry");
    expect(askPalette({ palette: "rainbow" }, { palette: "mono" })).toBe("mono");
    expect(askPalette({ palette: "toString" }, {})).toBe("brand");
    for (const colors of Object.values(ASK_PALETTES)) {
      expect(colors).toHaveLength(6);
      for (const c of colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
    // the six as a results box sets them (lib/ask-look.ts holds the palettes and their tests; these readers are handed on from lib/ask.ts)
    expect([0, 1, 2, 3, 4, 5].map((i) => paletteVars("brand")[`--ask-c${i}`])).toEqual([...ASK_PALETTES.brand]);
  });
  it("draws a question with the chart staff picked when it is built, with the kind's first otherwise", () => {
    expect(askViz({}, ["cloud", "bubbles"])).toBe("cloud");
    expect(askViz({ viz: "bubbles" }, ["cloud", "bubbles"])).toBe("bubbles");
    expect(askViz({ viz: "treemap" }, ["cloud", "bubbles"])).toBe("cloud");
    expect(askViz({ viz: 4 }, ["bars"])).toBe("bars");
    expect(askViz({}, [])).toBeNull();
  });
  it("has a chart for every kind that shows results, and none for a kind that shows none", () => {
    for (const kind of ASK_DRAWN) {
      if (kind === "info") expect(RESULT_VIEWS[kind]).toBeUndefined();
      else expect(askViz({}, Object.keys(RESULT_VIEWS[kind] ?? {})), kind).toBeTruthy();
    }
    // every kind the database has is drawn since stage 2; one it does not have yet is kept and drawn as nothing
    for (const kind of ["grid", "pin", "form", "quiz", "quiz_text"]) expect(isDrawn(kind), kind).toBe(true);
    for (const kind of ["matrix", "something-new", ""]) {
      expect(isDrawn(kind), kind).toBe(false);
      expect(RESULT_VIEWS[kind], kind).toBeUndefined();
    }
    expect(isWritten("cloud") && isWritten("open") && isWritten("qa")).toBe(true);
    expect(isWritten("choice")).toBe(false);
  });
});

describe("a question's settings", () => {
  it("keeps the options that have an id and a text, each id once", () => {
    expect(optionsOf({ options: [...OPTIONS, opt("a", "Twice"), { id: "BAD", en: "x" }, { id: "d", en: " ", ar: "" }, null, "e"] })).toEqual(OPTIONS);
    expect(optionsOf(null)).toEqual([]);
    expect(optionsOf({ options: "a" })).toEqual([]);
  });
  it("gives each kind its defaults, and holds a setting inside its limits", () => {
    expect(writtenConfig("cloud", {})).toEqual({ perPerson: 3, votes: false });
    expect(writtenConfig("open", {})).toEqual({ perPerson: 1, votes: false });
    expect(writtenConfig("qa", {})).toEqual({ perPerson: 3, votes: true });
    expect(writtenConfig("cloud", { per_person: 10 })).toEqual({ perPerson: 10, votes: false });
    expect(writtenConfig("open", { per_person: 0, votes: true })).toEqual({ perPerson: 1, votes: true });
    // a written question sets no length: a `max_len` an older one still carries is not read
    expect(writtenConfig("cloud", { max_len: 5, per_person: 2 })).toEqual({ perPerson: 2, votes: false });
    expect(writtenConfig("open", { max_len: 9999 })).toEqual(writtenConfig("open", {}));
    expect(choiceConfig({ options: OPTIONS, max_picks: 9, change: true, correct: ["b", "zz"] })).toEqual({ options: OPTIONS, maxPicks: 3, change: true, correct: ["b"] });
    expect(choiceConfig({ options: OPTIONS })).toMatchObject({ maxPicks: 1, change: false, correct: [] });
    expect(scalesConfig({ options: OPTIONS })).toMatchObject({ min: 1, max: 5, skip: false, lo_en: "", hi_ar: "" });
    expect(scalesConfig({ options: OPTIONS, min: 0, max: 99 })).toMatchObject({ min: 0, max: 10 });
    expect(scalesConfig({ options: OPTIONS, min: 7, max: 1 })).toMatchObject({ min: 1, max: 3 });
    expect(pointsConfig({ options: OPTIONS })).toMatchObject({ total: 100 });
    expect(pointsConfig({ options: OPTIONS, total: 5000 })).toMatchObject({ total: 1000 });
    expect(numberConfig({})).toEqual({ min: 0, max: 100, step: 1, unit_en: "", unit_ar: "", correct: null });
    expect(numberConfig({ min: 10, max: 2, step: 0, unit_en: "km" })).toMatchObject({ min: 2, max: 10, step: 1, unit_en: "km" });
  });
});

describe("an answer's value, shaped for its kind", () => {
  it("a written answer: spaces folded; refused when empty, too long or a link", () => {
    expect(shapeWritten("cloud", {}, "  Face   painting ")).toEqual({ ok: true, value: { t: "Face painting" } });
    expect(shapeWritten("cloud", {}, "   ")).toEqual({ ok: false, error: "empty" });
    expect(shapeWritten("cloud", {}, "!!!")).toEqual({ ok: false, error: "empty" }); // a cloud's entry is stored without its punctuation
    expect(shapeWritten("open", {}, "!!!")).toEqual({ ok: true, value: { t: "!!!" } });
    // as long as the writer needs, up to ASK_TEXT_MAX characters as the database counts them, in every written kind
    expect(ASK_TEXT_MAX).toBe(2000);
    for (const kind of ["cloud", "open", "qa"]) {
      expect(shapeWritten(kind, {}, "a".repeat(2000)), kind).toEqual({ ok: true, value: { t: "a".repeat(2000) } });
      expect(shapeWritten(kind, {}, "a".repeat(2001)), kind).toEqual({ ok: false, error: "long" });
      expect(shapeWritten(kind, {}, `a${"\u{1F6B2}".repeat(1999)}`), kind).toMatchObject({ ok: true }); // a bicycle is one character, not two
      expect(shapeWritten(kind, {}, `a${"\u{1F6B2}".repeat(2000)}`), kind).toEqual({ ok: false, error: "long" });
      expect(shapeWritten(kind, {}, `  ${"ب ".repeat(1000)}   `), kind).toMatchObject({ ok: true }); // counted once its spaces are folded
    }
    // a `max_len` an older question still carries is not read
    expect(shapeWritten("cloud", { max_len: 5 }, "Kites and a long line of bikes along the corniche")).toMatchObject({ ok: true });
    expect(shapeWritten("open", { max_len: 5 }, "a".repeat(2000))).toMatchObject({ ok: true });
    expect(shapeWritten("qa", { max_len: 5000 }, "a".repeat(2001))).toEqual({ ok: false, error: "long" });
    expect(shapeWritten("qa", {}, "see https://example.com")).toEqual({ ok: false, error: "link" });
    expect(shapeWritten("qa", {}, "www.example.com")).toEqual({ ok: false, error: "link" });
    expect(shapeWritten("qa", {}, "Is 9.30 a.m. too early?")).toMatchObject({ ok: true });
    expect(shapeWritten("open", {}, null)).toEqual({ ok: false, error: "empty" });
    expect(charCount("طائرة")).toBe(5);
    expect(charCount("a\u{2000b}")).toBe(2); // a character outside the basic plane is one, not two
  });
  it("multiple choice: one to max_picks of the question's own options, in the order staff wrote them", () => {
    const one = { options: OPTIONS }, two = { options: OPTIONS, max_picks: 2 };
    expect(shapeChoice(one, ["b"])).toEqual({ ok: true, value: { o: ["b"] } });
    expect(shapeChoice(two, ["c", "a", "c"])).toEqual({ ok: true, value: { o: ["a", "c"] } });
    expect(shapeChoice(one, [])).toEqual({ ok: false, error: "empty" });
    expect(shapeChoice(one, ["a", "b"])).toEqual({ ok: false, error: "invalid" });
    expect(shapeChoice(one, ["zz"])).toEqual({ ok: false, error: "invalid" });
    expect(shapeChoice(one, "a")).toEqual({ ok: false, error: "empty" });
  });
  it("scales: a whole mark from min to max for every statement, or for some where one may be skipped", () => {
    const c = { options: OPTIONS, min: 1, max: 5 };
    expect(shapeScales(c, { a: 1, b: 5, c: 3 })).toEqual({ ok: true, value: { s: { a: 1, b: 5, c: 3 } } });
    expect(shapeScales(c, { a: 1, b: 5 })).toEqual({ ok: false, error: "empty" });
    expect(shapeScales({ ...c, skip: true }, { a: 1 })).toEqual({ ok: true, value: { s: { a: 1 } } });
    expect(shapeScales({ ...c, skip: true }, {})).toEqual({ ok: false, error: "empty" });
    expect(shapeScales(c, { a: 0, b: 5, c: 3 })).toEqual({ ok: false, error: "invalid" });
    expect(shapeScales(c, { a: 2.5, b: 5, c: 3 })).toEqual({ ok: false, error: "invalid" });
    expect(shapeScales({ ...c, min: 0 }, { a: 0, b: 5, c: 3, zz: 9 })).toEqual({ ok: true, value: { s: { a: 0, b: 5, c: 3 } } });
  });
  it("ranking: every option once, the best first", () => {
    const c = { options: OPTIONS };
    expect(shapeRanking(c, ["c", "a", "b"])).toEqual({ ok: true, value: { r: ["c", "a", "b"] } });
    for (const bad of [["a", "b"], ["a", "a", "b"], ["a", "b", "zz"], [], "abc"]) expect(shapeRanking(c, bad), String(bad)).toEqual({ ok: false, error: "invalid" });
  });
  it("points: whole numbers from 0 for every option, 1 to the total placed in all", () => {
    const c = { options: OPTIONS, total: 100 };
    expect(shapePoints(c, { a: 60, c: 40 })).toEqual({ ok: true, value: { p: { a: 60, b: 0, c: 40 } } });
    expect(shapePoints(c, { a: 1 })).toEqual({ ok: true, value: { p: { a: 1, b: 0, c: 0 } } });
    expect(shapePoints(c, {})).toEqual({ ok: false, error: "empty" });
    expect(shapePoints(c, { a: 60, b: 41 })).toEqual({ ok: false, error: "invalid" });
    expect(shapePoints(c, { a: -1, b: 5 })).toEqual({ ok: false, error: "invalid" });
    expect(shapePoints(c, { a: 1.5 })).toEqual({ ok: false, error: "invalid" });
  });
  it("a number: from min to max, on one of the question's steps, however its digits are typed", () => {
    const c = { min: 0, max: 10, step: 1 };
    expect(shapeNumber(c, "3")).toEqual({ ok: true, value: { n: 3 } });
    expect(shapeNumber(c, 10)).toEqual({ ok: true, value: { n: 10 } });
    expect(shapeNumber(c, "٣")).toEqual({ ok: true, value: { n: 3 } });
    expect(shapeNumber(c, "")).toEqual({ ok: false, error: "empty" });
    for (const bad of ["11", "-1", "2.5", "three", "1e1", "3 4"]) expect(shapeNumber(c, bad), bad).toEqual({ ok: false, error: "invalid" });
    expect(shapeNumber({ min: 0, max: 5, step: 0.5 }, "2,5")).toEqual({ ok: true, value: { n: 2.5 } });
    expect(shapeNumber({ min: 0, max: 1, step: 0.1 }, "0.3")).toEqual({ ok: true, value: { n: 0.3 } });
    expect(shapeNumber({ min: -5, max: 5, step: 5 }, "-5")).toEqual({ ok: true, value: { n: -5 } });
    expect(shapeNumber({ min: 10, max: 100, step: 10 }, "25")).toEqual({ ok: false, error: "invalid" });
    // thousands grouped: one number, never a decimal (bug hunt 2026-11-18)
    const km = { min: 0, max: 20000, step: 1 };
    expect(shapeNumber(km, "1,000")).toEqual({ ok: true, value: { n: 1000 } });
    expect(shapeNumber(km, "12,500")).toEqual({ ok: true, value: { n: 12500 } });
    expect(shapeNumber(km, "١٬٠٠٠")).toEqual({ ok: true, value: { n: 1000 } });
    expect(shapeNumber({ min: 0, max: 5, step: 0.5 }, "1,5")).toEqual({ ok: true, value: { n: 1.5 } });
    expect(shapeNumber({ min: 0, max: 20000, step: 0.5 }, "12,500.5")).toEqual({ ok: true, value: { n: 12500.5 } });
  });
  it("reads an answer back for its form", () => {
    expect(sentPicks({ o: ["a", 2, "c"] })).toEqual(["a", "c"]);
    expect(sentOrder({ r: ["c", "a"] })).toEqual(["c", "a"]);
    expect(sentMarks({ s: { a: 3, b: "x" } }, "s")).toEqual({ a: 3 });
    expect(sentMarks({ p: { a: 60 } }, "p")).toEqual({ a: 60 });
    expect(sentNumber({ n: 42 })).toBe(42);
    expect(sentPicks(null)).toEqual([]);
    expect(sentNumber(undefined)).toBeNull();
  });
  it("names a refusal by the contract's code, and anything else as the general one - each with words in both languages", () => {
    for (const code of ASK_ERRORS) {
      expect(askErrorKey(code), code).toBe(code);
      expect(T.en.errors[code], code).toBeTruthy();
      expect(T.ar.errors[code], code).toBeTruthy();
    }
    expect([...ASK_ERRORS].sort()).toEqual(["answered", "audience", "closed", "empty", "invalid", "late", "limit", "link", "long", "signin", "throttled"]);
    expect(askErrorKey("busy")).toBe("throttled"); // the site's own "too many requests"
    for (const other of ["origin", "boom", "", null, undefined, 4]) expect(askErrorKey(other), String(other)).toBe("generic");
    expect(T.en.errors.generic && T.ar.errors.generic).toBeTruthy();
  });
});

describe("what the database answers", () => {
  it("ask_list: the open pages, and whether the viewer was taken as signed in", () => {
    const l = askList({ signed: true, pages: [{ slug: "farm-ideas", title_en: "Farm", title_ar: "", intro_en: "", intro_ar: "", opens_at: null, closes_at: "2026-11-18T21:00:00+03:00", questions: 1, answered: 0 }, { slug: "BAD" }, { slug: "empty-title", title_en: " " }, null] });
    expect(l).toEqual({ signed: true, pages: [{ slug: "farm-ideas", title_en: "Farm", title_ar: "", closes_at: "2026-11-18T21:00:00+03:00" }] });
    expect(askList(null)).toEqual({ signed: false, pages: [] });
    expect(askList({ pages: "x" })).toEqual({ signed: false, pages: [] });
  });
  it("ask_page: every state, as the page draws it", () => {
    expect(askView({ state: "none" })).toEqual({ state: "none", head: null, full: null });
    // a page for accounts says nothing of itself to a visitor who is not signed in
    expect(askView({ state: "signin" })).toEqual({ state: "signin", head: null, full: null });
    expect(askView({ state: "signin", page: { slug: "x", title_en: "Secret" } })).toEqual({ state: "signin", head: null, full: null });
    expect(askView({ state: "audience" })).toEqual({ state: "audience", head: null, full: null });
    expect(askView({ state: "soon", page: { slug: "s", title_en: "Soon", title_ar: "قريباً", opens_at: "2026-12-01T09:00:00+03:00" } })).toEqual({ state: "soon", head: { title_en: "Soon", title_ar: "قريباً", opens_at: "2026-12-01T09:00:00+03:00" }, full: null });
    expect(askView({ state: "closed", page: { slug: "c", title_en: "Done", title_ar: "" } })).toEqual({ state: "closed", head: { title_en: "Done", title_ar: "", opens_at: null }, full: null });
    const closed = askView(payload({ state: "closed", can_answer: false, page: page({ open: false }) }));
    expect(closed.state).toBe("closed");
    expect(closed.full?.canAnswer).toBe(false);
    expect(closed.full?.questions).toHaveLength(1);
    const ok = askView(payload());
    expect(ok.state).toBe("ok");
    expect(ok.full).toMatchObject({ signed: true, canAnswer: true, preview: false, rk: "rk1", voted: [], page: { id: 1, slug: "farm-ideas", round: 1, open: true, look: {} } });
    // the database still sends a page's 6-digit code; no page asks for one any more, so it is not carried
    expect(ok.full?.page).not.toHaveProperty("code");
    expect(ok.full?.questions[0]).toMatchObject({ id: 11, kind: "cloud", results: "live", open: true, moderated: true, look: {} });
    expect(ok.full?.live).toMatchObject({ ver: 7, state: "ok", open: true });
    expect(ok.full?.live).not.toHaveProperty("stats"); // the counts behind it are staff's (2026-12-25)
  });
  it("reads anything that is not a page as none: no answer, another shape, a page without its link", () => {
    for (const raw of [null, undefined, "x", 4, [], {}, { state: "weird" }, { state: "ok" }, { state: "ok", page: { id: 1, slug: "BAD SLUG" }, questions: [] }, { state: "soon" }, { state: "closed" }]) {
      expect(askView(raw).state, JSON.stringify(raw)).toBe("none");
    }
  });
  it("keeps what it can of a page that came half-formed, and never trusts a field's type", () => {
    const v = askView(payload({
      signed: "yes", can_answer: "yes", rk: 5, voted: [3, "4", "x", null],
      page: page({ closes_at: "soon", round: "2", look: "dark", current_q: "9" }),
      questions: [question({ id: "12", pos: 2, kind: "choice", results: "everyone", image: "javascript:alert(1)", config: null, look: [1] }), question({ id: 13, pos: 1, image: "https://cdn.example/x.jpg" }), { kind: "cloud" }, null],
      mine: { "12": [mine(5, "odd"), { value: {} }], x: "y" }, live: "none",
    }));
    const f = v.full!;
    expect(f.signed).toBe(false);
    expect(f.canAnswer).toBe(false);
    expect(f.rk).toBe("");
    expect(f.voted).toEqual([3, 4]);
    expect(f.page).toMatchObject({ closes_at: null, round: 2, look: {}, current_q: 9 });
    expect(f.questions.map((q) => q.id)).toEqual([13, 12]); // in the page's order
    expect(f.questions[1]).toMatchObject({ id: 12, results: "staff", image: null, config: {}, look: {} });
    expect(f.questions[0].image).toBe("https://cdn.example/x.jpg");
    expect(f.mine["12"]).toEqual([{ id: 5, value: { t: "Kites" }, body: "Kites", status: "pending", answered: false, votes: 0, created_at: "2026-11-13T10:00:00+03:00", score: null }]);
    expect(f.mine.x).toEqual([]);
    expect(f.live).toBeNull();
  });
  it("a staff preview (ask_page with the page's key) never answers", () => {
    const f = fullOf({ preview: true, can_answer: true });
    expect(f.preview).toBe(true);
    expect(f.canAnswer).toBe(false);
    expect(answerState(f.questions[0], f)).toBe("none");
  });
  it("ask_screen: the page for the big screen, or nothing for a key the database refused", () => {
    expect(askScreen({ ok: false })).toBeNull();
    expect(askScreen(null)).toBeNull();
    const s = askScreen({ ok: true, page: page(), questions: [question()], live: live() });
    expect(s).toMatchObject({ signed: false, canAnswer: false, mine: {}, page: { slug: "farm-ideas" } });
    expect(s?.live?.results["11"]).toBeTruthy();
  });
  it("ask_live: gone, nothing new (which still says whether the page is open), or the whole", () => {
    expect(askLive({ ok: false })).toEqual({ kind: "gone" });
    expect(askLive(null)).toEqual({ kind: "gone" });
    expect(askLive({ ok: true, ver: 7, same: true, state: "closed", open: false, now: "x" })).toEqual({ kind: "same", ver: 7, state: "closed", open: false, now: null });
    // the database's own time rides along even when nothing changed: a quiz clock counts against it
    expect(askLive({ ok: true, ver: 7, same: true, state: "ok", open: true, now: "2026-11-13T10:00:00.25+03:00" })).toEqual({ kind: "same", ver: 7, state: "ok", open: true, now: "2026-11-13T10:00:00.25+03:00" });
    expect(askLive({ ok: true, ver: 7, same: true })).toEqual({ kind: "same", ver: 7, state: null, open: null, now: null }); // a database from before the contract's section E
    const a = askLive(live({ ver: 9 }));
    expect(a.kind).toBe("full");
    if (a.kind === "full") expect(a.live).toMatchObject({ ver: 9, state: "ok", open: true, round: 1, q: { "11": { open: true, reveal: false, started_at: null } } });
  });
  it("ask_send: taken (with the viewer's answers when listed, and whether it was a repeat), or why not", () => {
    expect(askSent({ ok: true, status: "pending", score: null, mine: [mine(5)] })).toEqual({ ok: true, status: "pending", repeat: false, score: null, mine: [expect.objectContaining({ id: 5, status: "pending", body: "Kites" })] });
    expect(askSent({ ok: true, status: "approved", repeat: true, mine: [] })).toEqual({ ok: true, status: "approved", repeat: true, mine: [], score: null });
    expect(askSent({ ok: true, status: "approved" })).toEqual({ ok: true, status: "approved", repeat: false, mine: null, score: null });
    // a quiz answer comes back with its points (the page says them only once staff reveal the question)
    expect(askSent({ ok: true, status: "approved", score: 820, mine: [{ ...mine(6, "approved", { o: ["a"] }), score: 820 }] })).toMatchObject({ ok: true, score: 820, mine: [{ id: 6, score: 820 }] });
    expect(askSent({ ok: false, error: "limit" })).toEqual({ ok: false, error: "limit" });
    expect(askSent({ ok: false, error: "busy" })).toEqual({ ok: false, error: "throttled" });
    expect(askSent({ ok: false, error: "origin" })).toEqual({ ok: false, error: "generic" });
    expect(askSent(null)).toEqual({ ok: false, error: "generic" });
  });
});

describe("the page as it changes", () => {
  it("takes a live answer in: each question's state, the page's, the results", () => {
    const f = fullOf();
    const next = live({ ver: 8, state: "ok", open: true, q: { "11": { open: false, reveal: true, started_at: "2026-11-13T10:05:00+03:00" } }, results: { "11": { n: 9 } } });
    const a = askLive(next);
    if (a.kind !== "full") throw new Error("not full");
    const { full, reload } = applyLive(f, a.live);
    expect(reload).toBe(false);
    expect(full.questions[0]).toMatchObject({ open: false, reveal: true, started_at: "2026-11-13T10:05:00+03:00" });
    expect(full.live?.ver).toBe(8);
    expect(full.live?.results["11"]).toEqual({ n: 9 });
    expect(f.questions[0].open).toBe(true); // the page before is left as it was
  });
  it("asks for the page again when staff put on a question it does not hold, or start a new round", () => {
    const f = fullOf();
    const more = askLive(live({ ver: 8, q: { "11": { open: true, reveal: false, started_at: null }, "12": { open: true, reveal: false, started_at: null } } }));
    const round = askLive(live({ ver: 8, round: 2 }));
    if (more.kind !== "full" || round.kind !== "full") throw new Error("not full");
    expect(applyLive(f, more.live).reload).toBe(true);
    expect(applyLive(f, round.live).reload).toBe(true);
  });
  it("asks for the page again when staff delete a question it holds, or edit one (its change stamp differs)", () => {
    const f = fullOf();
    const gone = askLive(live({ ver: 8, q: {} }));
    if (gone.kind !== "full") throw new Error("not full");
    expect(applyLive(f, gone.live).reload).toBe(true);
    const held = fullOf({ questions: [question({ rev: "a1" })] });
    const same = askLive(live({ ver: 8, q: { "11": { open: true, reveal: false, started_at: null, rev: "a1" } } }));
    const edited = askLive(live({ ver: 8, q: { "11": { open: true, reveal: false, started_at: null, rev: "b2" } } }));
    const bare = askLive(live({ ver: 8, q: { "11": { open: true, reveal: false, started_at: null } } })); // a database that sends no stamp yet
    if (same.kind !== "full" || edited.kind !== "full" || bare.kind !== "full") throw new Error("not full");
    expect(applyLive(held, same.live).reload).toBe(false);
    expect(applyLive(held, bare.live).reload).toBe(false);
    const a = applyLive(held, edited.live);
    expect(a.reload).toBe(true);
    expect(a.full.questions[0].rev).toBe("a1"); // the page's own stamp stays until the page is read again
  });
  it("drops a version older than the one it holds: versions only ever grow", () => {
    const f = fullOf();
    const old = askLive(live({ ver: 6, results: {} }));
    if (old.kind !== "full") throw new Error("not full");
    expect(applyLive(f, old.live)).toEqual({ full: f, reload: false, revealed: false });
  });
  it("closes by the clock: a poll with nothing new still says the page stopped taking answers", () => {
    const f = fullOf();
    expect(pageOpen(f)).toBe(true);
    expect(answerState(f.questions[0], f)).toBe("open");
    const shut = applySame(f, { state: "closed", open: false });
    expect(pageOpen(shut)).toBe(false);
    expect(answerState(shut.questions[0], shut)).toBe("none");
    expect(applySame(f, { state: "ok", open: true })).toBe(f); // nothing changed: the same page
    expect(applySame(f, { state: null, open: null })).toBe(f);
    const viaFull = askLive(live({ ver: 8, state: "closed", open: false }));
    if (viaFull.kind !== "full") throw new Error("not full");
    expect(pageOpen(applyLive(f, viaFull.live).full)).toBe(false);
  });
  it("puts the right thing where a question is answered", () => {
    const q = (over: Record<string, unknown> = {}) => fullOf({ questions: [question(over)] });
    const state = (f: AskFull) => answerState(f.questions[0], f);
    expect(state(q())).toBe("open");
    // signed out: one button to sign in; nothing at all once the question or the page takes no more answers
    expect(state(fullOf({ signed: false, can_answer: false }))).toBe("signin");
    expect(state(fullOf({ signed: false, can_answer: false, questions: [question({ open: false })] }))).toBe("none");
    expect(state(fullOf({ signed: false, can_answer: false, page: page({ open: false }) }))).toBe("none");
    // written answers: as many as the question takes a person; one staff did not approve leaves its place free
    const three = { "11": [mine(1), mine(2, "approved"), mine(3)] };
    expect(state(fullOf({ mine: three }))).toBe("full");
    expect(state(fullOf({ mine: { "11": [mine(1), mine(2, "rejected"), mine(3)] } }))).toBe("open");
    // every other kind: one answer, shown locked - or replaced where the question lets it be changed
    const choice = { kind: "choice", config: { options: OPTIONS } };
    const picked = { "11": [mine(4, "approved", { o: ["a"] })] };
    expect(state(q(choice))).toBe("open");
    expect(state(fullOf({ questions: [question(choice)], mine: picked }))).toBe("done");
    expect(state(fullOf({ questions: [question({ ...choice, config: { options: OPTIONS, change: true } })], mine: picked }))).toBe("change");
    expect(state(fullOf({ questions: [question({ ...choice, open: false })], mine: picked }))).toBe("shut");
    expect(state(fullOf({ questions: [question({ ...choice, open: false })] }))).toBe("none");
    // an info slide and the kinds these pages do not draw yet take no answer here
    for (const kind of ["info", "something-new"]) expect(state(q({ kind })), kind).toBe("none");
    // the five kinds of stage 2 take one answer each, like every kind that is not written
    for (const kind of ["pin", "grid", "form", "quiz", "quiz_text"]) expect(state(q({ kind })), kind).toBe("open");
  });
  it("shows a question's results by its rule: at once, after the viewer answered, or never", () => {
    const shown = (over: Record<string, unknown>, rest: Record<string, unknown> = {}, screen = false) => {
      const f = fullOf({ questions: [question(over)], ...rest });
      return resultsShown(f.questions[0], f, screen);
    };
    expect(shown({ results: "live" })).toBe(true);
    expect(shown({ results: "closed" })).toBe(true); // the database sends them only once it may
    expect(shown({ results: "staff" })).toBe(false);
    expect(shown({ results: "answered" })).toBe(false);
    expect(shown({ results: "answered" }, { mine: { "11": [mine(1)] } })).toBe(true); // a waiting answer is an answer
    expect(shown({ results: "answered" }, { mine: { "12": [mine(1)] } })).toBe(false); // another question's is not
    expect(shown({ results: "answered" }, { signed: false, can_answer: false })).toBe(false);
    // once nobody can answer any more there is nothing left to sway: a closed page still shows them
    expect(shown({ results: "answered", open: false })).toBe(true);
    expect(shown({ results: "answered" }, { page: page({ open: false }) })).toBe(true);
    // the big screen has no viewer
    expect(shown({ results: "answered" }, {}, true)).toBe(true);
    expect(shown({ results: "staff" }, {}, true)).toBe(false);
    for (const kind of ["info", "something-new"]) expect(shown({ kind }), kind).toBe(false);
    // a quiz question's chart waits for the reveal, on the page and on the big screen alike; a pin's does not
    for (const kind of ["quiz", "quiz_text"]) {
      expect(shown({ kind }), kind).toBe(false);
      expect(shown({ kind }, {}, true), kind).toBe(false);
      expect(shown({ kind, reveal: true }), kind).toBe(true);
      expect(shown({ kind, reveal: true, results: "staff" }), kind).toBe(false);
    }
    for (const kind of ["pin", "grid", "form"]) expect(shown({ kind }), kind).toBe(true);
  });
  it("reads what stage 2 added to a page: the viewer's reactions and quiz line, each answer's points, the database's time, the reaction counts", () => {
    const f = fullOf({
      questions: [question({ id: 21, kind: "quiz" })],
      mine: { "21": [{ ...mine(4, "approved", { o: ["a"] }), score: 820 }] },
      reacted: { "21": ["like", 7, "love"], x: "y" }, me: { score: 820, rank: 2, players: 9 },
      live: live({ q: { "21": { open: true, reveal: false, started_at: "2026-11-13T10:00:05+03:00" } }, reactions: { "21": { like: 3, love: 0, clap: "2", odd: null }, "9": "x" } }),
    });
    expect(f.mine["21"][0].score).toBe(820);
    expect(f.reacted).toEqual({ "21": ["like", "love"], x: [] });
    expect(f.me).toEqual({ score: 820, rank: 2, players: 9 });
    expect(f.live?.now).toBe("2026-11-13T10:00:00+03:00");
    expect(f.live?.reactions).toEqual({ "21": { like: 3, clap: 2 }, "9": {} });
    // nothing of it on a page that has none: a page at its own pace reads as it always did
    const plain = fullOf();
    expect(plain.reacted).toEqual({});
    expect(plain.me).toBeNull();
    expect(plain.live?.reactions).toEqual({});
    for (const me of [null, {}, { score: "x", rank: 1, players: 2 }, { score: 5, rank: 0, players: 2 }, { score: 5, rank: 3, players: 2 }, [1, 2, 3]]) expect(fullOf({ me }).me, JSON.stringify(me)).toBeNull();
    expect(isQuiz("quiz") && isQuiz("quiz_text")).toBe(true);
    expect(isQuiz("choice")).toBe(false);
  });
  it("reads the page again when staff reveal a quiz question - the viewer's own score is the page's to read - or a question whose results are staff's", () => {
    const quizzed = fullOf({ questions: [question({ id: 21, kind: "quiz" })], live: live({ q: { "21": { open: true, reveal: false, started_at: null } } }) });
    const revealed = live({ ver: 8, q: { "21": { open: false, reveal: true, started_at: null } } });
    expect(applyLive(quizzed, liveOfTest(revealed)).reload).toBe(true);
    expect(applyLive(quizzed, liveOfTest(revealed)).full.questions[0]).toMatchObject({ open: false, reveal: true });
    // already revealed: nothing to read again
    const after = applyLive(quizzed, liveOfTest(revealed)).full;
    expect(applyLive(after, liveOfTest(live({ ver: 9, q: { "21": { open: false, reveal: true, started_at: null } } }))).reload).toBe(false);
    expect(applyLive(quizzed, liveOfTest(revealed)).revealed).toBe(true);
    // a multiple choice question revealed carries its right answer in its results: no second read
    const choice = fullOf({ questions: [question({ id: 21, kind: "choice" })], live: live({ q: { "21": { open: true, reveal: false, started_at: null } } }) });
    const withResult = live({ ver: 8, q: { "21": { open: false, reveal: true, started_at: null } }, results: { "21": { n: 4, correct: ["a"] } } });
    expect(applyLive(choice, liveOfTest(withResult)).reload).toBe(false);
    // ... but with its results kept for staff no poll carries it: the page (and its right answer) is read again
    expect(applyLive(choice, liveOfTest(revealed))).toMatchObject({ reload: true, revealed: true });
    // a new question is a reload, not a reveal
    const more = live({ ver: 8, q: { "21": { open: true, reveal: false, started_at: null }, "22": { open: true, reveal: false, started_at: null } } });
    expect(applyLive(choice, liveOfTest(more))).toMatchObject({ reload: true, revealed: false });
  });
  it("keeps the viewer's own answers and upvotes up to date between reads", () => {
    const f = fullOf({ mine: { "11": [mine(1), mine(2, "approved")] } });
    expect(hasPending(f)).toBe(true);
    const sent = withMine(f, 11, [{ id: 3, value: { t: "BBQ" }, body: "BBQ", status: "approved", answered: false, votes: 0, created_at: "", score: null }]);
    expect(sent.mine["11"].map((m) => m.id)).toEqual([3]);
    expect(hasPending(sent)).toBe(false);
    expect(withoutMine(f, 11, 1).mine["11"].map((m) => m.id)).toEqual([2]);
    expect(withoutMine(f, 11, 99)).toBe(f);
    const qa = fullOf({ questions: [question({ kind: "qa" })], live: live({ results: { "11": { n: 2, items: [{ id: 20, t: "Parking?", v: 5, a: false }, { id: 21, t: "Food?", v: 1, a: false }] } } }) });
    const up = withVote(qa, 11, 21, true, 2);
    expect(up.voted).toEqual([21]);
    expect(itemsResult("qa", up.live?.results["11"]).items.find((x) => x.id === 21)?.v).toBe(2);
    const guess = withVote(qa, 11, 21, true, null); // no count came back: one more than it had
    expect(itemsResult("qa", guess.live?.results["11"]).items.find((x) => x.id === 21)?.v).toBe(2);
    const down = withVote(up, 11, 21, false, null);
    expect(down.voted).toEqual([]);
    expect(itemsResult("qa", down.live?.results["11"]).items.find((x) => x.id === 21)?.v).toBe(1);
    expect(qa.voted).toEqual([]);
    // an answer the database sent among the newest only: its count moves there too
    const open = fullOf({ live: live({ results: { "11": { n: 2, items: [{ id: 20, t: "Kites", v: 5, a: false }], recent: [{ id: 22, t: "BBQ", v: 0, a: false }, { id: 20, t: "Kites", v: 5, a: false }] } } }) });
    const r = streamResult(withVote(open, 11, 22, true, 1).live?.results["11"]);
    expect(r.items.map((x) => [x.id, x.v])).toEqual([[22, 1], [20, 5]]);
  });
});

describe("when to ask again", () => {
  it("polls a page every 10 seconds and the big screen every 4", () => {
    expect(POLL_MS).toEqual({ page: 10_000, screen: 4_000 });
    expect(pollDelay("page", 0)).toBe(10_000);
    expect(pollDelay("screen", 0)).toBe(4_000);
  });
  it("polls both every 2 seconds on a page staff pace - and backs off there too, to the same ceilings", () => {
    expect(POLL_LIVE_MS).toBe(2_000);
    expect(pollDelay("page", 0, true)).toBe(2_000);
    expect(pollDelay("screen", 0, true)).toBe(2_000);
    expect([1, 2, 5, 9].map((n) => pollDelay("page", n, true))).toEqual([4_000, 8_000, 64_000, 120_000]);
    expect([1, 5, 9].map((n) => pollDelay("screen", n, true))).toEqual([4_000, 60_000, 60_000]);
    // a page at its own pace asks exactly as before
    expect(pollDelay("page", 0, false)).toBe(10_000);
  });
  it("backs off after each failed try in a row, up to two minutes on a page and one on the screen", () => {
    expect([1, 2, 3, 4, 9].map((n) => pollDelay("page", n))).toEqual([20_000, 40_000, 80_000, 120_000, 120_000]);
    expect([1, 2, 3, 4, 9].map((n) => pollDelay("screen", n))).toEqual([8_000, 16_000, 32_000, 60_000, 60_000]);
    expect(pollDelay("page", -3)).toBe(10_000);
    expect(pollDelay("page", Number.NaN)).toBe(10_000);
  });
  it("reads the page itself again at most once every 30 seconds", () => {
    expect(REREAD_MS).toBe(30_000);
    expect(rereadDue(0, 1_000_000)).toBe(true);
    expect(rereadDue(1_000_000, 1_000_000 + 29_999)).toBe(false);
    expect(rereadDue(1_000_000, 1_000_000 + 30_000)).toBe(true);
  });
});

describe("results, shaped for their charts", () => {
  it("a word cloud: the words with how many sent each", () => {
    expect(cloudResult({ n: 3, people: 2, words: [{ w: " Kites ", n: 2 }, { w: "BBQ", n: 1 }, { w: "", n: 4 }, { w: "x", n: 0 }, null] })).toEqual({ n: 3, people: 2, words: [{ w: "Kites", n: 2 }, { w: "BBQ", n: 1 }] });
    expect(cloudResult(null)).toEqual({ n: 0, people: 0, words: [] });
    expect(cloudResult({ n: 5, words: [{ w: "Kites", n: 2 }, { w: "BBQ", n: 1 }, { w: "Kites ", n: 2 }] }).words).toEqual([{ w: "Kites", n: 4 }, { w: "BBQ", n: 1 }]); // each word once
    expect(cloudResult({ words: [{ w: "a", n: 2 }, { w: "b", n: 3 }] }).n).toBe(5);
    expect(cloudResult({ words: Array.from({ length: 400 }, (_, i) => ({ w: `w${i}`, n: 1 })) }).words).toHaveLength(150);
  });
  it("open answers as sent; Q&A unanswered first, the most upvoted first among them", () => {
    const raw = { n: 4, items: [{ id: 1, t: "Parking?", v: 5, a: false }, { id: 2, t: "Food?", v: 8, a: true }, { id: 3, t: "Prayer room?", v: 7, a: false }, { id: 4, t: "End time?", v: 7, a: false }, { id: "x", t: "no id" }, { id: 5, t: " " }] };
    expect(itemsResult("qa", raw).items.map((x) => x.id)).toEqual([3, 4, 1, 2]);
    expect(itemsResult("open", raw).items.map((x) => x.id)).toEqual([1, 2, 3, 4]);
    expect(itemsResult("qa", raw).n).toBe(4);
    expect(itemsResult("open", {})).toEqual({ n: 0, items: [] });
  });
  it("the stream: the most voted and the newest the database sends, each once, the newest first", () => {
    const voted = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, t: `old ${i + 1}`, v: 1, a: false }));
    const raw = { n: 141, items: voted, recent: [{ id: 141, t: "Brand new", v: 0, a: false }, { id: 100, t: "old 100", v: 1, a: false }, { id: "x", t: "no id" }] };
    const r = streamResult(raw);
    expect(r.n).toBe(141);
    expect(r.items).toHaveLength(101); // 100 is in both lists: once
    expect(r.items[0]).toEqual({ id: 141, t: "Brand new", v: 0, a: false });
    expect(r.items.map((x) => x.id)).toEqual([...r.items.map((x) => x.id)].sort((a, b) => b - a));
    // an older answer from the database without `recent`: the items alone, the newest first
    expect(streamResult({ n: 2, items: [{ id: 1, t: "a", v: 5, a: false }, { id: 2, t: "b", v: 0, a: false }] }).items.map((x) => x.id)).toEqual([2, 1]);
    expect(streamResult(null)).toEqual({ n: 0, items: [] });
  });
  it("multiple choice: every option in staff's order, with its count and its share of the people who answered", () => {
    const c = { options: OPTIONS };
    const { n, rows } = choiceRows(c, { n: 10, counts: { a: 4, c: 1, zz: 9 }, correct: ["a"] }, "en");
    expect(n).toBe(10);
    expect(rows).toEqual([
      { id: "a", label: "Pony rides", n: 4, share: 0.4, correct: true },
      { id: "b", label: "Kites", n: 0, share: 0, correct: false },
      { id: "c", label: "Bonfire", n: 1, share: 0.1, correct: false },
    ]);
    expect(choiceRows(c, { n: 10, counts: { a: 4 } }, "ar").rows[0].label).toBe("ركوب المهر");
    expect(choiceRows(c, { n: 10, counts: { a: 4 } }, "ar").rows[2].label).toBe("Bonfire");
    expect(choiceRows(c, {}, "en")).toMatchObject({ n: 0, rows: [{ share: 0 }, { share: 0 }, { share: 0 }] });
    expect(choiceRows(c, { n: 1, counts: { a: 3 } }, "en").rows[0].share).toBe(1); // never more than everyone
  });
  it("scales: each statement's average, where it falls on the track, and how many gave each mark", () => {
    const c = { options: OPTIONS.slice(0, 2), min: 1, max: 5 };
    const r = scaleRows(c, { n: 6, avg: { a: 4, b: 9 }, dist: { a: [0, 1, 0, 2, 3], b: [1] } }, "en");
    expect(r).toMatchObject({ n: 6, min: 1, max: 5 });
    expect(r.rows[0]).toEqual({ id: "a", label: "Pony rides", avg: 4, at: 0.75, dist: [0, 1, 0, 2, 3], most: 3 });
    expect(r.rows[1]).toMatchObject({ avg: 5, at: 1, dist: [1, 0, 0, 0, 0] }); // an average is held inside the scale
    expect(scaleRows(c, {}, "en").rows[0]).toMatchObject({ avg: null, at: 0, dist: [0, 0, 0, 0, 0], most: 0 });
  });
  it("ranking by score, the best first; points in the order staff wrote them, each with its average", () => {
    const c = { options: OPTIONS, total: 100 };
    expect(rankRows(c, { n: 4, score: { a: 5, b: 9, c: 9 }, pos: { a: 2.5, b: 1.9, c: 1.6 } }, "en").rows.map((r) => [r.id, r.share])).toEqual([["c", 1], ["b", 1], ["a", 5 / 9]]);
    expect(rankRows(c, {}, "en").rows.map((r) => r.id)).toEqual(["a", "b", "c"]);
    const p = pointRows(c, { n: 3, sum: { a: 60, b: 150, c: 90 }, avg: { a: 20, b: 50, c: 30 } }, "en");
    expect(p.rows.map((r) => [r.id, r.avg, r.share])).toEqual([["a", 20, 0.2], ["b", 50, 0.5], ["c", 30, 0.3]]);
    expect(p).toMatchObject({ n: 3, total: 100 });
  });
  it("a number: its average and the bins of its histogram", () => {
    const r = numberResult({ n: 5, avg: 2.6, min: 0, max: 8, bins: [{ lo: 0, hi: 5, n: 4 }, { lo: 5, hi: 10, n: 1 }, { lo: "x", hi: 1, n: 1 }], correct: 3 });
    expect(r).toEqual({ n: 5, avg: 2.6, min: 0, max: 8, bins: [{ lo: 0, hi: 5, n: 4 }, { lo: 5, hi: 10, n: 1 }], most: 4, correct: 3 });
    expect(numberResult(null)).toEqual({ n: 0, avg: null, min: null, max: null, bins: [], most: 0, correct: null });
  });
});

describe("the big screen", () => {
  const qs = [question({ id: 11 }), question({ id: 12 }), question({ id: 13 })].map((q) => askView(payload({ questions: [q] })).full!.questions[0]) as AskQuestion[];
  it("shows the question its operator moved to, else the one staff put on, else the one the address names, else the first", () => {
    const at = (o: Partial<Parameters<typeof screenAt>[1]>) => screenAt(qs, { picked: null, pace: "self", current: null, asked: null, ...o });
    expect(at({})).toBe(0);
    expect(at({ asked: "12" })).toBe(1);
    expect(at({ asked: "99" })).toBe(0);
    expect(at({ asked: "12; drop" })).toBe(0);
    expect(at({ pace: "live", current: 13, asked: "12" })).toBe(2);
    expect(at({ pace: "self", current: 13, asked: "12" })).toBe(1); // a page people pace themselves has no question "on"
    expect(at({ picked: 11, pace: "live", current: 13 })).toBe(0);
    expect(at({ picked: 99, asked: "13" })).toBe(2);
    expect(screenAt([], { picked: null, pace: "self", current: null, asked: null })).toBe(-1);
  });
  it("moves one question on or back, stopping at the ends", () => {
    expect(screenStep(3, 0, 1)).toBe(1);
    expect(screenStep(3, 2, 1)).toBe(2);
    expect(screenStep(3, 0, -1)).toBe(0);
    expect(screenStep(0, 0, 1)).toBe(-1);
  });
  it("counts the answers of the question on screen, whatever its kind", () => {
    expect(resultCount({ n: 12, counts: {} })).toBe(12);
    expect(resultCount({ n: "many" })).toBe(0);
    expect(resultCount({ n: -3 })).toBe(0);
    expect(resultCount(null)).toBe(0);
    expect(resultCount([])).toBe(0);
  });
  it("knows its own address in every language - the one page that never puts up the account's pop-ups", () => {
    for (const path of ["/ask/farm-ideas/screen", "/ar/ask/farm-ideas/screen", "/ask/farm-ideas/screen/", "ask/x1y/screen"]) expect(isAskScreen(path), path).toBe(true);
    for (const path of ["/ask", "/ask/farm-ideas", "/ar/ask/farm-ideas", "/ask/screen", "/ask/a/b/screen", "/task/abc/screen", "/ask/farm-ideas/screens", "", null, undefined]) expect(isAskScreen(path), String(path)).toBe(false);
  });
});

describe("a page drawn in steps", () => {
  it("stays on the reader's question while it is there, else at the same place, never past the ends", () => {
    expect(stepAt([11, 12, 13], { id: null, index: 0 })).toBe(0);
    expect(stepAt([11, 12, 13], { id: 13, index: 0 })).toBe(2);
    expect(stepAt([11, 13], { id: 12, index: 1 })).toBe(1); // their question was taken off: the one now in its place
    expect(stepAt([11], { id: 12, index: 5 })).toBe(0);
    expect(stepAt([11, 12], { id: null, index: -4 })).toBe(0);
    expect(stepAt([11, 12], { id: null, index: Number.NaN })).toBe(0);
    expect(stepAt([10, 11, 12, 13], { id: 12, index: 0 })).toBe(2); // a question added before it: still on theirs
    expect(stepAt([], { id: 1, index: 0 })).toBe(-1);
  });
});

describe("coming back from creating an account", () => {
  it("lands on the Ask address the visitor left, and on nothing else", () => {
    expect(askBack("/ask")).toBe("/ask");
    expect(askBack("%2Fask%2Ffarm-ideas")).toBe("/ask/farm-ideas");
    expect(askBack("/ask/farm-ideas")).toBe("/ask/farm-ideas");
    for (const bad of [null, undefined, "", "/account", "/ask/", "/ask/Farm", "/ask/farm-ideas/screen", "/ask/farm-ideas?k=1", "//evil.example/ask", "https://evil.example/ask", "/ask/../account", "/asking", "%E0%A4%A", "/ask/ab"]) {
      expect(askBack(bad), String(bad)).toBeNull();
    }
  });
});
