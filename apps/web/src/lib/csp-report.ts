import { readCapped } from "./capped-body";

// What a browser refused by a page's Content-Security-Policy, as it reports it (lib/security-headers.ts: report-uri and
// report-to). Each refusal is one `csp-report` line in the Worker's log, where Workers Logs keeps it, beside the page
// errors (api/log-error); it is never stored anywhere else. The booking app hears its own pages the same way (its
// functions/api/csp-report.js), and the volunteer and vendor portals' Workers take theirs through this file
// (apps/*/src/worker/app.ts), so nothing here may need Next.
//
// The answer is an empty 204 whatever comes, since a browser sends a refused report again. An address is logged without
// its query or fragment: a page's can carry a one-time code (api/log-error says the same).

/** The most of a body that is read: several reports can come in one, each with the whole policy in it. */
export const CSP_REPORT_MAX = 64 * 1024;
const LINES = 5; // of one body

/** Only this host's own pages report here. The browser says so (Sec-Fetch-Site) or names the page's origin. A Chrome from
 *  before 134, and an app's browser of that age, sends the newer kind of report with neither; no other site's page can
 *  send that type without this host's leave (CORS), so one with neither is heard, and must be about a page of this host. */
export function ownReport(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site !== null) return site === "same-origin";
  const origin = req.headers.get("origin");
  if (origin !== null) { try { return origin === new URL(req.url).origin; } catch { return false; } }
  return (req.headers.get("content-type") || "").toLowerCase().startsWith("application/reports+json");
}

/** One refusal: the page it was on, the directive, what was refused and from where, the script's first characters, and
 *  whether it was refused ("enforce") or only would have been ("report"). */
export type Violation = { page: string; directive: string; blocked: string; at: string; sample: string; mode: string };

type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => !!v && typeof v === "object" && !Array.isArray(v);
/** The first of these names that holds something: the two kinds of report name the same things differently. */
function field(r: Fields, max: number, ...names: string[]): string {
  for (const n of names) { const v = r[n]; if ((typeof v === "string" && v) || typeof v === "number") return String(v).slice(0, max); }
  return "";
}
const parsed = (address: string) => { try { return new URL(address); } catch { return null; } };
const hostOf = (address: string) => parsed(address)?.host ?? "";
/** An address as the log has it: without its query or fragment, and without the ":443" Safari writes. What is no
 *  address ("inline", "eval", "data") stays as it is. */
function place(address: string): string {
  const u = parsed(address);
  return (u && /^https?:$/.test(u.protocol) ? u.origin + u.pathname : address.split(/[?#]/)[0]).slice(0, 200);
}

const EXTENSION = /^(?:[a-z-]+-extension|webkit-masked-url):/i;
// Not the page's doing: a browser extension's script, and what Facebook's and Instagram's own browsers put into a page.
const outside = (v: Violation) => EXTENSION.test(v.at) || EXTENSION.test(v.blocked) || hostOf(v.blocked) === "connect.facebook.net" || /^iabjs/.test(v.at);

/** The refusals a body tells of, about this host's pages, each once. A body is a list of them (Chrome's), one alone
 *  (Safari's), or the older kind's one object (csp-report). */
export function violations(body: string, host: string): Violation[] {
  let doc: unknown;
  try { doc = JSON.parse(body); } catch { return []; }
  const seen = new Map<string, Violation>();
  for (const item of Array.isArray(doc) ? (doc as unknown[]) : [doc]) {
    if (!isFields(item) || (item.type !== undefined && item.type !== "csp-violation")) continue;
    const r = isFields(item["csp-report"]) ? item["csp-report"] : isFields(item.body) ? item.body : item;
    const page = field(r, 2000, "documentURL", "document-uri");
    const from = place(field(r, 2000, "sourceFile", "source-file"));
    const v: Violation = {
      page: place(page),
      directive: field(r, 60, "effectiveDirective", "effective-directive", "violatedDirective", "violated-directive"),
      blocked: place(field(r, 2000, "blockedURL", "blocked-uri")),
      at: from && `${from}:${field(r, 12, "lineNumber", "line-number")}`,
      sample: field(r, 80, "sample", "script-sample"),
      mode: field(r, 12, "disposition"),
    };
    if ((!v.directive && !v.blocked) || hostOf(page) !== host || outside(v)) continue;
    seen.set(JSON.stringify(v), v);
  }
  return [...seen.values()];
}

/** The whole of a report's route: heard from this host's own pages, within the connection's requests for the minute
 *  (`within`, the caller's limiter), and logged. */
export async function takeCspReport(req: Request, within: () => Promise<boolean>): Promise<Response> {
  if (ownReport(req) && (await within())) {
    const raw = await readCapped(req, CSP_REPORT_MAX);
    if (!raw) console.warn(JSON.stringify({ kind: "csp-report", skipped: `a body over ${CSP_REPORT_MAX} bytes` }));
    else {
      const ua = (req.headers.get("user-agent") || "").slice(0, 160);
      for (const v of violations(new TextDecoder().decode(raw), new URL(req.url).host).slice(0, LINES)) console.warn(JSON.stringify({ kind: "csp-report", ...v, ua }));
    }
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
