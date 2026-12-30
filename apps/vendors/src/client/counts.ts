// The riders counted after a breakfast: the venue agrees to MicroMobility's number, or gives its own and says why; and
// the month's agreed numbers on one page (#counts), to print or to save. Numbers of riders only: no amount of money.

import { rpc } from "./api";
import { announce, app, busy, button, dialog, errorNote, field, t } from "./app";
import { addDays, longDate, monthTitle, num, type Iso } from "./dates";
import { clear, h, uid } from "./dom";
import { icon } from "./icons";
import { canRequest, errorKey, monthCounts, turnoutValue, type CalDay, type Count, type Mine } from "./model";

type Target = { day: Iso; mine: Mine };

/** On a past breakfast's card. An older database sends no count: nothing shows. */
export function countBlock(r: Target, after: () => void): HTMLElement | null {
  const c = r.mine.more?.count;
  if (!c) return null;
  const n = (v: number) => num(v, app.lang);
  if (c.agreed != null) return h("div", { class: "count" }, h("p", { class: "count-n" }, icon("check"), h("span", {}, t("cntAgreed", { n: n(c.agreed) }))));
  if (!c.open) return null;
  const may = canRequest(app.me!.user.role);
  if (c.counted == null && c.venue_n == null && !may) return null;
  const msg = h("div", { class: "msg" });
  const agree = c.counted != null && may ? button(t("cntAgree"), { kind: "primary", small: true, icon: "check" }) : null;
  if (agree) {
    agree.dataset.focusKey = `agree:${r.day}`;
    agree.addEventListener("click", async () => {
      clear(msg);
      busy(agree, true, t("sending"));
      const a = await rpc<Count>("vendor_count_say", { p_booking: r.mine.id, p_n: c.counted, p_agree: true });
      busy(agree, false, t("cntAgree"));
      if (a.ok) { announce(t("cntAgreed", { n: n(c.counted!) })); after(); return; }
      msg.append(errorNote(a.code));
      // The number moved, or was agreed elsewhere: the cards are read again, and the reason stays on the page.
      if (a.code === "COUNT_CHANGED" || a.code === "COUNT_CLOSED") msg.append(button(t("retry"), { small: true, onclick: after }));
    });
  }
  const own = may ? button(t(c.venue_n != null ? "cntChange" : "cntOwn"), { small: true, onclick: () => ownNumber(r, c, after) }) : null;
  if (own) own.dataset.focusKey = `count:${r.day}`;
  return h("div", { class: "count" },
    c.counted != null ? h("p", { class: "count-n" }, icon("users"), h("span", {}, t("cntCounted", { n: n(c.counted) }))) : null,
    c.venue_n != null ? h("p", { class: "b-meta" }, icon("clock"), h("span", {}, `${t("cntVenue", { n: n(c.venue_n) })}. ${t("cntWaiting")}`)) : null,
    c.venue_n != null && c.reason ? h("p", { class: "b-note" }, h("bdi", {}, c.reason)) : null,
    msg, agree || own ? h("div", { class: "actions" }, agree, own) : null);
}

function ownNumber(r: Target, c: Count, after: () => void): void {
  const dlg = dialog(t("cntTitle"));
  const count = field({ label: t("cntNumber"), name: "count", inputmode: "numeric", maxlength: 4, dir: "ltr", value: c.venue_n != null ? String(c.venue_n) : "" });
  const why = c.counted != null ? field({ label: t("cntReason"), name: "why", multiline: true, maxlength: 300, value: c.reason }) : null;
  const msg = h("div", { class: "msg" });
  const send = button(t("cntSend"), { kind: "primary", type: "submit" });
  const form = h("form", { novalidate: true },
    h("p", { class: "lede" }, longDate(r.day, app.lang)),
    c.counted != null ? h("p", { class: "count-n" }, icon("users"), h("span", {}, t("cntCounted", { n: num(c.counted, app.lang) }))) : null,
    count.wrap, why?.wrap, msg,
    h("div", { class: "actions" }, button(t("close"), { kind: "ghost", onclick: dlg.close }), send));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(msg);
    count.setError("");
    why?.setError("");
    const v = turnoutValue(count.input.value);
    if (!v.ok || v.value == null) { count.setError(t("errCount")); count.input.focus(); return; }
    if (why && v.value !== c.counted && !why.input.value.trim()) { why.setError(t("errCountReason")); why.input.focus(); return; }
    busy(send, true, t("sending"));
    const a = await rpc<Count>("vendor_count_say", { p_booking: r.mine.id, p_n: v.value, p_agree: false, p_reason: (why?.input.value || "").trim().slice(0, 300) });
    busy(send, false, t("cntSend"));
    if (!a.ok) {
      if (a.code === "COUNT_REASON" && why) { why.setError(t(errorKey(a.code))); why.input.focus(); return; }
      msg.append(errorNote(a.code));
      return;
    }
    dlg.close();
    announce(t("saved"));
    after();
  });
  dlg.body.append(form);
  count.input.focus();
}

const MONTHS = 13;
let month = "";
/** The month's breakfasts and the numbers agreed, on one page. */
export async function renderCounts(main: HTMLElement): Promise<void> {
  const me = app.me!;
  const L = app.lang;
  clear(main);
  const title = () => h("h1", {}, t("monTitle"));
  main.append(title(), h("p", { class: "loading", role: "status" }, t("loading")));
  const r = await rpc<CalDay[]>("vendor_calendar", { p_from: addDays(me.today, -395), p_to: addDays(me.today, -1) });
  clear(main);
  main.append(title());
  if (!r.ok) {
    main.append(errorNote(r.code), button(t("retry"), { onclick: () => void renderCounts(main) }));
    return;
  }
  const days = (r.data || []).filter((d) => d.mine?.status === "confirmed");
  const [y, m] = me.today.split("-").map(Number);
  const months = Array.from({ length: MONTHS }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7));
  // The page opens on the latest month with a breakfast.
  if (!months.includes(month)) month = months.find((x) => days.some((d) => d.day.startsWith(x))) || months[0];
  const id = uid("month");
  const pick = h("select", { id }, ...months.map((x) => h("option", { value: x, selected: x === month }, monthTitle(`${x}-01`, L))));
  const venue = L === "ar" && me.venue.name_ar ? me.venue.name_ar : me.venue.name;
  const out = h("section", { class: "card month" });
  const print = button(t("print"), { icon: "print", onclick: () => window.print() });
  const save = button(t("saveFile"), { icon: "save", onclick: () => saveCsv(days, venue) });
  const draw = () => {
    clear(out);
    const { rows, total } = monthCounts(days, month);
    print.hidden = save.hidden = !rows.length;
    out.append(h("h2", {}, monthTitle(`${month}-01`, L)), h("p", { class: "lede" }, venue));
    if (!rows.length) { out.append(h("p", {}, t("monNone"))); return; }
    out.append(h("table", { class: "ins-table" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("insDate")), h("th", { scope: "col" }, t("monAgreed")))),
      h("tbody", {}, ...rows.map((x) => h("tr", {}, h("th", { scope: "row" }, longDate(x.day, L)), h("td", {}, x.agreed != null ? num(x.agreed, L) : t("monNotYet"))))),
      h("tfoot", {}, h("tr", {}, h("th", { scope: "row" }, t("monTotal")), h("td", {}, h("strong", {}, num(total, L)))))));
  };
  pick.addEventListener("change", () => { month = pick.value; draw(); });
  draw();
  main.append(h("div", { class: "field month-pick" }, h("label", { for: id }, t("monMonth")), pick), out,
    h("div", { class: "actions start" }, print, save, h("a", { class: "btn btn-ghost", href: "#bookings" }, h("span", {}, t("navBookings")))));
}

/** The same table as a file a spreadsheet opens (the mark at its start keeps Arabic readable there). */
function saveCsv(days: CalDay[], venue: string): void {
  const { rows, total } = monthCounts(days, month);
  // A name that starts like a formula is kept as words.
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = [[venue, month], [t("insDate"), t("monAgreed")], ...rows.map((r) => [r.day, r.agreed ?? t("monNotYet")]), [t("monTotal"), total]];
  const url = URL.createObjectURL(new Blob([`\ufeff${lines.map((l) => l.map(cell).join(",")).join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" }));
  h("a", { href: url, download: `micromobility-${month}.csv` }).click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
