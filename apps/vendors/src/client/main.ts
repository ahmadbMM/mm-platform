// The portal page: sign in, the forced password change, and the signed-in screens
// (#calendar, #bookings, #insights, #venue, #team for owners), plus #privacy, open to everyone.

import { post, rpc, whenMustChange, whenSignedOut } from "./api";
import { app, busy, button, deviceLang, errorNote, field, note, savedLang, setLang, t } from "./app";
import { afterBooking, dropKeptBooking, resumeBooking } from "./book";
import { renderBookings } from "./bookings";
import { invalidateCalendar, renderCalendar, resetCalendar } from "./calendar";
import { renderCounts } from "./counts";
import { mailLink, MM_EMAIL, pwWaLink } from "./contact";
import { riyadhToday } from "./dates";
import { clear, h, uid } from "./dom";
import { dropKeptFeedback, resumeFeedback } from "./feedback";
import { icon, type IconName } from "./icons";
import { renderInsights } from "./insights";
import { errorKey, westernDigits, type Me } from "./model";
import { endVisit, hasNews, onSeen } from "./news";
import { renderPrivacy } from "./privacy";
import { LANGS, type Key, type Lang } from "./strings";
import { renderTeam } from "./team";
import { workerUrl } from "./trusted";
import { clearVenueDrafts, passwordForm, renderVenue } from "./venue";

type Screen = "loading" | "signin" | "force" | "app";
let screen: Screen = "loading";
let signedOutNote = false;

const root = () => document.getElementById("app")!;

const VIEWS: { hash: string; key: Key; icon: IconName; owner?: boolean }[] = [
  { hash: "#calendar", key: "navCalendar", icon: "calendar" },
  { hash: "#bookings", key: "navBookings", icon: "list" },
  { hash: "#insights", key: "navInsights", icon: "chart" },
  { hash: "#venue", key: "navVenue", icon: "store" },
  { hash: "#team", key: "navTeam", icon: "users", owner: true },
];
const myViews = () => VIEWS.filter((v) => !v.owner || app.me?.user.role === "owner");
const currentView = () => (location.hash === "#privacy" || location.hash === "#counts" ? location.hash : myViews().some((v) => v.hash === location.hash) ? location.hash : "#calendar");

/** What was typed on the sign-in form, kept while the page redraws (a language switch). */
const draft = { login: "", password: "" };

/** vendor_me's answer, and not something else that came back as a success (an empty or foreign body). */
const isMe = (d: unknown): d is Me => !!d && typeof d === "object" && !!(d as Partial<Me>).user && !!(d as Partial<Me>).venue && !!(d as Partial<Me>).tier;

async function loadMe(): Promise<boolean> {
  const was = app.me;
  const r = await rpc<Me>("vendor_me");
  if (!r.ok || !isMe(r.data)) return false;
  // The calendar reads this beside its dates: an answer that lands after a sign-out never puts that venue back.
  if (was && app.me?.user.id !== was.user.id) return false;
  app.me = r.data;
  return true;
}
app.reloadMe = loadMe;

/** The device's day on which the page read the database's new day (nothing more to read that day). */
let checkedDay = "";
/** Not before this moment: the next read after one that failed, or that still answered the old day. */
let nextTry = 0;
let sameDay = 0;
/** The portal's today is the database's, read at sign-in. A page left open past Riyadh midnight (a venue's tablet)
 *  reads it again once the device's clock has moved to another day, so the dates, Cancel and the feedback follow the
 *  new day. A read that fails (the tablet waking before its Wi-Fi) is tried again two minutes on; one that still
 *  answers the old day (the device's clock a little ahead of the database's) five minutes on, and hourly after
 *  three of those (a clock set wrong). Answers whether today changed. */
async function freshToday(): Promise<boolean> {
  const before = app.me?.today;
  const day = riyadhToday();
  if (!before || day === before || day === checkedDay || Date.now() < nextTry) return false;
  nextTry = Date.now() + 2 * 60_000;
  if (!(await loadMe()) || !app.me) return false;
  if (app.me.today === before) {
    sameDay++;
    nextTry = Date.now() + (sameDay > 3 ? 60 : 5) * 60_000;
    return false;
  }
  checkedDay = day;
  nextTry = 0;
  sameDay = 0;
  return true;
}

/** A request or feedback cut short by a session that ended, opened again for the same login (book.ts, feedback.ts). */
function resumeKept(): void {
  resumeBooking();
  resumeFeedback(() => { invalidateCalendar(); if (screen === "app") app.render(); });
}
function dropKept(): void {
  dropKeptBooking();
  dropKeptFeedback();
  clearVenueDrafts();
}

/** The language menu, as the volunteer portal has it: a globe and a native menu of the languages (English, Arabic,
 *  Malay), each named in its own language and marked as such; its label ("Language") is in the page's own. On a phone
 *  it is the globe alone, as the header's other controls are. */
function langMenu(): HTMLElement {
  const id = uid("lang");
  const sel = h("select", { id, class: "lang" },
    ...LANGS.map((l) => h("option", { value: l.code, lang: l.code, dir: l.rtl ? "rtl" : "ltr", selected: l.code === app.lang }, l.label)));
  sel.addEventListener("change", () => {
    setLang(sel.value as Lang);
    app.render();
    document.querySelector<HTMLSelectElement>("select.lang")?.focus();
  });
  return h("div", { class: "lang-menu" },
    h("label", { class: "lang-pick", for: id }, icon("globe"), h("span", { class: "sr-only" }, t("language"))),
    sel, icon("down", "icon lang-down"));
}

/** The website's header (SiteNav): the MicroMobility mark on a white bar, then the portal's name. */
function brand(): HTMLElement {
  return h("a", { class: "brand", href: "/", "aria-label": t("homeLink") },
    h("img", { src: "/site/logo-mark-dark.png", alt: "", width: 40, height: 26 }),
    h("span", { class: "brand-name", "aria-hidden": "true" }, t("portalName")));
}

/** The header: the mark on the start side; the venue, the language and sign-out on the end. */
function header(opts: { venue?: string; signOut?: boolean }): HTMLElement {
  return h("header", { class: "bar top" }, brand(),
    h("div", { class: "bar-tools" },
      opts.venue ? h("p", { class: "venue-name" }, opts.venue) : null,
      langMenu(),
      opts.signOut ? button(t("signOut"), { kind: "ghost", small: true, icon: "signout", onclick: (e) => void signOut(e.currentTarget as HTMLButtonElement) }) : null));
}

/** The website's footer (SiteFooter), kept to the mark, a contact line and the rights line. */
function footer(): HTMLElement {
  const year = (app.me?.today || new Date().toISOString()).slice(0, 4);
  return h("footer", { class: "foot" },
    h("div", { class: "foot-in" },
      h("div", { class: "foot-brand" },
        h("span", { class: "foot-mark", role: "img", "aria-label": "MicroMobility" }),
        h("p", {}, t("appTagline"))),
      h("ul", { class: "foot-links" },
        h("li", {}, h("span", {}, `${t("footerEmail")}: `), h("a", { href: `mailto:${MM_EMAIL}`, dir: "ltr" }, icon("mail"), h("span", {}, MM_EMAIL))),
        h("li", {}, h("span", {}, `${t("footerWebsite")}: `), h("a", { href: "https://micromobility.sa", dir: "ltr", rel: "noopener" }, h("span", {}, "micromobility.sa"), icon("external"))),
        h("li", {}, h("a", { href: "#privacy", class: "foot-privacy" }, h("span", {}, t("privacyLink")))))),
    h("p", { class: "foot-bottom" }, `© ${year} ${app.lang === "ar" ? "مايكروموبيليتي" : "MicroMobility"}. ${t("footerRights")}`));
}

/** One screen: the header, the page and the footer, with the screen named for its background. */
function frame(name: Screen, top: HTMLElement, ...rest: HTMLElement[]): void {
  const r = root();
  r.dataset.screen = name;
  r.append(top, ...rest, footer());
}

async function signOut(btn: HTMLButtonElement): Promise<void> {
  // The Worker ends this session in the database (vendor_logout) and clears the cookie. When it
  // cannot be reached the cookie is still there (a reload signed the venue straight back in, on a
  // shared device too): say so and stay signed in, rather than look signed out.
  document.getElementById("signout-err")?.remove();
  busy(btn, true, t("signOut"));
  const r = await post("/api/logout");
  busy(btn, false, t("signOut"));
  if (!r.ok) {
    const err = errorNote(r.code);
    err.id = "signout-err";
    document.getElementById("main")?.prepend(err);
    return;
  }
  resetCalendar();
  app.me = null;
  dropKept();
  // A shared tablet: the next person never finds the last one's login on the form or in the forgot-password message.
  draft.login = "";
  draft.password = "";
  screen = "signin";
  app.render();
}

// --- Sign in -----------------------------------------------------------------------------------

function renderSignIn(): void {
  const r = root();
  clear(r);
  if (location.hash === "#privacy") {
    const main = h("main", { id: "main", class: "narrow" });
    frame("signin", header({}), main);
    renderPrivacy(main, true);
    return;
  }
  const login = field({ label: t("loginLabel"), name: "login", autocomplete: "username", required: true, maxlength: 200, dir: "ltr", value: draft.login });
  const pw = field({ label: t("passwordLabel"), name: "password", type: "password", autocomplete: "current-password", required: true, maxlength: 200, value: draft.password });
  login.input.addEventListener("input", () => { draft.login = login.input.value; paintForgot(); });
  pw.input.addEventListener("input", () => { draft.password = pw.input.value; });
  const eye = h("button", { type: "button", class: "icon-btn reveal", "aria-label": t("showPassword"), "aria-pressed": "false" }, icon("eye"));
  eye.addEventListener("click", () => {
    const show = pw.input.getAttribute("type") === "password";
    pw.input.setAttribute("type", show ? "text" : "password");
    eye.setAttribute("aria-pressed", String(show));
    eye.setAttribute("aria-label", show ? t("hidePassword") : t("showPassword"));
    eye.replaceChildren(icon(show ? "eyeOff" : "eye"));
  });
  // The website's password row: the field, and the show button beside it.
  const row = h("div", { class: "pwd" });
  pw.input.replaceWith(row);
  row.append(pw.input, eye);
  const msg = h("div", { class: "msg" });
  if (signedOutNote) msg.append(note("info", t("errSession")));
  const go = button(t("signInButton"), { kind: "primary", type: "submit" });
  // Forgot your password: a WhatsApp or an email to MicroMobility, the login typed in for them.
  const wa = h("a", { class: "btn btn-secondary btn-small", target: "_blank", rel: "noopener" }, h("span", {}, t("forgotWhatsApp")));
  const mail = h("a", { class: "btn btn-secondary btn-small" }, icon("mail"), h("span", {}, t("forgotEmail")));
  function paintForgot(): void {
    const body = t("forgotBody", { login: westernDigits(login.input.value.trim()) || "-" });
    wa.setAttribute("href", pwWaLink(body));
    mail.setAttribute("href", mailLink(t("forgotSubject"), body));
  }
  paintForgot();
  const forgot = h("details", { class: "forgot" },
    h("summary", {}, t("forgotPassword")),
    h("p", { class: "hint" }, t("forgotIntro")),
    h("div", { class: "actions start" }, wa, mail));
  const form = h("form", { class: "card signin", novalidate: true, "aria-labelledby": "signin-title" },
    h("img", { class: "signin-logo", src: "/site/logo-dark.png", alt: "MicroMobility", width: 36, height: 52 }),
    h("p", { class: "eyebrow" }, t("portalName")),
    h("h1", { id: "signin-title" }, t("signInTitle")),
    h("p", { class: "lede" }, t("signInIntro")),
    login.wrap, pw.wrap, msg, h("div", { class: "actions" }, go), forgot,
    h("p", { class: "hint contact" }, icon("info"), h("span", {}, t("noAccount"))));
  // the website's "Host a breakfast", for a cafe or a farm with no account yet: only while the website shows it
  void post<{ on: boolean }>("/api/host").then((r) => {
    if (r.ok && r.data?.on && form.isConnected) form.append(h("div", { class: "actions start" }, h("a", { class: "btn btn-secondary btn-small", href: "https://micromobility.sa/business#host-a-breakfast", rel: "noopener" }, h("span", {}, t("hostBreakfast")))));
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(msg);
    if (!login.input.value.trim() || !pw.input.value) { msg.append(errorNote("BAD_LOGIN")); return; }
    busy(go, true, t("signingIn"));
    const res = await post<{ must_change: boolean }>("/api/login", { login: westernDigits(login.input.value.trim()), password: pw.input.value });
    busy(go, false, t("signInButton"));
    if (!res.ok) {
      msg.append(errorNote(res.code));
      if (res.code === "TEMP_EXPIRED") forgot.open = true;
      pw.input.select();
      return;
    }
    signedOutNote = false;
    draft.login = "";
    draft.password = "";
    resetCalendar();
    if (!(await loadMe())) { msg.append(errorNote("SERVER")); return; }
    screen = res.data?.must_change || app.me!.user.must_change ? "force" : "app";
    app.render();
    if (screen === "app") resumeKept();
  });
  frame("signin", header({}), h("main", { id: "main", class: "narrow" }, form));
  if (!draft.login) login.input.focus();
}

// --- Forced password change -------------------------------------------------------------------

function renderForce(): void {
  const r = root();
  clear(r);
  // The footer's privacy notice opens here too; its Back ("#") comes back to the password form.
  if (location.hash === "#privacy") {
    const main = h("main", { id: "main", class: "narrow" });
    frame("force", header({ signOut: true }), main);
    renderPrivacy(main, true);
    return;
  }
  const form = passwordForm(true, async () => {
    await loadMe();
    screen = "app";
    location.hash = "#calendar";
    app.render();
    resumeKept();
  });
  frame("force", header({ signOut: true }), h("main", { id: "main", class: "narrow" }, form));
  form.querySelector<HTMLInputElement>("input")?.focus();
}

// --- Signed in --------------------------------------------------------------------------------

function renderApp(): void {
  const me = app.me!;
  const r = root();
  clear(r);
  const name = app.lang === "ar" && me.venue.name_ar ? me.venue.name_ar : me.venue.name;
  const view = currentView();
  const nav = h("nav", { class: "tabs", "aria-label": t("mainNav") },
    ...myViews().map((v) => h("a", { href: v.hash, class: "tab", "aria-current": v.hash === (view === "#counts" ? "#bookings" : view) ? "page" : null }, icon(v.icon), h("span", {}, t(v.key)))));
  // after its append below: the dot goes on the tab that is on the page
  window.setTimeout(paintDot, 0);
  const main = h("main", { id: "main", tabindex: "-1" });
  frame("app", header({ venue: name, signOut: true }), nav, main);
  if (view === "#bookings") void renderBookings(main);
  else if (view === "#counts") void renderCounts(main);
  else if (view === "#insights") void renderInsights(main);
  else if (view === "#venue") renderVenue(main, loadMe);
  else if (view === "#team") void renderTeam(main);
  else if (view === "#privacy") renderPrivacy(main, false);
  else void renderCalendar(main);
}

/** The green dot on My bookings: MicroMobility has answered since that page was last opened on this device. */
function paintDot(): void {
  const tab = document.querySelector<HTMLElement>('.tab[href="#bookings"]');
  if (!tab) return;
  const dot = tab.querySelector(".tab-dot");
  if (!hasNews()) dot?.remove();
  else if (!dot) tab.append(h("span", { class: "tab-dot" }, h("span", { class: "sr-only" }, t("newAnswer"))));
}
onSeen(paintDot);
/** An open page asks again for MicroMobility's answers when it comes back to the screen, and every five minutes on it. */
const NEWS_MS = 5 * 60_000;
let askedAt = Date.now();
async function askNews(least: number): Promise<void> {
  if (document.visibilityState !== "visible" || screen !== "app" || Date.now() - askedAt < least) return;
  askedAt = Date.now();
  if (await loadMe()) paintDot();
}
document.addEventListener("visibilitychange", () => void askNews(30_000));
window.setInterval(() => void askNews(NEWS_MS), 60_000);

app.render = () => {
  if (screen === "signin") renderSignIn();
  else if (screen === "force") renderForce();
  else if (screen === "app") renderApp();
  else if (bootErr) renderBootErr();
};

whenSignedOut(() => {
  if (screen === "signin" || screen === "loading") return;
  app.me = null;
  resetCalendar();
  clearVenueDrafts();
  screen = "signin";
  signedOutNote = true;
  document.querySelectorAll("dialog").forEach((d) => d.close());
  app.render();
});

// A call refused with MUST_CHANGE (the temporary password is still in use): the change comes first.
whenMustChange(() => {
  if (screen !== "app") return;
  screen = "force";
  document.querySelectorAll("dialog").forEach((d) => d.close());
  app.render();
});

afterBooking(() => {
  invalidateCalendar();
  if (screen === "app") app.render();
});

// "Skip to content" (static/index.html) goes to the page's main area. Not by its href: the hash is
// this page's router, and "#main" drew the Calendar whatever was on the screen.
document.querySelector("a.skip")?.addEventListener("click", (e) => {
  e.preventDefault();
  const main = document.getElementById("main");
  if (!main) return;
  if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
  main.focus();
});

window.addEventListener("hashchange", async () => {
  // Leaving a screen forgets what was typed on its forms (venue.ts): kept for a redraw in place only.
  clearVenueDrafts();
  endVisit();
  if (screen === "signin" || screen === "force") { app.render(); return; }
  if (screen !== "app") return;
  // Each arrival on a tab reads its dates again: MicroMobility's answers, other venues' dates and closures change behind
  // an open page. Moving around inside the calendar (focus, the month, the language) keeps what it read.
  invalidateCalendar();
  await freshToday();
  if (screen !== "app") return;
  redrawDue = false;
  app.render();
  document.getElementById("main")?.focus();
  void askNews(30_000);
});

// Back to a page left open, or a page left on screen (a venue's tablet): past midnight, the day is read again and the
// page drawn for it: never under a dialog, and never under someone typing in a form (the caret and the place in the
// form went with the redraw); then it waits for the next minute. The minute timer costs nothing until the device's
// day moves.
let redrawDue = false;
const typing = () => !!document.activeElement?.matches("main input, main textarea, main select");
function redrawOnNewDay(): void {
  if (document.visibilityState !== "visible" || screen !== "app") return;
  void freshToday().then((changed) => {
    if (changed) redrawDue = true;
    if (!redrawDue || screen !== "app" || document.querySelector("dialog[open]") || typing()) return;
    redrawDue = false;
    invalidateCalendar();
    app.render();
  });
}
document.addEventListener("visibilitychange", redrawOnNewDay);
window.setInterval(redrawOnNewDay, 60_000);

/** The portal could not open: the same page the volunteer portal shows, without a connection or with a fault on our side. */
let bootErr = "";
function renderBootErr(): void {
  clear(root());
  const off = bootErr === "NETWORK";
  const retry = button(t("retry"), { kind: "primary", icon: "again", onclick: async () => { busy(retry, true, t("retry")); await boot(); } });
  frame("loading", header({}), h("main", { id: "main", class: "narrow" },
    h("section", { class: "card boot-err", id: "boot-err" },
      h("span", { class: "boot-ic", "aria-hidden": "true" }, icon(off ? "offline" : "again")),
      h("h1", {}, t(off ? "offTitle" : "srvTitle")),
      h("p", { role: "alert" }, t(off ? "offBody" : errorKey(bootErr) === "errServer" ? "srvBody" : errorKey(bootErr))),
      retry)));
}

async function boot(): Promise<void> {
  setLang(savedLang() || deviceLang(navigator.language));
  const r = await rpc<Me>("vendor_me");
  if (r.ok && isMe(r.data)) {
    app.me = r.data;
    screen = r.data.user.must_change ? "force" : "app";
  } else if (!r.ok && r.code === "BAD_TOKEN") {
    screen = "signin";
  } else {
    // Network or server trouble (an answer that is not vendor_me's included): say so, with a way to try again.
    bootErr = r.ok ? "SERVER" : r.code;
  }
  app.render();
}

// The page kept for a load without a connection (static/sw.js), as the volunteer portal's is: the trouble card above
// with Retry then shows in place of the browser's own error page.
if ("serviceWorker" in navigator) { try { void navigator.serviceWorker.register(workerUrl(), { scope: "/" }).catch(() => undefined); } catch { /* not here */ } }


void boot();
