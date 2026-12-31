// Builds dist/, the files the Worker serves (wrangler.jsonc "assets"):
//   index.html, 404.html, robots.txt,     copied from static/ (404.html: every address the portal
//   favicon.png, icon-192/512.png,        does not have, wrangler.jsonc not_found_handling; offline.html: any address
//   offline.html, manifest.webmanifest    but the portal's own without a connection, sw.js; the icons: apps/web
//                                         scripts/make-icons.mjs)
//   .well-known/security.txt              where to report a security problem (its date is checked by the website's
//                                         security-txt.test.ts)
//   site/                                 the website's logos (copied from apps/web/public/site
//                                         and apps/web/src/app/icon.png; never fetched from it)
//   app.css                               @mm/design-tokens' tokens.css + static/app.css
//   app.js                                src/client/main.ts bundled by esbuild (ES2022, minified)
//   sw.js                                 the service worker (static/sw.js): the page kept for a load without a
//                                         connection; its CACHE and SHELL are written here from what was built
//   fonts/                                Space Grotesk + IBM Plex Sans Arabic, the website's two faces (self-hosted:
//                                         the page's CSP allows nothing from elsewhere)
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const dist = join(root, "dist");
const require = createRequire(import.meta.url);

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "fonts"), { recursive: true });
mkdirSync(join(dist, "site"), { recursive: true });

for (const f of ["index.html", "404.html", "robots.txt", "favicon.png", "favicon.ico", "offline.html", "manifest.webmanifest", "icon-192.png", "icon-512.png"]) copyFileSync(join(root, "static", f), join(dist, f));
for (const f of ["logo-mark-dark.png", "logo-dark.png", "brand-wordmark.png"]) copyFileSync(join(root, "static", "site", f), join(dist, "site", f));
mkdirSync(join(dist, ".well-known"), { recursive: true });
copyFileSync(join(root, "static", ".well-known", "security.txt"), join(dist, ".well-known", "security.txt"));

const tokens = readFileSync(require.resolve("@mm/design-tokens/tokens.css"), "utf8");
writeFileSync(join(dist, "app.css"), `${tokens}\n${readFileSync(join(root, "static", "app.css"), "utf8")}`);

const fonts = [
  ["@fontsource/space-grotesk", "space-grotesk-latin-400-normal.woff2", "space-grotesk-latin-400.woff2"],
  ["@fontsource/space-grotesk", "space-grotesk-latin-500-normal.woff2", "space-grotesk-latin-500.woff2"],
  ["@fontsource/space-grotesk", "space-grotesk-latin-700-normal.woff2", "space-grotesk-latin-700.woff2"],
  ["@fontsource/ibm-plex-sans-arabic", "ibm-plex-sans-arabic-arabic-400-normal.woff2", "ibm-plex-sans-arabic-arabic-400.woff2"],
  ["@fontsource/ibm-plex-sans-arabic", "ibm-plex-sans-arabic-arabic-500-normal.woff2", "ibm-plex-sans-arabic-arabic-500.woff2"],
  ["@fontsource/ibm-plex-sans-arabic", "ibm-plex-sans-arabic-arabic-600-normal.woff2", "ibm-plex-sans-arabic-arabic-600.woff2"],
  ["@fontsource/ibm-plex-sans-arabic", "ibm-plex-sans-arabic-arabic-700-normal.woff2", "ibm-plex-sans-arabic-arabic-700.woff2"],
];
for (const [pkg, file, out] of fonts) {
  const dir = dirname(require.resolve(`${pkg}/package.json`));
  copyFileSync(join(dir, "files", file), join(dist, "fonts", out));
}

await build({
  entryPoints: [join(root, "src/client/main.ts")],
  outfile: join(dist, "app.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  sourcemap: false,
  legalComments: "none",
  logLevel: "warning",
});

// The service worker's cache is named by what it keeps, so each release starts its own and the last one is dropped.
const shell = ["/", "/app.js", "/app.css", "/offline.html", "/manifest.webmanifest", "/favicon.png", "/icon-192.png", "/site/logo-mark-dark.png", "/site/logo-dark.png", ...fonts.map(([, , out]) => `/fonts/${out}`)];
const sw = readFileSync(join(root, "static", "sw.js"), "utf8");
if (!sw.includes('const CACHE = "mmx-dev";') || !sw.includes('const SHELL = ["/"];')) throw new Error("vendors: sw.js no longer has its CACHE and SHELL lines");
const kept = createHash("sha256");
for (const f of ["index.html", "offline.html", "app.js", "app.css", "icon-192.png"]) kept.update(readFileSync(join(dist, f)));
kept.update(sw);
writeFileSync(join(dist, "sw.js"), sw
  .replace('const CACHE = "mmx-dev";', `const CACHE = "mmx-${kept.digest("hex").slice(0, 12)}";`)
  .replace('const SHELL = ["/"];', `const SHELL = ${JSON.stringify(shell)};`));

console.log("vendors: dist/ built");
