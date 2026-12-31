import { slugId } from "./slug";

/** The address of each answer of a Help tab, for /help#<tab>/<answer>: from its English question, so it is one address in
 *  every language, and unique within the tab. An answer whose question staff rewrite gets a new one; the old then opens
 *  its tab (HelpBody.tsx). */
export function helpAnswerIds(english: readonly { q: string }[]): string[] {
  const seen = new Map<string, number>();
  return english.map((x, i) => {
    const id = slugId(x.q, `answer-${i + 1}`), n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return n > 1 ? `${id}-${n}` : id;
  });
}

/** What an address opens: the tab, and its answer (the first when the address names none, or one that is gone). */
export function helpAt(tabs: readonly { id: string; items: readonly { id: string }[] }[], hash: string): { tab: number; item: number; named: boolean } | null {
  let h = hash.replace(/^#/, "");
  try { h = decodeURIComponent(h); } catch { /* as it is */ }
  const [t, a] = h.split("/");
  const tab = tabs.findIndex((x) => x.id === t);
  if (tab < 0) return null;
  const item = a ? tabs[tab].items.findIndex((x) => x.id === a) : -1;
  return { tab, item: Math.max(0, item), named: item >= 0 };
}
