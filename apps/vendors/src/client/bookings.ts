// My bookings: the venue's own requests, upcoming and past, with cancelling. A confirmed breakfast
// still ahead carries its brief (the ride's times, the riders booked now, who to call, the offer); a
// pending one says when MicroMobility answers and how many other venues asked for the date.

import { rpc } from "./api";
import { announce, app, busy, button, dialog, errorNote, note, t, tn } from "./app";
import { aheadDays, calendarRange, invalidateCalendar, STATUS_ICON } from "./calendar";
import { MM_PHONE, MM_PHONE_TEXT, waLink } from "./contact";
import { openFeedback, starRow } from "./feedback";
import { addDays, hijriLabel, longDate, num, type Iso } from "./dates";
import { countBlock } from "./counts";
import { clear, h, uid } from "./dom";
import { openMove } from "./move";
import { isNews, markSeen } from "./news";
import { sharePlan } from "./share";
import { icon } from "./icons";
import { arrivalWindow, awaitingFeedback, awaitsFeedback, barClasses, BOOKING_KEY, cameCount, canCancelSeries, cancellable, canRequest, clockText, commentGroups, feedbackOf, feedbackOpen, KIND_KEY, lateCancel, movable, overSeats, ratingText, reasonText, ridersKey, rideTimes, scoreText, sharedByBooking, sharedLows, sharedScores, staffNoteText, within48h, type CalDay, type Mine, type SharedRatings } from "./model";

type Row = { day: Iso; mine: Mine; riders: number | null; ride_time?: string | null; decide_by?: Iso | null; others_pending?: number | null; riders_final?: boolean | null; came: number | null } & Pick<CalDay, "booked" | "started" | "expect">;

/** The riders' shared breakfast ratings by booking id, for the screen being drawn. */
let shared = new Map<number, SharedRatings>();

const BOOKING_ICON = { pending: STATUS_ICON.requested, confirmed: STATUS_ICON.confirmed, declined: STATUS_ICON.taken, cancelled: "dash" } as const;

export async function renderBookings(main: HTMLElement): Promise<void> {
  const today = app.me!.today;
  clear(main);
  main.append(h("h1", {}, t("bookingsTitle")), h("p", { class: "loading", role: "status" }, t("loading")));
  // The calendar call is the one place a venue's own requests come from: read up to the plan's
  // horizon, 400 days a call. The riders' shared ratings come alongside; if that call fails the
  // section is simply left out.
  const [up, past, said] = await Promise.all([
    calendarRange(today, addDays(today, aheadDays(app.me!.tier.horizon_days))),
    rpc<CalDay[]>("vendor_calendar", { p_from: addDays(today, -365), p_to: addDays(today, -1) }),
    rpc<SharedRatings[]>("vendor_shared_ratings_mine"),
  ]);
  shared = said.ok ? sharedByBooking(said.data) : new Map();
  clear(main);
  main.append(h("h1", {}, t("bookingsTitle")));
  if (!up.ok || !past.ok) {
    main.append(errorNote(!up.ok ? up.code : (past as { code: string }).code), button(t("retry"), { onclick: () => void renderBookings(main) }));
    return;
  }
  const rows = (days: CalDay[]): Row[] => days.filter((d) => d.mine).map((d) => ({ ...d, mine: d.mine!, riders: d.day < today ? d.booked ?? d.riders : d.riders, came: cameCount(d) }));
  const upcoming = rows(up.data || []);
  const before = rows(past.data || []).reverse();
  // Today's breakfast sits under Upcoming, so both answers are counted.
  markSeen(rows([...(up.data || []), ...(past.data || [])]).map((r) => r.mine.more?.answered_at));
  const waiting = canRequest(app.me!.user.role) ? awaitingFeedback([...(up.data || []), ...(past.data || [])], today).length : 0;
  if (waiting) main.append(note("info", tn("fbBanner", waiting)));
  if (!canRequest(app.me!.user.role)) main.append(note("info", t("readOnlyNote")));
  main.append(section(main, t("upcoming"), upcoming, t("noUpcoming")), section(main, t("past"), before, t("noPast"),
    before.some((r) => r.mine.more?.count) ? h("a", { class: "btn btn-secondary btn-small", href: "#counts" }, icon("list"), h("span", {}, t("monTitle"))) : null));
}

function section(main: HTMLElement, title: string, rows: Row[], empty: string, tool: HTMLElement | null = null): HTMLElement {
  const id = uid("sec");
  const ul = h("ul", { class: "bookings" });
  if (!rows.length) ul.append(h("li", { class: "empty-row" }, empty));
  for (const r of rows) ul.append(card(main, r));
  return h("section", { "aria-labelledby": id }, tool ? h("div", { class: "sec-head" }, h("h2", { id }, title), tool) : h("h2", { id }, title), ul);
}

/** A card's button, told apart from the other cards' same-named ones by its date (the focus after its dialog, app.ts). */
function keyed(btn: HTMLButtonElement, key: string): HTMLButtonElement {
  btn.dataset.focusKey = key;
  return btn;
}

function card(main: HTMLElement, r: Row): HTMLElement {
  const today = app.me!.today;
  const m = r.mine;
  const role = app.me!.user.role;
  const staff = m.staff_note ? staffNoteText(app.lang, m.staff_note) : "";
  // The date it moved to: MicroMobility agreed to both in one tap, so this one is not a cancellation.
  const moved = m.status === "cancelled" && m.cancel_reason === "moved";
  const cancelNote = m.status === "cancelled"
    ? [m.cancelled_by === "mm" ? t("cancelledByMm") : "", m.late_cancel ? t("lateMark") : ""].filter(Boolean).join(" · ")
    : "";
  return h(
    "li",
    { class: `booking bs-${m.status}` },
    h("div", { class: "b-head" },
      h("div", {}, h("h3", {}, longDate(r.day, app.lang)), h("p", { class: "hijri" }, hijriLabel(r.day, app.lang))),
      h("div", { class: "b-chips" }, isNews(m.more?.answered_at) ? h("span", { class: "chip chip-new" }, t("isNew")) : null,
        h("span", { class: `chip bs-${m.status}` }, icon(moved ? "move" : BOOKING_ICON[m.status]), h("span", {}, t(moved ? "bsMoved" : BOOKING_KEY[m.status]))))),
    h("p", { class: "b-meta" }, icon(m.kind === "recurring" ? "repeat" : "calendar"), h("span", {}, t(KIND_KEY[m.kind]))),
    (m.status === "confirmed" || m.status === "pending") && r.riders != null && !(m.status === "confirmed" && r.day >= today)
      ? h("p", { class: "b-meta" }, icon("users"), h("span", {}, r.day < today && r.started != null && r.booked != null ? startedLine(r) : tn(ridersKey(r, today), r.riders)))
      : null,
    moveLine(m),
    m.status === "pending" && r.day >= today ? pendingInfo(r) : null,
    m.status === "confirmed" && r.day >= today ? brief(r) : null,
    cancelNote ? h("p", { class: `b-meta${m.late_cancel ? " b-late" : ""}` }, icon("alert"), h("span", {}, cancelNote)) : null,
    m.status === "cancelled" && m.cancel_reason && !moved
      ? h("p", { class: "b-note" }, h("strong", {}, `${t("reasonShown")}: `), m.cancel_reason === "closed" ? t("stClosed") : reasonText(app.lang, m.cancel_reason))
      : null,
    staff ? h("p", { class: "b-note" }, h("strong", {}, `${t("mmNote")}: `), staff) : null,
    m.note ? h("p", { class: "b-note" }, h("strong", {}, `${t("yourNote")}: `), m.note) : null,
    countBlock(r, () => { invalidateCalendar(); void renderBookings(main); }),
    canRequest(role) ? feedbackBlock(main, r) : feedbackGiven(r),
    ridersSaid(r),
    cancellable(r.day, m, today) && canRequest(role)
      ? h("div", { class: "actions" },
        movable(r.day, m, today) ? keyed(button(t("move"), { small: true, icon: "move", onclick: () => openMove(r, () => { invalidateCalendar(); void renderBookings(main); }) }), `move:${r.day}`) : null,
        keyed(button(t("cancel"), { kind: "danger", small: true, onclick: () => cancelDialog(main, r) }), `cancel:${r.day}`))
      : null,
  );
}

/** A date asked for in place of another, on both cards. */
function moveLine(m: Mine): HTMLElement | null {
  const to = m.more?.move_to_day;
  const from = m.more?.moves_from_day;
  const text = to ? t(m.status === "confirmed" ? "moveAsked" : "movedTo", { date: longDate(to, app.lang) })
    : from && (m.status === "pending" || m.status === "confirmed") ? t("moveInPlace", { date: longDate(from, app.lang) }) : "";
  return text ? h("p", { class: "b-meta" }, icon("move"), h("span", {}, text)) : null;
}

/** A request still waiting: when MicroMobility answers, and how many other venues want the date. */
function pendingInfo(r: Row): HTMLElement {
  const n = Number(r.others_pending) || 0;
  return h("div", { class: "b-pending" },
    r.decide_by ? h("p", { class: "b-meta" }, icon("clock"), h("span", {}, t("decideBy", { date: longDate(r.decide_by, app.lang) }))) : null,
    n > 0 ? h("p", { class: "b-meta" }, icon("users"), h("span", {}, tn("otherVenues", n))) : null);
}

/** The breakfast brief on a confirmed date still ahead: the ride's times and when riders arrive, the
 *  riders booked now, MicroMobility's number for the day, and the offer riders were promised. */
function brief(r: Row): HTMLElement {
  const v = app.me!.venue;
  const L = app.lang;
  const times = rideTimes(r.ride_time);
  const arrive = times ? arrivalWindow(times.start) : null;
  const offer = ((L === "ar" ? v.offer_ar || v.offer_en : v.offer_en || v.offer_ar) || "").trim();
  const id = uid("brief");
  const waText = `${longDate(r.day, L)} - ${L === "ar" && v.name_ar ? v.name_ar : v.name}`;
  return h("section", { class: "brief", "aria-labelledby": id },
    h("h4", { id }, t("briefTitle")),
    r.day === app.me!.today ? startedPanel(r) : null,
    h("ul", { class: "brief-list" },
      h("li", {}, icon("clock"), times
        ? h("span", {}, t("briefTimes", { gather: clockText(L, times.gather), start: clockText(L, times.start) }),
          arrive ? h("span", { class: "brief-arrive" }, ` ${t("briefArrive", { from: clockText(L, arrive[0]), to: clockText(L, arrive[1]) })}`) : null)
        : h("span", {}, t("briefNoTime"))),
      r.riders != null ? h("li", {}, icon("users"), h("span", {}, tn(ridersKey(r, app.me!.today), r.riders))) : null,
      r.expect && r.started == null ? h("li", { class: "brief-expect" }, icon("chart"), h("strong", {}, t(r.expect.fixed ? "expect" : "expectSoFar", { low: num(r.expect.low, L), high: num(r.expect.high, L) }))) : null,
      overSeats(r.riders, v.seats) ? h("li", { class: "b-late" }, icon("alert"), h("span", {}, t("overSeats", { seats: num(v.seats!, L) }))) : null,
      h("li", {}, icon("phone"), h("span", {}, `${t("briefContact")} `),
        h("a", { href: `tel:${MM_PHONE}`, dir: "ltr" }, MM_PHONE_TEXT), " · ",
        h("a", { href: waLink(waText), target: "_blank", rel: "noopener" }, t("forgotWhatsApp"))),
      h("li", {}, icon("star"), offer
        ? h("span", {}, h("strong", {}, `${t("briefOffer")} `), h("bdi", {}, offer))
        : h("span", { class: "hint" }, t("briefNoOffer")))),
    // The calendar file (the Worker's /cal/<id>.ics), with reminders two days and one day before; a pattern's dates as one file.
    h("div", { class: "actions start" },
      sharePlan(r),
      h("a", { class: "btn btn-secondary btn-small", href: `/cal/${r.mine.id}.ics?lang=${L}` }, icon("calendar"), h("span", {}, t("calAdd"))),
      r.mine.series_id != null
        ? h("a", { class: "btn btn-secondary btn-small", href: `/cal/${r.mine.id}.ics?series=1&lang=${L}` }, icon("repeat"), h("span", {}, t("calAddSeries")))
        : null));
}

const startedLine = (r: Row) => t("startedLine", { n: num(r.started!, app.lang), booked: num(r.booked!, app.lang) });

/** On the day, from the ride's start: how many riders have started, of those booked. It reads the day again every minute
 *  while the page is on the screen, and fills itself in; before the start it is empty. */
const LIVE_MS = 60_000;
let live = 0;
function startedPanel(r: Row): HTMLElement {
  const box = h("div", { class: "started" });
  const paint = (n: number | null | undefined, booked: number | null | undefined) => {
    box.hidden = n == null;
    if (n == null) return;
    clear(box);
    box.append(h("p", { class: "started-label" }, t("startedLabel")),
      h("p", { class: "started-n" }, h("strong", {}, num(n, app.lang)), booked != null ? h("span", {}, ` ${t("startedOf", { booked: num(booked, app.lang) })}`) : null));
  };
  paint(r.started, r.booked);
  window.clearInterval(live);
  // An older database has no such number: nothing to ask for.
  if (r.started === undefined) return box;
  live = window.setInterval(async () => {
    if (!box.isConnected) { window.clearInterval(live); return; }
    if (document.visibilityState !== "visible") return;
    const a = await rpc<CalDay[]>("vendor_calendar", { p_from: r.day, p_to: r.day });
    const d = a.ok && Array.isArray(a.data) ? a.data[0] : null;
    if (!d || !box.isConnected) return;
    Object.assign(r, { started: d.started, booked: d.booked, came: cameCount(d) });
    paint(d.started, d.booked);
  }, LIVE_MS);
  return box;
}

/** MicroMobility's answer to the venue's feedback, once staff have written one. */
function mmReply(text: string | null | undefined): HTMLElement | null {
  const v = (text || "").trim();
  return v ? h("p", { class: "b-note" }, h("strong", {}, `${t("fbMmReply")}: `), h("bdi", {}, v)) : null;
}

/** The feedback given, read only (a viewer's login). */
function feedbackGiven(r: Row): HTMLElement | null {
  const f = feedbackOf(r.mine);
  if (!f) return null;
  return h("div", { class: "fb-given" },
    h("p", { class: "fb-rating" }, starRow(f.rating), h("span", {}, t("fbYourRating", { rating: ratingText(app.lang, f.rating) }))),
    f.turnout != null ? h("p", { class: "b-meta" }, icon("users"), h("span", {}, t("fbRidersCame", { n: num(f.turnout, app.lang) }))) : null,
    mmReply(f.staff_reply));
}

/** After the breakfast: the button asking for feedback, or the rating given (editable while open). */
function feedbackBlock(main: HTMLElement, r: Row): HTMLElement | null {
  const today = app.me!.today;
  const after = () => { invalidateCalendar(); void renderBookings(main); };
  if (awaitsFeedback(r.day, r.mine, today)) {
    return h("div", { class: "actions fb-ask" }, keyed(button(t("fbHowDidItGo"), { kind: "primary", icon: "star", onclick: () => openFeedback(r, after) }), `fb:${r.day}`));
  }
  const f = feedbackOf(r.mine);
  if (!f) return null;
  return h("div", { class: "fb-given" },
    h("p", { class: "fb-rating" }, starRow(f.rating), h("span", {}, t("fbYourRating", { rating: ratingText(app.lang, f.rating) }))),
    f.turnout != null ? h("p", { class: "b-meta" }, icon("users"), h("span", {}, t("fbRidersCame", { n: num(f.turnout, app.lang) }))) : null,
    mmReply(f.staff_reply),
    feedbackOpen(r.day, r.mine, today)
      ? h("div", { class: "actions" }, keyed(button(t("fbEdit"), { small: true, icon: "star", onclick: () => openFeedback(r, after) }), `fb:${r.day}`))
      : null);
}

/** "What riders said": the averages out of 10 with a bar each, how many scored a part low where it has no
 *  average (sharedLows), then the comments by question. Only on a past confirmed breakfast that MicroMobility shared. */
function ridersSaid(r: Row): HTMLElement | null {
  const s = shared.get(r.mine.id);
  if (!s || r.mine.status !== "confirmed" || r.day >= app.me!.today) return null;
  const scores = sharedScores(s);
  const lows = sharedLows(s);
  const groups = commentGroups(s);
  if (!scores.length && !lows.length && !groups.length) return null;
  const id = uid("said");
  const n = Number(s.riders) || 0;
  return h("section", { class: "said", "aria-labelledby": id },
    h("h4", { id }, t("srTitle")),
    n > 0 ? h("p", { class: "b-meta" }, icon("users"), h("span", {}, tn("srRiders", n))) : null,
    scores.length
      ? h("ul", { class: "said-scores" }, ...scores.map((sc) => h("li", { class: "said-score" },
        h("span", { class: "said-label" }, t("srScore", { label: t(sc.label), score: scoreText(app.lang, sc.value) })),
        h("span", { class: "said-bar", "aria-hidden": "true" }, h("span", { class: `said-fill ${barClasses(sc.value).join(" ")}` })))))
      : null,
    lows.length
      ? h("ul", { class: "said-lows" }, ...lows.map((x) => h("li", { class: "said-low" }, tn("srLow", x.n, { label: t(x.label) }))))
      : null,
    ...groups.map((g) => h("div", { class: "said-group" },
      h("h5", {}, t(g.label)),
      h("ul", { class: "said-quotes" }, ...g.texts.map((text) => h("li", {}, h("blockquote", {}, text)))))),
    h("p", { class: "hint" }, t("srAnonymous")));
}

function cancelDialog(main: HTMLElement, r: Row): void {
  const me = app.me!;
  const m = r.mine;
  const dlg = dialog(t("cancelTitle"));
  let series = false;
  const body = dlg.body;
  body.append(h("p", { class: "lede" }, longDate(r.day, app.lang)));
  if (m.series_id && canCancelSeries(app.me!.user.role)) {
    const name = uid("scope");
    const fs = h("fieldset", { class: "modes" }, h("legend", { class: "sr-only" }, t("cancelTitle")));
    for (const [val, key] of [[false, "cancelOne"], [true, "cancelSeries"]] as const) {
      const id = uid("c");
      const input = h("input", { type: "radio", name, id, checked: series === val });
      input.addEventListener("change", () => { series = val; });
      fs.append(h("div", { class: "mode" }, input, h("label", { for: id }, h("span", {}, t(key)))));
    }
    body.append(fs);
  }
  // Inside 48 hours a reason is required and the cancel counts as late (the policy says so here).
  const late48 = within48h(r.day, m);
  if (late48) body.append(note("warn", t("late48")));
  else if (lateCancel(r.day, m, me.today, me.tier)) body.append(note("warn", t("lateWarning", { days: tn("days", me.tier.cancel_cutoff_days) })));
  if (m.status === "confirmed") body.append(h("p", { class: "hint policy" }, t("cancelPolicy")));
  const rid = uid("reason");
  const errId = `${rid}-err`;
  const reason = h("textarea", { id: rid, maxlength: 300, rows: 2, required: late48, "aria-describedby": errId });
  const reasonErr = h("p", { class: "field-error", id: errId });
  body.append(h("div", { class: "field" }, h("label", { for: rid }, late48 ? t("cancelReasonRequired") : t("cancelReason")), reason, reasonErr));
  const msg = h("div", { class: "msg" });
  const go = button(t("confirmCancel"), { kind: "danger" });
  go.addEventListener("click", async () => {
    clear(msg);
    reasonErr.textContent = "";
    reason.removeAttribute("aria-invalid");
    if (late48 && !reason.value.trim()) {
      reasonErr.textContent = t("errLateReason");
      reason.setAttribute("aria-invalid", "true");
      reason.focus();
      return;
    }
    busy(go, true, t("sending"));
    const res = await rpc<number>("vendor_cancel", { p_booking: m.id, p_reason: reason.value.slice(0, 300), p_series: series });
    busy(go, false, t("confirmCancel"));
    if (!res.ok) { msg.append(errorNote(res.code)); return; }
    const n = Number(res.data) || 0;
    invalidateCalendar();
    if (n === 0) {
      // Nothing was cancelled: the date is past (vendor_cancel takes only dates from the database's today on) or
      // MicroMobility changed it meanwhile. Said here, and the bookings are read again behind the dialog with the
      // portal's today read again too (a page left open past midnight).
      msg.append(note("error", t("errCantCancel")));
      go.disabled = true;
      await app.reloadMe();
      void renderBookings(main);
      return;
    }
    dlg.close();
    announce(tn("datesCancelled", n));
    void renderBookings(main);
  });
  body.append(msg, h("div", { class: "actions" }, button(t("keepIt"), { kind: "ghost", onclick: dlg.close }), go));
}
