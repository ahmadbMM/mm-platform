// Writes the sum of the no-connection page's files (public/offline/) into public/sw.js, so a phone that keeps them takes the
// new ones. Run it after any change to them: node scripts/offline-mark.mjs (src/lib/__tests__/offline.test.ts checks it).
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));
export function offlineMark() {
  const sum = createHash("sha256");
  for (const f of readdirSync(`${PUBLIC}offline`).sort()) sum.update(`${f}\n`).update(readFileSync(`${PUBLIC}offline/${f}`));
  return sum.digest("hex").slice(0, 10);
}
if (import.meta.url === pathToFileURL(resolve(process.argv[1] || "")).href) {
  const was = readFileSync(`${PUBLIC}sw.js`, "utf8"), now = was.replace(/const MARK = "[^"]*"/, `const MARK = "${offlineMark()}"`);
  if (now !== was) writeFileSync(`${PUBLIC}sw.js`, now);
  console.log(now === was ? "offline-mark: sw.js has the files' sum already" : `offline-mark: sw.js now says ${offlineMark()}`);
}
