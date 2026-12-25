// Runs beside the app's own script (index.html): when that script never starts (its download failed on a weak signal,
// or an old browser could not read it), the loading skeleton stayed for good with nothing to tap. This says so, in
// English and Arabic as the page's other fixed words are, with a way to try again. A file of its own, not inline: the
// page's policy allows no inline script (src/worker/headers.ts). The app marks <html data-app> as it starts
// (src/client/main.ts), so a slow first read of an app that did start is left alone.
// Loaded with async, never plain or defer: the service worker does not keep this file, and the page and the app, which
// it does keep, would wait for the network to bring it. Arriving late loses nothing: the timer below catches a failure
// that came before it.
(function () {
  var shown = false;
  function say() {
    if (shown || document.documentElement.hasAttribute("data-app")) return;
    var app = document.getElementById("app");
    if (!app) { document.addEventListener("DOMContentLoaded", say); return; }
    if (!app.querySelector(".boot")) return;
    shown = true;
    function card(lang, title, text, again) {
      var s = document.createElement("section");
      s.className = "card action";
      if (lang === "ar") { s.lang = "ar"; s.dir = "rtl"; }
      var h = document.createElement("h1");
      h.textContent = title;
      var p = document.createElement("p");
      p.textContent = text;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-primary";
      b.textContent = again;
      b.addEventListener("click", function () { location.reload(); });
      s.appendChild(h); s.appendChild(p); s.appendChild(b);
      return s;
    }
    var main = document.createElement("main");
    main.id = "main";
    main.className = "page";
    main.setAttribute("role", "alert");
    main.appendChild(card("en", "The portal could not load", "Check your connection, then try again.", "Try again"));
    main.appendChild(card("ar", "تعذّر تحميل البوابة", "تحقق من اتصالك بالإنترنت، ثم حاول مرة أخرى.", "حاول مرة أخرى"));
    app.textContent = "";
    app.appendChild(main);
  }
  // a script that fails to download says so on its own element only (the event does not bubble): caught on its way down
  document.addEventListener("error", function (e) {
    var el = e.target;
    if (el && el.tagName === "SCRIPT" && el.type === "module") say();
  }, true);
  // a script the browser could not read at all says nothing anywhere the page can hear in time
  window.setTimeout(say, 20000);
})();
