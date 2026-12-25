// Surveys (the user, 2026-12-07: "create a new survey section in the staff website to ask customers and all accounts to
// fill them ... featured the same way the new collection is featured and show a skippable pop up the first time it
// shows"; rentals migration 20261208100000_surveys). micromobility.sa shows the booking app's featured survey as it
// does: a card pinned on Home under the collection's, a centred pop-up once per person and survey, and the page at
// /survey (the featured one) and /survey/<id> (any open one), where a signed-in account answers. It reads and writes
// through the booking app's own functions - survey_public, customer_survey_mine, customer_survey, customer_survey_mark
// and customer_survey_save - behind app/api/account/survey, so the account's token never reaches the browser.
// The plain logic lives here, apart from the page, so it can be tested: reading the answers, which questions show
// (show_if), what an answer must be, the estimate, the card's state, the pop-up's once, what the route accepts.
// A survey's own words (title, questions, options) are staff's, in English and Arabic: an Arabic page reads the Arabic
// (the English when it is empty), every other language the English. The server checks every answer again.

export const SURVEY_PATH = "/survey";
/** /survey for the featured survey, /survey/<id> for one by its link. */
export const surveyPath = (id?: number | null) => (id == null ? SURVEY_PATH : `${SURVEY_PATH}/${id}`);

export const TYPES = ["single", "multi", "dropdown", "yesno", "scale", "nps", "stars", "text", "long", "number", "rank", "note"] as const;
export type QType = (typeof TYPES)[number];
export const ACCENTS = ["green", "black", "orange", "blue", "red", "purple"] as const;
export type Accent = (typeof ACCENTS)[number];
/** The accent on the site's light pages (the booking app's list; none = the site's green). */
export const ACCENT_HEX: Record<Accent, string> = { green: "#077a4b", black: "#1a1919", orange: "#b9480a", blue: "#1d4fd8", red: "#b3261e", purple: "#6d32d9" };
export const accentStyle = (a: Accent | null) => (a ? ({ "--sv-ac": ACCENT_HEX[a] } as Record<string, string>) : undefined);

export type LangText = { en: string; ar: string };
export type Option = { id: string; label: LangText };
export type ShowIf = { q: string; any?: string[]; gte?: number; lte?: number };
export type Question = {
  /** "" on a note without one (a note takes no answer). */
  id: string; type: QType; label: LangText; help: LangText; required: boolean;
  options: Option[]; other: boolean; pnts: boolean; shuffle: boolean;
  /** multi, rank: most picks (0 = no limit). scale: its last point. number: its upper bound, or null. */
  max: number | null; min: number | null;
  lo: LangText; hi: LangText; labels: LangText[]; maxlen: number;
  showIf: ShowIf | null;
};
export type Answer = string | number | string[];
export type Answers = Record<string, Answer>;
export type Progress = "count" | "bar" | "off";
export type Settings = { layout: "steps" | "page"; progress: Progress; back: boolean; estMin: number; anonymous: boolean; allowEdit: boolean; autosave: boolean };
export type Survey = { id: number; title: LangText; intro: LangText; thanks: LangText; questions: Question[]; settings: Settings };
export type State = "new" | "partial" | "done";
export type Version = "member" | "other";

/** survey_public's answer: the featured live survey (no questions), or a closed one's result note. */
export type SurveyPublic = {
  id: number; closed: boolean; title: LangText;
  card: { kick: LangText; title: LangText; meta: LangText };
  pop: { title: LangText; text: LangText };
  outcome: LangText;
  estMin: number | null; estMember: number; estOther: number; nMember: number; nOther: number;
  audience: "all" | "members" | "others"; split: boolean;
  popup: boolean; popAgainDays: number; popWhen: "home" | "after_booking";
  signedOut: boolean; cardAfter: boolean; accent: Accent | null;
};
/** customer_survey_mine's answer for the same survey. */
export type SurveyMine = { id: number; state: State; eligible: boolean; version: Version; allowEdit: boolean; closed: boolean; popN: number; popAt: number };

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const lang = (v: unknown): LangText => { const o = obj(v); return { en: str(o?.en), ar: str(o?.ar) }; };
const int = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
const idOf = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,15}$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const isAccent = (v: unknown): v is Accent => (ACCENTS as readonly unknown[]).includes(v);
const isType = (v: unknown): v is QType => (TYPES as readonly unknown[]).includes(v);

/** A text staff wrote, in the page's language: the Arabic on an Arabic page when it is written, else the English, else
 *  `own` (the page's own words). */
export function tx(t: LangText | null | undefined, locale: string, own = ""): string {
  if (!t) return own;
  return (locale === "ar" && t.ar) || t.en || own;
}

/** The address segment after /survey: null for none (the featured survey), a survey's id, or false for anything else. */
export function surveyIdOf(parts: string[] | undefined): number | null | false {
  if (!parts || !parts.length) return null;
  if (parts.length > 1) return false;
  return idOf(parts[0]) ?? false;
}

// ── reading the database's answers ──────────────────────────────────────────────────────────────────────────────────────

/** survey_public; null for none (or anything else). */
export function readPublic(v: unknown): SurveyPublic | null {
  const o = obj(v), id = idOf(o?.id);
  if (!o || id == null) return null;
  const card = obj(o.card), pop = obj(o.pop);
  const aud = o.audience === "members" || o.audience === "others" ? o.audience : "all";
  return {
    id, closed: o.closed === true, title: lang(o.title),
    card: { kick: lang(card?.kick), title: lang(card?.title), meta: lang(card?.meta) },
    pop: { title: lang(pop?.title), text: lang(pop?.text) },
    outcome: lang(o.outcome),
    estMin: (int(o.est_min) ?? 0) > 0 ? int(o.est_min) : null,
    estMember: Math.max(0, int(o.est_member) ?? 0), estOther: Math.max(0, int(o.est_other) ?? 0),
    nMember: Math.max(0, int(o.n_member) ?? 0), nOther: Math.max(0, int(o.n_other) ?? 0),
    audience: aud, split: o.split !== false,
    popup: o.popup !== false, popAgainDays: Math.max(0, Math.min(999, int(o.pop_again_days) ?? 0)),
    popWhen: o.pop_when === "after_booking" ? "after_booking" : "home",
    signedOut: o.signed_out !== false, cardAfter: o.card_after === true, accent: isAccent(o.accent) ? o.accent : null,
  };
}

/** customer_survey_mine; null when there is no survey, the session ended, or anything else. */
export function readMine(v: unknown): SurveyMine | null {
  const o = obj(v), id = idOf(o?.id);
  if (!o || o.ok !== true || id == null) return null;
  const at = typeof o.pop_at === "string" ? Date.parse(o.pop_at) : NaN;
  return {
    id, state: o.state === "done" ? "done" : o.state === "partial" ? "partial" : "new", eligible: o.eligible === true,
    version: o.version === "member" ? "member" : "other", allowEdit: o.allow_edit === true, closed: o.closed === true,
    popN: Math.max(0, int(o.pop_n) ?? 0), popAt: Number.isFinite(at) ? at : 0,
  };
}

function readQuestion(v: unknown): Question | null {
  const o = obj(v);
  if (!o || !isType(o.type)) return null;
  const id = typeof o.id === "string" && o.id && !o.id.includes(":") ? o.id : "";
  if (!id && o.type !== "note") return null;
  // the ids "other" and "pnts" are the database's own: an option carrying one is not an option
  const options = (Array.isArray(o.options) ? o.options : []).flatMap((x) => {
    const p = obj(x);
    return p && typeof p.id === "string" && p.id && p.id !== "other" && p.id !== "pnts" ? [{ id: p.id, label: lang(p.label) }] : [];
  });
  const si = obj(o.show_if);
  const showIf: ShowIf | null = si && typeof si.q === "string" && si.q
    ? { q: si.q, ...(Array.isArray(si.any) ? { any: si.any.filter((x): x is string => typeof x === "string") } : {}),
        ...(typeof si.gte === "number" ? { gte: si.gte } : {}), ...(typeof si.lte === "number" ? { lte: si.lte } : {}) }
    : null;
  const t = o.type;
  return {
    id, type: t, label: lang(o.label), help: lang(o.help), required: o.required === true,
    options, other: o.other === true && (t === "single" || t === "dropdown" || t === "multi"),
    pnts: o.pnts === true && (t === "single" || t === "dropdown" || t === "yesno" || t === "multi"),
    shuffle: o.shuffle === true,
    max: typeof o.max === "number" && Number.isFinite(o.max) ? o.max : null,
    min: typeof o.min === "number" && Number.isFinite(o.min) ? o.min : null,
    lo: lang(o.lo), hi: lang(o.hi), labels: (Array.isArray(o.labels) ? o.labels : []).map(lang),
    maxlen: t === "long" ? clamp(int(o.maxlen) || 2000, 1, 2000) : clamp(int(o.maxlen) || 200, 1, 200),
    showIf,
  };
}
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function readAnswers(v: unknown): Answers {
  const o = obj(v), out: Answers = {};
  for (const [k, a] of Object.entries(o ?? {})) {
    if (typeof a === "string" || (typeof a === "number" && Number.isFinite(a))) out[k] = a;
    else if (Array.isArray(a) && a.every((x) => typeof x === "string")) out[k] = a as string[];
  }
  return out;
}

export type Refusal = "signin" | "none" | "closed" | "audience";
export type SurveyRead =
  | { ok: true; survey: Survey; version: Version; state: State; answers: Answers }
  | { ok: false; error: Refusal; title: LangText; outcome: LangText };

/** customer_survey's answer: the survey in the account's version with its kept answers, or its refusal; null for
 *  anything else (no answer, a database without the function). */
export function readSurvey(v: unknown): SurveyRead | null {
  const o = obj(v);
  if (!o) return null;
  if (o.ok !== true) {
    const e = o.error;
    if (e !== "signin" && e !== "none" && e !== "closed" && e !== "audience") return null;
    return { ok: false, error: e, title: lang(o.title), outcome: lang(o.outcome) };
  }
  const s = obj(o.survey), id = idOf(s?.id);
  if (!s || id == null) return null;
  const st = obj(s.settings) ?? {};
  const questions = (Array.isArray(s.questions) ? s.questions : []).flatMap((q) => { const r = readQuestion(q); return r ? [r] : []; });
  return {
    ok: true,
    survey: {
      id, title: lang(s.title), intro: lang(s.intro), thanks: lang(s.thanks), questions,
      settings: {
        layout: st.layout === "page" ? "page" : "steps",
        progress: st.progress === "bar" ? "bar" : st.progress === "off" || st.progress === false ? "off" : "count",
        back: st.back !== false, estMin: Math.max(1, int(st.est_min) ?? estimate(questions)),
        anonymous: st.anonymous === true,
        // can_edit false (2026-12-25, rentals 20261225200200): this account cannot change these answers, sent from an
        // account merged into it, though the survey lets answers be changed; an answer without the key reads as before
        allowEdit: st.allow_edit === true && o.can_edit !== false, autosave: st.autosave !== false,
      },
    },
    version: o.version === "member" ? "member" : "other",
    state: o.state === "done" ? "done" : o.state === "partial" ? "partial" : "new",
    answers: readAnswers(o.answers),
  };
}

// ── the questions ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Whether a question takes an answer (a note does not). */
export const asks = (q: Question) => q.type !== "note" && !!q.id;
/** Whether a value is an answer: not empty, not an empty list. */
export const isAnswer = (v: Answer | undefined | null): v is Answer => !(v == null || v === "" || (Array.isArray(v) && !v.length));
export const answered = (q: Question, a: Answers) => isAnswer(a[q.id]);

/** About how long the questions take, in minutes: a minute per four tapped answers and one per written answer, at
 *  least one (the database's and the booking app's formula). */
export function estimate(questions: Question[]): number {
  let taps = 0, written = 0;
  for (const q of questions) {
    if (!asks(q)) continue;
    if (q.type === "text" || q.type === "long") written++; else taps++;
  }
  return Math.max(1, Math.ceil(taps / 4 + written));
}

/** show_if, as the database reads it: every condition written must hold, and the question it names unanswered hides
 *  this one. `any` matches a single answer or any of several picks. */
export function shown(q: Question, a: Answers): boolean {
  const si = q.showIf;
  if (!si) return true;
  const v = a[si.q];
  if (!isAnswer(v)) return false;
  if (si.any) {
    if (typeof v === "string") { if (!si.any.includes(v)) return false; }
    else if (Array.isArray(v)) { if (!v.some((x) => si.any!.includes(x))) return false; }
    else return false;
  }
  if (si.gte != null && !(typeof v === "number" && v >= si.gte)) return false;
  if (si.lte != null && !(typeof v === "number" && v <= si.lte)) return false;
  return true;
}

/** The questions on show for these answers, in order, and the answers without those of hidden questions: a hidden
 *  question loses its answer, so one that hung on it hides too (as the database does on every save). */
export function visible(questions: Question[], answers: Answers): { list: Question[]; answers: Answers } {
  const a = { ...answers }, list: Question[] = [];
  for (const q of questions) {
    if (shown(q, a)) list.push(q);
    else if (q.id) { delete a[q.id]; delete a[`${q.id}:o`]; }
  }
  return { list, answers: a };
}

/** The answer sheet as it is sent: only what is answered, of questions on show. */
export function sheet(questions: Question[], answers: Answers): Answers {
  const a = visible(questions, answers).answers, out: Answers = {};
  for (const [k, v] of Object.entries(a)) if (isAnswer(v)) out[k] = v;
  return out;
}

/** A scale's first and last point: nps 0 to 10, stars 1 to 5, a scale its own within 0 to 10 (1 to 5 when unset). */
export function rangeOf(q: Question): [number, number] {
  if (q.type === "nps") return [0, 10];
  if (q.type === "stars") return [1, 5];
  const c = (v: number | null, d: number) => (v == null ? d : clamp(Math.round(v), 0, 10));
  const lo = c(q.min, 1), hi = c(q.max, 5);
  return hi > lo ? [lo, hi] : [1, 5];
}

/** The most picks of a multi or a rank question (0 = no limit). */
export function maxPicks(q: Question): number {
  const n = Number(q.max);
  return (q.type === "multi" || q.type === "rank") && n > 0 && n < 100 ? Math.floor(n) : 0;
}

/** The options in the order this person sees them: a shuffled list is the same for the same person every time (drawn
 *  from the account and the question, as the booking app draws it); under three options, or without `shuffle`, as
 *  written. Other and Prefer not to say are not options: the page puts them last. */
export function optionsFor(q: Question, who: string): Option[] {
  const o = q.options;
  if (!q.shuffle || o.length < 3) return o;
  let h = 2166136261;
  const seed = `${who}|${q.id}`;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = o.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** The survey with every shuffled list already in this account's order, so the page never needs the account's id. */
export const shuffled = (s: Survey, who: string): Survey =>
  ({ ...s, questions: s.questions.map((q) => (q.shuffle ? { ...q, options: optionsFor(q, who), shuffle: false } : q)) });

export type Fault = { e: "required" } | { e: "invalid" } | { e: "range"; lo: number; hi: number } | { e: "max"; n: number };

/** One question's answer checked as the database will: null when fine. `need`: an empty required answer is a fault
 *  (on Next and on Send; never while typing). */
export function check(q: Question, a: Answers, need: boolean): Fault | null {
  if (!asks(q)) return null;
  const v = a[q.id];
  if (!isAnswer(v)) return need && q.required ? { e: "required" } : null;
  const ids = new Set(q.options.map((o) => o.id));
  switch (q.type) {
    case "single": case "dropdown":
      return typeof v === "string" && (ids.has(v) || (v === "other" && q.other) || (v === "pnts" && q.pnts)) ? null : { e: "invalid" };
    case "yesno":
      return v === "yes" || v === "no" || (v === "pnts" && q.pnts) ? null : { e: "invalid" };
    case "multi": {
      if (!Array.isArray(v) || new Set(v).size !== v.length) return { e: "invalid" };
      if (v.includes("pnts")) return q.pnts && v.length === 1 ? null : { e: "invalid" };
      if (!v.every((x) => ids.has(x) || (x === "other" && q.other))) return { e: "invalid" };
      const mx = maxPicks(q);
      return mx && v.length > mx ? { e: "max", n: mx } : null;
    }
    case "rank": {
      if (!Array.isArray(v) || new Set(v).size !== v.length || !v.every((x) => ids.has(x))) return { e: "invalid" };
      const mx = maxPicks(q);
      return mx && v.length > mx ? { e: "max", n: mx } : null;
    }
    case "scale": case "nps": case "stars": {
      const [lo, hi] = rangeOf(q);
      return typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? null : { e: "invalid" };
    }
    case "number": {
      if (typeof v !== "number" || !Number.isFinite(v)) return { e: "invalid" };
      if ((q.min != null && v < q.min) || (q.max != null && v > q.max)) return q.min != null && q.max != null ? { e: "range", lo: q.min, hi: q.max } : { e: "invalid" };
      return null;
    }
    case "text": case "long":
      return typeof v === "string" && v.length <= q.maxlen ? null : { e: "invalid" };
    default:
      return null;
  }
}

/** Where a kept answer sheet picks up: the first question on show without an answer (the last one when all have one). */
export function firstOpen(list: Question[], a: Answers): number {
  const i = list.findIndex((q) => asks(q) && !answered(q, a));
  return i < 0 ? Math.max(0, list.length - 1) : i;
}

/** "2 of 6": where the screen stands among the questions that take an answer (a note counts as the one before it). */
export function progressOf(list: Question[], step: number): { at: number; of: number } | null {
  const A = list.filter(asks), q = list[step];
  if (!A.length) return null;
  const at = Math.max(1, q && asks(q) ? A.indexOf(q) + 1 : A.filter((x) => list.indexOf(x) < step).length);
  return { at, of: A.length };
}

// ── Home: the card and the pop-up ───────────────────────────────────────────────────────────────────────────────────────

export type CardState = "new" | "partial" | "done" | "note";

/** What Home's card shows, or null for no card (the booking app's _svyShow). Signed out: nothing, no card and no
 *  pop-up before sign-in (the user, 2026-12-22: "hide the survey from the sign in page"). Signed in: nothing outside the audience or before the account's own answer is
 *  read; nothing once answered unless the survey keeps its card as a thank-you; a closed survey its result note. */
export function cardState(pub: SurveyPublic | null, mine: SurveyMine | null, signedIn: boolean): CardState | null {
  if (!pub) return null;
  if (!signedIn) return null;
  if (!mine || mine.id !== pub.id || !mine.eligible) return null;
  if (pub.closed) return "note";
  if (mine.state === "done") return pub.cardAfter ? "done" : null;
  return mine.state === "partial" ? "partial" : "new";
}

/** How many questions and about how many minutes, for the card and the pop-up: the member's version for a member of a
 *  split survey, else everyone else's; staff's own estimate when they set one. */
export function lengthOf(pub: SurveyPublic, mine: SurveyMine | null): { n: number; min: number } {
  const mem = !!mine && mine.version === "member" && pub.split;
  return { n: mem ? pub.nMember : pub.nOther, min: Math.max(1, pub.estMin ?? (mem ? pub.estMember : pub.estOther)) };
}

/** This browser's mark of the pop-up, per survey and per person: the account's key after sign-in (badge-cheer
 *  storeKey), the device before. Its value is {n, at}: how many times it was shown and when last. */
export const popKey = (survey: number, who: string | null) => `mm_survey_pop:${survey}:${who ?? "device"}`;
export type PopMark = { n: number; at: number };

/** The stored mark read back; nothing for anything else. */
export function readPopMark(raw: string | null): PopMark {
  try {
    const o = obj(JSON.parse(raw || "null"));
    return { n: Math.max(0, int(o?.n) ?? 0), at: Math.max(0, Number(o?.at) || 0) };
  } catch { return { n: 0, at: 0 }; }
}

/** The pop-up shows when it never has, or once more `againDays` after the first time when the survey says so (twice
 *  in all). The browser's mark and the account's own (another device) count together. */
export function popDue(local: PopMark, mine: Pick<SurveyMine, "popN" | "popAt"> | null, againDays: number, now: number): boolean {
  const n = Math.max(local.n, mine?.popN ?? 0), at = Math.max(local.at, mine?.popAt ?? 0);
  return !n || (n < 2 && againDays > 0 && now - at >= againDays * 864e5);
}

/** What Home is given to draw the card and the pop-up: only what they show, nothing else of the survey. */
export type SurveyHomeData = {
  id: number; state: CardState; signedIn: boolean; who: string | null; accent: Accent | null;
  title: LangText; card: SurveyPublic["card"]; pop: SurveyPublic["pop"]; outcome: LangText;
  n: number; min: number;
  popup: boolean; popWhen: SurveyPublic["popWhen"]; popAgainDays: number; popN: number; popAt: number;
};

export function homeData(pub: SurveyPublic | null, mine: SurveyMine | null, signedIn: boolean, who: string | null): SurveyHomeData | null {
  const state = cardState(pub, mine, signedIn);
  if (!pub || !state) return null;
  const l = lengthOf(pub, mine);
  return {
    id: pub.id, state, signedIn, who, accent: pub.accent, title: pub.title, card: pub.card, pop: pub.pop, outcome: pub.outcome, n: l.n, min: l.min,
    popup: pub.popup && !pub.closed, popWhen: pub.popWhen, popAgainDays: pub.popAgainDays, popN: mine?.popN ?? 0, popAt: mine?.popAt ?? 0,
  };
}

/** The route's answer for Home's card read back in the browser (already read on the server: checked for its shape). */
export function asHomeData(v: unknown): SurveyHomeData | null {
  const o = obj(v);
  if (!o || idOf(o.id) == null || !["new", "partial", "done", "note"].includes(o.state as string) || !obj(o.card) || !obj(o.pop)) return null;
  return o as unknown as SurveyHomeData;
}

/** Where the card and the pop-up lead: the survey; before sign-in, the sign-in, which comes back to it (a result note
 *  needs no account). */
export const homeHref = (d: Pick<SurveyHomeData, "signedIn" | "state">) =>
  d.signedIn || d.state === "note" ? SURVEY_PATH : `/account?next=${encodeURIComponent(SURVEY_PATH)}`;

// ── the page ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** What the page opens on (the booking app's _svyPage / _svpFetch). */
export type SurveyView = (
  | { mode: "survey"; survey: Survey; state: State; answers: Answers }
  | { mode: "signin"; id: number | null; title: LangText; text: LangText; n: number; min: number }
  | { mode: "note"; title: LangText; outcome: LangText }
  | { mode: "refuse"; error: Exclude<Refusal, "signin">; title: LangText }
  | { mode: "err" }
) & { /** The featured survey's accent, when this is it. */ accent?: Accent | null };

export function asView(v: unknown): SurveyView | null {
  const o = obj(v);
  if (!o) return null;
  if (o.mode === "survey") return obj(o.survey) && Array.isArray(obj(o.survey)?.questions) && obj(o.answers) ? (o as unknown as SurveyView) : null;
  return o.mode === "signin" || o.mode === "note" || o.mode === "refuse" || o.mode === "err" ? (o as unknown as SurveyView) : null;
}

// ── what the route accepts ──────────────────────────────────────────────────────────────────────────────────────────────

export const MARKS = ["seen", "pop", "skip", "open"] as const;
export type Mark = (typeof MARKS)[number];
/** The answer sheet's size as the database takes it. */
export const SHEET_MAX = 60_000;

export type SaveBody = { survey: number; answers: Answers; done: boolean; secs: number | null; lang: string | null };

/** POST {action: "save"}: null for a body it cannot read (the database checks every answer itself). */
export function saveBody(v: unknown): SaveBody | null {
  const o = obj(v), id = idOf(o?.survey), a = obj(o?.answers);
  if (!o || id == null || !a) return null;
  const answers = readAnswers(a);
  if (Object.keys(answers).length !== Object.keys(a).length) return null;
  if (JSON.stringify(answers).length > SHEET_MAX) return null;
  const secs = int(o.secs);
  return { survey: id, answers, done: o.done === true, secs: secs == null ? null : clamp(secs, 0, 86_400), lang: typeof o.lang === "string" && /^[a-z]{2}$/.test(o.lang) ? o.lang : null };
}

/** POST {action: "mark"}. */
export function markBody(v: unknown): { survey: number; what: Mark } | null {
  const o = obj(v), id = idOf(o?.survey);
  return o && id != null && (MARKS as readonly unknown[]).includes(o.what) ? { survey: id, what: o.what as Mark } : null;
}

export type SaveError = "signin" | "none" | "closed" | "audience" | "done" | "invalid" | "required" | "rate" | "generic";
const SAVE_ERRORS = new Set<SaveError>(["signin", "none", "closed", "audience", "done", "invalid", "required", "rate"]);

/** customer_survey_save's refusal in the route's words, with the question it names. */
export function saveRefusal(v: unknown): { error: SaveError; q: string | null } {
  const o = obj(v), e = o?.error;
  return { error: SAVE_ERRORS.has(e as SaveError) ? (e as SaveError) : "generic", q: typeof o?.q === "string" && o.q ? o.q : null };
}

/** Seconds spent answering, kept in this browser between visits (per survey and person). */
export const secsKey = (survey: number, who: string | null) => `mm_survey_secs:${survey}:${who ?? ""}`;
