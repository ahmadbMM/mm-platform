// "Only encrypted connections": the browser keeps it a year for the address that said it (lib/security-headers.ts). HSTS_ALL, a
// variable of the front Worker set by hand as STRICT_CSP is, says it for every address under micromobility.sa too. Unset, nothing
// changes. It is on only when the owner has looked at each address there, mail's own among them: one that still answers
// without encryption is unreachable from every browser that heard it (DEPLOY.md, "Encrypted connections").
//
//   subdomains   every address below, for a year
//   preload      the same for two years, and the word the browsers' own list asks for before it takes the name; the name is put
//                on that list by hand, and leaves it only with a browser's later releases
const SAID: Record<string, string> = {
  subdomains: "max-age=31536000; includeSubDomains",
  preload: "max-age=63072000; includeSubDomains; preload",
};
/** The answer with HSTS_ALL's header in place of its own; as it was with the variable unset or anything else in it, and on
 *  any address but micromobility.sa itself. */
export function encrypted(url: string, res: Response, setting: unknown): Response {
  const said = typeof setting === "string" && Object.hasOwn(SAID, setting) ? SAID[setting] : undefined;
  if (!said || new URL(url).hostname !== "micromobility.sa") return res;
  const out = new Response(res.body, res);
  out.headers.set("strict-transport-security", said);
  return out;
}
