# Online payments and the store (Moyasar), staging first

Built 2026-11-10 at the user's request: "implement the store and experiences in the staging website and anything
that has payment". Everything here runs on staging.micromobility.sa against the staging database first. Live
stays as it is until the owner decides (the owner answered "no" to online prepayment on 2026-10-24).

## What takes money online

| What | Where | Held while paying | Paid means |
|---|---|---|---|
| Store order | /store, /store/checkout | its stock, `store.orderMinutes` (30) | order `paid`, invoice number |
| Ride booking (paid rides) | /experiences review step | the places, `pay.holdMinutes` (15) | rows `paid`, `pay_method 'online'` |
| Unpaid booking ("Pay now" on a ticket) | /account | nothing | the same |
| Locker | /lockers, "Pay by card now" | the lockers, 15 min | rental `receipt_id 'pay-<id>'` |
| Wallet top-up (switch `pay.topup`, off) | /account wallet card | nothing | wallet `topup`, method `online` |
| Workshop job (final price set, ready/done) | /workshop tracker | nothing | job `paid_at` |

Never online: free rides, races (Victory Lap, Arena Heros: the organiser's money, by transfer), Petromin nights
(the company's bill or the desk), on-the-house and VIP rows (nothing to pay).

## How a payment works (and why it is safe)

1. The page asks this site's server to start a payment (`/api/booking`, `/api/store/checkout`, `/api/pay/*`). The
   database writes a `payments` row with the amount it computed itself (`pay_*_start`, `store_checkout`) and holds
   what is being bought. The browser never sends a price.
2. `/pay/<id>` shows what is paid, the total, the hold's countdown, the refund policy (before the button, Saudi
   E-Commerce Law art. 7) and Moyasar's own form (moyasar-payment-form 2.3.1 from jsDelivr: its two files alone are
   allowed by the CSP, and each is pinned by hash, so the browser refuses a file that was changed).
   The card goes straight from the browser to Moyasar with the publishable key; this site never sees it (PCI). The
   form carries `metadata.pay_id` and a fresh `given_id` (Moyasar's idempotency key), and `apply_coupon: false`.
3. After 3-D Secure (or at once for Apple Pay and STC Pay) Moyasar sends the rider to `/api/pay/return`. The
   status in that address is never believed: the server fetches the payment from Moyasar with the secret key and
   calls `pay_settle`, which checks it is ours, in SAR, for exactly our amount, then applies it. Idempotent.
4. The same happens from Moyasar's webhook (`/api/pay/webhook`, secret token compared in constant time, then the
   payment fetched again) and from the reconcile run every 5 minutes (site.js `scheduled`, on the site's own Worker
   behind the front), which asks Moyasar
   for every payment carrying an unpaid `pay_id`. Whichever comes first settles it; the others change nothing.
   Tabby's payments settle the same three ways (`lib/pay/tabby.ts`): Tabby's id for the payment is kept as its checkout
   opens (`pay_attach`, `payment_attempts`), so the reconcile run asks Tabby too, and captures an approved payment whose
   return and webhook were both lost (always with the reference `cap-<our id>`, which Tabby takes once). When an order is
   paid, by card or by Tabby, any other approval of it left at Tabby is closed there (`tabbyLetGo`).
5. pg_cron `mm-pay-tick` (every minute) expires a payment 2 minutes after its hold and lets go of what it held
   (bookings cancelled with `cancel_reason 'unpaid'`, stock put back, lockers freed). Money that arrives later is
   applied when the place / stock / locker is still free, else refunded automatically.
6. Refunds: a rider cancelling a booking paid online at least `pay.refundDays` (1) before the ride day chooses
   wallet (at once) or card (sent to Moyasar now). Any other cancel of an online-paid booking or locker writes a
   refund "due" that staff decide in the staff page (Payments > Refunds). Card refunds always go through this
   site's server (`/api/pay/refund`), the only holder of the secret key; the database checks the staff member
   (admin, refund right, PIN, manager limit). Paid twice, wrong amount, or no longer held: refunded by the system.
   The whole of a card payment made in the last two hours is voided at Moyasar, not refunded (the card is let go at once,
   and Moyasar takes no fee); what Moyasar will not void is refunded as usual. A void Moyasar did not answer and did not do is sent as a refund by
   the reconcile run minutes later. Either way the refund is recorded the same.

A refund or a void made on Moyasar's (or Tabby's) own dashboard comes back by webhook: this server reads how much the
provider has given back in all and tells the database (`pay_refund_seen`), which records what our own refunds do not
account for as a refund made there, with no money sent. Refund from the staff page all the same: it asks for the right,
the PIN and the reason.

The website's server reaches the database's money functions with its own key (`PAY_SERVER_KEY`); the database
keeps only its SHA-256 (`pay_server_keys`). The public key alone opens none of them.

## Settings staff control (site_content; staff page > Payments > Settings)

`pay.enabled` (master switch), `pay.bookings` (`required` | `optional` | `off`), `pay.holdMinutes` (15),
`pay.refundDays` (1), `pay.topup` (false), `pay.topupMin` / `pay.topupMax` (20 / 1000), `store.open`,
`store.orderMinutes` (30), `store.discountLicence` (shows "was" prices only when set), `store.delivery`
(`pickup` free, `jeddah` 30 SAR 1-2 days, `ksa` 45 SAR 4-7 days, free over 500: placeholders for the owner).
The hourly live-to-staging copy never touches `pay.*` and `store.*` (scripts/staging-sync.mjs).

## Invoices, credit notes and ZATCA

An order paid has a tax invoice on its page (`INV-000001`, simplified; a company's order a standard one) with ZATCA's
phase 1 QR (`lib/zatca.ts`). Money given back on it is a credit note, drawn under the invoice with its own number, the
invoice it corrects, the reason, the VAT inside it and its own QR. The database issues them; the page draws whatever the
order's JSON carries, and nothing while it carries none:

- `credit_notes`: `[{number: "CN-000001", at, amount, vat, dest: card|wallet|gift, reason: return|cancelled|other,
  items: [{item_id, qty}] | null, zatca}]`
- `zatca` (the order's, and each credit note's): `{uuid, hash, qr, status}` as the certified service answered. Its QR
  takes the place of ours when it is a phase 2 one for the same VAT number and total.

Phase 2 (integration with Fatoora) comes by waves. The 24th (VAT revenue above SAR 375,000) was due 30 June 2026; the 25th
is for VAT revenue above SAR 187,500 in any of 2022 to 2025, due 1 February 2027. The site never builds the XML or signs it:
a certified service or the accounting system already connected reports each invoice and credit note, and its answer is kept
in `zatca`. To ask the accountant: which wave the company was told it is in, and which certified service it uses (with an
API that takes the store's invoices). Until a service is connected nothing changes here. A company's standard invoice has
to be cleared by ZATCA before the buyer gets it, so buying for a company (`store.company.on`) stays off once the company's
wave has started until the service is connected.

## Setting up Moyasar on staging (once)

1. Create the Moyasar account (moyasar.com). The test keys are in Settings > API Keys right away: `pk_test_...` and
   `sk_test_...` (the secret one is shown once).
2. Server key for the database: in a terminal, generate it into the repository secrets and print its hash:
   `KEY=$(openssl rand -hex 32); printf '%s' "$KEY" | gh secret set STAGING_PAY_SERVER_KEY -R ahmadbMM/mm-platform; printf '%s' "$KEY" | shasum -a 256; unset KEY`
   then in the STAGING project's SQL editor: `insert into public.pay_server_keys (key_hash, label) values ('<the printed hash>', 'staging website');`
3. Repository secrets (GitHub > ahmadbMM/mm-platform > Settings > Secrets and variables > Actions):
   `STAGING_MOYASAR_PUBLISHABLE_KEY` (pk_test_...), `STAGING_MOYASAR_SECRET_KEY` (sk_test_...),
   `STAGING_MOYASAR_WEBHOOK_SECRET` (any long random text, also typed into Moyasar below). The next staging deploy
   uploads them to the site's Worker, micromobility-web-staging-site (CI "Payment keys for staging"); re-run the
   staging workflow after adding them.
4. Moyasar dashboard > Settings > Webhooks > Add: URL `https://staging.micromobility.sa/api/pay/webhook`, method POST,
   Secret Token = the same text as `STAGING_MOYASAR_WEBHOOK_SECRET`, events: payment_paid, payment_failed,
   payment_refunded, payment_voided (or all; the last two are how a refund made on Moyasar's dashboard reaches our
   records). A new webhook gets no events until it is verified: Moyasar sends a
   6-digit code once to the webhook's own address, and `/api/pay/webhook` sends it back by itself (2026-11-14), so the
   keys must be deployed BEFORE the webhook is added. If the dashboard still says unverified, press Resend code there.
5. Apple Pay (optional on staging): Moyasar dashboard > Settings > Apple Pay Domains > add `staging.micromobility.sa`
   > Download Association > put the file's whole text in the repository secret `STAGING_APPLE_PAY_DOMAIN_FILE` >
   deploy > Validate > Register. Each host is registered on its own (later: `micromobility.sa`, `www.micromobility.sa`).
6. STC Pay: ask Moyasar to enable it (care@moyasar.com or the account manager).
7. Cloudflare Access: staging is public (noindex). Moyasar's webhook and return must reach `/api/pay/*`; if Access is
   switched on later, exempt `/api/pay/webhook`.

## Testing (test keys: no real money)

- Cards (any name of two words, any future expiry, any 3-digit CVC): mada `4201320111111010` paid,
  `4201320000311101` insufficient funds; Visa `4111111111111111` paid (3-D Secure), `4111114005765430` frictionless;
  Mastercard `5421080101000000` paid; declines: `4201321234411220` (mada declined), `5204730000002514` (MC declined).
- STC Pay: any 05 mobile, OTP `123456` paid, `111111` insufficient balance.
- Apple Pay in test mode: a real card in Wallet on a real device; only amounts from 200 to 300 SAR succeed.
- Things to try: pay a ride (hold countdown, decline then success), let a hold run out (place released, then pay
  late), cancel before the ride day to wallet and to card, cancel on the ride day (no refund), store order guest +
  signed in + wallet part, KSA delivery without a short address (refused), workshop Pay, locker by card, top-up
  (switch on first), staff refund from the staff page (a whole one within two hours of paying shows as Voided in Moyasar's
  dashboard, a part of one or a later one as Refunded).

## Before live (owner and accountant)

- Owner: online prepayment on live (answered "no" 2026-10-24), delivery prices and areas, store opening.
- Accountant / lawyer: ZATCA phase 1 invoice wording for online receipts and credit notes, the phase 2 wave and the
  certified service (above), VAT on wallet top-ups (stored value; SAMA
  permission), the Terms' refund clause (switch the Terms page on), whether rides are exempt from the 7-day rescission
  (rental / event services), a Ministry of Commerce discount licence before any "was" price.
- Moyasar activation: they review products, images, prices, policies (terms, refunds, delivery, complaints handling
  time) and contact details before live keys; register `micromobility.sa` and `www` for Apple Pay; live keys go in
  production secrets the same way (`MOYASAR_*` without the STAGING_ prefix, to be added to the production deploy step).

## Moyasar's review and going live (checked 2026-11-14)

Moyasar publishes no list of website requirements; its FAQ says the review looks at "products, images, pricing,
policies, and communication channels", and its merchant terms, the card schemes (Visa, mada) and the Saudi E-Commerce
Law fill in the rest. What the site shows for that, on staging:

- Real products with photos and SAR prices including VAT; delivery fees and dates before paying (checkout, product
  page), the total before paying; no fee for paying by card.
- Terms (with a Paying online clause while payments are open: Moyasar named, accepted ways to pay, refunds and their
  timing, complaints answered within one working day), Privacy Notice, returns and delivery (Help), contact details
  (footer, About: phone, email, store address, hours), legal name, CR, unified number, VAT number, registered address.
- On the payment page itself: the seller's legal name and "Jeddah, Saudi Arabia" (the schemes want the merchant's
  country on the screen that takes the card), the refund policy, and a tick accepting it and the Terms before the form
  can be used (click-to-accept); an itemised summary and, once paid, a receipt number.
- mada first in every row of payment marks, never smaller than the others, at least 60px wide, never in a white box,
  in its own colours; Visa and Mastercard in theirs (components/pay/PayMarks.tsx, the footer's strip).
- For the acquirer's PCI questionnaire (PCI DSS 4.0.1, 6.4.3: every script on the payment page authorised, and its
  integrity assured; which questionnaire applies is the acquirer's to say): Moyasar's card form runs inside our own
  payment page, not in a frame, so the page's scripts are in scope. They are the site's own (Next.js, from the site
  itself), Moyasar's form, Apple's Apple Pay script (loaded by Moyasar's form) and, where its token is set, Cloudflare
  Web Analytics. Moyasar's script and stylesheet are pinned by version and by hash (`lib/pay/config.ts`): the browser
  refuses either if a byte differs, and the page says the form could not be loaded. Apple's and Cloudflare's scripts
  are served without a fixed version, so they are held by address alone (the CSP). The CSP is the whole site's and
  allows inline scripts (Next.js writes its own), so it is not by itself proof against an injected one.
  A new version of the form changes in three places at once: the version and both hashes in `lib/pay/config.ts`, the
  address in `lib/security-headers.ts`, and `lib/__tests__/pay-provider.test.ts`, which fails until they agree.
- Card details only ever in Moyasar's form; every payment fetched again on the server and checked for status, amount
  and currency before anything counts as paid; webhook token compared in constant time, answered at once, idempotent.

To give the reviewers: the address https://staging.micromobility.sa (public, no login; it is noindex). Moyasar does not
say whether it accepts a staging address; if it wants the live domain, the same pages must be on micromobility.sa.

Papers they ask for: the commercial registration (its activities should cover retail, rental and repair services),
a Saudi bank account (IBAN letter) in the company's name, the signed agreement, and the owner's or manager's ID when
asked; the VAT certificate helps. STC Pay needs the company's own STC Pay merchant account (its merchant ID sent to
Moyasar). Cards issued outside Saudi Arabia are refused until Moyasar approves a request for them (tourists).

Blocking live, to settle first:
- **Live secret key and fixed addresses.** Moyasar's live secret key works only from addresses on the account's
  Allowed IPs list (at least one is required). This site's server is a Cloudflare Worker, which has no fixed outbound
  address, and it uses the secret key to check every payment and send refunds. Live needs the secret-key calls to go
  out through a fixed address (a small proxy with a static IP, or a Cloudflare plan with dedicated egress addresses),
  and that address put on the list. Test keys are not limited this way.
- The footer's trust line still says "Maroof verified": Maroof was replaced in 2023 by the Saudi Business Center's
  e-store authentication. Change it to the badge or number the company actually holds, or remove it (Website > Whole
  site > Footer > Trust line).
- The footer shows a tabby mark, which online checkout does not offer; keep it only if tabby is taken somewhere.
- The wallet top-up (switch `pay.topup`): a wallet usable only for the company's own services is a closed-loop
  account under SAMA's rules (registration); declare it to Moyasar, which may route its funding differently.
