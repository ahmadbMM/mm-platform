// The page's policy (worker/headers.ts) lets text become HTML or a script's address only through the one Trusted Types
// policy named here, "mm", in the browsers that know the rule; the others get the text as before. It makes two things:
// the certificate's page, which fillCert (certs.ts) escapes every value of, and the address of a script of our own.
type Policy = { createHTML(s: string): unknown; createScriptURL(s: string): unknown };
type Factory = { createPolicy(name: string, rules: { createHTML(s: string): string; createScriptURL(s: string): string }): Policy };

/** The only scripts the page starts by address: the service worker, and jsQR for a phone with no QR reader of its own. */
const SCRIPTS = ["/sw.js", "/vendor/jsqr-1.4.0.min.js"] as const;

let made: Policy | null = null;
function policy(): Policy | null {
  const factory = (globalThis as { trustedTypes?: Factory }).trustedTypes;
  made ??= factory?.createPolicy("mm", {
    createHTML: (s) => s,
    createScriptURL: (s) => { if (!(SCRIPTS as readonly string[]).includes(s)) throw new TypeError(`not a script of ours: ${s}`); return s; },
  }) ?? null;
  return made;
}
// Typed as the text they hold: that is what TypeScript's own page types ask for.
/** The filled certificate, for its window. Never anything whose values were not escaped first. */
export const certHtml = (filled: string): string => (policy()?.createHTML(filled) ?? filled) as string;
export const ownScript = (url: (typeof SCRIPTS)[number]): string => (policy()?.createScriptURL(url) ?? url) as string;
