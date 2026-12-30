// A registration form as a page of the website (the user, 2026-11-09: "rebuild the community and Petromin forms as
// proper website pages", all four forms). The website draws the page - its header, footer and languages - and puts
// the form inside it: the form's own markup, its stylesheet kept to the form's box, and its scripts run once the page
// is on screen (apps/web/src/components/forms/SiteForm.tsx). Each form's build calls emitSite() beside the
// self-contained page it already writes (src/page.html), which the specs open (no longer served since 2026-12-25).
//
//   apps/web/src/forms/site/<name>.markup.ts   the form's body (no page header, no scripts), its pictures as /forms/<name>/...
//   apps/web/src/forms/site/<name>.run.js      export default function run(site): the form's scripts, run in order
//   apps/web/src/forms/site/<name>.css         the stylesheet, every rule kept inside .mmf-<name>
//   apps/web/public/forms/<name>/              the pictures the markup names
//
// The scripts read window.MM_SITE_FORM = { lang, db: { url, key }, booking }: the page's language (the site's globe picks
// it), the database the website itself talks to (staging's on staging), and the booking app that reads that database
// ("https://<host>/", staging's copy on staging; "" when none is set: the form's own address, the live app).
import { copyFileSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, basename } from 'node:path';

const WEB = resolve(import.meta.dirname, '../../apps/web');

/** The stylesheet kept to the form's box: `:root`, `html`, `body` and `*` become the box itself, every other selector is
 *  looked for inside it, html[lang]/html[dir] stay where they are (they name the page's language), keyframes take the
 *  form's name so they can never meet the site's. Strings and url(...) are read whole: a brace inside them is not a block. */
export function scopeCss(css, scope) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const frames = {};
  for (const m of css.matchAll(/@(?:-webkit-)?keyframes\s+([A-Za-z0-9_-]+)/g)) frames[m[1]] = `${scope.slice(1)}-${m[1]}`;
  const blockEnd = (s, open) => {
    let depth = 0, q = null;
    for (let i = open; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; continue; }
      if (c === '(' && /url$/i.test(s.slice(Math.max(0, i - 3), i))) { const e = s.indexOf(')', i); if (e > 0) { i = e; continue; } }
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (!depth) return i; }
    }
    throw new Error('unbalanced CSS block');
  };
  // A selector list cut at its own commas only: a comma inside :is() / :where() / :not(), an [attribute] or a string
  // belongs to its selector (a rule for html:is([lang="ar"], [lang="ur"]) cut there never matched on the website).
  const list = (sel) => {
    const out = [];
    let depth = 0, q = null, from = 0;
    for (let i = 0; i < sel.length; i++) {
      const c = sel[i];
      if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      else if (c === ',' && !depth) { out.push(sel.slice(from, i)); from = i + 1; }
    }
    out.push(sel.slice(from));
    return out;
  };
  const one = (sel) => {
    sel = sel.trim();
    if (!sel) return sel;
    if (/^body\.[\w-]+/.test(sel)) return sel; // a class the scripts put on the page's body (modal-open): the page's own
    let pre = '';
    // html[lang=..], html[dir=..] and html:is(..) / :where(..) / :not(..) name the page's language: kept outside the box
    const m = sel.match(/^(html(?:\[[^\]]+\]|:(?:is|where|not)\([^()]*\))+)\s*/);
    if (m) { pre = m[1] + ' '; sel = sel.slice(m[0].length); }
    if (/^(:root|html|body)$/.test(sel) || sel === '') return pre + scope;
    if (sel === '*') return `${pre}${scope}, ${pre}${scope} *`;
    if (/^(:root|html|body)[\s>]/.test(sel)) return pre + scope + sel.replace(/^(:root|html|body)/, '');
    if (/^\*(::?[\w-]+)+$/.test(sel)) return `${pre}${scope}${sel.slice(1)}, ${pre}${scope} ${sel}`;
    return `${pre}${scope} ${sel}`;
  };
  const walk = (s) => {
    let out = '', i = 0;
    while (i < s.length) {
      const open = s.indexOf('{', i);
      if (open < 0) { out += s.slice(i).trim() ? '' : ''; break; }
      const head = s.slice(i, open).trim();
      // a statement at-rule (@import, @charset) before the block: kept as written
      const stmts = head.split(';'), sel = stmts.pop().trim();
      for (const st of stmts) if (st.trim()) out += st.trim() + ';\n';
      const end = blockEnd(s, open);
      const body = s.slice(open + 1, end);
      // The website has one look, the light one: a form's dark look (its phone in dark mode) is left out, or the form
      // turns dark between the site's light header and footer (the user, 2026-11-10, a screenshot of /lockers).
      if (/^@media\b[^{]*prefers-color-scheme\s*:\s*dark/.test(sel)) { i = end + 1; continue; }
      if (/^@(media|supports|container|layer)\b/.test(sel)) out += `${sel} {\n${walk(body)}}\n`;
      else if (/^@(-webkit-)?keyframes\b/.test(sel)) out += `${sel.replace(/([A-Za-z0-9_-]+)\s*$/, (n) => frames[n] || n)} {${body}}\n`;
      else if (/^@/.test(sel)) out += `${sel} {${body}}\n`;
      else out += `${list(sel).map(one).join(', ')} {${body.replace(/(animation(?:-name)?\s*:[^;]*)/g, (d) => d.replace(/[A-Za-z0-9_-]+/g, (w) => frames[w] || w))}}\n`;
      i = end + 1;
    }
    return out;
  };
  return walk(css);
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const attrSafe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attrText = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
/** Where the words a form's script writes stand in its markup: the text of a data-t / data-site element, and the aria-label or
 *  placeholder its other marks name. `shown`: not inside anything hidden, so a visitor reads it before the script has run.
 *  One with values of its own (data-args), or with more than a text inside, is the script's alone. */
export function wordSlots(markup) {
  const out = [], open = [];
  for (const m of markup.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*"[^"]*")?)*)\s*(\/?)>([^<]*)/g)) {
    const [whole, close, tag, attrs, self, text] = m;
    if (close) { while (open.length && open[open.length - 1].tag !== tag) open.pop(); open.pop(); continue; }
    const hidden = (open.length > 0 && open[open.length - 1].hidden) || /\shidden(?=[\s=]|$)/.test(attrs) || /display:\s*none/.test(attrs);
    if (!self && !VOID.has(tag)) open.push({ tag, hidden });
    if (/\sdata-args=/.test(attrs)) continue;
    const from = m.index + whole.length - text.length;
    for (const a of attrs.matchAll(/\sdata-(t|site)(?:-(aria|label|placeholder))?="([^"]*)"/g)) {
      const at = { kind: a[1], key: attrText(a[3]), shown: !hidden };
      if (!a[2]) { if (markup.startsWith('</', from + text.length)) out.push({ ...at, from, to: from + text.length }); continue; }
      const word = attrs.match(new RegExp(`\\s${a[2] === 'placeholder' ? 'placeholder' : 'aria-label'}="([^"]*)"`));
      if (!word) continue;
      const start = m.index + 1 + tag.length + word.index + word[0].length - 1 - word[1].length;
      out.push({ ...at, from: start, to: start + word[1].length });
    }
  }
  return out.sort((a, b) => a.from - b.from);
}

/** Writes the website's copy of a form. `body` is the page's <body> inner markup with the page header and scripts already
 *  taken out; `images` the files the markup names, relative to the design folder. `say(lang, kind, key)` is a word of the form
 *  in a language, `kind` "t" (its own) or "site" (the booking site's); `langs` the languages it speaks. */
export function emitSite({ name, design, body, css, scripts, images = [], packs = null, say, langs }) {
  const scope = `.mmf-${name}`;
  const pub = resolve(WEB, 'public/forms', name);
  mkdirSync(pub, { recursive: true });
  for (const f of images) copyFileSync(resolve(design, f), resolve(pub, basename(f)));
  // The website's page is one <main> already (PageShell): the form's own becomes a plain box inside it, so the page has
  // one main landmark, at the top level. Nothing in a form's stylesheet or scripts names the element itself.
  if ((body.match(/<main\b/g) || []).length > 1 || (body.match(/<\/main>/g) || []).length > 1) throw new Error(`${name}: more than one <main>`);
  let markup = body.replace(/<main\b/, '<div').replace('</main>', '</div>');
  // The website draws the footer too (its contact lines, Privacy Policy and payment marks): the form's own footer is
  // left out, or the page ends in two of them. The form's Privacy Notice stays beside its "I have read" box.
  if ((markup.match(/<footer\b/g) || []).length > 1) throw new Error(`${name}: more than one <footer>`);
  markup = markup.replace(/<footer\b[\s\S]*?<\/footer>\s*/, '');
  if (/(^|[\s,>+~(])main\b(?![-\w])/m.test(css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{[^{}]*\}/g, '{}'))) throw new Error(`${name}: the stylesheet names the <main> element, which the website's page draws as a <div>`);
  for (const f of images) markup = markup.split(`"${f}"`).join(`"/forms/${name}/${basename(f)}"`);
  if (/(src|href)="(?!https?:|\/|#|data:|mailto:|tel:)[^"]+\.(png|svg|webp|jpe?g)"/.test(markup)) throw new Error(`${name}: a picture the markup names was not given to emitSite`);
  const dir = resolve(WEB, 'src/forms/site');
  mkdirSync(dir, { recursive: true });
  const head = `// GENERATED by forms/${name}'s build (forms/shared/site-form.mjs). Do not edit here: change the form in forms/${name}\n// and run its build.\n`;
  // The English of the markup is the words' own, whatever the design file still says beside its marks.
  let filled = '', done = 0;
  for (const s of wordSlots(markup)) {
    const word = say('en', s.kind, s.key);
    if (!word) throw new Error(`${name}: no English for ${s.kind} "${s.key}"`);
    filled += markup.slice(done, s.from) + attrSafe(word); done = s.to;
  }
  markup = filled + markup.slice(done);
  // The words a visitor sees before the script has run, in the other languages: the server draws the page with them
  // (apps/web/src/lib/form-markup.ts). Without them every language read the form in English for a second or more, until its
  // words had come (the full hunt of 2026-12-30).
  const shown = wordSlots(markup).filter((s) => s.shown), keys = [...new Set(shown.map((s) => `${s.kind} ${s.key}`))];
  const slots = shown.map((s) => [s.from, s.to, keys.indexOf(`${s.kind} ${s.key}`)]);
  const words = {};
  for (const code of langs) if (code !== 'en') words[code] = JSON.stringify(keys.map((k) => {
    const at = k.indexOf(' '), word = say(code, k.slice(0, at), k.slice(at + 1));
    if (!word) throw new Error(`${name}: ${code} has no "${k}"`);
    return attrSafe(word);
  }));
  writeFileSync(resolve(dir, `${name}.markup.ts`), head + `export const markup: string = ${JSON.stringify(markup)};\n` +
    `/** Where the words seen before the script runs stand in it: [from, to, which word]. */\nexport const slots: readonly (readonly [number, number, number])[] = ${JSON.stringify(slots)};\n` +
    `/** Those words in every language but English, each list as JSON, read when a page asks for its language. */\nexport const words: Readonly<Record<string, string>> = ${JSON.stringify(words)};\n`);
  writeFileSync(resolve(dir, `${name}.css`), `/* GENERATED by forms/${name}'s build (forms/shared/site-form.mjs). Every rule is kept inside ${scope}. */\n` + scopeCss(css, scope));
  // The scripts are classic scripts: their top-level vars (SHARED, FORM_T, MMAccount) are the page's globals there,
  // and app.js reads window.SHARED / window.FORM_T. Run inside one function here, so they are handed to window too.
  // Each script's globals are handed over right after it, before the next one (app.js) reads them.
  const js = scripts.map((s) => s + '\n;' + [...s.matchAll(/^var ([A-Z][A-Z0-9_]*|MMAccount)\s*=/gm)].map((m) => ` window.${m[1]} = ${m[1]};`).join('')).join('\n');
  // packs ({dir, files: {<lang>: <file>}}): the form's words in each language but English are files of their own
  // (public/forms/<name>/lang), and the page fetches only its reader's before the scripts run (the owner's B19,
  // 2026-11-10: every visitor downloaded all sixteen languages). The scripts get it as window.MM_FORM_PACK; a file that
  // does not come shows the form in English. MM_FORM_PACKS lets the form fetch another one when its language changes.
  // A visitor who left while that file was on its way (another page, or this one in another language) has taken the
  // form's box with them: the late answer starts nothing and reloads nothing, or a quick return runs the form twice.
  const runBody = packs
    ? `  window.MM_SITE_FORM = site;\n  window.MM_FORM_PACKS = ${JSON.stringify(packs)};\n  var box = document.querySelector(${JSON.stringify(scope)});\n  function left() { return !!box && !box.isConnected; }\n  var go = function (pack) {\n  if (left()) return;\n  window.MM_FORM_PACK = pack || null;\n${js}\n  };\n` +
      `  var file = site && window.MM_FORM_PACKS.files[site.lang];\n  if (!file) { go(null); return; }\n` +
      // A file that is gone (404) was named by a page from before a deploy (each build names the files by their
      // content and removes the old ones): the page is loaded again once, which brings the page that names today's
      // files, rather than showing the form in English. Once per file, never in a loop.
      `  function stale(f) { try { var k = "mm-form-words"; if (sessionStorage.getItem(k) === f) return false; sessionStorage.setItem(k, f); location.reload(); return true; } catch (e) { return false; } }\n` +
      `  return fetch(window.MM_FORM_PACKS.dir + file).then(function (r) { if (left()) return; if (r.status === 404 && stale(file)) return; return (r.ok ? r.json() : Promise.resolve(null)).then(go, function () { go(null); }); }, function () { go(null); });\n`
    : `  window.MM_SITE_FORM = site;\n${js}\n`;
  writeFileSync(resolve(dir, `${name}.run.js`), head + '/* eslint-disable */\n// @ts-nocheck\nexport default function run(site) {\n' + runBody + '}\n');
  return { markupBytes: markup.length, cssBytes: css.length };
}

export const hasSite = () => existsSync(resolve(WEB, 'src/forms/site'));

/** A form's words in each language but English as files of their own (public/forms/<name>/lang/<lang>.<hash>.json, named
 *  by their content so a browser never keeps an old one), as forms/community/scripts/build.mjs writes its own: the form's
 *  strings (T), the booking site's (S), the Privacy Notice where it is written in that language (N) and the Arabic
 *  country names (C). Returns what emitSite takes as `packs`, and the SHARED script with English alone, to give it in
 *  place of the whole one; the form's script lays the file in (applyPack) before it paints. */
export function langPacks({ name, SHARED, FORM_T }) {
  const dir = resolve(WEB, 'public/forms', name, 'lang');
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const files = {};
  for (const { code } of SHARED.LANGS) {
    if (code === 'en') continue;
    const pack = { lang: code, T: FORM_T[code] || {}, S: SHARED.SITE_T[code] || {} };
    if (SHARED.PRIVACY_NOTICE[code]) pack.N = SHARED.PRIVACY_NOTICE[code];
    if (code === 'ar') pack.C = SHARED.COUNTRY_AR;
    const body = JSON.stringify(pack);
    const file = `${code}.${createHash('sha256').update(body).digest('hex').slice(0, 10)}.json`;
    writeFileSync(resolve(dir, file), body); files[code] = file;
  }
  const lean = { ...SHARED, SITE_T: { en: SHARED.SITE_T.en }, PRIVACY_NOTICE: { en: SHARED.PRIVACY_NOTICE.en }, COUNTRY_AR: {} };
  const say = (code, kind, key) => (kind === 'site' ? SHARED.SITE_T[code]?.[key] : code === 'en' ? key : FORM_T[code]?.[key]);
  return { langs: SHARED.LANGS.map((l) => l.code), say, packs: { dir: `/forms/${name}/lang/`, files }, shared: 'var SHARED = ' + JSON.stringify(lean) + ';\n' };
}
