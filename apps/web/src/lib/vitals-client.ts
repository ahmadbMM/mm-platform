import { onCLS, onINP, onLCP, type MetricWithAttribution } from "web-vitals/attribution";

// How fast the site is for the people using it, measured in their own browser with Google's web-vitals library: when a
// page's largest element was drawn (LCP), how long its slowest tap took to show (INP) and how much it jumped (CLS), each
// with the element and the script behind it. components/site/Vitals.tsx loads this after the page, for the part of
// the page loads it is set to (none yet), and /api/vitals writes what it sends to the site's log.
//
// One report as the page is first hidden (left, another app opened, the tab closed: the last moment a phone is sure to
// give a page), with a page view for each page of the visit: Chrome tells a move inside the site apart, and a page
// brought back whole by Back is a view of its own. What changes in a view after its report is not sent again, so a page
// view is one line in the log. No cookie is written, and of an address only the path is sent, never its query (a
// one-time code, an email address typed into a link).

type View = Record<string, string | number | string[]>;
/** The most page views one report holds (lib/vitals.ts reads no more). */
const MAX_VIEWS = 20;
const views = new Map<string, View>();
const sent = new Set<string>();
let opened = "/";

/** A script by its file, without its query; code written into the page itself carries the page's own address. */
function scriptOf(url: string): string {
  try {
    const u = new URL(url, location.href);
    return /\.m?js$/.test(u.pathname) ? (u.origin === location.origin ? "" : u.host) + u.pathname : "inline";
  } catch { return ""; }
}

// Why Back drew this page again instead of bringing it back whole (Chrome's notRestoredReasons), its frames' reasons too.
type NotRestored = { reasons?: { reason?: string }[] | null; children?: NotRestored[] | null } | null | undefined;
const whyNot = (n: NotRestored): string[] => (n ? [...(n.reasons ?? []).map((r) => r.reason ?? ""), ...(n.children ?? []).flatMap(whyNot)] : []);

/** The page view a number belongs to, or null when it was reported already. */
function viewOf(m: MetricWithAttribution): View | null {
  const key = `${m.navigationId}:${m.navigationStartTime ?? 0}`; // a page brought back whole keeps its id, not its start
  const had = views.get(key);
  if (had) return had;
  if (sent.has(key) || views.size >= MAX_VIEWS) return null;
  const v: View = { path: /^https?:/.test(m.navigationURL ?? "") ? new URL(m.navigationURL as string).pathname : opened, nav: m.navigationType };
  if (m.navigationType === "back-forward") {
    const entry = performance.getEntriesByType("navigation")[0] as unknown as { notRestoredReasons?: NotRestored } | undefined;
    const why = [...new Set(whyNot(entry?.notRestoredReasons))].filter(Boolean);
    if (why.length) v.bfcache = why;
  }
  views.set(key, v);
  return v;
}

function send(): void {
  const list = [...views.values()];
  for (const k of views.keys()) sent.add(k);
  views.clear();
  if (!list.length) return;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  try {
    navigator.sendBeacon("/api/vitals", new Blob([JSON.stringify({ lang: document.documentElement.lang, mem, views: list })], { type: "text/plain;charset=UTF-8" }));
  } catch { /* never in the visitor's way */ }
}

/** Starts measuring; once a page load. What happened before it was called is counted too (the browser keeps it). */
export function measure(): void {
  opened = location.pathname;
  const opts = { reportSoftNavs: true };
  onLCP((m) => {
    const a = m.attribution;
    Object.assign(viewOf(m) ?? {}, { lcp: m.value, lcp_el: a.target ?? "", lcp_ttfb: a.timeToFirstByte, lcp_wait: a.resourceLoadDelay, lcp_load: a.resourceLoadDuration, lcp_draw: a.elementRenderDelay });
  }, opts);
  onINP((m) => {
    const a = m.attribution;
    Object.assign(viewOf(m) ?? {}, { inp: m.value, inp_el: a.interactionTarget ?? "", inp_wait: a.inputDelay, inp_run: a.processingDuration, inp_draw: a.presentationDelay, inp_script: a.longestScript ? scriptOf(a.longestScript.entry.sourceURL) : "" });
  }, opts);
  onCLS((m) => { Object.assign(viewOf(m) ?? {}, { cls: m.value, cls_el: m.attribution.largestShiftTarget ?? "" }); }, opts);
  // after the library's own listener, which gives the last numbers as the page is hidden (it listens on the window, first).
  // Not pagehide: that comes before it.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(); });
}
