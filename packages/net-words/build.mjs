// The two sentences every site says when something did not go through (the owner, 2026-12-30), from words.json:
//   lost  the device says it has no connection, or the request never left it
//   ours  everything else: no answer in time, a refusal nobody can act on, an answer that could not be read
// Each in two parts, so a whole page can set the first as its heading and the second under it.
//
//   node build.mjs           writes the website's copy (apps/web/src/lib/net-words.ts)
//   node build.mjs --check   writes nothing; exit 1 when that copy is old, when a portal or a form says either sentence in
//                            other words than these, or when a site brings a new wording for the same trouble (`pnpm lint`)
//
// A new wording that is about something else (a camera, a photo, too many tries from one network) goes on allow.json with
// its reason. The five forms and the portals keep their words in their own files, so what a page loads stays one file.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = (f) => readFileSync(join(root, f), "utf8");
const words = JSON.parse(read("packages/net-words/words.json"));
const allow = JSON.parse(read("packages/net-words/allow.json"));
const whole = (l, k) => words[l][k].join(l === "zh" || l === "ja" ? "" : " ");
const EN = { lost: whole("en", "lost"), ours: whole("en", "ours") };

const WEB = "apps/web/src/lib/net-words.ts";
const web = () => `// GENERATED from packages/net-words/words.json by \`node build.mjs\` there. Do not edit here.
// What a page says when something did not go through: two sentences, the same on every site (the owner, 2026-12-30).
const NET: Record<string, readonly [lost: string, ours: string]> = {
${Object.keys(words).map((l) => `  ${l}: [${JSON.stringify(whole(l, "lost"))}, ${JSON.stringify(whole(l, "ours"))}],`).join("\n")}
};
const each = (i: 0 | 1) => Object.fromEntries(Object.entries(NET).map(([l, w]) => [l, w[i]])) as Record<string, string>;
/** "No connection. ..." and "Something went wrong on our side. ...", by language: what the word tables hold. */
export const LOST = each(0), OURS = each(1);

/** Whether the request never left this device: the browser says it has no connection, or fetch() itself threw (a TypeError
 *  whose words are the network's, not a slip in our own code). A time that ran out and any answer at all are ours. */
export function lostSignal(e?: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return e === "offline" || (e instanceof TypeError && !/undefined|null|not a function|not an object|iterable|propert/i.test(e.message));
}
/** \`ours\` as a word table has it, or "No connection" when the request never left; \`e\` is what fetch() threw, if it did. */
export const netSay = (ours: string, e?: unknown): string => (lostSignal(e) ? LOST[pageLang()] : ours);
/** The same as a code, for a helper that answers { error } to whoever asked: "offline" when the request never left. */
export const netCode = (e?: unknown): "offline" | "network" => (lostSignal(e) ? "offline" : "network");
/** The sentence for what just failed, in the page's own language (a browser's: a page drawn on the server has OURS). */
export const netWord = (e?: unknown): string => netSay(OURS[pageLang()], e);
/** "Something went wrong on our side" and "Try again in a minute.": a page's heading and the line under it. */
export function oursTwo(locale: string): readonly [head: string, line: string] {
  const m = /^(.+?)[.。।۔]\\s*(.+)$/.exec(OURS[locale] ?? OURS.en);
  return m ? [m[1], m[2]] : [OURS[locale] ?? OURS.en, ""];
}
const pageLang = () => { const l = typeof document === "undefined" ? "en" : document.documentElement.lang; return l in NET ? l : "en"; };
`;

const problems = [];
if (process.argv.includes("--check")) { if (read(WEB) !== web()) problems.push(`${WEB} is not what words.json builds: run \`node build.mjs\` in packages/net-words`); }
else writeFileSync(join(root, WEB), web());

// The portals: { lost and ours whole, and the same two as a heading and its line }.
const head = (s) => s.replace(/[.。।۔]$/, "");
const portal = (l) => ({ whole: { lost: whole(l, "lost"), ours: whole(l, "ours") }, offTitle: head(words[l].lost[0]), offBody: words[l].lost[1], srvTitle: head(words[l].ours[0]), srvBody: words[l].ours[1] });
for (const f of readdirSync(join(root, "apps/volunteers/src/lang"))) {
  const l = f.slice(0, -5), t = JSON.parse(read(`apps/volunteers/src/lang/${f}`)), w = portal(l);
  const want = { errConnection: w.whole.lost, errServer: w.whole.ours, offTitle: w.offTitle, offBody: w.offBody, srvTitle: w.srvTitle, srvBody: w.srvBody };
  for (const k of Object.keys(want)) if (t[k] !== want[k]) problems.push(`apps/volunteers/src/lang/${f}: ${k} is "${t[k] ?? ""}", words.json has "${want[k]}"`);
}
{
  const f = "apps/vendors/src/client/strings.ts", t = read(f);
  for (const l of ["en", "ar", "ms"]) for (const [k, v] of [["errNetwork", whole(l, "lost")], ["errServer", whole(l, "ours")]]) {
    if (!t.includes(`${k}: ${JSON.stringify(v)}`)) problems.push(`${f}: no ${k} in ${l} as words.json has it ("${v}")`);
  }
}
// The forms: their texts are keyed by the English sentence.
for (const f of ["forms/community/design/i18n.js", "forms/farmhouse/design/i18n.js", "forms/lockers/design/i18n.js", "forms/saturday/design/i18n.js", "forms/petromin/design/app.js"]) {
  const t = read(f);
  for (const l of Object.keys(words)) if (l !== "en") for (const k of ["lost", "ours"]) {
    if (!t.includes(`${JSON.stringify(EN[k])}: ${JSON.stringify(whole(l, k))}`)) problems.push(`${f}: no "${EN[k]}" in ${l} as words.json has it`);
  }
}

// A new wording for the same trouble, in English (every other language translates it).
const TROUBLE = /\bconnection\b|\boffline\b|\b(reach|contact)\b.{0,12}\bserver\b|\binternet\b|\b(our|the site's) (end|side)\b|something went wrong|no signal|\b(could ?n[o'’]t|cannot|can[’']t|did ?n[o'’]t|unable to) (be )?(load|open|save|send|connect|do that|go through)/i;
const ENGLISH = /\b(the|your|you|we|are|again|went|could|not|no)\b/i;
const known = new Set([...Object.keys(allow), ...Object.values(EN), ...["lost", "ours"].flatMap((k) => [...words.en[k], head(words.en[k][0])])]);
const DIRS = ["apps/web/src", "apps/web/edge", "apps/vendors/src", "apps/vendors/static", "apps/volunteers/src", "apps/volunteers/static", ...["community", "farmhouse", "lockers", "petromin", "saturday"].map((n) => `forms/${n}/design`), "forms/petromin/src", "forms/shared"];
const SKIP = /(__tests__|\/i18n\/tx|\/forms\/site|\/vendor\b|\/content\/(privacy|terms)|source\.json|page\.html|site-t-extra|langs16|lang\/(?!en\.json))/;
function* files(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (SKIP.test(p)) continue;
    if (e.isDirectory()) yield* files(p); else if (/\.(tsx?|m?js|json|html)$/.test(e.name)) yield p;
  }
}
const used = new Set();
for (const d of DIRS) for (const p of files(join(root, d))) {
  const src = readFileSync(p, "utf8").replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const line of src.split("\n")) {
    if (!TROUBLE.test(line)) continue;
    const code = p.endsWith(".json") || p.endsWith(".html") ? line : line.replace(/(^|[\s;{(,])\/\/.*$/, "$1");
    for (const m of code.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|>([^<>{}]+)</g)) {
      const s = (m[1] ?? m[2] ?? m[3]).trim();
      // what a tag holds, each apart; not one word, a long text (a waiver) or code that stands between two quotes
      for (const said of s.split(/<[^>]*>/).map((x) => x.trim())) {
        if (!ENGLISH.test(said) || said.length > 240 || !TROUBLE.test(said) || /[;=(]\s|=>|&&/.test(said)) continue;
        if (known.has(said)) { used.add(said); continue; }
        problems.push(`${relative(root, p)}: "${said}"`);
      }
    }
  }
}
for (const s of Object.keys(allow)) if (!used.has(s)) problems.push(`packages/net-words/allow.json: "${s.slice(0, 80)}" is on no site: take it off`);

if (problems.length) {
  console.error(`net-words: ${problems.length} to put right. A lost connection and our own trouble are said in two sentences on every site (packages/net-words/words.json):\n  ` + [...new Set(problems)].join("\n  "));
  process.exit(1);
}
console.log(`net-words: the two sentences are the same on every site, in ${Object.keys(words).length} languages (${Object.keys(allow).length} other wordings allowed)`);
