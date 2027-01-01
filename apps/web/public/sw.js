// The website's service worker, two parts in one file (a browser runs one for the site):
//   1. the helper for a phone with no signal, which comes first here;
//   2. Web Push (staging), at the end.
//
// The site's helper for a phone with no signal (a service worker; DEPLOY.md, "With no connection"). It answers one thing: a
// page that could not be fetched. Every page is asked of the network first and given as it came, never kept and never given
// from a copy, so nobody sees an old one. When the network fails, the visitor gets the page in /offline/ instead: the
// rider's saved tickets on My Bookings, "No connection" everywhere else.
//
// It holds nothing of anyone's. What it keeps is its own page's files, the same for everybody (FILES); the tickets are kept
// by My Bookings in this browser's own storage (src/lib/offline.ts), which a sign-out empties, and only the page reads them.
// Of the API, the photos, the build's files and any address with a dot in it nothing passes through here at all.
//
// To take it off every phone: ON = false here and OFFLINE = false in src/lib/offline.ts, and deploy. A browser looks for a
// new sw.js each time a page is opened; the new one empties what this one kept and removes itself.
//
// MARK is the sum of the files in public/offline/: `node scripts/offline-mark.mjs` writes it after any change to them, so a
// phone takes the new files (src/lib/__tests__/offline.test.ts fails until it has been run).
const ON = true;
const MARK = "bf5f1dfd2d";
const CACHE = "mm-web-" + MARK, FLAG = "mm-web-kept", FLAG_AT = "/offline/kept";
const FILES = ["/offline/page.css", "/offline/words.js", "/offline/page.js", "/vendor/qrcode-generator-1.5.2.js?off", "/site/logo-mark-dark.png?off",
  "/fonts/forms/space-grotesk-latin-400.woff2?off", "/fonts/forms/space-grotesk-latin-700.woff2?off"]; // ?off: this page's copy. The site's pages ask for the plain address, from the network as ever
// The Arabic letters, 87 KB: only for a phone that reads the site in Arabic or Urdu (it says so: message "rtl").
const ARABIC = ["/fonts/forms/ibm-plex-sans-arabic-arabic-400.woff2?off", "/fonts/forms/ibm-plex-sans-arabic-arabic-700.woff2?off"];
const OWN = new Set([...FILES, ...ARABIC]);
const BOOKINGS = /^(?:\/[a-z]{2})?\/bookings\/?$/;
const NOT_PAGES = /^\/(?:api|_next|media|b|offline)(?:\/|$)|\.[a-z0-9]+$/i;
const WEAK_MS = 4000; // a weak signal at a full venue: how long My Bookings waits before a saved ticket is shown

const PAGE = `<!doctype html>
<html lang="en" translate="no" class="notranslate"><head><meta charset="utf-8">
<title>MicroMobility</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="google" content="notranslate">
<meta name="format-detection" content="telephone=no">
<meta name="color-scheme" content="light only">
<link rel="stylesheet" href="/offline/page.css">
<script src="/offline/words.js" defer></script>
<script src="/vendor/qrcode-generator-1.5.2.js?off" defer></script>
<script src="/offline/page.js" defer></script></head>
<body><header><a href="/"><img src="/site/logo-mark-dark.png?off" alt="MicroMobility" width="40" height="26"></a></header><main id="m"></main></body></html>`;

// 503: no browser, and nothing that fetches a page ahead, takes it for the page asked for.
async function offline(failed) {
  const c = await caches.open(CACHE);
  if (!(await c.match("/offline/page.js"))) return failed || Response.error(); // the browser emptied its store: its own page
  return new Response(PAGE, { status: 503, headers: {
    "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "strict-origin-when-cross-origin",
    "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  } });
}
/** Whether My Bookings kept a ticket on this phone that is still to be shown: until when, never which, nor whose. */
const hasTicket = () => caches.open(FLAG).then((c) => c.match(FLAG_AT)).then((r) => (r ? r.text() : "0")).then((until) => Number(until) > Date.now(), () => false);

async function page(request) {
  const net = fetch(request);
  if (!BOOKINGS.test(new URL(request.url).pathname)) return net.catch(() => offline());
  // My Bookings with a ticket kept: also in place of a server's error, and after four seconds of nothing.
  const first = net.then(async (r) => (r.status >= 500 && (await hasTicket()) ? offline(r) : r), () => offline());
  const weak = new Promise((go) => setTimeout(go, WEAK_MS)).then(hasTicket).then((has) => (has ? offline() : first));
  return Promise.race([first, weak]);
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  if (!ON) return;
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((u) => new Request(u, { cache: "reload" })))));
  // Where the browser can be told so, what is never answered here does not wake this script (Chrome 123+).
  if (e.addRoutes) e.waitUntil(Promise.resolve().then(() => e.addRoutes(["/_next/*", "/api/*", "/media/*"].map((pathname) => ({ condition: { urlPattern: new URLPattern({ pathname, baseURL: self.location.origin }) }, source: "network" })))).catch(() => {}));
});
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("mm-web-") && (!ON || (k !== CACHE && k !== FLAG))) await caches.delete(k);
  if (!ON) await self.registration.unregister(); // staging: Web Push goes with it, so Notifications must be turned on again
  else if (self.clients) await self.clients.claim(); // a tab this script does not control cannot be moved by a tap on a notification
})()));
if (ON) {
  // What the pages tell it (src/lib/offline.ts): a ticket is kept (until when) or none is any more, and that this phone reads Arabic.
  self.addEventListener("message", (e) => {
    const m = e.data || {};
    if (m.mm === "kept") e.waitUntil(m.on ? caches.open(FLAG).then((c) => c.put(FLAG_AT, new Response(String(m.until || 0)))) : caches.delete(FLAG));
    if (m.mm === "rtl") e.waitUntil(caches.open(CACHE).then(async (c) => { if (!(await c.match(ARABIC[1]))) await c.addAll(ARABIC); }).catch(() => {}));
  });
  // No navigation preload: the browser would then ask twice for a page this script leaves alone, and some addresses under
  // /api are good for one use (the hand-over from the booking app).
  self.addEventListener("fetch", (e) => {
    const r = e.request, u = new URL(r.url);
    if (r.method !== "GET" || u.origin !== self.location.origin) return;
    if (r.mode === "navigate") { if (!NOT_PAGES.test(u.pathname)) e.respondWith(page(r)); return; }
    const at = u.pathname + u.search;
    if (OWN.has(at)) e.respondWith(caches.open(CACHE).then((c) => c.match(at)).then((k) => k || fetch(r)));
  });
}

// ── Web Push (staging) ──
// Notifications are sent by the booking app's /api/push-send (Cloudflare Pages Function), to
// every browser in push_subscriptions for the rider - this site's subscriptions sit in the same
// table, signed with the same VAPID pair, so one send reaches the booking app and the website
// alike. Its payload is JSON: { title, body, url, tag }. The Account page's Notifications switch
// (components/account/PushToggle.tsx) registers this file and subscribes.

const ICON = "/push-icon.png";

// The booking app sends "/" or "./" (its own front page, where a rider sees their bookings).
// Here that is the Account page. A link to another site is never opened from a notification.
function target(url) {
  const raw = typeof url === "string" ? url.trim() : "";
  if (!raw || raw === "/" || raw === "./") return new URL("/account", self.location.origin).href;
  try {
    const u = new URL(raw, self.location.origin);
    return u.origin === self.location.origin ? u.href : new URL("/account", self.location.origin).href;
  } catch {
    return new URL("/account", self.location.origin).href;
  }
}

// A push must always show something: a push that shows no notification gets the site's
// permission taken away by the browser. A payload that cannot be read still shows the name.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* keep the fallback */ }
  const title = String(d.title || "MicroMobility").slice(0, 120);
  e.waitUntil(self.registration.showNotification(title, {
    body: String(d.body || "").slice(0, 300),
    icon: ICON,
    badge: ICON,
    // The same tag replaces an earlier notification about the same booking instead of stacking.
    tag: d.tag || "mm-general",
    renotify: true,
    data: { url: target(d.url) },
    dir: d.dir || "auto",
    lang: d.lang || "",
  }));
});

// A tab in the middle of something typed or timed (a payment and its hold, the checkout, a booking's steps, a sell form,
// a sign-up, a form page) is never steered away by a notification: what was typed there would be lost. A kind's second
// date on one day has the address /experiences/<kind>/<day>-2, its third -3 (lib/xp/session.ts xpDateSlugs).
const BUSY = /^\/(?:[a-z]{2}\/)?(?:pay\/|store\/(?:checkout|cart|gift-card)|marketplace\/(?:sell|\d+\/edit)|experiences\/(?:learn|[^/]+\/\d{4}-\d{2}-\d{2}(?:-\d{1,2})?\/book)|signup|workshop|custom-bike|community|petromin|lockers|saturday|farmhouse|login|testimonials\/write)/;
const busy = (u) => { try { return BUSY.test(new URL(u).pathname); } catch { return true; } };

// Tapping it brings forward a tab already on the notification's page; else a tab of this site on a plain page, moved to
// that page; else it opens one.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || target("");
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (wins) => {
    const own = wins.filter((w) => { try { return new URL(w.url).origin === self.location.origin && "focus" in w; } catch { return false; } });
    const there = own.find((w) => w.url === url);
    if (there) return there.focus();
    for (const w of own) {
      if (busy(w.url) || !("navigate" in w)) continue;
      try { await w.navigate(url); } catch { continue; /* an uncontrolled tab cannot be steered */ }
      return w.focus();
    }
    return self.clients.openWindow(url);
  }));
});

// The push service can replace a subscription. Subscribe again with the same key and tell the
// site, which links it to the signed-in account (the account cookie goes with this request).
// Signed out, the site refuses it, and the next time the switch is seen it offers to turn on.
self.addEventListener("pushsubscriptionchange", (e) => {
  const key = e.oldSubscription && e.oldSubscription.options && e.oldSubscription.options.applicationServerKey;
  if (!key) return;
  e.waitUntil(self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).then((sub) => {
    const j = sub.toJSON();
    return fetch("/api/account/push", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "subscribe", endpoint: j.endpoint, keys: j.keys, old: e.oldSubscription.endpoint }),
    });
  }).catch(() => { /* the next visit to the Account page puts it right */ }));
});
