import { sameOrigin } from "@/lib/account-core";
import { readCapped } from "@/lib/capped-body";
import { withinLimit } from "@/lib/rate-limit";
import { vitalsLines } from "@/lib/vitals";

// How fast the site was for a visitor: their browser reports here once, as the page is left (lib/vitals-client.ts, off
// until components/site/Vitals.tsx SHARE says otherwise). Written to the Worker's log like a page's failure (/api/log-error) and nowhere else, as one line a
// page view, for the dashboard to count (DEPLOY.md, "Monitoring"). The line is an object, not text: Workers Logs indexes
// its fields. The request's cookies are never read: what a line may say, and what it leaves out, is lib/vitals.ts.
const none = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return none(403);
  if (!(await withinLimit(req, "vitals"))) return none(429);
  const raw = await readCapped(req, 16_384);
  if (!raw) return none(413);
  let body: unknown = null;
  try { body = JSON.parse(new TextDecoder().decode(raw)); } catch { /* not a report: 400 below */ }
  const lines = vitalsLines(body, req.headers.get("user-agent") ?? "", req.headers.get("cf-ipcountry") ?? "");
  if (!lines.length) return none(400);
  for (const line of lines) console.log(line);
  return none(204);
}
