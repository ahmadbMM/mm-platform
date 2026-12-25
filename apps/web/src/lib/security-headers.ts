// The site's security headers. The pages load nothing from elsewhere but the Google Maps embed,
// the database (the forms and the account page call it from the browser), the booking app (the sign-in both sites share:
// components/account/keep-turn.ts), photos (the site's own,
// staff uploads through /media, and https images staff paste), Cloudflare Web Analytics (named in
// the Privacy Notice), Cloudflare Turnstile (the sign-in check, once its keys are set) and, on the
// live ride map (/live), MapLibre GL from jsDelivr with OpenStreetMap's tiles - MapLibre runs its
// tile work in a Worker it makes from a blob, hence worker-src. Of jsDelivr only MapLibre's two
// pinned files are allowed, never the whole host (it serves any npm package or GitHub file): the
// version is components/live/LiveMap.tsx's, and a test fails when the two differ. Next writes its own
// small inline scripts, hence 'unsafe-inline' for scripts: a page kept at the edge cannot carry a nonce, so the
// front Worker gives each answer its own as it leaves, with the stricter policy made from this one
// (lib/csp-nonce.ts). No site may frame a page but the staff page, whose Website section
// shows the preview inside an iPhone-sized frame (rentals _webPhonePreview); there is no
// X-Frame-Options, as it cannot name another host and would refuse that frame in some browsers.
// next.config.ts sends these with every page and API answer but at the forms' addresses (/petromin,
// /community/registration, /saturday, /lockers and /farmhouse: proxy.ts FORM_ADDRESSES), where
// the proxy (proxy.ts) puts these on the page itself.
const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://qpffkzmsfyilicwcsszz.supabase.co";
const MAPLIBRE = "https://cdn.jsdelivr.net/npm/maplibre-gl@5.12.0/dist/maplibre-gl";
// Online payments (2026-11-10): Moyasar's payment form, its two pinned files only (src/lib/pay/config.ts names
// the same version; a test checks they agree), which posts the card straight to Moyasar's API, reports its own
// errors to AppSignal, and loads Apple's Apple Pay script on Apple devices. 3-D Secure is a full-page visit to
// the bank, so no frame is needed. payment=(self): Apple Pay on the site's own pages. Apple's script draws the
// Apple Pay button's words in its own font, from the same host (2026-11-14: refused until then).
const MOYASAR = "https://cdn.jsdelivr.net/npm/moyasar-payment-form@2.3.1/dist/moyasar";
export const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://challenges.cloudflare.com ${MAPLIBRE}.js ${MOYASAR}.umd.js https://applepay.cdn-apple.com`,
  `style-src 'self' 'unsafe-inline' ${MAPLIBRE}.css ${MOYASAR}.css`,
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://applepay.cdn-apple.com",
  `connect-src 'self' ${SUPABASE} https://experiences.micromobility.sa https://cloudflareinsights.com https://tile.openstreetmap.org https://api.moyasar.com https://appsignal-endpoint.net https://applepay.cdn-apple.com`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-src https://www.google.com https://challenges.cloudflare.com",
  "frame-ancestors 'self' https://staff.micromobility.sa",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
  // What a browser refuses is told to api/csp-report (lib/csp-report.ts): report-to, by the name Reporting-Endpoints gives
  // it below, where the browser knows it, report-uri elsewhere.
  "report-uri /api/csp-report",
  "report-to csp",
].join("; ");
export const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "Reporting-Endpoints", value: 'csp="/api/csp-report"' },
  // No includeSubDomains: company email and its webmail live on the old host (DEPLOY.md), and
  // this must not decide how those addresses are reached.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // geolocation for the site itself: the ticket's Need help? pop-up adds the rider's location to the WhatsApp message
  // when they allow it (components/booking/TicketHelp.tsx), as the booking app's _headers allow (bug hunt 2026-11-18).
  // The camera for the site itself too (2026-12-13): a Saturday ride's self check-in scans the poster's code and sends
  // the rider's position with it (components/booking/TicketSelfCheckIn.tsx), as the booking app's own does.
  // A page of another site that opened this one, or that this one opened, holds no handle on it. Nothing here needs one:
  // the staff page's preview is a frame, or a tab opened with noopener; WhatsApp, Maps and wallet links only open.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // unload off for every script, a third party's and a frame's included: in a browser that still runs those listeners
  // (Chrome has stopped by itself) one is enough for the page not to be kept whole for Back and Forward
  // (lib/page-cache.ts BROWSER_CACHE). The site's own use pagehide.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), payment=(self), usb=(), geolocation=(self), unload=()" },
];
// The API's data answers are for this site's own pages: no other address may load one as a picture or a script. Left at the
// browser's default: the pictures (testimonials' and the Club's report's photos; /media is no API address), the
// wallet passes, the public calendar and ride feeds (xp/), and the editor's schema, which the staff page reads.
export const API_DATA = "/api/((?!testimonials/photo/|account/hub-photo$|wallet-pass$|petromin-pass$|xp/|site-schema$).*)";
export const API_HEADERS = [{ key: "Cross-Origin-Resource-Policy", value: "same-origin" }];
