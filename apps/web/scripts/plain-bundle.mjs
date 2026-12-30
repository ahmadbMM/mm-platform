// Writes the letters of the built site's script as escapes (after `opennextjs-cloudflare build`, before it is deployed).
//
// The site's Worker is one script of some 40 million characters. V8 keeps a script at one byte a character as long as
// every character is in Latin-1, and at two bytes a character, all of it, for a single Arabic letter in it. The build
// writes the letters in strings as \u escapes already, but not those inside regular expressions: 2,400 of them made the
// script take some 80 MB of the 128 MB a Worker is given (found 2026-12-30, with the site stopped by Cloudflare over its
// limits). A letter and its escape mean the same in a regular expression, in a string and in a comment.
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const esc = (s) => [...Array(s.length).keys()].map((i) => "\\u" + s.charCodeAt(i).toString(16).padStart(4, "0")).join("");
/** `code` with every character above Latin-1 as an escape. A letter behind a backslash of its own (`\ة`, the same as
 *  the letter) loses that backslash, or the two together would read as a backslash and a "u". */
export const plain = (code) => code.replace(/(\\*)([\u0100-\uffff]+)/g, (_, slashes, letters) => slashes.slice(slashes.length % 2) + esc(letters));
export const wide = (code) => /[\u0100-\uffff]/.test(code);

const files = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? (n === "node_modules" || n === "assets" ? [] : files(p)) : /\.(?:m|c)?js$/.test(n) ? [p] : []; });

if (import.meta.url === pathToFileURL(resolve(process.argv[1] || "")).href) {
  const root = resolve(process.argv[2] || ".open-next");
  let n = 0;
  for (const f of files(root)) {
    const code = readFileSync(f, "utf8");
    if (!wide(code)) continue;
    // a tagged template (String.raw`...`) sees its own spelling: none may hold such a letter
    const raw = /\b(?:String\.raw|raw)`[^`]*[\u0100-\uffff]/.exec(code);
    if (raw) throw new Error(`plain-bundle: ${f} has a letter in a raw template at ${raw.index}`);
    writeFileSync(f, plain(code));
    n++;
    console.log(`plain-bundle: ${f.slice(root.length + 1)} (${(code.length / 1e6).toFixed(1)} million characters) now takes one byte a character`);
  }
  if (!n) console.log("plain-bundle: every script is one byte a character already");
}
