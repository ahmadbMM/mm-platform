import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
// The site's security headers (the proxy sends them too, on the forms' pages of the website).
import { SECURITY_HEADERS } from "./src/lib/security-headers";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const config: NextConfig = {
  poweredByHeader: false,
  // A page a link fetched ahead (src/lib/ahead.ts) is used for half a minute, Next's shortest, not its five: a date's
  // places are never said much older than the edge's own minute (src/lib/page-cache.ts LIVE).
  experimental: { staleTimes: { static: 30 } },
  async redirects() {
    // The NFC stickers on the fleet hold micromobility.sa/b/42 and must keep working forever; the
    // page itself moved to /bikes/42 (2026-09-27, with the bike catalogue). Permanent, so a phone
    // that has tapped once keeps the new address.
    // Password managers (Chrome, Safari, 1Password) open /.well-known/change-password when they flag a weak or reused
    // password (W3C "A Well-Known URL for Changing Passwords"): it leads to the account's password page, which asks
    // the visitor to sign in first. Not permanent, so the page can move.
    return [
      { source: "/b/:code(\\d{1,6})", destination: "/bikes/:code", permanent: true },
      { source: "/.well-known/change-password", destination: "/account/password", permanent: false },
    ];
  },
  async rewrites() {
    // The home-screen icon is src/app/apple-icon.png (scripts/make-icons.mjs), which Next names in
    // every page's head; iPhones and crawlers also ask for it at the old fixed addresses.
    return [
      { source: "/apple-touch-icon.png", destination: "/apple-icon.png" },
      { source: "/apple-touch-icon-precomposed.png", destination: "/apple-icon.png" },
      // Apple Pay on the web: the domain association file Moyasar hands out, at the exact address Apple asks
      // for, with no extension and no redirect (app/api/pay/apple-domain).
      { source: "/.well-known/apple-developer-merchantid-domain-association", destination: "/api/pay/apple-domain" },
    ];
  },
  async headers() {
    // Every page and API answer but the forms' addresses below, whose own pages (?classic=1) send their own headers
    // (src/forms/headers.ts). The website's pages at those addresses get these from the proxy (proxy.ts): a rule
    // here that tells them apart by the query (`missing`) works under `next start` but not on Cloudflare, where the
    // two pages went out with no security headers at all (2026-11-09).
    return [{ source: "/((?!petromin$|community/registration$|saturday$|lockers$|farmhouse$).*)", headers: SECURITY_HEADERS }];
  },
};

export default withNextIntl(config);
