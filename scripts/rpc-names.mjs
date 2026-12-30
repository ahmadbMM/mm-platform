#!/usr/bin/env node
// The database functions the website may call, by name, with their arguments' names: writes
// apps/web/src/lib/rpc-names.ts, which types the site's call helpers (lib/rpc-types.ts). A function or an argument
// renamed for the booking app then fails the website's typecheck on the routes that still send the old one, instead of
// failing for a rider (PGRST202).
//
// Read from the booking app's migrations in file order (the latest definition of each function, dropped ones gone),
// never from a live database:
//
//   node scripts/rpc-names.mjs <booking app>/supabase/migrations            write the file
//   node scripts/rpc-names.mjs <booking app>/supabase/migrations --check    exit 1 when the committed file is not the same
//   node scripts/rpc-names.mjs <booking app>/supabase/migrations --keep     write it, keeping what the folder has not got yet
//
// CI writes it anew from the booking app's main before the typecheck (.github/workflows/ci.yml), so a migration that
// touches nothing the website calls never turns it red. Run it by hand when the website starts to call a new function,
// on the migrations that make it, and commit the file. A migration can be live days before it is on the booking app's main
// (thirteen were on 2026-12-25), so CI runs it with --keep: a function the committed file has with arguments that main never
// gave it stays as committed. Arguments main gave it once and changed since are old, and main's own are written.
//
// Typed: the names, and which arguments may be left out (a DEFAULT). Values stay `unknown`: PostgREST reads a number
// sent as text and the like. Inside a DO block a function created is read (one made only where its tables are, as the
// payments' are), a function dropped or patched in place is not.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../apps/web/src/lib/rpc-names.ts", import.meta.url));

/** In the database since before its migrations were kept (the booking app's sql/applied), so no migration makes them. */
const BEFORE_MIGRATIONS = "create function community_member(p_id text, p_token text)";

/** The statements of a migration, comments dropped, function bodies and strings kept whole. */
export function statements(sql) {
  const out = [];
  let cur = "";
  const token = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"[^"]*"|\$([A-Za-z_]\w*)?\$[\s\S]*?\$\1\$|[^-/'"$;]+|[\s\S]/g;
  for (const [t] of sql.matchAll(token)) {
    if (t.startsWith("--") || t.startsWith("/*")) cur += " ";
    else if (t === ";") { out.push(cur.trim()); cur = ""; }
    else cur += t;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** What is between the bracket that opens `s` and its partner. */
function inBrackets(s) {
  let depth = 0;
  for (const m of s.matchAll(/'(?:[^']|'')*'|[()]/g)) {
    if (m[0] === "(") depth++;
    else if (m[0] === ")" && --depth === 0) return s.slice(1, m.index);
  }
  return "";
}

/** A list cut at the commas that stand outside brackets and strings. */
function parts(list) {
  const out = [];
  let depth = 0, cur = "";
  for (const [t] of list.matchAll(/'(?:[^']|'')*'|[\s\S]/g)) {
    if (t === "(" || t === "[") depth++;
    if (t === ")" || t === "]") depth--;
    if (t === "," && !depth) { out.push(cur); cur = ""; } else cur += t;
  }
  return [...out, cur].map((p) => p.trim()).filter(Boolean);
}

const SAME = { int: "integer", int4: "integer", int8: "bigint", int2: "smallint", bool: "boolean", varchar: "character varying", timestamptz: "timestamp with time zone", float8: "double precision", decimal: "numeric" };
const TWO_WORDS = /^(double precision|character varying|timestamp with|timestamp without|time with|time without|bit varying)\b/;

/** One argument of a CREATE or DROP: null for an OUT one, which is never sent. */
export function argOf(raw) {
  const mode = /^(inout|in|out|variadic)\s+/i.exec(raw);
  if (mode && mode[1].toLowerCase() === "out") return null;
  const s = raw.slice(mode ? mode[0].length : 0);
  const cut = s.search(/\s+default\s|\s*:?=/i);
  const words = (cut < 0 ? s : s.slice(0, cut)).replace(/"/g, "").replace(/\s+/g, " ").trim();
  const named = words.includes(" ") && !TWO_WORDS.test(words.toLowerCase());
  const type = (named ? words.slice(words.indexOf(" ") + 1) : words).toLowerCase().replace(/^(public|pg_catalog)\./, "");
  const base = type.replace(/\[\]$/, "");
  return { name: named ? words.slice(0, words.indexOf(" ")) : "", optional: cut >= 0, type: (SAME[base] ?? base) + type.slice(base.length) };
}

/** An argument list as the file writes it. */
const shape = (args) => (args.length ? `{ ${args.map((a) => `${a.name}${a.optional ? "?" : ""}: unknown`).join("; ")} }` : "Record<string, never>");

/** The public functions a run of migrations leaves: name -> its argument lists (more than one: overloads). `ever` is
 *  filled with every list a function has had: name -> the shapes. */
export function functionsOf(migrations, ever = new Map()) {
  const fns = new Map(); // name -> Map(types -> args)
  const head = /^(create(?:\s+or\s+replace)?|drop)\s+function\s+(?:if\s+exists\s+)?(?:"?(\w+)"?\s*\.\s*)?"?(\w+)"?\s*/i;
  // a DO block's own text, from each function it creates on
  const created = (block) => { const b = block.replace(/--[^\n]*/g, ""); return [...b.matchAll(/\bcreate\s+(?:or\s+replace\s+)?function\s/gi)].map((m) => b.slice(m.index)); };
  for (const sql of migrations) for (const st of statements(sql).flatMap((s) => (/^do\s/i.test(s) ? created(s) : [s]))) {
    const m = head.exec(st);
    if (!m || (m[2] && m[2].toLowerCase() !== "public")) continue;
    const name = m[3].toLowerCase(), rest = st.slice(m[0].length);
    const args = rest.startsWith("(") ? parts(inBrackets(rest)).map(argOf).filter(Boolean) : null;
    const types = args?.map((a) => a.type).join(",");
    if (m[1].toLowerCase() === "drop") {
      if (args) fns.get(name)?.delete(types); else fns.delete(name);
      if (!fns.get(name)?.size) fns.delete(name);
    } else {
      if (!fns.has(name)) fns.set(name, new Map());
      fns.get(name).set(types, args ?? []);
      if (!ever.has(name)) ever.set(name, new Set());
      ever.get(name).add(shape(args ?? []));
    }
  }
  return new Map([...fns].map(([n, o]) => [n, [...o.values()]]));
}

/** The functions of a file written before (its text) with arguments the migrations never gave them: name -> its line.
 *  They come from a migration that is not among those read. */
export function ahead(text, ever) {
  const lines = [...text.matchAll(/^  (\w+): (.+);$/gm)];
  return new Map(lines.filter(([, n, lists]) => lists.split(" | ").some((l) => !ever.get(n)?.has(l))).map(([line, n]) => [n, line]));
}

/** The file's text; `kept` are lines to write as they are (ahead). */
export function render(fns, kept = new Map()) {
  // Trigger functions and helpers with unnamed arguments cannot be called by name; a leading _ marks an internal one.
  // The staff site's own (staff_, bikecrew_) are never called from here, and with them the list passed the thousand names
  // TypeScript can weigh as one type (TS2590, 2026-12-31): left out.
  const ours = (n) => !/^(?:_|staff_|bikecrew_)/.test(n);
  const lines = new Map([...fns].filter(([n]) => ours(n)).map(([n, lists]) => {
    const callable = lists.filter((l) => l.every((a) => a.name));
    return [n, callable.length ? `  ${n}: ${[...new Set(callable.map(shape))].sort().join(" | ")};` : ""];
  }));
  return [
    "// GENERATED by scripts/rpc-names.mjs from the booking app's migrations: do not edit, run it again.",
    "export type Rpcs = {",
    ...[...new Map([...lines, ...[...kept].filter(([n]) => ours(n))])].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, line]) => line).filter(Boolean),
    "};",
    "",
  ].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, flag] = process.argv.slice(2);
  if (!dir) { console.error("usage: node scripts/rpc-names.mjs <booking app>/supabase/migrations [--check | --keep]"); process.exit(2); }
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const ever = new Map();
  const fns = functionsOf([BEFORE_MIGRATIONS, ...files.map((f) => readFileSync(join(dir, f), "utf8"))], ever);
  // An empty or half-read folder must never pass as the schema.
  if (fns.size < 500) { console.error(`only ${fns.size} functions found in ${dir}: not the booking app's migrations?`); process.exit(2); }
  const kept = flag === "--keep" ? ahead(readFileSync(OUT, "utf8"), ever) : new Map();
  if (kept.size) console.log(`Kept as committed, made by migrations that are not in ${dir} yet: ${[...kept.keys()].join(", ")}`);
  const text = render(fns, kept);
  if (flag !== "--check") writeFileSync(OUT, text);
  else if (readFileSync(OUT, "utf8") !== text) { console.error("apps/web/src/lib/rpc-names.ts is behind the booking app's migrations: run scripts/rpc-names.mjs"); process.exit(1); }
}
