// Photos staff upload in the staff page live in Supabase Storage (bucket "site"). The site shows
// them from here, so Cloudflare's edge keeps a copy and the database's egress is paid once per
// photo per location and day, not once per visitor. Upload names are unique, so a copy never goes
// stale - but a photo staff delete (a rider asking to be taken off the gallery, PDPL) must stop
// being served: the edge keeps a copy for a day and a browser for an hour (then uses it while it
// asks again), where both once kept it for a year.
//
// ?w=640 or ?w=1280 asks for the smaller WebP copy the staff page saves beside a photo it uploads
// (<name>.w640.webp); a photo uploaded before those copies existed is answered with itself. That
// fallback costs a round trip every time: the storage answers a missing copy with 400, which
// Cloudflare does not cache. To do, in the booking app's staff page (never from here - this route
// only reads): back-fill the two copies for the photos uploaded before 2026-09-27, so every ?w=
// request is answered from the edge.
//
// Only pictures and PDFs are served: raster images (a model's photos, a category's cover) and the
// catalogue's spec sheets. Never SVG: an SVG is a document that can carry script, and served inline
// from the site's own address it would run as the site. The type is the storage's own, never
// guessed from the name (nosniff). The one exception is a route's GPX file (Routes > GPX file,
// "a file uploaded to the site"): the storage names it anything from application/gpx+xml to
// application/octet-stream, so a .gpx is always handed over as a download, never opened as a page
// (GPX is XML, which a browser would render - and an XHTML script in it would run as the site). Eight seconds per fetch: past that the answer is a 504 nobody
// keeps, not a Worker hanging on a slow bucket.
// The "do all" build (2026-11-18, P09): ?w=320 for a thumbnail and ?w=1600 for a large sharp screen as well. Until the
// staff page saves those two copies too, each is answered with the nearest copy it does save (320 -> 640, 1600 -> 1280),
// then the photo itself, so nothing gets heavier than before.
const WIDTHS = new Set(["320", "640", "1280", "1600"]);
const NEAREST: Record<string, string> = { "320": "640", "1600": "1280" };
const TIMEOUT_MS = 8000;
const SERVED = /^(?:image\/(?!svg)[a-z0-9.+-]+|application\/pdf)\b/i;
/** How long Cloudflare's edge keeps a file fetched from the bucket: a day. */
const EDGE_TTL_S = 86400;
/** What a browser is told: an hour, then the copy it has while it asks again (up to a day). */
const MEDIA_CACHE = "public, max-age=3600, stale-while-revalidate=86400";

/** One fetch from the bucket, kept at the edge for a day; null when it was unreachable or slow. */
async function fromStorage(url: string): Promise<Response | null> {
  const init: RequestInit & { cf?: Record<string, unknown> } = { cf: { cacheTtl: EDGE_TTL_S, cacheEverything: true }, signal: AbortSignal.timeout(TIMEOUT_MS) };
  try {
    return await fetch(url, init as RequestInit);
  } catch {
    return null;
  }
}

/** True when the browser's copy is still the file: its If-None-Match names the file's ETag (weak or strong, one of a
 *  list, or *), or, with no ETag asked about, the file is no newer than its If-Modified-Since. */
function notChanged(req: Request, etag: string | null, modified: string | null): boolean {
  const weak = (t: string) => t.trim().replace(/^W\//, "");
  const inm = req.headers.get("if-none-match");
  if (inm != null) return !!etag && (inm.trim() === "*" || inm.split(",").some((t) => weak(t) === weak(etag)));
  const since = Date.parse(req.headers.get("if-modified-since") ?? ""), at = Date.parse(modified ?? "");
  return Number.isFinite(since) && Number.isFinite(at) && at <= since;
}

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const rel = path.join("/");
  if (!/^[a-z0-9_-]+(\/[A-Za-z0-9_.-]+)+$/.test(rel) || rel.includes("..")) return new Response("Not found", { status: 404 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return new Response("Not found", { status: 404 });
  const base = `${url}/storage/v1/object/public/site/`;
  const w = new URL(req.url).searchParams.get("w") ?? "";
  const small = WIDTHS.has(w) && /\.(jpe?g|png|webp)$/i.test(rel) ? rel.replace(/\.(jpe?g|png|webp)$/i, `.w${w}.webp`) : "";
  let res = small ? await fromStorage(base + small) : null;
  if (small && (!res || !res.ok) && NEAREST[w]) res = await fromStorage(base + rel.replace(/\.(jpe?g|png|webp)$/i, `.w${NEAREST[w]}.webp`));
  // A PNG narrower than 1280 px has no 1280 copy (the staff page never makes one larger than the
  // photo), so ?w=1280 used to send the whole PNG - 1.8 MB for Home's "Ride with us" card. Its 640
  // copy is sent instead: a little softer on a sharp screen, a twentieth of the weight.
  if (small && (!res || !res.ok) && (w === "1280" || w === "1600") && /\.png$/i.test(rel)) res = await fromStorage(base + rel.replace(/\.png$/i, ".w640.webp"));
  if (!res || !res.ok) res = await fromStorage(base + rel);
  if (!res) return new Response("The photo could not be fetched", { status: 504, headers: { "cache-control": "no-store" } });
  // Only the storage's own "no such file" (404, or its 400) is a missing photo, kept for a minute. Anything else it
  // refuses with (a 5xx, 429, a quota's refusal) is its trouble, not the photo's: 502, and nothing keeps it.
  if (!res.ok) {
    if (res.status === 404 || res.status === 400) return new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=60" } });
    return new Response("The photo could not be fetched", { status: 502, headers: { "cache-control": "no-store" } });
  }
  const type = res.headers.get("content-type") || "application/octet-stream";
  const gpx = /\.gpx$/i.test(rel) && !small;
  if (!gpx && !SERVED.test(type)) return new Response("Not found", { status: 404 });
  // The storage's own validators go with the file, so a browser whose hour has passed asks "has it changed?" and is
  // answered 304 with no body, where it used to download the whole photo again. Compared here, against the copy the edge
  // keeps: the question is never passed on to the storage, so the smaller-copy fallback above stays as it is.
  const etag = res.headers.get("etag"), modified = res.headers.get("last-modified");
  const kept: Record<string, string> = { ...(etag ? { etag } : {}), ...(modified ? { "last-modified": modified } : {}) };
  if (notChanged(req, etag, modified)) {
    void res.body?.cancel().catch(() => undefined);
    return new Response(null, { status: 304, headers: { ...kept, "cache-control": MEDIA_CACHE } });
  }
  if (gpx) {
    return new Response(res.body, {
      headers: { ...kept, "content-type": "application/gpx+xml", "content-disposition": "attachment", "cache-control": MEDIA_CACHE, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" },
    });
  }
  return new Response(res.body, {
    // inline: a spec sheet opens in the browser's own viewer rather than downloading.
    headers: { ...kept, "content-type": type, "content-disposition": "inline", "cache-control": MEDIA_CACHE, "x-content-type-options": "nosniff" },
  });
}
