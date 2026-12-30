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
const MARK = "32964555f2";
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
  if (!ON) await self.registration.unregister();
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
