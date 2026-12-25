// The vendor portal's service worker: the portal's own page kept for a load without a connection, as the volunteer
// portal's is (apps/volunteers/static/sw.js), with no notifications. scripts/build.mjs writes CACHE (named by the
// content of what it keeps, so every release starts a cache of its own) and SHELL (the page, its script and styles,
// the marks and the fonts) into the copy in dist/.
//
// - A page load goes to the network first. Without one, the kept page answers for "/" and the portal says so itself
//   (src/client/main.ts: the trouble card with Retry); anything else gets a short offline page.
// - The page is kept under "/" ONLY. Cloudflare answers /index.html with a redirect to "/", and a response with
//   redirect history cannot answer a page load: a redirected answer is never stored, and "/" is stored as a fresh one.
// - The script, the styles, the fonts and the pictures come from the network first too (their names do not change
//   with a release), and from the cache only without one. The API and the calendar files (/cal/) are never touched.
const CACHE = "mmx-dev";
const SHELL = ["/"];

const sameSite = (u) => u.origin === self.location.origin;
const keepable = (p) => /^\/(fonts|site)\//.test(p) || /^\/(app\.js|app\.css|favicon\.png)$/.test(p);

/** A response that may answer a page load: never one with redirect history. */
async function clean(res) {
  if (!res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await Promise.all(SHELL.map(async (p) => {
      try {
        const res = await fetch(new Request(p, { cache: "reload" }));
        if (res.ok && !res.redirected) await c.put(p, res);
        else if (res.ok) await c.put(p, await clean(res));
      } catch { /* the next visit fills it */ }
    }));
  }).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mmx-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const OFFLINE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
  + '<title>MicroMobility Vendors</title></head><body><main><h1>You are offline</h1><p>Connect to the internet, then open the portal again.</p>'
  + '<h1 lang="ar" dir="rtl">أنت غير متصل بالإنترنت</h1><p lang="ar" dir="rtl">اتصل بالإنترنت، ثم افتح البوابة من جديد.</p>'
  + '<h1 lang="ms">Anda di luar talian</h1><p lang="ms">Sambung ke internet, kemudian buka portal semula.</p></main></body></html>';

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (!sameSite(url) || url.pathname === "/api" || url.pathname.startsWith("/api/") || url.pathname.startsWith("/cal/")) return;
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        // the page, kept fresh from the root only (never /index.html, never a redirect)
        if (url.pathname === "/" && res.ok && !res.redirected) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put("/", copy)).catch(() => undefined));
        }
        return await clean(res);
      } catch {
        const shell = url.pathname === "/" ? await caches.match("/", { cacheName: CACHE }) : null;
        return shell ? clean(shell) : new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
      }
    })());
    return;
  }
  if (!keepable(url.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.ok && !res.redirected) e.waitUntil(cache.put(url.pathname, res.clone()).catch(() => undefined));
      return res;
    } catch (err) {
      const hit = await cache.match(url.pathname);
      if (hit) return hit;
      throw err;
    }
  })());
});
