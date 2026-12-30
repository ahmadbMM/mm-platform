// The front of the site: everything a request meets before the site itself (Next, as OpenNext builds it) is asked.
// www.micromobility.sa moves to micromobility.sa, an address with a language in front moves to the page in that language
// (src/lib/lang-prefix.ts), a page that cannot differ between visitors is answered from the
// edge's copy (src/lib/page-cache.ts), staging marks every page as staging, a plain address names itself as
// canonical, each answer's scripts get a nonce of their own with the policy that asks for it (src/lib/csp-nonce.ts), and
// the session cookies go by the names a browser guards (src/lib/cookie-names.ts).
// `site(env)` is the site: in production and on staging a Worker of its own reached through a service
// binding (edge.js; the user, 2026-11-09: the first visit after a quiet spell took up to 2.5 s, most of it the 23 MB
// site starting on a cold machine even to send a kept copy - this front is small and starts at once), and in the
// preview the site in the same Worker (worker.js).
import { asksInArabic, plainCanonical, servePage } from "../src/lib/page-cache";
import { faceFiles, faceTags, learnFaces, neutralLinks } from "../src/lib/early-links";
import { apexTarget, movedStatus } from "../src/lib/canonical-host";
import { browserCookies, siteCookies } from "../src/lib/cookie-names";
import { langPrefixAnswer } from "../src/lib/lang-prefix";
import { strictPage } from "../src/lib/csp-nonce";
import { encrypted } from "../src/lib/hsts";
import { prefixTitles } from "../src/lib/staging";

// Staging (MM_ENV=staging): the same site on staging.micromobility.sa, behind Cloudflare Access. Nothing on it is for
// search engines, and every page title starts with "[Staging]" so a tab is never mistaken for the real site: the pages
// write it themselves (src/lib/staging.ts), so it stays once their script runs, and this adds it to any title that has
// not (the registration forms, a plain document) - never twice.
// The hand-deployed preview (MM_ENV=preview, wrangler.jsonc: a public workers.dev copy) is marked the same way.
const isStaging = (env) => env && (env.MM_ENV === "staging" || env.MM_ENV === "preview");

const isHtml = (res) => (res.headers.get("content-type") || "").includes("text/html");

// What a page asks for early (src/lib/early-links.ts): its Link header keeps only the files every visitor of the address
// is given, and an Arabic or Urdu page names the files of its letters in its head, before its first stylesheet - from
// `files`, this deploy's, known since its first Arabic page here was read. That first page (files empty) is sent as it
// is, and its stylesheets are read behind it. The page's own dir="rtl" decides, whatever the request seemed to ask for.
function early(res, env, ctx, arabic, files) {
  const link = res.headers.get("link");
  const neutral = neutralLinks(link, arabic);
  if (neutral === link && !arabic) return res;
  const out = new Response(res.body, res);
  if (neutral) out.headers.set("link", neutral);
  else out.headers.delete("link");
  if (!arabic) return out;
  let rtl = false, sheets = [];
  return new HTMLRewriter()
    .on("html", { element(el) { rtl = el.getAttribute("dir") === "rtl"; } })
    .on('link[rel="stylesheet"][href^="/_next/"]', {
      element(el) {
        if (rtl && !sheets.length && files.length) el.before(faceTags(files), { html: true });
        if (rtl) sheets.push(el.getAttribute("href"));
      },
    })
    .onDocument({ end() { if (sheets.length && !files.length) ctx.waitUntil(learnFaces(env, sheets)); } })
    .transform(out);
}

// A page on its way out, read through once for all of it. In production a page asked for at its plain address names that
// address as its canonical one (src/lib/page-cache.ts, plainCanonical); on staging its title says so; and its scripts get
// their nonce. The copy the edge keeps is untouched, so /club?lang=ar still names itself and no copy holds a nonce.
function dressed(request, env, res) {
  if (!isHtml(res)) return res;
  const staging = isStaging(env), canonical = staging ? null : plainCanonical(request), strict = strictPage(request, res, env?.STRICT_CSP);
  if (!staging && !canonical && !strict) return res;
  const page = new HTMLRewriter();
  if (canonical) page.on('link[rel="canonical"]', { element(el) { el.setAttribute("href", canonical); } });
  if (staging) page.on("title", prefixTitles());
  if (strict) for (const at of ["script", 'link[as="script"]', 'link[rel="modulepreload"]']) page.on(at, strict.mark);
  return page.transform(strict ? strict.res : res);
}

export function front(site) {
  return {
    fetch: async (request, env, ctx) => {
      // www.micromobility.sa moves to micromobility.sa, path and query kept (src/lib/canonical-host.ts),
      // before the edge's page copies are asked: they are kept without the host.
      const apex = apexTarget(request.url);
      if (apex) return Response.redirect(apex, movedStatus(request.method));
      // the Arabic letters' files are looked up beside the page, never before it
      const answer = async () => {
        const moved = langPrefixAnswer(request);
        if (moved) return moved;
        const arabic = asksInArabic(request);
        const [kept, files] = await Promise.all([servePage(siteCookies(request), env, ctx, site(env)), arabic ? faceFiles(env) : []]);
        return browserCookies(request, dressed(request, env, isHtml(kept) ? early(kept, env, ctx, arabic, files) : kept));
      };
      if (!isStaging(env)) return encrypted(request.url, await answer(), env?.HSTS_ALL);
      if (new URL(request.url).pathname === "/robots.txt") {
        return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
      }
      const res = await answer();
      const out = new Response(res.body, res);
      out.headers.set("X-Robots-Tag", "noindex, nofollow");
      return out;
    },
  };
}
