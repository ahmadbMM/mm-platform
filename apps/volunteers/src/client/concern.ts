// Report a concern (the 2026-12-24 enhancements): a volunteer at a session tells staff that a child's or participant's
// safety, an injury, someone's behaviour or something else worries them. It goes into the staff safety inbox, marked as
// from a volunteer, with the session filled in (volunteer_concern). The inbox is read, not rung: what cannot wait is a
// call, so the day's staff contact is beside it.
// A centred pop-up; sent, it says so in place of the form (no bar after an action). What was typed is kept until it is
// sent: a pop-up closed on the way, or cut short by a session that ended, comes back with the words still in it.

import { rpc, type Err, type Result } from "./api";
import { h, uid } from "./dom";
import { t, type Key } from "./i18n";
import { icon } from "./icons";
import { myShift, render, S, say, sessionEnded, setNote, SUPPORT, type Mine } from "./state";
import { contactFact } from "./shift";
import { announce, button, closeAsk, dialog, fact, fieldError, pills } from "./ui";

export const CONCERN_KINDS = ["safety", "injury", "behaviour", "other"] as const;
export type ConcernKind = (typeof CONCERN_KINDS)[number];
const WORD: Record<ConcernKind, Key> = { safety: "concernSafety", injury: "concernInjury", behaviour: "concernBehaviour", other: "concernOther" };
export const CONCERN_MAX = 1000;

/** What is sent, or the field that still needs attention. */
export function concernArgs(session: string, kind: string | null, text: string):
  { ok: true; args: { p_session: string; p_kind: ConcernKind; p_text: string } } | { ok: false; field: "kind" | "text" } {
  if (!kind || !(CONCERN_KINDS as readonly string[]).includes(kind)) return { ok: false, field: "kind" };
  const said = text.trim();
  if (!said) return { ok: false, field: "text" };
  return { ok: true, args: { p_session: session, p_kind: kind as ConcernKind, p_text: said.slice(0, CONCERN_MAX) } };
}

/** Why it was not sent, in this pop-up's own words: the contact to call is right there, and the ticket search's "too many
 *  searches" is not what happened. */
export const concernWhy = (r: Pick<Err, "code" | "status" | "detail">): string =>
  r.code === "NOT_BUILT" || r.status === 501 ? t("concernNotYet") : r.code === "VOL_SLOW" ? t("concernSlow") : say(r);

// What was typed and not sent, by account and session, in this page's memory only (as the plan and the rating are).
// cut: its session ended with it in hand; going: on its way now.
type Draft = { owner: string; shift: Mine; kind: string | null; text: string; cut: boolean; going: Promise<Result<unknown>> | null };
const drafts = new Map<string, Draft>();
/** A sign-out: what was typed and not sent was this volunteer's. */
export function resetConcerns(): void { drafts.clear(); }
/** Someone signed in: the last volunteer's words go, and one a session ended on is put back for the volunteer who typed it. */
export function concernBack(): void {
  const me = S.me?.id;
  if (!me) return;
  for (const [key, d] of drafts) if (d.owner !== me) drafts.delete(key);
  const d = [...drafts.values()].find((x) => x.cut);
  if (d) concernAsk(myShift(d.shift.id) ?? d.shift, t("notSent"));
}

/** The button that opens it, for a shift the volunteer is on; only where volunteer_me says staff can receive one. */
export const concernButton = (x: Mine, id = "concern-btn"): HTMLButtonElement | null =>
  (S.me?.concern ? button(t("concernBtn"), () => concernAsk(x), "quiet", { id }, "flag") : null);

/** why: the page opens it by itself, to say that what was typed was not sent. */
export function concernAsk(x: Mine, why = ""): void {
  if (document.querySelector("dialog.ask-concern[open]")) return;
  const owner = S.me?.id ?? "", key = `${owner}:${x.id}`;
  const d: Draft = drafts.get(key) ?? { owner, shift: x, kind: null, text: "", cut: false, going: null };
  d.cut = false;
  const keep = () => { drafts.set(key, d); };
  const tid = uid("concern");
  const text = h("textarea", { id: tid, dir: "auto", placeholder: " ", rows: 4, maxlength: CONCERN_MAX, oninput: (() => { d.text = text.value; keep(); fieldError(text, ""); }) as EventListener });
  text.value = d.text;
  const kinds = pills(uid("ck"), t("concernKindQ"), CONCERN_KINDS.map((k) => ({ value: k, label: t(WORD[k]) })), d.kind, (v) => { d.kind = v; keep(); fieldError(kinds, ""); });
  kinds.id = uid("ckset");
  const field = h("div", { class: "field" }, h("label", { for: tid }, t("concernText")), text);
  // no contact named for the day: the support line, so there is always someone to reach at once
  const contact = contactFact(x) ?? fact("phone", t("lgContact"), h("a", { class: "fact-link", href: SUPPORT, target: "_blank", rel: "noopener" }, t("footerSupport")));
  const said = (msg: string) => {
    box.querySelector(".ask-err")?.remove();
    box.querySelector(".ask-acts")?.before(h("p", { class: "note note-bad ask-err", role: "alert" }, msg));
  };
  // on its way, the words on the screen are the ones being sent
  const hold = (on: boolean) => { text.readOnly = on; kinds.toggleAttribute("disabled", on); };
  const sent = () => {
    const id = uid("sent");
    for (const el of [kinds, field, sendBtn, box.querySelector(".ask-err")]) el?.remove();
    contact.before(h("p", { class: "check-state", id }, icon("tick", 20), h("span", {}, t("concernSent"))));
    box.classList.add("ask-menu"); // one button left, the whole width
    shut.setAttribute("aria-describedby", id);
    shut.focus();
  };
  const send = async () => {
    const a = concernArgs(x.id, d.kind, text.value);
    if (!a.ok) {
      if (a.field === "kind") fieldError(kinds, t("concernPickKind"), kinds.querySelector("input") ?? kinds);
      else fieldError(text, t("concernNeedText"));
      return;
    }
    hold(true);
    const r = await (d.going ??= rpc("volunteer_concern", a.args).finally(() => { d.going = null; }));
    hold(false);
    if (r.ok) {
      drafts.delete(key);
      if (box.open) sent(); else if (S.me?.id === owner) announce(t("concernSent"), true);
      return;
    }
    if (S.me && S.me.id !== owner) return; // someone else is on this phone by now: never told to them
    if (sessionEnded(r)) { // the words come back once the same volunteer has signed in (concernBack)
      d.cut = true;
      closeAsk(box);
      setNote(`${t("notSent")}: ${t("vdSessionEnded")}`);
      render();
      return;
    }
    // closed on the way: it comes back with the reason, wherever they are by now
    if (box.open) said(concernWhy(r));
    else if (!S.me) d.cut = true; // signed out meanwhile: back once they have signed in
    else concernAsk(myShift(x.id) ?? x, `${t("notSent")}: ${concernWhy(r)}`);
  };
  const sendBtn = button(t("concernSend"), send, "primary", { id: "concern-send" });
  const shut = button(t("close"), () => closeAsk(box), "quiet", { id: "concern-close" });
  const box: HTMLDialogElement = dialog(t("concernBtn"), [contact, kinds, field], [sendBtn, shut], "ask-concern");
  box.addEventListener("close", () => { if (!S.me) d.cut = true; }); // shut because the session ended
  if (d.going) sendBtn.click(); // closed and opened again while it is on its way: this one waits for the same answer
  // opened by itself, the focus goes to the pop-up, not to its first link: a key meant for the page never calls anyone
  if (why) { said(why); box.tabIndex = -1; box.focus(); }
}
