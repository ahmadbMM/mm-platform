/* The Saturday Social Ride (micromobility.sa/saturday): the one page that books a Saturday ride, with a ride code
   staff give out (the owner, 2026-11-08: "people can only register for saturday social rides through a new link
   called micromobility.sa/saturday"). A valid code is needed and is enough, member or not; the booking then waits
   for staff's selection and Publish, as every Saturday booking does. In order:
   1. the landing: the next Saturday ride (saturday_rides: open, full or opening at a set time; never a count) and
      the ride code, checked before anything else (saturday_rides(code): good on which rides, with places left);
   2. the account: the booking site's own sign-up (customer_exists, customer_signup, customer_consents,
      customer_set_emergency/2) or its sign-in (customer_login, customer_pwd_state); a
      forgotten password goes through the booking app, which hands the rider back here signed in
      (?code=, customer_handoff_redeem), the ride code kept for the tab meanwhile;
   3. the details a Saturday ride asks for: date of birth and nationality every time, the rest only
      what the account is missing (an Instagram only when the account owes one), the height always (customer_profile, customer_emergency, customer_whatsapp,
      customer_fix_fields; saved with customer_set_birth_nat, customer_set_whatsapp, customer_set_socials,
      customer_set_height);
   4. the booking: which Saturday (when the code takes more than one), the group, the bike, the T-shirt size on a ride
      that asks it (sessions.ask_shirt read through list_sessions; customer_shirt, saved with customer_set_shirt before
      the booking), the review and the ride waiver (saturday_book);
   5. sent: then the booking in the app, signed in there by a one-time code (customer_handoff_create).
   The session lives in this page only, never in storage. */
(function () {
  "use strict";
  // The public anon key (the same one the booking site ships): every call is a SECURITY DEFINER
  // function that checks the session token and throttles on the server.
  // On the website's page for the form (apps/web/src/components/forms/SiteForm.tsx) the page speaks the language the
  // site's globe picked and talks to the database the website does (staging's on staging): window.MM_SITE_FORM =
  // {lang, db: {url, key}}. The page built on its own (src/page.html, for the specs) uses these.
  var SITE_FORM = window.MM_SITE_FORM || null;
  var SUPABASE_URL = (SITE_FORM && SITE_FORM.db && SITE_FORM.db.url) || "https://qpffkzmsfyilicwcsszz.supabase.co";
  var SUPABASE_KEY = (SITE_FORM && SITE_FORM.db && SITE_FORM.db.key) || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwZmZrem1zZnlpbGljd2Nzc3p6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAyNDQwODAsImV4cCI6MjEwNTgyMDA4MH0.K6qZpK0oR4MXIaFk4DRJGy-H_m6BYnJ-S31swTiHMhQ";
  var LANG_KEY = "mm-saturday-lang";
  // The ride code typed here, kept for this tab while the booking app signs the rider in (a forgotten password).
  var CODE_KEY = "mm-saturday-code";
  // The booking app: where a forgotten password is handled, and where the ticket lives. The staging website talks to the
  // staging database, so it sends riders to the booking app's staging copy, which knows its accounts and its sign-in codes
  // (rentals STAGING.md, section 2); everywhere else, the live app.
  var BOOKING_URL = location.hostname === "staging.micromobility.sa" ? "https://micromobility-staff-staging.pages.dev/" : "https://experiences.micromobility.sa/";
  // On the website the form can be drawn again without a reload (the rider goes to another page of the site and comes
  // back, and SiteForm.tsx runs this script again): the run before this one stops listening to the document and its
  // timers stop, or both runs would answer every click and key (a pop-up closed by one stayed open for the other).
  var stopper = typeof AbortController === "function" ? new AbortController() : null;
  try { if (window.MM_SATURDAY_RUN) window.MM_SATURDAY_RUN.abort(); } catch (e) {}
  window.MM_SATURDAY_RUN = stopper;
  var OWN = stopper ? { signal: stopper.signal } : false; // the document's and the window's listeners: this run's only
  function onStop(fn) { if (stopper) stopper.signal.addEventListener("abort", fn); }
  // It stops by itself too once the website has taken its page away (the rider went on to another page of the site):
  // its timers find the form gone, and neither read the rides there nor send the rider to the booking app from there.
  var formEl = document.getElementById("v-landing");
  function gone() { if (formEl && !formEl.isConnected) { if (stopper) stopper.abort(); return true; } return false; }

  var SH = window.SHARED;
  // On the website the page carries English only and its reader's language comes as a file (forms/shared/site-form.mjs,
  // as the Community form's does): its words are laid in here, before anything is painted.
  window.FORM_T = window.FORM_T || {};
  function applyPack(p) {
    if (!p || !p.lang) return;
    window.FORM_T[p.lang] = p.T || {}; SH.SITE_T[p.lang] = p.S || {};
    if (p.N) SH.PRIVACY_NOTICE[p.lang] = p.N;
    if (p.C) SH.COUNTRY_AR = p.C;
  }
  applyPack(window.MM_FORM_PACK);
  var T = window.FORM_T;
  var html = document.documentElement;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var lang = "en";

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fill(v, args) { if (args) Object.keys(args).forEach(function (k) { v = v.split("{" + k + "}").join(args[k]); }); return v; }
  function tr(key, args) { return fill((T[lang] && T[lang][key]) || key, args); }
  function site(key) { return (SH.SITE_T[lang] && SH.SITE_T[lang][key]) || SH.SITE_T.en[key] || key; }
  function langInfo(code) { for (var i = 0; i < SH.LANGS.length; i++) if (SH.LANGS[i].code === code) return SH.LANGS[i]; return SH.LANGS[0]; }
  function locale() { return langInfo(lang).locale; }
  // Arabic hours and days as the booking app writes them: "الخميس 7 يناير" with no comma after the weekday, "9 م" without
  // ":00", the ص or م never alone on the next line (the website's lib/clock.ts).
  function arTime(s) { return lang !== "ar" ? s : s.replace(/^([^\s\d،]+)،\s/, "$1 ").replace(/(\d):00(?=\s[صم])/g, "$1").replace(/(\d)\s(?=[صم](?:\s|$))/g, "$1\u00a0"); }
  // Arabic-Indic, Persian, Devanagari (hi, ne) and Bengali digits as Latin ones, as forms/shared/account.js reads them.
  function toAscii(s) { return String(s == null ? "" : s).replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); }).replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); }).replace(/[०-९]/g, function (c) { return String(c.charCodeAt(0) - 0x0966); }).replace(/[০-৯]/g, function (c) { return String(c.charCodeAt(0) - 0x09E6); }); }
  function clean(v) { return String(v == null ? "" : v).replace(/[​-‏‪-‮⁦-⁩﻿ ]/g, " ").replace(/\s+/g, " ").trim(); }
  function isolate(s) { return "⁦" + s + "⁩"; }
  // What the typed code costs on a ride (saturday_rides.code_fee, rentals 20261207140000; the user, 2026-12-07): staff
  // switch a code to Paid code and give it an amount, which a ride can change; switched off it is free. Only shown:
  // nothing is paid on this page. null = free (or a database before the column).
  function feeOf(r) { var f = r && r.code_fee != null ? Number(r.code_fee) : 0; return f > 0 ? Math.round(f * 100) / 100 : null; }
  function sar(f) { return tr("SAR {amount}", { amount: isolate(f % 1 ? f.toFixed(2) : String(f)) }); }
  function priceTxt(r) { var f = feeOf(r); return f == null ? tr("Free") : sar(f); }
  // When the typed code closes on a ride (saturday_rides.code_closed, code_closes_at, code_close_note, rentals
  // 20261224190000; the user, 2026-12-24: "add a date and time to close certain codes ... i want imc code to close every
  // thursday on 11:59 p.m."): staff give a code a closing time, every week, so long before each ride or on a date, and a
  // ride its own. A closed code is still a right code; it books nothing more on that ride. The time is null when staff hid
  // it (and from a database before the columns); the note is staff's own words once it has closed, in English and Arabic.
  function closesAt(r) { var t = r && r.code_closes_at ? Date.parse(r.code_closes_at) : NaN; return isNaN(t) ? 0 : t; }
  function closesText(r) {
    var t = closesAt(r); if (!t) return "";
    try { return arTime(new Intl.DateTimeFormat(locale(), { timeZone: "Asia/Riyadh", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(t))); }
    catch (e) { return String(r.code_closes_at); }
  }
  // A ride's start in ms, Riyadh's time: its date and the first hour of the bike pickup (0 when not known).
  function startsAt(r) {
    if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(r.session_date || "")) return 0;
    var p = pickupOf(r), t = Date.parse(r.session_date + "T" + (p ? p[0] : "09:00") + ":00+03:00");
    return isNaN(t) ? 0 : t;
  }

  /* ── Messages on fields ──────────────────────────────────────────────────
     Kept as keys, not text, so a language change repaints them in the new language. */
  var msgs = {};
  var softSeen = {}; // field -> the value to confirm that the rider has been shown there already
  function setErr(id, k, a, fromSite) { (msgs[id] = msgs[id] || {}).err = { k: k, a: a, site: !!fromSite }; paintField(id); }
  // The answer changed: what was said of it goes, and a value to confirm is asked about again.
  function clearMsg(id) { delete softSeen[id]; if (!msgs[id]) return; delete msgs[id]; paintField(id); refreshSummary(); }
  // The page's title, "Error:" first while a refused step's summary shows (GOV.UK, as the Community form). On the
  // website's page the title is that page's own: "Error:" only comes before it, and goes.
  var errPrefix = "";
  function paintTitle() {
    var now = document.title, own = SITE_FORM ? (errPrefix && now.indexOf(errPrefix) === 0 ? now.slice(errPrefix.length) : now) : tr("Saturday Social Ride | MicroMobility");
    errPrefix = errsum && errsum.on() ? tr("Error:") + " " : "";
    if (now !== errPrefix + own) document.title = errPrefix + own;
  }
  // What the button does after a soft problem: it takes the answer as typed. The email's question offers another address,
  // so its line says which of the two is kept ("Did you mean a@gmail.com? If a@smail.com is right, press the button again.").
  function goOnText(w) { return w.a && w.a.typed ? tr("If {typed} is right, press the button again.", w.a) : tr("If it is right, press the button again."); }
  // Staff's own words after a message ({en, ar}): the Arabic ones in Arabic, the English ones elsewhere, whichever there is.
  function tailOf(t) { var v = t ? (lang === "ar" ? t.ar || t.en : t.en || t.ar) : ""; return v ? " " + v : ""; }
  function paintField(id) {
    var f = document.getElementById(id); if (!f) return;
    var m = msgs[id] || {};
    f.classList.toggle("invalid", !!m.err);
    f.classList.toggle("warned", !m.err && !!m.warn);
    var e = $(".err", f), w = $(".warn", f);
    if (e) e.textContent = m.err ? (m.err.site ? fill(site(m.err.k), m.err.a) : tr(m.err.k, m.err.a)) + tailOf(m.err.tail) : "";
    if (w) w.textContent = !m.err && m.warn ? tr(m.warn.k, m.warn.a) + " " + goOnText(m.warn) : "";
    if (e && !e.id) e.id = id + "-err";
    $$("input, select, [role=radiogroup], .tick-box", f).forEach(function (c) {
      if (m.err) { c.setAttribute("aria-invalid", "true"); c.setAttribute("aria-describedby", e ? e.id : ""); }
      else { c.removeAttribute("aria-invalid"); c.removeAttribute("aria-describedby"); }
    });
    if (id === "f-email") paintEmailFix();
  }

  /* ── Language: the website's sixteen ────────────────────────────────────
     On the website's page, the one its globe picked. On the page built on its own, ?lang=, then the one last
     picked here, then the phone's; its button switches between English and Arabic. */
  function hasLang(c) { for (var i = 0; i < SH.LANGS.length; i++) if (SH.LANGS[i].code === c) return true; return false; }
  function pickLang() {
    if (SITE_FORM && hasLang(SITE_FORM.lang)) return SITE_FORM.lang;
    var q = (new URLSearchParams(location.search).get("lang") || "").toLowerCase();
    if (hasLang(q)) return q;
    try { var s = localStorage.getItem(LANG_KEY); if (hasLang(s)) return s; } catch (e) {}
    var nav = navigator.languages || [navigator.language || "en"];
    for (var i = 0; i < nav.length; i++) { var c = String(nav[i] || "").toLowerCase().split(/[-_]/)[0]; if (c === "fil") c = "tl"; if (hasLang(c)) return c; }
    return "en";
  }
  function setLang(code, save) {
    // a language the page does not carry yet (the website's page): its file first
    var P = window.MM_FORM_PACKS;
    if (code !== "en" && !T[code] && P && P.files && P.files[code]) {
      fetch(P.dir + P.files[code]).then(function (r) { return r.ok ? r.json() : null; }).then(function (p) { applyPack(p); if (!T[code]) T[code] = {}; setLang(code, save); }, function () { T[code] = {}; setLang(code, save); });
      return;
    }
    lang = code;
    html.lang = code; html.dir = langInfo(code).rtl ? "rtl" : "ltr";
    if (save) { try { localStorage.setItem(LANG_KEY, code); } catch (e) {} }
    var b = $("#lang"); if (b) { b.value = code; b.lang = code; }
    paint();
  }
  // The page on its own: the picker, every language named in its own words; the choice is kept and put in the address.
  (function buildLangs() {
    var sel = $("#lang"); if (!sel) return;
    sel.innerHTML = "";
    SH.LANGS.forEach(function (l) { var o = document.createElement("option"); o.value = l.code; o.textContent = l.label; o.lang = l.code; sel.appendChild(o); });
  })();
  if ($("#lang")) $("#lang").addEventListener("change", function () {
    var next = $("#lang").value;
    setLang(next, true);
    try { var u = new URL(location.href); u.searchParams.set("lang", next); history.replaceState(null, "", u); } catch (e) {}
  });
  function paint() {
    paintTitle();
    $$("[data-t]").forEach(function (el) { el.textContent = tr(el.getAttribute("data-t")); });
    $$("[data-t-aria]").forEach(function (el) { el.setAttribute("aria-label", tr(el.getAttribute("data-t-aria"))); });
    $$("[data-site]").forEach(function (el) { el.textContent = site(el.getAttribute("data-site")); });
    $$("[data-site-aria]").forEach(function (el) { el.setAttribute("aria-label", site(el.getAttribute("data-site-aria"))); });
    $$("[data-site-placeholder]").forEach(function (el) { el.placeholder = site(el.getAttribute("data-site-placeholder")); });
    $$("#si-other, #si-temp-a, #d-blocked-a").forEach(function (a) { a.href = handoffUrl() + (a.id === "si-other" ? "&auth=forgot" : ""); }); // si-other is Forgot password (no Google or Apple sign-in, 2026-11-09)
    $("#see-ticket-a").href = bookingsUrl(); $("#done-fallback").href = bookingsUrl();
    $("#ack-lbl").innerHTML = ackLabel();
    $("#waiver-lbl").innerHTML = esc(tr("I have read and accept the {waiver}.")).replace("{waiver}", '<button type="button" class="d-link" id="wv-open">' + esc(tr("ride waiver")) + "</button>") + ' <span class="req" aria-hidden="true">*</span>';
    buildNationalities(); buildDob(); buildCc(); buildEm(); paintWa(); paintEyes(); paintGroups();
    $$(".field").forEach(function (f) { paintField(f.id); }); refreshSummary();
    if (!$("#pv").hidden) renderNotice();
    paintLanding(); paintStep(); paintRides(); paintReview(); paintDone(); paintWho();
    if (bannerKey) showBanner(bannerKey);
  }
  function ackLabel() { return esc(site("privacyAckOpt")).replace("{0}", '<button type="button" class="d-link" id="pv-open">' + esc(site("privacyNotice")) + "</button>") + ' <span class="req" aria-hidden="true">*</span>'; }
  function handoffUrl() { return BOOKING_URL + "?handoff=saturday&lang=" + lang; }
  function bookingsUrl() { return BOOKING_URL + "?tab=bookings&lang=" + lang; }
  // Off to the booking app to sign in: the ride code waits for the way back in this tab.
  $$("#si-other, #si-temp-a, #d-blocked-a").forEach(function (a) { a.addEventListener("click", function () { if (code) { try { sessionStorage.setItem(CODE_KEY, code); } catch (e) {} } }); });

  /* ── The rides: dates and times as the page shows them ─────────────────── */
  var rides = undefined; // undefined: not read yet; [] none coming; else saturday_rides' rows, soonest first
  var ridesErr = false;
  var code = "", codeRides = null, ride = null; // the checked code, the rides it books (places left), the ride picked
  var codeMissed = null; // the soonest ride the checked code has closed on, while it still books a later one
  function dateOf(r, o) {
    if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(r.session_date || "")) return "";
    try { return arTime(new Intl.DateTimeFormat(locale(), Object.assign({ timeZone: "UTC" }, o)).format(new Date(r.session_date + "T12:00:00Z"))); }
    catch (e) { return r.session_date; }
  }
  // The bike pickup: sessions.bike_slots' "_time" ("05:45 - 06:15").
  function pickupOf(r) {
    if (!r) return null;
    var s = r.bike_slots, o = null;
    try { o = typeof s === "string" ? JSON.parse(s) : s; } catch (e) { o = null; }
    var t = o && typeof o === "object" && typeof o._time === "string" ? o._time : "";
    var p = t.split("-").map(function (x) { return x.trim(); }).filter(function (x) { return /^\d{1,2}:\d{2}$/.test(x); });
    if (!p.length) return null;
    return p.map(function (x) { return x.length === 4 ? "0" + x : x; });
  }
  // The pickup's hours as the page shows them: in Arabic "5:45 ص - 6:15 ص", else the clock's own "05:45 – 06:15".
  function hourText(x) {
    if (lang !== "ar") return x;
    try { return arTime(new Intl.DateTimeFormat(locale(), { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date("2000-01-01T" + x + ":00Z"))); }
    catch (e) { return x; }
  }
  function pickupText(p) { return "<bdi>" + esc(p.map(hourText).join(lang === "ar" ? " - " : " – ")) + "</bdi>"; }
  function meetOf(r) { var u = r && r.meet_url; return typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ""; }
  // The booking window staff set (site_content 'booking.window' = {days, at}, which anyone may read; the booking app reads
  // it the same way): a ride more than `days` ahead opens to riders on the day it comes within reach, at `at` in Riyadh's
  // time, and the database refuses a booking before then (_booking_window_guard: NOT_OPEN_YET). None set: no window.
  var bw = null, bwRead = null;
  async function loadWindow() {
    try {
      var resp = await fetch(SUPABASE_URL + "/rest/v1/site_content?select=value&key=eq.booking.window", { headers: mmKeyHeaders(SUPABASE_KEY) });
      var rows = resp.ok ? await resp.json() : null, v = Array.isArray(rows) && rows[0] ? rows[0].value : null;
      bw = v && typeof v === "object" && /^\d+$/.test(String(v.days)) ? { days: +v.days, at: /^\d{2}:\d{2}$/.test(v.at || "") ? v.at : null } : null;
      if (!resp.ok) bwRead = null; // not read: the next read of the rides asks again
    } catch (e) { bw = null; bwRead = null; }
  }
  // The day (and hour) the window opens for a ride, Riyadh's, while it is still shut; else null.
  function bwOpens(r) {
    if (!bw || !r || !/^\d{4}-\d{2}-\d{2}$/.test(r.session_date || "")) return null;
    var x = new Date(r.session_date + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - bw.days);
    var day = x.toISOString().slice(0, 10), now = new Date(Date.now() + 3 * 3600e3).toISOString();
    return day > now.slice(0, 10) || (day === now.slice(0, 10) && bw.at && now.slice(11, 16) < bw.at) ? { day: day, at: bw.at } : null;
  }
  function bookable(r) { return !!r && (r.status === "open" || r.status === "full") && !bwOpens(r); }
  // Full, no waitlist (the booking app's _sessFb): staff closed the ride as fully booked (bike_slots._fbk). Riders see it
  // said so, never "No ride open", so nobody thinks it was called off; nothing is booked on it.
  function fbkOf(r) {
    if (!r || r.status !== "closed") return false;
    var b = r.bike_slots; try { if (typeof b === "string") b = JSON.parse(b); } catch (e) { b = null; }
    return !!b && typeof b === "object" && !!b._fbk;
  }
  // When a ride opens for booking, in ms: sessions.opens_at, or the booking window when that is later; 0 when not known.
  function opensAt(r) {
    var o = r && r.opens_at ? Date.parse(r.opens_at) : NaN, w = bwOpens(r), t = w ? Date.parse(w.day + "T" + (w.at || "00:00") + ":00+03:00") : NaN;
    return Math.max(isNaN(o) ? 0 : o, isNaN(t) ? 0 : t);
  }
  // A day (and hour) in Riyadh as the page says when booking opens.
  function whenText(day, at) {
    var o = { timeZone: "Asia/Riyadh", weekday: "long", day: "numeric", month: "long" };
    if (at) { o.hour = "numeric"; o.minute = "2-digit"; }
    try { return arTime(new Intl.DateTimeFormat(locale(), o).format(new Date(day + "T" + (at || "12:00") + ":00+03:00"))); }
    catch (e) { return day + (at ? " " + at : ""); }
  }
  // When a ride opens for booking (sessions.opens_at, or the booking window when later), in Riyadh's time.
  function opensText(r) {
    var w = bwOpens(r), o = r && r.opens_at ? Date.parse(r.opens_at) : NaN;
    if (w && !(o > Date.parse(w.day + "T" + (w.at || "00:00") + ":00+03:00"))) return whenText(w.day, w.at);
    if (!r || !r.opens_at) return "";
    try { return arTime(new Intl.DateTimeFormat(locale(), { timeZone: "Asia/Riyadh", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(r.opens_at))); }
    catch (e) { return String(r.opens_at); }
  }
  // The ride the landing describes: the one picked, else the soonest that takes bookings, else the soonest coming.
  function landRide() { return ride || (rides || []).filter(bookable)[0] || (rides || [])[0] || null; }

  /* ── The landing ─────────────────────────────────────────────────────── */
  function fact(dt, dd) { return '<div class="fact"><dt>' + esc(dt) + "</dt><dd>" + dd + "</dd></div>"; }
  var STATES = { open: "Places open", full: "Waitlist only", fbk: "Fully booked", none: "No ride open", opens: "Opens soon", error: "Could not load the rides" };
  function landState() {
    if (rides === undefined) return ridesErr ? "error" : "loading";
    var r = landRide();
    if (!r) return "none";
    if (fbkOf(r)) return "fbk";
    if (!bookable(r)) return "opens";
    return r.status === "full" ? "full" : "open";
  }
  // A partner's look for its code (the user, 2026-12-22: "theme the /saturday website the same as sweat army theme after
  // entering the code"): MMXSA, the MicroMobility × Sweat Army ride of 9 Jan 2027 (rentals session 2027-01-09), wears
  // Sweat Army's black and yellow on every view once the code is accepted, with both names over the page; the code
  // refused or dropped, the page is MicroMobility's again. No words of its own: the two names are brands.
  var CODE_THEMES = { MMXSA: "sa" };
  // A look can also come from the database (saturday_rides.code_theme = saturday_codes.theme, rentals 20261222150000),
  // so a code need not be named in this public page: imc, IMC's blue and logo (IMC's code; the user, 2026-12-22:
  // "theme the /saturday website as imc theme whenever the code is used"). Only the looks drawn here are taken.
  var LOOKS = { sa: 1, imc: 1 };
  function paintTheme() {
    var db = code && ride && ride.code_theme, th = code ? (db && LOOKS[db] ? db : CODE_THEMES[code.toUpperCase()] || "") : "";
    $("#main").classList.toggle("th-sa", th === "sa");
    $("#main").classList.toggle("th-imc", th === "imc");
    $("#partner").hidden = th !== "sa";
    $("#partner-imc").hidden = th !== "imc";
  }
  // What else can be booked now (SITE_FORM.next, every word already in the page's language; the website's
  // lib/next-step.ts): its lines, and one button. The page built on its own has none.
  var NEXT = (SITE_FORM && SITE_FORM.next) || {};
  function stepHtml(x, more) {
    if (!x || !/^\/[^\/\\]/.test(x.href || "")) return "";
    return [x.line, more].filter(Boolean).join("\n").split("\n").map(function (l) { return '<span class="nx-l">' + esc(l) + "</span>"; }).filter(function (l) { return l !== '<span class="nx-l"></span>'; }).join("") +
      '<a class="d-btn ghost" href="' + esc(x.href) + '">' + esc(x.go) + "</a>";
  }
  // "No code?" under the box. `taken`: the ride the line above offers already, which is not said twice.
  function paintNoCode(on, taken) {
    var d = $("#no-code"), x = NEXT.noCode;
    d.hidden = !on || !x;
    if (d.hidden) return;
    $("summary", d).textContent = x.title;
    $(".no-code-in", d).innerHTML = (x.who ? '<p class="nx-l">' + esc(x.who) + "</p>" : "") + '<div class="nx">' + stepHtml(x.join) + "</div>" +
      (x.ride && x.ride.href !== taken ? '<div class="nx">' + stepHtml(x.ride) + "</div>" : "");
  }
  function paintLanding() {
    paintTheme();
    var r = landRide(), eb = $("#eyebrow");
    eb.textContent = tr("MicroMobility community") + (dateOf(r, { day: "numeric" }) ? " · " + dateOf(r, { day: "numeric", month: "short", year: "numeric" }) : "");
    var f = "";
    if (r) {
      f += fact(tr("Date"), esc(dateOf(r, { weekday: "long", day: "numeric", month: "long" })));
      var p = pickupOf(r); if (p) f += fact(tr("Bike pickup"), pickupText(p));
      var m = meetOf(r); if (m) f += fact(tr("Meeting point"), '<a class="d-link" href="' + esc(m) + '" target="_blank" rel="noopener">' + esc(tr("Open in Maps")) + "</a>");
      // Before a code is typed the date is the next ride's: a coming ride with a name of its own (a partner's) has its date
      // under it, so its riders do not take the sooner date for theirs (the user, 2026-12-30: "show that sweat army is on
      // 9 jan not 2 jan"). Once a code is accepted the date above is its own ride's.
      if (!code) (rides || []).forEach(function (x) {
        var name = clean(x.title);
        if (name && x.session_id !== r.session_id && x.session_date > r.session_date) f += fact(name, esc(dateOf(x, { weekday: "long", day: "numeric", month: "long" })));
      });
    }
    f += newRoute(r) ? fact(tr("Routes"), esc(tr("New route"))) : fact(tr("Routes"), esc(tr("Beginners 20 km to the Jeddah Yacht Club")) + "<br>" + esc(tr("Intermediates 40 km to just before the Marine Sciences roundabout")));
    var lf = code ? feeOf(ride) : null;
    f += fact(tr("Cost"), esc(lf == null ? tr("Free · helmet comes with the bike") : tr("SAR {amount} · helmet comes with the bike", { amount: isolate(lf % 1 ? lf.toFixed(2) : String(lf)) })));
    $("#facts").innerHTML = f;

    // Never a number of places or bookings: open, full (the waitlist), opening later, none.
    var state = landState(), st = $("#state"), note = $("#land-notice");
    st.className = "chip state st-" + state;
    st.innerHTML = state === "loading" ? '<span class="mm-ring" aria-hidden="true"></span>' + esc(tr("Loading...")) :
      '<svg aria-hidden="true"><use href="#' + (state === "open" || state === "full" ? "i-open" : "i-stop") + '"/></svg>' + esc(tr(STATES[state]));
    var n = null;
    if (state === "full") n = ["This ride is full.", "Book now to join its waitlist. If a place opens, it goes to the waitlist in order."];
    else if (state === "fbk") n = ["See you next Saturday", ""];
    else if (state === "none") n = ["No Saturday ride is open for booking right now.", "Check back soon for the next ride."];
    else if (state === "opens") n = ["Booking opens {when}.", ""];
    else if (state === "error") n = [net(), ""];
    note.hidden = !n;
    if (n) { $(".notice-h", note).textContent = tr(n[0], { when: opensText(r) }); $(".notice-p", note).textContent = n[1] ? tr(n[1]) : ""; }
    var go = $("#go");
    if (!busy) go.disabled = state === "loading" || state === "none" || state === "opens" || state === "fbk";
    $("#go-label").textContent = state === "error" ? tr("Try again") : tr("Continue");
    $("#f-code").hidden = state === "none" || state === "opens" || state === "fbk";
    var nx = $("#land-next"), nxHtml = n && state !== "error" ? stepHtml(NEXT.full) : "";
    nx.hidden = !nxHtml; nx.innerHTML = nxHtml;
    paintNoCode(!$("#f-code").hidden && !code && state !== "loading" && state !== "error", nxHtml ? NEXT.full.href : "");
    watchOpens();
  }
  $("#code").addEventListener("input", function () { clearMsg("f-code"); });
  $("#land-form").addEventListener("submit", function (e) { e.preventDefault(); hideBanner(); if (!busy) checkCode(); });
  // The code first, before any account is made (a valid code is needed and is enough): which rides it books.
  async function checkCode() {
    if (rides === undefined && ridesErr) { loadRides(); return; }
    var c = toAscii(clean($("#code").value)).replace(/\s+/g, ""); // a code typed with Arabic-Indic, Persian, Devanagari or Bengali digits
    if (!c) { setErr("f-code", "Enter your ride code"); focusField("f-code"); return; }
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(c)) { setErr("f-code", "That code doesn't work. Check the code you were given."); focusField("f-code"); return; }
    setLoading("#go", true);
    var r;
    try { r = await rpc("saturday_rides", { p_code: c }); } finally { setLoading("#go", false); }
    if (r.error) {
      if (/RATE_LIMITED/.test(errText(r.error))) { setErr("f-code", "Too many wrong codes. Wait a few minutes, then try again."); focusField("f-code"); }
      else showBanner(NET);
      paintLanding(); return;
    }
    var list = Array.isArray(r.data) ? r.data : [];
    rides = list;
    var good = list.filter(function (x) { return x.code_ok; }), ready = good.filter(function (x) { return x.code_open && bookable(x); });
    if (!ready.length) {
      var later = good.filter(function (x) { return x.code_open && !bookable(x); })[0];
      // The soonest ride the code is good on comes first: closed there (its time has passed), the page says so, not
      // when a later ride opens nor that its places are taken.
      if (good.length && good[0].code_closed) codeClosed(good[0]);
      else if (later) setErr("f-code", "Booking opens {when}.", { when: opensText(later) });
      else if (good.length) setErr("f-code", "This code's places are all booked.");
      else setErr("f-code", "That code doesn't work. Check the code you were given.");
      code = ""; codeRides = null; ride = null; codeMissed = null; paintLanding(); focusField("f-code"); return;
    }
    code = c; codeRides = ready; ride = ready[0];
    // The code has closed on a sooner ride and books a later one: the steps say which ride this is.
    codeMissed = good.filter(function (x) { return x.code_closed && x.session_date < ready[0].session_date; })[0] || null;
    paintLanding();
    if (acct) { await enterDetails(); return; }
    openAccount("ask");
  }

  // The code's time has passed on this ride: under the code box, with the time unless staff hid it, then staff's own words.
  function codeClosed(r) {
    var when = closesText(r);
    if (when) setErr("f-code", "Booking with this code closed {when}.", { when: when });
    else setErr("f-code", "Booking with this code has closed.");
    var en = clean(r && r.code_close_note), ar = clean(r && r.code_close_note_ar);
    if (en || ar) { msgs["f-code"].err.tail = { en: en, ar: ar }; paintField("f-code"); }
  }

  /* ── Views and steps ─────────────────────────────────────────────────── */
  var view = "landing", step = 1;
  var STEP_TITLES = { 1: "Your account", 2: "Your details", 3: "Book your place" };
  // The phone's Back button, on the steps, is the page's own Back (as in the booking app): one entry in the browser's
  // history while the steps are open, taken out again when the page itself goes back to the ride or the booking is sent.
  // histIn: that entry is this page's and is the current one; histSkip: a step back this page asked for, not the rider.
  var histIn = false, histSkip = 0;
  // The browser puts an entry's scroll back once a step back is done, after the page has gone to its own top: the booking
  // sent opened part-way down, where the landing had been. The landing's entry does not while the steps are open; an entry
  // takes its mode over from the one before it, so the steps' own (and the site's next pages) keep the browser's.
  function scrollMode(m) { try { history.scrollRestoration = m; } catch (e) {} }
  function histPush() { if (histIn) return; scrollMode("manual"); try { history.pushState({ mmSaturday: 1 }, ""); histIn = true; } catch (e) {} scrollMode("auto"); }
  function histDrop() { if (!histIn) return; histIn = false; histSkip++; try { history.back(); } catch (e) { histSkip--; } }
  window.addEventListener("popstate", function () {
    setTimeout(function () { if (!histIn) scrollMode("auto"); }, 300); // on the landing's entry again, once the browser has looked at it
    if (histSkip) { histSkip--; return; }
    if (!histIn || gone()) return;
    histIn = false;
    // An open pop-up (the notice, the waiver, the country search of forms/shared/country-search.js) is what Back closes:
    // the step stays.
    var px = document.querySelector(".cpk-back .cpk-x");
    if (view === "steps" && (px || openModal)) { histPush(); if (px) px.click(); else closeModal(); return; }
    if (view !== "steps" || busy) { if (view === "steps") histPush(); return; } // a call is out: the step stays
    closeModal(); hideBanner();
    if (step === 1 && accPanel !== "ask") { histPush(); setTab("ask"); var h = $("#st-title"); if (h) h.focus({ preventScroll: true }); window.scrollTo(0, 0); return; }
    backToLanding();
  }, OWN);
  function showView(v) {
    if (v === "steps") histPush(); else { histDrop(); if (errsum) errsum.hide(); } // off the steps, their summary and the title's "Error:" go
    view = v;
    $("#v-landing").hidden = v !== "landing";
    $("#v-steps").hidden = v !== "steps";
    $("#v-done").hidden = v !== "done";
    window.scrollTo(0, 0);
  }
  function goStep(n) {
    if (n === 3) DDRAFT.clear(); // the details are on the account now
    if (errsum) errsum.hide();
    step = n;
    showView("steps");
    $$(".step").forEach(function (s) { s.hidden = +s.getAttribute("data-step") !== n; });
    paintStep();
    var h = $("#st-title"); if (h) h.focus({ preventScroll: true });
  }
  function paintStep() {
    $$(".steps li").forEach(function (li, i) { li.className = i < step ? "on" : ""; });
    $("#st-n").textContent = tr("Step {n} of 3", { n: step });
    $("#st-title").textContent = tr(STEP_TITLES[step]);
    paintFee();
  }
  // Once the code is accepted, a paid code's price stays under the step's title (for the ride picked).
  function paintFee() {
    var el = $("#st-fee"); if (!el) return;
    var f = code ? feeOf(ride) : null;
    el.hidden = f == null;
    el.textContent = f == null ? "" : tr("Price with your code: {price}", { price: sar(f) });
    paintClose();
  }
  // With it: the sooner ride the code has closed on, when this booking is for a later one, and when the code closes on
  // the ride picked (a time still to come, before the ride starts; none when staff hid it).
  function paintClose() {
    var a = $("#st-shut"), b = $("#st-close"); if (!a || !b) return;
    var miss = code && ride && codeMissed && codeMissed.session_date < ride.session_date ? codeMissed : null;
    a.hidden = !miss;
    a.textContent = miss ? tr("This code has closed for {closed}. You are booking {ride}.", { closed: dateOf(miss, { weekday: "long", day: "numeric", month: "long" }), ride: dateOf(ride, { weekday: "long", day: "numeric", month: "long" }) }) : "";
    var t = code ? closesAt(ride) : 0, st = startsAt(ride), on = t > Date.now() && (!st || t <= st);
    b.hidden = !on;
    b.textContent = on ? tr("Booking with this code closes {when}.", { when: closesText(ride) }) : "";
  }
  function backToLanding() { showView("landing"); paintLanding(); }
  // On the sign-in or sign-up fields, Back goes to the account question; on the question, to the ride.
  $("#back-land").addEventListener("click", function () {
    if (step === 1 && accPanel !== "ask") { setTab("ask"); var h = $("#st-title"); if (h) h.focus({ preventScroll: true }); window.scrollTo(0, 0); return; }
    backToLanding();
  });

  /* ── Banner ─────────────────────────────────────────────────────────── */
  var bannerKey = null;
  function showBanner(k) {
    if (k === NET) k = net();
    bannerKey = k;
    $("#banner .banner-text").textContent = k.indexOf("site:") === 0 ? site(k.slice(5)) : tr(k);
    // Under the Book button of a long step it would open above the screen, unseen: the page goes to it.
    var b = $("#banner"), was = b.hidden;
    b.hidden = false;
    if (was) { var at = b.getBoundingClientRect(); if (at.top < 0 || at.bottom > (window.innerHeight || document.documentElement.clientHeight)) b.scrollIntoView({ block: "center" }); }
  }
  function hideBanner() { bannerKey = null; $("#banner").hidden = true; }
  $("#banner .banner-close").addEventListener("click", hideBanner);
  var SITE_TOO_MANY = "site:errTooManyTries";
  var NET = "Something went wrong on our side. Try again in a minute.";
  // A lost connection and our own trouble are said apart, in the two sentences every site has (packages/net-words): LOST when
  // the phone says it has no connection or the last call never left it, NET for everything else, a wait of 20 s included.
  var LOST = "No connection. Check your internet and try again.", noSignal = false;
  function net() { return noSignal || navigator.onLine === false ? LOST : NET; }

  /* ── The database ───────────────────────────────────────────────────── */
  // One RPC with the public key: {data} when it answered, {error} when it refused or never answered.
  async function rpc(fn, body) {
    // A stalled connection is given up after 20 s (the browser's own limit is one to five minutes, the button dead
    // all that time): it answers as a lost one does, while its answer is awaited and while that answer comes in, and
    // says so (slow), so that what follows does not wait another 20 s each for the same connection.
    var ctl = typeof AbortController === "function" ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : 0;
    try {
      var resp = await fetch(SUPABASE_URL + "/rest/v1/rpc/" + fn, {
        method: "POST",
        headers: mmKeyHeaders(SUPABASE_KEY, { "Content-Type": "application/json" }),
        body: JSON.stringify(body),
        signal: ctl ? ctl.signal : undefined
      });
      noSignal = false;
      var data = null; try { data = await resp.json(); } catch (e) { if (ctl && ctl.signal.aborted) throw e; }
      return resp.ok ? { data: data } : { error: data || { message: "HTTP " + resp.status } };
    } catch (err) { noSignal = !(ctl && ctl.signal.aborted); return { error: { message: "network", slow: !noSignal } }; }
    finally { clearTimeout(tm); }
  }
  function errText(e) { return e ? String((e.code || "") + " " + (e.message || "") + " " + (e.details || "") + " " + (e.hint || "")) : ""; }
  function absent(e) { return !!e && (e.code === "PGRST202" || /could not find the function/i.test(String(e.message || ""))); }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36); } // the booking site's own ids
  var busy = false;
  function setLoading(btn, on) { busy = on; if (on) $(btn).setAttribute("aria-busy", "true"); else $(btn).removeAttribute("aria-busy"); $(btn).disabled = on; }

  async function loadRides() {
    ridesErr = false; rides = undefined; paintLanding();
    if (!bwRead) bwRead = loadWindow(); // once, beside the first read of the rides
    var r = (await Promise.all([rpc("saturday_rides", { p_code: null }), bwRead]))[0];
    if (r.error) { ridesErr = true; rides = undefined; }
    else rides = Array.isArray(r.data) ? r.data : [];
    paintLanding();
    return rides;
  }
  // A ride that opens later is read again once its time has come, then every minute until the database has opened it
  // (_sessions_tick, every five minutes; until then it is not listed, so the landing keeps it meanwhile), and when the
  // page is seen again: the landing never stays on "Booking opens" with no way on.
  var reTimer = null;
  function watchOpens() {
    clearTimeout(reTimer); reTimer = null;
    var st = landState();
    // Fully booked with no waitlist: read again when the next listed ride opens (and every five minutes), so the
    // landing moves on to it without a reload.
    if (st === "fbk") {
      var nx = (rides || []).filter(function (x) { return !fbkOf(x) && !bookable(x) && opensAt(x) > 0; })[0];
      var w2 = nx ? opensAt(nx) - Date.now() : 0;
      reTimer = setTimeout(rereadRides, w2 > 0 ? Math.min(w2 + 5000, 300e3) : nx ? 60e3 : 300e3);
      return;
    }
    if (st !== "opens") return;
    var wait = opensAt(landRide()) - Date.now();
    reTimer = setTimeout(rereadRides, wait > 0 ? Math.min(wait + 5000, 864e5) : 60e3);
  }
  async function rereadRides() {
    clearTimeout(reTimer); reTimer = null;
    if (gone()) return;
    if (busy || view !== "landing") { watchOpens(); return; }
    var was = landState() === "opens" ? landRide() : null, r = await rpc("saturday_rides", { p_code: null });
    if (busy || view !== "landing") { watchOpens(); return; }
    var list = !r.error && Array.isArray(r.data) ? r.data : null;
    if (list && !(was && Date.now() < opensAt(was) + 6 * 60e3 && !list.some(function (x) { return x.session_id === was.session_id; }))) rides = list;
    paintLanding();
  }
  document.addEventListener("visibilitychange", function () {
    var st = gone() ? "" : landState();
    if (document.visibilityState === "visible" && (st === "opens" || st === "none" || st === "fbk")) rereadRides();
  }, OWN);
  onStop(function () { clearTimeout(reTimer); clearTimeout(autoTimer); });

  /* ── Nationality: Saudi Arabia first and again in its alphabetical place (the owner, 2026-10-05) ── */
  function selOnce(cur) { var done = false; return function (v) { if (done || v !== cur) return false; return (done = true); }; }
  // A country in the page's language, as the dial-code lists name theirs: Arabic from the booking site's own list, the
  // other languages from the browser (Intl.DisplayNames by the country's code), English where neither knows it.
  var NAT_ISO = {}; SH.NATIONALITIES.forEach(function (x) { NAT_ISO[x[1]] = x[0]; });
  function natLabel(name) {
    if (lang === "en") return name;
    if (lang === "ar") return SH.COUNTRY_AR[name] || name;
    return NAT_ISO[name] ? regionName(NAT_ISO[name], name) : name;
  }
  function buildNationalities() {
    var sel = $("#nat"), cur = sel.value;
    var all = SH.NATIONALITIES.map(function (x) { return x[1]; }), on = selOnce(cur);
    try { all.sort(function (a, b) { return natLabel(a).localeCompare(natLabel(b), lang); }); } catch (e) { all.sort(); }
    sel.innerHTML = '<option value="">' + esc(tr("Choose your nationality")) + "</option>" +
      ["Saudi Arabia"].concat(all).map(function (n) { return '<option value="' + esc(n) + '"' + (on(n) ? " selected" : "") + ">" + esc(natLabel(n)) + "</option>"; }).join("");
    sel.classList.toggle("ph", !sel.value);
  }
  $("#nat").addEventListener("change", function () { this.classList.toggle("ph", !this.value); clearMsg("f-nat"); });

  /* ── Date of birth: day / month / year, the site's rule (never in the future, nobody under five) ── */
  // Riyadh is UTC+3 all year, so its day is plain arithmetic, not Intl's "en-CA" layout: an iPhone on
  // iOS 17.2 laid that out as 10/27/2026, which left the Year list empty and refused every send (2026-10-27).
  function todayKsa() { return new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); }
  function dobMax() { var p = todayKsa().split("-"); return (+p[0] - 5) + "-" + p[1] + "-" + p[2]; }
  function monthNames() {
    try { var f = new Intl.DateTimeFormat(locale(), { month: "long" }); var out = []; for (var i = 0; i < 12; i++) out.push(f.format(new Date(2000, i, 1))); return out; }
    catch (e) { return ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]; }
  }
  function buildDob() {
    var ds = $("#birth-d"), ms = $("#birth-m"), ys = $("#birth-y");
    var d = +ds.value || 0, m = +ms.value || 0, y = +ys.value || 0;
    var mx = dobMax().split("-").map(Number);
    var yMax = mx[0], yMin = mx[0] - 94;
    var mMax = y === mx[0] ? mx[1] : 12;
    if (m > mMax) m = 0;
    var dim = y && m ? new Date(y, m, 0).getDate() : 31, dMax = (y === mx[0] && m === mx[1]) ? mx[2] : 31;
    // a day the month does not have is cleared, never moved to the month's last day (a birth date silently off by a
    // day or more): the required check then asks for it again
    if (d > dim) d = 0;
    if (d > dMax) d = 0;
    var yrs = '<option value="">' + esc(site("dobYear")) + "</option>";
    for (var yy = yMax; yy >= yMin; yy--) yrs += '<option value="' + yy + '"' + (yy === y ? " selected" : "") + ">" + yy + "</option>";
    ys.innerHTML = yrs;
    ms.innerHTML = '<option value="">' + esc(site("dobMonth")) + "</option>" + monthNames().map(function (n, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === m ? " selected" : "") + (i + 1 > mMax ? " disabled" : "") + ">" + esc(n) + "</option>"; }).join("");
    var days = '<option value="">' + esc(site("dobDay")) + "</option>";
    for (var dd = 1; dd <= dim; dd++) days += '<option value="' + dd + '"' + (dd === d ? " selected" : "") + (dd > dMax ? " disabled" : "") + ">" + dd + "</option>";
    ds.innerHTML = days;
    [ds, ms, ys].forEach(function (s) { s.classList.toggle("ph", !s.value); });
  }
  function birthValue() {
    var d = +$("#birth-d").value, m = +$("#birth-m").value, y = +$("#birth-y").value;
    return d && m && y ? y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0") : "";
  }
  function setBirth(iso) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) putBirth(iso.split("-").map(Number));
  }
  // Year, month and day together, in that order, the lists drawn again after each: a day is there to pick only once its
  // month is, and one not given is emptied, never left from the date the boxes held.
  function putBirth(b) { ["#birth-y", "#birth-m", "#birth-d"].forEach(function (s, i) { $(s).value = b[i] ? String(b[i]) : ""; buildDob(); }); }
  ["#birth-d", "#birth-m", "#birth-y"].forEach(function (s) { $(s).addEventListener("change", function () { buildDob(); clearMsg("f-birth"); }); });
  function ageAt(iso) {
    var p = iso.split("-").map(Number), t = todayKsa().split("-").map(Number);
    var a = t[0] - p[0]; if (t[1] < p[1] || (t[1] === p[1] && t[2] < p[2])) a--; return a;
  }

  /* ── Phone: country code + number, E.164 out, Google's libphonenumber mobile patterns (the same
     rules file the booking site's staff check reads). ─────────────────────────────────────── */
  var RULES = SH.PHONE_RULES, reCache = {};
  var CC_DIGITS = {}; SH.COUNTRY_CODES.forEach(function (x) { CC_DIGITS[x[0].slice(1)] = true; });
  var dn = {};
  function regionName(iso, fallback) {
    try {
      if (!(lang in dn)) dn[lang] = (window.Intl && Intl.DisplayNames) ? new Intl.DisplayNames([lang], { type: "region", fallback: "none" }) : null;
      return (dn[lang] && dn[lang].of(iso)) || fallback;
    } catch (e) { return fallback; }
  }
  function ccName(x) {
    if (lang === "en") return x[2];
    if (x[1] === "US") return regionName("US", "USA") + " / " + regionName("CA", "Canada");
    if (lang === "ar" && SH.COUNTRY_AR[x[2]]) return SH.COUNTRY_AR[x[2]];
    return regionName(x[1], x[2]);
  }
  // The list: the Gulf first, then every country by name, Saudi Arabia again in its place; never Israel (sync-shared checks).
  function ccList() {
    var gulf = SH.COUNTRY_CODES.slice(0, 6), rest = SH.COUNTRY_CODES.slice(6).concat(SH.COUNTRY_CODES.filter(function (x) { return x[1] === "SA"; })).map(function (x) { return { x: x, n: ccName(x) }; });
    try { rest.sort(function (a, b) { return a.n.localeCompare(b.n, lang); }); } catch (e) {}
    return gulf.map(function (x) { return { x: x, n: ccName(x) }; }).concat(rest);
  }
  // The code and the country's name only: no flag emoji (the owner's rule, no emoji anywhere), as the booking app's picker.
  var PK = { sel: "#cc", code: "#cc-code", input: "#phone" };
  var WPK = { sel: "#wacc", code: "#wacc-code", input: "#wa" };
  function buildCc() { buildCcOne(PK); buildCcOne(WPK); }
  function buildCcOne(pk) {
    var sel = $(pk.sel), cur = sel.value || "SA+966", on = selOnce(cur);
    sel.innerHTML = ccList().map(function (o) { var v = o.x[1] + o.x[0]; return '<option value="' + v + '" data-iso="' + o.x[1] + '" data-cc="' + o.x[0] + '"' + (on(v) ? " selected" : "") + ">" + esc(o.n) + " (" + o.x[0] + ")</option>"; }).join("");
    if (!sel.value) sel.value = "SA+966";
    ccFace(pk);
  }
  function ccFace(pk) {
    var o = $(pk.sel).selectedOptions[0]; if (!o) return;
    $(pk.code).textContent = o.getAttribute("data-cc");
  }
  function ccDigits(pk) { var o = $(pk.sel).selectedOptions[0]; return o ? o.getAttribute("data-cc").slice(1) : "966"; }
  function setCcDigits(k, pk) { var o = $$(pk.sel + " option").filter(function (x) { return x.getAttribute("data-cc") === "+" + k; })[0]; if (o) { $(pk.sel).value = o.value; ccFace(pk); } }
  function ccOf(d) { for (var n = 1; n <= 3 && n <= d.length; n++) if (CC_DIGITS[d.slice(0, n)]) return d.slice(0, n); return ""; }
  function mobileOk(cc, nat) {
    var list = RULES[cc]; if (!list) return true;
    return list.some(function (r) { var re = reCache[r[0]] || (reCache[r[0]] = new RegExp("^(?:" + r[1] + ")$")); return r[2].indexOf(nat.length) >= 0 && re.test(nat); });
  }
  function ccIncluded(d, ccd) {
    if (!ccd || d.indexOf(ccd) !== 0) return false;
    var nat = d.slice(ccd.length);
    if (RULES[ccd]) { if (mobileOk(ccd, d)) return false; if (mobileOk(ccd, nat)) return true; }
    return d.length >= 11 && nat.length >= 8;
  }
  function onPhoneInput(pk, e) {
    var el = $(pk.input), raw = toAscii(el.value).trim(), d = raw.replace(/\D/g, "");
    var ccd = ccDigits(pk), intl = raw[0] === "+" || d.slice(0, 2) === "00", plus = false;
    if (d.slice(0, 2) === "00") d = d.slice(2);
    if (intl) {
      if (d.indexOf(ccd) !== 0) { var k = ccOf(d); if (k) { setCcDigits(k, pk); ccd = k; } }
      if (d.indexOf(ccd) === 0) d = d.slice(ccd.length); else plus = true;
    } else if (ccIncluded(d, ccd)) d = d.slice(ccd.length);
    d = d.slice(0, 15);
    var g = ccd === "966" && d[0] === "5" ? [2, 5] : [3, 6];
    var out = d.length > g[1] ? d.slice(0, g[0]) + " " + d.slice(g[0], g[1]) + " " + d.slice(g[1]) : d.length > g[0] ? d.slice(0, g[0]) + " " + d.slice(g[0]) : d;
    var nv = (plus ? "+" : "") + out;
    if (nv === el.value) return;
    // The caret stays where the rider was typing (a digit fixed in the middle), counted in digits from the end; a box
    // filled by the page (not in focus) is only written. The Community form's own.
    var at = document.activeElement === el ? el.selectionStart : null;
    var right = at == null ? 0 : toAscii(el.value).slice(at).replace(/\D/g, "").length;
    el.value = nv;
    if (at == null || !right) return;
    var i = nv.length; while (i > 0 && right > 0) { i--; if (/\d/.test(nv[i])) right--; }
    // Between two groups, before their space: a Backspace after it would take only the space, which is put back here,
    // so every press did nothing. A forward Delete is the same the other way round, and stays after it.
    if (nv[i - 1] === " " && !(e && /Forward/.test(e.inputType || ""))) i--;
    try { el.setSelectionRange(i, i); } catch (x) {}
  }
  function e164(pk) { return toE164(ccDigits(pk), $(pk.input).value); }
  // A number typed under the dial code `ccd`, as the database stores it (the booking site's _normPhone).
  function toE164(ccd, raw) {
    var s = toAscii(raw).trim().replace(/[\s()\-]/g, "");
    if (!s) return "";
    if (s[0] === "+") { var x = s.slice(1).replace(/\D/g, ""); if (x.indexOf(ccd + "0") === 0 && !zeroKept(ccd, x.slice(ccd.length))) x = ccd + x.slice(ccd.length + 1); return "+" + x; }
    s = s.replace(/\D/g, ""); if (!s) return "";
    if (s.slice(0, 2) === "00") return "+" + s.slice(2);
    if (ccIncluded(s, ccd)) return "+" + s;
    if (s[0] === "0" && !zeroKept(ccd, s)) return "+" + ccd + s.slice(1);
    return "+" + ccd + s;
  }
  // A leading 0 that is part of the number, not a trunk prefix (Cote d'Ivoire +225 07..., Congo +242 06...): the
  // country's own mobile rule takes the number with it, so it stays.
  function zeroKept(ccd, nat) { return !!RULES[ccd] && mobileOk(ccd, nat); }
  function callingCode(d) { for (var n = 3; n >= 1; n--) if (RULES[d.slice(0, n)] || CC_DIGITS[d.slice(0, n)]) return d.slice(0, n); return ""; }
  $("#phone").addEventListener("input", function (e) { onPhoneInput(PK, e); clearMsg("f-phone"); });
  $("#cc").addEventListener("change", function () { ccFace(PK); $("#phone").placeholder = ccDigits(PK) === "966" ? "5X XXX XXXX" : ""; clearMsg("f-phone"); });
  function checkMobile(raw, p, wa) {
    var d = p.replace(/\D/g, "");
    if (!raw) return wa ? { hard: ["Enter your WhatsApp number"] } : { hard: ["Enter your mobile number"] };
    if (d.indexOf("966") === 0) {
      var nat = d.slice(3);
      if (!/^5\d{8}$/.test(nat) || !mobileOk("966", nat)) return { hard: ["Enter a valid Saudi mobile number (5XXXXXXXX)"] };
    } else {
      var cc = callingCode(d);
      if (!cc || d.length < 8 || d.length > 15) return { hard: ["Enter a valid mobile number"] };
      if (!mobileOk(cc, d.slice(cc.length))) return { hard: ["This is not a mobile number for +{c}. Please check it.", { c: cc }] };
    }
    var tail = d.slice(-9);
    if (/(\d)\1{5,}/.test(tail) || /0123456|1234567|2345678|3456789|9876543|8765432/.test(tail)) return { soft: ["Please check this number: it does not look like a real one."] };
    return {};
  }

  /* ── WhatsApp: is the account's mobile their WhatsApp number too, or which number is ── */
  var waSame = null, byArrow = false; // byArrow: an arrow key is picking (arrows), so the focus stays in the group
  function paintWa() {
    var p = acct && acct.phone;
    $("#wa-label").textContent = p ? tr("Is {phone} your WhatsApp number too?", { phone: isolate(p) }) : tr("Is this mobile number your WhatsApp number too?");
  }
  $("#was").addEventListener("click", function (e) {
    var b = e.target.closest(".tile"); if (!b) return;
    pickWa(b.getAttribute("data-v") === "yes", !byArrow);
  });
  function pickWa(same, typed) {
    waSame = same;
    $$("#was .tile").forEach(function (x) { x.setAttribute("aria-checked", String((x.getAttribute("data-v") === "yes") === same)); });
    rove($("#was"));
    $("#f-wanum").hidden = same; clearMsg("f-wa");
    if (same) clearMsg("f-wanum"); else if (typed) $("#wa").focus({ preventScroll: true });
  }
  $("#wa").addEventListener("input", function (e) { onPhoneInput(WPK, e); clearMsg("f-wanum"); });
  $("#wacc").addEventListener("change", function () { ccFace(WPK); $("#wa").placeholder = ccDigits(WPK) === "966" ? "5X XXX XXXX" : ""; clearMsg("f-wanum"); });

  /* ── The emergency contact (the owner, 2026-10-07: the first required, a second optional), as the
     booking site asks it and in its words. "em" on the sign-up, "xem" on the details step for an
     account without one. ───────────────────────────────────────────────────────────────────── */
  var EM_RELS = SH.EM_RELS;
  var CHEVRON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>';
  function emFields(p) {
    return '<div id="f-' + p + '-name" class="field"><label for="' + p + '-name" data-site="emName"></label>' +
      '<input dir="auto" placeholder=" " id="' + p + '-name" type="text" enterkeyhint="next" autocomplete="off" autocapitalize="words" maxlength="80"><p class="err" aria-live="polite"></p></div>' +
      '<div id="f-' + p + '-phone" class="field"><label for="' + p + '-phone" data-site="emPhone"></label><div class="phone-row" dir="ltr">' +
      '<label class="cc-wrap"><span class="cc-face" aria-hidden="true"><span id="' + p + '-cc-code">+966</span></span>' +
      '<select id="' + p + '-cc" class="cc" aria-label="Country code" data-t-aria="Country code"></select>' + CHEVRON + '</label>' +
      '<input enterkeyhint="next" id="' + p + '-phone" type="tel" inputmode="tel" autocomplete="off" placeholder="5X XXX XXXX"></div><p class="err" aria-live="polite"></p></div>' +
      '<div id="f-' + p + '-rel" class="field"><label for="' + p + '-rel" data-site="emRelation"></label>' +
      '<span class="sel-wrap"><select id="' + p + '-rel"></select></span><p class="err" aria-live="polite"></p></div>';
  }
  function emBlock(pre, hidden) {
    return '<fieldset id="' + pre + '-block" class="em-block"' + (hidden ? " hidden" : "") + '>' +
      '<legend class="em-h"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg><span data-site="emTitle"></span></legend>' +
      emFields(pre) +
      '<button type="button" id="' + pre + '2-add" class="em-add"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span data-site="em2Add"></span></button>' +
      '<div id="' + pre + '2-box" class="em2" hidden><p class="em-h"><span data-site="em2Title"></span> <span class="em-opt">(<span data-site="optionalLabel"></span>)</span></p>' +
      emFields(pre + "2") + '</div></fieldset>';
  }
  $("#em-slot").outerHTML = emBlock("em", false);
  $("#xem-slot").outerHTML = emBlock("xem", true);
  var EM_PRE = ["em", "em2", "xem", "xem2"];
  function emCcDigits(p) { var o = $("#" + p + "-cc").selectedOptions[0]; return o ? o.getAttribute("data-cc").slice(1) : "966"; }
  function emCcFace(p) { $("#" + p + "-cc-code").textContent = "+" + emCcDigits(p); $("#" + p + "-phone").placeholder = emCcDigits(p) === "966" ? "5X XXX XXXX" : ""; }
  function buildEm() {
    EM_PRE.forEach(function (p) {
      var sel = $("#" + p + "-cc"), cur = sel.value || "SA+966", on = selOnce(cur);
      sel.innerHTML = ccList().map(function (o) { var v = o.x[1] + o.x[0]; return '<option value="' + v + '" data-cc="' + o.x[0] + '"' + (on(v) ? " selected" : "") + ">" + esc(o.n) + " (" + o.x[0] + ")</option>"; }).join("");
      if (!sel.value) sel.value = "SA+966";
      emCcFace(p);
      var rs = $("#" + p + "-rel"), rc = rs.value;
      rs.innerHTML = '<option value="">' + esc(site("emPick")) + "</option>" + EM_RELS.map(function (c) { return '<option value="' + c + '"' + (c === rc ? " selected" : "") + ">" + esc(site("emRel_" + c)) + "</option>"; }).join("");
      rs.classList.toggle("ph", !rs.value);
    });
  }
  EM_PRE.forEach(function (p) {
    $("#" + p + "-name").addEventListener("input", function () { var v = this.value.replace(DASHES, " "); if (v !== this.value) this.value = v; clearMsg("f-" + p + "-name"); });
    $("#" + p + "-phone").addEventListener("input", function () { clearMsg("f-" + p + "-phone"); });
    $("#" + p + "-cc").addEventListener("change", function () { emCcFace(p); clearMsg("f-" + p + "-phone"); });
    $("#" + p + "-rel").addEventListener("change", function () { this.classList.toggle("ph", !this.value); clearMsg("f-" + p + "-rel"); });
  });
  ["em", "xem"].forEach(function (pre) {
    $("#" + pre + "2-add").addEventListener("click", function () { emOpen2(pre, true); $("#" + pre + "2-name").focus(); });
  });
  function emOpen2(pre, on) { $("#" + pre + "2-box").hidden = !on; $("#" + pre + "2-add").hidden = on; }
  function emFieldIds(pre) { var o = []; ["", "2"].forEach(function (n) { ["name", "phone", "rel"].forEach(function (k) { o.push("f-" + pre + n + "-" + k); }); }); return o; }
  function last9(v) { return String(v || "").replace(/\D/g, "").slice(-9); }
  // One contact as typed: {name, phone, rel}; null for a second one left wholly empty; or {errs: [[field id, the site's
  // message key], ...]}, every problem of the contact at once (as the Community form).
  function emRead(p, own, other, optional) {
    var raw = toAscii($("#" + p + "-phone").value).replace(/[^\d+]/g, "");
    var n = clean($("#" + p + "-name").value.replace(DASHES, " ")), rel = $("#" + p + "-rel").value;
    if (optional && !n && !raw && !rel) return null;
    var errs = [], nm = nameDots(n);
    if (Array.from(nm).length < 2 || Array.from(nm).length > 80) errs.push(["f-" + p + "-name", "errEmName"]);
    else if (NAME_BAD.test(n) || n !== nm || !/\p{L}/u.test(nm)) errs.push(["f-" + p + "-name", "errNameChars"]);
    else if (nm.split(/[\s.]+/).some(function (w) { return w && Array.from(w).length < 2 && !ONE_CHAR_OK.test(w); })) errs.push(["f-" + p + "-name", "errNameShort"]);
    var ph = toAscii($("#" + p + "-phone").value).trim() ? toE164(emCcDigits(p), $("#" + p + "-phone").value) : "";
    if (!/^\+?[0-9]{8,15}$/.test(ph)) errs.push(["f-" + p + "-phone", "errEmPhone"]);
    else if (last9(own).length === 9 && last9(ph) === last9(own)) errs.push(["f-" + p + "-phone", "errEmSelf"]);
    else if (last9(other).length === 9 && last9(ph) === last9(other)) errs.push(["f-" + p + "-phone", "errEmSame"]);
    if (EM_RELS.indexOf(rel) < 0) errs.push(["f-" + p + "-rel", "errEmRelation"]);
    return errs.length ? { errs: errs } : { name: nm, phone: ph, rel: rel };
  }
  // Both contacts of a block checked into `hard`; what to save, or null. need2: the second is asked for.
  function emCheck(pre, own, hard, need2) {
    var one = emRead(pre, own, "", false), two = $("#" + pre + "2-box").hidden ? null : emRead(pre + "2", own, one.phone, !need2);
    var bad = (one.errs || []).concat((two && two.errs) || []);
    bad.forEach(function (x) { hard[x[0]] = [x[1], null, true]; });
    return bad.length ? null : { one: one, two: two };
  }
  var EM_DETAIL = { em_name: ["name", "errEmName"], em_phone: ["phone", "errEmPhone"], em_relation: ["rel", "errEmRelation"], em_self: ["phone", "errEmSelf"], em_same: ["phone", "errEmSame"], em_required: ["name", "errEmName"] };
  // Saves a block's contacts on the signed-in account: {ok:true}, {field, key} for a refused box,
  // {signedOut:true}, or {banner}.
  async function emSave(pre, need2) {
    var h = {}, c = emCheck(pre, acct.phone, h, need2);
    if (!c) { var k = Object.keys(h)[0]; return { field: k, key: h[k][0] }; }
    var steps = [["customer_set_emergency", c.one, pre]];
    if (c.two) steps.push(["customer_set_emergency2", c.two, pre + "2"]);
    for (var i = 0; i < steps.length; i++) {
      var x = steps[i][1];
      var r = await rpc(steps[i][0], { p_id: acct.id, p_token: acct.token, p_name: x.name, p_phone: x.phone, p_relation: x.rel });
      if (r.error) {
        if (absent(r.error)) { if (i === 0) return { ok: true }; continue; }
        var d = EM_DETAIL[String(r.error.details || "")];
        if (d) return { field: "f-" + steps[i][2] + "-" + d[0], key: d[1] };
        if (/RATE_LIMITED/.test(errText(r.error))) return { banner: SITE_TOO_MANY };
        return { banner: NET };
      }
      if (r.data === false) return { signedOut: true };
    }
    return { ok: true };
  }

  /* ── Email: the staff check's rules (misspelt providers, fake and throwaway domains) ── */
  var CCTLD = {}; "ac ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg eh er es et eu fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st su sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk um us uy uz va vc ve vg vi vn vu wf ws ye yt za zm zw".split(" ").forEach(function (x) { CCTLD[x] = 1; });
  var PROVIDERS = ["gmail", "googlemail", "hotmail", "outlook", "icloud", "yahoo", "windowslive", "rocketmail"];
  var COM_ONLY = ["gmail", "googlemail", "icloud", "windowslive", "rocketmail"];
  var REAL_NEAR = ["mail", "email", "ymail", "gmx", "live", "msn", "me", "mac", "aol", "cloud"];
  var TLD_TYPO = ["con", "cmo", "coml", "comm", "comn", "cpm", "vom", "xom", "cim", "ocm", "cok", "clm", "ccom", "coom"];
  var FAKE_DOMAINS = ["example.com", "example.org", "example.net", "test.com", "domain.com", "mailinator.com", "yopmail.com", "10minutemail.com", "guerrillamail.com", "tempmail.com", "temp-mail.org", "trashmail.com", "sharklasers.com", "getnada.com", "dispostable.com", "maildrop.cc", "throwawaymail.com", "fakeinbox.com"];
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    var d = [], i, j; for (i = 0; i <= a.length; i++) d[i] = [i]; for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  var emailFix = null;
  function checkEmail(em) {
    em = em.toLowerCase();
    var at = em.split("@");
    if (at.length !== 2 || !at[0] || !/^[a-z0-9._%+-]+$/.test(at[0]) || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(at[1]) || em.length > 254) return { hard: ["Enter a valid email address"] };
    var dom = at[1], labels = dom.split("."), tld = labels[labels.length - 1], root = labels[0];
    if (/(^|\.)privaterelay\.appleid\.com$/.test(dom)) return { hard: ["Please use your own email address, not an Apple hidden (relay) address"] };
    if (FAKE_DOMAINS.indexOf(dom) >= 0 || /^(test|asdf|qwerty|x{2,}|none|null|noemail|nomail)\d*$/.test(at[0])) return { hard: ["Please use your own, permanent email address"] };
    var fix = null, near = false;
    if (PROVIDERS.indexOf(root) >= 0) {
      if (COM_ONLY.indexOf(root) >= 0 && dom !== root + ".com") fix = root + ".com";
      else if (TLD_TYPO.indexOf(tld) >= 0 || (tld === "co" && labels.length === 2)) fix = root + ".com";
    } else if (REAL_NEAR.indexOf(root) < 0) {
      var p = PROVIDERS.filter(function (p) { return dist(root, p) <= (p.length >= 6 ? 2 : 1) || (root.indexOf(p) >= 0 && root.length <= p.length + 4); })[0];
      if (p) { fix = p + "." + ((COM_ONLY.indexOf(p) >= 0 || TLD_TYPO.indexOf(tld) >= 0) ? "com" : labels.slice(1).join(".")); near = TLD_TYPO.indexOf(tld) < 0; }
    }
    if (!fix && TLD_TYPO.indexOf(tld) >= 0) fix = labels.slice(0, -1).join(".") + ".com";
    // A domain that only looks like a provider's (smail.uni-koeln.de, pcloud.com, yahooinc.com) may be real: asked once,
    // with the "Use ..." button, and the button pressed again takes the address as typed, as on the Community form. A
    // provider's own name with an ending it does not have stays refused.
    if (fix && fix !== dom && near) return { soft: ["Did you mean {s}?", { s: at[0] + "@" + fix, typed: em }], fix: at[0] + "@" + fix };
    if (fix && fix !== dom) return { hard: ["Did you mean {s}?", { s: at[0] + "@" + fix }], fix: at[0] + "@" + fix };
    if (tld.length === 2 && !CCTLD[tld]) return { soft: ["Please check the ending of your email address ({t}).", { t: "." + tld }] };
    return {};
  }
  function paintEmailFix() {
    var b = $("#email-fix"); b.hidden = !emailFix;
    if (emailFix) b.textContent = tr("Use {s}", { s: emailFix });
  }
  $("#email-fix").addEventListener("click", function () { if (!emailFix) return; $("#email").value = emailFix; emailFix = null; clearMsg("f-email"); $("#email").focus(); });
  $("#email").addEventListener("input", function () { emailFix = null; clearMsg("f-email"); });

  /* ── Names: letters, spaces and periods; a dash becomes a space (the owner's rule) ── */
  var NAME_BAD = /[^\p{L}\p{M}\s.]/u;
  // A word in Chinese characters, kana or Hangul may be one character: a family name often is (the database's rule too).
  var ONE_CHAR_OK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
  var DASHES = /[-‐-―−]/g;
  function nameDots(v) { return v.replace(/\.{2,}/g, ".").replace(/(^|\s)\.+/g, "$1"); }
  function titleCase(v) { return clean(v).replace(/(^|[\s'’.])(\p{L})/gu, function (m, sep, ch) { return sep + ch.toUpperCase(); }); }
  function checkName(s) {
    if (!s) return { hard: ["Enter your first and last name"] };
    if (NAME_BAD.test(s) || /(^|[\s.])\./.test(s)) return { hard: ["Names can only contain letters, spaces and periods."] };
    var letters = s.replace(/[ً-ٰٟ]/g, "");
    if (/[A-Za-z]/.test(letters) && /[؀-ۿ]/.test(letters)) return { hard: ["Write your name in one alphabet"] };
    var parts = letters.replace(/[^\p{L}\p{M}\s'’.-]/gu, " ").split(/\s+/).filter(function (p) { return p.replace(/[.'’\p{M}-]/gu, ""); });
    var bare = function (p) { return p.replace(/[.'’-]/g, ""); };
    var cjk = parts.length === 1 && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(parts[0]);
    if (parts.length < 2 && !cjk) return { hard: ["Enter your first and last name"] };
    if (parts.length > 1 && parts.some(function (p) { return p.split(".").some(function (w) { w = bare(w); return w && Array.from(w).length < 2 && !ONE_CHAR_OK.test(w); }); })) return { hard: ["Write your first and last name in full, not initials"] };
    if (parts.some(function (p) { return /^(test|asdf|qwerty|user|admin|none|null|name|x{2,}|abc|unknown|other|guest)$/i.test(bare(p)); })) return { hard: ["Please enter your real name"] };
    if (/(\p{L})\1\1/iu.test(letters)) return { soft: ["Please check the spelling of your name."] };
    return {};
  }
  function nameInput() {
    var el = this, raw = el.value, v = raw.replace(DASHES, " "), k = v.replace(/[^\p{L}\p{M}\s.]/gu, ""), c = nameDots(k);
    if (c !== raw) { var at = Math.max(0, (el.selectionStart == null ? c.length : el.selectionStart) - (raw.length - c.length)); el.value = c; try { el.setSelectionRange(at, at); } catch (e) {} }
    if (k !== v) { setErr("f-name", "Names can only contain letters, spaces and periods."); msgs["f-name"].err.own = true; return; }
    clearMsg("f-name");
  }
  $("#first").addEventListener("input", nameInput);
  $("#last").addEventListener("input", nameInput);
  function nameParts() { return { first: clean($("#first").value), last: clean($("#last").value) }; }
  function fullName() { var n = nameParts(); return titleCase(n.first + " " + n.last); }

  /* ── Instagram: a pasted link becomes the bare handle the site stores ── */
  function igNorm(raw) {
    var v = clean(raw).replace(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\//i, "").replace(/[?#].*$/, "").replace(/^[@\/\s]+|[\/\s]+$/g, "");
    return v.slice(0, 100);
  }
  $("#ig").addEventListener("input", function () { clearMsg("f-ig"); });
  function heightInput(id) { return function () { var v = toAscii(this.value).replace(/\D/g, "").slice(0, 3); if (v !== this.value) this.value = v; clearMsg(id); }; }
  $("#height").addEventListener("input", heightInput("f-height"));
  $("#xheight").addEventListener("input", heightInput("f-xheight"));
  $("#pwd").addEventListener("input", function () { clearMsg("f-pwd"); });
  // One password box, shown or hidden by its eye (as the Community form and the website's sign-up; no second box).
  // The show / hide eye on the password boxes: every form's own is forms/shared/account.js
  var pwEyes = MMAccount.eyes(document, function (on) { return on ? tr("Hide password") : tr("Show password"); });
  function paintEyes() { if (pwEyes) pwEyes.paint(); }
  function hidePwds() { pwEyes.hide(); }
  $("#ident").addEventListener("input", function () { clearMsg("f-ident"); });
  $("#spwd").addEventListener("input", function () { clearMsg("f-spwd"); });


  /* ── Tiles and tick boxes ───────────────────────────────────────────────── */
  var gender = null, ack = false, news = false, waiverOk = false, group = null, bike = null, shirt = null;
  // A group is one radio group (as the Community form's): one Tab stop (the picked one, or the first), the arrow keys
  // move and pick, Left and Right the other way round in a right-to-left language.
  function rove(g) {
    var b = $$("[role=radio]", g), on = b.filter(function (x) { return x.getAttribute("aria-checked") === "true"; })[0] || b[0];
    b.forEach(function (x) { x.tabIndex = x === on ? 0 : -1; });
  }
  function arrows(g) {
    g.addEventListener("keydown", function (e) {
      var rtl = getComputedStyle(g).direction === "rtl";
      var keys = { ArrowDown: 1, ArrowUp: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 };
      if (!(e.key in keys) || e.altKey || e.ctrlKey || e.metaKey) return;
      var b = $$("[role=radio]", g), i = b.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault();
      var n = b[(i + keys[e.key] + b.length) % b.length];
      n.focus(); byArrow = true; n.click(); byArrow = false;
    });
    rove(g);
  }
  function radios(groupSel, fieldId, onPick) {
    var g = $(groupSel);
    g.addEventListener("click", function (e) {
      var b = e.target.closest("[role=radio]"); if (!b) return;
      pickRadio(groupSel, b.getAttribute("data-v")); onPick(b.getAttribute("data-v")); clearMsg(fieldId);
    });
    arrows(g);
  }
  arrows($("#was")); // the WhatsApp question's Yes and No are a radio group too (its own click, above)
  function pickRadio(groupSel, v) { var g = $(groupSel); $$("[role=radio]", g).forEach(function (x) { x.setAttribute("aria-checked", String(x.getAttribute("data-v") === v)); }); rove(g); }
  radios("#genders", "f-gender", function (v) { gender = v; });
  radios("#groups", "f-group", function (v) { group = v; paintReview(); });
  // "Do you own a bike?" (the owner, 2026-12-11): Yes is the type Own, No is Any, which saturday_book takes on a Saturday
  // ride and staff turn into a real bike at check-in; No says to come early. Never answered for the rider.
  function paintOwnNote() { $("#own-note").hidden = bike !== "Any"; $("#helmet-note").hidden = bike !== "Any"; }
  radios("#bikes", "f-bike", function (v) { bike = v; paintOwnNote(); paintReview(); });
  radios("#shirts", "f-shirt", function (v) { shirt = v; paintReview(); });
  radios("#rides", "f-ride", function (v) { ride = (codeRides || []).filter(function (x) { return x.session_id === v; })[0] || ride; bookState = null; paintBookState(); paintShirt(); paintGroups(); paintReview(); });
  // The box is the checkbox (role, state and focus), named by the label beside it: the label's link (the ride waiver, the
  // Privacy Notice) is then a control of its own for a screen reader, not a checkbox's inner text.
  function setTick(id, v) { $("#" + id + " .tick-box").setAttribute("aria-checked", String(!!v)); }
  function tick(id, get, set, field) {
    var el = document.getElementById(id);
    function toggle() { set(!get()); setTick(id, get()); if (field) clearMsg(field); }
    el.addEventListener("click", function (e) { if (e.target.closest(".d-link")) return; toggle(); });
    el.addEventListener("keydown", function (e) { if (e.target.closest(".d-link")) return; if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); } });
  }
  tick("ack", function () { return ack; }, function (v) { ack = v; }, "f-ack");
  tick("news", function () { return news; }, function (v) { news = v; });
  tick("waiver", function () { return waiverOk; }, function (v) { waiverOk = v; }, "f-waiver");

  /* ── The two pop-ups, centred: the Privacy Notice and the ride waiver ───── */
  var modalReturn = null, openModal = null;
  function renderNotice() {
    var blocks = SH.PRIVACY_NOTICE[lang] || SH.PRIVACY_NOTICE.en;
    $("#pv-body").innerHTML = blocks.map(function (b) {
      if (b.h) return "<h3>" + b.h + "</h3>";
      if (b.p) return "<p>" + b.p + "</p>";
      if (b.ul) return "<ul>" + b.ul.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>";
      if (b.table) return '<div class="pv-tw"><table class="pv-t"><thead><tr>' + b.table.head.map(function (x) { return "<th>" + x + "</th>"; }).join("") + "</tr></thead><tbody>" +
        b.table.rows.map(function (r) { return "<tr>" + r.map(function (x, i) { return '<td data-label="' + esc(b.table.head[i]) + '">' + x + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
      return "";
    }).join("");
    var d = SH.PRIVACY_VERSION;
    try { d = new Date(SH.PRIVACY_VERSION + "T12:00:00+03:00").toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh" }); } catch (e) {}
    $("#pv-upd").textContent = site("privacyUpdated").replace("{0}", d);
  }
  function showModal(id) {
    modalReturn = document.activeElement; openModal = id;
    if (id === "#pv") renderNotice();
    $(id).hidden = false; document.body.classList.add("modal-open");
    $(id + " .modal-x").focus();
  }
  function closeModal() {
    if (!openModal) return;
    $(openModal).hidden = true; openModal = null; document.body.classList.remove("modal-open");
    if (modalReturn && modalReturn.focus) modalReturn.focus();
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("#pv-open, #pv-open-foot")) { e.preventDefault(); e.stopPropagation(); showModal("#pv"); }
    else if (e.target.closest("#wv-open")) { e.preventDefault(); e.stopPropagation(); showModal("#wv"); }
  }, OWN);
  $$(".modal-x").forEach(function (b) { b.addEventListener("click", closeModal); });
  $$(".modal").forEach(function (m) { m.addEventListener("click", function (e) { if (e.target === m) closeModal(); }); });
  document.addEventListener("keydown", function (e) {
    if (!openModal) return;
    if (e.key === "Escape") { closeModal(); return; }
    if (e.key === "Tab") {
      var box = $(openModal + " .modal-box"), els = $$("button, a[href]", box), first = els[0], last = els[els.length - 1];
      if (!first) return;
      if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, OWN);


  /* ── Checking a step: {hard:{field:[k,a,site]}, soft:{field:[k,a]}} ─────── */
  var FIELDS = {
    create: ["f-name", "f-gender", "f-email", "f-phone", "f-pwd", "f-height"].concat(emFieldIds("em"), ["f-ack"]),
    signin: ["f-ident", "f-spwd"],
    details: ["f-birth", "f-nat", "f-wa", "f-wanum", "f-ig", "f-xheight"].concat(emFieldIds("xem")),
    book: ["f-ride", "f-group", "f-bike", "f-shirt", "f-waiver"]
  };
  // A rider password (the booking app's rule since 2026-11-11, migration 20261111130000): 8 or more characters and not one
  // of the common ones (the database's _pwd_common list, also forms/community's); the message key, or "" when it passes.
  var PWD_COMMON = ["password", "password1", "password12", "password123", "password1234", "passw0rd", "p@ssw0rd", "p@ssword", "pa$$word",
    "12345678", "123456789", "1234567890", "0123456789", "87654321", "987654321", "9876543210", "12344321", "12341234",
    "11223344", "12121212", "11112222", "13579246", "147258369", "159753456", "741852963", "123123123", "123456123",
    "00000000", "11111111", "12345612", "1q2w3e4r", "1q2w3e4r5t", "1qaz2wsx", "q1w2e3r4", "q1w2e3r4t5", "zaq12wsx",
    "qwerty12", "qwerty123", "qwerty1234", "qwertyui", "qwertyuiop", "qwer1234", "1234qwer", "asdf1234", "asdfghjk",
    "asdfghjkl", "zxcvbnm1", "zxcvbnmm", "abc12345", "abcd1234", "abcdefgh", "abcdefg1", "a1234567", "a12345678",
    "aa123456", "123456aa", "123456ab", "123qweasd", "1234abcd", "iloveyou", "iloveyou1", "iloveyou2", "letmein1",
    "welcome1", "welcome123", "sunshine", "sunshine1", "princess", "princess1", "football", "football1", "baseball",
    "superman", "starwars", "trustno1", "monkey123", "dragon123", "master123", "admin123", "administrator", "changeme",
    "secret123", "computer", "internet", "whatever", "mustang1", "shadow123", "michael1", "jennifer", "liverpool",
    "chelsea1", "arsenal1", "barcelona", "realmadrid", "alhilal1", "alnassr1", "alittihad", "alahli123", "ronaldo7",
    "cristiano", "messi123", "mohammed", "mohammed1", "mohamed1", "muhammad", "muhammad1", "ahmed123", "ahmad123",
    "abdullah", "abdullah1", "saudi123", "saudiarabia", "ksa12345", "jeddah123", "riyadh123", "makkah123", "966966966",
    "micromobility", "micromobility1", "micromobility123", "bicycle1", "cycling1", "bike1234", "helloworld",
    "hello123", "test1234", "testtest", "guest123", "user1234"];
  function passwordErr(pw) { if (Array.from(pw).length < 8) return "errPasswordLen"; if (/^([\s\S])\1*$/u.test(pw) || PWD_COMMON.indexOf(pw.toLowerCase()) >= 0) return "errPasswordCommon"; return ""; }
  function heightCheck(id, val, hard, soft) {
    var h = parseInt(toAscii(val), 10);
    if (!(h >= 80 && h <= 250)) hard[id] = ["Enter your height in cm (80 to 250)"];
    else if (soft && (h < 140 || h > 209)) soft[id] = ["Is {n} cm right?", { n: h }];
  }
  function check(n) {
    var hard = {}, soft = {}, r;
    if (n === "create") {
      var nm = nameParts();
      if (!nm.first || !nm.last) hard["f-name"] = ["Enter your first and last name"];
      else { r = checkName(nm.first + " " + nm.last); if (r.hard) hard["f-name"] = r.hard; else if (r.soft) soft["f-name"] = r.soft; }
      if (!gender) hard["f-gender"] = ["Choose your gender"];
      var em = clean($("#email").value).toLowerCase();
      emailFix = null;
      if (!em) hard["f-email"] = ["Enter your email address"];
      else { r = checkEmail(em); if (r.hard) { hard["f-email"] = r.hard; emailFix = r.fix || null; } else if (r.soft) { soft["f-email"] = r.soft; emailFix = r.fix || null; } }
      r = checkMobile($("#phone").value.replace(/\D/g, ""), e164(PK), false);
      if (r.hard) hard["f-phone"] = r.hard; else if (r.soft) soft["f-phone"] = r.soft;
      var pw = $("#pwd").value;
      if (passwordErr(pw)) hard["f-pwd"] = [passwordErr(pw), null, true];
      heightCheck("f-height", $("#height").value, hard, soft);
      emCheck("em", e164(PK), hard, false);
      if (!ack) hard["f-ack"] = ["privacyAckRequired", null, true];
    } else if (n === "signin") {
      if (!clean($("#ident").value)) hard["f-ident"] = ["errEmailOrPhone", null, true];
      if (!$("#spwd").value) hard["f-spwd"] = ["errPasswordRequired", null, true];
    } else if (n === "details") {
      if (need.birth) {
        var b = birthValue();
        if (!b) hard["f-birth"] = ["Choose your date of birth"];
        else if (b > todayKsa()) hard["f-birth"] = ["dobErrFuture", null, true];
        else if (b > dobMax()) hard["f-birth"] = ["dobErrYoung", null, true];
        else if (ageAt(b) > 85) soft["f-birth"] = ["Please check your date of birth."];
      }
      if (need.nat && !$("#nat").value) hard["f-nat"] = ["Choose your nationality"];
      if (need.wa) {
        if (waSame === null) hard["f-wa"] = ["Tell us whether this is your WhatsApp number"];
        else if (!waSame) { r = checkMobile($("#wa").value.replace(/\D/g, ""), e164(WPK), true); if (r.hard) hard["f-wanum"] = r.hard; else if (r.soft) soft["f-wanum"] = r.soft; }
      }
      if (need.ig) {
        var ig = igNorm($("#ig").value);
        if (!ig) hard["f-ig"] = ["Your Instagram username, or a link to your profile"];
        else if (!/^[A-Za-z0-9._]{1,30}$/.test(ig)) hard["f-ig"] = ["An Instagram username has only letters, numbers, dots and underscores"];
      }
      heightCheck("f-xheight", $("#xheight").value, hard, soft);
      sameAgain(hard, need.em ? emCheck("xem", acct.phone, hard, need.em2) : null);
    } else if (n === "book") {
      if (!ride) hard["f-ride"] = ["Choose the Saturday you want to ride"];
      if (!group) hard["f-group"] = ["Choose your ride group"];
      if (!bike) hard["f-bike"] = ["Choose a bike"];
      if (shirtAsked(ride) && !shirt) hard["f-shirt"] = ["Choose your T-shirt size"];
      if (!waiverOk) hard["f-waiver"] = ["Tick the box to accept the ride waiver"];
    }
    return { hard: hard, soft: soft };
  }
  // The answers this step gives to the questions staff flagged (fixed), in customer_fix_save's names; ec: emCheck's
  // contacts.
  function flaggedAnswers(ec) {
    var out = {}, put = function (k, a) { if (fixed.indexOf(k) >= 0) out[k] = a; };
    var em = function (x) { return { name: x.name, phone: x.phone, relation: x.rel }; };
    if (need.birth) put("birth_date", birthValue());
    if (need.nat) put("nationality", $("#nat").value);
    if (need.wa && waSame !== null) put("whatsapp", waSame ? { same: true } : { same: false, phone: e164(WPK) });
    if (need.ig) put("instagram", igNorm($("#ig").value));
    put("height", String(parseInt(toAscii($("#xheight").value), 10)));
    if (ec && ec.one) put("emergency", em(ec.one));
    if (ec && ec.two) put("emergency2", em(ec.two));
    return out;
  }
  // A flagged question takes another answer than the one the account holds (the owner, 2026-11-09: "don't allow a
  // flagged account field to type in the same info in the field again"), as the booking app's check-up refuses it;
  // MMAccount.same is the rule. Said on the question once its answer passes the other checks.
  var SAME_AGAIN = "This is the same as what is on your account. Please correct it.";
  var SAME_FIELD = { birth_date: "f-birth", nationality: "f-nat", instagram: "f-ig", height: "f-xheight", emergency: "f-xem-name", emergency2: "f-xem2-name" };
  function sameAgain(hard, ec) {
    var ans = flaggedAnswers(ec);
    Object.keys(ans).forEach(function (k) {
      var id = k === "whatsapp" ? (ans[k].same ? "f-wa" : "f-wanum") : SAME_FIELD[k];
      if (!hard[id] && MMAccount.same(k, ans[k], held)) hard[id] = [SAME_AGAIN];
    });
  }
  function passStep(n) {
    var r = check(n), hk = Object.keys(r.hard), sk = Object.keys(r.soft);
    FIELDS[n].forEach(function (id) { delete msgs[id]; });
    hk.forEach(function (id) { var h = r.hard[id]; (msgs[id] = msgs[id] || {}).err = { k: h[0], a: h[1], site: !!h[2], own: true }; });
    sk.forEach(function (id) { (msgs[id] = msgs[id] || {}).warn = { k: r.soft[id][0], a: r.soft[id][1] }; });
    FIELDS[n].forEach(paintField);
    if (hk.length) { errsum.show(sumItems(hk)); return false; }
    errsum.hide();
    // A value to confirm stops the step once: not when its box has shown it already, as it was left or at an earlier press.
    var fresh = sk.filter(function (id) { return softSeen[id] !== JSON.stringify(r.soft[id]); });
    sk.forEach(function (id) { softSeen[id] = JSON.stringify(r.soft[id]); });
    if (fresh.length) { focusField(fresh[0]); return false; }
    return true;
  }
  // A question's text box first, then its buttons or its tick, then its list: never the country code before a number.
  function focusField(id) {
    var f = document.getElementById(id); if (!f) return;
    var el = $("input:not([type=hidden])", f) || $("[role=radio], .tick-box", f) || $("select:not(.cc)", f); if (el) { el.focus({ preventScroll: true }); f.scrollIntoView({ behavior: MMAccount.scrollBehavior(), block: "center" }); }
  }

  /* ── The summary of a refused step, and a box checked as it is left (as the Community form) ─────── */
  // A refused step lists every problem at the top, each a link to its question, and the page title says "Error:".
  function msgText(id) { var m = msgs[id]; return m && m.err ? (m.err.site ? fill(site(m.err.k), m.err.a) : tr(m.err.k, m.err.a)) + tailOf(m.err.tail) : ""; }
  function sumItems(ids) { return ids.filter(function (id) { return msgs[id] && msgs[id].err; }).map(function (id) { return { id: id, text: msgText(id) }; }); }
  var errsum = MMAccount.errorSummary($("#errsum"), { focus: focusField, changed: paintTitle });
  function refreshSummary() { if (errsum) errsum.refresh(sumItems(errsum.ids())); }
  // As a box is left: its own problem shown at once; an empty box waits for the step's button (the booking app's rule), and a
  // question of several boxes (first and last name; day, month and year) until all of them are filled in.
  function stepOfField(id) { for (var n in FIELDS) if (FIELDS[n].indexOf(id) >= 0) return n; return null; }
  function hasValue(f) { var b = $$("input:not([type=hidden]):not([type=checkbox]), select:not(.cc)", f); return b.length > 0 && b.every(function (c) { return c.value.trim(); }); }
  function blurCheck(id) {
    var f = document.getElementById(id), n = stepOfField(id);
    if (!f || !n || busy || (n === "details" && !acct) || !hasValue(f)) return;
    var r = check(n), h = r.hard[id], s = r.soft[id], was = msgs[id] && msgs[id].err;
    // a flagged contact is "the same" as a whole (its name may be right, its number the wrong part): left to Continue
    if (h && h[0] === SAME_AGAIN && /^f-xem2?-name$/.test(id)) return;
    // nothing the page itself can see: what the server said of this answer (a wrong password) stays until the answer changes
    if (!h && was && !was.own) return;
    if (h) msgs[id] = { err: { k: h[0], a: h[1], site: !!h[2], own: true } };
    else if (s) { msgs[id] = { warn: { k: s[0], a: s[1] } }; softSeen[id] = JSON.stringify(s); }
    else if (msgs[id]) delete msgs[id]; else return;
    paintField(id); refreshSummary();
  }
  // Pressing the step's own button takes the focus out of a box too: the step is checked at that press then, not the box
  // (PRESS.step), and a line waits for the mouse button to come up (PRESS.onceUp), so it never moves what is being clicked.
  var PRESS = MMAccount.press("button[type=submit]", OWN);
  // The password's eye belongs to its box: the box is left as the eye is left for somewhere else.
  document.addEventListener("focusout", function (e) {
    var t = e.target; if (gone() || PRESS.step() || !t || !t.matches || !t.matches("input:not([type=hidden]):not([type=checkbox]), select:not(.cc), .pw-eye")) return;
    var f = t.closest(".field"); if (!f || !f.id || f.closest(".modal, [role=dialog]")) return;
    PRESS.onceUp(function () { if (!gone() && !f.contains(document.activeElement)) blurCheck(f.id); });
  }, OWN);

  /* ── The sign-up's answers kept on this device (MMAccount.draft, as the Community form) ─────── */
  // Three days, never the password; put back when the page opens again, gone once an account is made or signed into. The
  // page says so above the boxes, with Start over: on a shared phone they may be someone else's.
  var DRAFT = MMAccount.draft("mm-saturday-draft", 3), drafting = false;
  // The password is told by its box, not its type: shown by the eye, it is a text box.
  function draftBoxes() { return $$("#p-create input, #p-create select").filter(function (el) { return el.id && !el.closest(".pw-wrap") && !/^(password|hidden|checkbox)$/.test(el.type); }); }
  function draftSave() {
    if (drafting || acct) return;
    var v = {}, typed = !!gender;
    draftBoxes().forEach(function (el) { if (el.value) { v[el.id] = el.value; if (el.tagName !== "SELECT") typed = true; } });
    if (gender) v._gender = gender;
    if (typed) DRAFT.save(v); else DRAFT.clear();
  }
  function draftPut() {
    var d = DRAFT.load(); if (!d || acct) return;
    drafting = true;
    try {
      if (d["em2-name"] || d["em2-phone"] || d["em2-rel"]) { emOpen2("em", true); }
      draftBoxes().forEach(function (el) {
        var v = d[el.id]; if (typeof v !== "string" || (el.value && el.tagName !== "SELECT")) return;
        if (el.tagName === "SELECT" && !Array.prototype.some.call(el.options, function (o) { return o.value === v; })) return;
        el.value = v; el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
      });
      var g = d._gender && $('#genders .tile[data-v="' + String(d._gender).replace(/[^a-z]/g, "") + '"]'); if (g && !gender) g.click();
    } finally { drafting = false; }
    $("#draft-note").hidden = false;
  }
  // The sign-up empty again, and nothing of it kept: Start over, and a rider signed out (the next person never finds, nor
  // saves on their own account, the last one's answers; as the lockers page, bug hunt 2026-11-18). reset() alone could
  // bring back a code picked before the lists were redrawn.
  function resetSignUp() {
    $("#p-create").reset(); hidePwds();
    setCcDigits("966", PK); $("#phone").placeholder = "5X XXX XXXX";
    ["em", "em2"].forEach(function (p) {
      $("#" + p + "-name").value = ""; $("#" + p + "-phone").value = "";
      $("#" + p + "-cc").value = "SA+966"; emCcFace(p);
      $("#" + p + "-rel").value = ""; $("#" + p + "-rel").classList.add("ph");
    });
    emOpen2("em", false);
    gender = null; ack = false; news = false; pickRadio("#genders", null); setTick("ack", false); setTick("news", false);
    emailFix = null; paintEmailFix();
    FIELDS.create.forEach(function (id) { clearMsg(id); });
    DRAFT.clear(); $("#draft-note").hidden = true;
  }
  $("#draft-clear").addEventListener("click", function () { resetSignUp(); DDRAFT.clear(); $("#first").focus(); });
  ["input", "change"].forEach(function (x) { $("#p-create").addEventListener(x, draftSave); });
  // The details step's answers, for the account that typed them and nobody else: only the boxes touched, put back over
  // what the account holds when it signs in again, gone once the step is saved.
  var DDRAFT = MMAccount.draft("mm-saturday-details", 3), dTouched = {}, dFor = "";
  var BIRTH = ["birth-y", "birth-m", "birth-d"];
  function detailsKeep(e) {
    if (drafting || !acct) return;
    if (dFor !== acct.id) { dTouched = {}; dFor = acct.id; }
    var t = e.target; if (t && t.id && /^(INPUT|SELECT)$/.test(t.tagName) && t.type !== "checkbox") dTouched[t.id] = 1;
    if (t && t.id === "wa") dTouched.wacc = 1; // a number typed with its country's code moves that list by script, with no event
    if (t && BIRTH.indexOf(t.id) >= 0) BIRTH.forEach(function (id) { dTouched[id] = 1; }); // one date: never half of it over the account's
    if (e.type === "click") dTouched._wa = 1;
    var v = {};
    Object.keys(dTouched).forEach(function (id) { var el = id !== "_wa" && document.getElementById(id); if (el && el.value) v[el.id] = el.value; });
    if (dTouched._wa && waSame !== null) v._wa = waSame;
    if (Object.keys(v).length) DDRAFT.save({ id: acct.id, v: v });
  }
  function detailsPut() {
    var d = DDRAFT.load(); if (!d || !acct || d.id !== acct.id || !d.v) return;
    drafting = true; dFor = acct.id; dTouched = {};
    try {
      if (typeof d.v._wa === "boolean" && need.wa) { pickWa(d.v._wa, false); dTouched._wa = 1; }
      if (need.em && (d.v["xem2-name"] || d.v["xem2-phone"] || d.v["xem2-rel"])) emOpen2("xem", true);
      if (BIRTH.some(function (id) { return d.v[id]; })) { putBirth(BIRTH.map(function (id) { return d.v[id]; })); BIRTH.forEach(function (id) { dTouched[id] = 1; }); }
      $$("#s-details input, #s-details select").forEach(function (el) {
        var v = el.id && d.v[el.id]; if (typeof v !== "string" || BIRTH.indexOf(el.id) >= 0) return;
        if (el.tagName === "SELECT" && !$$("option", el).some(function (o) { return o.value === v; })) return;
        el.value = v; dTouched[el.id] = 1;
        el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
      });
    } finally { drafting = false; }
  }
  ["input", "change"].forEach(function (x) { $("#s-details").addEventListener(x, detailsKeep); });
  $("#was").addEventListener("click", function (e) { if (e.target.closest(".tile")) setTimeout(function () { detailsKeep(e); }, 0); });
  // Not the tile draftPut presses: opening the page never keeps the answers three days more.
  $("#p-create").addEventListener("click", function (e) { if (!drafting && e.target.closest(".tile")) setTimeout(draftSave, 0); });

  /* ── Step 1: the account ───────────────────────────────────────────────── */
  var acct = null; // {id, token, name, email, phone, made}
  // Step 1 opens on the question "Do you have a MicroMobility account?" (the owner, 2026-10-17); the
  // answer shows the sign-in or the sign-up fields, and Back goes to the question again. A rider sent
  // straight to signing in (signed out, the landing's "Sign in") skips the question.
  var accPanel = "ask";
  function openAccount(t) { setTab(t); goStep(1); }
  function setTab(t) {
    if (errsum) errsum.hide();
    accPanel = t;
    $("#p-ask").hidden = t !== "ask";
    $("#p-create").hidden = t !== "create"; $("#p-signin").hidden = t !== "signin";
  }
  $("#ask-yes").addEventListener("click", function () { setTab("signin"); $("#ident").focus(); });
  $("#ask-no").addEventListener("click", function () { setTab("create"); $("#first").focus(); });
  $$(".to-signin").forEach(function (b) { b.addEventListener("click", function () { setTab("signin"); $("#ident").focus(); }); });
  $$(".to-create").forEach(function (b) { b.addEventListener("click", function () { setTab("create"); $("#first").focus(); }); });

  // Enter moves to the next box on the two account panels and the steps after them; in the last box it sends the panel or step (forms/shared/account.js)
  if (MMAccount.enterNext) { MMAccount.enterNext($("#p-create")); MMAccount.enterNext($("#p-signin")); MMAccount.enterNext($("#s-details")); MMAccount.enterNext($("#s-book")); }

  $("#p-create").addEventListener("submit", function (e) {
    e.preventDefault(); hideBanner(); if (busy) return;
    // The account is made already (its first read did not answer): Create account goes on to the details with it.
    if (acct && acct.made) { goOnMade(); return; }
    if (passStep("create")) createAccount();
  });
  async function goOnMade() {
    setLoading("#create", true);
    try { await enterDetails(); } finally { setLoading("#create", false); }
  }
  async function createAccount() {
    var email = clean($("#email").value).toLowerCase(), phone = e164(PK), name = fullName();
    setLoading("#create", true);
    try {
      // Each on its own, so the message says which one is taken (as the sign-up page does); a check that got no answer
      // is asked once more. One given up after 20 s is not, and the rest is not tried: the lost connection is said.
      var exists = async function (b) { var x = await rpc("customer_exists", b); return x.error && !x.error.slow ? rpc("customer_exists", b) : x; };
      var ex = await exists({ p_email: email, p_phone: "" });
      if (ex.error && ex.error.slow) { showBanner(NET); return; }
      if (ex.data === true) { setErr("f-email", "An account with this email already exists. Sign in to book with it."); focusField("f-email"); return; }
      ex = await exists({ p_email: "", p_phone: phone });
      if (ex.error && ex.error.slow) { showBanner(NET); return; }
      if (ex.data === true) { setErr("f-phone", "An account with this mobile number already exists. Sign in to book with it."); focusField("f-phone"); return; }
      var id = uid();
      var r = await rpc("customer_signup", {
        p_id: id, p_name: name, p_email: email, p_phone: phone, p_pwd: $("#pwd").value,
        p_height: parseInt(toAscii($("#height").value), 10), p_type_preference: "Any", p_gender: gender
      });
      if (r.error) { signupRefused(r.error); return; }
      var tok = r.data && r.data[0] && r.data[0].session_token;
      if (!tok) { showBanner(NET); return; }
      acct = { id: id, token: tok, name: name, email: email, phone: phone, made: true }; DRAFT.clear();
      MMAccount.cameBy(rpc, id, tok);
      $("#pwd").value = ""; hidePwds();
      // The notice they confirmed and their ride-news answer, recorded the moment the account exists.
      var body = { p_id: id, p_token: tok, p_privacy: SH.PRIVACY_VERSION, p_ride_news: news };
      var c = await rpc("customer_consents", body);
      if (c.error) c = await rpc("customer_consents", body);
      consentOwed = c.error ? { p_id: id, p_privacy: SH.PRIVACY_VERSION, p_ride_news: news } : null; // not recorded: sent again before the booking
      // Then the emergency contact typed with it. Should it not save, the details step asks again.
      var em = await emSave("em", false);
      if (!em.ok) { emCarry(); emRetry = true; }
      await enterDetails();
      if (!em.ok && em.field) { setErr(em.field.replace("f-em", "f-xem"), em.key, null, true); }
      else if (!em.ok && em.banner && step === 2) showBanner(em.banner);
    } finally { setLoading("#create", false); }
  }
  // The sign-up's contacts, copied into the details step's boxes, which then ask for them.
  function emCarry() {
    ["name", "cc", "phone", "rel"].forEach(function (k) { ["", "2"].forEach(function (n) { $("#xem" + n + "-" + k).value = $("#em" + n + "-" + k).value; }); });
    ["xem", "xem2"].forEach(function (p) { emCcFace(p); $("#" + p + "-rel").classList.toggle("ph", !$("#" + p + "-rel").value); });
    emOpen2("xem", !$("#em2-box").hidden);
  }
  function signupRefused(e) {
    var m = errText(e);
    if (/name_chars/.test(m)) { setErr("f-name", "Names can only contain letters, spaces and periods."); focusField("f-name"); }
    else if (/name_short/.test(m)) { setErr("f-name", "Write your first and last name in full, not initials"); focusField("f-name"); }
    // customer_signup's DUPLICATE names neither the email nor the mobile, and the checks before it found neither (they
    // answer "no" once a network has asked too often): both are named.
    else if (/23505|DUPLICATE/i.test(m)) { setErr("f-email", "An account with this email or mobile number already exists. Sign in to book with it."); focusField("f-email"); }
    else if (/RATE_LIMITED/.test(m)) showBanner(SITE_TOO_MANY);
    else if (/WEAK_PASSWORD/.test(m)) { var wp = $("#pwd").value; setErr("f-pwd", !/[A-Z]/.test(wp) || !/[0-9]/.test(wp) ? "errPasswordOld" : "errPasswordCommon", null, true); focusField("f-pwd"); } // a database before 2026-11-11 still asks for an upper-case letter and a digit
    else if (/BAD_INPUT/.test(m) && /phone/.test(m)) { setErr("f-phone", "Enter a valid mobile number"); focusField("f-phone"); }
    else if (/BAD_INPUT/.test(m) && /height/.test(m)) { setErr("f-height", "Enter your height in cm (80 to 250)"); focusField("f-height"); }
    else if (/BAD_INPUT/.test(m) && /email/.test(m)) { setErr("f-email", "Enter a valid email address"); focusField("f-email"); }
    else showBanner(NET);
  }

  // Sign in as the booking site does (the sign-in every account form shares, forms/shared/account.js): an email in
  // lower case, a number in E.164 (+966 when it has no code); a temporary password is changed on the booking site first.
  function loginIdent(raw) { return MMAccount.ident(raw); }
  $("#p-signin").addEventListener("submit", async function (e) {
    e.preventDefault(); hideBanner(); if (busy || !passStep("signin")) return;
    $("#si-temp").hidden = true;
    setLoading("#signin", true);
    try {
      var r = await MMAccount.signIn(rpc, $("#ident").value, $("#spwd").value);
      if (r.row) {
        acct = { id: r.row.id, token: r.row.session_token, name: r.row.name || "", email: r.row.email || "", phone: r.row.phone || "", made: false }; DRAFT.clear();
        $("#spwd").value = ""; hidePwds();
        await enterDetails();
        return;
      }
      if (r.error === "locked") setErr("f-spwd", "errLoginLocked", null, true);
      else if (r.error === "busy") showBanner(SITE_TOO_MANY);
      else if (r.error === "network") showBanner(NET);
      else if (r.error === "temp") { $("#si-temp").hidden = false; $("#si-temp").scrollIntoView({ block: "center" }); }
      else if (r.error === "id") setErr("f-ident", "errEmailOrPhone", null, true);
      else if (r.error === "pwd") setErr("f-spwd", "errPasswordRequired", null, true);
      else setErr("f-spwd", r.cc ? "errLoginPhoneCc" : "errInvalidCredentials", null, true);
    } finally { setLoading("#signin", false); }
  });

  /* ── Arriving signed in from the booking app (?code=, one use, two minutes) ── */
  async function arrive() {
    var code = MMAccount.takeCode();
    if (code == null) return false;
    var r = await MMAccount.redeem(rpc, code);
    // "declined": the person said "Not me" to the account's name (MMAccount.redeem): nothing to say, signed out as before
    if (!r.row) { if (r.error === "network") showBanner(NET); else if (r.error !== "declined") showBanner("This sign-in link has expired. Sign in again to continue."); return false; }
    acct = { id: r.row.id, token: r.row.session_token, name: r.row.name || "", email: "", phone: "", made: false }; DRAFT.clear();
    return true;
  }

  // The notice the new account confirmed and its ride-news answer, when neither try recorded them (a weak connection):
  // kept, and sent once more before the booking, so an account made here never books without its notice on record.
  var consentOwed = null;
  async function sendConsentOwed() {
    if (!consentOwed || !acct || consentOwed.p_id !== acct.id) return;
    var c = await rpc("customer_consents", { p_id: acct.id, p_token: acct.token, p_privacy: consentOwed.p_privacy, p_ride_news: consentOwed.p_ride_news });
    if (!c.error) consentOwed = null;
  }
  // The waiver is accepted by the person booking, each time they sign in: never left ticked for the next account.
  function untickWaiver() { waiverOk = false; setTick("waiver", false); clearMsg("f-waiver"); }
  function signedOut() {
    acct = null; prof = null; emRetry = false; shirt = null; shirtHeld = null; shirtRead = null; untickWaiver();
    resetSignUp(); softSeen = {};
    showBanner("You were signed out. Sign in again to book.");
    paintWho(); openAccount("signin");
  }
  function paintWho() {
    var t = acct ? tr("Booking as {name}", { name: acct.name || "" }) + (acct.email ? " · " + isolate(acct.email) : "") : "";
    ["#land-who", "#d-who", "#b-who"].forEach(function (s) { $(s).textContent = t; $(s).hidden = !acct || (s === "#d-who" && acct.made); });
  }

  /* ── Step 2: the details ───────────────────────────────────────────────── */
  // What the details step can ask. Anything else the account still owes (customer_fix_fields: an
  // email, a password, a field staff flagged) is answered on the booking site.
  var ASKABLE = ["birth_date", "nationality", "whatsapp", "instagram", "height", "emergency", "emergency2"];
  // fixed: what staff flagged on the account (customer_fix_fields); held: what it holds for those questions, in
  // MMAccount.same's names.
  // emRetry: a contact typed at sign-up did not save (the second one too): the details step asks for them again.
  var prof = null, need = {}, blocked = false, fixed = [], held = {}, emRetry = false;
  async function readAccount() {
    var all = await Promise.all([
      rpc("customer_profile", { p_id: acct.id, p_token: acct.token }),
      rpc("customer_emergency", { p_id: acct.id, p_token: acct.token }),
      rpc("customer_whatsapp", { p_id: acct.id, p_token: acct.token }),
      rpc("customer_fix_fields", { p_id: acct.id, p_token: acct.token })
    ]);
    var p = all[0], em = all[1], wa = all[2], fx = all[3];
    if (p.error) return { error: p.error };
    var row = Array.isArray(p.data) ? p.data[0] : null;
    if (!row || row.id !== acct.id) return { signedOut: true };
    var er = !em.error && Array.isArray(em.data) ? em.data[0] || null : null;
    var w = !wa.error && Array.isArray(wa.data) ? wa.data[0] || {} : null;
    return {
      prof: row,
      em: em.error ? (absent(em.error) ? "absent" : null) : er,
      wa: wa.error ? (absent(wa.error) ? "absent" : null) : w,
      fix: !fx.error && Array.isArray(fx.data) ? fx.data.map(String) : []
    };
  }
  // The account whose answers the details boxes hold: another account signed in on this page (a shared phone, after a
  // forced sign-out) starts from empty boxes, never the last rider's birth date, nationality, WhatsApp or emergency contact.
  var detailsFor = null;
  function resetDetails() {
    ["#birth-d", "#birth-m", "#birth-y"].forEach(function (x) { $(x).value = ""; }); buildDob();
    $("#nat").value = ""; $("#nat").classList.add("ph");
    $("#ig").value = ""; $("#xheight").value = "";
    waSame = null; $$("#was .tile").forEach(function (x) { x.setAttribute("aria-checked", "false"); }); rove($("#was"));
    setCcDigits("966", WPK); $("#wa").value = "";
    ["xem", "xem2"].forEach(function (p) {
      if (!$("#" + p + "-name")) return;
      $("#" + p + "-name").value = ""; $("#" + p + "-phone").value = "";
      $("#" + p + "-cc").value = "SA+966"; emCcFace(p);
      $("#" + p + "-rel").value = ""; $("#" + p + "-rel").classList.add("ph");
    });
    if ($("#xem2-box")) emOpen2("xem", false);
    bike = null; group = null; pickRadio("#bikes", null); pickRadio("#groups", null); paintOwnNote();
    untickWaiver();
  }
  async function enterDetails() {
    var a = await readAccount();
    if (a.signedOut) { signedOut(); return; }
    if (a.error) { showBanner(NET); return; }
    if (detailsFor && detailsFor !== acct.id) resetDetails();
    detailsFor = acct.id;
    prof = a.prof;
    acct.name = prof.name || acct.name; acct.email = prof.email || acct.email; acct.phone = (a.wa && a.wa !== "absent" && a.wa.phone) || prof.phone || acct.phone;
    var fix = a.fix, flag = function (k) { return fix.indexOf(k) >= 0; };
    var hasEm = a.em === "absent" || !!(a.em && a.em.emergency_name && a.em.emergency_phone && a.em.emergency_relation);
    var waKnown = a.wa === "absent" || !!(a.wa && (a.wa.whatsapp_same === true || a.wa.whatsapp_same === false));
    var socials = prof.socials && typeof prof.socials === "object" && !Array.isArray(prof.socials) ? prof.socials : {};
    // Date of birth and nationality are asked of every rider, new account or old, filled in with what
    // the account holds (the owner, 2026-10-23: "ask them for their instagram accounts and dob and
    // nationalities"). Instagram no longer (the user, 2026-12-07: "in the saturday ride page don't ask
    // them for their insta account"): only when the account owes one (customer_fix_fields: a Community
    // member without one, or staff flagged it), as the booking app asks it.
    need = {
      birth: true,
      nat: true,
      wa: !waKnown || flag("whatsapp"),
      ig: flag("instagram"),
      em: !hasEm || flag("emergency") || flag("emergency2") || emRetry,
      em2: flag("emergency2")
    };
    blocked = fix.some(function (k) { return ASKABLE.indexOf(k) < 0; });
    var emOf = function (n) { return a.em && a.em !== "absent" ? { name: a.em[n + "_name"], phone: a.em[n + "_phone"], relation: a.em[n + "_relation"] } : null; };
    fixed = fix;
    held = {
      phone: acct.phone, whatsapp_same: a.wa && a.wa !== "absent" ? a.wa.whatsapp_same : null, whatsapp: a.wa && a.wa !== "absent" ? a.wa.whatsapp : null,
      birth_date: prof.birth_date, nationality: prof.nationality, instagram: socials.instagram, height: prof.height,
      emergency: emOf("emergency"), emergency2: emOf("emergency2")
    };
    // What the account holds goes into the boxes it asks again.
    if (prof.birth_date) setBirth(prof.birth_date);
    if (prof.nationality && $$("#nat option").some(function (o) { return o.value === prof.nationality; })) { $("#nat").value = prof.nationality; $("#nat").classList.remove("ph"); }
    if (clean(socials.instagram)) $("#ig").value = socials.instagram;
    $("#xheight").value = prof.height ? String(prof.height) : $("#xheight").value;
    if (a.wa && a.wa !== "absent" && (a.wa.whatsapp_same === true || a.wa.whatsapp_same === false)) {
      pickWa(a.wa.whatsapp_same, false);
      var wd = String(a.wa.whatsapp || "").replace(/\D/g, ""), wk = ccOf(wd);
      if (!a.wa.whatsapp_same && wk) { setCcDigits(wk, WPK); $("#wa").value = wd.slice(wk.length); onPhoneInput(WPK); }
    }
    if (!acct.phone && need.wa) pickWa(false, false); // no mobile on the account: only the number is asked
    if (a.em && a.em !== "absent" && $("#xem-name").value === "") {
      fillEm("xem", a.em.emergency_name, a.em.emergency_phone, a.em.emergency_relation);
      if (a.em.emergency2_name) { fillEm("xem2", a.em.emergency2_name, a.em.emergency2_phone, a.em.emergency2_relation); emOpen2("xem", true); }
    }
    if (need.em2) emOpen2("xem", true);
    detailsPut();
    paintDetails();
    goStep(2);
    if (acct.made) $("#acct-made").focus({ preventScroll: true });
  }
  function fillEm(p, name, phone, rel) {
    $("#" + p + "-name").value = name || "";
    var d = String(phone || "").replace(/\D/g, ""), k = ccOf(d);
    if (k) { var o = $$("#" + p + "-cc option").filter(function (x) { return x.getAttribute("data-cc") === "+" + k; })[0]; if (o) $("#" + p + "-cc").value = o.value; emCcFace(p); $("#" + p + "-phone").value = d.slice(k.length); }
    if (rel && EM_RELS.indexOf(rel) >= 0) { $("#" + p + "-rel").value = rel; $("#" + p + "-rel").classList.remove("ph"); }
  }
  function paintDetails() {
    $("#acct-made").hidden = !(acct && acct.made);
    $("#f-birth").hidden = !need.birth; $("#f-nat").hidden = !need.nat;
    $("#f-wa").hidden = !need.wa || !(acct && acct.phone); $("#f-wanum").hidden = !need.wa || waSame !== false;
    $("#f-ig").hidden = !need.ig;
    $("#xem-block").hidden = !need.em;
    $("#d-blocked").hidden = !blocked;
    paintWa(); paintWho();
  }
  $("#s-details").addEventListener("submit", async function (e) {
    e.preventDefault(); hideBanner(); if (busy || !acct) return;
    if (!passStep("details")) return;
    setLoading("#d-next", true);
    try { await saveDetails(); } finally { setLoading("#d-next", false); }
  });
  async function saveDetails() {
    var saved = [], r;
    var gone = function (x) { return x && x.data === false; };
    // The questions staff flagged are answered first, through customer_fix_save (the booking app's check-up): it
    // clears each flag whose field the answer changed, and keeps asked one that came back as it was (20261109200000).
    // The saves below then write the same values again, as for any rider.
    var fv = flaggedAnswers(need.em ? emCheck("xem", acct.phone, {}, need.em2) : null);
    if (Object.keys(fv).length) {
      r = await rpc("customer_fix_save", { p_id: acct.id, p_token: acct.token, p_values: fv });
      if (r.error && !absent(r.error)) { showBanner(/RATE_LIMITED/.test(errText(r.error)) ? SITE_TOO_MANY : NET); return; }
    }
    if (need.em) {
      var em = await emSave("xem", need.em2);
      if (em.signedOut) { signedOut(); return; }
      if (!em.ok) { if (em.field) { setErr(em.field, em.key, null, true); focusField(em.field); } else showBanner(em.banner); return; }
      emRetry = false;
      saved.push("emergency", "emergency2");
    }
    if (need.birth || need.nat) {
      // Both are written together: the one not asked goes back as the account holds it.
      r = await rpc("customer_set_birth_nat", { p_id: acct.id, p_token: acct.token, p_birth_date: need.birth ? birthValue() : (prof.birth_date || ""), p_nationality: need.nat ? $("#nat").value : (prof.nationality || "") });
      if (gone(r)) { signedOut(); return; }
      if (r.error) { if (/dob|birth/i.test(errText(r.error))) { setErr("f-birth", "Please check your date of birth."); focusField("f-birth"); } else showBanner(/RATE_LIMITED/.test(errText(r.error)) ? SITE_TOO_MANY : NET); return; }
      saved.push("birth_date", "nationality");
    }
    if (need.wa) {
      r = await rpc("customer_set_whatsapp", { p_id: acct.id, p_token: acct.token, p_same: waSame === true, p_phone: waSame ? null : e164(WPK) });
      if (gone(r)) { signedOut(); return; }
      if (r.error) { if (/wa_/.test(errText(r.error))) { setErr("f-wanum", "Enter a valid mobile number"); $("#f-wanum").hidden = false; focusField("f-wanum"); } else showBanner(/RATE_LIMITED/.test(errText(r.error)) ? SITE_TOO_MANY : NET); return; }
      saved.push("whatsapp");
    }
    if (need.ig) {
      // customer_set_socials replaces the whole object: the other handles go back as they are.
      var cur = prof.socials && typeof prof.socials === "object" && !Array.isArray(prof.socials) ? prof.socials : {};
      var soc = {}; Object.keys(cur).forEach(function (k) { soc[k] = cur[k]; }); soc.instagram = igNorm($("#ig").value);
      r = await rpc("customer_set_socials", { p_id: acct.id, p_token: acct.token, p_socials: soc });
      if (gone(r)) { signedOut(); return; }
      if (r.error) { if (/instagram|handle|social/i.test(errText(r.error))) { setErr("f-ig", "An Instagram username has only letters, numbers, dots and underscores"); focusField("f-ig"); } else showBanner(NET); return; }
      prof.socials = soc; saved.push("instagram");
    }
    var h = parseInt(toAscii($("#xheight").value), 10);
    if (h !== Number(prof.height)) {
      r = await rpc("customer_set_height", { p_id: acct.id, p_token: acct.token, p_height: h });
      if (gone(r)) { signedOut(); return; }
      if (r.error) { if (/height/i.test(errText(r.error))) { setErr("f-xheight", "Enter your height in cm (80 to 250)"); focusField("f-xheight"); } else showBanner(NET); return; }
      prof.height = h;
    }
    saved.push("height");
    DDRAFT.clear(); dTouched = {}; // on the account now, whatever it still owes: never put back over a later answer
    // What the account still owes, read again: one this page just answered, or one it cannot ask,
    // is finished on the booking site.
    var fx = await rpc("customer_fix_fields", { p_id: acct.id, p_token: acct.token });
    var left = !fx.error && Array.isArray(fx.data) ? fx.data.map(String) : [];
    var askNow = left.filter(function (k) { return ASKABLE.indexOf(k) >= 0 && saved.indexOf(k) < 0; });
    if (left.some(function (k) { return ASKABLE.indexOf(k) < 0 || saved.indexOf(k) >= 0; })) {
      blocked = true; paintDetails(); $("#d-blocked").scrollIntoView({ behavior: MMAccount.scrollBehavior(), block: "center" }); return;
    }
    if (askNow.length) { await enterDetails(); return; }
    enterBook();
  }


  /* ── Step 3: the booking ──────────────────────────────────────────────── */
  var bookState = null; // null, "closed", "already", "opens" (then bookOpens: when booking opens, as said)
  var bookOpens = "", opensTimer = 0;
  function enterBook() { bookState = null; paintRides(); paintBookState(); paintShirt(); paintGroups(); paintReview(); goStep(3); shirtRead = loadShirt(); }

  /* ── The T-shirt size, on a ride that asks it ────────────────────────────
     The user, 2026-12-18: "ask all saturday social ride that is held on 26/12/2026 for their t shirt sizes XS S M L XL
     2XL add it as a step in registration for that specific saturday social ride"; then: "force them to add the size it's
     not optional" (rentals 20261218160000). Whether a ride asks it is the session's own (sessions.ask_shirt, read through
     list_sessions with the account's token, the rides of the code at once); the size the account holds is picked already
     (customer_shirt). Required on that ride, and saved to the account (customer_set_shirt) before saturday_book. A
     database without the column or the functions asks nothing. */
  var shirtAsks = {}, shirtRead = null, shirtHeld = null, shirtFail = false; // shirtFail: the last read got no answer
  function shirtAsked(r) { return !!(r && shirtAsks[r.session_id]); }
  function paintShirt() {
    var on = shirtAsked(ride);
    $("#f-shirt").hidden = !on;
    if (!on) clearMsg("f-shirt");
    pickRadio("#shirts", shirt);
  }
  async function loadShirt() {
    shirtFail = false;
    if (!acct) return;
    var ids = (codeRides && codeRides.length ? codeRides : ride ? [ride] : []).map(function (x) { return x.session_id; })
      .filter(function (x) { return /^[A-Za-z0-9_-]{1,64}$/.test(String(x || "")); });
    if (!ids.length) return;
    var a = { p_id: acct.id, p_token: acct.token };
    var got = await Promise.all([rpc("list_sessions?select=id,ask_shirt&id=in.(" + ids.join(",") + ")", a), rpc("customer_shirt", a)]);
    // No answer (the network, the meter): what was known is kept, and Book reads it again before it books.
    if (got[0].error && !absent(got[0].error) && !/42703|ask_shirt/.test(String(got[0].error.code || "") + " " + errText(got[0].error))) shirtFail = true;
    else {
      var asks = {};
      if (!got[0].error && Array.isArray(got[0].data)) got[0].data.forEach(function (x) { if (x && x.ask_shirt === true) asks[x.id] = true; });
      shirtAsks = asks;
    }
    var row = !got[1].error && Array.isArray(got[1].data) ? got[1].data[0] : null;
    shirtHeld = row && /^(XS|S|M|L|XL|2XL)$/.test(String(row.size || "")) ? row.size : null;
    if (!shirt && shirtHeld) shirt = shirtHeld;
    if (step === 3) { paintShirt(); paintReview(); }
  }
  // Which Saturday, when the code books more than one: each with whether it is open or takes the waitlist now.
  function paintRides() {
    var list = codeRides || [], box = $("#rides");
    $("#f-ride").hidden = list.length < 2;
    box.innerHTML = list.map(function (r) {
      var on = ride && ride.session_id === r.session_id;
      return '<button type="button" class="opt" role="radio" aria-checked="' + (on ? "true" : "false") + '" data-v="' + esc(r.session_id) + '"><b>' + esc(dateOf(r, { weekday: "long", day: "numeric", month: "long" })) + "</b><span>" + esc((r.status === "full" ? tr("Full: you join the waitlist") : tr("Places open")) + (feeOf(r) == null ? "" : " · " + sar(feeOf(r)))) + "</span></button>";
    }).join("");
    rove(box);
  }
  function paintBookState() {
    if (!$("#s-book")) return;
    var st = bookState, n = $("#b-notice"), map = {
      closed: ["Booking for this ride is closed.", "Check back soon for the next ride."],
      already: ["You already have a booking on this ride.", "It is in My Bookings in the MicroMobility app."],
      opens: ["Booking opens {when}.", ""]
    };
    n.hidden = !st;
    if (st) { $(".notice-h", n).textContent = tr(map[st][0], { when: bookOpens }); $(".notice-p", n).textContent = map[st][1] ? tr(map[st][1]) : ""; }
    $("#b-open").hidden = st !== "already";
    var nx = $("#b-next"); nx.innerHTML = st === "closed" ? stepHtml(NEXT.full) : ""; nx.hidden = !nx.innerHTML;
    $("#book").disabled = !!st;
    paintWho();
  }
  // Who each group suits on the ride picked, as the booking app's and the website's cards say it (sessions.bike_slots._lvl,
  // 2026-12-21, the keys and the tidying of apps/web/src/lib/level.ts): tiers, difficulty, average pace, or the card's own
  // words, then staff's note (the Arabic one in Arabic, the English one elsewhere). None set: the page's own words alone.
  var LVL_TIERS = ["first", "beg", "int", "adv", "exp"];
  function lvlTier(k) { return k === "first" ? tr("First-timers") : k === "beg" ? tr("Beginners") : k === "int" ? tr("Intermediates") : k === "adv" ? tr("Advanced") : tr("Experts"); }
  function lvlDiff(d) { return d === 1 ? tr("Easy") : d === 2 ? tr("Moderate") : d === 3 ? tr("Challenging") : d === 4 ? tr("Hard") : tr("Very hard"); }
  function slotsOf(r) { var o = r && r.bike_slots; try { if (typeof o === "string") o = JSON.parse(o); } catch (e) { o = null; } return o && typeof o === "object" ? o : null; }
  // staff marked the ride as on a new route (bike_slots._nrt, 2026-12-25): the usual two turns are then named nowhere
  function newRoute(r) { var o = slotsOf(r); return !!(o && o._nrt); }
  function lvlOf(r, g) {
    var o = slotsOf(r);
    var x = o && typeof o === "object" && o._lvl && typeof o._lvl === "object" ? o._lvl[g] : null;
    if (!x || typeof x !== "object") return null;
    var str = function (v, n) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : ""; };
    var d = Math.round(Number(x.d)), p = Number(String(x.p == null ? "" : x.p).replace(",", "."));
    var L = {
      t: Array.isArray(x.t) ? LVL_TIERS.filter(function (y) { return x.t.indexOf(y) >= 0; }) : [],
      d: d >= 1 && d <= 5 ? d : 0, p: p >= 3 && p <= 80 ? Math.round(p * 10) / 10 : 0,
      ce: str(x.ce, 60), ca: str(x.ca, 60), en: str(x.en, 200), ar: str(x.ar, 200)
    };
    return L.t.length || L.d || L.p || L.ce || L.ca || L.en || L.ar ? L : null;
  }
  function lvlTiers(ts) {
    if (!ts.length) return "";
    if (ts.length > 1 && LVL_TIERS.indexOf(ts[ts.length - 1]) - LVL_TIERS.indexOf(ts[0]) === ts.length - 1) return tr("{0} to {1}", { 0: lvlTier(ts[0]), 1: lvlTier(ts[ts.length - 1]) });
    var names = ts.map(lvlTier);
    try { return new Intl.ListFormat(locale(), { type: "conjunction" }).format(names); } catch (e) { return names.join(", "); }
  }
  function paintGroups() {
    $$("#groups [role=radio]").forEach(function (b) {
      var g = b.getAttribute("data-v"), L = lvlOf(ride, g), route = $("span[data-t]", b);
      $$(".opt-lvl", b).forEach(function (x) { x.remove(); });
      // the pace staff set for this ride is said in place of the page's "about 20 km/h"
      if (g === "beg" && route) route.textContent = L && L.p ? tr("To the Jeddah Yacht Club and back.") : tr(route.getAttribute("data-t"));
      if (route) route.hidden = newRoute(ride);
      if (!L) return;
      var parts = [lvlTiers(L.t), L.d ? lvlDiff(L.d) : "", L.p ? tr("About {0} km/h", { 0: String(L.p) }) : ""].filter(Boolean);
      var words = lang === "ar" ? L.ca || L.ce : L.ce || L.ca, note = lang === "ar" ? L.ar || L.en : L.en || L.ar;
      [parts.length ? parts.join(" · ") : words, note].forEach(function (v) {
        if (!v) return;
        var el = document.createElement("span"); el.className = "opt-lvl"; el.textContent = v; b.appendChild(el);
      });
    });
  }
  function groupName(g) { return g === "beg" ? tr("Beginners · 20 km") : g === "int" ? tr("Intermediates · 40 km") : "—"; }
  // The bike's row: "My own bike" for Yes, no row at all for No (never the word "Any" to a rider).
  function bikeRow(b) { return b === "Any" ? "" : row(tr("Bike"), esc(b === "Own" ? tr("My own bike") : "—")); }
  function rideWhen(r) {
    var p = pickupOf(r), d = dateOf(r, { weekday: "short", day: "numeric", month: "short" });
    return d ? esc(d) + (p ? ' · <bdi>' + esc(hourText(p[0])) + "</bdi>" : "") : "—";
  }
  function row(k, v) { return "<div><dt>" + esc(k) + "</dt><dd>" + v + "</dd></div>"; }
  function shirtRow(s) { return s ? row(tr("T-shirt size"), '<bdi dir="ltr">' + esc(s) + "</bdi>") : ""; }
  function codeCell(c) { return c ? '<bdi dir="ltr">' + esc(c.toUpperCase()) + "</bdi>" : "—"; }
  function paintReview() {
    $("#review").innerHTML = row(tr("Ride"), rideWhen(ride)) + row(tr("Ride code"), codeCell(code)) + row(tr("Group"), esc(groupName(group))) + bikeRow(bike) + shirtRow(shirtAsked(ride) ? shirt : null) + row(tr("Price"), esc(priceTxt(ride)));
    paintFee();
  }
  // The frame size that suits the rider (the booking app's SIZE_CHART, the owner's 2026-09-29 chart):
  // Road XS -159, S -172, M -179, L -189, XL 190+; Hybrid and Mountain XS -159, S -170, M -185, L 186+;
  // 144 cm and under a Kids bike (no frame size); their own bike and no bike of their own (Any) read Road's.
  var SIZE_CHART = { Road: [[159, "XS"], [172, "S"], [179, "M"], [189, "L"], [Infinity, "XL"]], Hybrid: [[159, "XS"], [170, "S"], [185, "M"], [Infinity, "L"]] };
  SIZE_CHART.Mountain = SIZE_CHART.Hybrid;
  function sizeFor(h, ty) {
    h = Number(h); if (!(h > 0) || h <= 144) return "";
    return (SIZE_CHART[ty] || SIZE_CHART.Road).filter(function (x) { return h <= x[0]; })[0][1];
  }
  function entryId() { var a = new Uint8Array(12); try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); } return "sr" + Array.prototype.map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  $("#s-book").addEventListener("submit", async function (e) {
    e.preventDefault(); hideBanner(); if (busy || !acct || bookState) return;
    // whether this ride asks the T-shirt size is read when the step opens: never booked before that answer is in
    if (shirtRead) { setLoading("#book", true); try { await shirtRead; } finally { setLoading("#book", false); } paintShirt(); }
    if (shirtFail) { // that read got no answer: once more, and nothing is booked until it is in
      shirtRead = loadShirt();
      setLoading("#book", true); try { await shirtRead; } finally { setLoading("#book", false); } paintShirt();
      if (shirtFail) { showBanner(NET); return; }
    }
    if (!passStep("book")) return;
    var shirtNow = shirtAsked(ride) ? shirt : null;
    if (shirtNow && shirtNow !== shirtHeld) {
      setLoading("#book", true);
      var sv;
      try { sv = await rpc("customer_set_shirt", { p_id: acct.id, p_token: acct.token, p_size: shirtNow }); }
      finally { setLoading("#book", false); }
      if (sv.error && !absent(sv.error)) {
        if (/BAD_INPUT/.test(errText(sv.error))) { setErr("f-shirt", "Choose your T-shirt size"); focusField("f-shirt"); }
        else if (/STALE_SESSION/.test(errText(sv.error))) signedOut();
        else showBanner(NET);
        return;
      }
      if (!sv.error && sv.data === false) { signedOut(); return; }
      if (!sv.error) shirtHeld = shirtNow;
    }
    var h = Number(prof && prof.height) || parseInt(toAscii($("#xheight").value), 10);
    if (consentOwed) { setLoading("#book", true); try { await sendConsentOwed(); } finally { setLoading("#book", false); } }
    var entry = { id: entryId(), type_preference: bike, height: h, size: sizeFor(h, bike), ride_group: group, waiver_version: SH.WAIVER_VERSION };
    setLoading("#book", true);
    var r;
    try { r = await rpc("saturday_book", { p_id: acct.id, p_token: acct.token, p_session: ride.session_id, p_code: code, p_entry: entry }); }
    finally { setLoading("#book", false); }
    if (r.error) { bookRefused(r.error); return; }
    var b = Array.isArray(r.data) ? r.data[0] : null;
    // The code's own answers come as a row, not an error (the meter of wrong codes keeps them): back to the code.
    if (b && b.refused) { codeRefused(b.refused); return; }
    if (!b || !b.id) { showBanner(NET); return; }
    booked = { id: b.id, status: b.status, group: group, bike: bike, shirt: shirtNow, ride: ride, code: code };
    showDone();
  });
  function codeRefused(k) {
    var was = ride;
    code = ""; codeRides = null; ride = null; codeMissed = null;
    backToLanding();
    if (k === "CODE_USED_UP") setErr("f-code", "This code's places are all booked.");
    else if (k === "CODE_CLOSED") codeClosed(was); // its closing time came while the rider was on the steps
    else setErr("f-code", "That code doesn't work. Check the code you were given.");
    focusField("f-code");
  }
  function bookRefused(e) {
    var m = errText(e);
    // The booking window still shut ('NOT_OPEN_YET: booking for <date> opens on <day>', or 'opens at HH:MM' on the day
    // itself): when it opens, not "closed", and the window read again so the landing says the same.
    if (/NOT_OPEN_YET/.test(m)) {
      var on = (/opens on (\d{4}-\d{2}-\d{2})/.exec(m) || [])[1], at = (/opens at (\d{2}:\d{2})/.exec(m) || [])[1];
      var today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
      bookOpens = on ? whenText(on, bw && bw.at) : at ? whenText(today, at) : "";
      bookState = bookOpens ? "opens" : "closed"; paintBookState(); bwRead = null; loadRides(); $("#b-notice").scrollIntoView({ block: "center" });
      // When that time comes (a few seconds after, Riyadh's), Book can be pressed again: the database says whether it is open.
      var t = on || at ? Date.parse((on || today) + "T" + ((on ? bw && bw.at : at) || "00:00") + ":00+03:00") : NaN;
      clearTimeout(opensTimer);
      if (bookState === "opens" && !isNaN(t)) opensTimer = setTimeout(function () { if (bookState === "opens") { bookState = null; paintBookState(); } }, Math.min(Math.max(t - Date.now(), 0) + 5000, 2147483647));
    }
    else if (/SESSION_CLOSED/.test(m)) { bookState = "closed"; paintBookState(); loadRides(); $("#b-notice").scrollIntoView({ block: "center" }); }
    else if (/ONE_PER_SESSION|One place per person/.test(m)) { bookState = "already"; paintBookState(); $("#b-notice").scrollIntoView({ block: "center" }); }
    else if (/SHIRT_SIZE/.test(m)) { shirtHeld = null; if (ride) shirtAsks[ride.session_id] = true; paintShirt(); paintReview(); setErr("f-shirt", "Choose your T-shirt size"); focusField("f-shirt"); } // the ride asks it, whatever the read said: the question shows
    else if (/FIX_FIRST/.test(m)) { showBanner("Your account still needs a few details before it can book."); enterDetails(); }
    else if (/WAIVER_OUTDATED/.test(m)) showBanner("The ride waiver has changed. Reload this page to read the new one.");
    else if (/WAIVER_REQUIRED/.test(m)) { waiverOk = false; setTick("waiver", false); setErr("f-waiver", "Tick the box to accept the ride waiver"); focusField("f-waiver"); }
    else if (/PICK_TYPE/.test(m)) { setErr("f-bike", "Choose a bike"); focusField("f-bike"); }
    else if (/TYPE_CLOSED/.test(m)) { setErr("f-bike", "That bike type is closed for this ride. Choose another."); focusField("f-bike"); }
    else if (/MEMBER_BIKES_FULL|Our bikes are taken/.test(m)) { setErr("f-bike", "Our bikes are taken for this ride. You can still join with your own bike."); focusField("f-bike"); }
    else if (/BAD_INPUT/.test(m) && /ride_group/.test(m)) { setErr("f-group", "Choose your ride group"); focusField("f-group"); }
    else if (/STALE_SESSION/.test(m)) signedOut();
    else if (/RATE_LIMITED/.test(m)) showBanner(SITE_TOO_MANY);
    else showBanner(NET);
  }
  $("#b-open").addEventListener("click", function () { openBooking(); });
  // Back to the ride, the account and the code kept: Continue there reads the code and the rides again.
  $("#back-book").addEventListener("click", function () { backToLanding(); });

  /* ── Sent ────────────────────────────────────────────────────────────── */
  var booked = null, leaving = false, autoTimer = null, handedOff = false;
  function paintDone() {
    if (!booked) return;
    var wl = booked.status === "waitlist", p = pickupOf(booked.ride);
    $("#done-eyebrow").textContent = wl ? tr("On the waitlist") : tr("Request sent");
    $("#done-title").textContent = wl ? tr("You're on the waitlist") : tr("Your request is in");
    $("#done-text").textContent = wl ? tr("This ride is full. If a place opens, it goes to the waitlist in order, and My Bookings shows it.") : tr("The team chooses the riders for every Saturday ride. Once the list is published, My Bookings shows whether your place is confirmed.");
    $("#done-sum").innerHTML = row(tr("Date"), esc(dateOf(booked.ride, { weekday: "long", day: "numeric", month: "long" }) || "—")) +
      (p ? row(tr("Bike pickup"), pickupText(p)) : "") +
      row(tr("Group"), esc(groupName(booked.group))) + bikeRow(booked.bike) + shirtRow(booked.shirt) + row(tr("Ride code"), codeCell(booked.code)) + row(tr("Price"), esc(priceTxt(booked.ride)));
    paintHub();
  }
  function showDone() {
    showView("done"); paintDone();
    $("#done-title").focus({ preventScroll: true });
    autoTimer = setTimeout(openBooking, 4000);
    loadHub(booked);
  }

  /* ── A member's challenge with this booking ─────────────────────────────
     The booking app's "You're booked" for a community session (2026-11-13, _bkHubHtml): a Community member's challenge
     for the month, read after the booking with the account's own session (hub_pulse, rentals 20261114000100). Shown
     under the title only when the booking is not on the waitlist, the account is a member, the challenge is not met
     yet and this Saturday is in its month: the challenge's name, the sessions done filled, this booking an outlined
     dot, the rest empty (a bar above five, as the app draws it), and Community. The whole of it links to the members'
     area (/club). Nothing for anyone else, nor while it is read, nor from a database without hub_pulse. */
  var hub = null; // { kind, n, tg } for the booking on the page
  async function loadHub(b) {
    hub = null; paintHub();
    if (!acct || !b || b.status === "waitlist") return;
    var r = await rpc("hub_pulse", { p_id: acct.id, p_token: acct.token });
    if (booked !== b || gone()) return; // another booking, or the page went, meanwhile
    var d = !r.error && r.data && r.data.ok === true && r.data.member === true ? r.data : null, me = d && d.me;
    var n = Math.max(0, Number(me && me.n) || 0), tg = Number(me && me.target) || 0;
    var month = String(b.ride.session_date || b.ride.session_id || "").slice(0, 7);
    if (!me || !me.kind || !(tg > 0) || n >= tg || month !== String(me.ends_on || "").slice(0, 7)) return;
    hub = { kind: String(me.kind), n: n, tg: tg };
    paintHub();
  }
  function hubName(h) {
    return h.kind === "first" ? tr("Your first session") : h.kind === "second" ? tr("Your second session") : h.kind === "back" ? tr("Back this month") : tr("{n} sessions this month", { n: h.tg });
  }
  // The app's _hpBar with this booking: dots up to five, a bar above that.
  function hubMarks(n, tg) {
    var v = Math.min(n, tg), x = v < tg ? 1 : 0, s = "", i;
    if (tg <= 5) {
      for (i = 0; i < tg; i++) s += "<i" + (i < v ? ' class="on"' : i < v + x ? ' class="nx"' : "") + "></i>";
      return '<span class="hp-dots" aria-hidden="true">' + s + "</span>";
    }
    var w = function (k) { return (k / tg * 100).toFixed(1) + "%"; };
    return '<span class="hp-bar" aria-hidden="true"><i class="on" style="width:' + w(v) + '"></i>' + (x ? '<i class="nx" style="width:' + w(x) + '"></i>' : "") + "</span>";
  }
  function paintHub() {
    var a = $("#done-hub"); if (!a) return;
    var h = booked && booked.status !== "waitlist" ? hub : null;
    a.hidden = !h;
    if (!h) { a.innerHTML = ""; return; }
    a.href = "/club?lang=" + lang;
    a.innerHTML = '<span class="d-hub-k"><svg aria-hidden="true"><use href="#i-flag"/></svg><bdi>' + esc(hubName(h)) + "</bdi></span>" + hubMarks(h.n, h.tg) +
      '<span class="sr">' + esc(tr("With this booking: {n} of {of}", { n: h.n + 1, of: h.tg })) + "</span>" +
      '<span class="d-hub-go">' + esc(tr("Community")) + '<svg aria-hidden="true"><use href="#i-go"/></svg></span>';
  }
  // Off to the members' area: the booking app is not opened over it.
  // a click that opens Community in another tab or window leaves this page in front: Open my booking keeps working
  $("#done-hub").addEventListener("click", function (e) { if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; clearTimeout(autoTimer); leaving = true; });
  // The booking in the app, signed in there by a one-time code (customer_handoff_create; the app
  // reads ?signin=). Without a code, the app's My Bookings, where the rider signs in themselves.
  async function openBooking() {
    if (leaving || !acct || gone()) return;
    leaving = true; clearTimeout(autoTimer);
    $("#done-open").disabled = true; $("#b-open").disabled = true;
    var r = await rpc("customer_handoff_create", { p_id: acct.id, p_token: acct.token });
    var hc = !r.error && typeof r.data === "string" && /^[0-9a-f]{48}$/.test(r.data) ? r.data : null;
    // The session goes with the code: the page the browser may keep for Back holds none of it for the next person on
    // this phone (signing out in the booking app does not end the session on the server).
    if (hc) { handedOff = true; acct = null; prof = null; location.assign(BOOKING_URL + "?signin=" + hc + "&tab=bookings&lang=" + lang); return; }
    leaving = false; $("#done-open").disabled = false; $("#b-open").disabled = false;
    $("#done-going").hidden = true; $("#done-fallback").hidden = false;
    if (view !== "done") location.assign(bookingsUrl());
  }
  $("#done-open").addEventListener("click", function () { openBooking(); });
  // Back from the booking app to this page as the browser kept it (its back-forward cache): not on the way out any
  // more, so the button works again and the booking site's link is there.
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    if (handedOff) { location.reload(); return; } // signed in over there: a fresh page here, not the last rider's
    if (!leaving) return;
    leaving = false; $("#done-open").disabled = false; $("#b-open").disabled = false;
    $("#done-going").hidden = true; $("#done-fallback").hidden = false;
  }, OWN);

  // Test hook: the specs read what the page would send without a network.
  window.SaturdayForm = { setLang: setLang, e164: function () { return e164(PK); }, igNorm: igNorm, sizeFor: sizeFor, loginIdent: loginIdent, checkName: checkName };

  setLang(pickLang(), false);
  draftPut(); DDRAFT.load(); // details older than three days go as the page opens, not at the next sign-in
  showView("landing");
  (async function start() {
    var kept = null; try { kept = sessionStorage.getItem(CODE_KEY); sessionStorage.removeItem(CODE_KEY); } catch (e) {}
    if (kept) $("#code").value = kept;
    var both = await Promise.all([loadRides(), arrive()]);
    paintWho();
    // Handed back signed in with the code typed before: the code is checked again and on to the details.
    if (both[1] && acct && kept && rides && rides.length) await checkCode();
  })();
})();
