// What a page asks for ahead of its own discovery (edge/front.js, page-cache.ts): its `Link` header, and the Arabic
// letters in its head.
//
// The `Link` header. Next names the page's preloaded font and, when the page was drawn in one go, its stylesheets there.
// Cloudflare's Early Hints, once switched on for the zone (DEPLOY.md, "Early Hints"), keep that header by the page's
// ADDRESS alone - never its language or who asked - and send it, as a 103, to the next visitor of the address while their
// page is still being drawn. So what leaves the front is only what is the same for everyone:
//   - the site's own build files and pictures (/_next/static/, /site/, staff's /media/) and nothing else: Next also names
//     the first pictures of a page, and on My Account that is the rider's own photo;
//   - on a kept page, every stylesheet its head waits for, also when Next left them out (withStyles);
//   - never Home's photo: a picture in several widths cannot be chosen before the page is there, and a phone would
//     fetch the wrong one beside the right one (developer.chrome.com, "Early Hints", limitations). The page's head names
//     it first of all.
// And never a language's own font: the Arabic letters are named in the page itself (below).
//
// The Arabic face (IBM Plex Sans Arabic, --cs-font-ar in app/[locale]/layout.tsx) was asked for by nothing until the
// stylesheets were in and the text was laid out, so an Arabic or Urdu page showed its words in the phone's own face first
// and then moved. Its regular and bold files are named in the head of those pages alone - their addresses read from the
// deploy's own stylesheet, so no file name is written here - and the Latin faces are not asked for early there: the Arabic
// face has its own Latin letters and digits.

const NEUTRAL = /^<\/(?:_next\/static|site|media)\//;
const FONT = /;\s*as="?font"?/i;
/** A Link header's entries: a comma that starts another <address>. */
const entries = (link: string | null): string[] => (link || "").split(/,\s*(?=<)/).map((x) => x.trim()).filter(Boolean);

/** The Link header a page leaves with: the files that are the same for every visitor of the address; no font on an
 *  Arabic or Urdu page. Null when nothing is left. */
export function neutralLinks(link: string | null, arabic = false): string | null {
  return entries(link).filter((x) => NEUTRAL.test(x) && !(arabic && FONT.test(x))).join(", ") || null;
}

/** The stylesheets a page's head waits for, by address, in order. */
export function headStyles(html: string): string[] {
  const end = html.indexOf("</head>");
  const out: string[] = [];
  for (const [tag] of html.slice(0, end < 0 ? 0 : end).matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)) {
    const href = /\bhref="(\/_next\/static\/[^"?#]+\.css[^"]*)"/.exec(tag)?.[1];
    if (href && !out.includes(href)) out.push(href);
  }
  return out;
}

/** The Link header of a page kept for everyone: what the site sent, and each stylesheet of its head it does not name. */
export function withStyles(link: string | null, html: string): string | null {
  const have = entries(link);
  const more = headStyles(html).filter((href) => !have.some((x) => x.startsWith(`<${href}>`))).map((href) => `<${href}>; rel=preload; as="style"`);
  return [...have, ...more].join(", ") || null;
}

/** The weights an Arabic page draws first: its text and its headings. */
const WEIGHTS = [400, 700];

/** The Arabic letters' files named in one stylesheet (next/font's @font-face rules), the regular then the bold: the
 *  family is the one --cs-font-ar names there, the file the one whose unicode-range holds the Arabic block. Empty for a
 *  stylesheet without them. */
export function arabicFiles(css: string, href: string): string[] {
  const family = /--cs-font-ar:\s*["']?([^"',;}]+)/.exec(css)?.[1]?.trim();
  if (!family) return [];
  const found = new Map<number, string>();
  for (const [, face] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const say = (name: string) => new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]*)`).exec(face)?.[1].trim() ?? "";
    if (say("font-family").replace(/["']/g, "") !== family || !/U\+0?6(?:\?\?|00\b)/i.test(say("unicode-range"))) continue;
    const file = /url\(["']?([^"')]+\.woff2)/.exec(say("src"))?.[1];
    const [lo, hi = lo] = say("font-weight").split(/\s+/).map(Number); // one weight, or a variable face's range
    if (file) for (const w of WEIGHTS) if (w >= lo && w <= hi) found.set(w, new URL(file, `https://micromobility.sa${href}`).pathname);
  }
  return [...new Set(WEIGHTS.flatMap((w) => found.get(w) ?? []))];
}

/** The tags that ask for them, put in an Arabic page's head before its stylesheets. */
export const faceTags = (files: readonly string[]): string => files.map((f) => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin="anonymous">`).join("");

type Files = { fetch(req: Request): Promise<Response> };
type Notes = { match(k: string): Promise<Response | undefined>; put(k: string, r: Response): Promise<void> };
type Env = { ASSETS?: Files; CF_VERSION_METADATA?: { id?: string } };
const notes = (): Notes | null => {
  try { return ((globalThis as { caches?: { default?: Notes } }).caches?.default) ?? null; } catch { return null; }
};
const deployOf = (env: Env) => env.CF_VERSION_METADATA?.id || "local";
const noteKey = (deploy: string) => `https://page-cache.micromobility.sa/__arabic-face?v=${encodeURIComponent(deploy)}`;
// this deploy's answer, in this Worker instance's memory
let known: { deploy: string; files: string[] } | null = null;

/** The Arabic letters' files on this deploy: from memory, else the note the edge keeps; empty until a page's own
 *  stylesheets have been read (learnFaces), which costs no visitor a wait. */
export async function faceFiles(env: Env, cache: Notes | null = notes()): Promise<string[]> {
  const deploy = deployOf(env);
  if (known?.deploy === deploy) return known.files;
  try {
    const kept = await cache?.match(noteKey(deploy));
    const files = kept ? ((await kept.json()) as unknown) : null;
    if (!Array.isArray(files) || !files.every((f) => typeof f === "string" && /^\/_next\/static\/[\w./~-]+\.woff2$/.test(f))) return [];
    known = { deploy, files: files as string[] };
    return known.files;
  } catch { return []; }
}

/** Reads them from the stylesheets an Arabic page has just named, the first that holds them, and notes them for the next
 *  page: here and at the edge. */
export async function learnFaces(env: Env, sheets: readonly string[], cache: Notes | null = notes()): Promise<void> {
  const deploy = deployOf(env);
  if (!env.ASSETS || known?.deploy === deploy) return;
  for (const href of sheets) {
    try {
      const r = await env.ASSETS.fetch(new Request(`https://micromobility.sa${href}`));
      if (!r.ok) return; // the next page tries again
      const files = arabicFiles(await r.text(), href);
      if (!files.length) continue;
      known = { deploy, files };
      await cache?.put(noteKey(deploy), new Response(JSON.stringify(files), { headers: { "content-type": "application/json", "cache-control": "public, max-age=604800" } }));
      return;
    } catch { return; } // the next page tries again
  }
  if (sheets.length) known = { deploy, files: [] }; // none of them holds the face: not looked for again on every page
}

/** Tests only. */
export function forgetFaces(): void { known = null; }
