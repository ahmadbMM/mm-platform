/* eslint-disable */
// @ts-nocheck
// GENERATED from forms/shared/account.js by `npm run build` in forms/community, forms/saturday or forms/lockers. Do not edit here:
// change forms/shared/account.js, then rebuild both forms. Typed for the website in lib/account-step.ts.
/* The account step the account forms share (the owner, 2026-10-25: "one shared sign-in and account step", so a
   fix lands on every form at once). forms/community, forms/saturday and forms/lockers inline this file (their builds read it), and
   the website's Learn to ride form imports apps/web/src/lib/account-shared.ts, which those builds write from it
   (CI rebuilds the forms and refuses a stale copy). There is no page here: each form draws its own boxes in its
   own words; this file decides what a sign-in, a hand-over and a signed-in account's questions come to.

     ident(raw)               what customer_login takes for what was typed: an email in lower case, or a mobile
                              in E.164 (+966 when it has no code; a Saudi 05X / 5X / 9665X / 96605X number as +9665X)
     signIn(rpc, raw, pwd)    customer_login, then customer_pwd_state: {row} or {error, cc}
                                error: id (nothing typed), pwd (no password), locked (too many tries),
                                busy (the network's limit), network, wrong (cc: a number typed without its
                                country code that is not a Saudi mobile), temp (a temporary password, changed
                                on the booking site first)
     takeCode()               the booking site's hand-over code (?code=), taken out of the address at once
     redeem(rpc, code)        customer_handoff_redeem: {row} or {error: expired | network | declined}. A code this
                              tab did not go to the booking site for (any link can carry one, and every rider can
                              make one for their own account) signs in only after the person has said yes to the
                              account's name in a centred pop-up ("Continue as <name>?", the website's hand-back
                              rule); "Not me" is declined, and the form says nothing and stays signed out
     plan(me, keys)           a signed-in account's questions (the owner, 2026-10-25: "don't ask for the fields
                              he already has filled, only if flagged"): skip what the account holds unless
                              staff flagged it (me.flags = customers.fix_fields); {skip, ask, flagged}
     same(k, answer, held)    whether the answer to a flagged question is what the account already holds (the
                              owner, 2026-11-09: "don't allow a flagged account field to type in the same info in
                              the field again"): the form refuses it on that question
     draft(key, days)        a half-filled form kept on this device for a few days: {load, save, clear}
     errorSummary(box, opts)  the summary of a refused step at the top of the screen (GOV.UK's error summary, the
                              Community form's): show(items) with [{id, text}], each a link to its question; hide();
                              refresh(items) after a box is corrected; on() while it shows (the page title starts
                              "Error:"). opts: {focus(id), changed()}

   rpc(fn, body) is the form's own: it answers {data} or {error: {message, code}} and never throws. */
var MMAccount = (function () {
  "use strict";
  // Arabic-Indic, Persian, Devanagari and Bengali digits as 0-9.
  var DIGITS = /[٠-٩۰-۹०-९০-৯\uFF10-\uFF19]/g; // and the full-width digits of a Japanese or Chinese keyboard (2026-12-24)
  function ascii(s) {
    return String(s == null ? "" : s).replace(DIGITS, function (c) {
      var n = c.charCodeAt(0), base = n >= 0xFF10 ? 0xFF10 : n >= 0x09E6 ? 0x09E6 : n >= 0x0966 ? 0x0966 : n >= 0x06F0 ? 0x06F0 : 0x0660;
      return String(n - base);
    });
  }
  // Direction marks and invisible spaces a paste from a right-to-left contact card carries.
  function bare(s) { return String(s == null ? "" : s).replace(/[​-‏‪-‮⁦-⁩﻿ ]/g, "").trim(); }

  function ident(raw) {
    var v = bare(raw), low = v.toLowerCase();
    if (!v) return "";
    if (low.indexOf("@") >= 0) return low.replace(/\s+/g, "");
    var s = ascii(v).replace(/[\s()\-.]/g, "");
    if (s[0] === "+") { var x = s.slice(1).replace(/\D/g, ""); if (x.indexOf("9660") === 0) x = "966" + x.slice(4); return x ? "+" + x : ""; }
    s = s.replace(/\D/g, "");
    if (!s) return low;
    if (s.slice(0, 2) === "00") { var y = s.slice(2); if (y.indexOf("9660") === 0) y = "966" + y.slice(4); return "+" + y; }
    if (/^9665\d{8}$/.test(s)) return "+" + s;
    if (/^9660\d{9}$/.test(s)) return "+966" + s.slice(4); // "966 05X..." with no plus: the trunk 0 goes, as after + or 00
    if (s[0] === "0") return "+966" + s.slice(1);
    if (s.length >= 11) return "+" + s; // a number pasted with its code and no plus
    return "+966" + s;
  }

  function errText(e) { return String((e && (e.code || "")) + " " + (e && e.message || "") + " " + (e && e.details || "") + " " + (e && e.hint || "")); }

  // This browser's own random number, the website's cookie (apps/web/src/lib/device.ts): 32 hex, and "p" for an iPad, which
  // says it is a Mac. The database keeps a fingerprint of it per account, to tell a known browser from a new one.
  function seen(rpc, row) {
    try {
      var m = /(?:^|;[ \t]*)mm_dev=([0-9a-f]{32})(p?)(?=;|$)/.exec(document.cookie), id = m && m[1];
      var pad = m ? !!m[2] : /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
      if (!id) {
        id = Array.from(crypto.getRandomValues(new Uint8Array(16)), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
        document.cookie = "mm_dev=" + id + (pad ? "p" : "") + "; Path=/; Max-Age=34560000; Secure; SameSite=Lax";
      }
      Promise.resolve(rpc("customer_device_seen", { p_id: row.id, p_token: row.session_token, p_device: id, p_fresh: true, p_ipad: pad })).catch(function () {});
    } catch (e) { /* no cookies here: nothing is said */ }
  }

  async function signIn(rpc, raw, pwd) {
    var id = ident(raw);
    if (!id) return { error: "id" };
    if (!pwd) return { error: "pwd" };
    var r = await rpc("customer_login", { p_identifier: id, p_pwd: pwd });
    if (r.error) {
      var m = errText(r.error);
      if (/LOCKED/.test(m)) return { error: "locked" };
      if (/RATE_LIMITED/.test(m)) return { error: "busy" };
      // A wrong password is an answer with no row, never an error: whatever else the server refused with
      // (a timeout, the schema cache, a 5xx or 429 with a body) is "try again", not "wrong password".
      return { error: "network" };
    }
    var row = Array.isArray(r.data) ? r.data[0] : null;
    if (!row || !row.id || !row.session_token) {
      // Whether a code was typed, read as ident() reads the number: "٠٠٢٠..." or "(+20) ..." has one.
      var typed = ascii(bare(raw)).replace(/[\s()\-.]/g, "");
      return { error: "wrong", cc: id.indexOf("@") < 0 && !/^(\+|00)/.test(typed) && !/^\+9665\d{8}$/.test(id) };
    }
    // A password staff issued (a temporary one) is replaced before the account is used, as the booking site asks.
    // A check that went unanswered is not a "no": the sign-in is held (network), as the website's own sign-in holds it.
    var ps = await rpc("customer_pwd_state", { p_id: row.id, p_token: row.session_token });
    // fails closed: a check that did not answer never lets a temporary password through
    if (ps.error) return { error: /RATE_LIMITED/.test(errText(ps.error)) ? "busy" : "network" };
    if (ps.data === true) return { error: "temp" };
    if (ps.error || ps.data !== false) return { error: "network" };
    // told, not waited for: a sign-in on a phone or computer new to the account is said in its Updates
    seen(rpc, row);
    return { row: row };
  }

  function takeCode() {
    var q = new URLSearchParams(location.search), code = q.get("code");
    if (code == null) return null;
    q.delete("code");
    try { history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q.toString() : "") + location.hash); } catch (e) {}
    return code;
  }

  // The form's own links to the booking site (…?handoff=<form>) note that this tab went for a hand-over, for an hour:
  // the code that comes back then signs in without a word. Any other code is asked about first (confirmAs).
  var GO_KEY = "mm_form_handoff";
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || !/[?&]handoff=/.test(a.getAttribute("href") || "")) return;
      try { sessionStorage.setItem(GO_KEY, String(Date.now())); } catch (x) {}
    }, true);
  }
  function wentForIt() {
    try {
      var at = Number(sessionStorage.getItem(GO_KEY));
      sessionStorage.removeItem(GO_KEY);
      return at > 0 && Date.now() - at < 3600000;
    } catch (e) { return false; }
  }
  // "Continue as <name>?" in the page's language: the question, yes, no.
  var ASK = {
    en: ["Continue as {name}?", "Continue", "Not me"],
    ar: ["المتابعة باسم {name}؟", "متابعة", "لست أنا"],
    fr: ["Continuer en tant que {name} ?", "Continuer", "Ce n'est pas moi"],
    es: ["¿Continuar como {name}?", "Continuar", "No soy yo"],
    pt: ["Continuar como {name}?", "Continuar", "Não sou eu"],
    ur: ["{name} کے طور پر جاری رکھیں؟", "جاری رکھیں", "یہ میں نہیں ہوں"],
    hi: ["{name} के रूप में जारी रखें?", "जारी रखें", "यह मैं नहीं हूँ"],
    tl: ["Magpatuloy bilang {name}?", "Magpatuloy", "Hindi ako ito"],
    ne: ["{name} को रूपमा जारी राख्ने?", "जारी राख्नुहोस्", "यो म होइन"],
    bn: ["{name} হিসেবে চালিয়ে যাবেন?", "চালিয়ে যান", "এটি আমি নই"],
    ms: ["Teruskan sebagai {name}?", "Teruskan", "Bukan saya"],
    de: ["Als {name} fortfahren?", "Weiter", "Das bin ich nicht"],
    id: ["Lanjutkan sebagai {name}?", "Lanjutkan", "Bukan saya"],
    ja: ["{name} として続行しますか？", "続行", "自分ではありません"],
    ru: ["Продолжить как {name}?", "Продолжить", "Это не я"],
    zh: ["以 {name} 的身份继续？", "继续", "不是我"]
  };
  // A centred pop-up of its own (every form draws its own boxes, so this one carries its look with it, set through
  // the element's style so a page's content policy never refuses it). Escape is "Not me".
  function confirmAs(name) {
    var lang = String(document.documentElement.lang || "en").slice(0, 2).toLowerCase();
    var w = ASK[lang] || ASK.en, q = w[0].replace("{name}", bare(name) || "MicroMobility");
    return new Promise(function (done) {
      var box = document.createElement("dialog");
      if (typeof box.showModal !== "function") { done(window.confirm(q)); return; }
      var h = document.createElement("h2"), yes = document.createElement("button"), no = document.createElement("button");
      box.id = "mm-ho-ask"; yes.id = "mm-ho-yes"; no.id = "mm-ho-no"; h.id = "mm-ho-q";
      box.setAttribute("aria-labelledby", "mm-ho-q");
      h.textContent = q; yes.textContent = w[1]; no.textContent = w[2];
      yes.type = no.type = "button";
      box.style.cssText = "position:fixed;inset:0;margin:auto;width:min(420px,calc(100vw - 32px));box-sizing:border-box;padding:24px;border:0;border-radius:20px;background:#fff;color:#14171a;font:inherit;text-align:center;box-shadow:0 0 0 100vmax rgba(0,0,0,.5)";
      h.style.cssText = "margin:0 0 18px;font:inherit;font-size:1.125rem;font-weight:700;line-height:1.35;overflow-wrap:anywhere";
      var btn = "display:block;width:100%;box-sizing:border-box;min-height:48px;padding:12px 18px;border-radius:999px;font:inherit;font-weight:600;cursor:pointer;";
      yes.style.cssText = btn + "border:0;background:#14171a;color:#fff";
      no.style.cssText = btn + "margin-top:10px;border:1px solid rgba(20,23,26,.25);background:transparent;color:#14171a";
      var end = function (v) { try { box.close(); } catch (e) {} box.remove(); done(v); };
      yes.addEventListener("click", function () { end(true); });
      no.addEventListener("click", function () { end(false); });
      box.addEventListener("cancel", function (e) { e.preventDefault(); end(false); });
      box.appendChild(h); box.appendChild(yes); box.appendChild(no);
      document.body.appendChild(box);
      box.showModal();
    });
  }

  async function redeem(rpc, code) {
    var own = wentForIt();
    if (!/^[0-9a-f]{48}$/.test(String(code || ""))) return { error: "expired" };
    var r = await rpc("customer_handoff_redeem", { p_code: code });
    // An expired or used code is an answer with no row; an error (a timeout, a 5xx, no network) is asked once more,
    // as the code has already left the address and a reload cannot bring it back.
    if (r.error) r = await rpc("customer_handoff_redeem", { p_code: code });
    if (r.error) return { error: "network" };
    var row = Array.isArray(r.data) ? r.data[0] : null;
    if (!row || !row.id || !row.session_token) return { error: "expired" };
    if (!own && !(await confirmAs(row.name))) return { error: "declined" };
    return { row: row };
  }

  // What the account already answers, question by question (customer_community_me's names).
  var HAS = {
    whatsapp: function (me) { return me.whatsapp_same === true || (me.whatsapp_same === false && !!bare(me.whatsapp)); },
    birth_date: function (me) { return /^\d{4}-\d{2}-\d{2}$/.test(String(me.birth_date || "")); },
    nationality: function (me) { return !!bare(me.nationality); },
    instagram: function (me) { return !!bare(me.instagram); },
    linkedin: function (me) { return !!bare(me.linkedin); },
    profession: function (me) { return !!bare(me.profession); },
    workplace: function (me) { return !!bare(me.workplace); },
    own_bike: function (me) { return typeof me.own_bike === "boolean"; },
    bike_type: function (me) { return !!bare(me.bike_type); },
    heard_from: function (me) { return !!bare(me.heard_from); },
    height: function (me) { return typeof me.height === "number" && me.height >= 80 && me.height <= 250; },
    gender: function (me) { return me.gender === "male" || me.gender === "female"; }
  };
  // A question under another name than staff flag it by: the bike (and whether it is their own) is the account's
  // type_preference in customers.fix_fields (the booking app's FIX_FIELDS).
  var FLAG_AS = { bike_type: "type_preference", own_bike: "type_preference" };
  function plan(me, keys) {
    var flags = me && Array.isArray(me.flags) ? me.flags.map(String) : [], out = { skip: [], ask: [], flagged: [] };
    (keys || Object.keys(HAS)).forEach(function (k) {
      var has = !!me && !!HAS[k] && HAS[k](me), fl = flags.indexOf(k) >= 0 || (!!FLAG_AS[k] && flags.indexOf(FLAG_AS[k]) >= 0);
      if (fl) out.flagged.push(k);
      (has && !fl ? out.skip : out.ask).push(k);
    });
    return out;
  }

  // A flagged question answered with what the account already holds is no answer (the owner, 2026-11-09). The booking
  // app's rule (_fixSame), which customer_fix_save keeps too (20261109200000): a name, profession or company with its
  // spaces tidied, in the same case; an email in any case; a mobile, WhatsApp or emergency number by its last nine
  // digits; a handle in any case and without its @; the rest exactly. An empty answer ("I don't have one", nothing
  // typed) is never the same, and a password is never compared.
  //   k       the account's field, as customers.fix_fields names it
  //   a       the answer: a string (a number for the height); {same, phone} for whatsapp; {country, city} for
  //           residence; {name, phone, relation} for emergency and emergency2
  //   held    what the account holds, in customer_community_me's names: name, email, phone (the mobile),
  //           whatsapp_same, whatsapp, birth_date, gender, nationality, country, city, height, photo,
  //           type_preference, heard_from, profession, workplace, instagram, x, tiktok, linkedin, and emergency and
  //           emergency2 as {name, phone, relation}
  var SAME_EXACT = ["birth_date", "gender", "nationality", "photo", "type_preference", "heard_from"];
  var SAME_HANDLE = ["instagram", "x", "tiktok", "linkedin"];
  function same(k, a, held) {
    var h = held || {};
    var sp = function (x) { return String(x == null ? "" : x).replace(/\s+/g, " ").trim(); };
    var lo = function (x) { return sp(x).toLowerCase(); };
    var n9 = function (x) { return ascii(x).replace(/\D/g, "").slice(-9); };
    var at = function (x) { return lo(x).replace(/^@/, ""); };
    if (k === "name" || k === "profession" || k === "workplace") return !!sp(a) && sp(a) === sp(h[k]);
    if (k === "email") return !!sp(a) && lo(a) === lo(h.email);
    if (k === "phone") return !!n9(a) && n9(a) === n9(h.phone);
    if (k === "whatsapp") {
      if (!a || (a.same !== true && a.same !== false)) return false;
      // a "No" with the mobile's own number is "the same as my mobile" (customer_set_whatsapp, customer_fix_save)
      var asSame = a.same === true || (!!n9(a.phone) && n9(a.phone) === n9(h.phone));
      return asSame ? h.whatsapp_same === true : h.whatsapp_same === false && !!n9(h.whatsapp) && n9(a.phone) === n9(h.whatsapp);
    }
    if (k === "residence") return !!a && !!sp(a.country) && sp(a.country) === sp(h.country) && sp(a.city) === sp(h.city);
    if (k === "height") return Number(a) > 0 && Number(a) === Number(h.height);
    if (SAME_HANDLE.indexOf(k) >= 0) return !!at(a) && at(a) === at(h[k]);
    if (k === "emergency" || k === "emergency2") {
      var o = h[k];
      return !!a && !!o && typeof o === "object" && !!sp(a.name) && sp(a.name) === sp(o.name) &&
        !!n9(o.phone) && n9(a.phone) === n9(o.phone) && lo(a.relation) === lo(o.relation);
    }
    if (SAME_EXACT.indexOf(k) >= 0) return !!a && a === (h[k] || "");
    return false; // the password: there is nothing to compare it with
  }

  // A form's answers kept on this device so a closed tab or a reload does not lose them. Never a password or a
  // session (the form leaves those out); gone after `days`, and the moment the form is sent or started over.
  function draft(key, days) {
    var ttl = (days || 3) * 86400000;
    function load() {
      try {
        var v = JSON.parse(localStorage.getItem(key) || "null");
        if (!v || typeof v !== "object" || !(v.at > 0) || Date.now() - v.at > ttl || !v.data || typeof v.data !== "object") { clear(); return null; }
        return v.data;
      } catch (e) { return null; }
    }
    function save(data) { try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), data: data })); } catch (e) {} }
    function clear() { try { localStorage.removeItem(key); } catch (e) {} }
    return { load: load, save: save, clear: clear };
  }

  // Enter as the keyboard's Next on a sign-in or create-account panel (the website's enter-next.ts and the booking
  // app's _authNext; full review 2026-12-24: on these pages Enter in the first box sent the step with every other box
  // empty). Enter in any box but the last shown moves to the next one; in the last, the browser sends the form as
  // before. Never a tick, a search box or a list the page draws itself (role=combobox), nor a key another handler has taken.
  function enterNext(box) {
    if (!box || !box.addEventListener) return;
    function takes(el) { return !!el && el.tagName === "INPUT" && !/^(checkbox|radio|hidden|search|submit|button|file)$/.test(el.type) && el.getAttribute("role") !== "combobox"; }
    function shown() {
      return Array.prototype.filter.call(box.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"])'),
        function (el) { return !el.disabled && el.getClientRects().length > 0; });
    }
    // A box with suggestions (list=) moves on too. After an arrow key went into them the next Enter is the browser's: it
    // picks the one marked, which Safari does only when the page leaves that key alone (Chrome and Firefox keep it from
    // the page).
    var picking = null;
    ["input", "focusin"].forEach(function (k) { box.addEventListener(k, function () { picking = null; }); });
    box.addEventListener("keydown", function (e) {
      var el = e.target;
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && takes(el) && el.hasAttribute("list")) { picking = el; return; }
      if (e.key !== "Enter" || e.isComposing || e.defaultPrevented || !takes(el)) return;
      if (picking === el) { picking = null; return; }
      var all = shown(), next = all[all.indexOf(el) + 1];
      if (!next) return;
      e.preventDefault();
      next.focus();
    });
    // The keyboard's action key says what Enter does (enhancement 2026-12-25): Next while another box follows, and
    // in the last box shown what its page set (go, done), or Go. Set on every box shown as a finger comes down and as the
    // focus moves: an iPhone reads the word before the box's own focusin, so set only there it showed the old word the
    // first time. A box that is always the last of its step says Go in its own markup too.
    function hints(e) {
      if (e.mmHint) return; // an inner box did it already (a sign-in box inside a larger form)
      e.mmHint = true;
      shown().forEach(function (el, i, all) {
        if (!takes(el)) return;
        var now = el.getAttribute("enterkeyhint");
        if (all[i + 1]) { if (now !== "next") el.setAttribute("enterkeyhint", "next"); }
        else if (!now || now === "next") el.setAttribute("enterkeyhint", "go");
      });
    }
    ["pointerdown", "focusin"].forEach(function (k) { box.addEventListener(k, hints); });
  }

  // Scripted smooth scrolling is not stopped by the stylesheet's reduced-motion rule: a scroll asks this instead of
  // "smooth" (read each time, so a setting changed while the page is open counts).
  function scrollBehavior() {
    try { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"; } catch (e) { return "smooth"; }
  }

  // The show / hide eye on a password box (the Community form's): every .pw-eye inside root, whose aria-controls names
  // its box. words(shown) gives the button's name in the form's language. Returns {paint, hide}: paint again in a new language, hide before the page moves on.
  var EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7c1.6 0 3 .4 4.2 1M22 12s-3.6 7-10 7c-1.6 0-3-.4-4.2-1"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>';
  function eyes(root, words) {
    var bs = root && root.querySelectorAll ? Array.prototype.slice.call(root.querySelectorAll(".pw-eye")) : [];
    function box(b) { return document.getElementById(b.getAttribute("aria-controls")); }
    function paint() { bs.forEach(function (b) { var on = b.getAttribute("aria-pressed") === "true"; b.innerHTML = on ? EYE_OFF : EYE; b.setAttribute("aria-label", words(on)); }); }
    function hide() { bs.forEach(function (b) { var i = box(b); if (i) i.type = "password"; b.setAttribute("aria-pressed", "false"); }); paint(); }
    bs.forEach(function (b) {
      b.addEventListener("click", function () { var i = box(b); if (!i) return; var on = i.type === "password"; i.type = on ? "text" : "password"; b.setAttribute("aria-pressed", String(on)); paint(); });
    });
    paint();
    return { paint: paint, hide: hide };
  }

  // The summary of a refused step: box holds an .errsum-h heading and an .errsum-list list (the form's own words);
  // a line is a link that brings its question up (opts.focus); opts.changed runs as it shows or goes (the title).
  function errorSummary(box, opts) {
    opts = opts || {};
    var list = box && box.querySelector(".errsum-list"), ids = [], shown = "";
    function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function lines(items) { return items.map(function (x) { return '<li><a href="#' + esc(x.id) + '" data-f="' + esc(x.id) + '">' + esc(x.text) + "</a></li>"; }).join(""); }
    function paint(items) { ids = items.map(function (x) { return x.id; }); shown = lines(items); list.innerHTML = shown; }
    function on() { return !!box && !box.hidden; }
    function hide() { if (!on()) return; box.hidden = true; ids = []; if (opts.changed) opts.changed(); }
    function show(items) {
      if (!box) return;
      if (!items.length) { hide(); return; }
      paint(items); box.hidden = false; if (opts.changed) opts.changed();
      try { box.focus({ preventScroll: true }); box.scrollIntoView({ block: "nearest" }); } catch (e) {}
    }
    // The lines still wrong, in their words now (a box corrected leaves the list; the last one gone, the summary goes).
    // While they say what is shown already the list is left alone: drawn again as a box is left, the line under the mouse
    // would lose its press, and a screen reader would read the whole list out again.
    function refresh(items) {
      if (!on()) return;
      items = items.filter(function (x) { return ids.indexOf(x.id) >= 0; });
      if (!items.length) hide(); else if (lines(items) !== shown) paint(items);
    }
    if (box) box.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[data-f]"); if (!a) return;
      e.preventDefault(); if (opts.focus) opts.focus(a.getAttribute("data-f"));
    });
    return { show: show, hide: hide, refresh: refresh, on: on, ids: function () { return ids.slice(); } };
  }

  // The press under way, for the checks a form makes as a box is left. button: the step's own button (a selector); own: the
  // form run's listener options ({signal}). step(): that button is being pressed. The press takes the focus out of a box
  // too, and the step is checked at that press, not the box, or a value to confirm would count as shown the moment before.
  // onceUp(fn): fn once no mouse button is down. A line shown under a box while it still is moved the tile being clicked
  // away, and the click was lost.
  function press(button, own) {
    var o = { capture: true }, down = false, step = false, waiting = [];
    if (own && own.signal) o.signal = own.signal;
    function on(kinds, fn) { kinds.forEach(function (k) { document.addEventListener(k, fn, o); }); }
    on(["pointerdown"], function (e) { down = true; step = !!(e.target.closest && e.target.closest(button)); });
    on(["pointerup", "pointercancel", "contextmenu", "keydown"], function () { if (down) setTimeout(function () { down = false; waiting.splice(0).forEach(function (f) { f(); }); }, 0); });
    on(["click", "pointercancel", "keydown"], function () { step = false; });
    return { step: function () { return step; }, onceUp: function (fn) { setTimeout(function () { if (down) waiting.push(fn); else fn(); }, 0); } };
  }

  /* The word the link they came by carried (?from=, or what the website kept of it in this tab), told to the database
     once a new account exists. It keeps only a word staff made as a link's name; nothing waits for it, and a failure
     changes nothing. */
  function cameBy(rpc, id, token) {
    var w = "", ok = function (v) { v = String(v || "").toLowerCase(); return /^[a-z0-9]{1,16}$/.test(v) && v.replace(/\D/g, "").length < 6 ? v : ""; };
    try { w = ok(new URLSearchParams(location.search).get("from")); } catch (e) {}
    if (!w) try { w = ok((JSON.parse(sessionStorage.getItem("mm_fnl") || "{}") || {}).f); } catch (e) {}
    if (w) rpc("customer_came_from", { p_id: id, p_token: token, p_link: w });
  }

  return { ident: ident, cameBy: cameBy, signIn: signIn, takeCode: takeCode, redeem: redeem, plan: plan, has: function (me, k) { return !!me && !!HAS[k] && HAS[k](me); }, same: same, draft: draft, enterNext: enterNext, scrollBehavior: scrollBehavior, eyes: eyes, errorSummary: errorSummary, press: press };
})();

export default MMAccount;
