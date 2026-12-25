/** Whether a page failed because a piece of its script could not be fetched (Turbopack's and webpack's ChunkLoadError, a
 *  browser's own words for a failed import()): the line dropped, or a deploy took the file. React keeps that failure, so
 *  drawing the page again gives the same one until the browser opens the page anew. */
export function isChunkError(e: { name?: string; message?: string } | null | undefined): boolean {
  return e?.name === "ChunkLoadError" || /failed to load chunk|loading (?:css )?chunk \S+ failed|dynamically imported module|importing a module script failed/i.test(e?.message ?? "");
}
