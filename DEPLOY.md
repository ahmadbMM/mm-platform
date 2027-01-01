# Putting the site on micromobility.sa

The main website takes the root of the domain. Nothing about email, and nothing about the
Petromin registration page, changes.

## How it is wired

- `apps/web` builds with OpenNext into a Cloudflare Worker (`micromobility-web`).
- `apps/web/wrangler.jsonc` binds that Worker to two **routes**: `micromobility.sa/*` and
  `www.micromobility.sa/*`. Routes, not custom domains, on purpose:
  - The DNS records stay exactly as they are. The root and `www` are already proxied A records
    (orange cloud) pointing at the old host; a Worker route answers before that host is asked.
  - `www.micromobility.sa` is not a second copy of the site: the Worker moves every address on it
    to the same path and query on `micromobility.sa` (301; 308 for a POST), before anything else
    (`apps/web/edge/front.js`, `src/lib/canonical-host.ts`).
  - Two Workers since 2026-11-10 (the first visit after a quiet spell took up to 2.5 s, most of it the 23 MB site
    starting on a cold machine even to send a kept page): `micromobility-web`, the front (`apps/web/edge.js`,
    `wrangler.edge.jsonc`, about 11 KB), holds the routes, moves `www`, and answers from the edge's page copies
    (`src/lib/page-cache.ts`); `micromobility-web-site`, the site as OpenNext builds it (`apps/web/site.js`,
    `wrangler.jsonc` env `production`), has no address of its own and is asked through the front's `SITE` service
    binding. CI deploys the site, then the front. The site's logs (page errors, failures) are under
    `micromobility-web-site` in Workers Logs.
  - The site's Worker runs beside its database, not beside the visitor (2026-12-25): `placement` in `wrangler.jsonc`
    names Supabase's region, `aws:eu-central-1` (Frankfurt), for `production` and `staging`, so a page or an API route that
    asks the database several times crosses that distance once. The front has no placement: it stays beside the visitor.
    To check after a deploy: `curl -sD- -o /dev/null https://micromobility.sa/api/health | grep -i cf-placement` should say
    `remote-FRA` (or `local-FRA` for a visitor already there), and the first byte of `/account` or `/bookings`, signed in,
    comes sooner (`curl -s -o /dev/null -w '%{time_starttransfer}\n' -H 'Cookie: ...' https://micromobility.sa/account`).
    To undo, delete the two `placement` lines and deploy. A database moved to another region: change them with it. The
    rate limits (below) are then counted in Frankfurt instead of in each visitor's own data centre, still one count for
    each connection.
  - The two registration forms (`forms/petromin` at `/petromin`, `forms/community` at
    `/community/registration`) are served by this Worker too, outside Coming Soon. Until their
    old Workers' routes are removed (below), those more specific routes still win and the old
    Workers keep answering there.
  - The Defe booking page (`forms/defe`, at `/defe`; the owner, 2026-10-17) was served the same way until the user
    turned it off on 2026-11-09; `/defe` now opens the Saturday ride's page (`proxy.ts` defeTarget). Its source is in
    the git history; its database side (rentals `20261017120000_partner_places.sql`) is still in place.
  - A Worker route runs before the old forward to the Salla store, so the forward stops
    applying the moment this Worker is deployed. Delete the forward afterwards to keep the
    zone tidy (Rules > Redirect Rules in the dashboard, or on the old host if it lives there).

## Do not touch

MX, the two DKIM CNAMEs, `_dmarc`, `_domainkey`, SPF and the Google verification TXT records,
and the `mail`, `autoconfig`, `autodiscover`, `ftp` and `ssh` A records. Company email lives
on the old host; the website moving does not change that.

## Before the first production deploy

1. The site talks to a clone of the rentals database in a new Supabase account (decided
   2026-09-18). See `CLONE.md`. Set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` for it, locally in `apps/web/.env.local` and in GitHub as
   repository **variables** of the same names.
2. The shop is a hosted Salla store, so it cannot be served from inside a path. The path
   forwards instead: `/store`, `/en/store` and `/ar/store` open it (`apps/web/next.config.ts`).
3. Add the repository **secrets** CI needs: `CLOUDFLARE_API_TOKEN` (Account > Workers Scripts:
   Edit; Zone > Workers Routes: Edit for micromobility.sa) and `CLOUDFLARE_ACCOUNT_ID`.

## Preview without touching the domain

```bash
pnpm install
pnpm --filter web preview          # builds and serves the Worker locally on :8787
```


## Deploys

A push to `main` runs the checks (lint, types, unit tests, then the forms and the site's pages in a
browser, and beside them the signed-in pages in seven runners at once: `pages` in `.github/workflows/ci.yml`, the
`playwright.<group>.config.ts` of `e2e/site`) and, once all of them passed, in a job of its own (`deploy`), only when the repository variable `MM_PRODUCTION` is `on` and the Cloudflare secrets
exist, deploys the one Worker there is: `micromobility-web`, which answers the whole domain (the two
routes in `apps/web/wrangler.jsonc`). There is no preview deploy. The automatic
`micromobility-web-preview` Worker was removed on 2026-09-20 at the owner's request, so a push puts
nothing into the Cloudflare account unasked. To look at a build first, run it locally
(`pnpm --filter web preview`, above) or deploy the default target by hand from `apps/web`
(`npx wrangler deploy`): a copy on a `workers.dev` address, with no claim on the domain.

## Production, and rolling back

The routes claim the root and `www` since 2026-09-24 (before that, `production` listed only the tag
pages' `/b/*`). `MM_PRODUCTION` (Settings > Secrets and variables > Actions > Variables) is the
switch: set to anything but `on`, a push still runs every check and deploys nothing. To deploy by
hand, from `apps/web`: `npx wrangler deploy --env production`, then `npx wrangler deploy -c wrangler.edge.jsonc --env
production`.

After a deploy, check in this order: `https://micromobility.sa/` (the site), `/api/health`,
`https://micromobility.sa/petromin` (the registration form), `/saturday` (the Saturday ride's page), and send a test email to an address on
the domain (CI does the first four, "The live site answers"). Roll back by deleting the two routes in
Workers & Pages > micromobility-web > Settings > Domains & Routes; the old forward takes over again at
once.

## Sign-in protection

The account sign-in (`/api/account`) allows each connection 10 tries a minute, with Cloudflare's
rate limiter (`LOGIN_LIMIT` in `apps/web/wrangler.jsonc`; nothing to set up). The page-error reports
(`/api/log-error`), the page speed reports (`/api/vitals`) and the signed-in pop-ups' checks (`/api/account/pending-waiver`,
`/api/account/pending-share`, `/api/account/pending-rating`) allow each connection 30 of each a
minute the same way (`API_LIMIT`).
On top of that the sign-in can ask for a Cloudflare Turnstile check, which is off until both of its
keys exist:

1. Cloudflare dashboard (the account that holds micromobility.sa) > Turnstile > Add widget:
   hostname `micromobility.sa` (and `www.micromobility.sa`), mode Managed.
2. GitHub > mm-platform > Settings > Secrets and variables > Actions > **Variables**: add
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = the widget's site key. Push anything (or re-run the last
   run) so the form is built with it.
3. Only then, the secret key as a Worker secret:
   `cd apps/web && npx wrangler secret put TURNSTILE_SECRET_KEY --env production`.
   The order matters: with the secret set but no site key in the page, every sign-in is refused.

A check counts only on the address it was solved on and for the form it is on (the widget's action, `signin` or
`signup`), and Cloudflare is asked a second time when it does not answer. Why one was refused is a `turnstile` line in
Workers Logs (`micromobility-web-site`): "solved on x, not micromobility.sa" means the widget is another site's.
Cloudflare's own test keys answer for example.com, so they are refused too.

To turn it off again, delete the secret first, then the variable.

### Each visitor counted on their own by the database (10 minutes, once; not done yet)

The database limits sign-in tries per visitor as well as per account. The site's calls come from its Worker, so the Workers
share a key with the database: with it, the Worker names the visitor's address and the database counts that one
(`forVisitor` in `apps/web/src/lib/account.ts`, `_client_ip()`). In this order, because the Worker allows a connection more
tries as soon as it has the secret:

1. A key: `openssl rand -hex 32`. Keep it out of every file.
2. Supabase > production > SQL editor:
   `insert into public.site_keys (name, sha256) values ('web', encode(sha256(convert_to('<the key>', 'UTF8')), 'hex')) on conflict (name) do update set sha256 = excluded.sha256;`
3. The same key as a secret of the three Workers:
   `cd apps/web && npx wrangler secret put MM_SITE_KEY --env production`, then `npx wrangler secret put MM_SITE_KEY` in
   `apps/vendors` and in `apps/volunteers`.
4. Check, after a wrong password typed on the site: `select identifier, fails from login_throttle where identifier like 'loginip:%' order by updated_at desc limit 3;`
   names your own address.

Off again: delete the secrets first, then the row.

### The session cookies

A browser holds a rider's session as `__Host-mm_acct` (and `__Host-mm_acct_next`, `__Secure-mm_pwd`,
`__Secure-mm_ho_go`): with these names it takes them from micromobility.sa alone, over HTTPS, so no other host under
the domain can put a rider into someone else's account. The site's own code knows them without the prefix; the front
Worker changes the names on the way in and out (`apps/web/src/lib/cookie-names.ts`) and drops a plain one. The portals'
are `__Host-mm_volunteer` and `__Host-mm_vendor` (`src/worker/session.ts`).

The names changed on 2026-12-25. Until 2027-02-01 a plain one is still read, so nobody is signed out by the change; from
then on it is not, and what is left of the change (`OLD_NAMES_UNTIL`, `OLD_COOKIE_UNTIL`) can be taken out. A front or a
portal from before the change, put back, signs people out once.

## Notifications

Web Push to riders, off until its public key is set. The website only subscribes: the Account
page's Notifications switch (`components/account/PushToggle.tsx`, service worker `public/sw.js`)
stores this browser in the booking app's `push_subscriptions` through `/api/account/push`. The
sends come from the booking app's `/api/push-send`, signed with the same VAPID pair, so one key
pair serves both sites and the website keeps no private key.

1. The booking app's Cloudflare Pages project must hold the pair first (its `VAPID_PUBLIC_KEY`,
   `VAPID_PRIVATE_KEY`, `SUPABASE_SERVICE_KEY`).
2. GitHub > mm-platform > Settings > Secrets and variables > Actions > **Variables**: add
   `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = the same public key (base64url, 87 characters). Push anything
   (or re-run the last run) so the site is built with it.

To turn it off, delete the variable and rebuild: the switch disappears (existing subscriptions
stay until the booking app's key changes).

## Content Security Policy

`apps/web/next.config.ts` sends it with every page. Scripts and styles from elsewhere are named one
by one: Cloudflare's analytics beacon and Turnstile, and on the live ride map (`/live`) MapLibre's two
files at the pinned version `components/live/LiveMap.tsx` loads (a unit test fails when the two
differ, so a new MapLibre version changes both). The registration forms are pages
of the site and have its policy; none of them loads a script from elsewhere (the Petromin page, `forms/petromin`, where
Dukan's employees and Petromin's guests register too since 2026-11-13, talks to the database with plain POSTs).

Both MapLibre files are asked for with their sha384 (`MAPLIBRE_SRI`, beside the version in `LiveMap.tsx`): the
browser refuses a copy changed on jsDelivr, and the page says the map could not be loaded. A new version needs its
own two, taken from its npm package, not from the CDN they check (the same unit test pins them):

```
npm pack maplibre-gl@5.12.0
for f in css js; do tar -xzOf maplibre-gl-5.12.0.tgz package/dist/maplibre-gl.$f | openssl dgst -sha384 -binary | openssl base64 -A; echo; done
```

They stay out of `script-src`: a hash in it switches `'unsafe-inline'` off, which the site needs (below).

What a browser refuses is reported to `/api/csp-report` and is a `csp-report` line in Workers Logs
(`micromobility-web-site`; the portals' own in theirs): the page, the directive, what was refused, and `mode`: `enforce`
when it was refused, `report` when the strict policy below would have.

**The strict policy.** The site's own policy keeps `'unsafe-inline'` for scripts, as Next writes small inline scripts into
every page and a page kept at the edge (`src/lib/page-cache.ts`) cannot carry a nonce, which must be new on every answer.
So the front Worker adds the nonce as each page leaves (`apps/web/src/lib/csp-nonce.ts`), with the policy that asks for
it: a script then runs only with the nonce or when such a script loads it, and no `on...=` attribute runs. Until it is
switched on it only reports, and the site's own policy stays in force. To switch it on:

1. Read the `csp-report` lines with `"mode":"report"` for a week with rides in it. The same script of ours, on a page of
   ours, from many visitors is something to fix first; a line now and then from one visitor is mostly a browser extension.
2. Staging first: dashboard > Workers & Pages > `micromobility-web-staging` (the front) > Settings > Variables and
   Secrets > Add: Text, `STRICT_CSP` = `enforce`, Deploy. It stays through CI's deploys, as `PAGE_CACHE` does. Open Home,
   sign in, book, and open the live map. In the page's source every `<script>` has the nonce, Cloudflare's own beacon
   (the last one) too.
3. The same on `micromobility-web`. `curl -sD - -o /dev/null https://micromobility.sa/ | grep -i ^content-security-policy`
   then shows `'nonce-...' 'strict-dynamic'`, another nonce each time. Look at Web Analytics the next day.

Off again at once: delete the variable (it only reports again), or `STRICT_CSP` = `off` (no nonce and no strict policy at
all). `e2e/site/tests/strict-csp.spec.ts` opens the pages under it in CI, on or off.

A stubbed group of browser tests runs with the strict policy in force, through a small front that adds it as the live one does
(`e2e/site/strict-front.mjs`): `STRICT_CSP=enforce npx playwright test -c playwright.booking.config.ts` in `e2e/site`.

## Encrypted connections

Every page tells the browser to use only encrypted connections for micromobility.sa, for a year
(`src/lib/security-headers.ts`). `HSTS_ALL`, a variable of the front Worker as `STRICT_CSP` is, says it for the addresses below too
(`src/lib/hsts.ts`): `subdomains` for a year, `preload` for two with the word the browsers' own list asks for. Unset, which is
how it stands, nothing is said for them. A browser that heard it keeps it for the whole time, so it is set only with the
owner's word.

## Monitoring

- **Workers Logs** are on (`observability` in `apps/web/wrangler.jsonc`): dashboard > Workers & Pages >
  micromobility-web-site > Logs. A page that fails in a visitor's browser is reported there too, as a
  `page-error` line (`/api/log-error`), with the digest Next shows.
- **How fast the pages are for riders** (2026-12-25): built and off (`SHARE` is 0 in `components/site/Vitals.tsx`).
  *Turning it on*: first the Privacy Notice's "From your device" line says it in every language (the booking app owns that
  text and the owner approves it), for example: "and, on some visits, how quickly a page loaded and answered a tap, with
  the page, the language, the type of phone and the country, kept for 7 days with nothing that says who you are". Then
  set `SHARE` to 0.25 and deploy.
  Once on, one page load in four is measured in the visitor's own browser and reported once, as the page is left, to `/api/vitals`. It writes one `web-vitals`
  line a page view to the logs of `micromobility-web-site`: no cookie, no account, no query, and the page's folder name in
  place of its address (`src/lib/vitals.ts`).
  - *Look* once a month, and before and after a change meant to make a page faster: dashboard > Workers & Pages >
    Observability > Query Builder; filter `kind` equals `web-vitals`; visualizations P75 of `lcp`, `inp` and `cls`, and Count;
    group by `route`; last 7 days. Save Query keeps it. The logs are kept 7 days, so note the numbers.
  - *Good*, at P75: `lcp` 2500 or less and `inp` 200 or less (milliseconds), `cls` 0.1 or less. A page with fewer than about
    100 views says little.
  - *Whose phones*: group by `os` (ios, android), `mem` (memory in GB; Chrome only), `country` or `lang`.
  - *What to fix* is in the page's own lines. `lcp_el` is the element drawn last; its time is `lcp_ttfb` (the server) +
    `lcp_wait` (before its file was asked for) + `lcp_load` + `lcp_draw`. `inp_el` was slow to answer a tap: `inp_wait` +
    `inp_run` + `inp_draw`, and `inp_script` ran longest. `cls_el` jumped. `bfcache` is why Back had to draw the page again.
  - Chrome gives every page of a visit its own line (`nav` is `soft-navigation` for a move inside the site). An iPhone gives
    one line, for the page the visit opened on: a slow tap in it may belong to a later page (`inp_el` tells), and it has no `cls`.
- **Web Analytics** (named in the Privacy Notice): dashboard > Analytics & Logs > Web Analytics >
  Add a site > micromobility.sa. Either choose the automatic setup (Cloudflare adds the beacon;
  nothing else to do), or copy the site token into the repository **variable**
  `NEXT_PUBLIC_CF_BEACON_TOKEN` and push, and the site adds it itself. Not both.
- **Server errors**: what a page, an API route or the proxy throws is a `server-error` line in those same logs
  (`apps/web/src/lib/server-error.ts`): the route, the error, the digest and the deploy. The portals write theirs in
  their own (micromobility-vendors, micromobility-volunteers), and a `db-error` line for a call the database failed or
  never answered. A Worker tells its errors in Discord as well once it has the booking app's webhook as a secret:
  `npx wrangler secret put DISCORD_WEBHOOK --env production` in `apps/web`, and the same without `--env` in
  `apps/vendors` and in `apps/volunteers`. Each error once in ten minutes, three a minute at most.
- **Uptime**: point a monitor (UptimeRobot's free plan, 5-minute checks, alerts by email or app)
  at `https://micromobility.sa/api/health` (200 when the site can read the database, 503 when it
  cannot), and at `/petromin` on ride nights.
- **CI** checks the site's pages in a browser before every deploy (`e2e/site`), and the live
  addresses after it ("The live site answers").

## Telling Bing what is new

Once an hour the front can tell Bing and the other IndexNow engines (indexnow.org) which of the sitemap's addresses are new
or changed (`apps/web/src/lib/indexnow.ts`, run by `apps/web/edge.js`). It is off until the store that holds the last list
exists. To switch it on, signed in to the Cloudflare account, from `apps/web`:

1. `npx wrangler kv namespace create INDEXNOW`, and copy the id it prints.
2. In `wrangler.edge.jsonc`, under `production`, take the comment marks off the `kv_namespaces` list and the `triggers` line and
   put the id in (one list for both stores, this one and `PAGES_KV` below: leave out the entry of one not made yet). Push. (Keep the id in: a binding without one makes CI's deploy try to create the store itself, which its
   token may not do.)
3. `https://micromobility.sa/73560a922748a3684105c137ce6d27fc.txt` answers with that same word: the proof that the site is
   ours. It is meant to be public.

The first run only keeps the list; later ones send what differs and log `indexnow: <n> addresses sent` (Workers & Pages >
micromobility-web > Logs). A run the engines refuse shows as failed under Settings > Trigger Events > View events, and its
addresses go again the next hour. Bing Webmaster Tools says what arrived. Off again: write `"crons": []` (a `triggers` line
taken out leaves the hourly run in place), take the `INDEXNOW` entry out of `kv_namespaces`, and push.

## Google Maps and Things to do

- **Profiles.** One Google Business Profile for each place (the Sharafeyah store, the Corniche Circuit rental point): its name
  in Arabic and English, bicycle rental / bicycle shop as its category, the site's hours, and
  `https://micromobility.sa/experiences` as its booking link. Its Share link goes in the staff page, Website > Whole site >
  Contact and hours; the site then names it in the company's structured data on Home. Empty, nothing changes.
- **Book links from Google.** Google's operator booking module takes bike rentals ("Equipment rental services: Bike") and
  "Outdoor activity organizers" (checked 2026-12-25: developers.google.com/actions-center/verticals/things-to-do/guides/partner-integration/obm-eligibility),
  so the public rides qualify; members' and tag holders' do not, as a price must be open to everyone. Google asks an
  operator of our size to send its products through one of its connectivity partners. What to give that partner:
  `https://micromobility.sa/api/xp/feed` (`?lang=ar` for Arabic), every ride anyone can book now with its price, VAT
  included, and its own address (`apps/web/src/lib/xp/kind-feed.ts`).

## Page copies shared between data centres

A page that cannot differ between visitors is answered from a copy (`apps/web/src/lib/page-cache.ts`), kept in the
Cloudflare data centre that drew it. A second store shares those copies between data centres, so the first visitor in a
quiet city, or of a language few read, gets the page at once too, where they waited for it to be drawn. It is built and
**off** until its store exists. To switch it on (once):

1. Cloudflare dashboard (the account that holds micromobility.sa) > Storage & Databases > KV > **Create**: name
   `micromobility-web-pages`. For staging, a second one: `micromobility-web-staging-pages`. (By hand instead:
   `npx wrangler kv namespace create micromobility-web-pages`.)
2. In `apps/web/wrangler.edge.jsonc`, take the `//` off the `kv_namespaces` list under `production` (and the line under
   `staging`), put the namespace's id in it, and push (one list for both stores, this one and `INDEXNOW` above: leave out
   the entry of one not made yet). The id is no secret. A binding added in the dashboard instead is dropped by the
   next deploy. If the deploy is refused for want of permission, add Account > Workers KV Storage: Edit to the
   `CLOUDFLARE_API_TOKEN`.

To see it work: the namespace's page in the dashboard lists the copies as pages are opened. The page is drawn at the same
time as the copy is asked for and the first to come answers, so an answer says `x-mm-page-cache: shared` when the copy won,
as it does while the site is starting: open a page in one place, wait ten minutes and open it in another (a VPN will do),
`curl -s -o /dev/null -D - -H 'accept: text/html' 'https://micromobility.sa/club?lang=ja'`. The Workers Paid plan includes
10 million reads and 1 million writes a month; each page drawn afresh for everyone is one write. To switch it off, take the
line out again and push; `PAGE_CACHE` = `off` (page-cache.ts) stops every copy at once, these too.

## Early Hints

Cloudflare can send a page's stylesheets and font to the browser while the page is still being drawn (an early "103"
answer), so a page that takes a second to draw shows as soon as it arrives. The site already names them in each page's
`Link` header; the switch is Cloudflare's: dashboard > micromobility.sa > **Speed** > Settings > Content Optimization >
**Early Hints** > On. Off again the same way.

Cloudflare keeps that header by the page's address alone and hands it to the next visitor, whoever they are and whatever
their language. So the front (`apps/web/edge/front.js`, `src/lib/early-links.ts`) lets only the site's own files leave in
it - never a rider's photo, which Next names there on My Account - and an Arabic page names its letters in the page itself.
Keep that rule if the header is ever written elsewhere. To see it work: Chrome DevTools > Network ("Disable cache" not
ticked), open a page twice; the stylesheets' Initiator says `early-hints`.

## With no connection

A phone that has opened the site once shows the site's own page when a page cannot be fetched, not the browser's error
(2026-12-30). On My Bookings it is the rider's tickets as that page last read them, each marked "Saved copy" with the time, the
code changing every 30 seconds as on the live ticket. On My Account it is a Community member's card as that page last drew it
(2027-01-01), whose code never changes; everywhere else it says "No connection" with Try again. My Bookings also
falls back to a saved ticket after four seconds without an answer, and in place of a server's error. A tap on the header's
ticket or the menu's Bookings waits four seconds for the site's own link, then opens the page as an address is (four more).

- `apps/web/public/sw.js` is the browser's helper (a service worker). Every page is asked of the network first and is never
  kept. It stores the files of its own page (`public/offline/`, the QR library, the logo, the letters) and nothing of anyone's.
- `apps/web/src/lib/offline.ts` starts it once a page is at rest, on the live address and staging only, and keeps the tickets
  in the browser's localStorage (`mm_tk_kept`): the name, day, place, number, code and riders of each ticket ahead, no price.
  They go with every sign-in and sign-out, and each the morning after its day. The member card is kept beside them
  (`mm_mc_kept`: what the card prints and its code) and goes with every sign-in and sign-out too,
  and once My Account is read for an account with no card.
- After a change in `public/offline/` run `node scripts/offline-mark.mjs` in `apps/web` (a test fails until it is): it writes
  the files' sum into `sw.js`, which is how a phone learns there are new ones.
- **To take it off every phone:** `ON = false` in `public/sw.js` and `OFFLINE = false` in `src/lib/offline.ts`, and deploy. Each
  phone removes the helper, its files and the saved tickets with the next pages it opens. Do not delete `sw.js` instead: a
  missing file leaves the old helper where it is.
- To try it on a developer's machine: `localStorage.mm_offline_try = "1"` on localhost, then stop the server.
- An iPhone empties a site's storage after seven days without a visit in Safari: the ticket is then saved again the next time
  My Bookings is opened.

## Toolchain notes

- The site's calls to the database are typed by function name and arguments (`apps/web/src/lib/rpc-names.ts`,
  written from the booking app's migrations). When the site starts to call a new function, or one with new
  arguments: `node scripts/rpc-names.mjs <the folder with that migration>`, and commit the file. CI writes it anew
  from the booking app's main before the typecheck and the build, so an argument renamed there fails the run; what
  only the committed file knows stays, and the run's log names it, until its migration is on that main.
- Versions are pinned. Next 16 runs `src/proxy.ts` on the Node runtime; the Cloudflare adapter
  supports that from 1.20.3, marked experimental. If that ever bites, the fallback is Next 15
  with an edge `middleware.ts`.
- ESLint stays on 9.x: the React plugin inside `eslint-config-next` does not load on ESLint 10.
- The site's Worker bundle is about 5.8 MB compressed as wrangler measures it (`wrangler deploy --dry-run`,
  2026-11-10; 3.3 MB on 2026-09-27, 2.2 MB when the site was a few pages); the front's is 3.7 KB. Cloudflare's paid
  Workers plan allows 10 MB.
- pnpm 11 only runs the build scripts listed under `allowBuilds` in `pnpm-workspace.yaml`.

## Limits

**CPU.** The Workers Free plan allows 10 ms of CPU per request. Each Worker instance tolerates an
occasional request over that; one that runs over it consistently is stopped, and the visitor gets
Cloudflare's "Error 1102: Worker exceeded resource limits" (a 503). Rendering any page of this site
costs more than 10 ms. Measured on staging with `wrangler tail` on 2026-10-05: a page render took
15-70 ms of CPU (median about 30 ms), a freshly started Worker instance 0.5-0.7 s for its first
page, and 27 of 114 page requests were stopped at 10 ms (`"outcome": "exceededCpu"`). Production
runs the same code, so it will do the same once Coming Soon is off. No change to the pages brings a
Next.js render under 10 ms. The fix is the **Workers Paid plan** (US$5 a month at the time of
writing; 30 s of CPU per request by default), on the Cloudflare account that holds the Workers. Until
then the site keeps answering 1102 to some visitors.

What the code does to keep the CPU down:
- Links never prefetch for being in view (`src/i18n/navigation.ts`). Each such prefetch was a page the Worker
  rendered: a desktop visit to Home was 17 Worker requests, 13 of them prefetches; then it was 3 (the page and the
  two account checks), and a click on a link rendered only the page it opened. Since 2026-12-25 a link fetches its page
  when a visitor goes to it (the mouse resting there, the keyboard; for a plain link a press too), and only a page the edge answers for
  that visitor (`src/lib/ahead.ts`: the site's own links through Next's router, plain ones through the speculation rules
  the layout writes; Chrome shows them under Application > Speculative loads).
- A page that cannot differ between visitors is answered from the edge's copy for a minute
  (`src/lib/page-cache.ts`), a move inside the site as well as a page opened anew, and what the pages read from the
  database is kept for a minute per Worker instance (`src/lib/memo.ts`).
- Formatters and the like are made once, not on every request (`riyadhClock`, next-intl's time zone).

**What a visitor saw, and what hides it (2026-12-30).** A Worker stopped over a limit answers a 503 with no body at all: a
blank page. Measured that day on production, 8 of 72 page loads in a browser were blank, and with two pages asked for at a time
40% of the answers were refused. The front Worker now asks the site's Worker again when it gets such an answer
(`src/lib/ask-again.ts`), and marks the page it then gives with `x-mm-asked: <times asked>`; the same measure afterwards was 170 answers,
none refused, half of them within 232 ms. That is a second try, not a cure: a page is still drawn twice when it happens, and one
refused each time is refused to the visitor. To see how often it does: `curl -sD- -o /dev/null https://micromobility.sa/club | grep -i x-mm-asked`,
and Metrics > Errors ("Exceeded CPU Limits", "Exceeded Memory") of `micromobility-web-site` in Cloudflare. The cure is the Workers Paid
plan above.

**Memory.** A Worker instance has 128 MB. The site's script is some 40 million characters, and V8 keeps a script at one byte a
character only while every character of it is in Latin-1: 2,400 Arabic letters inside regular expressions (the build escapes those in
strings itself) made it hold all of them at two, some 80 MB. `apps/web/scripts/plain-bundle.mjs` writes them as escapes after the
build and before the deploy (the CI step after `opennextjs-cloudflare build`); a build deployed by hand needs it run too:
`node apps/web/scripts/plain-bundle.mjs apps/web/.open-next`.

**Time.** Every read from the database or storage has its own timeout: 2.5 s for the site's content,
the catalogue, the rides and the staff check; 4 s for the account calls, GPX tracks and `/api/health`;
5 s for the Turnstile check; 8 s for the bike pages, photos and the wallet pass. A read that several requests share
(`src/lib/memo.ts`) is waited for 5 s at most by a request with nothing to show (it then takes the
edge's copy), and one still pending after 15 s is replaced. That read can be lost for good when the
request that started it is stopped (error 1102, or the visitor leaving), and before this every later
request in that Worker instance waited on it.

A rider's own page (My Account, Bookings; signed in, a date's page and its booking steps) does not wait for its slowest
read: what is not in within a second (`SOON_MS`) follows in the same answer, grey blocks in its place until then
(`src/lib/soon.ts`, which says why there is no `loading.tsx`). Once the Worker runs beside the database, time a signed-in
`/account` and `/bookings` and set `SOON_MS` above what most of them take. To see it, `curl -N` a page signed in: the header comes first.

To look again: `cd apps/web && npx wrangler tail micromobility-web-staging --format json` (or
`micromobility-web`) while opening pages; each request's line has `outcome` and `cpuTime`.

## Moving the two forms onto this Worker (once)

The forms used to be Workers of their own: `mm-partner-register` (routes
`micromobility.sa/petromin*`, `www.micromobility.sa/petromin*`) and `mm-community-register`
(routes `micromobility.sa/community/registration*`, `www.micromobility.sa/community/registration*`).
This Worker now serves the same pages at the same addresses, but a more specific route wins, so:

1. Merge the change that brought `forms/` in; CI tests the forms and deploys this Worker.
   Nothing changes for riders yet.
2. Cloudflare dashboard (the account that holds the micromobility.sa zone) > Workers & Pages >
   each of the two Workers > Settings > Domains & Routes: delete its two routes. Not on a
   Petromin ride night.
3. Open https://micromobility.sa/petromin and https://micromobility.sa/community/registration:
   the same forms, now answered by `micromobility-web`.

To go back, add the routes again (or `npx wrangler deploy` in the old repos). Once it has run a
week without trouble, the two old Workers can be deleted.


## The vendor portal (apps/vendors)

Restaurants and cafes sign in here to reserve the Saturdays our riders come for breakfast
(database: migration `20261003150000_fnb_partners.sql` in the rentals repo, whose `fnb_*` names are
`vendor_*` now). A small Worker of its own, `micromobility-vendors` (named `micromobility-partners` until 2026-10-03), not part of the website: plain
TypeScript, bundled by esbuild.

- Run it locally: `pnpm --filter vendors dev` (builds `dist/`, then `wrangler dev` on :8787,
  against the production database named in `apps/vendors/wrangler.jsonc`; use
  `--env staging` for staging's). Tests: `pnpm --filter vendors test` (unit) and
  `cd e2e/vendors && npm ci && npm run e2e` (a browser against a stub database).
- Deploys: CI deploys it only while the repository variable `MM_VENDORS` is `on` (main →
  production, staging branch → `micromobility-vendors-staging`). Production answers at
  **vendors.micromobility.sa** (a Workers custom domain in its `wrangler.jsonc`; Cloudflare made
  the DNS record), staging on its workers.dev address.
- The venue's session token stays on the server: the Worker keeps it in an HttpOnly cookie
  (`__Host-mm_vendor`) and forwards only the allowlisted `vendor_*` functions.
- Since rentals migration `20261004130000_vendor_portal_hardening.sql` (apply it BEFORE deploying the
  portal that reads its answers): every sign-in is its own session in the database (`vendor_sessions`,
  only the token's hash; 30 days, or 14 days unused), Sign out ends it there (`/api/logout` calls
  `vendor_logout`), a temporary password lasts 72 hours and must be changed before anything else, and
  logins are owner / manager / viewer.
- Optional gate (off until switched on): with the Worker secret `VENDOR_GATE_SECRET` set, sign-in
  sends it as the `x-vendor-gate` header, and once its sha256 is stored in `public.vendor_gate` the
  database accepts sign-in only through this Worker. Switch it on in this order:
  1. `openssl rand -hex 32` (keep it in the password manager);
  2. `cd apps/vendors && npx wrangler secret put VENDOR_GATE_SECRET` (and `--env staging` for staging);
  3. in the SQL editor of the same database:
     `insert into public.vendor_gate (secret_hash) values (encode(sha256(convert_to('<secret>', 'UTF8')), 'hex'));`
  Off again: `delete from public.vendor_gate;` (the secret may stay). The other way round (the row
  before the secret) refuses every sign-in until the secret is in place.
- The portal's privacy notice (`#privacy`, `src/client/privacy.ts`) is a DRAFT until the owner
  approves it; nobody is asked to accept it.
- Words: English, Arabic and Malay (`src/client/strings.ts`, `plurals.ts`, the notice in `privacy.ts`), picked from the
  header's language menu or the device's language; `test/audit.test.ts` fails when a language misses a word.

### The volunteer portal (apps/volunteers)

A small Worker of its own, on the vendor portal's pattern: `volunteer.micromobility.sa`, where anyone reads the
opportunities (a session with the volunteer switch on), anyone with a MicroMobility account registers interest, and those
staff accept work (rentals migration `20261105120000_volunteers.sql`; apply it BEFORE the first deploy).

- A volunteer is a customer account: sign-in is the booking app's `customer_login`, the same email or mobile and password.
  Creating an account and a forgotten password happen on the booking app
  (`?handoff=volunteer`), which hands the rider back with a one-time code (`?signin=<code>`, `customer_handoff_redeem`),
  as My Account's button does.
- The token stays on the server: the Worker keeps it in an HttpOnly, host-only cookie (`__Host-mm_volunteer`) and forwards only the
  allowlisted `volunteer_*` functions (`RPCS` in `src/worker/app.ts`), with `p_id` and `p_token` from the cookie. Signing out
  clears the cookie and leaves the token, which is the account's: ending it would sign the rider out of the booking app.
- Run it locally: `pnpm --filter volunteers dev`. Tests: `pnpm --filter volunteers test` (unit) and
  `cd e2e/volunteers && npm ci && npm run e2e` (a browser against a stub database).
- Deploys: CI deploys it only while the repository variable `MM_VOLUNTEERS` is `on` (main → production, staging branch →
  `micromobility-volunteers-staging`). The address is a Workers custom domain in its `wrangler.jsonc`; Cloudflare makes the
  DNS record on the first deploy.
- Words: `src/lang/<code>.json`, the booking app's ten languages and Malay (`ms`, as the website writes it); English rides
  in the bundle, the others are fetched when chosen. `test/words.test.ts` fails when a language misses a word.
