// A read answered from the account's cookie is for this site's own pages (and a link somebody follows): a request another
// site's page makes behind the visitor's back - a fetch, an <img>, a <script>, a prefetch - is refused before anything is
// read. The browser says where a request comes from in Sec-Fetch-Site; our own addresses under micromobility.sa are
// "same-site" and pass, a followed link or an address typed is a navigation and passes, and a browser too old to say
// (no header) passes as before. The cookie's SameSite=Lax keeps it off such requests already: this is the second lock.
// First line of every GET under app/api/account and app/api/booking that reads the cookie (cross-site.test.ts holds them
// to it); the writes check the Origin header (lib/account-core.ts sameOrigin).

/** The refusal (403) for another site's request that is no navigation, or null to go on. */
export function crossSiteRead(req: Request): Response | null {
  if (req.headers.get("sec-fetch-site") !== "cross-site") return null;
  // <object> and <embed> say "navigate" too, but no one followed a link
  if (req.headers.get("sec-fetch-mode") === "navigate" && !/^(object|embed)$/.test(req.headers.get("sec-fetch-dest") ?? "")) return null;
  return new Response(JSON.stringify({ ok: false, error: "origin" }), { status: 403, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
