// forms/shared/account.js for the builds: the text the static forms inline, and the website's copy of it
// (apps/web/src/lib/account-shared.ts) that the Learn to ride form imports. Each form's `npm run build` writes the
// copy, so CI's rebuild-and-diff refuses a commit that changed one without the other.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tokensOf } from '../../packages/design-tokens/build.mjs';

const here = import.meta.dirname;
export const ACCOUNT_JS = readFileSync(resolve(here, 'account.js'), 'utf8');
new Function(ACCOUNT_JS + ';return MMAccount;')(); // it parses, and names MMAccount

// The headers a form names the database's public key with (forms/shared/public-key.js), put in front of the account step.
export const KEY_JS = readFileSync(resolve(here, 'public-key.js'), 'utf8');
new Function(KEY_JS + ';return mmKeyHeaders;')(); // it parses, and names mmKeyHeaders

// The search in the country pickers (forms/shared/country-search.js): what the static pages inline, installed with the
// booking app's dial codes when the page has them (shared.js), and the website's copy of it (lib/country-search-shared.ts).
const CS_SRC = readFileSync(resolve(here, 'country-search.js'), 'utf8');
new Function(CS_SRC + ';return MMCountrySearch.install;')(); // it parses, and names MMCountrySearch
export const COUNTRY_SEARCH_JS = CS_SRC + '\nMMCountrySearch.install(typeof SHARED !== "undefined" && SHARED.COUNTRY_CODES || []);\n';
export function writeCountrySearchForWeb() {
  writeFileSync(resolve(here, '../../apps/web/src/lib/country-search-shared.ts'),
    '/* eslint-disable */\n// @ts-nocheck\n' +
    '// GENERATED from forms/shared/country-search.js by `npm run build` in any form. Do not edit here: change\n' +
    '// forms/shared/country-search.js, then rebuild the forms. Installed by components/site/CountrySearch.tsx.\n' +
    CS_SRC + '\nexport default MMCountrySearch;\n');
}

// What a button at work looks like, the website's own (packages/design-tokens/busy.css, 2026-12-25): the static pages inline
// it before their own styles; on the website's pages of the forms the site has it already, so emitSite is not given it.
export const BUSY_CSS = readFileSync(resolve(here, '../../packages/design-tokens/busy.css'), 'utf8').replace(/\/\*[\s\S]*?\*\/\s*/g, '');

// The sites' one list of colours, sizes, corners and heights (packages/design-tokens): a form's design/styles.css names them,
// var(--mm-...), and the build writes each one's value in its place, so a form carries only what it uses and loads no more.
const TOKENS = new Map(tokensOf(JSON.parse(readFileSync(resolve(here, '../../packages/design-tokens/mm.tokens.json'), 'utf8')))
  .filter((t) => t.selector === ':root').map((t) => [t.name, t.value]));
export function withTokens(css) {
  return css.replace(/var\((--mm-[\w-]+)\)/g, (as, name) => {
    if (!TOKENS.has(name)) { console.error(`design/styles.css names ${name}, which packages/design-tokens does not have`); process.exit(1); }
    return TOKENS.get(name);
  });
}

export function writeAccountForWeb() {
  writeFileSync(resolve(here, '../../apps/web/src/lib/account-shared.ts'),
    '/* eslint-disable */\n// @ts-nocheck\n' +
    '// GENERATED from forms/shared/account.js by `npm run build` in forms/community, forms/saturday or forms/lockers. Do not edit here:\n' +
    '// change forms/shared/account.js, then rebuild both forms. Typed for the website in lib/account-step.ts.\n' +
    ACCOUNT_JS + '\nexport default MMAccount;\n');
}

/** The Privacy Notice a form shows and records an account's consent under (its shared/shared.js, which the form's
 *  `npm run sync` copies from the booking app by hand) is the one the website shows (apps/web/src/content/privacy-notice.ts).
 *  A form left on an older copy stamped new accounts with that older version, and they are never asked again (2026-11-10
 *  bug hunt: the community form shipped 2026-10-28 while the site and the other forms were on 2026-11-08). */
export function sameNoticeAsSite(shared, form) {
  const site = /export const PRIVACY_VERSION = "(\d{4}-\d{2}-\d{2})"/.exec(readFileSync(resolve(here, '../../apps/web/src/content/privacy-notice.ts'), 'utf8'));
  if (!site) { console.error('apps/web/src/content/privacy-notice.ts names no PRIVACY_VERSION'); process.exit(1); }
  if (shared.PRIVACY_VERSION !== site[1]) {
    console.error(`forms/${form}/shared/shared.js carries the Privacy Notice of ${shared.PRIVACY_VERSION}, the website the one of ${site[1]}: ` +
      `run \`npm run sync\` in forms/${form} (from the booking app, as the website's notice was), then build again.`);
    process.exit(1);
  }
}
