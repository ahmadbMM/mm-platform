// The site's colours, text sizes, weights and corners stay on the shared scale (packages/design-tokens: --mm-...; 2026-12-25).
// The stylesheets were written with raw values - 500 copies of the action green, 165 text sizes - so a colour or a size
// was changed in dozens of files. They move onto the tokens one component at a time; this count keeps what has moved
// where it is, as the booking app's check-staff-css.mjs and check-rider-css.mjs do there. In every stylesheet of the site
// (the generated forms aside) it counts:
//   hex      a raw hex colour outside a custom property (a component's own colour is named once, as a custom property,
//            and that is where its hex lives);
//   size     a font-size (or a font shorthand) with a raw px length;
//   radius   a border-radius with a raw px length;
//   weight   a font-weight (or a font shorthand's) as a number: the four are --mm-fw-body, -label, -strong and -title
//            (2026-12-30). An event drawn in its own typeface keeps its numbers: they are the baseline's.
// scripts/css-baseline.json holds how many of each a stylesheet still has: a list that only shrinks. More than that, or
// any at all in a new stylesheet, fails: use the token the message names, or name the colour once as a custom property.
//
//   node scripts/check-css.mjs                  the count (`pnpm lint`, so CI)
//   node scripts/check-css.mjs --list <file>    every raw value of a stylesheet, with the token that holds it
//   node scripts/check-css.mjs --fix <file>     the token in place of every raw value that is exactly one (its shadows,
//                                               lines, motion and a control's least height too, and a custom property that
//                                               is one whole; ../volunteers/static/app.css and the forms' styles as well); add --snap to bring the sizes and corners between
//                                               two steps to the nearest one (look at the page after)
//   node scripts/check-css.mjs --write          writes the baseline as the stylesheets stand: after a move onto the
//                                               tokens, or a merge of work that began before this count
//
// The `staging` branch carries pages that are not live (the store): there the count is said and never fails; it holds on
// main, where those pages arrive.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tokensOf } from "@mm/design-tokens/build.mjs";

const ROOT = new URL("../", import.meta.url);
const BASELINE = new URL("./css-baseline.json", import.meta.url);
const KINDS = ["hex", "size", "radius", "weight"];
const SAY = { hex: "raw hex colour", size: "raw px text size", radius: "raw px corner", weight: "raw font weight" };

const blank = (s) => s.replace(/[^\n]/g, " ");
/** The stylesheet with its comments, strings and url(...) blanked, every other character where it was. */
const masked = (css) => css.replace(/\/\*[\s\S]*?\*\/|url\((?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^)]*)\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, blank);
/** A value with its var(...) blanked: a token's fallback is not a raw value. */
const noVars = (v) => { for (let k = 0; k < 6 && v.includes("var("); k++) v = v.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, blank); return v; };

/** Every declaration of a stylesheet: { prop, value (blanked as above), at (where the value starts), sel, line }. */
export function declarations(css) {
  const m = masked(css), out = [], stack = [];
  let from = 0, line = 1, seen = 0;
  const lineOf = (i) => { for (; seen < i; seen++) if (m[seen] === "\n") line++; return line; };
  const close = (end) => {
    const seg = m.slice(from, end), c = seg.indexOf(":");
    if (stack.length && c > 0 && !seg.trim().startsWith("@")) {
      const lead = seg.slice(c + 1).search(/\S/), at = from + c + 1 + (lead < 0 ? 0 : lead);
      out.push({ prop: seg.slice(0, c).trim().toLowerCase(), value: m.slice(at, end).trimEnd(), at, sel: stack[stack.length - 1], line: lineOf(at) });
    }
  };
  for (let i = 0, p = 0; i < m.length; i++) {
    const ch = m[i];
    if (ch === "(") p++;
    else if (ch === ")") p--;
    else if (p) continue;
    else if (ch === "{") { stack.push(m.slice(from, i).trim().replace(/\s+/g, " ")); from = i + 1; }
    else if (ch === ";") { close(i); from = i + 1; }
    else if (ch === "}") { close(i); stack.pop(); from = i + 1; }
  }
  return out;
}

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const PX = /(?<![\w.-])(\d*\.?\d+)px\b/g;
const WEIGHT = /^(?:(?:italic|normal|oblique)\s+)?([1-9]\d{2})(?=\s|$)/;
const isRadius = (p) => /^border-(?:(?:top|bottom|start|end)-(?:left|right|start|end)-)?radius$/.test(p);
// a height is a control's only in the rule of one (a box that is merely that tall keeps its number)
const isControl = (sel) => /btn|button|\bgo\b|-go\b|pill|chip|submit|cta|\b(?:input|select|textarea)\b|acts?\b|tab|seg|choose|pick/i.test(sel);
const isMotion = (p) => /^(?:transition|animation)(?:-duration|-delay|-timing-function)?$/.test(p);

/** What a stylesheet still says raw: [{ kind, raw, at, sel, prop, line }]. */
export function rawValues(css) {
  const out = [];
  for (const d of declarations(css)) {
    if (d.prop.startsWith("--")) continue;
    const v = noVars(d.value);
    for (const h of v.matchAll(HEX)) out.push({ kind: "hex", raw: h[0], at: d.at + h.index, sel: d.sel, prop: d.prop, line: d.line });
    const w = (d.prop === "font-weight" || d.prop === "font") && !d.sel.startsWith("@") && WEIGHT.exec(v);
    if (w) out.push({ kind: "weight", raw: w[1], at: d.at + w[0].length - w[1].length, sel: d.sel, prop: d.prop, line: d.line });
    const kind = d.prop === "font-size" || d.prop === "font" ? "size" : isRadius(d.prop) ? "radius" : "";
    if (kind) for (const n of v.matchAll(PX)) if (Number(n[1])) out.push({ kind, raw: n[0], at: d.at + n.index, sel: d.sel, prop: d.prop, line: d.line });
  }
  return out;
}
export const countOf = (css) => { const n = { hex: 0, size: 0, radius: 0, weight: 0 }; for (const r of rawValues(css)) n[r.kind]++; return n; };

const squash = (v) => v.toLowerCase().replace(/\s+/g, "").replace(/(^|[^\d.])0+\./g, "$1.");
const long = (h) => (h.length === 4 ? `#${[...h.slice(1)].map((c) => c + c).join("")}` : h).toLowerCase();

/** The tokens as the stylesheets look for them: by what they hold. */
export function tokenIndex(tokens) {
  const by = { hex: new Map(), rgba: new Map(), size: new Map(), radius: new Map(), weight: new Map(), shadow: new Map(), time: new Map(), ease: new Map(), height: new Map() };
  let field = "";
  for (const t of tokens) {
    if (t.selector !== ":root") continue;
    const v = `var(${t.name})`, put = (m, k) => { if (!m.has(k)) m.set(k, v); };
    if (t.type === "color") put(t.value.startsWith("#") ? by.hex : by.rgba, squash(t.value));
    else if (t.name === "--mm-fs-field") field = v;
    else if (t.name.startsWith("--mm-fs-")) put(by.size, parseFloat(t.value));
    else if (t.name.startsWith("--mm-h-")) put(by.height, parseFloat(t.value));
    else if (t.name.startsWith("--mm-r-")) put(by.radius, parseFloat(t.value));
    else if (t.type === "fontWeight") put(by.weight, Number(t.value));
    else if (t.type === "shadow") put(by.shadow, squash(t.value));
    else if (t.type === "duration") put(by.time, parseFloat(t.value));
    else if (t.type === "cubicBezier") put(by.ease, squash(t.value));
  }
  return { ...by, field, ease: by.ease.set("ease", `var(--mm-ease-std)`) };
}
const TYPED = /\b(?:input|select|textarea)\b/;
/** The token a raw value is, or null. `snap`: the nearest step too, when it is no further than half a pixel (a size
 *  under 16px), 1px (up to 21px) or 2px (a corner). What is drawn rather than set - a mark under 11px, a poster's
 *  numeral, a hair's round end - keeps its own number. */
export function tokenFor(r, ix, snap = false) {
  if (r.kind === "hex") return ix.hex.get(long(r.raw)) ?? null;
  const n = parseFloat(r.raw), steps = ix[r.kind];
  if (r.kind === "size" && n === 16) return TYPED.test(r.sel) ? ix.field : null;
  if (steps.has(n)) return steps.get(n);
  if (r.kind === "weight" || !snap || (r.kind === "size" ? n < 11 || n > 21 : n < 7)) return null;
  const reach = r.kind === "radius" ? 2 : n < 16 ? 0.5 : 1;
  const near = [...steps.keys()].filter((s) => Math.abs(s - n) <= reach).sort((a, b) => Math.abs(a - n) - Math.abs(b - n) || b - a)[0];
  return near === undefined ? null : steps.get(near);
}

/** The stylesheet with the tokens in place of the raw values that are one. */
export function fixCss(css, tokens, snap = false) {
  const ix = tokenIndex(tokens), edits = [];
  for (const r of rawValues(css)) { const t = tokenFor(r, ix, snap); if (t) edits.push([r.at, r.at + r.raw.length, t]); }
  for (const d of declarations(css)) {
    const real = css.slice(d.at, d.at + d.value.length);
    if (d.prop.startsWith("--")) { // a value a stylesheet names for itself: the token when it is exactly one, whole
      const t = real.startsWith("var(") ? null : ix.hex.get(/^#/.test(real) ? long(real) : "") ?? ix.rgba.get(squash(real)) ?? ix.shadow.get(squash(real));
      if (t) edits.push([d.at, d.at + d.value.length, t]);
      continue;
    }
    const tall = d.prop === "min-height" && isControl(d.sel) ? /^(\d+)px$/.exec(real) : null;
    if (tall && ix.height.has(Number(tall[1]))) { edits.push([d.at, d.at + d.value.length, ix.height.get(Number(tall[1]))]); continue; }
    if (d.prop === "box-shadow" && ix.shadow.has(squash(real))) { edits.push([d.at, d.at + d.value.length, ix.shadow.get(squash(real))]); continue; }
    for (const m of real.matchAll(/rgba\([^()]*\)/gi)) { const t = ix.rgba.get(squash(m[0])); if (t) edits.push([d.at + m.index, d.at + m.index + m[0].length, t]); }
    if (isMotion(d.prop)) for (const m of real.matchAll(/cubic-bezier\([^()]*\)|(?<![\w.-])(\d*\.?\d+)(m?s)\b|(?<![\w-])ease(?![\w-])/gi)) {
      const t = m[2] ? ix.time.get(Number(m[1]) / (m[2] === "ms" ? 1000 : 1)) : ix.ease.get(squash(m[0]));
      if (t) edits.push([d.at + m.index, d.at + m.index + m[0].length, t]);
    }
  }
  // a shadow taken whole holds the colours inside it: the outer edit wins
  const kept = edits.sort((a, b) => a[0] - b[0] || b[1] - a[1]).filter((e, i, all) => !all.some((o, j) => j !== i && o[0] <= e[0] && o[1] >= e[1] && (o[1] - o[0] > e[1] - e[0])));
  let out = "", at = 0;
  for (const [a, b, t] of kept) { out += css.slice(at, a) + t; at = b; }
  return out + css.slice(at);
}

/** Every stylesheet of the site, from its folder: "src/components/site/site.css". */
export function stylesheets(dir = "src/") {
  return readdirSync(new URL(dir, ROOT), { withFileTypes: true }).flatMap((e) => {
    const p = dir + e.name;
    if (e.isDirectory()) return p === "src/forms" ? [] : stylesheets(p + "/"); // src/forms: written by the forms' own builds
    return p.endsWith(".css") ? [p] : [];
  }).sort();
}

/** What the count refuses: the stylesheets with more of a kind than their line in the baseline. */
export function over(counts, base) {
  return Object.entries(counts).flatMap(([f, n]) => KINDS.filter((k) => n[k] > (base[f]?.[k] ?? 0)).map((k) => ({ file: f, kind: k, now: n[k], was: base[f]?.[k] ?? 0 })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tokens = tokensOf(JSON.parse(readFileSync(new URL("../../../packages/design-tokens/mm.tokens.json", import.meta.url), "utf8")));
  const ix = tokenIndex(tokens), args = process.argv.slice(2), named = args.filter((a) => !a.startsWith("--")), has = (f) => args.includes(f);
  const rd = (f) => readFileSync(new URL(f, ROOT), "utf8");
  const list = (f, kinds = KINDS) => rawValues(rd(f)).filter((r) => kinds.includes(r.kind)).map((r) => ({ ...r, t: tokenFor(r, ix) })).sort((a, b) => Number(!!b.t) - Number(!!a.t))
    .map((r) => `  ${f}:${r.line}  ${r.prop}: ${r.raw}${r.t ? `  ->  ${r.t}` : ""}`);
  if (has("--list")) { for (const f of named) console.log(list(f).join("\n")); process.exit(0); }
  if (has("--fix")) {
    // the page without a connection (public/offline/) loads this one file: the tokens are not there to be read
    if (named.some((f) => f.includes("public/offline/"))) { console.error("check-css: public/offline/page.css keeps its raw values; it is shown without the site's tokens"); process.exit(1); }
    for (const f of named) { const css = rd(f), done = fixCss(css, tokens, has("--snap")); writeFileSync(new URL(f, ROOT), done); console.log(`${f}: ${JSON.stringify(countOf(css))} -> ${JSON.stringify(countOf(done))}`); }
    process.exit(0);
  }
  const counts = Object.fromEntries(stylesheets().map((f) => [f, countOf(rd(f))]));
  const sum = KINDS.map((k) => `${Object.values(counts).reduce((a, n) => a + n[k], 0)} ${k}`).join(", ");
  if (has("--write")) {
    const rows = Object.entries(counts).filter(([, n]) => KINDS.some((k) => n[k]));
    writeFileSync(BASELINE, `{\n${rows.map(([f, n]) => `  ${JSON.stringify(f)}: { ${KINDS.map((k) => `"${k}": ${n[k]}`).join(", ")} }`).join(",\n")}\n}\n`);
    console.log(`check-css: baseline written (${rows.length} stylesheets: ${sum})`);
    process.exit(0);
  }
  const base = JSON.parse(readFileSync(BASELINE, "utf8")), bad = over(counts, base);
  for (const b of bad) console.log([`${b.file}: ${b.now} ${SAY[b.kind]}s, ${b.was} before. Use the token (packages/design-tokens), or name the value once as a custom property:`, ...list(b.file, [b.kind]).slice(0, 12)].join("\n"));
  const less = Object.keys(base).filter((f) => !counts[f] || KINDS.some((k) => counts[f][k] < base[f][k])).length;
  console.log(`check-css: ${sum} raw values left in ${Object.keys(counts).length} stylesheets; ${bad.length ? `${bad.length} above the baseline` : "none above the baseline"}${less ? ` (${less} below it: \`node scripts/check-css.mjs --write\` keeps the gain)` : ""}`);
  if (bad.length && process.env.MM_ENV === "staging") console.log("check-css: the staging branch: said, not refused");
  else if (bad.length) process.exit(1);
}
