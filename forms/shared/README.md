# The account step the account forms share

`account.js` is the one place the account forms decide what a sign-in, a hand-over from the booking site and a
signed-in account's questions come to (the owner, 2026-10-25: "one shared sign-in and account step", so a fix
lands on every form at once). It has no page of its own; each form draws its boxes in its own words.

- `MMAccount.ident(raw)`: what `customer_login` takes for what was typed (an email in lower case; a mobile in E.164,
  +966 when it has no code, a Saudi 05X / 5X / 9665X / 96605X number as +9665X; Arabic-Indic, Persian, Devanagari and Bengali
  digits read as 0-9).
- `MMAccount.signIn(rpc, raw, pwd)`: `customer_login`, then `customer_pwd_state`. `{row}`, or `{error}`: `id`, `pwd`,
  `locked`, `busy`, `network`, `wrong` (with `cc` when a number typed without its code is not a Saudi mobile) or
  `temp` (a temporary password, changed on the booking site first).
- `MMAccount.takeCode()` / `MMAccount.redeem(rpc, code)`: the booking site's `?code=` hand-over. A code the tab did not go
  for itself (it followed none of the form's own `?handoff=` links in the last hour) signs in only after "Continue as
  <name>?" is answered yes in a centred pop-up; "Not me" answers `{error: "declined"}`, which a form shows nothing for.
- `MMAccount.plan(me, keys)`: which questions a signed-in account is asked: what it holds (customer_community_me's
  names) is skipped unless staff flagged it (`me.flags` = customers.fix_fields; the bike questions `bike_type` and
  `own_bike` are flagged as `type_preference`). `{skip, ask, flagged}`.
- `MMAccount.same(k, answer, held)`: whether the answer to a flagged question is what the account already holds (the
  owner, 2026-11-09: "don't allow a flagged account field to type in the same info in the field again"); each form
  refuses it on that question. The booking app's rule: words with their spaces tidied, an email in any case, a number
  by its last nine digits, a handle in any case without its @, the rest exactly; an empty answer never.
- `MMAccount.draft(key, days)`: a half-filled form kept on the device (`load`, `save`, `clear`).
  Every form keeps one for three days: never a password (a box shown by its eye is a text box, so it is told by its
  `.pw-wrap`), a tick or a session; an account's own answers are put back for that account alone.
- `MMAccount.enterNext(box)`: Enter moves to the next box shown, and the phone keyboard's key says Next, or Go in the last.
  A box that is always the last of its step says `enterkeyhint="go"` in its own markup too (an iPhone reads the word before
  the focus).
- `MMAccount.eyes(root, words)`: the show / hide button (`.pw-eye`) on the password boxes. `{paint, hide}`.
- `MMAccount.scrollBehavior()`: "smooth", or "auto" when the phone asks for reduced motion.
- `MMAccount.errorSummary(box, {focus, changed})`: the list of what is wrong at the top of a refused step, each line a
  link to its question, the page title starting "Error:" (Saturday, lockers, farmhouse and Petromin; the Community form
  draws its own, with its soft warnings). `refresh(items)` draws the list again only when a line or its words changed, so
  a press on a line is never lost as a box is left.
- `MMAccount.press(button, own)`: the press under way, for a check made as a box is left: `step()` says the step's own
  button is being pressed (the step is checked then, not the box), `onceUp(fn)` waits for the mouse button to come up, so
  a line that appears never moves what is being clicked.

Who uses it:
- `forms/community`, `forms/saturday`, `forms/lockers` and `forms/farmhouse` inline it (their `scripts/build.mjs`, through
  `emit.mjs`).
- The website's Learn to ride form imports `apps/web/src/lib/account-shared.ts`, which both builds write from this
  file (typed in `apps/web/src/lib/account-step.ts`). Learn to ride signs in through `/api/account` (its Turnstile
  check and the temporary-password step), and takes `ident` and `plan` from here.

Change `account.js`, then `npm run build` in `forms/community`, `forms/saturday`, `forms/lockers` **and** `forms/farmhouse`, and commit the generated files:
CI rebuilds the forms and refuses a stale copy.

# The search in the country pickers

`country-search.js` (`MMCountrySearch`): a tap, click or Enter on a nationality, country or dial-code select opens a
centred pop-up with a search box (by the name in the page's language, the English name, or the code's digits), the
booking app's own since 2026-12-20. The static pages inline it (`COUNTRY_SEARCH_JS` in `emit.mjs`, in each form's build,
Petromin's `merge-design.mjs` too); the website imports its copy, `apps/web/src/lib/country-search-shared.ts` (written by
any form's build), from `components/site/CountrySearch.tsx` in the page layout, which also covers the forms the site draws.
There it is fetched when a picker is about to be used (`lib/country-search-lazy.ts`), which tells a picker by the rule of
`kind()` here: change the two together (`country-search-lazy.test.ts` holds them to each other).
A select opts out with `data-no-search`.

# A button at work

`packages/design-tokens/busy.css`, the website's own (2026-12-25): a button that works says `aria-busy="true"` (each form's
`setLoading`), keeps its label and draws a ring after it without changing width; `.mm-ring` is the ring of a wait. The static
pages inline it before their own styles (`BUSY_CSS` in `emit.mjs`); on the website the site has it already. After a change
of it, build the five forms and commit what they write.

# The first words are the page's own (server-drawn)

`forms/shared/site-form.mjs` writes `apps/web/src/forms/site/<name>.markup.ts`: the form's markup in English, plus `slots`
(where each word of it stands, `wordSlots`) and `words` (that word in the form's 16 languages). The website draws the form
through `apps/web/src/lib/form-markup.ts` (`markupIn(form, lang)`), so a visitor who reads Arabic gets the form in Arabic in
the HTML itself. Until 2026-12-30 the markup was always English and the script put the words in once it had run, so an
Arabic visitor saw an English form for about a second on a phone. The script still sets every word again when the language
changes. A word that must be there from the start needs its `data-t` (or `data-t-aria`, `data-t-label`, `data-t-placeholder`) in
`design/index.html` and its line in `design/i18n.js`; nothing else.
