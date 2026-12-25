import { readFileSync } from "node:fs";

// The stylesheets name the site's colours and sizes by the shared tokens (packages/design-tokens, --mm-...). A test of a
// contrast, or of a rule's colour, needs what the browser draws: `drawn` puts each token's value back in its place, a
// colour written as the stylesheets write one (lower case, #fff).
const TOKENS = new Map([...readFileSync(new URL("../../../../../packages/design-tokens/tokens.css", import.meta.url), "utf8").matchAll(/(--mm-[\w-]+): ([^;]+);/g)]
  .map((m) => [m[1], m[2].replace(/#[0-9A-F]{6}/g, (h) => h.toLowerCase().replace(/^#(.)\1(.)\2(.)\3$/, "#$1$2$3"))] as const));

export const drawn = (css: string): string => css.replace(/var\((--mm-[\w-]+)\)/g, (as, name: string) => TOKENS.get(name) ?? as);

/** A stylesheet beside the test that asks (`new URL(path, import.meta.url)`), as the browser draws it. */
export const drawnCss = (at: URL): string => drawn(readFileSync(at, "utf8"));
