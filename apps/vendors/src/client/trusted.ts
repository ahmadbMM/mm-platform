// The page's policy (worker/headers.ts) lets text become HTML or a script's address only through the one Trusted Types
// policy named here, "mm", in the browsers that know the rule; the others get the text as before. The portal writes no
// HTML from text, so the policy makes one thing: the service worker's address.
type Factory = { createPolicy(name: string, rules: { createScriptURL(s: string): string }): { createScriptURL(s: string): unknown } };

/** The service worker's address. Typed as the text it holds: that is what TypeScript's own page types ask for. */
export function workerUrl(): string {
  const url = "/sw.js", factory = (globalThis as { trustedTypes?: Factory }).trustedTypes;
  const rules = { createScriptURL: (s: string) => { if (s !== url) throw new TypeError(`not a script of ours: ${s}`); return s; } };
  return (factory?.createPolicy("mm", rules).createScriptURL(url) ?? url) as string;
}
