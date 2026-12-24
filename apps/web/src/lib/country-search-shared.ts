/* eslint-disable */
// @ts-nocheck
// GENERATED from forms/shared/country-search.js by `npm run build` in any form. Do not edit here: change
// forms/shared/country-search.js, then rebuild the forms. Installed by components/site/CountrySearch.tsx.
// Search in the country pickers (the user, 2026-12-20: "add the same search to the website forms and everywhere it can
// be added, the country code and nationality"; the booking app's _cpkOpen, b565ba1dfc). A tap or click on a nationality
// or country select (its options hold Saudi Arabia, or carry data-iso) or on a dial-code select (its options are +codes)
// opens a centred pop-up with a search box in place of the browser's own list. Picking sets the select and fires input
// and change, so each form's own handlers (and React's onChange) run as before. Tab and the arrow keys keep the plain
// select; Enter, Space and Alt+Down open the pop-up. A search matches the name in the page's language, the English name
// and, for dial codes, the digits.
// One file for every page: the static forms inline it (their scripts/build.mjs, through forms/shared/emit.mjs) and the
// website imports its copy, apps/web/src/lib/country-search-shared.ts (components/site/CountrySearch.tsx).
// An option may name its country for the search: data-n (the name as shown), data-en (the English name), data-iso.
var MMCountrySearch = (function () {
  var WORDS = {
    en: ["Search for a country", "Search for a country or code", "No country matches", "Close"],
    ar: ["ابحث عن دولة", "ابحث عن دولة أو رمز", "لا توجد دولة مطابقة", "إغلاق"],
    fr: ["Rechercher un pays", "Rechercher un pays ou un indicatif", "Aucun pays correspondant", "Fermer"],
    es: ["Buscar un país", "Buscar un país o un prefijo", "Ningún país coincide", "Cerrar"],
    pt: ["Pesquisar um país", "Pesquisar um país ou indicativo", "Nenhum país corresponde", "Fechar"],
    ur: ["ملک تلاش کریں", "ملک یا کوڈ تلاش کریں", "کوئی ملک نہیں ملا", "بند کریں"],
    hi: ["देश खोजें", "देश या कोड खोजें", "कोई देश मेल नहीं खाता", "बंद करें"],
    tl: ["Maghanap ng bansa", "Maghanap ng bansa o code", "Walang tumugmang bansa", "Isara"],
    ne: ["देश खोज्नुहोस्", "देश वा कोड खोज्नुहोस्", "कुनै देश मेल खाएन", "बन्द गर्नुहोस्"],
    bn: ["দেশ খুঁজুন", "দেশ বা কোড খুঁজুন", "কোনো দেশ মেলেনি", "বন্ধ করুন"],
    ms: ["Cari negara", "Cari negara atau kod", "Tiada negara yang sepadan", "Tutup"],
    id: ["Cari negara", "Cari negara atau kode", "Tidak ada negara yang cocok", "Tutup"],
    de: ["Land suchen", "Land oder Vorwahl suchen", "Kein Land gefunden", "Schließen"],
    ru: ["Найти страну", "Найти страну или код", "Страна не найдена", "Закрыть"],
    zh: ["搜索国家", "搜索国家或区号", "没有匹配的国家", "关闭"],
    ja: ["国を検索", "国または国番号を検索", "該当する国がありません", "閉じる"]
  };
  var CSS =
    ".cpk-back{position:fixed;left:0;right:0;top:0;height:100vh;height:100dvh;z-index:2147483000;background:rgba(16,19,18,.5);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}" +
    ".cpk{box-sizing:border-box;background:var(--cpk-bg,#fff);color:var(--cpk-fg,#0f1215);border:1px solid rgba(127,127,127,.25);border-radius:12px;width:min(92vw,400px);height:min(540px,100%);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.3);font-family:inherit;text-align:start}" +
    ".cpk-head{display:flex;align-items:center;gap:8px;padding:12px;border-bottom:1px solid rgba(127,127,127,.18)}" +
    ".cpk-field{flex:1;min-width:0;display:flex;align-items:center;gap:8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;padding:0 10px;opacity:1;cursor:text;margin:0}" +
    ".cpk-field:focus-within{border-color:#008f52;box-shadow:0 0 0 2px rgba(0,143,82,.18)}" +
    ".cpk-field svg{flex:none;opacity:.6}" +
    ".cpk-q{flex:1;min-width:0;border:0;background:transparent;color:inherit;font:inherit;font-size:17px;padding:10px 0;outline:none;box-shadow:none;margin:0;-webkit-appearance:none;appearance:none}" +
    ".cpk-q::-webkit-search-cancel-button{-webkit-appearance:none}" +
    ".cpk-x{flex:none;width:44px;height:44px;display:flex;align-items:center;justify-content:center;background:none;border:0;color:inherit;opacity:.6;font-size:26px;line-height:1;cursor:pointer;padding:0;margin:0}" +
    ".cpk-x:hover{opacity:1}" +
    ".cpk-list{position:relative;flex:1;overflow-y:auto;overscroll-behavior:contain;padding:4px 0;margin:0}" +
    ".cpk-opt{box-sizing:border-box;display:flex;width:100%;min-height:44px;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:none;border:0;border-radius:0;color:inherit;font:inherit;font-size:15px;text-align:start;cursor:pointer;margin:0}" +
    ".cpk-opt:hover,.cpk-opt.on{background:rgba(127,127,127,.12)}" +
    ".cpk-opt[aria-selected=\"true\"]{color:#008f52;font-weight:700}" +
    ".cpk-c{flex:none;opacity:.65;font-variant-numeric:tabular-nums}" +
    ".cpk-none{padding:28px 16px;opacity:.65;text-align:center}";
  var ICON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
  var cur = null, codes = {}, installed = false;
  function lang() { return String(document.documentElement.lang || "en").slice(0, 2).toLowerCase(); }
  function words() { return WORDS[lang()] || WORDS.en; }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function norm(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f\u064B-\u065F\u0670]/g, "").toLowerCase()
      .replace(/\u0629/g, "\u0647").replace(/\u0649/g, "\u064A").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  }
  var dnEn = null;
  function enName(iso) {
    try { if (!dnEn) dnEn = new Intl.DisplayNames(["en"], { type: "region" }); return dnEn.of(iso) || ""; } catch (e) { return ""; }
  }
  var dnHere = {};
  function hereName(iso) {
    var l = lang();
    try { if (!(l in dnHere)) dnHere[l] = new Intl.DisplayNames([l], { type: "region" }); return dnHere[l].of(iso) || ""; } catch (e) { return ""; }
  }
  // The +code an option stands for: data-cc, else a +digits in its value or its text, else a bare number value with data-iso.
  function codeOf(o) {
    var c = o.getAttribute("data-cc"); if (c) return c;
    var m = /^\+\d{1,4}$/.exec(o.value) || /\+(\d{1,4})\b/.exec(o.value) || /\+(\d{1,4})\b/.exec(o.textContent);
    if (m) return m[1] ? "+" + m[1] : m[0];
    if (/^\d{1,4}$/.test(o.value) && o.getAttribute("data-iso")) return "+" + o.value;
    return "";
  }
  function kind(sel) {
    if (!sel || sel.tagName !== "SELECT" || sel.disabled || sel.multiple || sel.hasAttribute("data-no-search")) return "";
    var o = sel.options, n = o.length, withCode = 0, withIso = 0, i;
    if (n < 20) return "";
    for (i = 0; i < n; i++) { if (codeOf(o[i])) withCode++; if (o[i].getAttribute("data-iso")) withIso++; }
    if (withCode >= n - 2) return "cc";
    for (i = 0; i < 5 && i < n; i++) if (o[i].value === "Saudi Arabia") return "nat";
    return withIso >= n - 2 ? "nat" : "";
  }
  function rows(sel, k) {
    var out = [], o = sel.options;
    for (var i = 0; i < o.length; i++) {
      var op = o[i]; if (!op.value) continue;
      var iso = op.getAttribute("data-iso") || "", code = k === "cc" ? codeOf(op) : "";
      var name = op.getAttribute("data-n") || op.textContent;
      // what the option says without its flag, its code and its brackets ("🇪🇬 Egypt (+20)", "SA +966", "+20 Egypt")
      name = name.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, "").replace(/\(?\+\d{1,4}\)?/g, "").replace(/\s+/g, " ").trim();
      if (k === "cc" && (!name || /^[A-Z]{2}$/.test(name))) name = (iso && hereName(iso)) || (codes[code] && codes[code][0]) || name;
      var en = op.getAttribute("data-en") || (iso ? enName(iso) : "") || (k === "nat" ? op.value : (codes[code] || []).join(" "));
      out.push({ i: i, v: op.value, n: name || op.textContent.trim(), c: code, k: norm(name + " " + en + " " + iso) });
    }
    return out;
  }
  function match(list, q) {
    // Digits typed in Arabic-Indic, Persian, Devanagari or Bengali numerals search by code as 0-9 do.
    var d = q.replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF]/g, function (ch) {
      var n = ch.charCodeAt(0); return String(n - (n < 0x06F0 ? 0x0660 : n < 0x0966 ? 0x06F0 : n < 0x09E6 ? 0x0966 : 0x09E6));
    }).replace(/[\s()-]/g, "");
    if (/^\+?\d+$/.test(d)) {
      var c = "+" + d.replace(/^\+/, ""), had = {};
      return list.filter(function (r) {
        if (r.c.indexOf(c) !== 0) return false;
        var id = r.v + "|" + r.n; if (had[id]) return false; // Saudi Arabia is listed twice; a search shows it once
        return (had[id] = true);
      }).sort(function (a, b) { return a.c.length - b.c.length; });
    }
    var w = norm(q); if (!w) return list;
    var head = [], rest = [], seen = {};
    list.forEach(function (r) {
      var id = r.v + "|" + r.n; if (seen[id]) return; // Saudi Arabia is listed twice; a search shows it once
      var at = r.k.indexOf(w); if (at < 0) return; seen[id] = 1;
      (at === 0 || r.k.charAt(at - 1) === " " ? head : rest).push(r);
    });
    return head.concat(rest);
  }
  function labelOf(sel) {
    var l = sel.labels && sel.labels[0] ? sel.labels[0].textContent : "";
    if (!l) l = sel.getAttribute("aria-label") || "";
    if (!l && sel.getAttribute("aria-labelledby")) { var e = document.getElementById(sel.getAttribute("aria-labelledby")); l = e ? e.textContent : ""; }
    return l.replace(/\s*\*\s*$/, "").replace(/\s+/g, " ").trim();
  }
  function colours(sel) {
    // The pop-up wears the page's own background and ink (light or dark), read off the page.
    var bg = "", fg = getComputedStyle(sel).color;
    for (var el = sel; el && !bg; el = el.parentElement) {
      var b = getComputedStyle(el).backgroundColor;
      if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b) && !/rgba\([^)]*, 0(\.\d+)?\)$/.test(b)) bg = b;
    }
    if (!bg) bg = getComputedStyle(document.body).backgroundColor;
    return { bg: bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg) ? bg : "#fff", fg: fg || "#0f1215" };
  }
  function open(sel) {
    if (cur || !sel) return;
    var k = kind(sel); if (!k) return;
    var W = words(), list = rows(sel, k), lab = labelOf(sel), ph = W[k === "cc" ? 1 : 0], col = colours(sel);
    var back = document.createElement("div"); back.className = "cpk-back";
    back.setAttribute("dir", document.documentElement.dir || "ltr");
    back.innerHTML = '<div class="cpk" role="dialog" aria-modal="true"' + (lab ? ' aria-label="' + esc(lab) + '"' : "") + ' style="--cpk-bg:' + esc(col.bg) + ";--cpk-fg:" + esc(col.fg) + '">' +
      '<div class="cpk-head"><label class="cpk-field">' + ICON + '<input class="cpk-q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '" role="combobox" aria-expanded="true" aria-controls="cpk-list" aria-autocomplete="list"></label>' +
      '<button type="button" class="cpk-x" aria-label="' + esc(W[3]) + '">&times;</button></div>' +
      '<div class="cpk-list" id="cpk-list" role="listbox"></div></div>';
    // A select inside a modal <dialog>: the rest of the page is inert and painted under it, so the pop-up goes inside
    // the dialog, and the dialog's own Escape closes the pop-up alone.
    var host = sel.closest ? sel.closest("dialog[open]") : null;
    (host || document.body).appendChild(back);
    var q = back.querySelector(".cpk-q"), box = back.querySelector(".cpk-list"), was = sel.selectedIndex;
    var st = { sel: sel, back: back, shown: list, at: -1 }; cur = st;
    var held = function (e) { if (cur === st) { e.preventDefault(); close(true); } };
    if (host) host.addEventListener("cancel", held);
    st.unhost = function () { if (host) host.removeEventListener("cancel", held); };
    var vv = window.visualViewport, fit = function () { if (vv) { back.style.height = vv.height + "px"; back.style.top = vv.offsetTop + "px"; } };
    fit(); if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); }
    st.unfit = function () { if (vv) { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); } };
    function hi(i) {
      var bs = box.querySelectorAll(".cpk-opt"); for (var j = 0; j < bs.length; j++) bs[j].classList.remove("on");
      st.at = i;
      if (i >= 0 && bs[i]) { bs[i].classList.add("on"); q.setAttribute("aria-activedescendant", bs[i].id); bs[i].scrollIntoView({ block: "nearest" }); }
      else q.removeAttribute("aria-activedescendant");
    }
    function paint() {
      var v = q.value.trim(); st.shown = v ? match(list, v) : list;
      var picked = sel.options[was] ? sel.options[was].value : null, one = false;
      box.innerHTML = st.shown.length ? st.shown.map(function (r, i) {
        var on = !one && r.v === picked && (one = true);
        return '<button type="button" class="cpk-opt" id="cpk-o' + i + '" role="option" tabindex="-1" aria-selected="' + on + '" data-i="' + i + '"><span class="cpk-n">' + esc(r.n) + "</span>" +
          (k === "cc" && r.c ? '<bdi class="cpk-c" dir="ltr">' + esc(r.c) + "</bdi>" : "") + "</button>";
      }).join("") : '<div class="cpk-none" role="status">' + esc(W[2]) + "</div>";
      hi(v && st.shown.length ? 0 : -1);
    }
    paint();
    var on = box.querySelector('.cpk-opt[aria-selected="true"]');
    if (on) box.scrollTop = Math.max(0, on.offsetTop - box.clientHeight / 2 + on.offsetHeight / 2);
    q.addEventListener("input", paint);
    q.addEventListener("keydown", function (e) {
      var n = st.shown.length;
      if (e.key === "ArrowDown") { e.preventDefault(); if (n) hi(Math.min(n - 1, st.at + 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (n) hi(Math.max(0, st.at - 1)); }
      else if (e.key === "Enter") { e.preventDefault(); var r = st.shown[st.at >= 0 ? st.at : 0]; if (r && (st.at >= 0 || n === 1)) pick(r); }
    });
    // Tab stays in the pop-up: the search box and the close button are its two stops
    back.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      e.preventDefault();
      var x = back.querySelector(".cpk-x");
      (document.activeElement === q && x ? x : q).focus({ preventScroll: true });
    });
    box.addEventListener("click", function (e) { var b = e.target.closest(".cpk-opt"); if (b) { var r = st.shown[+b.getAttribute("data-i")]; if (r) pick(r); } });
    back.addEventListener("click", function (e) { if (e.target === back || e.target.closest(".cpk-x")) close(true); });
    // Tab stays inside the pop-up: its two stops are the search box and the close button.
    back.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      e.preventDefault();
      var x = back.querySelector(".cpk-x");
      (document.activeElement === q && x ? x : q).focus({ preventScroll: true });
    });
    setTimeout(function () { if (cur === st) q.focus({ preventScroll: true }); }, 0);
  }
  function close(refocus) {
    var st = cur; if (!st) return; cur = null;
    st.unfit(); st.unhost(); st.back.remove();
    if (refocus && st.sel.isConnected) { try { st.sel.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
  }
  function pick(r) {
    var st = cur; if (!st) return; var sel = st.sel, old = sel.selectedIndex;
    close(true);
    if (r.i === old || !sel.isConnected) return;
    sel.selectedIndex = r.i;
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // list: [+code, ISO, English name] rows (the booking app's COUNTRY_CODES), for options that show a code alone.
  function install(list) {
    (list || []).forEach(function (x) { (codes[x[0]] = codes[x[0]] || []).push(x[2]); });
    if (installed || typeof document === "undefined") return;
    installed = true;
    var s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s);
    var tx = 0, ty = 0, tsel = null;
    var selOf = function (e) { return e.target && e.target.closest ? e.target.closest("select") : null; };
    document.addEventListener("touchstart", function (e) { var s = selOf(e); tsel = kind(s) ? s : null; if (tsel) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; } }, { capture: true, passive: true });
    // A tap (not a scroll) on the select: stopping touchend keeps the phone's own picker closed.
    document.addEventListener("touchend", function (e) {
      var s = tsel; tsel = null; if (!s || !e.changedTouches[0]) return;
      var c = e.changedTouches[0]; if (Math.abs(c.clientX - tx) > 10 || Math.abs(c.clientY - ty) > 10) return;
      e.preventDefault(); open(s);
    }, { capture: true, passive: false });
    document.addEventListener("mousedown", function (e) { if (e.button !== 0) return; var s = selOf(e); if (kind(s)) { e.preventDefault(); open(s); } }, true);
    document.addEventListener("keydown", function (e) {
      if (cur && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
      var s = e.target; if (cur || !kind(s)) return;
      if (e.key === "Enter" || e.key === " " || e.key === "F4" || (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp"))) { e.preventDefault(); open(s); }
    }, true);
  }
  return { install: install, open: open, kind: kind, match: match, norm: norm };
})();

export default MMCountrySearch;
