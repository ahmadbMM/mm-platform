// tokens.css from mm.tokens.json: the site's, the portals' and the forms' colours, sizes, corners, shadows and motion are
// written once, in the Design Tokens Format Module's own JSON (2025.10, designtokens.org), and every surface reads them as
// CSS variables (--mm-...).
//
//   node build.mjs           writes tokens.css (and tidies mm.tokens.json: a colour's hex is what is edited, its
//                            components follow from it)
//   node build.mjs --check   writes nothing; exit 1 when tokens.css is not what mm.tokens.json builds (CI: `pnpm lint`)
//
// A token's variable is --mm-<its group's prefix><its name>. The prefix, and the selector of a palette that is not the
// page's own (the staff portal's), are the group's $extensions["sa.micromobility.css"]; a group without one takes its
// parent's.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const EXT = "sa.micromobility.css";
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const dim = (v) => (v.value === 0 ? "0" : `${v.value}${v.unit}`);
const short = (n) => String(n).replace(/^(-?)0\./, "$1.");
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** A colour as the CSS writes it: its hex, or rgba() when it is see-through. */
export function cssColor(v) {
  return v.alpha === undefined || v.alpha === 1 ? v.hex : `rgba(${rgb(v.hex).join(", ")}, ${short(v.alpha)})`;
}
const layer = (s) => [s.inset ? "inset" : "", dim(s.offsetX), dim(s.offsetY), dim(s.blur), dim(s.spread), cssColor(s.color)].filter(Boolean).join(" ")
  .replace(/^((?:inset )?\S+ \S+ \S+) 0 /, "$1 "); // no spread: left out
const CSS = {
  color: cssColor,
  dimension: dim,
  fontFamily: (v) => (Array.isArray(v) ? v : [v]).map((f) => (/^[a-z-]+$/i.test(f) ? f : `"${f}"`)).join(", "),
  fontWeight: String,
  duration: (v) => `${short(v.value)}${v.unit}`,
  cubicBezier: (v) => `cubic-bezier(${v.map(short).join(", ")})`,
  shadow: (v) => (Array.isArray(v) ? v : [v]).map(layer).join(", "),
};

/** What is wrong with a value of this type by the format's rules, or "". */
function wrong(type, v) {
  const d = (x) => isObj(x) && typeof x.value === "number" && (x.unit === "px" || x.unit === "rem");
  const c = (x) => isObj(x) && x.colorSpace === "srgb" && /^#[0-9A-F]{6}$/.test(x.hex ?? "") && (x.alpha === undefined || (x.alpha >= 0 && x.alpha <= 1));
  if (type === "color") return c(v) ? "" : "a colour is { colorSpace: srgb, components, hex: #RRGGBB, alpha? }";
  if (type === "dimension") return d(v) ? "" : "a dimension is { value, unit: px or rem }";
  if (type === "fontFamily") return typeof v === "string" || (Array.isArray(v) && v.every((x) => typeof x === "string")) ? "" : "a font family is a name or a list of names";
  if (type === "fontWeight") return Number.isInteger(v) && v >= 1 && v <= 1000 ? "" : "a font weight is a whole number, 1 to 1000";
  if (type === "duration") return isObj(v) && typeof v.value === "number" && (v.unit === "ms" || v.unit === "s") ? "" : "a duration is { value, unit: ms or s }";
  if (type === "cubicBezier") return Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === "number") && v[0] >= 0 && v[0] <= 1 && v[2] >= 0 && v[2] <= 1 ? "" : "an easing is four numbers, x between 0 and 1";
  if (type === "shadow") return (Array.isArray(v) ? v : [v]).every((s) => isObj(s) && c(s.color) && [s.offsetX, s.offsetY, s.blur, s.spread].every(d)) ? "" : "a shadow is { color, offsetX, offsetY, blur, spread, inset? }, or a list of them";
  return `no such type here: ${type}`;
}

/** Every token in the file's order: [{ name: "--mm-...", value, type, note, selector, path }]. */
export function tokensOf(json) {
  const out = [];
  (function walk(node, path, type, ext) {
    type = node.$type ?? type;
    ext = { ...ext, ...(node.$extensions?.[EXT] ?? {}) };
    if ("$value" in node) {
      const bad = wrong(type, node.$value);
      if (bad) throw new Error(`mm.tokens.json: ${path.join(".")}: ${bad}`);
      out.push({ name: `--mm-${ext.prefix ?? ""}${path[path.length - 1]}`, value: CSS[type](node.$value), type, note: node.$description ?? "", selector: ext.selector ?? ":root", path });
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith("$")) continue;
      if (/[{}.]/.test(k) || !isObj(v)) throw new Error(`mm.tokens.json: ${[...path, k].join(".")}: not a token or a group`);
      walk(v, [...path, k], type, ext);
    }
  })(json, [], undefined, {});
  const seen = new Set();
  for (const t of out) { const k = t.selector + t.name; if (seen.has(k)) throw new Error(`mm.tokens.json: ${t.name} is there twice`); seen.add(k); }
  return out;
}

const HEAD = `/* GENERATED from mm.tokens.json by build.mjs. Do not edit here: change the JSON, then run \`node build.mjs\`.
   MicroMobility design tokens, extracted from the DC bundles (Aug 2026); the sizes, corners, shadows and motion since
   2026-12-25. Rules: neon green only on dark surfaces/fills; #077A4B for text/links on light;
   logotype + backgrounds at 100% tint only. Staff portal uses its own palette (below). */
`;
// The page's two faces: not a token, but what every surface sets first.
const BASE = `html[dir="rtl"] body { font-family: var(--mm-font-ar); letter-spacing: 0; line-height: 1.7; }
html[dir="ltr"] body { font-family: var(--mm-font-en); }
`;

/** tokens.css, whole. */
export function cssOf(json) {
  const all = tokensOf(json);
  const groupOf = (path) => { let n = json; let note = ""; for (const k of path.slice(0, -1)) { n = n[k]; note = n.$description ?? note; } return note; };
  const block = (selector) => {
    let note = null, css = `${selector} {\n`;
    for (const t of all.filter((x) => x.selector === selector)) {
      const g = groupOf(t.path);
      if (g !== note) { if (selector === ":root") css += `${note === null ? "" : "\n"}  /* ${g} */\n`; note = g; }
      css += `  ${t.name}: ${t.value};${t.note ? ` /* ${t.note} */` : ""}\n`;
    }
    return css + "}\n";
  };
  const others = [...new Set(all.map((t) => t.selector))].filter((s) => s !== ":root");
  const noteOf = (s) => groupOf(all.find((t) => t.selector === s).path);
  return HEAD + block(":root") + BASE + others.map((s) => `\n/* ${noteOf(s)} */\n${block(s)}`).join("");
}

/** The file with every colour's components as its hex says, one token a line. */
export function tidy(json) {
  const fix = (v) => (Array.isArray(v) ? v.map(fix) : isObj(v) ? ("hex" in v ? { ...v, hex: v.hex.toUpperCase(), components: rgb(v.hex).map((n) => +(n / 255).toFixed(4)) } : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]))) : v);
  const line = (v) => (Array.isArray(v) ? `[${v.map(line).join(", ")}]` : isObj(v) ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${line(x)}`).join(", ")} }` : JSON.stringify(v));
  const print = (node, pad) => {
    if ("$value" in node) return line({ ...node, $value: fix(node.$value) });
    const keys = Object.keys(node).sort((a, b) => Number(b.startsWith("$")) - Number(a.startsWith("$"))); // what the group says first
    return `{\n${keys.map((k) => `${pad}  ${JSON.stringify(k)}: ${k.startsWith("$") ? line(node[k]) : print(node[k], pad + "  ")}`).join(",\n")}\n${pad}}`;
  };
  return print(json, "") + "\n";
}

const at = (f) => new URL(f, import.meta.url);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = readFileSync(at("mm.tokens.json"), "utf8"), json = JSON.parse(src);
  const want = { "mm.tokens.json": tidy(json), "tokens.css": cssOf(json) };
  if (process.argv.includes("--check")) {
    const stale = Object.keys(want).filter((f) => readFileSync(at(f), "utf8") !== want[f]);
    if (stale.length) { console.error(`design-tokens: ${stale.join(" and ")} ${stale.length > 1 ? "are" : "is"} not what mm.tokens.json builds: change mm.tokens.json and run \`node build.mjs\` in packages/design-tokens`); process.exit(1); }
    console.log(`design-tokens: tokens.css is what mm.tokens.json builds (${tokensOf(json).length} tokens)`);
  } else {
    for (const [f, text] of Object.entries(want)) writeFileSync(at(f), text);
    console.log(`design-tokens: tokens.css written (${tokensOf(json).length} tokens)`);
  }
}
