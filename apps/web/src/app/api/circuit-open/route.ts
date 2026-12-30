import { loadSiteContent } from "@/lib/site";
import { circuitOpen } from "@/lib/xp/circuit-open";

// GET /api/circuit-open: whether a circuit night can be booked now, as {open: boolean}, for the community form's page
// (components/forms/CommunitySiteForm.tsx). The page itself is kept at the edge for hours (lib/page-cache.ts), and places
// go in minutes, so the form asks as it opens. The same for every visitor, with nobody's data in it: a browser may keep an
// answer half a minute, and the dates are read through the site's one copy a minute (lib/rides.ts).
export const dynamic = "force-dynamic";

export async function GET() {
  const open = await circuitOpen(await loadSiteContent());
  return new Response(JSON.stringify({ open }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=30" } });
}
