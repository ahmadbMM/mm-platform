// The strict policy for scripts: a script runs only with this answer's nonce, or when a script that has it loads it
// ('strict-dynamic'), so markup that gets into a page once it is in the browser, and any on...= attribute, runs nothing.
//
// A nonce must be new on every answer, while a page is kept at the edge and given to everyone for a minute and more
// (lib/page-cache.ts). So the front Worker adds it as the page leaves, kept copy or fresh (edge/front.js): on every
// <script> of the page, with the policy that names it. The policy is made from the page's own (lib/security-headers.ts
// sends it), so an address added there is in this one too, on staging as well. What it does not stop is a script already
// in the HTML the site sends: that one gets the nonce like the rest, unless it is a file from an address the page's own
// policy does not name.
//
// Until the reports are quiet it only reports (Content-Security-Policy-Report-Only, heard by api/csp-report) and the
// page's own policy stays in force. STRICT_CSP, a variable of the front Worker set by hand as PAGE_CACHE is
// (lib/page-cache.ts), decides: "enforce" puts it in force in place of the page's own, "off" sends pages as they were
// before it (DEPLOY.md, "Content Security Policy").
//
// Cloudflare adds its Web Analytics beacon to a page after this Worker, with the nonce of the policy in force. While this
// one only reports there is none to copy, so it leaves 'strict-dynamic' out then: the page's own addresses count, the
// beacon's among them, and not every page view sends a report of it. The forms on their own (?classic=1) say "public" to
// caches, and an answer shared between visitors can have no nonce: they keep their own policy.

type Element = { getAttribute(name: string): string | null; setAttribute(name: string, value: string): void };
type Handler = { element(el: Element): void };

/** 144 random bits, as 24 letters. */
const newNonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));

/** The strict policy made from a page's own, and the addresses its scripts may come from; null when the page's own has
 *  no 'unsafe-inline' for scripts to take away. While it only reports it holds the rules for scripts alone, the page's own for a
 *  worker with them (without one a browser holds a worker to script-src, and reported the live map's, made from a blob:):
 *  the others are in force already, and would be reported twice. */
export function strictPolicy(own: string, nonce: string, enforce: boolean): { policy: string; sources: string[] } | null {
  const rules = own.split(";").map((d) => d.trim().split(/\s+/)).filter((d) => d[0]);
  const script = rules.find((d) => d[0] === "script-src");
  if (!script?.includes("'unsafe-inline'")) return null;
  const sources = script.slice(1).filter((s) => s !== "'unsafe-inline'" && s !== "'report-sample'");
  // in force, the addresses are for a browser that knows nonces but not 'strict-dynamic' (Safari before 15.4): the others
  // ignore them beside it
  const strict = [`script-src 'nonce-${nonce}' ${enforce ? "'strict-dynamic' " : ""}${sources.join(" ")} 'report-sample'`, "script-src-attr 'none'"];
  const policy = enforce
    ? rules.flatMap((d) => (d === script ? strict : [d.join(" ")]))
    : [...strict, ...rules.filter((d) => d[0] === "worker-src" || d[0] === "report-uri" || d[0] === "report-to").map((d) => d.join(" "))];
  return { policy: policy.join("; "), sources };
}

/** Whether a page's policy names the address a script comes from, as it is written in the page: the site itself, a host,
 *  or one file of a host. */
export function named(src: string, page: string, sources: string[]): boolean {
  if (/&(?!amp;)/.test(src)) return false; // spelt with other entities, a browser reads another address than this
  let at: URL;
  try { at = new URL(src.replaceAll("&amp;", "&"), page); } catch { return false; }
  if (at.origin === new URL(page).origin) return sources.includes("'self'");
  return sources.some((s) => {
    if (!s.startsWith("https://")) return false;
    const u = new URL(s);
    return u.origin === at.origin && (u.pathname === "/" || u.pathname === at.pathname);
  });
}

/** The page under the strict policy, and what puts the nonce on its scripts and on their preloads (HTMLRewriter's
 *  handler); null for an answer that is not to have it. */
export function strictPage(req: Request, res: Response, setting: unknown): { res: Response; mark: Handler } | null {
  if (setting === "off" || res.status === 304 || /\bpublic\b/i.test(res.headers.get("cache-control") || "")) return null;
  const enforce = setting === "enforce", nonce = newNonce();
  const strict = strictPolicy(res.headers.get("content-security-policy") || "", nonce, enforce);
  if (!strict) return null;
  const out = new Response(res.body, res);
  out.headers.set(enforce ? "content-security-policy" : "content-security-policy-report-only", strict.policy);
  // never answered "not modified": the new answer's nonce would be put beside the old page's
  out.headers.delete("etag");
  out.headers.delete("last-modified");
  const mark: Handler = {
    element(el) {
      // a script in the page has none of these; one inside a drawing (svg) names its file in the last two
      const from = ["src", "href", "xlink:href"].flatMap((a) => el.getAttribute(a) ?? []);
      if (from.every((address) => named(address, req.url, strict.sources))) el.setAttribute("nonce", nonce);
    },
  };
  return { res: out, mark };
}
