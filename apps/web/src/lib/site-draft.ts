import type { SiteContent } from "./site";
import type { Rpcs } from "./rpc-names";

// The words staff are still typing in the website editor, on their own preview alone (the owner's pick 111, 2026-12-30: the
// preview shows the words before they are published). The booking app's editor keeps them in the database for the admin who
// typed them (site_draft_put, rentals migration 20261231171700) and opens /preview with &draft=1; /api/preview then keeps
// DRAFT_COOKIE beside the preview's own, and lib/page-state.ts lays them over the live words for that browser. Visitors never
// come here: a request with the preview's cookie is never kept at the edge (lib/page-cache.ts).
export const DRAFT_COOKIE = "mm_preview_words";

/** What a preview never changes: whether the site and its pages are open, and what is switched on. */
const SWITCH = /^(?:page\.|t100\.|site\.coming_soon$|testimonials\.on$|account\.passkeys$)/;

/** The live words with the unpublished ones over them; null takes a key back to the site's own wording. */
export function withDraft(content: SiteContent | null, words: Record<string, unknown> | null): SiteContent | null {
  if (!words) return content;
  const out: SiteContent = { ...(content ?? {}) };
  for (const [k, v] of Object.entries(words)) {
    if (SWITCH.test(k)) continue;
    if (v === null) delete out[k]; else out[k] = v;
  }
  return out;
}

/** The unpublished words of the admin whose token this is; null when there are none, or they cannot be read. */
export async function readDraft(token: string | undefined | null, fetchImpl: typeof fetch = fetch): Promise<Record<string, unknown> | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !token || token.length > 4096 || !/^[A-Za-z0-9._-]+$/.test(token)) return null;
  try {
    const res = await fetchImpl(`${url}/rest/v1/rpc/site_draft_get`, {
      method: "POST", headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({} satisfies Rpcs["site_draft_get"]), cache: "no-store", signal: AbortSignal.timeout(2500),
    });
    const d = res.ok ? ((await res.json()) as { ok?: unknown; words?: unknown } | null) : null;
    const w = d?.ok === true ? d.words : null;
    return w && typeof w === "object" && !Array.isArray(w) && Object.keys(w).length ? (w as Record<string, unknown>) : null;
  } catch { return null; }
}
