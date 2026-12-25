import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// next-intl's middleware imports "next/server" with no file extension, which Node's own module
// loader refuses. Letting Vite load next-intl instead is what lets proxy.test.ts run the real proxy.
// "@" is src/, as tsconfig.json has it: the page schemas import through it, and the i18n check
// reads every schema.
// A component a page fetches only when it draws it (XOnDemand.tsx, a next/dynamic of X) is X itself to the unit tests: they
// look for X in the page's tree, and draw it at once.
const SRC = fileURLToPath(new URL("./src", import.meta.url));
export default defineConfig({
  resolve: { alias: [{ find: /^@\/(.*)OnDemand$/, replacement: `${SRC}/$1` }, { find: "@", replacement: SRC }] },
  test: { server: { deps: { inline: ["next-intl"] } } },
});
