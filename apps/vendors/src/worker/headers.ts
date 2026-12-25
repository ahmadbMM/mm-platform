// The headers every answer carries. The page's script, styles and fonts are the Worker's own files,
// and the database is reached through /api only. The one thing from elsewhere is Cloudflare Web
// Analytics (named in the Privacy Notice): Cloudflare adds its beacon to the page on this zone, and
// the policy refused it on every load, so its script and its reports are allowed. No inline script
// or style anywhere, so the policy needs no 'unsafe-inline'.

export const CSP = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://cloudflareinsights.com",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  // text becomes HTML or a script's address only through the page's one named policy (client/trusted.ts)
  "require-trusted-types-for 'script'",
  "trusted-types mm",
  "report-uri /api/csp-report",
  "report-to csp",
].join("; ");

export const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": CSP,
  // where report-to sends what a browser refused (app.ts, /api/csp-report)
  "Reporting-Endpoints": 'csp="/api/csp-report"',
  // No includeSubDomains: one host (vendors.micromobility.sa) must not decide for its siblings.
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  // no other address may load the portal's answers; its pictures keep the browser's default (secure below)
  "Cross-Origin-Resource-Policy": "same-origin",
  // A private portal: never in a search engine.
  "X-Robots-Tag": "noindex, nofollow",
};

/** A copy of the response with the security headers on it. */
export function secure(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  if (/^image\//i.test(out.headers.get("Content-Type") ?? "")) out.headers.delete("Cross-Origin-Resource-Policy");
  return out;
}
