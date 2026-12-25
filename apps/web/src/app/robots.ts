import type { MetadataRoute } from "next";
import { isComingSoon, loadSiteContent, siteCanOpen } from "@/lib/site";
import { SITE_URL } from "@/lib/seo";

// Search engines stay out while the site is Coming Soon (the launch package ships the same
// Disallow: / until launch day). Once it is open they read everything but the API, and are pointed at the sitemap.
// The staff preview and a visitor's own account and bookings are NOT blocked here: those pages say noindex themselves,
// and a crawler kept out of them would never read it (a blocked address that is linked can still be listed bare), as
// the portals' robots.txt says of theirs.
// Read on every request: built once, it kept the Coming Soon "Disallow: /" after launch until the
// next deploy.
export const dynamic = "force-dynamic";

const OPEN = { allow: "/", disallow: ["/api/"] };
// The crawlers that find and cite pages for a search or for someone's question, let in by name: a crawler obeys the group
// that names it before the "*" one, so a line added for everyone (Cloudflare can put its own in front of this file) does
// not shut them out by accident. The same private paths as everyone's. Crawlers that collect text for training are not
// mentioned: that is the owner's to decide.
const SEARCH_CRAWLERS = ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User"];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const closed = siteCanOpen() ? isComingSoon(await loadSiteContent()) : true;
  return closed
    ? { rules: { userAgent: "*", disallow: "/" } }
    : {
        rules: [{ userAgent: "*", ...OPEN }, { userAgent: SEARCH_CRAWLERS, ...OPEN }],
        sitemap: `${SITE_URL}/sitemap.xml`,
      };
}
