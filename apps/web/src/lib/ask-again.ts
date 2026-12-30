// The site's own Worker sometimes refuses a request outright (found 2026-12-30: 4 in 10 of the pages the edge had no copy
// of, on micromobility.sa). Cloudflare stops a Worker that is over its limits (DEPLOY.md, "Limits") and answers for it: a
// 503 with nothing in it, not even a content type, and the visitor sat before the browser's own blank error page. On
// staging the same thing reaches the front as an error thrown. Another try a moment later is answered as a rule, so the
// front (edge.js) asks again, a few times and quickly, before anyone is told that something went wrong.
//
// Reads alone (GET, HEAD): a form sent or a place booked may have been done before the Worker was stopped, and is never
// sent twice. An answer the site itself wrote, a 503 of its own among them, always has a content type and is passed on.
type Site = { fetch(request: Request): Promise<Response> };

/** The pauses between the tries, in ms (each made a little longer or shorter, so a crowd does not return as one). A
 *  refusal comes back within about 30 ms, so all of them together are under two seconds. */
export const PAUSES = [30, 60, 120, 200, 300, 400, 500] as const;
/** How many times the site was asked, on an answer that took more than one. */
export const ASKED = "x-mm-asked";

/** Cloudflare's answer in place of the Worker's: a 503 with no body and no content type. */
export const refused = (res: Response): boolean => res.status === 503 && !res.headers.get("content-type");

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms * (0.6 + Math.random() * 0.8)));

/** The site, asked again when it refuses or throws. When every try fails the last one stands, refusal or error: a page
 *  then gets the copy in hand or the "try again in a moment" page (lib/page-cache.ts). */
export function askAgain(site: Site, wait: (ms: number) => Promise<void> = pause): Site {
  return {
    async fetch(request) {
      if (request.method !== "GET" && request.method !== "HEAD") return site.fetch(request);
      for (let asked = 1; ; asked++) {
        const last = asked > PAUSES.length || request.signal?.aborted;
        try {
          const res = await site.fetch(new Request(request));
          if (last || !refused(res)) {
            if (asked === 1) return res;
            const out = new Response(res.body, res);
            out.headers.set(ASKED, String(asked));
            return out;
          }
        } catch (e) {
          if (last) throw e;
        }
        await wait(PAUSES[asked - 1]);
      }
    },
  };
}
