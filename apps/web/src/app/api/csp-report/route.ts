import { takeCspReport } from "@/lib/csp-report";
import { withinLimit } from "@/lib/rate-limit";

// POST /api/csp-report: what a visitor's browser refused by a page's Content-Security-Policy, or would refuse under the
// strict one (lib/security-headers.ts and lib/csp-nonce.ts name this address). Only this site's own pages are heard, 30
// a minute from a connection (lib/rate-limit.ts), and each refusal is a `csp-report` line in the Worker's log.
export async function POST(req: Request) {
  return takeCspReport(req, () => withinLimit(req, "csp-report"));
}
