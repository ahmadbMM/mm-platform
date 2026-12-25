import { asLocale } from "@/lib/content";
import { xpFeed } from "@/lib/xp/kind-feed";
import { loadXp } from "@/lib/xp/load";

// GET /api/xp/feed?lang=ar: the kinds of ride anyone can book and their dates, each with its name, its price and its own
// address (lib/xp/kind-feed.ts), for a partner that shows them on Google (DEPLOY.md, "Google Maps and Things to do").
// Public and the same for everyone who asks, as the kinds' calendars are (api/xp/cal/<kind>): only what the pages
// themselves say to a signed-out visitor. Not found while the rebuilt Experiences are off or closed to visitors.
export async function GET(req: Request) {
  const locale = asLocale(new URL(req.url).searchParams.get("lang") ?? "en");
  const xp = await loadXp(locale);
  if (!xp || xp.closed) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  return Response.json(
    { lang: locale, currency: "SAR", timeZone: "Asia/Riyadh", kinds: xpFeed({ sessions: xp.sessions, names: xp.names, facts: xp.facts.kinds, locale }) },
    { headers: { "cache-control": "public, max-age=1800" } },
  );
}
