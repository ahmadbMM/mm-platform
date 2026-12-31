// The venue's feedback after a breakfast: a 1-5 rating, how many riders came, three yes-or-no questions and two
// short answers. Opened from My bookings and from the calendar; saving again within the window edits it.

import { rpc } from "./api";
import { announce, app, busy, button, dialog, errorNote, field, isRtl, note, t, tn } from "./app";
import { hijriLabel, longDate, type Iso } from "./dates";
import { clear, h, uid } from "./dom";
import { icon } from "./icons";
import { feedbackOf, RATINGS, ratingText, turnoutValue, type Feedback, type Mine } from "./model";

export type FeedbackTarget = { day: Iso; mine: Mine; riders: number | null; came?: number | null };

const TEXT_MAX = 1000;

/** The three short questions, asked once the database takes them (mine.fb_questions): yes, no, or null when left out,
 *  so a question nobody answered never reads as a no. */
type Asked = "arrived_ok" | "size_ok" | "host_again";
type Answers = Record<Asked, boolean | null>;
const QUESTIONS: [Asked, "fbArrived" | "fbSizeOk" | "fbHostAgain"][] = [["arrived_ok", "fbArrived"], ["size_ok", "fbSizeOk"], ["host_again", "fbHostAgain"]];

type Typed = { rating: number; turnout: string; well: string; better: string; answers: Answers };
/** Feedback being written when the session ended (every dialog closes): kept in memory for the same login, and
 *  opened again after the sign-in (main.ts). Never another login's on a shared device. */
let kept: { user: number; target: FeedbackTarget; typed: Typed } | null = null;
export function dropKeptFeedback(): void {
  kept = null;
}
export function resumeFeedback(onSaved: () => void): void {
  const k = kept;
  kept = null;
  if (k && app.me && app.me.user.id === k.user) openFeedback(k.target, onSaved, k.typed);
}

/** Five small stars, the first n filled (decorative; the words say the rating). */
export function starRow(n: number): HTMLElement {
  return h("span", { class: "stars", "aria-hidden": "true" }, ...RATINGS.map((i) => icon("star", `icon star${i <= n ? " on" : ""}`)));
}

/** The rating as a radiogroup of five star buttons: one tab stop, arrows move and choose. */
function ratingPicker(initial: number, labelId: string): { el: HTMLElement; value: () => number; setError: (msg: string) => void; focus: () => void } {
  let value = initial;
  const errId = uid("rating-err");
  const err = h("p", { class: "field-error", id: errId });
  const words = h("p", { class: "rating-words", "aria-hidden": "true" });
  const group = h("div", { class: "rating", role: "radiogroup", "aria-labelledby": labelId, "aria-required": "true", "aria-describedby": errId });
  const stars = RATINGS.map((n) =>
    h("button", { type: "button", role: "radio", class: "star-btn", "aria-label": ratingText(app.lang, n), "data-n": n, onclick: () => choose(n, false) }, icon("star", "icon star")));
  group.append(...stars);

  function draw(): void {
    stars.forEach((b, i) => {
      const n = i + 1;
      b.setAttribute("aria-checked", String(n === value));
      b.tabIndex = n === (value || 1) ? 0 : -1;
      b.classList.toggle("on", n <= value);
    });
    words.textContent = value ? ratingText(app.lang, value) : t("fbNoRating");
  }
  function choose(n: number, focus: boolean): void {
    value = n;
    err.textContent = "";
    group.removeAttribute("aria-invalid");
    draw();
    if (focus) stars[n - 1].focus();
  }
  group.addEventListener("keydown", (e) => {
    const cur = value || 1;
    const fwd = isRtl() ? "ArrowLeft" : "ArrowRight";
    const back = isRtl() ? "ArrowRight" : "ArrowLeft";
    let next = 0;
    if (e.key === fwd || e.key === "ArrowDown") next = cur >= 5 ? 1 : cur + 1;
    else if (e.key === back || e.key === "ArrowUp") next = cur <= 1 ? 5 : cur - 1;
    else if (e.key === "Home") next = 1;
    else if (e.key === "End") next = 5;
    else if (e.key === " " || e.key === "Enter") {
      const n = Number((e.target as HTMLElement).getAttribute?.("data-n") || 0);
      if (n) { e.preventDefault(); choose(n, true); }
      return;
    }
    if (!next) return;
    e.preventDefault();
    choose(next, true);
  });
  draw();
  return {
    el: h("div", { class: "rating-wrap" }, group, words, err),
    value: () => value,
    setError(msg: string) {
      err.textContent = msg;
      if (msg) group.setAttribute("aria-invalid", "true");
      else group.removeAttribute("aria-invalid");
    },
    focus: () => stars[(value || 1) - 1].focus(),
  };
}

/** One short question: Yes and No side by side, neither chosen until the venue does. */
function yesNo(question: string, initial: boolean | null, set: (v: boolean) => void): HTMLElement {
  const name = uid("ask");
  const el = h("fieldset", { class: "modes yes-no" }, h("legend", {}, question));
  for (const [v, key] of [[true, "yes"], [false, "no"]] as const) {
    const id = uid("a");
    const input = h("input", { type: "radio", name, id, checked: initial === v });
    input.addEventListener("change", () => set(v));
    el.append(h("div", { class: "mode" }, input, h("label", { for: id }, h("span", {}, t(key)))));
  }
  return el;
}

/** Opens the feedback dialog for one breakfast; onSaved runs once the dialog closes after a save. */
export function openFeedback(target: FeedbackTarget, onSaved: () => void, typed?: Typed): void {
  const before: Feedback | null = feedbackOf(target.mine);
  const user = app.me!.user.id;
  const dlg = dialog(t("fbTitle"));
  const body = dlg.body;
  let saved = false;
  dlg.el.addEventListener("close", () => {
    if (saved) onSaved();
    // Closed by a session that ended, not by the venue: what was written waits for the sign-in.
    else if (!app.me) kept = { user, target, typed: { rating: rating.value(), turnout: turnout.input.value, well: well.input.value, better: better.input.value, answers } };
  }, { once: true });

  const context = h("div", { class: "fb-context" },
    h("p", { class: "fb-date" }, h("strong", {}, longDate(target.day, app.lang)), " ", h("span", { class: "hijri" }, hijriLabel(target.day, app.lang))),
    target.riders != null
      ? h("p", { class: "b-meta" }, icon("users"), h("span", {}, tn("ridersBooked", target.riders)))
      : null);

  const ratingLabel = uid("rating");
  const rating = ratingPicker(typed?.rating ?? before?.rating ?? 0, ratingLabel);
  const ratingField = h("div", { class: "field" }, h("p", { class: "label", id: ratingLabel }, t("fbRatingLabel")), rating.el);

  // A text box, not a number box: an Arabic keyboard's digits are read as the login's and the phone's are
  // (turnoutValue), where a number box refused them or handed over nothing.
  const turnout = field({ label: t("fbTurnout"), name: "turnout", inputmode: "numeric", maxlength: 4, dir: "ltr", hint: t("fbOptional"), value: typed?.turnout ?? (before ? String(before.turnout ?? "") : String(target.came ?? "")) });
  const well = field({ label: t("fbWentWell"), name: "went_well", multiline: true, maxlength: TEXT_MAX, hint: t("fbOptional"), value: typed?.well ?? (before?.went_well || "") });
  const better = field({ label: t("fbImprove"), name: "improve", multiline: true, maxlength: TEXT_MAX, hint: t("fbOptional"), value: typed?.better ?? (before?.improve || "") });

  const answers: Answers = typed?.answers ?? { arrived_ok: before?.arrived_ok ?? null, size_ok: before?.size_ok ?? null, host_again: before?.host_again ?? null };
  const asks = target.mine.fb_questions === true;
  const questions = asks ? QUESTIONS.map(([k, label]) => yesNo(t(label), answers[k], (v) => { answers[k] = v; })) : [];

  const msg = h("div", { class: "msg" });
  const sendLabel = before ? t("fbSaveChanges") : t("fbSend");
  const send = button(sendLabel, { kind: "primary", type: "submit" });
  const form = h("form", { class: "fb-form", novalidate: true },
    ratingField, turnout.wrap, ...questions, well.wrap, better.wrap,
    h("p", { class: "hint" }, t("fbEditWindow")),
    msg,
    h("div", { class: "actions" }, button(t("close"), { kind: "ghost", onclick: dlg.close }), send));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(msg);
    let bad = false;
    const r = rating.value();
    rating.setError("");
    turnout.setError("");
    if (!r) { rating.setError(t("errRating")); bad = true; }
    const tv = turnoutValue(turnout.input.value);
    if (!tv.ok) { turnout.setError(t("errTurnout")); bad = true; }
    if (bad) {
      if (!r) rating.focus();
      else turnout.input.focus();
      return;
    }
    busy(send, true, t("sending"));
    const res = await rpc<Feedback>("vendor_feedback_save", {
      p_booking: target.mine.id,
      p_rating: r,
      p_turnout: tv.ok ? tv.value : null,
      p_went_well: well.input.value.slice(0, TEXT_MAX),
      p_improve: better.input.value.slice(0, TEXT_MAX),
      // Sent only to a database that takes them: an older one would not find the function with these arguments. The form
      // has no way to take an answer back: a null means "not answered here" and must not replace an answer already kept.
      ...(asks ? { p_arrived_ok: answers.arrived_ok, p_size_ok: answers.size_ok, p_host_again: answers.host_again } : {}),
    });
    busy(send, false, sendLabel);
    if (!res.ok) {
      // BAD_INPUT from vendor_feedback_save is the turnout (outside 0-1000, or not a number).
      if (res.code === "BAD_INPUT") { turnout.setError(t("errTurnout")); turnout.input.focus(); return; }
      msg.append(errorNote(res.code));
      return;
    }
    saved = true;
    // Closed (X or Escape) while the save was on its way: its close ran with nothing saved yet.
    if (!dlg.el.open) { announce(t("fbThanks")); onSaved(); return; }
    clear(body);
    const done = button(t("done"), { kind: "primary", onclick: dlg.close });
    body.append(note("ok", t("fbThanks")), h("div", { class: "actions" }, done));
    done.focus();
    announce(t("fbThanks"));
  });

  body.append(context, form);
  rating.focus();
}
