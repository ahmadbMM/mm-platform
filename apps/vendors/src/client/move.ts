// Moving a confirmed breakfast to another free Saturday: the venue picks the date and says why, and MicroMobility agrees
// to both dates in one tap. Until then the old date stays the venue's, and giving it back counts as no late cancel.

import { rpc } from "./api";
import { announce, app, busy, button, dialog, errorNote, field, t } from "./app";
import { aheadDays, loadRange } from "./calendar";
import { addDays, hijriLabel, longDate, shortDate, type Iso } from "./dates";
import { clear, h, uid } from "./dom";
import { icon } from "./icons";
import { moveDates, type Mine } from "./model";

export function openMove(r: { day: Iso; mine: Mine }, after: () => void): void {
  const me = app.me!;
  const dlg = dialog(t("moveTitle"), h("p", { class: "lede" }, longDate(r.day, app.lang)));
  const box = h("div", {}, h("p", { class: "loading", role: "status" }, t("loading")));
  dlg.body.append(box);
  let to: Iso = "";
  let typed = "";

  const load = async (): Promise<void> => {
    const a = await loadRange(me.today, addDays(me.today, aheadDays(me.tier.horizon_days)));
    if (!dlg.el.open || !app.me) return;
    clear(box);
    if (!a.ok) { box.append(errorNote(a.code), h("div", { class: "actions" }, button(t("retry"), { onclick: () => void load() }))); return; }
    const free = moveDates(a.days, r.day, app.me);
    if (!free.some((d) => d.day === to)) to = "";
    if (!free.length) { box.append(h("p", {}, t("moveNone")), h("div", { class: "actions" }, button(t("close"), { onclick: dlg.close }))); return; }
    const label = uid("move");
    const errId = `${label}-err`;
    const pickErr = h("p", { class: "field-error", id: errId });
    const picks = h("div", { class: "picks", role: "group", "aria-labelledby": label, "aria-describedby": errId });
    for (const d of free) {
      const b = h("button", { type: "button", class: "pick", "aria-pressed": d.day === to ? "true" : "false" },
        icon("check", "icon pick-on"), h("span", {}, shortDate(d.day, app.lang)), h("span", { class: "hijri" }, hijriLabel(d.day, app.lang)));
      b.addEventListener("click", () => {
        to = d.day;
        pickErr.textContent = "";
        picks.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      });
      picks.append(b);
    }
    const why = field({ label: t("moveWhy"), name: "why", multiline: true, maxlength: 300, required: true, value: typed });
    why.input.addEventListener("input", () => { typed = why.input.value; });
    const msg = h("div", { class: "msg" });
    const send = button(t("sendButton"), { kind: "primary", type: "submit" });
    const form = h("form", { novalidate: true },
      h("div", { class: "field" }, h("p", { class: "label", id: label }, t("movePick")), picks, pickErr),
      why.wrap, h("p", { class: "hint" }, t("moveStays", { date: longDate(r.day, app.lang) })), msg,
      h("div", { class: "actions" }, button(t("keepIt"), { kind: "ghost", onclick: dlg.close }), send));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      clear(msg);
      why.setError("");
      const reason = why.input.value.trim();
      if (!to) { pickErr.textContent = t("errMovePick"); picks.querySelector("button")?.focus(); return; }
      if (!reason) { why.setError(t("errMoveWhy")); why.input.focus(); return; }
      busy(send, true, t("sending"));
      const a = await rpc<number>("vendor_move", { p_booking: r.mine.id, p_day: to, p_reason: reason.slice(0, 300) });
      busy(send, false, t("sendButton"));
      if (!a.ok) {
        // The date went meanwhile: the free ones are read again, with what was typed kept.
        if (a.code === "NOT_FREE") { await load(); box.prepend(errorNote(a.code)); return; }
        msg.append(errorNote(a.code));
        return;
      }
      dlg.close();
      announce(t("resultTitle"));
      after();
    });
    box.append(form);
  };
  void load();
}
