  /* Every word the form shows is in T (design/app.js), in all fifteen languages besides English: the tables this file
     used to merge in were folded into it on 2026-11-11, so the website's copy can carry one language (t/<lang>.json). */
  /* Why a typed character did not appear in a name box - the rentals site's own words. */
  var NAME_CHARS = "Names can only contain letters, spaces and periods.";
  /* Every word of a name has at least two letters, as on the rentals site (since 2026-09-25):
     the employee's (the site's own words) and each companion's. */
  var NAME_SHORT = "Write your first and last name in full, not initials";
  var RIDER_SHORT = "Write the rider's name in full, not initials";
  // A word with fewer than two letters (its marks count, as Hindi and Bengali vowel signs do). A
  // period ends a word as a space does: "Md. Rahman" is fine, "M. Rahman" is an initial.
  // A word in Chinese characters, kana or Hangul may be one character: a family name often is.
  var ONE_CHAR_OK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
  function nameShort(v) {
    return String(v || "").split(/[\s.]+/).some(function (w) { return w && Array.from(w).length < 2 && !ONE_CHAR_OK.test(w); });
  }
  /* Ride waiver (owner, 2026-10-03): nobody registers or saves an edit without agreeing to it.
     Title and text are the booking app's (micromobilityrentals app.src.html waiverTitle/waiverBody and
     i18n/<code>.json), copied verbatim; only the agree line is reworded for a registration. Its
     version goes to rider_register / rider_edit as p_waiver, the page's language as p_lang. */
  var WAIVER_VERSION = "2026-11-v4";
  /* Two refusals the database gives since the rentals migration of 2026-10-05: a waiver older than the current one
     (WAIVER_OUTDATED, a page loaded before the waiver changed) and a paid booking moved to a session with another
     price (PAID_MOVE). */
  var WAIVER_OUTDATED = "The ride waiver has changed. Reload this page to read and accept the new one.";
  var PAID_MOVE = "This booking is already paid, so it cannot move to a session with a different price. Ask the desk to change it.";
  // A booking the server no longer knows by this number on this night: the desk moves a party to another night under a new
  // number (staff_rider_party_move), so the ticket stays on the phone and the desk is asked, never "register again".
  var GONE_ASK_DESK = "We could not find this booking. Please ask the desk: it may have been moved to another night.";
  // Since rentals 20261119000600 the server says so: rider_lookup and rider_edit, asked for the old number on the old
  // night, answer 'moved' with the new number and night, and the ticket becomes the booking as it is now.
  var MOVED_NOTE = "The desk moved your booking to another night: {d}. Its number is now {no}.";
  /* Names a screen reader hears but nobody sees (aria-label). */
  var ARIA_EL = [["#lang", "Language"], [".lang-wrap", "Language"], ["#cc", "Country code"], [".cc-wrap", "Country code"], ["#fd-cc", "Country code"], ["#stepper", "Progress"], ["#sessions", "Session"], ["#qr", "Booking QR code"]];
  function paintAria() { ARIA_EL.forEach(function (x) { document.querySelectorAll(x[0]).forEach(function (el) { el.setAttribute("aria-label", t(x[1])); }); }); }
  langHooks.push(paintAria);
  paintAria();

  /* Live wiring: sessions and submit go through the rentals Supabase project. The anon key is
     public by design; every RPC is SECURITY DEFINER and validates/throttles on the server. */
  var SUPABASE_URL = (SITE_FORM && SITE_FORM.db && SITE_FORM.db.url) || "https://qpffkzmsfyilicwcsszz.supabase.co";
  var SUPABASE_KEY = (SITE_FORM && SITE_FORM.db && SITE_FORM.db.key) || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwZmZrem1zZnlpbGljd2Nzc3p6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAyNDQwODAsImV4cCI6MjEwNTgyMDA4MH0.K6qZpK0oR4MXIaFk4DRJGy-H_m6BYnJ-S31swTiHMhQ";
  // Every registration here is on a Petromin night (rider_register's source), whichever company the rider works for.
  var SOURCE = "petromin";
  var _sb = null;
  /* The page loads no script from elsewhere (no supabase-js): the calls the form makes are plain POSTs to the database's
     /rest/v1/rpc, answered as supabase-js answered them ({data, error}, a refusal's code and message as PostgREST sends
     them, a network failure as an error, never thrown). */
  // A connection that stalls without failing is given up after 20 seconds and answered as a network failure, so the
  // form unlocks and says so (net) (a registration that did reach the database is the same
  // booking on the next try: rider_register and petromin_guest_book update it). `slow` says it was given up.
  var RPC_WAIT = 20000;
  // A lost connection and our own trouble are said apart, in the two sentences every site has (packages/net-words): LOST when
  // the phone says it has no connection or the last call never left it (`e`: what a fetch of its own threw), else OURS.
  var LOST = "No connection. Check your internet and try again.", OURS = "Something went wrong on our side. Try again in a minute.", noSignal = false;
  function net(e) { return e instanceof TypeError || noSignal || navigator.onLine === false ? LOST : OURS; }
  function rpcFetch(fn, args) {
    var ctl = window.AbortController ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, RPC_WAIT) : 0;
    var lost = function (e) { clearTimeout(timer); noSignal = !(ctl && ctl.signal.aborted); return { data: null, error: { message: "TypeError: " + (e && e.message || "Failed to fetch"), code: "", details: String(e), hint: "", slow: !!(ctl && ctl.signal.aborted) }, status: 0 }; };
    return fetch(SUPABASE_URL + "/rest/v1/rpc/" + fn, { method: "POST", headers: mmKeyHeaders(SUPABASE_KEY, { "Content-Type": "application/json" }), body: JSON.stringify(args || {}), signal: ctl ? ctl.signal : undefined })
      .then(function (res) {
        noSignal = false;
        return res.text().then(function (txt) {
          clearTimeout(timer);
          var body = null; try { body = txt ? JSON.parse(txt) : null; } catch (e) { body = txt; }
          if (res.ok) return { data: body, error: null, status: res.status };
          var err = body && typeof body === "object" ? body : { message: String(body || res.statusText) };
          return { data: null, error: { message: err.message || res.statusText, code: err.code || String(res.status), details: err.details || null, hint: err.hint || null }, status: res.status };
        }, lost);
      }, lost);
  }
  function sbClient() { if (!_sb) _sb = { rpc: rpcFetch }; return _sb; }
  // A call the database does not know yet (its migration not applied): 404, PGRST202.
  function unknownCall(r) { return !!(r && r.error && (r.error.code === "PGRST202" || r.status === 404)); }
  // No answer at all (the network) rather than a refusal the server gave.
  function noAnswer(r) { var m = String((r && r.error && r.error.message) || ""); return !!(r && r.error && (!r.status || /TypeError|fetch|network/i.test(m) && !r.error.code)); }
  function toAscii(s) { return asciiDigits(s); }

  /* How far riders get, counted per step without anyone in it (form_step, rentals 20261111030000): a step seen once
     per visit, a box refused at Continue, a registration, a refusal by its code. A test browser counts nothing.
     The first step (the company) is counted on its own, form 'pmhome' step 1, with the company picked as 'done';
     each company's own steps are numbered from 1 under its form: 'petromin' (Petromin and Petrolube: 1 the night,
     2 the details, 3 the bike, 4 Check and agree, as before the company step), 'pmdukan' (the same four) and
     'pmguest' (1 the account, 2 the night, 3 the bike, 4 Check and agree). */
  var FORM_ID = { emp: "petromin", dukan: "pmdukan", guest: "pmguest" };
  var seen = {};
  function track(ui, ev, field) {
    try {
      if (navigator.webdriver || editing) return;
      var home = ui <= 1, form = home ? "pmhome" : FORM_ID[KIND || "emp"], n = home ? 1 : ui - 1;
      if (ev === "view") { if (seen[form + n]) return; seen[form + n] = 1; }
      sbClient().rpc("form_step", { p_form: form, p_step: n, p_event: ev, p_field: String(field || "").toLowerCase().replace(/[^a-z_]/g, "").slice(0, 24), p_lang: html.lang }).then(function () {}, function () {});
    } catch (e) {}
  }
  stepHooks.push(function (n) { if (booted && $("#success").hidden) track(n, "view"); });
  // The company a rider went on with, once a visit for each.
  function trackPick() {
    var co = String(selectedCompany || "").toLowerCase(); if (!co || seen["pick" + co]) return;
    seen["pick" + co] = 1; track(1, "done", co);
  }

  /* Names hold letters, spaces and periods, as on the rentals site: a dash becomes a space
     ("Al-Harbi" is "Al Harbi", not "AlHarbi"), and digits, emoji and other signs are dropped as they
     are typed. Letters of every script and their combining marks stay (Hindi, Nepali and Bengali
     vowel signs). A period comes right after a letter ("Md. Rahman"): one that would start the name
     or a word, or follow another period, is dropped, as the database refuses it. So are the marks an emoji leaves
     behind when its picture is dropped (the variation selector U+FE0F, the keycap U+20E3) and anything else of
     U+2000-U+2BFF but spaces, which the database refuses too (_name_chars_ok): they are not seen in the box, so a
     name that kept one would be refused with nothing on the screen to take out. */
  var NAME_DASHES = /[\p{Pd}−]/gu, NAME_BAD = /[^\p{L}\p{M}\s.]|(?!\s)[\u2000-\u2bff]|[\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/gu;
  function nameSigns(v) { return String(v || "").replace(NAME_DASHES, " ").replace(NAME_BAD, ""); }
  function cleanName(v) { return nameSigns(v).replace(/\.{2,}/g, ".").replace(/(^|\s)\.+/g, "$1"); }
  function tidyName(v) { return cleanName(v).trim().replace(/\s+/g, " "); }
  // A name box's message: the given one, or back to the box's own ("Enter your full name").
  function nameMsg(f, msg) {
    var err = f && f.querySelector(".err"); if (!err) return;
    if (!err.hasAttribute("data-t0")) err.setAttribute("data-t0", err.getAttribute("data-t"));
    err.setAttribute("data-t", msg || err.getAttribute("data-t0")); render(err);
  }
  // What the rule drops goes on the spot, the caret kept where it was, and the reason stays under the box for three
  // seconds rather than flashing away on the next keystroke. A stray period just goes, without the reason: a period
  // may be typed.
  function onNameInput(el) {
    var f = el.closest(".field"), v = el.value, c = cleanName(v);
    if (c !== v) {
      var at = Math.max(0, (el.selectionStart == null ? c.length : el.selectionStart) - (v.length - c.length));
      el.value = c; try { el.setSelectionRange(at, at); } catch (e) {}
    }
    if (nameSigns(v) !== v) {
      el._nameHintUntil = Date.now() + 3000;
      clearTimeout(el._nameHintTimer);
      el._nameHintTimer = setTimeout(function () { if (el._nameHintUntil) { el._nameHintUntil = 0; f.classList.remove("invalid"); nameMsg(f); } }, 3000);
    }
    if (el._nameHintUntil > Date.now()) { f.classList.add("invalid"); nameMsg(f, NAME_CHARS); }
    else if (!f.classList.contains("invalid")) nameMsg(f);
  }
  // Leaving a name box tidies it as it is sent: no spaces at the ends, one between words.
  function onNameBlur(el) { var v = tidyName(el.value); if (v !== el.value) el.value = v; }
  $("#name").addEventListener("input", function () { onNameInput(this); });
  $("#name").addEventListener("blur", function () { onNameBlur(this); });
  var FIELD_ERR = { badge: "Enter your badge number", name: "Enter your full name", phone: "Enter a valid mobile number", height: "Enter your height in cm (100 to 250)", type: "Choose a bike type", session: "This session is no longer open", company: "Choose your company" };
  var FIELD_PANE = { session: "session", company: "company", badge: "details", name: "details", phone: "details", height: "bike", type: "bike" };

  /* The second step checks what rider_register checks, so Continue says it there and then: a badge of the characters
     the database takes (letters, digits, space . _ / # ’ -, at least one letter or digit), a name of two words, none
     of them an initial, and a number of 9 to 15 digits with its country code (9 is the fewest Find my booking, Edit and Cancel can prove a booking with). The third
     checks every companion, the fourth the two boxes. */
  var BADGE_OK = /^[A-Za-z0-9 ._\/#’-]{1,40}$/;
  // The phone box takes every calling code the account step does (the booking site's list), not the design's 29 alone:
  // each new code once in COUNTRIES (what a typed + code and a saved number are matched against), each country a row
  // of the picker, the Gulf first and the rest A to Z as before.
  (function () {
    var haveCode = {}, haveRow = {}, rest = COUNTRIES.slice(6);
    COUNTRIES.forEach(function (x) { haveCode[x[1]] = 1; haveRow[x[0] + x[1]] = 1; });
    ACCT.COUNTRY_CODES.forEach(function (x) {
      var code = x[0].slice(1), row = [x[1], code];
      if (!/^\d{1,4}$/.test(code) || haveRow[x[1] + code]) return;
      haveRow[x[1] + code] = 1; rest.push(row);
      if (!haveCode[code]) { haveCode[code] = 1; COUNTRIES.push(row); }
    });
    CC_SHOWN = COUNTRIES.slice(0, 6).concat(rest.concat([COUNTRIES[0]]).sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0; }));
    var was = cc.value; fillCC(cc); if (was) cc.value = was;
  })();
  var _phoneValidDesign = phoneValid;
  phoneValid = function () {
    if (!_phoneValidDesign()) return false;
    var all = (cc.value + nationalDigits()).length;
    return cc.value === "966" || (all >= 9 && all <= 15);
  };
  var _validatePaneDesign = validatePane;
  validatePane = function (p) {
    var ok = _validatePaneDesign(p), bad = -1;
    if (p === "details") {
      var badge = toAscii($("#badge").value).trim();
      if (KIND === "emp" && badge && (!BADGE_OK.test(badge) || !/[A-Za-z0-9]/.test(badge))) { setError("f-badge", true); ok = false; }
      var nm = tidyName($("#name").value);
      if (nm && !/\s/.test(nm)) { $("#name")._nameHintUntil = 0; setError("f-name", true, "Enter your full name"); ok = false; }
      else if (nm && nameShort(nm)) { $("#name")._nameHintUntil = 0; setError("f-name", true, NAME_SHORT); ok = false; }
    }
    if (p === "bike" && KIND === "emp") {
      bad = companions.map(companionFault).indexOf(true);
      if (bad >= 0) { ok = false; if (booted) openRider(bad, true); }
    }
    if (p === "account") ok = guestReady() && ok; // signed in, with what the booking needs of the account
    if (p === "check") {
      if (!editing && KIND !== "guest" && !$("#privacy").checked) { setError("f-privacy", true); ok = false; }
      if (!$("#waiver").checked) { setError("f-waiver", true, "Please accept the waiver to continue."); ok = false; }
    }
    var n = stepOf(p);
    if (!ok && booted) document.querySelectorAll('.step[data-step="' + n + '"] .field.invalid').forEach(function (f) { track(n, "error", f.id.replace(/^f-/, "").replace(/-/g, "_")); });
    if (!ok && booted && bad >= 0) track(n, "error", "rider");
    if (ok && booted && p === "company") trackPick();
    return ok;
  };
  // The box to focus is on the step on screen: a message left on another step is not jumped to.
  // Every wrong box of that step is listed at the top, each a link to it (the summary the other forms show,
  // forms/shared/account.js); a companion's dialog, open on what is wrong with them, keeps the focus.
  function wrongBoxes() {
    return Array.prototype.filter.call(document.querySelectorAll(".step:not([hidden]) .field.invalid[id]"), function (f) { return f.getClientRects().length > 0; })
      .map(function (f) { var e = f.querySelector(".err"); return { id: f.id, text: e ? e.textContent : "" }; }).filter(function (x) { return x.text; });
  }
  var errPrefix = "";
  var errsum = MMAccount.errorSummary($("#errsum"), {
    // A question's text box (or tick) first, then its choices, then its list: never the country code before a number.
    focus: function (id) {
      var f = document.getElementById(id), el = f && (f.querySelector("input:not([type=hidden])") || f.querySelector("[role=radio]") || f.querySelector("select:not(.cc)")); if (!el) return;
      el.focus({ preventScroll: true }); f.scrollIntoView({ block: "center", behavior: REDUCED ? "auto" : "smooth" });
    },
    // The page's title starts "Error:" while the summary shows.
    changed: errTitle
  });
  function errTitle() {
    if (errPrefix && document.title.indexOf(errPrefix) === 0) document.title = document.title.slice(errPrefix.length);
    errPrefix = errsum.on() ? t("Error:") + " " : "";
    if (errPrefix) document.title = errPrefix + document.title;
  }
  focusInvalid = function () { if (!$("#rider-dialog").open) errsum.show(wrongBoxes()); };
  var _setErrorDesign = setError;
  setError = function (id, on, msg, args) { _setErrorDesign(id, on, msg, args); if (errsum.on()) errsum.refresh(wrongBoxes()); };
  stepHooks.push(function () { errsum.hide(); });
  langHooks.push(function () { if (errsum.on()) { errsum.refresh(wrongBoxes()); errTitle(); } });
  // While a registration is on its way, nothing that changes the form underneath it can be pressed.
  var submitting = false;
  var _setLoadingDesign = setLoading;
  setLoading = function (on) {
    submitting = !!on; _setLoadingDesign(on);
    $("#back").disabled = !!on; $("#cancel-edit").disabled = !!on;
    document.querySelectorAll("#review .rv-change").forEach(function (b) { b.disabled = !!on; }); // the review's Change too
  };
  // An edit opened from a saved confirmation knows its night before the calendar answers (or after the night has left
  // the list): the review and the registration use it while it is the one picked.
  var _collectDesign = collect;
  collect = function () {
    var d = _collectDesign();
    if (!d.session && editing && editing.session && editing.session.id === selectedSession) d.session = editing.session;
    d.name = tidyName(d.name);
    d.badge = toAscii(d.badge).trim();
    if (KIND === "guest") guestCollect(d); // the account's name and mobile, the company typed
    return d;
  };

  /* Sessions: three grey cards while the calendar answers (nothing reads as "No upcoming sessions" before it has),
     and with no night to offer, the WhatsApp line beside the message. */
  var sessionsLoading = 0, sessionsAsked = 0, sessionsFailed = false;
  var _renderSessionsDesign = renderSessions;
  renderSessions = function () {
    var busy = sessionsLoading > 0 && !sessions.length;
    sessionsEl.setAttribute("aria-busy", String(busy));
    if (busy) {
      sessionsEl.innerHTML = '<div class="session skeleton" aria-hidden="true"><span></span><span></span></div>'.repeat(3);
      return;
    }
    // A calendar that never answered is not "No upcoming sessions": it says so, with a button that asks again.
    if (sessionsFailed && !sessions.length) {
      sessionsEl.innerHTML = "";
      var p = document.createElement("p"); p.className = "sessions-empty"; p.setAttribute("data-t", net()); render(p); sessionsEl.appendChild(p);
      var b = document.createElement("button"); b.type = "button"; b.id = "sessions-retry"; b.className = "pill sessions-help"; b.setAttribute("data-t", "Try again"); render(b);
      b.addEventListener("click", function () { loadSessions(); }); sessionsEl.appendChild(b);
    } else _renderSessionsDesign();
    if (!sessions.length) {
      var a = document.createElement("a"); a.className = "pill sessions-help"; a.href = "https://wa.me/966566668818"; a.target = "_blank"; a.rel = "noopener";
      a.setAttribute("data-t", "Need help? WhatsApp us"); render(a); sessionsEl.appendChild(a);
    }
  };
  // Only the latest ask paints: an older, slower answer (boot, then Edit) never replaces a newer one.
  var draftNight = null;
  async function loadSessions() {
    var mine = ++sessionsAsked;
    sessionsLoading++; renderSessions();
    try {
      var r = await sbClient().rpc("rider_sessions", { p_source: SOURCE });
      if (r.error) throw r.error;
      if (mine === sessionsAsked) { sessionsLoading = 0; sessionsFailed = false; setNights(Array.isArray(r.data) ? r.data : []); }
    } catch (err) { if (mine === sessionsAsked) { sessionsLoading = 0; sessionsFailed = true; setNights([]); showBanner(net()); } }
  }
  // An edit keeps its booking's night while it is the one picked, though the calendar did not answer or no longer lists
  // it (collect() then takes the night from the booking): the list alone would unpick it and send the rider to step 1.
  function setNights(list) {
    var keep = editing && editing.session && editing.session.id === selectedSession ? selectedSession : null;
    setSessions(list);
    if (keep && !selectedSession) selectedSession = keep;
    // The night a half-filled form was kept with (guest.js draftPut), while the calendar still lists it.
    if (draftNight && !editing && !selectedSession && sessions.some(function (s) { return s.id === draftNight; })) { selectedSession = draftNight; renderSessions(); }
    if (selectedSession) draftNight = null;
  }
  // The night step asks the calendar again when the last ask got no answer (a weak signal at boot).
  stepHooks.push(function (n) { if (paneAt(n) === "session" && sessionsFailed && !sessionsLoading) loadSessions(); });

  /* Dialogs: every one is centred on the screen (the owner's rule for pop-ups); a tap on the backdrop closes the
     ones that only show text. */
  function openDialog(d) { if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", ""); }
  function closeDialog(d) { if (d.close) { if (d.open) d.close(); } else d.removeAttribute("open"); }
  // A question with two answers (remove a rider, cancel a booking): resolves true for yes.
  function ask(text, yes, no, danger) {
    var d = $("#ask-dialog");
    $("#ask-text").textContent = text;
    $("#ask-yes").textContent = t(yes); $("#ask-no").textContent = t(no);
    $("#ask-yes").classList.toggle("danger", !!danger);
    openDialog(d); $("#ask-no").focus();
    return new Promise(function (res) {
      function done(v) { $("#ask-yes").onclick = $("#ask-no").onclick = null; d.onclose = null; closeDialog(d); res(v); }
      $("#ask-yes").onclick = function () { done(true); };
      $("#ask-no").onclick = function () { done(false); };
      d.onclose = function () { done(false); };
    });
  }

  /* Companions: up to four extra riders under the same booking number, each a card on the third step (name, height,
     bike) with Change and Remove. A companion is written in a centred dialog, its three boxes judged together on Save,
     so a party of five stays a short list rather than fifteen boxes (GOV.UK / DWP "add another"). */
  var companions = [];
  /* The companions the desk added (rider_party_add) are listed with the party, read-only, and never sent back from
     here: a phone's save leaves them alone, so sending them would only write them a second time (rider_lookup marks
     them 'desk', rentals). They count towards the four. */
  var deskRiders = [];
  var ridersEl = $("#riders");
  function cmOf(h) { return t("{n} cm", { n: h }); }
  // A rider's height and bike on one line; one the desk left blank is left out.
  function riderMeta(c) { return [c.height ? cmOf(heightOf(String(c.height)) || c.height) : "", c.type ? t(c.type) : ""].filter(Boolean).join(" · "); }
  /* Road: a bike the desk may give (the database takes Road, Hybrid and Mountain) that the form does not offer. Its tile
     shows only on a booking that holds it, so an edit keeps it rather than being made to change it. */
  function roadTile(group, on) { var b = group.querySelector('.tile[data-v="Road"]'); if (b) { b.hidden = !on; b.disabled = !on; } }
  function companionFault(c) { var h = heightOf(String(c.height || "")); return !c.name || nameShort(c.name) || !(h >= 100 && h <= 250) || (c.type !== "Hybrid" && c.type !== "Mountain" && c.type !== "Road"); }
  function renderCompanions() {
    ridersEl.innerHTML = "";
    companions.forEach(function (c, i) {
      var id = "rider-" + i;
      var row = document.createElement("div"); row.className = "rider"; row.setAttribute("role", "listitem"); row.setAttribute("data-i", String(i));
      row.innerHTML =
        '<div class="rider-main"><b class="rider-head" id="' + id + '-head"></b><span class="rider-name-v" dir="auto"></span><span class="rider-meta"></span></div>' +
        '<div class="rider-acts"><button type="button" class="rider-change" id="' + id + '-change" aria-labelledby="' + id + '-change ' + id + '-head" data-t="Change">Change</button>' +
        '<button type="button" class="rider-remove" id="' + id + '-remove" aria-labelledby="' + id + '-remove ' + id + '-head" data-t="Remove">Remove</button></div>';
      row.querySelector(".rider-head").textContent = t("Rider {n}", { n: i + 2 });
      row.querySelector(".rider-name-v").textContent = c.name || "";
      row.querySelector(".rider-meta").textContent = riderMeta(c);
      row.classList.toggle("invalid", companionFault(c));
      row.querySelectorAll("[data-t]").forEach(render);
      ridersEl.appendChild(row);
    });
    deskRiders.forEach(function (c, j) {
      var row = document.createElement("div"); row.className = "rider"; row.setAttribute("role", "listitem");
      row.innerHTML = '<div class="rider-main"><b class="rider-head"></b><span class="rider-name-v" dir="auto"></span><span class="rider-meta"></span></div>';
      row.querySelector(".rider-head").textContent = t("Rider {n}", { n: companions.length + j + 2 });
      row.querySelector(".rider-name-v").textContent = c.name || "";
      row.querySelector(".rider-meta").textContent = riderMeta(c);
      ridersEl.appendChild(row);
    });
    $("#add-rider").hidden = companions.length + deskRiders.length >= 4;
    setError("f-riders", false);
  }
  langHooks.push(renderCompanions);
  var riderAt = -1;
  var rdTypes = $("#rd-types"), rdType = null;
  rdTypes.addEventListener("click", function (e) {
    var tile = e.target.closest(".tile"); if (!tile) return;
    rdType = tile.getAttribute("data-v");
    rdTypes.querySelectorAll(".tile").forEach(function (b) { b.setAttribute("aria-checked", String(b === tile)); });
    syncRoving(rdTypes); setError("rd-f-type", false);
  });
  radioKeys(rdTypes);
  // Opens the dialog on companion i (a new one at the end); `judge` shows what is wrong with it straight away (a
  // companion the server refused, or one saved before a rule).
  function openRider(i, judge, serverMsg) {
    var c = companions[i] || { name: "", height: "", type: "" };
    riderAt = i;
    var head = $("#rd-title"); head.setAttribute("data-args", JSON.stringify({ n: i + 2 })); render(head);
    $("#rd-name").value = c.name || ""; $("#rd-height").value = c.height != null ? String(c.height) : "";
    rdType = c.type || null;
    roadTile(rdTypes, c.type === "Road");
    rdTypes.querySelectorAll(".tile").forEach(function (b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === rdType)); });
    syncRoving(rdTypes);
    ["rd-f-name", "rd-f-height", "rd-f-type"].forEach(function (id) { setError(id, false); nameMsg($("#" + id)); });
    openDialog($("#rider-dialog"));
    if (judge) { riderCheck(serverMsg); return; }
    $("#rd-name").focus();
  }
  // Every box of the companion judged at once, each message under its box; the first wrong box takes the focus.
  function riderCheck(serverMsg) {
    var nm = tidyName($("#rd-name").value), h = heightOf($("#rd-height").value), first = null;
    $("#rd-name").value = nm;
    function bad(id, msg, el) { setError(id, true, msg); if (!first) first = el; }
    if (!nm) bad("rd-f-name", null, $("#rd-name"));
    else if (nameShort(nm)) bad("rd-f-name", RIDER_SHORT, $("#rd-name"));
    else if (serverMsg && serverMsg.field === "name") bad("rd-f-name", serverMsg.msg, $("#rd-name"));
    if (!(h >= 100 && h <= 250)) bad("rd-f-height", null, $("#rd-height"));
    var road = rdTypes.querySelector('.tile[data-v="Road"]');
    if (rdType !== "Hybrid" && rdType !== "Mountain" && !(rdType === "Road" && road && !road.hidden)) bad("rd-f-type", null, rdTypes.querySelector(".tile"));
    if (first) first.focus();
    return !first;
  }
  $("#rd-name").addEventListener("input", function () { setError("rd-f-name", false); onNameInput(this); });
  $("#rd-name").addEventListener("blur", function () { onNameBlur(this); });
  $("#rd-height").addEventListener("input", function () { if ($("#rd-f-height").classList.contains("invalid") && heightOk(this.value)) setError("rd-f-height", false); });
  $("#rd-height").addEventListener("blur", function () { onceUp(function () { if ($("#rd-height").value.trim()) setError("rd-f-height", !heightOk($("#rd-height").value)); }); });
  $("#rider-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!riderCheck()) return;
    var c = { name: tidyName($("#rd-name").value), height: String(heightOf($("#rd-height").value)), type: rdType };
    var i = riderAt; if (i >= companions.length) { i = companions.length; companions.push(c); } else companions[i] = c;
    riderAt = -1;
    closeDialog($("#rider-dialog"));
    renderCompanions();
    var btn = ridersEl.querySelector('.rider[data-i="' + i + '"] .rider-change'); if (btn) btn.focus();
  });
  $("#rd-cancel").addEventListener("click", function () { riderAt = -1; closeDialog($("#rider-dialog")); $("#add-rider").hidden ? ridersEl.querySelector(".rider-change") && ridersEl.querySelector(".rider-change").focus() : $("#add-rider").focus(); });
  $("#add-rider").addEventListener("click", function () { if (companions.length + deskRiders.length >= 4) { setError("f-riders", true); return; } openRider(companions.length); });
  ridersEl.addEventListener("click", function (e) {
    var row = e.target.closest(".rider"); if (!row) return;
    var i = Number(row.getAttribute("data-i"));
    if (e.target.closest(".rider-change")) { openRider(i, companionFault(companions[i])); return; }
    if (e.target.closest(".rider-remove")) {
      var who = companions[i] && companions[i].name || t("Rider {n}", { n: i + 2 });
      ask(t("Remove {name} from this booking?", { name: who }), "Remove", "Keep it", true).then(function (yes) {
        if (!yes) return;
        companions.splice(i, 1); renderCompanions();
        var to = ridersEl.querySelector(".rider-change") || $("#add-rider"); if (to && !to.hidden) to.focus();
      });
    }
  });
  function companionArgs() { return companions.map(function (c) { return { name: tidyName(c.name), height: heightOf(String(c.height || "")), type: c.type }; }); }
  function showParty(d) {
    var n = 1 + (kindOfRecord(d) === "emp" ? (d.riders || []).length : 0);
    $("#chip-riders").hidden = n < 2; $("#chip-riders-value").textContent = String(n);
    var note = $("#riders-note"); note.hidden = n < 2;
    if (n >= 2) { note.setAttribute("data-t", "Riding with: {names}"); note.setAttribute("data-args", JSON.stringify({ names: d.riders.map(function (c) { return c.name; }).join(", ") })); render(note); }
  }

  /* The fourth step: every answer on one page, each part with its Change (GOV.UK "check answers"). A change goes to
     its step, and Continue there comes straight back here. */
  // A row of the summary: what (a label, or a rider's name as it was typed) and the answer.
  function reviewRow(k, v, ltr, asIs) {
    return '<div class="rv-row"><span class="rv-k"' + (asIs ? ' dir="auto"' : "") + ">" + esc(asIs ? k : t(k)) + '</span><span class="rv-v"' + (ltr ? ' dir="ltr"' : ' dir="auto"') + ">" + esc(v) + "</span></div>";
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function renderReview() {
    var d = collect(), box = $("#review"), s = d.session;
    var part = function (pane, key, rows) {
      var n = stepOf(pane);
      return '<section class="rv" aria-labelledby="rv-h' + n + '"><div class="rv-head"><h3 id="rv-h' + n + '">' + esc(t(key)) + '</h3>' +
        '<button type="button" class="rv-change" data-go="' + n + '" id="rv-c' + n + '" aria-labelledby="rv-c' + n + ' rv-h' + n + '">' + esc(t("Change")) + "</button></div>" + rows + "</section>";
    };
    var c = s && collectIso(s), ph = String(d.phone || ""), code = cc.value;
    if (KIND !== "guest" && ph.indexOf("+" + code) === 0) ph = "+" + code + " " + ph.slice(code.length + 1);
    var night = part("session", "Session", s ? reviewRow("Session", fmtDate(s.start) + comma() + " " + (s.end ? span(fmtTime(s.start), fmtTime(s.end)) : fmtTime(s.start)) + (nightTitle(s) ? " · " + nightTitle(s) : "")) +
      (c ? reviewRow("Bike pickup", fmtTime(c)) : "") + reviewRow("Where", placeOf(s)) : "");
    if (KIND === "guest") {
      // The account's name and mobile, the company typed, then the night and the bike.
      box.innerHTML = part("account", "Your account", reviewRow("Name", d.name) + reviewRow("Mobile number", ph, true) + reviewRow("Company", d.company || "")) +
        night + part("bike", "Bike", reviewRow("Bike", d.type ? t(d.type) : ""));
      return;
    }
    // Each rider is a row of their own: the name, then height and bike.
    var bikes = reviewRow(d.name || t("Name"), [d.height ? cmOf(d.height) : "", d.type ? t(d.type) : ""].filter(Boolean).join(" · "), false, true);
    if (KIND === "emp") companions.concat(deskRiders).forEach(function (x) { bikes += reviewRow(tidyName(x.name), riderMeta(x), false, true); });
    box.innerHTML =
      // Dukan's employees are on Dukan's own steps: the company is not a question left to change there.
      (KIND === "emp" ? part("company", "Company", reviewRow("Company", d.company || "")) : "") + night +
      part("details", "Your details", (KIND === "emp" ? reviewRow("Badge", d.badge, true) : "") + reviewRow("Name", d.name) + reviewRow("Mobile number", ph, true)) +
      part("bike", "Bike", bikes);
  }
  $("#review").addEventListener("click", function (e) {
    var b = e.target.closest(".rv-change"); if (!b || submitting) return; // nothing changes under a registration on its way
    returnTo = STEPS; goStep(Number(b.getAttribute("data-go")));
  });
  stepHooks.push(function (n) { if (n === STEPS) renderReview(); });
  langHooks.push(function () { if (step === STEPS && $("#success").hidden) renderReview(); });

  /* Booking QR: MMP-<booking number>, the same shape as the rentals tickets (MMC-...), so the
     desk's scanner opens this booking with a Check in button. Drawn whenever the confirmation shows.
     On a canvas, white quiet zone included, as the rentals tickets since 2026-10-05: Samsung
     Internet's dark mode recolours every SVG (the code came out light on dark and did not scan) and
     leaves a canvas alone. The SVG stays as the fallback where a canvas cannot be drawn. */
  function drawQr(d) {
    var box = $("#qr"); if (!box) return;
    box.innerHTML = "";
    if (!d || !d.bookingNo || typeof qrcode !== "function") return;
    // An invited guest's booking is an ordinary booking: its code is the booking's own (ref, MMC-12-abcdef), which the
    // desk's scanner reads straight into check-in. A registration's is MMP-<number>, which opens it on the Petromin page.
    var code = kindOfRecord(d) === "guest" ? String(d.ref || "") : "MMP-" + String(d.bookingNo).toUpperCase();
    if (!code) return;
    var q;
    try { q = qrcode(0, "M"); q.addData(code); q.make(); } catch (e) { return; }
    try {
      var n = q.getModuleCount(), pad = 3, cell = 8, size = (n + pad * 2) * cell;
      var cv = document.createElement("canvas"), ctx = cv.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      cv.width = size; cv.height = size;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#000";
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect((c + pad) * cell, (r + pad) * cell, cell, cell);
      cv.setAttribute("aria-hidden", "true");
      cv.setAttribute("data-code", code);
      box.appendChild(cv);
    } catch (e) {
      try { box.innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch (e2) {}
    }
  }
  /* An amount as the website's tickets write it (apps/web/src/components/booking/Sar.tsx): the riyal sign (U+20C1, the
     site's own font file) left of the number in every language, isolated left to right; two decimals when the amount
     has a fraction (57.50), none when it is whole (75). The sign is drawn for the eye alone, and a word a screen reader
     reads ("SAR", in Arabic "ريال") follows it out of sight. */
  var RIYAL = String.fromCharCode(0x20c1);
  function riyalNum(n) { var v = Math.round((Number(n) || 0) * 100) / 100; return v % 1 === 0 ? String(v) : v.toFixed(2); }
  function priceHtml(n) { return '<bdi class="amt" dir="ltr"><span class="amt-sign" aria-hidden="true">' + RIYAL + '</span><span class="sr">' + esc(t("SAR")) + "</span> " + riyalNum(n) + "</bdi>"; }
  function priced(d) { return !!d && d.price != null && d.price !== "" && isFinite(Number(d.price)); }
  /* What each kind of ticket adds: Dukan's employee and a guest see the bike they asked for; a guest the fare paid at
     the desk and, on a full night, the booking's status (a status word only, never a place in the line). A guest's
     booking made on the old page has no account behind it: it can be cancelled here, not changed. */
  // A guest waiting for a place has no place to save: no wallet pass and no calendar reminder (as the booking app).
  function waitlisted(d) { return !!d && kindOfRecord(d) === "guest" && d.status === "waitlist"; }
  function paintBooking(d) {
    var k = kindOfRecord(d), ty = d && (d.type === "Hybrid" || d.type === "Mountain" || d.type === "Road") ? d.type : "";
    $("#tk-type").hidden = k === "emp" || !ty; if (ty) $("#tk-type-value").textContent = t(ty);
    var fare = k === "guest" && priced(d);
    $("#tk-price").hidden = !fare; $("#tk-price-value").innerHTML = fare ? priceHtml(d.price) : "";
    var wl = waitlisted(d), h = $("#success .title");
    h.setAttribute("data-t", wl ? "You're on the waitlist" : "You are registered"); render(h);
    $("#result").hidden = wl;
    $("#tk-status").hidden = !wl;
    $("#calendar").hidden = wl;
    $("#edit").hidden = k === "guest" && !!d && d.account === false;
  }
  // The night's facts on the ticket: when bikes are handed out, where, and the way there (the circuit's map link).
  function paintFacts(d) {
    var s = d && d.session, c = collectIso(s);
    $("#tk-pickup").hidden = !c; if (c) $("#tk-pickup-value").textContent = fmtTime(c);
    $("#tk-place").hidden = !s; if (s) $("#tk-place-value").textContent = placeOf(s);
    $("#directions").hidden = !s || !!s.place;
  }
  langHooks.push(function () {
    if (!current) return;
    var rr = $("#result"); rr.setAttribute("data-args", JSON.stringify({ d: sessionLabel(current.session) })); render(rr);
    paintSession(current);
    paintFacts(current);
    paintBooking(current);
  });
  // The night on the ticket: its date and its time each kept whole, so a narrow column never leaves "PM" (or the
  // Arabic "م") alone on a line.
  function paintSession(d) {
    var s = d && d.session, el = $("#chip-session-value"); if (!s || !el) return;
    el.innerHTML = '<span class="nw">' + esc(fmtDate(s.start)) + comma() + "</span> " + '<span class="nw">' + esc(fmtTime(s.start)) + "</span>";
  }
  var _showSuccessDesign = showSuccess;
  showSuccess = function (d) {
    setNotice(null); // "Your booking was cancelled." is about the booking before (the cancel sets it again after)
    errsum.hide(); // what was wrong on the form left behind (Cancel on Register another) is not about this ticket
    _showSuccessDesign(d); drawQr(current); showParty(current); paintFacts(current); paintSession(current); paintBooking(current);
    var n = $("#tk-name"); if (n) n.textContent = (current && current.name) || "";
    setNote(null); drawOthers(); paintWallet();
  };
  /* The notice's text. Tables carry each column's name on every cell, so a phone can show a row
     as a card (see .pv-body in styles.css). */
  function pvTable(head, rows) {
    return "<table><thead><tr>" + head.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + r.map(function (c, i) { return '<td data-label="' + head[i] + '">' + c + "</td>"; }).join("") + "</tr>"; }).join("") +
      "</tbody></table>";
  }
  var PV_MAIL = '<a href="mailto:info@micromobility.sa">info@micromobility.sa</a>';
  // The website's own page for the notice (it opens whatever the site's state); a ?privacy query is
  // the booking app's, and the website answered it with its home page.
  var PV_SITE = '<a href="https://micromobility.sa/privacy" target="_blank" rel="noopener">micromobility.sa/privacy</a>';
  // The notice's version: the day it was last updated (its first line below), as 'YYYY-MM-DD', the
  // shape the booking site records its own notice in. A new registration sends it as p_privacy, the
  // box ticked. Change it together with the "Last updated" lines.
  var PRIVACY_VERSION = "2026-09-22";
  var PV_EMP = {
    en: '<p class="pv-upd">Last updated: 22 September 2026</p>' +
      "<h3>Who we are</h3>" +
      "<p><b>شركة التنقل الدقيق المحدودة</b> (MicroMobility Company Ltd.), unified number 7041881512, Building 7933, Ibn Anuq Al Fedha Street, Al Mansurah District, Riyadh 12692. We run the bike rides your employer arranges. Contact: " + PV_MAIL + ".</p>" +
      "<h3>What this form collects, and why</h3>" +
      pvTable(["Data", "Required?", "Why"], [
        ["Badge number, company", "Required", "To confirm you work for Petromin or Petrolube, and to bill the right company"],
        ["Full name, mobile number", "Required", "To find your booking and reach you at the desk"],
        ["Session", "Required", "To book your place on the ride"],
        ["Height, bike type", "Required", "To give you a bike that fits"],
        ["Companions’ names, heights, bike types", "Optional", "So each companion gets a bike under your booking number. Only add people who are happy for you to."],
        ["Booking number, check-in and return times, price", "Created when you ride", "Running the ride and billing your employer"]
      ]) +
      "<h3>Legal basis</h3>" +
      "<p>Running the ride your employer arranged for you, keeping the billing records the law requires, and, for companions’ details, our legitimate interest in giving each rider a bike. We use the data only for these purposes. Without the required details we cannot register you.</p>" +
      "<h3>Who receives it, and where it is kept</h3>" +
      "<ul><li><b>Our staff</b>, who run the ride.</li>" +
      "<li><b>Your employer</b> (Petromin or Petrolube): the names of the riders on its rides, and nothing else.</li>" +
      "<li><b>Supabase</b>, which hosts our database in <b>Frankfurt, Germany</b>, in the European Union. We transfer your data there only to run the ride, and only what that needs.</li>" +
      "<li><b>Cloudflare</b>, which serves this page.</li></ul>" +
      "<p>We do not sell your data. It is encrypted while it travels, and only our staff can see it.</p>" +
      "<h3>How long we keep it</h3>" +
      "<p>Registrations are kept for the ride and its billing. Billed rides are kept for 10 years, because the law requires financial records, then destroyed or anonymised.</p>" +
      "<h3>Your rights</h3>" +
      "<p>You can ask to see your data, get a copy, have it corrected or completed, or have it destroyed once it is no longer needed. Email " + PV_MAIL + "; we reply within 30 days. You can also complain to the Saudi Data &amp; AI Authority (SDAIA).</p>" +
      "<p>The full Privacy Notice for accounts and bookings on our website is at " + PV_SITE + ".</p>",
    ar: '<p class="pv-upd">آخر تحديث: 22 سبتمبر 2026</p>' +
      "<h3>من نحن</h3>" +
      "<p><b>شركة التنقل الدقيق المحدودة</b>، الرقم الموحد 7041881512، مبنى 7933، شارع ابن عنق الفضة، حي المنصورة، الرياض 12692. ننظّم رحلات الدراجات التي يرتّبها صاحب عملك. للتواصل: " + PV_MAIL + ".</p>" +
      "<h3>ما يجمعه هذا النموذج ولماذا</h3>" +
      pvTable(["البيانات", "إلزامي؟", "الغرض"], [
        ["رقم البطاقة والشركة", "إلزامي", "للتأكد من أنك من موظفي بترومين أو بترولوب، ولإصدار الفاتورة للشركة الصحيحة"],
        ["الاسم الكامل ورقم الجوال", "إلزامي", "للعثور على حجزك والتواصل معك عند المكتب"],
        ["الجلسة", "إلزامي", "لحجز مكانك في الرحلة"],
        ["الطول ونوع الدراجة", "إلزامي", "لتوفير دراجة بمقاس مناسب لك"],
        ["أسماء المرافقين وأطوالهم وأنواع دراجاتهم", "اختياري", "ليحصل كل مرافق على دراجة ضمن رقم حجزك. لا تضف إلا من يوافق على ذلك."],
        ["رقم الحجز وأوقات تسجيل الوصول والإرجاع والسعر", "تُسجَّل عند الركوب", "تشغيل الرحلة وإصدار الفاتورة لصاحب عملك"]
      ]) +
      "<h3>المسوّغ النظامي</h3>" +
      "<p>تنظيم الرحلة التي رتّبها لك صاحب عملك، وحفظ سجلات الفوترة التي يوجبها النظام، ومصلحتنا المشروعة في توفير دراجة لكل راكب فيما يخص بيانات المرافقين. لا نستخدم البيانات إلا لهذه الأغراض، ودون البيانات الإلزامية لا يمكننا تسجيلك.</p>" +
      "<h3>من يتلقاها وأين تُحفظ</h3>" +
      "<ul><li><b>موظفونا</b> الذين يديرون الرحلة.</li>" +
      "<li><b>صاحب عملك</b> (بترومين أو بترولوب): أسماء الراكبين في رحلاته فقط، ولا شيء غير ذلك.</li>" +
      "<li><b>Supabase</b> التي تستضيف قاعدة بياناتنا في <b>فرانكفورت بألمانيا</b>، في الاتحاد الأوروبي، ولا ننقل بياناتك إليها إلا لتشغيل الرحلة وبالقدر الذي تحتاجه فقط.</li>" +
      "<li><b>Cloudflare</b> التي تقدّم هذه الصفحة.</li></ul>" +
      "<p>لا نبيع بياناتك. تُشفَّر أثناء انتقالها، ولا يطّلع عليها إلا موظفونا.</p>" +
      "<h3>مدة الاحتفاظ بها</h3>" +
      "<p>نحتفظ بالتسجيلات لأجل الرحلة وفوترتها، ونحتفظ بالرحلات المفوترة 10 سنوات لأن النظام يوجب حفظ السجلات المالية، ثم نتلفها أو نزيل ما يحدد الهوية منها.</p>" +
      "<h3>حقوقك</h3>" +
      "<p>يحق لك طلب الاطلاع على بياناتك، والحصول على نسخة منها، وتصحيحها أو إكمالها، وإتلافها متى انتهت الحاجة إليها. راسلنا على " + PV_MAIL + "، وسنرد خلال 30 يومًا. ويحق لك أيضًا تقديم شكوى إلى الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا).</p>" +
      "<p>إشعار الخصوصية الكامل للحسابات والحجوزات على موقعنا متاح على " + PV_SITE + ".</p>"
  };
  /* Dukan's employees read Dukan's own notice (its version is recorded with their registration). It names MicroMobility
     and Dukan only: the services that host the database and deliver the page are named in the full notice it links to. */
  var PRIVACY_VERSION_DUKAN = "dukan-2026-11-13";
  var PV_DUKAN = {
    en: '<p class="pv-upd">Last updated: 13 November 2026</p>' +
      "<h3>Who we are</h3>" +
      "<p><b>شركة التنقل الدقيق المحدودة</b> (MicroMobility Company Ltd.), unified number 7041881512, Building 7933, Ibn Anuq Al Fedha Street, Al Mansurah District, Riyadh 12692. We run the bike rides your employer, Dukan, arranges. Contact: " + PV_MAIL + ".</p>" +
      "<h3>What this form collects, and why</h3>" +
      pvTable(["Data", "Required?", "Why"], [
        ["Full name, mobile number", "Required", "To book your place, find your booking, reach you at the desk and bill Dukan for your ride"],
        ["Session", "Required", "To book your place on the ride"],
        ["Height, bike type", "Required", "To give you a bike that fits"],
        ["Booking number, bike, check-in and return times, price", "Created when you ride", "Running the ride and billing your employer"]
      ]) +
      "<h3>Legal basis</h3>" +
      "<p>Running the ride your employer arranged for you, and keeping the billing records the law requires. We use the data only for these purposes. Without the required details we cannot register you.</p>" +
      "<h3>Who receives it, and where it is kept</h3>" +
      "<ul><li><b>Our staff</b>, who run the ride.</li>" +
      "<li><b>Your employer</b> (Dukan): the names of the riders on its rides, and nothing else.</li>" +
      "<li><b>The service that hosts our database</b>, in <b>Frankfurt, Germany</b>, in the European Union. We transfer your data there only to run the ride, and only what that needs.</li>" +
      "<li><b>The service that delivers this page</b> to your phone.</li></ul>" +
      "<p>We do not sell your data. It is encrypted while it travels, and only our staff can see it.</p>" +
      "<h3>How long we keep it</h3>" +
      "<p>Registrations are kept for the ride and its billing. Billed rides are kept for 10 years, because the law requires financial records, then destroyed or anonymised.</p>" +
      "<h3>Your rights</h3>" +
      "<p>You can ask to see your data, get a copy, have it corrected or completed, or have it destroyed once it is no longer needed. Email " + PV_MAIL + "; we reply within 30 days. You can also complain to the Saudi Data &amp; AI Authority (SDAIA).</p>" +
      "<p>The full Privacy Notice, which names the services above, is at " + PV_SITE + ".</p>",
    ar: '<p class="pv-upd">آخر تحديث: 13 نوفمبر 2026</p>' +
      "<h3>من نحن</h3>" +
      "<p><b>شركة التنقل الدقيق المحدودة</b>، الرقم الموحد 7041881512، مبنى 7933، شارع ابن عنق الفضة، حي المنصورة، الرياض 12692. ننظّم رحلات الدراجات التي يرتّبها صاحب عملك، الدكان. للتواصل: " + PV_MAIL + ".</p>" +
      "<h3>ما يجمعه هذا النموذج ولماذا</h3>" +
      pvTable(["البيانات", "إلزامي؟", "الغرض"], [
        ["الاسم الكامل ورقم الجوال", "إلزامي", "لحجز مكانك والعثور على حجزك والتواصل معك عند المكتب وإصدار فاتورة رحلتك للدكان"],
        ["الجلسة", "إلزامي", "لحجز مكانك في الرحلة"],
        ["الطول ونوع الدراجة", "إلزامي", "لتوفير دراجة بمقاس مناسب لك"],
        ["رقم الحجز والدراجة وأوقات تسجيل الوصول والإرجاع والسعر", "تُسجَّل عند الركوب", "تشغيل الرحلة وإصدار الفاتورة لصاحب عملك"]
      ]) +
      "<h3>المسوّغ النظامي</h3>" +
      "<p>تنظيم الرحلة التي رتّبها لك صاحب عملك، وحفظ سجلات الفوترة التي يوجبها النظام. لا نستخدم البيانات إلا لهذه الأغراض، ودون البيانات الإلزامية لا يمكننا تسجيلك.</p>" +
      "<h3>من يتلقاها وأين تُحفظ</h3>" +
      "<ul><li><b>موظفونا</b> الذين يديرون الرحلة.</li>" +
      "<li><b>صاحب عملك</b> (الدكان): أسماء الراكبين في رحلاته فقط، ولا شيء غير ذلك.</li>" +
      "<li><b>الخدمة التي تستضيف قاعدة بياناتنا</b> في <b>فرانكفورت بألمانيا</b>، في الاتحاد الأوروبي، ولا ننقل بياناتك إليها إلا لتشغيل الرحلة وبالقدر الذي تحتاجه فقط.</li>" +
      "<li><b>الخدمة التي توصل هذه الصفحة</b> إلى جوالك.</li></ul>" +
      "<p>لا نبيع بياناتك. تُشفَّر أثناء انتقالها، ولا يطّلع عليها إلا موظفونا.</p>" +
      "<h3>مدة الاحتفاظ بها</h3>" +
      "<p>نحتفظ بالتسجيلات لأجل الرحلة وفوترتها، ونحتفظ بالرحلات المفوترة 10 سنوات لأن النظام يوجب حفظ السجلات المالية، ثم نتلفها أو نزيل ما يحدد الهوية منها.</p>" +
      "<h3>حقوقك</h3>" +
      "<p>يحق لك طلب الاطلاع على بياناتك، والحصول على نسخة منها، وتصحيحها أو إكمالها، وإتلافها متى انتهت الحاجة إليها. راسلنا على " + PV_MAIL + "، وسنرد خلال 30 يومًا. ويحق لك أيضًا تقديم شكوى إلى الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا).</p>" +
      "<p>إشعار الخصوصية الكامل، الذي يسمّي الخدمات المذكورة أعلاه، متاح على " + PV_SITE + ".</p>"
  };
  var pvDialog = $("#privacy-dialog");
  /* The notice a rider opens is their own kind's: the employees' (Petromin and Petrolube, also before a company is
     picked), Dukan's while Dukan's look shows, and for an invited guest, whose details are an account's, the full
     notice on the website (their account records it; the form has none of its own for them). */
  function paintPrivacy() {
    var PV = html.getAttribute("data-co") === "dukan" ? PV_DUKAN : PV_EMP;
    var full = PV[html.lang] ? html.lang : null, body = $("#pv-body");
    body.innerHTML = PV[full || "en"];
    if (full) { body.removeAttribute("dir"); body.removeAttribute("lang"); } else { body.setAttribute("dir", "ltr"); body.setAttribute("lang", "en"); }
    $("#pv-note").hidden = !!full;
  }
  function openPrivacy() {
    if (KIND === "guest" && html.getAttribute("data-co") !== "dukan" && (step > 1 || $("#card").getAttribute("data-state") === "success")) { try { window.open("https://micromobility.sa/privacy", "_blank", "noopener"); } catch (e) {} return; }
    paintPrivacy(); var body = $("#pv-body");
    if (pvDialog.showModal) pvDialog.showModal(); else pvDialog.setAttribute("open", "");
    body.scrollTop = 0;
  }
  function closePrivacy() { if (pvDialog.close) pvDialog.close(); else pvDialog.removeAttribute("open"); }
  document.querySelectorAll("[data-privacy-open]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); openPrivacy(); }); });
  $("#pv-close").addEventListener("click", closePrivacy);
  // opened while another language was still on its way: written again once it is here
  langHooks.push(function () { if (pvDialog.open) paintPrivacy(); });
  pvDialog.addEventListener("click", function (e) { if (e.target === pvDialog) closePrivacy(); }); // a tap on the backdrop

  $("#privacy").addEventListener("change", function () { setError("f-privacy", false); });
  $("#waiver").addEventListener("change", function () { setError("f-waiver", false); });
  function waiverRefused() { setError("f-waiver", true, "Please accept the waiver to continue."); goStep(STEPS); $("#waiver").focus(); }
  // A line under the ticket for what just happened (an edit saved, a refusal on the ticket's own buttons), or none.
  function setNote(key, args) {
    var note = $(".done-note"); if (!note) return;
    note.hidden = !key; if (!key) { note.removeAttribute("data-t"); note.textContent = ""; return; }
    note.setAttribute("data-t", key); if (args) note.setAttribute("data-args", JSON.stringify(args)); else note.removeAttribute("data-args"); render(note);
  }
  // A line above the form for what happened to a booking that is no longer on the screen (it was cancelled).
  function setNotice(key) {
    var n = $("#notice"); n.hidden = !key;
    var txt = n.querySelector(".notice-text"); if (key) { txt.setAttribute("data-t", key); render(txt); } else { txt.removeAttribute("data-t"); txt.textContent = ""; }
  }

  /* The ride waiver: its full text in a centred dialog, opened from the line beside its box, rather than a box of
     text in the middle of the step. */
  var wvDialog = $("#waiver-dialog");
  $("#waiver-open").addEventListener("click", function () { openDialog(wvDialog); $("#waiver-text").scrollTop = 0; $("#waiver-text").focus(); });
  $("#waiver-close").addEventListener("click", function () { closeDialog(wvDialog); $("#waiver-open").focus(); });
  wvDialog.addEventListener("click", function (e) { if (e.target === wvDialog) closeDialog(wvDialog); });

  /* Register another: one phone, several people. Edit changes the booking on the screen (its
     session, its people), so a second person needs a fresh form. The confirmation already on this
     phone stays as it is until the new registration goes through (a reload or Cancel shows it
     again), then joins the phone's other registrations, listed under the confirmation and shown
     again with a tap. Each is kept until 6 hours after its session, as the confirmation is. */
  var KEPT = "mm-petromin-kept", another = false;
  var lastKeep = function () {}; // Same as last time (guest.js)
  function ended(d) { var end = d.session && (d.session.end || d.session.start); return !!end && new Date(end).getTime() + 6 * 3600000 < Date.now(); }
  function keptList() {
    var list = null; try { list = JSON.parse(localStorage.getItem(KEPT) || "[]"); } catch (e) {}
    return (Array.isArray(list) ? list : []).filter(function (d) { return d && d.bookingNo && !ended(d); });
  }
  function saveKept(list) { try { if (list.length) localStorage.setItem(KEPT, JSON.stringify(list.slice(0, 10))); else localStorage.removeItem(KEPT); } catch (e) {} }
  // A registration is its booking number on its night: numbers start again at PM-001 every night, so
  // Monday's PM-004 and Wednesday's PM-004 are two bookings (one dropped the other off the phone).
  function keyOf(d) { return d ? String(d.bookingNo) + "|" + ((d.session && d.session.id) || "") : ""; }
  function keep(d) { if (d && d.bookingNo) saveKept([d].concat(keptList().filter(function (x) { return keyOf(x) !== keyOf(d); }))); }
  function drawOthers() {
    var list = keptList().filter(function (x) { return !current || keyOf(x) !== keyOf(current); }), box = $("#others"), el = $("#others-list");
    el.innerHTML = "";
    list.forEach(function (d) {
      var b = document.createElement("button"); b.type = "button"; b.className = "other";
      b.setAttribute("data-key", keyOf(d)); b.textContent = d.bookingNo + " · " + (d.name || "");
      el.appendChild(b);
    });
    box.hidden = !list.length;
  }
  $("#others-list").addEventListener("click", function (e) {
    var b = e.target.closest(".other"); if (!b) return;
    var key = b.getAttribute("data-key"), pick = keptList().filter(function (x) { return keyOf(x) === key; })[0];
    if (!pick) { drawOthers(); return; }
    saveKept(keptList().filter(function (x) { return keyOf(x) !== key; }));
    keep(current);
    guestKeepFor(pick); // a guest's account in memory is not the next ticket's
    showSuccess(pick); // the phone's confirmation now (saved as it), the one before it kept
  });
  function startAnother() {
    // While Edit is asking the server for the booking, a fresh form is not opened: the answer would fill it with
    // that booking and make it an edit.
    if (!current || editAsking) return;
    editing = null; another = true;
    guestForget(); // the next person signs in for themselves
    prefill({}); setSubmitLabels(false);
    $("#privacy").checked = false; setError("f-privacy", false); // the next person confirms the notice for themselves
    $("#success").hidden = true; $("#card").setAttribute("data-state", "form");
    hideBanner(); setNotice(null); returnTo = 0; goStep(1);
    loadSessions();
  }
  $("#another").addEventListener("click", startAnother);
  /* Edit: the form filled with the saved registration, opened on its summary (each part with its Change), and saved
     through rider_edit, which updates the same rows (booking number kept). The saved booking number and phone prove
     the rows. */
  var editing = null;
  function setSubmitLabels(edit) {
    var l = $("#submit .submit-label");
    l.setAttribute("data-t", edit ? "Save changes" : "Agree and register"); render(l);
    titleKey = edit ? "Edit your booking" : null; paintLook();
    $("#cancel-edit").hidden = !(edit || another); // Cancel goes back to the confirmation on the phone
    paintAsked();
    $("#waiver").checked = false; setError("f-waiver", false); // the waiver is asked again on every save, an edit too
    lockKinds(edit ? KIND : null);
  }
  // The Privacy Notice box: confirmed when they registered (an edit does not ask again), and an invited guest's notice
  // is their account's, confirmed when it was made.
  function paintAsked() { $("#f-privacy").hidden = !!editing || KIND === "guest"; }
  kindHooks.push(paintAsked);
  // A booking being changed stays its own kind: Petromin and Petrolube can be told apart again, nothing else.
  function lockKinds(k) {
    companies.querySelectorAll(".company").forEach(function (x) { x.disabled = !!k && kindOf(x.getAttribute("data-v")) !== k; });
    syncRoving(companies);
  }
  function prefill(d) {
    var k = d && d.bookingNo ? kindOfRecord(d) : null;
    selectedSession = d.session ? d.session.id : null;
    setCompany(k === "dukan" ? "Dukan" : k === "guest" ? "Guest" : k ? d.company || "Petromin" : null); // draws the nights too
    $("#badge").value = k === "emp" ? d.badge || "" : ""; $("#name").value = tidyName(d.name); // a booking saved before the rule may carry a dash
    var digits = String(d.phone || "").replace(/\D/g, ""), code = null;
    COUNTRIES.forEach(function (x) { if (digits.indexOf(x[1]) === 0 && (!code || x[1].length > code.length)) code = x[1]; });
    if (code) { cc.value = code; phoneIn.value = digits.slice(code.length); } else { cc.value = "966"; phoneIn.value = digits; }
    syncPhone();
    $("#height").value = d.height || "";
    selectedType = d.type || null;
    roadTile(types, d.type === "Road");
    types.querySelectorAll(".tile").forEach(function (b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === selectedType)); });
    syncRoving(types);
    ["f-session", "f-company", "f-badge", "f-name", "f-phone", "f-height", "f-type"].forEach(function (id) { setError(id, false); });
    var party = k === "emp" ? (d.riders || []).filter(Boolean) : [];
    companions = party.filter(function (c) { return !c.desk; }).map(function (c) { return { name: tidyName(c.name), height: c.height != null ? String(c.height) : "", type: c.type || "" }; });
    deskRiders = party.filter(function (c) { return c.desk; }).map(function (c) { return { name: c.name || "", height: c.height != null ? c.height : null, type: c.type || "", desk: true }; });
    renderCompanions();
    guestPrefill(k === "guest" ? d : null);
  }
  /* Edit starts from the booking as the server holds it now (rider_lookup), not this phone's copy of it: the desk, or
     the rider on another phone through Find my booking, may have changed it since, and a save sends every part of it
     back. The phone's copy stands in when the server cannot be asked. */
  var editAsking = false;
  async function startEdit() {
    if (!current || editAsking) return;
    if (kindOfRecord(current) === "guest") { startGuestEdit(); return; }
    var was = current, btn = $("#edit"), r = null;
    editAsking = true; btn.disabled = true;
    try {
      var a = { p_booking_no: was.bookingNo, p_phone: was.phone };
      if (was.session && was.session.id) a.p_session_id = was.session.id;
      r = await sbClient().rpc("rider_lookup", a);
    } catch (e) { r = null; }
    editAsking = false; btn.disabled = false;
    if (current !== was) return; // another booking came on the screen meanwhile
    var d = r && !r.error && r.data;
    if (d && d.ok === false && d.error === "notfound") { setNote(GONE_ASK_DESK); return; } // nothing to edit: ask the desk
    // moved to another night by the desk: the ticket becomes the new one, and Edit starts from it on the next tap
    if (d && d.ok === false && d.error === "moved") {
      editAsking = true; btn.disabled = true;
      await showMoved(was, d);
      editAsking = false; btn.disabled = false;
      return;
    }
    if (d && d.ok && d.booking_no) {
      var live = fromLookup(d, was.phone);
      live.session = Object.assign({}, was.session || {}, d.session || {});
      live.submittedAt = was.submittedAt || live.submittedAt;
      // A database that does not mark the desk's companions yet lists them with the rider's own: the phone's list stays.
      if (!deskKnown(live.riders)) live.riders = was.riders || [];
      if (d.checked_in) { showSuccess(live); setNote("You have already checked in. Ask the desk to change your booking."); return; }
      current = live; try { localStorage.setItem(STORE, JSON.stringify(live)); } catch (e) {}
    }
    editing = current; another = false; prefill(current); setSubmitLabels(true);
    $("#success").hidden = true; $("#card").setAttribute("data-state", "form");
    hideBanner(); setNotice(null); returnTo = 0;
    goStep(selectedSession ? STEPS : stepOf("session"));
    loadSessions(); // a restored confirmation never fetched the calendar; the saved session stays selected if it is still offered
  }
  function cancelEdit() { editing = null; another = false; returnTo = 0; setSubmitLabels(false); hideBanner(); if (current) showSuccess(current); }
  /* The desk moved the party to another night under a new number (staff_rider_party_move): the server's 'moved' answer
     names the new number and night. The ticket on the phone becomes that booking (asked of rider_lookup by its new
     number and night), and the note says where it went and its new number. Without an answer the old ticket stays,
     with the same note; a 'moved' without its number or night is the desk's to explain, as before. */
  async function showMoved(was, d) {
    var no = String(d.booking_no || "").trim(), night = d.session_id ? String(d.session_id) : "";
    var day = /^\d{4}-\d{2}-\d{2}$/.test(String(d.session_date || "")) ? fmtDate(d.session_date + "T12:00:00+03:00") : "";
    if (!no || !night) { if (current !== was) return; showSuccess(was); setNote(GONE_ASK_DESK); return; }
    var r = null; try { r = await lookupCall(no, was.phone, night); } catch (e) { r = null; }
    if (current !== was) return; // another booking came on the screen meanwhile
    var x = r && !r.error && r.data;
    if (x && x.ok && x.booking_no) {
      var live = fromLookup(x, was.phone);
      live.submittedAt = was.submittedAt || live.submittedAt;
      // A database that does not mark the desk's companions yet lists them with the rider's own: the phone's list stays.
      if (!deskKnown(live.riders)) live.riders = was.riders || [];
      saveKept(keptList().filter(function (k) { return keyOf(k) !== keyOf(was); })); // the old number on the old night is gone
      showSuccess(live);
      setNote(MOVED_NOTE, { d: sessionLabel(live.session) || day, no: live.bookingNo });
      return;
    }
    showSuccess(was);
    setNote(day ? MOVED_NOTE : GONE_ASK_DESK, day ? { d: day, no: no } : null);
  }
  $("#edit").addEventListener("click", startEdit);
  $("#cancel-edit").addEventListener("click", cancelEdit);

  /* Saving the booking elsewhere than this browser: Apple Wallet (iPhone and iPad; the website makes the pass through
     the booking app's pass maker, app/api/petromin-pass) and a calendar file with a reminder two hours before bikes
     are handed out. Neither needs an email or a text. */
  var APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  var walletOff = false;
  function paintWallet() { $("#wallet").hidden = !APPLE || walletOff || !current || waitlisted(current); }
  $("#wallet").addEventListener("click", async function () {
    var btn = this; if (!current || btn.disabled || waitlisted(current)) return;
    btn.disabled = true;
    try {
      var res = await fetch("/api/petromin-pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingNo: current.bookingNo, phone: current.phone, sessionId: current.session && current.session.id, lang: html.lang }) });
      // No pass route on this host (501, or a 404 that is not the route's own JSON answer) is not a missing booking.
      var noRoute = res.status === 501 || res.status === 404 && !/json/.test(res.headers.get("content-type") || "");
      if (!res.ok) { if (noRoute) { walletOff = true; paintWallet(); } setNote(res.status === 404 && !noRoute ? GONE_ASK_DESK : res.status === 429 ? "Too many tries from this network. Try again in a few minutes." : net()); return; }
      var url = URL.createObjectURL(await res.blob());
      // Opening the .pkpass shows iOS's "Add to Apple Wallet" sheet.
      var a = document.createElement("a"); a.href = url; a.download = "booking-" + current.bookingNo + ".pkpass"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    } catch (e) { setNote(net(e)); }
    finally { btn.disabled = false; }
  });
  function icsText(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1"); }
  function icsTime(iso) { return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  $("#calendar").addEventListener("click", function () {
    var d = current, s = d && d.session; if (!s || !s.start || waitlisted(d)) return;
    var from = collectIso(s) || s.start, to = s.end || new Date(new Date(s.start).getTime() + 2 * 3600000).toISOString();
    var k = kindOfRecord(d), dk = k === "dukan";
    var title = t(FORM_TITLE[k] || FORM_TITLE.emp) + " · " + d.bookingNo;
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MicroMobility//" + (dk ? "Dukan" : "Petromin") + " form//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      "UID:" + String(d.bookingNo).toLowerCase() + "-" + s.id + "@micromobility.sa", "DTSTAMP:" + icsTime(new Date().toISOString()),
      "DTSTART:" + icsTime(from), "DTEND:" + icsTime(to), "SUMMARY:" + icsText(title), "LOCATION:" + icsText(placeOf(s)),
      "DESCRIPTION:" + icsText(t("Booking") + " " + d.bookingNo + "\n" + t("Helmets are required. One comes with every bike."))]
      // The page's address names Petromin: Dukan's file leaves it out.
      .concat(dk ? [] : ["URL:https://micromobility.sa/petromin"])
      .concat(["BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(title), "END:VALARM", "END:VEVENT", "END:VCALENDAR"]);
    var url = URL.createObjectURL(new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" }));
    var a = document.createElement("a"); a.href = url; a.download = (dk ? "dukan-" : "petromin-") + d.bookingNo + ".ics"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  });

  /* Cancel my booking (rider_cancel, rentals 20261111030000): the whole party, after a question; the number and the
     phone it was made with prove it. A booking the desk has taken over, or anyone on it checked in, goes to the desk. */
  var CANCEL_ERR = { checked_in: "You have already checked in. Ask the desk to change your booking.", desk: "The desk has this booking. Ask the desk to cancel it.", notfound: GONE_ASK_DESK, session: "This session is no longer open", throttled: "Too many submissions from this network" };
  $("#cancel-booking").addEventListener("click", async function () {
    var d = current; if (!d || !d.session) return;
    var k = kindOfRecord(d);
    var yes = await ask(t(k === "emp" ? "Cancel booking {no}? Every rider on it loses their place." : "Cancel booking {no}? You will lose your place.", { no: d.bookingNo }), "Cancel booking", "Keep it", true);
    if (!yes) { $("#cancel-booking").focus(); return; }
    var btn = $("#cancel-booking"); btn.disabled = true;
    var r; try {
      r = k === "guest" ? await sbClient().rpc("petromin_invite_cancel", { p_invite_no: d.bookingNo, p_phone: d.phone, p_session_id: d.session.id })
        : await sbClient().rpc("rider_cancel", { p_booking_no: d.bookingNo, p_proof_phone: d.phone, p_session_id: d.session.id });
    } catch (e) { r = { error: e }; }
    if (!r || r.error || !r.data) { btn.disabled = false; setNote(net()); return; }
    // rider_cancel knows the party only by its number on its night: one the desk moved (staff_rider_party_move) is
    // 'notfound' there, so rider_lookup is asked where it went and the ticket becomes the moved booking (Cancel again).
    if (!r.data.ok && (r.data.error === "moved" || r.data.error === "notfound" && k !== "guest")) {
      var mv = r.data;
      if (mv.error !== "moved") { var q = null; try { q = await lookupCall(d.bookingNo, d.phone, d.session.id); } catch (e) { q = null; } mv = q && !q.error && q.data; }
      if (current !== d) { btn.disabled = false; return; }
      if (mv && mv.ok === false && mv.error === "moved") { await showMoved(d, mv); btn.disabled = false; return; }
    }
    btn.disabled = false;
    if (!r.data.ok) { setNote(CANCEL_ERR[r.data.error] || net()); return; }
    track(STEPS, "cancel");
    try { localStorage.removeItem(STORE); } catch (e) {}
    saveKept(keptList().filter(function (x) { return keyOf(x) !== keyOf(d); }));
    current = null;
    // The phone's next registration shows, if it holds one; otherwise a fresh form.
    if (!restoreKept()) { editing = null; another = false; guestForget(); prefill({}); setSubmitLabels(false); $("#privacy").checked = false; $("#success").hidden = true; $("#card").setAttribute("data-state", "form"); returnTo = 0; goStep(1); loadSessions(); }
    setNotice("Your booking was cancelled.");
  });

  /* Find my booking: the booking number and the mobile number it was made with bring it back on any phone or browser
     (rider_lookup, rentals 20261111030000) - this browser's copy of it is lost when its storage is cleared, and Safari
     clears a site's after seven days away. */
  var fdDialog = $("#find-dialog");
  fillCC($("#fd-cc"));
  // A number typed without its letters takes the picked company's: PM- Petromin (also when none is picked), PL-
  // Petrolube, D- Dukan, I- a guest. One or two letters: the bookings made before 2026-11-14 are P-.
  function fdNumber() {
    var v = toAscii($("#fd-no").value).toUpperCase().replace(/\s+/g, "");
    var m = v.match(/^([A-Z]{1,2})?-?(\d{1,4})$/);
    return m ? (m[1] || (KIND === "dukan" ? "D" : KIND === "guest" ? "I" : selectedCompany === "Petrolube" ? "PL" : "PM")) + "-" + ("00" + m[2]).slice(-Math.max(3, m[2].length)) : "";
  }
  function fdPhone() {
    var raw = toAscii($("#fd-phone").value).replace(/[^0-9+]/g, ""), code = $("#fd-cc").value;
    if (raw.charAt(0) === "+") return "+" + raw.replace(/\D/g, "");
    if (raw.indexOf("00") === 0) return "+" + raw.slice(2);
    var n = raw.replace(/\D/g, "").replace(/^0+/, "");
    if (code === "966" && n.indexOf("966") === 0 && n.length > 9) n = n.slice(3);
    return n ? "+" + code + n : "";
  }
  // A booking as rider_lookup gives it (Find my booking, and Edit, which starts from it).
  function fromLookup(d, ph) {
    var no = d.booking_no || d.invite_no;
    // An invited guest's booking (petromin_invite_lookup): an ordinary booking with its own code, status and fare; one
    // made on the old page has no account behind it (account false).
    if (/^I-/i.test(String(no || ""))) return { kind: "guest", name: d.name || "", company: d.company || null, phone: d.phone || ph, type: d.type || null, status: d.status || null, price: d.price != null ? d.price : null, ref: d.ref || null, account: d.account !== false, session: d.session || null, bookingNo: no, riders: [], submittedAt: new Date().toISOString() };
    var dk = String(d.company || "").trim() === "Dukan";
    return { kind: dk ? "dukan" : "emp", badge: dk ? "" : d.badge || "", name: d.name || "", company: d.company || null, phone: d.phone || ph, height: d.height, type: d.type, session: d.session || null, bookingNo: no, riders: dk ? [] : d.riders || [], submittedAt: new Date().toISOString() };
  }
  // Which call finds a number: an invited guest's I- has its own.
  function lookupCall(no, ph, night) {
    var guest = /^I-/i.test(no), a = guest ? { p_invite_no: no, p_phone: ph } : { p_booking_no: no, p_phone: ph };
    if (night) a.p_session_id = String(night);
    return sbClient().rpc(guest ? "petromin_invite_lookup" : "rider_lookup", a);
  }
  // Every companion says whether the desk added it ('desk'); a database before that lists the desk's as the rider's own.
  function deskKnown(riders) { return (riders || []).every(function (c) { return c && typeof c.desk === "boolean"; }); }
  function fdMiss(key) { var m = $("#fd-miss"); m.hidden = !key; if (key) { m.setAttribute("data-t", key); render(m); } }
  $("#find").addEventListener("click", function () {
    $("#fd-no").value = ""; $("#fd-phone").value = ""; $("#fd-cc").value = "966"; fdMiss(null);
    setError("fd-f-no", false); setError("fd-f-phone", false);
    openDialog(fdDialog); $("#fd-no").focus();
  });
  $("#fd-cancel").addEventListener("click", function () { closeDialog(fdDialog); $("#find").focus(); });
  ["fd-no", "fd-phone"].forEach(function (id) { $("#" + id).addEventListener("input", function () { setError(id === "fd-no" ? "fd-f-no" : "fd-f-phone", false); fdMiss(null); }); });
  $("#find-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var no = fdNumber(), ph = fdPhone(), digits = ph.replace(/\D/g, "");
    setError("fd-f-no", !no); setError("fd-f-phone", digits.length < 9);
    if (!no) { $("#fd-no").focus(); return; }
    if (digits.length < 9) { $("#fd-phone").focus(); return; }
    var go = $("#fd-go"); atWork(go, true);
    var r; try { r = await lookupCall(no, ph); } catch (err) { r = { error: err }; }
    atWork(go, false);
    if (!r || r.error || !r.data) { fdMiss(net()); return; }
    var d = r.data;
    // a number the desk moved to another night: the booking under its new number, and a note saying so
    var movedNo = null;
    if (!d.ok && d.error === "moved" && d.booking_no && d.session_id) {
      movedNo = String(d.booking_no); no = movedNo;
      atWork(go, true);
      try { r = await lookupCall(no, ph, String(d.session_id)); } catch (err) { r = null; }
      atWork(go, false);
      d = r && !r.error && r.data ? r.data : { ok: false, error: "notfound" };
    }
    if (!d.ok) { fdMiss(d.error === "throttled" ? "Too many submissions from this network" : "We could not find a booking with this number and mobile number."); return; }
    /* Numbers start again at PM-001 every night, so one number and mobile can be a booking on several nights: the
       database names the others ('more', their night ids), each is asked for by its night and kept on the phone,
       listed under the ticket. A night that is over is not shown as a ticket to change. */
    var nights = [fromLookup(d, ph)], more = (Array.isArray(d.more) ? d.more : []).slice(0, 4);
    if (more.length) { atWork(go, true); }
    for (var i = 0; i < more.length; i++) {
      var x = null; try { x = await lookupCall(no, ph, more[i]); } catch (err) {}
      if (x && !x.error && x.data && x.data.ok) nights.push(fromLookup(x.data, ph));
    }
    atWork(go, false);
    nights = nights.filter(function (b) { return !ended(b); });
    if (!nights.length) { fdMiss("We could not find a booking with this number and mobile number."); return; }
    var found = nights[0];
    closeDialog(fdDialog);
    if (current && keyOf(current) !== keyOf(found)) keep(current);
    nights.slice(1).forEach(function (b) { keep(b); });
    editing = null; another = false; guestForget(); setSubmitLabels(false); setNotice(null);
    track(1, "found");
    showSuccess(found);
    if (movedNo && found.bookingNo === movedNo) setNote(MOVED_NOTE, { d: sessionLabel(found.session), no: movedNo });
  });

  /* Registration. Refusals the form knows go to their box; anything else is said in words that tell a refusal from
     a lost connection, and a second failure in a row offers WhatsApp. */
  var failures = 0;
  function failBanner(msg) {
    failures++;
    $("#banner-help").hidden = failures < 2;
    showBanner(msg);
  }
  $("#form").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (submitting) return; // one registration at a time
    // Enter in a box on the earlier steps submits the form (its Register button is only hidden): that is Continue,
    // not a registration that jumps to the last step with its boxes all in red.
    if (step < STEPS) { next(); return; }
    hideBanner();
    if (!validate()) { focusInvalid(); return; }
    var data = collect();
    if (KIND === "guest") { guestSubmit(data); return; } // an invited guest's booking is their account's (guest.js)
    var dukan = KIND === "dukan";
    // One rider on a Dukan registration, with no badge: the database makes one from the phone. The height and the bike
    // are the rider's own answers since 2026-11-13.
    data.riders = dukan ? [] : companionArgs();
    if (dukan) data.company = "Dukan";
    var args = {
      p_badge: dukan ? "" : data.badge,
      p_name: data.name,
      p_height: data.height,
      p_type: data.type,
      p_source: SOURCE,
      p_phone: toAscii(data.phone),
      p_session_id: data.session ? data.session.id : null,
      p_company: data.company || null
    };
    if (dukan || data.riders.length) args.p_riders = data.riders;
    args.p_waiver = WAIVER_VERSION; // only reached with the box ticked
    args.p_lang = html.lang; // the language the waiver was read in
    if (!editing && $("#privacy").checked) args.p_privacy = dukan ? PRIVACY_VERSION_DUKAN : PRIVACY_VERSION; // the notice this registration confirmed
    setLoading(true);
    var r;
    // A database without the newest arguments yet does not know the call with them (404, PGRST202): once more with
    // each of them left out in turn, newest first.
    async function call(fn, a, optional) {
      var res = await sbClient().rpc(fn, a);
      for (var i = 0; i < optional.length && unknownCall(res); i++) {
        if (!(optional[i] in a)) continue;
        var less = {}; Object.keys(a).forEach(function (k) { if (k !== optional[i]) less[k] = a[k]; }); a = less;
        res = await sbClient().rpc(fn, a);
      }
      return res;
    }
    try {
      if (editing) {
        var edit = { p_booking_no: editing.bookingNo, p_proof_phone: editing.phone, p_badge: args.p_badge, p_name: args.p_name, p_height: args.p_height, p_type: args.p_type, p_session_id: args.p_session_id, p_company: args.p_company, p_phone: args.p_phone, p_riders: data.riders, p_waiver: args.p_waiver, p_lang: args.p_lang };
        // Numbers start again at PM-001 every night, so the number and phone alone can be another night's booking:
        // the night of the confirmation being edited says which (p_session_id is the night it moves to).
        if (editing.session && editing.session.id) edit.p_from_session = editing.session.id;
        r = await call("rider_edit", edit, ["p_lang", "p_from_session"]);
      } else {
        r = await call("rider_register", args, ["p_lang", "p_privacy"]);
      }
    } catch (err) { r = { error: err }; }
    setLoading(false);
    // Raised by the database (P0001) since rentals' 2026-10-05 migration: said in the page's language.
    var refused = String((r && r.error && r.error.message) || (r && r.data && r.data.error) || "");
    if (/WAIVER_OUTDATED/.test(refused)) { failBanner(WAIVER_OUTDATED); return; }
    if (/PAID_MOVE/.test(refused)) { failBanner(PAID_MOVE); return; }
    if (!r || r.error || !r.data) { track(STEPS, "fail", noAnswer(r) ? "network" : "server"); failBanner(net()); return; }
    var d = r.data;
    if (!d.ok) {
      track(STEPS, "fail", d.error);
      if (d.error === "waiver") { waiverRefused(); return; }
      if (d.error === "throttled") { failBanner("Too many submissions from this network"); return; }
      if (d.error === "notfound") { editing = null; another = false; returnTo = 0; setSubmitLabels(false); hideBanner(); if (current) { showSuccess(current); setNote(GONE_ASK_DESK); } else failBanner(GONE_ASK_DESK); return; }
      // the desk moved it to another night under a new number: never sent again (the night picked here would move it
      // back), the ticket becomes the new booking and Edit starts again from it
      if (d.error === "moved") {
        var movedFrom = editing; editing = null; another = false; returnTo = 0; setSubmitLabels(false); hideBanner();
        if (current && movedFrom) await showMoved(current, d); else failBanner(GONE_ASK_DESK);
        return;
      }
      if (d.error === "checked_in") { failBanner("You have already checked in. Ask the desk to change your booking."); return; }
      // rider_edit: the desk has tied this registration to a booking of its own (rentals 20261111235100, a move to another night)
      if (d.error === "desk") { failBanner("The desk has this booking. Ask the desk to change it."); return; }
      if (d.error === "riders" && !dukan) { goStep(stepOf("bike")); setError("f-riders", true); return; }
      // The database refuses a one-letter word with the same code as a wrong character, saying why:
      // "short" (rider_register, rentals 20261004100000). Each gets its own words.
      var short = d.why === "short";
      if (d.error === "name_chars" || d.error === "name_short") { goStep(stepOf("details")); $("#name")._nameHintUntil = 0; setError("f-name", true, (short || d.error === "name_short") ? NAME_SHORT : NAME_CHARS); focusInvalid(); return; }
      var ri = (Number(d.rider) || 2) - 2;
      if ((d.error === "rider_name_chars" || d.error === "rider_name_short") && companions[ri]) { goStep(stepOf("bike")); openRider(ri, true, { field: "name", msg: (short || d.error === "rider_name_short") ? RIDER_SHORT : NAME_CHARS }); return; }
      if ((d.error === "rider_name" || d.error === "rider_height" || d.error === "rider_type") && companions[ri]) { goStep(stepOf("bike")); openRider(ri, true); return; }
      if (d.error === "duplicate" && !dukan) { goStep(stepOf("details")); setError("f-badge", true, "This badge is already registered for that session"); focusInvalid(); return; }
      // Dukan's registrations are told apart by the mobile (no badge): the number already has one that night.
      if (d.error === "duplicate" && dukan) { goStep(stepOf("details")); setError("f-phone", true, "This mobile number is already registered for that session"); focusInvalid(); return; }
      if (FIELD_ERR[d.error] && !(dukan && d.error === "badge")) {
        goStep(stepOf(FIELD_PANE[d.error]) || 1);
        setError("f-" + d.error, true, FIELD_ERR[d.error]);
        if (d.error === "session") { selectedSession = null; loadSessions(); } // an edit's own night too: setNights would keep it
        focusInvalid(); return;
      }
      failBanner(net()); return;
    }
    failures = 0; $("#banner-help").hidden = true;
    data.bookingNo = d.booking_no;
    // The night as the form knew it (its hand-out time and place) with what the server says of it.
    if (d.session) data.session = Object.assign({}, data.session || {}, d.session);
    var wasEdit = !!editing; editing = null;
    if (wasEdit) data.riders = data.riders.concat(deskRiders); // the ticket lists the desk's companions too
    if (!wasEdit) track(STEPS, "done");
    if (wasEdit || !another) lastKeep(data); // the next night starts from it (guest.js); not somebody else's registered beside it
    if (another && current && keyOf(current) !== keyOf(data)) keep(current); // the confirmation before this one stays on the phone
    another = false; setSubmitLabels(false);
    showSuccess(data);
    setNote(wasEdit ? "Your booking was updated." : d.resubmitted ? "Your details were updated." : null);
  });

  /* Boot: restore a saved confirmation on this device (else the latest of its other registrations),
     otherwise start at step 1 with live sessions. */
  function restoreKept() {
    var list = keptList(); if (!list.length) return false;
    saveKept(list.slice(1)); guestKeepFor(list[0]); showSuccess(list[0]); return true;
  }
  /* What the pages this one replaced left on the phone (micromobility.sa/dukan and /petromin-invite, turned off
     2026-11-13): their saved confirmations join this page's own, once, so a ticket made there still shows here. A
     guest's booking from the old page has no account behind it. */
  (function importOld() {
    var take = function (key, kind, list) {
      var v = null; try { v = JSON.parse(localStorage.getItem(key) || "null"); } catch (e) {}
      try { localStorage.removeItem(key); } catch (e) {}
      (list ? (Array.isArray(v) ? v : []) : (v ? [v] : [])).forEach(function (d) {
        if (!d || !d.bookingNo) return;
        d.kind = kind;
        if (kind === "dukan") d.company = "Dukan"; else { d.account = false; d.company = null; }
        if (!ended(d)) keep(d);
      });
    };
    take("mm-dukan-registration", "dukan", false); take("mm-dukan-kept", "dukan", true);
    take("mm-pminvite-booking", "guest", false); take("mm-pminvite-kept", "guest", true);
  })();
  renderCompanions();
  setSubmitLabels(false);
  goStep(1);
  if (!restore() && !restoreKept()) loadSessions();
  booted = true;
  $("#card").setAttribute("data-live", ""); // the form answers taps from here on (styles.css)
  if ($("#success").hidden) track(1, "view");
