/** True when the browser's copy is still the file: its If-None-Match names the file's ETag (weak or strong, one of a
 *  list, or *), or, with no ETag asked about, the file is no newer than its If-Modified-Since. The photos' route
 *  (app/media/[...path]/route.ts) and the front's copy of its answers (lib/page-cache.ts serveMedia) both answer such a
 *  request 304, with no body. Imports nothing: the front Worker (edge.js) is bundled with it. */
export function notChanged(req: Request, etag: string | null, modified: string | null): boolean {
  const weak = (t: string) => t.trim().replace(/^W\//, "");
  const inm = req.headers.get("if-none-match");
  if (inm != null) return !!etag && (inm.trim() === "*" || inm.split(",").some((t) => weak(t) === weak(etag)));
  const since = Date.parse(req.headers.get("if-modified-since") ?? ""), at = Date.parse(modified ?? "");
  return Number.isFinite(since) && Number.isFinite(at) && at <= since;
}
