import { readRainWindows } from "@/lib/rain-warning-data";

// GET /api/rain: the rain warnings on now or still to come, as {w: [{f, u}]} (when each starts and ends, in milliseconds),
// for a page whose own are old (components/site/RainWarning.tsx): one kept at the edge for hours, or left open. The same
// for every visitor, with nobody's data in it, so a browser may keep an answer half a minute. Read through the site's one
// copy a minute (lib/rain-warning-data.ts), waiting for a fresh one when it is past its minute. A 503 when nothing could
// be read: the page keeps what it holds.
export const dynamic = "force-dynamic";

export async function GET() {
  const w = await readRainWindows(fetch, Date.now(), true);
  return new Response(JSON.stringify(w ? { w } : { ok: false }), {
    status: w ? 200 : 503,
    headers: { "content-type": "application/json", "cache-control": w ? "public, max-age=30" : "no-store" },
  });
}
