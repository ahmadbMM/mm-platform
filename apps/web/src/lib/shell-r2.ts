// staging, Store + Marketplace round 2 (2026-12-01): the shell's small rules, kept apart so the tests can read them.

/** A Marketplace page (G01): /marketplace and everything under it, in any language ("/ar/marketplace/12" too). */
export function inMarketplace(path: string): boolean {
  return /^(?:\/[a-z]{2}(?:-[A-Za-z]+)?)?\/marketplace(?:\/|$|\?)/.test(path);
}

/** B09-A: where the "Also N results" line leads, with the same words. The Marketplace reads ?q= (lib/market/w1.ts); the
 *  store's address for a search is /store?q= (the Store builder's search reads it). */
export function alsoHref(where: "store" | "market", q: string): string {
  const words = q.trim().slice(0, 80);
  return `${where === "market" ? "/marketplace" : "/store"}?q=${encodeURIComponent(words)}`;
}

/** B09-A: the line shows only for a search with words and another part that matches (a count of at least 1). */
export function alsoShown(q: string, n: number | null | undefined): n is number {
  return q.trim().length >= 2 && typeof n === "number" && Number.isFinite(n) && n >= 1;
}

/** B09-A: the number the line shows. The Marketplace's count reads only its first page (lib/market/server.ts
 *  mkSearchCount, at most MK_SEARCH_COUNT_MAX), so a count at that cap reads "24+" - kept left-to-right in Arabic. */
export function alsoCount(n: number, more: boolean): number | string {
  return more ? `\u2066${n}+\u2069` : n;
}
