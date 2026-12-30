// The breakfast calendar: a month grid on wide screens, a list of dates on phones.

import { rpc, type Result } from "./api";
import { announce, app, button, errorNote, isRtl, note, t, tn } from "./app";
import { openBooking } from "./book";
import { openFeedback } from "./feedback";
import { addDays, addMonths, addMonthsSameDay, arrowStep, CAL_SPAN, hijriLabel, hijriMonthTitle, longDate, monthGrid, monthRange, monthStart, monthTitle, num, shortDate, spans, type Iso } from "./dates";
import { clear, h } from "./dom";
import { icon, type IconName } from "./icons";
import { awaitsFeedback, cameCount, canRequest, dayStatus, limitsOf, pausedKey, reasonText, ridersKey, STATUS_KEY, venueOpen, type CalDay, type DayStatus, type Limits } from "./model";
import { licenceNote } from "./venue";

export const STATUS_ICON: Record<DayStatus, IconName> = {
  available: "open",
  requested: "clock",
  confirmed: "check",
  declined: "taken",
  cancelled: "dash",
  taken: "taken",
  closed: "closed",
  not_open: "dash",
  past: "dash",
  soon: "clock",
  far: "dash",
  quota: "dash",
  paused: "dash",
};

const state = {
  month: "" as Iso,
  days: new Map<Iso, CalDay>(),
  loadedFor: "" as Iso,
  focus: "" as Iso,
  error: "",
};

/** Opens the feedback dialog for a day's own booking; the calendar reloads after a save. */
function askFeedback(main: HTMLElement, entry: CalDay): void {
  openFeedback({ day: entry.day, mine: entry.mine!, riders: entry.booked ?? entry.riders, came: cameCount(entry) }, () => { state.loadedFor = ""; void renderCalendar(main); });
}

/** Forget everything the calendar holds (signed out): the next login, maybe another venue's, must
 *  never be shown the dates and requests read for this one, and starts on its own current month. */
export function resetCalendar(): void {
  state.month = "";
  state.days = new Map();
  state.loadedFor = "";
  state.focus = "";
  state.error = "";
}

/** Forget the loaded month (after a booking or a cancel). */
export function invalidateCalendar(): void {
  state.loadedFor = "";
}

/** The riders' number as the brief words it (so far, final). */
function ridersText(entry: CalDay): string {
  return tn(ridersKey(entry, app.me!.today), entry.riders!);
}

/** The riders count shows on the venue's own live dates (confirmed and requested). */
const showsRiders = (st: DayStatus, entry: CalDay | undefined) => (st === "confirmed" || st === "requested") && entry?.riders != null;

/** How many open Saturdays of the coming months the phone list adds after the month's own dates. */
const NEXT_OPEN = 4;
/** The calendar reads this many days past the month's end, for that rolling list. */
const AHEAD_DAYS = 70;

function statusWords(st: DayStatus, entry: CalDay | undefined): string {
  if (st === "closed" && entry?.reason) return t("closedReason", { reason: reasonText(app.lang, entry.reason) });
  if (st === "soon") return t("vTooSoon", { days: tn("days", app.me!.tier.min_lead_days) });
  return t(STATUS_KEY[st]);
}

export async function renderCalendar(main: HTMLElement): Promise<void> {
  const me = app.me!;
  if (!state.month) state.month = monthStart(me.today);
  if (!state.focus) state.focus = me.today;
  if (state.loadedFor !== state.month) {
    clear(main);
    main.append(h("p", { class: "loading", role: "status" }, t("loading")));
    const month = state.month;
    const { from, to } = monthRange(month);
    // What may be holding the venue back (a pause, its plan's monthly limit) is read again beside the dates: staff can
    // lift it while the page is open, and vendor_calendar answers dates only. A read that fails keeps what is there.
    const held = !venueOpen(me) || me.tier.max_per_month != null;
    const [r] = await Promise.all([rpc<CalDay[]>("vendor_calendar", { p_from: from, p_to: addDays(to, AHEAD_DAYS) }), held ? app.reloadMe() : null]);
    // Moved to another month while this one loaded: that month's own call draws the page. Signed out, and another venue
    // in, while it did: these are not its dates.
    if (month !== state.month || app.me?.user.id !== me.user.id) return;
    state.days = new Map();
    state.error = "";
    if (r.ok) {
      for (const d of r.data || []) state.days.set(d.day, d);
      state.loadedFor = month;
    } else {
      state.error = r.code;
      // The days were wiped: no month is loaded now, so going back to the last one reads it again
      // rather than showing this month's error there.
      state.loadedFor = "";
    }
  }
  draw(main);
}

type Nav = "prev" | "next" | "today";

/** nav: the toolbar button that moved the month, focused again on the redrawn page when no day of
 *  the grid takes the focus (Prev and Next; Today on a phone, where the grid is hidden). */
function go(main: HTMLElement, month: Iso, focus?: Iso, nav?: Nav): void {
  state.month = monthStart(month);
  state.focus = focus || (state.month === monthStart(app.me!.today) ? app.me!.today : state.month);
  void renderCalendar(main).then(() => {
    const btn = main.querySelector<HTMLButtonElement>(`.cal-grid button[data-day="${state.focus}"]`);
    if (btn && btn.offsetParent !== null && focus) btn.focus();
    else if (nav) main.querySelector<HTMLElement>(`.cal-toolbar [data-nav="${nav}"]`)?.focus();
    // The month now shown, said through the page's lasting live region: the title is built anew with every draw, and a
    // live region that arrives already holding its words is not read out.
    if (nav && !state.error) announce(`${monthTitleText()}, ${hijriMonthTitle(state.month, app.lang)}`);
  });
}

function draw(main: HTMLElement): void {
  const me = app.me!;
  const today = me.today;
  clear(main);

  const head = h(
    "div",
    { class: "page-head" },
    h("div", {}, h("h1", {}, t("calendarTitle")), h("p", { class: "lede" }, t("calendarIntro"))),
    canRequest(me.user.role) && venueOpen(me) ? button(t("bookButton"), { kind: "primary", icon: "calendar", onclick: () => openBooking() }) : null,
  );
  const limits = limitsOf(me, state.days.values());

  const title = h("div", { class: "cal-title" },
    h("h2", { id: "cal-month" }, monthTitleText()),
    h("p", { class: "hijri" }, hijriMonthTitle(state.month, app.lang)));
  const todayBtn = button(t("today"), { small: true, onclick: () => go(main, today, today, "today") });
  todayBtn.dataset.nav = "today";
  const toolbar = h(
    "div",
    { class: "cal-toolbar" },
    h("button", { type: "button", class: "icon-btn", "data-nav": "prev", "aria-label": t("prevMonth"), onclick: () => go(main, addMonths(state.month, -1), undefined, "prev") }, icon(isRtl() ? "next" : "prev")),
    title,
    h("button", { type: "button", class: "icon-btn", "data-nav": "next", "aria-label": t("nextMonth"), onclick: () => go(main, addMonths(state.month, 1), undefined, "next") }, icon(isRtl() ? "prev" : "next")),
    todayBtn,
  );

  const legend = h(
    "ul",
    { class: "legend", "aria-label": t("legend") },
    ...(["available", "requested", "confirmed", "declined", "taken", "closed", "not_open"] as DayStatus[]).map((s) =>
      h("li", { class: `chip st-${s}` }, icon(STATUS_ICON[s]), h("span", {}, t(STATUS_KEY[s])))),
  );

  main.append(head, toolbar);
  // A paused venue, a plan no longer offered or an expired food licence: the database refuses every date, so the page says it once.
  if (limits.paused) main.append(note("warn", t(pausedKey(me))));
  else { const licence = licenceNote(); if (licence) main.append(licence); }
  if (state.error) {
    main.append(errorNote(state.error), button(t("retry"), { onclick: () => { state.loadedFor = ""; void renderCalendar(main); } }));
    return;
  }
  main.append(grid(main, today, limits), list(main, today, limits), legend);
}

function monthTitleText(): string {
  return monthTitle(state.month, app.lang);
}

function grid(main: HTMLElement, today: Iso, limits: Limits): HTMLElement {
  const names = t("weekdaysShort").split(",");
  const weeks = monthGrid(state.month);
  const inMonth = (d: Iso) => d.slice(0, 7) === state.month.slice(0, 7);
  if (!inMonth(state.focus)) state.focus = inMonth(today) ? today : state.month;

  const g = h("div", { class: "cal-grid", role: "grid", "aria-labelledby": "cal-month" });
  g.append(h("div", { role: "row", class: "cal-row cal-names" }, ...names.map((n, i) => h("div", { role: "columnheader", class: i === 6 ? "sat" : "" }, n))));
  for (const week of weeks) {
    const row = h("div", { role: "row", class: "cal-row" });
    for (const day of week) {
      if (!day) { row.append(h("div", { role: "gridcell", class: "cal-cell empty" })); continue; }
      const entry = state.days.get(day);
      const st = dayStatus(day, entry, today, app.me!.tier, limits);
      const words = statusWords(st, entry);
      const riders = showsRiders(st, entry) ? ridersText(entry!) : "";
      const fb = !!entry && awaitsFeedback(day, entry.mine, today) && canRequest(app.me!.user.role);
      const label = [longDate(day, app.lang), words, riders, fb ? `${t("fbMarker")}: ${t("fbWaiting")}` : "", day === today ? t("today") : ""].filter(Boolean).join(", ");
      const btn = h(
        "button",
        {
          type: "button",
          class: `cal-day st-${st}${day === today ? " is-today" : ""}`,
          "data-day": day,
          "data-focus-key": `day:${day}`,
          tabindex: day === state.focus ? 0 : -1,
          "aria-label": label,
          onclick: () => (fb ? askFeedback(main, entry!) : activate(day, st)),
        },
        h("span", { class: "d-num" }, num(Number(day.slice(8)), app.lang)),
        h("span", { class: "d-hijri" }, hijriLabel(day, app.lang)),
        st === "not_open" ? null : h("span", { class: "d-status" }, icon(STATUS_ICON[st]), h("span", {}, t(STATUS_KEY[st]))),
        riders ? h("span", { class: "d-riders" }, icon("users"), h("span", {}, num(entry!.riders!, app.lang))) : null,
        fb ? h("span", { class: "d-feedback" }, icon("star"), h("span", {}, t("fbMarker"))) : null,
      );
      row.append(h("div", { role: "gridcell", class: "cal-cell" }, btn));
    }
    g.append(row);
  }
  g.addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement;
    const day = target.getAttribute?.("data-day");
    if (!day) return;
    let next: Iso | null = null;
    const step = arrowStep(e.key, isRtl());
    if (step) next = addDays(day, step);
    else if (e.key === "Home") next = addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay());
    else if (e.key === "End") next = addDays(day, 6 - new Date(`${day}T00:00:00Z`).getUTCDay());
    else if (e.key === "PageUp") next = addMonthsSameDay(day, -1);
    else if (e.key === "PageDown") next = addMonthsSameDay(day, 1);
    if (!next) return;
    e.preventDefault();
    if (!inMonth(next)) { go(main, next, next); return; }
    state.focus = next;
    g.querySelectorAll<HTMLButtonElement>("button[data-day]").forEach((b) => { b.tabIndex = b.dataset.day === next ? 0 : -1; });
    g.querySelector<HTMLButtonElement>(`button[data-day="${next}"]`)?.focus();
  });
  return g;
}

function activate(day: Iso, st: DayStatus): void {
  state.focus = day;
  if (st === "available" && canRequest(app.me!.user.role)) openBooking(day);
  else if (st === "requested" || st === "confirmed" || st === "declined") location.hash = "#bookings";
  else announce(`${longDate(day, app.lang)}: ${t(STATUS_KEY[st])}`);
}

function list(main: HTMLElement, today: Iso, limits: Limits): HTMLElement {
  const all = [...state.days.values()].sort((a, b) => a.day.localeCompare(b.day));
  const days = all.filter((d) => d.day.slice(0, 7) === state.month.slice(0, 7));
  // On a phone the list rolls on: the next open Saturdays of the coming months follow the month's own.
  const later = all.filter((d) => d.day.slice(0, 7) > state.month.slice(0, 7) && d.day >= today && dayStatus(d.day, d, today, app.me!.tier, limits) === "available").slice(0, NEXT_OPEN);
  const ol = h("ol", { class: "cal-list" });
  if (!days.length) ol.append(h("li", { class: "empty-row" }, t("noDatesMonth")));
  for (const entry of days) ol.append(listItem(main, entry, today, limits));
  if (!later.length) return ol;
  const id = "cal-next";
  return h("div", { class: "cal-lists" }, ol,
    h("h3", { class: "cal-next-h", id }, t("nextOpen")),
    h("ol", { class: "cal-list cal-next", "aria-labelledby": id }, ...later.map((entry) => listItem(main, entry, today, limits))));
}

function listItem(main: HTMLElement, entry: CalDay, today: Iso, limits: Limits): HTMLElement {
  const st = dayStatus(entry.day, entry, today, app.me!.tier, limits);
  // Every row's button reads the same: each is told apart by its date, for the focus after its dialog (app.ts).
  const request = button(t("requestThis"), { small: true, kind: "primary", onclick: () => openBooking(entry.day) });
  request.dataset.focusKey = `request:${entry.day}`;
  const riders = showsRiders(st, entry) ? ridersText(entry) : "";
  const fb = awaitsFeedback(entry.day, entry.mine, today) && canRequest(app.me!.user.role);
  return h(
    "li",
    { class: `cal-item st-${st}${entry.day === today ? " is-today" : ""}` },
    h("div", { class: "ci-date" }, h("strong", {}, shortDate(entry.day, app.lang)), h("span", { class: "hijri" }, hijriLabel(entry.day, app.lang))),
    h("div", { class: "ci-status" },
      h("span", { class: `chip st-${st}` }, icon(STATUS_ICON[st]), h("span", {}, statusWords(st, entry))),
      riders ? h("span", { class: "ci-riders" }, icon("users"), h("span", {}, riders)) : null),
    fb
      ? h("button", { type: "button", class: "btn btn-primary btn-small fb-marker", "data-focus-key": `fb:${entry.day}`, "aria-label": `${t("fbMarker")}: ${shortDate(entry.day, app.lang)}`, onclick: () => askFeedback(main, entry) },
        icon("star"), h("span", {}, t("fbMarker")))
      : st === "available" && canRequest(app.me!.user.role)
      ? request
      : st === "requested" || st === "confirmed" || st === "declined"
        ? h("a", { class: "btn btn-ghost btn-small", href: "#bookings" }, h("span", {}, t("navBookings")))
        : null,
  );
}

/** How far ahead the venue's dates and bookings are read: the plan's horizon (up to 730 days), and
 *  never less than the 400 days one call covers. Bookings past 400 days were not seen, so not
 *  cancellable either. */
export const aheadDays = (horizonDays: number) => Math.max(CAL_SPAN, horizonDays || 0);

/** vendor_calendar over any range: one call per 400 days at most, answered as one list in order. */
export async function calendarRange(from: Iso, to: Iso): Promise<Result<CalDay[]>> {
  const parts = await Promise.all(spans(from, to, CAL_SPAN).map(([a, b]) => rpc<CalDay[]>("vendor_calendar", { p_from: a, p_to: b })));
  const bad = parts.find((r) => !r.ok);
  if (bad) return bad;
  return { ok: true, data: parts.flatMap((r) => (r.ok && r.data) || []) };
}

/** The available dates in a range (the booking dialog's pickers). */
export async function loadRange(from: Iso, to: Iso): Promise<{ ok: true; days: CalDay[] } | { ok: false; code: string }> {
  const r = await calendarRange(from, to);
  return r.ok ? { ok: true, days: r.data } : { ok: false, code: r.code };
}
