"use client";

import "./survey.css";
import { useEffect, useRef, useState } from "react";
import NoticeLink from "@/components/privacy/NoticeLink";
import {
  accentStyle, answered, asView, asks, check, firstOpen, isAnswer, maxPicks, progressOf, rangeOf, secsKey, sheet, surveyPath, tx, visible,
  type Answer, type Answers, type Fault, type Question, type SaveError, type State, type Survey as SurveyData, type SurveyView,
} from "@/lib/survey";
import { fillN, surveyWords, type SurveyWords } from "./Survey.words";
import { netCode, netSay } from "@/lib/net-words";

// micromobility.sa/survey, a survey's page (lib/survey.ts; the booking app's rider-survey.js): the intro (the survey's
// words, how many questions and about how long, the consent line with the Privacy Notice, Start); the questions one a
// screen (layout steps) or all on one page (layout page) - one pick, several picks with their most, a list to choose
// from, yes or no, a scale of numbered buttons with its two end labels (the row follows the page's reading direction,
// the stored value is the same), drawn stars, a short or long text, a number, a ranking made by tapping and moved by
// up and down buttons, a note; Other with its text, Prefer not to say. Nothing is required unless the survey says so,
// and an optional question has a quiet Skip. A question's show_if is honoured. Answers are kept as the rider goes
// (the route's "save" with done false) and the page reopens at the first question without an answer; Send, then the
// survey's thank-you. A sent survey shows its answers, read only, or Change my answers when the survey allows it; a
// closed survey its result note ("You said, we did"); every refusal in words; signed out, the sign-in, which comes
// back here. The questions come in English and Arabic (staff write them); the page's own words are in sixteen
// languages (Survey.words.ts). The database checks every answer again.
// `who`: the signed-in account's key in this browser (badge-cheer storeKey), for the seconds spent. `dialog`: the id of
// the Privacy Notice's dialog on the page (NoticeDialog.tsx).

const TAP = new Set(["single", "yesno", "scale", "nps", "stars"]); // one tap answers: the next screen follows by itself
const API = "/api/account/survey";
// the time, for the seconds spent answering: read in handlers, timers and effects only, never while drawing
const clock = () => Date.now();
type Mode = "intro" | "q" | "thanks" | "view" | "refuse";
type Focus = { n: number; fk: string; err: boolean };
type Model = { mode: Mode; st: State; ans: Answers; step: number; qerr: Record<string, string>; sendErr: string; refuse: string; busy: boolean; edit: boolean; foc: Focus };

const Svg = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
const ARROW = { up: "m6 14 6-6 6 6", down: "m6 10 6 6 6-6", x: "M7 7l10 10M17 7 7 17" };
const Star = () => (
  <svg className="sv-star-i" viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.1l-5.4 2.9 1.1-6.1-4.5-4.3 6.1-.8L12 3.2Z" /></svg>
);
const Tick = () => (
  <svg className="sv-tick" viewBox="0 0 48 48" width="56" height="56" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><circle cx="24" cy="24" r="20" /><path d="m15 24.5 6 6 12-13" /></svg>
);

// Done leads Home with a full page load, so Home is drawn afresh with the card as it now stands (answered, or gone).
// eslint-disable-next-line @next/next/no-html-link-for-pages
const HOME = (label: string) => <a className="sv-btn sv-go sv-done" href="/">{label}</a>;

async function post(body: Record<string, unknown>, keepalive = false): Promise<{ ok?: boolean; error?: string; q?: string; state?: string }> {
  try {
    const r = await fetch(API, { method: "POST", credentials: "same-origin", keepalive, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; q?: string; state?: string };
  } catch (e) { return { error: netCode(e) }; }
}

export default function Survey({ locale, view: view0, who, dialog }: { locale: string; view: SurveyView; who: string | null; dialog: string }) {
  const w = surveyWords(locale);
  const [view, setView] = useState(view0);
  const [me, setMe] = useState(who);
  const [loading, setLoading] = useState(false);

  async function retry() {
    setLoading(true);
    try {
      const id = typeof window !== "undefined" ? window.location.pathname.match(/\/survey\/(\d+)\/?$/)?.[1] : undefined;
      const r = await fetch(`${API}${id ? `?id=${id}` : ""}`, { cache: "no-store", credentials: "same-origin" });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; view?: unknown; who?: unknown } | null;
      const v = j?.ok ? asView(j.view) : null;
      if (v) { setView(v); setMe(typeof j?.who === "string" ? j.who : null); }
    } catch { /* still not read: the same words stay */ }
    setLoading(false);
  }

  const own = view.mode === "survey" ? tx(view.survey.title, locale) : view.mode === "err" ? "" : tx(view.title, locale);
  return (
    <div className={`sv-page${view.accent ? " sv-ac" : ""}`} style={accentStyle(view.accent ?? null)} data-mode={view.mode}>
      {own && <p className="sv-kicker">{w.title}</p>}
      <h1 dir="auto">{own || w.title}</h1>
      {view.mode === "survey" && <Questionnaire key={view.survey.id} locale={locale} w={w} survey={view.survey} state0={view.state} answers0={view.answers} who={me} dialog={dialog} />}
      {view.mode === "signin" && (
        <div className="sv-box sv-intro">
          {tx(view.text, locale) && <p className="sv-intro-t" dir="auto">{tx(view.text, locale)}</p>}
          {view.n > 0 && <p className="sv-meta">{fillN(w.meta, view.n, view.min)}</p>}
          <a className="sv-btn sv-go sv-start sv-signin" href={`/account?next=${encodeURIComponent(surveyPath(view.id))}`}>{w.signIn}</a>
        </div>
      )}
      {view.mode === "note" && (
        <div className="sv-box sv-out">
          <p className="sv-out-k">{w.outKick}</p>
          <p className="sv-out-t" dir="auto">{tx(view.outcome, locale)}</p>
          {HOME(w.done)}
        </div>
      )}
      {view.mode === "refuse" && (
        <div className="sv-box sv-refuse" role="alert">
          <p>{view.error === "closed" ? w.eClosed : view.error === "audience" ? w.eAudience : w.eNone}</p>
          {HOME(w.done)}
        </div>
      )}
      {view.mode === "err" && (
        <div className="sv-box sv-refuse" role="alert">
          <p>{netSay(w.loadErr)}</p>
          <button type="button" className="sv-btn sv-go" disabled={loading} aria-busy={loading || undefined} onClick={() => void retry()}>{w.retry}</button>
        </div>
      )}
    </div>
  );
}

function Questionnaire({ locale, w, survey, state0, answers0, who, dialog }: { locale: string; w: SurveyWords; survey: SurveyData; state0: State; answers0: Answers; who: string | null; dialog: string }) {
  const qs = survey.questions, set = survey.settings, page = set.layout === "page";
  const T = (t: Parameters<typeof tx>[0], own = "") => tx(t, locale, own);
  const [m, setM] = useState<Model>(() => {
    const v = visible(qs, answers0);
    return { mode: state0 === "done" ? "view" : state0 === "partial" ? "q" : "intro", st: state0, ans: v.answers, step: state0 === "partial" ? firstOpen(v.list, v.answers) : 0,
      qerr: {}, sendErr: "", refuse: "", busy: false, edit: false, foc: { n: 0, fk: "", err: false } };
  });
  // the model as the handlers and the timers read it: always the latest, whatever render they were made in
  const live = useRef(m);
  const apply = (n: Model) => { live.current = n; setM(n); };
  const root = useRef<HTMLDivElement>(null);
  const adv = useRef(0), saveT = useRef(0), dirty = useRef(false), t0 = useRef(0), alive = useRef(true);

  // ── the seconds spent, kept in this browser between visits ──
  const secs = () => {
    let b = 0;
    try { b = Number(localStorage.getItem(secsKey(survey.id, who))) || 0; } catch { /* storage off */ }
    return Math.max(0, Math.min(86_400, Math.round(b + (clock() - t0.current) / 1000)));
  };
  const secsKeep = (done: boolean) => {
    try { if (done) localStorage.removeItem(secsKey(survey.id, who)); else localStorage.setItem(secsKey(survey.id, who), String(secs())); } catch { /* storage off */ }
    t0.current = clock();
  };

  // ── keep and send ──
  const save = (cur: Model, done: boolean, keepalive = false) =>
    post({ action: "save", survey: survey.id, answers: sheet(qs, cur.ans), done, secs: cur.edit ? null : secs(), lang: locale }, keepalive);
  // answers are kept a moment after the rider moves on; a sent sheet is only changed by another Send
  const canKeep = (cur: Model) => !cur.edit && cur.st !== "done" && set.autosave;
  const flush = (keepalive = false) => {
    const cur = live.current;
    if (!dirty.current || cur.busy) return;
    window.clearTimeout(saveT.current);
    dirty.current = false;
    secsKeep(false);
    void save(cur, false, keepalive).then((r) => {
      if (alive.current && r.ok && r.state === "partial" && live.current.st === "new") apply({ ...live.current, st: "partial" });
    });
  };
  const keepSoon = () => {
    if (!canKeep(live.current) || !dirty.current) return;
    window.clearTimeout(saveT.current);
    saveT.current = window.setTimeout(() => flush(), 900);
  };
  const touch = () => { if (canKeep(live.current)) { dirty.current = true; if (page) keepSoon(); } };

  useEffect(() => {
    alive.current = true;
    t0.current = clock();
    void post({ action: "mark", survey: survey.id, what: "open" });
    const hide = () => flush(true);
    window.addEventListener("pagehide", hide);
    return () => { alive.current = false; window.removeEventListener("pagehide", hide); window.clearTimeout(adv.current); flush(true); };
    // once per survey opened: the handlers read the latest model themselves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [survey.id]);

  // The focus goes to the question's heading on each screen (a screen reader says it), to its error, or to the control
  // a tap redrew (a ranked item's arrows, Other's text).
  useEffect(() => {
    const f = m.foc, box = root.current;
    if (!f.n || !box) return;
    if (f.fk) { box.querySelector<HTMLElement>(`[data-fk="${CSS.escape(f.fk)}"]`)?.focus({ preventScroll: true }); return; }
    if (m.mode === "thanks" || m.mode === "refuse" || m.mode === "view") { box.querySelector<HTMLElement>(".sv-done")?.focus(); return; }
    const h = box.querySelector<HTMLElement>(f.err ? "[data-err] .sv-q-l" : ".sv-q-l");
    if (!h) return;
    h.focus({ preventScroll: true });
    h.scrollIntoView({ block: page || f.err ? "center" : "nearest" });
  }, [m.foc, m.mode, page]);

  const say = (f: Fault) => (f.e === "required" ? w.errReq : f.e === "max" ? fillN(w.errMax, f.n) : f.e === "range" ? fillN(w.errRange, f.lo, f.hi) : w.errInvalid);
  const sayErr = (e: string | undefined) =>
    e === "closed" ? w.eClosed : e === "audience" ? w.eAudience : e === "none" ? w.eNone : e === "done" ? w.eDone : e === "rate" || e === "busy" ? w.eRate : e === "signin" ? w.eSignin : netSay(w.eSend, e);
  const focus = (cur: Model, fk = "", err = false): Focus => ({ n: cur.foc.n + 1, fk, err });

  async function send(cur: Model) {
    if (cur.busy) return;
    const { list, answers } = visible(qs, cur.ans);
    const qerr: Record<string, string> = {};
    let bad = -1;
    list.forEach((q, i) => { const f = check(q, answers, true); if (f) { qerr[q.id] = say(f); if (bad < 0) bad = i; } });
    if (bad >= 0) { apply({ ...cur, ans: answers, qerr, sendErr: "", step: bad, foc: focus(cur, "", true) }); return; }
    window.clearTimeout(saveT.current);
    dirty.current = false;
    const going = { ...cur, ans: answers, qerr: {}, sendErr: "", busy: true };
    apply(going);
    const r = await save(going, true);
    if (!alive.current) return;
    const now = { ...live.current, busy: false };
    if (!r.ok) {
      const e = r.error as SaveError | undefined, at = r.q ? list.findIndex((x) => x.id === r.q) : -1;
      if (at >= 0 && r.q) { apply({ ...now, qerr: { [r.q]: e === "required" ? w.errReq : w.errInvalid }, step: at, foc: focus(now, "", true) }); return; }
      if (e === "closed" || e === "audience" || e === "none") { apply({ ...now, mode: "refuse", refuse: sayErr(e), foc: focus(now) }); return; }
      apply({ ...now, sendErr: sayErr(e) });
      return;
    }
    secsKeep(true);
    apply({ ...now, st: "done", edit: false, mode: "thanks", foc: focus(now) });
  }

  // ── moving ──
  function next(skip = false) {
    const cur = live.current;
    if (cur.busy || cur.mode !== "q") return;
    const v = visible(qs, cur.ans), q = v.list[cur.step];
    if (!q) return;
    window.clearTimeout(adv.current);
    let ans = v.answers;
    const qerr = { ...cur.qerr };
    delete qerr[q.id];
    if (skip && q.id) { ans = { ...ans }; delete ans[q.id]; delete ans[`${q.id}:o`]; }
    else { const f = check(q, ans, true); if (f) { apply({ ...cur, qerr: { ...qerr, [q.id]: say(f) }, foc: focus(cur, "", true) }); return; } }
    const v2 = visible(qs, ans), at = v2.list.indexOf(q);
    if (at >= v2.list.length - 1) { void send({ ...cur, ans: v2.answers, qerr }); return; }
    apply({ ...cur, ans: v2.answers, qerr, step: at + 1, foc: focus(cur) });
    keepSoon();
  }
  const back = () => { const cur = live.current; if (cur.busy || cur.step <= 0) return; window.clearTimeout(adv.current); apply({ ...cur, step: cur.step - 1, foc: focus(cur) }); };
  const start = () => { const cur = live.current, v = visible(qs, cur.ans); t0.current = clock(); apply({ ...cur, mode: "q", step: cur.st === "partial" ? firstOpen(v.list, v.answers) : 0, foc: focus(cur) }); };
  const edit = () => { const cur = live.current; t0.current = clock(); apply({ ...cur, edit: true, mode: "q", step: 0, qerr: {}, foc: focus(cur) }); };

  // ── answering ──
  // After a tap that answers a one-pick question, the next screen follows by itself (never past the last one: Send is a tap).
  function auto(q: Question, cur: Model) {
    window.clearTimeout(adv.current);
    if (page || !TAP.has(q.type) || !answered(q, cur.ans) || cur.ans[q.id] === "other") return;
    const list = visible(qs, cur.ans).list;
    if (list.indexOf(q) >= list.length - 1) return;
    adv.current = window.setTimeout(() => { const c = live.current; if (alive.current && c.mode === "q" && visible(qs, c.ans).list[c.step] === q) next(); }, 380);
  }
  function changed(q: Question, ans: Answers, fk = "") {
    const cur = live.current, qerr = { ...cur.qerr };
    delete qerr[q.id];
    const n = { ...cur, ans: visible(qs, ans).answers, qerr, sendErr: "", foc: fk ? focus(cur, fk) : cur.foc };
    apply(n); touch(); auto(q, n);
  }
  const put = (ans: Answers, id: string, v: Answer | null) => { if (v != null && isAnswer(v)) ans[id] = v; else delete ans[id]; };
  function pick(q: Question, v: string) {
    const cur = live.current;
    if (cur.busy) return;
    const ans = { ...cur.ans }, id = q.id;
    if (q.type === "multi") {
      const had = ans[id];
      let a = Array.isArray(had) ? had.slice() : [];
      if (a.includes(v)) a = a.filter((x) => x !== v);
      else if (v === "pnts") a = ["pnts"];
      else {
        a = a.filter((x) => x !== "pnts");
        const mx = maxPicks(q);
        if (mx && a.length >= mx) { apply({ ...cur, qerr: { ...cur.qerr, [id]: fillN(w.errMax, mx) } }); return; }
        a.push(v);
      }
      put(ans, id, a);
      if (!a.includes("other")) delete ans[`${id}:o`];
    } else {
      put(ans, id, ans[id] === v ? null : v);
      if (ans[id] !== "other") delete ans[`${id}:o`];
    }
    changed(q, ans, v === "other" && isAnswer(ans[id]) ? `t:${id}` : "");
  }
  const num = (q: Question, n: number) => { const cur = live.current; if (cur.busy) return; const ans = { ...cur.ans }; put(ans, q.id, ans[q.id] === n ? null : n); changed(q, ans); };
  const sel = (q: Question, v: string) => { const ans = { ...live.current.ans }; put(ans, q.id, v || null); if (v !== "other") delete ans[`${q.id}:o`]; changed(q, ans, v === "other" ? `t:${q.id}` : ""); };
  // typing keeps the value (trimmed, as it is sent); the field itself is left alone
  function type(q: Question, raw: string) {
    const ans = { ...live.current.ans };
    if (q.type === "number") { const n = raw.trim() === "" ? NaN : Number(raw); put(ans, q.id, Number.isFinite(n) ? n : null); }
    else put(ans, q.id, raw.trim() || null);
    changed(q, ans);
  }
  const other = (q: Question, raw: string) => { const cur = live.current, ans = { ...cur.ans }; put(ans, `${q.id}:o`, raw.trim() || null); apply({ ...cur, ans }); touch(); };
  function rank(q: Question, v: string, how: "add" | "x" | "up" | "down") {
    const cur = live.current;
    if (cur.busy) return;
    const ans = { ...cur.ans }, had = ans[q.id], a = Array.isArray(had) ? had.slice() : [], i = a.indexOf(v), mx = maxPicks(q);
    if (how === "add") {
      if (i >= 0) return;
      if (mx && a.length >= mx) { apply({ ...cur, qerr: { ...cur.qerr, [q.id]: fillN(w.errMax, mx) } }); return; }
      a.push(v);
    } else if (how === "x") { if (i >= 0) a.splice(i, 1); }
    else if (i >= 0) { const j = how === "up" ? i - 1 : i + 1; if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]]; }
    put(ans, q.id, a);
    const at = a.indexOf(v);
    // the keyboard stays on the item: on its other arrow when this one has reached the end of the list
    const fk = how === "add" ? `r:${q.id}:${v}:x` : how === "x" ? `r:${q.id}:${v}:add` : `r:${q.id}:${v}:${how === "up" ? (at > 0 ? "up" : "down") : at < a.length - 1 ? "down" : "up"}`;
    changed(q, ans, fk);
  }
  // Arrow keys move inside a group of one-pick buttons, as in a radio group.
  function arrows(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    const b = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])')), i = b.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl", fwd = e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight");
    e.preventDefault();
    b[(i + (fwd ? 1 : -1) + b.length) % b.length]?.focus();
  }

  // ── drawing ──
  const { list } = visible(qs, m.ans);
  const optName = (q: Question, x: string) => T(q.options.find((o) => o.id === x)?.label, x);
  const opt = (q: Question, id: string, label: string, on: boolean, role: "radio" | "checkbox") => (
    <button key={id} type="button" className={`sv-opt${on ? " on" : ""}`} role={role} aria-checked={on} disabled={m.busy} onClick={() => pick(q, id)}>
      <span className="sv-opt-m" aria-hidden="true" /><span className="sv-opt-l" dir="auto">{label}</span>
    </button>
  );
  const otherText = (q: Question, on: boolean) => (on
    ? <input dir="auto" type="text" className="sv-in sv-other" data-fk={`t:${q.id}`} maxLength={200} autoComplete="off" aria-label={w.otherText} placeholder={w.otherText}
        defaultValue={typeof m.ans[`${q.id}:o`] === "string" ? (m.ans[`${q.id}:o`] as string) : ""} onInput={(e) => other(q, e.currentTarget.value)} />
    : null);

  function control(q: Question, hid: string) {
    const v = m.ans[q.id];
    if (q.type === "single" || q.type === "yesno" || q.type === "multi") {
      const multi = q.type === "multi", a = multi ? (Array.isArray(v) ? v : []) : [v], role = multi ? "checkbox" : "radio";
      const os = q.type === "yesno" ? [{ id: "yes", l: w.yes }, { id: "no", l: w.no }] : q.options.map((o) => ({ id: o.id, l: T(o.label, o.id) }));
      if (q.other) os.push({ id: "other", l: w.other });
      if (q.pnts) os.push({ id: "pnts", l: w.pnts });
      return (
        <>
          <div className={`sv-opts${q.type === "yesno" ? " sv-yn" : ""}`} role={multi ? "group" : "radiogroup"} aria-labelledby={hid} onKeyDown={multi ? undefined : arrows}>
            {os.map((o) => opt(q, o.id, o.l, a.includes(o.id), role))}
          </div>
          {otherText(q, a.includes("other"))}
        </>
      );
    }
    if (q.type === "dropdown") {
      return (
        <>
          <select className="sv-sel" aria-labelledby={hid} value={typeof v === "string" ? v : ""} disabled={m.busy} onChange={(e) => sel(q, e.currentTarget.value)}>
            <option value="">{w.choose}</option>
            {q.options.map((o) => <option key={o.id} value={o.id}>{T(o.label, o.id)}</option>)}
            {q.other && <option value="other">{w.other}</option>}
            {q.pnts && <option value="pnts">{w.pnts}</option>}
          </select>
          {otherText(q, v === "other")}
        </>
      );
    }
    if (q.type === "scale" || q.type === "nps") {
      const [lo, hi] = rangeOf(q), n = hi - lo + 1, a = T(q.lo), b = T(q.hi);
      return (
        <>
          <div className={`sv-scale sv-sc-${n}${n > 7 ? " sv-scale-w" : ""}`} role="radiogroup" aria-labelledby={hid} onKeyDown={arrows}>
            {Array.from({ length: n }, (_, k) => lo + k).map((i) => {
              const t = T(q.labels[i - lo]);
              return (
                <button key={i} type="button" className={`sv-pt${v === i ? " on" : ""}`} role="radio" aria-checked={v === i} aria-label={t ? `${i} · ${t}` : String(i)} disabled={m.busy} onClick={() => num(q, i)}>
                  <span className="sv-pt-n">{i}</span>{page && t && <span className="sv-pt-l" dir="auto">{t}</span>}
                </button>
              );
            })}
          </div>
          {(a || b) && <div className="sv-ends"><span className="sv-lo" dir="auto">{a}</span><span className="sv-hi" dir="auto">{b}</span></div>}
        </>
      );
    }
    if (q.type === "stars") {
      return (
        <div className="sv-stars" role="radiogroup" aria-labelledby={hid} onKeyDown={arrows}>
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" className={`sv-star${typeof v === "number" && i <= v ? " on" : ""}`} role="radio" aria-checked={v === i} aria-label={fillN(w.ofN, i, 5)} disabled={m.busy} onClick={() => num(q, i)}><Star /></button>
          ))}
        </div>
      );
    }
    const enter = (e: React.KeyboardEvent) => { if (e.key === "Enter" && !page) { e.preventDefault(); next(); } };
    if (q.type === "text") return <input dir="auto" placeholder=" " type="text" className="sv-in" maxLength={q.maxlen} autoComplete="off" aria-labelledby={hid} defaultValue={typeof v === "string" ? v : ""} onInput={(e) => type(q, e.currentTarget.value)} onKeyDown={enter} />;
    if (q.type === "long") return <textarea dir="auto" placeholder=" " className="sv-ta" rows={5} maxLength={q.maxlen} aria-labelledby={hid} defaultValue={typeof v === "string" ? v : ""} onInput={(e) => type(q, e.currentTarget.value)} />;
    if (q.type === "number") {
      return <input type="number" className="sv-in sv-num" inputMode="decimal" step="any" min={q.min ?? undefined} max={q.max ?? undefined} aria-labelledby={hid}
        defaultValue={typeof v === "number" ? String(v) : ""} onInput={(e) => type(q, e.currentTarget.value)} onKeyDown={enter} />;
    }
    if (q.type === "rank") {
      const a = (Array.isArray(v) ? v : []).filter((x) => q.options.some((o) => o.id === x));
      const btn = (x: string, how: "up" | "down" | "x", off = false) => (
        <button type="button" className="sv-rank-b" aria-label={`${how === "x" ? w.remove : w[how]} · ${optName(q, x)}`} disabled={off || m.busy} data-fk={`r:${q.id}:${x}:${how}`} onClick={() => rank(q, x, how)}><Svg d={ARROW[how]} /></button>
      );
      return (
        <>
          {a.length > 0 && (
            <ol className="sv-rank" aria-labelledby={hid}>
              {a.map((x, i) => (
                <li key={x} className="sv-rank-i"><span className="sv-rank-n">{i + 1}</span><span className="sv-rank-l" dir="auto">{optName(q, x)}</span>{btn(x, "up", i === 0)}{btn(x, "down", i === a.length - 1)}{btn(x, "x")}</li>
              ))}
            </ol>
          )}
          <div className="sv-opts sv-rank-pool" role="group" aria-labelledby={hid}>
            {q.options.filter((o) => !a.includes(o.id)).map((o) => (
              <button key={o.id} type="button" className="sv-opt" disabled={m.busy} data-fk={`r:${q.id}:${o.id}:add`} onClick={() => rank(q, o.id, "add")}><span className="sv-opt-l" dir="auto">{T(o.label, o.id)}</span></button>
            ))}
          </div>
        </>
      );
    }
    return null;
  }

  function question(q: Question, i: number) {
    const key = q.id || `n${i}`, hid = `sv-q-${key}`, help = T(q.help);
    if (q.type === "note") {
      return (
        <div key={key} className="sv-q sv-note" data-type="note">
          <h2 className="sv-q-l" id={hid} tabIndex={-1} dir="auto">{T(q.label)}</h2>
          {help && <p className="sv-q-h" dir="auto">{help}</p>}
        </div>
      );
    }
    const err = m.qerr[q.id] || "";
    return (
      <div key={key} className="sv-q" data-q={q.id} data-type={q.type} data-err={err ? "" : undefined}>
        <h2 className="sv-q-l" id={hid} tabIndex={-1}><span dir="auto">{T(q.label)}</span>{q.required && <> <span className="sv-req">{w.required}</span></>}</h2>
        {help && <p className="sv-q-h" dir="auto">{help}</p>}
        {control(q, hid)}
        <p className="sv-err" role="alert">{err}</p>
      </div>
    );
  }

  // what a sent answer reads as, on the read-only page
  function answerText(q: Question): string {
    const v = m.ans[q.id];
    if (!isAnswer(v)) return "";
    const o = m.ans[`${q.id}:o`];
    const name = (x: string) => (x === "other" ? w.other + (typeof o === "string" && o ? `: ${o}` : "") : x === "pnts" ? w.pnts : q.type === "yesno" ? (x === "yes" ? w.yes : x === "no" ? w.no : x) : optName(q, x));
    if (Array.isArray(v)) return v.map((x, i) => (q.type === "rank" ? `${i + 1}. ` : "") + name(x)).join(q.type === "rank" ? "\n" : ", ");
    if (q.type === "stars") return fillN(w.ofN, v, 5);
    if (typeof v === "number") return String(v);
    return q.type === "single" || q.type === "dropdown" || q.type === "yesno" ? name(v) : v;
  }

  const step = Math.min(m.step, Math.max(0, list.length - 1));
  const q = list[step], last = page || step >= list.length - 1;
  const prog = m.mode === "q" && !page && set.progress !== "off" ? progressOf(list, step) : null;

  return (
    <div ref={root} className="sv-box" data-mode={m.mode} data-layout={set.layout}>
      {prog && (
        <div className="sv-prog">
          {set.progress === "bar"
            ? <progress className="sv-bar" max={prog.of} value={prog.at} aria-label={fillN(w.ofN, prog.at, prog.of)} />
            : <span className="sv-count">{fillN(w.ofN, prog.at, prog.of)}</span>}
        </div>
      )}
      {m.mode === "intro" && (
        <div className="sv-intro">
          {T(survey.intro) && <p className="sv-intro-t" dir="auto">{T(survey.intro)}</p>}
          <p className="sv-meta">{fillN(w.meta, qs.filter(asks).length, set.estMin)}</p>
          <p className="sv-consent">{set.anonymous ? w.consentAnon : w.consent} <NoticeLink dialog={dialog} className="sv-pv">{w.privacy}</NoticeLink></p>
          <button type="button" className="sv-btn sv-go sv-start" onClick={start}>{w.start}</button>
        </div>
      )}
      {m.mode === "q" && (
        <>
          <div className={`sv-qs${page ? " sv-qs-page" : ""}`}>{page ? list.map(question) : q ? question(q, step) : null}</div>
          <div className="sv-foot">
            {m.sendErr && <p className="sv-err sv-send-err" role="alert">{m.sendErr}{m.sendErr === w.eSignin && <> <a href={`/account?next=${encodeURIComponent(surveyPath(survey.id))}`}>{w.signIn}</a></>}</p>}
            <div className="sv-foot-row">
              {!page && step > 0 && set.back && <button type="button" className="sv-btn sv-ghost sv-back" disabled={m.busy} onClick={back}>{w.back}</button>}
              <span className="sv-foot-sp" />
              {!page && q && asks(q) && !q.required && !last && <button type="button" className="sv-skip" disabled={m.busy} onClick={() => next(true)}>{w.skip}</button>}
              {page
                ? <button type="button" className="sv-btn sv-go sv-send" disabled={m.busy} onClick={() => void send(live.current)} aria-busy={m.busy || undefined}>{w.send}</button>
                : <button type="button" className={`sv-btn sv-go ${last ? "sv-send" : "sv-next"}`} disabled={m.busy} aria-busy={(last && m.busy) || undefined} onClick={() => next()}>{last ? w.send : w.next}</button>}
            </div>
          </div>
        </>
      )}
      {m.mode === "thanks" && (
        <div className="sv-thanks">
          <Tick />
          <h2 className="sv-thanks-t">{w.thanks}</h2>
          <p className="sv-thanks-p" dir="auto">{T(survey.thanks, w.thanksText)}</p>
          {HOME(w.done)}
        </div>
      )}
      {m.mode === "refuse" && (
        <div className="sv-refuse" role="alert">
          <p>{m.refuse}</p>
          {HOME(w.done)}
        </div>
      )}
      {m.mode === "view" && (
        <div className="sv-view">
          <p className="sv-view-h">{w.yours}</p>
          {list.filter(asks).map((x) => {
            const a = answerText(x);
            return <div key={x.id} className="sv-view-q"><h2 className="sv-view-l" dir="auto">{T(x.label)}</h2><p className={`sv-view-a${a ? "" : " sv-view-none"}`} dir="auto">{a || w.noAnswer}</p></div>;
          })}
          <div className="sv-view-act">
            {set.allowEdit && <button type="button" className="sv-btn sv-ghost sv-edit" onClick={edit}>{w.edit}</button>}
            {HOME(w.done)}
          </div>
        </div>
      )}
    </div>
  );
}
