// What a visitor sees when a page of the site cannot be fetched (sw.js draws the frame; DEPLOY.md, "With no connection").
// On My Bookings: the tickets kept on this phone the last time that page was open with a signal (lib/offline.ts), each marked
// "Saved copy" with when it was read, its code changing every 30 seconds as on the live ticket. Everywhere else, and on My
// Bookings with nothing kept: "No connection" and Try again. On My Account: the member card kept the last time it was open. Plain script on purpose: it runs with nothing of the site but
// the files sw.js keeps beside it.
(function () {
  "use strict";
  var KEPT = "mm_tk_kept", CARD = "mm_mc_kept", GEN = "mm_auth_gen", STEP = 30000; // KEPT, CARD: lib/offline.ts; GEN: components/account/quiet.ts AUTH_GEN
  var RTL = { ar: 1, ur: 1 }, W = self.MM_OFF, $m = document.getElementById("m");

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  // An hour with AM or PM in it reads left to right inside an Arabic or Urdu line (the site's Ltr.tsx).
  function said(s) { return esc(s).replace(/\d{1,2}(?::\d\d)?\s[AP]M/g, '<bdi dir="ltr">$&</bdi>'); }
  function cookie(name) {
    try { return document.cookie.split(";").map(function (p) { return p.trim(); }).filter(function (p) { return p.indexOf(name + "=") === 0; }).map(function (p) { return p.slice(name.length + 1); })[0] || ""; } catch { return ""; }
  }
  // The copy goes, and with it the helper's word that there is one (sw.js FLAG): My Bookings then waits for the network again.
  function drop() {
    try { localStorage.removeItem(KEPT); } catch { /* storage off: nothing is kept */ }
    try { if (self.caches) caches.delete("mm-web-kept").catch(function () {}); } catch { /* no store */ }
  }

  // The kept tickets, of the account signed in on this phone now and of no other: nothing once it signed out here or in the
  // booking app (the mark, the cookie), once another signed in, or as a hand-over from the booking app arrives.
  function kept() {
    var k = null, mark = "0";
    try { k = JSON.parse(localStorage.getItem(KEPT) || "null"); mark = (localStorage.getItem(GEN) || "0").split("~")[0]; } catch { return null; }
    if (!k) return null;
    if (k.v !== 1 || !Array.isArray(k.t) || k.who !== mark || mark.indexOf("out.") === 0 || cookie("__Host-mm_off") || /[?&]handoff=/.test(location.search)) { drop(); return null; }
    k.t = k.t.filter(function (x) { return x && x.u > Date.now(); });
    if (!k.t.length) { drop(); return null; }
    return k;
  }

  // The member card kept as My Account last drew it (2027-01-01), under the same rules: the account's signed in now, or none.
  function keptCard() {
    var k = null, mark = "0";
    try { k = JSON.parse(localStorage.getItem(CARD) || "null"); mark = (localStorage.getItem(GEN) || "0").split("~")[0]; } catch { return null; }
    if (!k) return null;
    if (k.v !== 1 || !k.c || !/^MMM-[0-9a-f]{16}$/.test(k.c.code) || !Array.isArray(k.c.facts) || k.who !== mark || mark.indexOf("out.") === 0 || cookie("__Host-mm_off") || /[?&]handoff=/.test(location.search)) {
      try { localStorage.removeItem(CARD); } catch { /* storage off: nothing is kept */ }
      return null;
    }
    return k;
  }

  function langOf(k) {
    var path = location.pathname.split("/")[1], asked = /[?&]lang=([a-z]{2})\b/.exec(location.search);
    var c = [k && k.l, asked && asked[1], path.length === 2 ? path : "", cookie("NEXT_LOCALE")].concat(navigator.languages || [navigator.language || ""]);
    for (var i = 0; i < c.length; i++) {
      var x = String(c[i] || "").toLowerCase().split("-")[0];
      if (x === "fil") x = "tl";
      if (Object.prototype.hasOwnProperty.call(W, x)) return x;
    }
    return "en";
  }
  function dress(l) { var d = document.documentElement; d.lang = l === "zh" ? "zh-Hans" : l; d.dir = RTL[l] ? "rtl" : "ltr"; return W[l]; }

  var CLOCK = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "Asia/Riyadh" });
  function againBtn(w, line) { return '<button type="button" class="btn' + (line ? " line" : "") + '" data-again>' + esc(w.again) + "</button>"; }

  function none() {
    var k = kept(), c = keptCard(), w = dress(langOf(null));
    document.title = w.none + " · MicroMobility";
    $m.className = "none";
    $m.innerHTML = '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M6.1 6.4A6.6 6.6 0 0 0 9 19h8.4c.5 0 1-.1 1.5-.2M21 16.6a4.5 4.5 0 0 0-3.6-6.6h-1.5a6.6 6.6 0 0 0-5.9-5"/></svg>'
      + "<h1>" + esc(w.none) + "</h1>" + againBtn(w, false) + (k ? '<a class="btn line" href="/bookings">' + esc(w.ticket) + "</a>" : "") + (c ? '<a class="btn line" href="/account">' + esc(w.mcard) + "</a>" : "");
  }

  function card(x, w, at) {
    var h = '<article class="card" data-id="' + esc(x.id) + '"><p class="saved"><b>' + esc(w.saved) + "</b><span>" + esc(w.at).replace("{0}", function () { return "<bdi>" + said(at) + "</bdi>"; }) + "</span></p>";
    h += "<h2><bdi>" + esc(x.name) + "</bdi></h2><p class=\"when\"><bdi>" + esc(x.day) + "</bdi></p>" + (x.time ? '<p class="when"><bdi>' + said(x.time) + "</bdi></p>" : "");
    if (x.place) h += '<p class="when"><bdi>' + esc(x.place) + "</bdi></p>";
    if (x.st) h += '<p class="st' + (x.go ? " go" : "") + '">' + esc(x.st) + "</p>";
    if (x.num) h += '<p class="num"><span>' + esc(x.num[0]) + '</span><b dir="ltr">' + esc(x.num[1]) + "</b></p>";
    if (x.code) {
      h += '<div class="qr"><canvas role="img" aria-label="' + esc(x.code.label) + '" hidden></canvas><svg class="ring" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><rect x="1.5" y="1.5" width="97" height="97" rx="6" pathLength="100"/></svg><p class="fb" hidden>' + esc(w.code) + '</p></div>'
        + '<p class="ref"><bdi dir="ltr">' + esc(x.code.shown) + "</bdi></p>"
        + '<p class="clk" role="timer" aria-live="off" aria-label="' + esc(w.clock) + '"><i></i><bdi dir="ltr" data-clk>' + CLOCK.format(new Date()) + "</bdi></p>";
    }
    if (x.line) h += '<p class="line">' + said(x.line) + "</p>";
    if (x.who && x.who.length) h += '<ul class="who">' + x.who.map(function (r) { return "<li><bdi>" + esc(r[0]) + "</bdi>" + (r[1] ? "<span>" + esc(r[1]) + "</span>" : "") + (r[2] ? '<span class="w">' + said(r[2]) + "</span>" : "") + "</li>"; }).join("") + "</ul>";
    return h + "</article>";
  }

  function member(k, w) {
    var c = k.c, past = c.until && c.until < new Date(Date.now() + 108e5).toISOString().slice(0, 10); // the next ride's day is over (Riyadh)
    var facts = past ? c.facts.slice(0, -1).concat([[c.facts[c.facts.length - 1][0], c.none]]) : c.facts;
    return '<article class="card mc"><p class="saved"><b>' + esc(w.saved) + "</b><span>" + esc(w.at).replace("{0}", function () { return "<bdi>" + said(k.at) + "</bdi>"; }) + "</span></p>"
      + '<p class="kind">' + esc(c.kind) + "</p><h2><bdi>" + esc(c.name) + "</bdi></h2>"
      + '<div class="qr"><canvas role="img" aria-label="' + esc(c.label) + '" hidden></canvas><p class="fb" hidden>' + esc(w.code) + '</p></div><p class="ref"><bdi dir="ltr">' + esc(c.code) + "</bdi></p>"
      + "<dl>" + facts.map(function (f) { return "<div><dt>" + esc(f[0]) + "</dt><dd><bdi>" + said(f[1]) + "</bdi></dd></div>"; }).join("") + "</dl></article>";
  }

  // The code: the live ticket's own (lib/ticket-code.ts), so the desk reads it the same way: "<ref>.<window>.<mac>".
  function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function bytes(s) { return new TextEncoder().encode(s); }
  function live(x, win) {
    if (!/^[0-9a-f]{32}$/.test(x.code.key || "") || !self.crypto || !crypto.subtle) return Promise.resolve(x.code.ref);
    var n = win.toString(36);
    return crypto.subtle.importKey("raw", bytes(x.code.key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
      .then(function (k) { return crypto.subtle.sign("HMAC", k, bytes(x.id + "." + n)); })
      .then(function (m) { return x.code.ref + "." + n + "." + hex(m).slice(0, 8); });
  }
  // Drawn as the live ticket's (lib/qr-paint.ts paintTicketQr): a 6px pad, a quiet zone of four modules, rounded eyes, every
  // edge on a whole device pixel. The usual dark ink always: what is paid may have changed since.
  function draw(cv, text) {
    if (typeof self.qrcode === "undefined") return false;
    var qr = self.qrcode(0, "M"); qr.addData(text); qr.make();
    var n = qr.getModuleCount(), px = 232, r = Math.min(3, Math.max(1, self.devicePixelRatio || 1)), size = Math.round(px * r), pad = 6 * r, cell = (size - 2 * pad) / (n + 8), g = cv.getContext("2d");
    if (!g) return false;
    cv.width = size; cv.height = size;
    function at(i) { return Math.round(pad + (i + 4) * cell); }
    function eye(y, x) { return (y < 7 && x < 7) || (y < 7 && x >= n - 7) || (y >= n - 7 && x < 7); }
    g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.fillStyle = "#0b2018";
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (qr.isDark(y, x) && !eye(y, x)) g.fillRect(at(x), at(y), at(x + 1) - at(x), at(y + 1) - at(y));
    function box(y, x, span, rad, ink) {
      var l = at(x), t = at(y); g.fillStyle = ink; g.beginPath();
      if (g.roundRect) g.roundRect(l, t, at(x + span) - l, at(y + span) - t, rad * cell); else g.rect(l, t, at(x + span) - l, at(y + span) - t);
      g.fill();
    }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (e) { box(e[0], e[1], 7, 1.8, "#0b2018"); box(e[0] + 1, e[1] + 1, 5, 1.2, "#fff"); box(e[0] + 2, e[1] + 2, 3, 0.8, "#0b2018"); });
    return true;
  }

  var shown = null, mine = null, win = -1; // mine: the member card on the screen
  function tick() {
    if (mine && !document.hidden) { var now = keptCard(); if (!now || now.c.code !== mine.c.code) { start(); return; } }
    if (!shown || document.hidden) return;
    // signed out in another tab, or the last ticket's day over: its page goes at once
    var k = kept();
    if (!k || k.who !== shown.who || k.t.length !== shown.t.length) { start(); return; }
    var time = CLOCK.format(new Date());
    document.querySelectorAll("[data-clk]").forEach(function (c) { c.textContent = time; });
    var w = Math.floor(Date.now() / STEP); if (w === win) return; win = w;
    shown.t.forEach(function (x, i) {
      if (!x.code) return;
      live(x, w).catch(function () { return x.code.ref; }).then(function (text) {
        var box = $m.querySelectorAll(".card")[i], cv = box && box.querySelector("canvas"); if (!cv || w !== win) return;
        var ok = false; try { ok = draw(cv, text); } catch { /* no library: the reference stands in, the desk types it */ }
        cv.hidden = !ok; box.querySelector(".fb").hidden = ok; box.querySelector(".qr").classList.toggle("nolib", !ok);
        cv.setAttribute("data-code", ok ? text : "");
      });
    });
  }

  function start() {
    win = -1; shown = null;
    mine = /^(?:\/[a-z]{2})?\/account\/?$/.test(location.pathname) ? keptCard() : null;
    if (mine) {
      var l = dress(langOf(mine));
      document.title = mine.h + " · MicroMobility";
      $m.className = "tickets";
      $m.innerHTML = '<div class="head"><h1>' + esc(mine.h) + "</h1>" + againBtn(l, true) + "</div>" + member(mine, l);
      var cv = $m.querySelector("canvas"), ok = false;
      try { ok = draw(cv, mine.c.code); } catch { /* no library: the reference stands in */ }
      cv.hidden = !ok; $m.querySelector(".fb").hidden = ok; $m.querySelector(".qr").classList.toggle("nolib", !ok);
      cv.setAttribute("data-code", ok ? mine.c.code : "");
      return;
    }
    var k = /^(?:\/[a-z]{2})?\/bookings\/?$/.test(location.pathname) ? kept() : null;
    if (!k) { none(); return; }
    var w = dress(langOf(k));
    document.title = k.h + " · MicroMobility"; // never whose
    $m.className = "tickets";
    $m.innerHTML = '<div class="head"><h1>' + esc(k.h) + "</h1>" + againBtn(w, true) + "</div>" + k.t.map(function (x) { return card(x, w, k.at); }).join("");
    shown = k; tick();
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-again]") : null; if (!b) return;
    // The page on screen stays until the next one answers: one tap asks once, and may ask again after a while.
    b.disabled = true; setTimeout(function () { b.disabled = false; }, 5000);
    location.reload();
  });
  // The signal is back: the page asked for opens by itself. Never on a ticket, which may be in front of the desk's scanner.
  addEventListener("online", function () { if (!shown && !mine) location.reload(); });
  document.addEventListener("visibilitychange", tick);
  start();
  setInterval(tick, 1000);
})();
