// The day of a shift (2026-12-30): the emergency card, "Running late", what riders ask, and the shift kept on the phone
// as it is drawn without a connection. What staff have not written is not there.

import { rpc } from "./api";
import { h } from "./dom";
import { currentLang, ksaDay, ksaToday, sessionName, t, timeLabel, whenLabel } from "./i18n";
import { icon } from "./icons";
import { keepTap, tappedAt } from "./kept";
import { briefBox, contactFact, isAhead, isToday, mapFact, roleParts, shiftDay, shiftStart, timeLine } from "./shift";
import { markWrite, myShift, noteErr, render, type Mine } from "./state";
import { button, chip, closeAsk, dateBlock, dialog, fmtPhone, iconButton, link, metaLine, nm } from "./ui";

/** What staff wrote in the page's language, else in the other one. */
const pick = (en: string | null | undefined, ar: string | null | undefined): string => ((currentLang() === "ar" ? ar || en : en || ar) ?? "").trim();

// ── Emergency: works with what the page already holds, connection or not ──
export function emergencyAsk(x: Mine): void {
  const say = pick(x.place?.say, x.place?.say_ar) || x.location || "", aid = pick(x.place?.aid, x.place?.aid_ar);
  const digits = x.contact_phone ? fmtPhone(x.contact_phone).replace(/[^\d+]/g, "") : "";
  const box: HTMLDialogElement = dialog(t("emergency"), [
    iconButton("close", t("close"), () => closeAsk(box), { class: "btn btn-icon ask-x" }),
    link(t("emAmbulance"), "tel:997", "primary", "phone", { id: "em-997", class: "btn btn-alarm" }),
    digits ? link(x.contact_name ? t("emCall", x.contact_name) : t("emCallTeam"), `tel:${digits}`, "secondary", "phone", { id: "em-contact", class: "btn btn-secondary em-call" }) : null,
    say ? h("div", { class: "em-say" }, h("p", { class: "fact-k" }, t("emSay")), h("p", { class: "em-where" }, nm(say))) : null,
    aid ? h("div", { class: "em-aid" }, icon("pin", 20), h("div", {}, h("p", { class: "fact-k" }, t("emAid")), h("p", {}, nm(aid)))) : null,
  ], [], "ask-emergency");
  // the browser's back leaves the page under it: the card goes too
  window.addEventListener("hashchange", () => closeAsk(box), { once: true });
}
export const emergencyButton = (x: Mine) => button(t("emergency"), () => emergencyAsk(x), "danger", { class: "btn btn-alarm em-open" }, "phone");

// ── Running late: from three hours before the start until they arrive ──
const LATE = [10, 20, 30];
/** The shift's start, else when volunteers may start, as volunteer_late has it. */
const startsAt = (x: Mine): number => { const at = shiftStart(x); return Number.isFinite(at) ? at : Date.parse(x.opens_at ?? ""); };
export const canBeLate = (x: Mine) => "late_min" in x && isAhead(x) && (!x.clock_in || !!x.clock_out) && tappedAt(x.id) === null && Date.now() >= startsAt(x) - 3 * 3600000;
export function lateBox(x: Mine): HTMLElement | null {
  if (!canBeLate(x)) return null;
  return h("div", { class: "late", role: "group", "aria-label": t("lateQ"), id: "late" }, h("p", { class: "late-q" }, t("lateQ")),
    h("div", { class: "late-row" }, ...LATE.map((n) =>
      button(t("lateN", n), () => setLate(x, x.late_min === n ? null : n), "secondary", { class: "btn btn-secondary late-n", "aria-pressed": x.late_min === n ? "true" : "false" }))));
}
async function setLate(x: Mine, n: number | null): Promise<void> {
  const r = await rpc<{ late_min: number | null }>("volunteer_late", { p_session: x.id, p_min: n });
  if (!r.ok) { noteErr(r); render(); return; }
  markWrite();
  (myShift(x.id) ?? x).late_min = r.data?.late_min ?? null;
  render();
}

// ── what riders ask at this place ──
export function asksBox(x: Mine): HTMLElement | null {
  const rows = (Array.isArray(x.place?.asks) ? x.place.asks : []).map((a) => ({ q: pick(a.q, a.q_ar), a: pick(a.a, a.a_ar) })).filter((a) => a.q && a.a);
  if (!rows.length) return null;
  return h("div", { class: "asks" }, h("h3", { class: "asks-h" }, t("asksTitle")),
    ...rows.map((a) => h("details", { class: "asks-one" }, h("summary", {}, h("span", {}, nm(a.q)), icon("go", 16, false)), h("p", {}, nm(a.a)))));
}

// ── the shift kept on the phone, and the work page that could not be opened ──
/** The shift can be started now, by what the page holds. */
const open = (x: Mine) => isToday(x) && !x.clock_in && Date.now() >= (Date.parse(x.opens_at ?? "") || 0) && Date.now() < Date.parse(x.closes_at);
/** "I have arrived", or the time it was tapped while it waits for a connection. */
export function arriveButton(x: Mine, onKeep: () => void, retry?: () => Promise<unknown>): HTMLElement | null {
  const at = tappedAt(x.id);
  if (at !== null) return button(t("arrKept", timeLabel(new Date(at).toISOString())), () => retry?.(), "secondary", { id: "arr-kept", class: "btn btn-secondary btn-big is-kept" }, "clock");
  return open(x) ? button(t("vdArrive"), () => { keepTap(x.id); onKeep(); }, "primary", { id: "arr-keep" }, "tick") : null;
}
/** saved: when the phone kept it; none for one the page still holds. */
export function savedCard(x: Mine, saved: string | null, retry?: () => Promise<unknown>): HTMLElement {
  const when = saved ? t("savedAt", ksaDay(saved) === ksaToday() ? timeLabel(saved) : whenLabel(saved)) : "";
  return h("section", { class: "card next today saved", id: "saved-shift", "aria-labelledby": "saved-h" },
    h("div", { class: "next-top" }, dateBlock(shiftDay(x), true),
      h("div", { class: "next-what" }, h("h2", { id: "saved-h" }, sessionName(x)), when ? h("div", { class: "chips" }, chip(when, "", "clock")) : null)),
    h("div", { class: "metas" }, timeLine(x), ...roleParts(x), !x.meet_point && x.location ? metaLine("pin", x.location) : null),
    h("div", { class: "facts-list" }, mapFact(x), contactFact(x)),
    arriveButton(x, render, retry),
    briefBox(x), asksBox(x), emergencyButton(x));
}
