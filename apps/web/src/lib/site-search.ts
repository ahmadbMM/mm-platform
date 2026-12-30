import { fold, foundAt, type Asked } from "./fold";

// What the site's search finds (components/site/SiteSearch.tsx) and how it is shown. What is typed is matched by lib/fold.ts.

/** One answer of the search (app/[locale]/search-index.ts). `words`: more words it is found by, never shown. `first`: a direct
 *  answer (a ride, the hours, the prices, WhatsApp), listed with the pages; any other stands under "Answers and articles".
 *  `out`: opens another site. `price` and `stock` (staging): a product's, written; `gone` when it is sold out. */
export type SearchItem = { title: string; text: string; href: string; words?: string; first?: true; out?: true; price?: string; stock?: string; gone?: true };

/** An answer with its title and the rest of it as they are compared, folded once when they arrive. */
export type FoldedItem = SearchItem & { t: string; rest: string };
export const folded = (items: SearchItem[]): FoldedItem[] => items.map((i) => ({ ...i, t: fold(i.title), rest: fold(`${i.text} ${i.words ?? ""}`) }));

/** Some 120 letters of an answer around what was typed, cut between words. */
export function snippet(text: string, asked: Asked): string {
  const t = text.replace(/\s+/g, " ").trim();
  const i = foundAt(t, asked);
  const gap = i > 40 ? t.indexOf(" ", i - 40) + 1 : 0;
  const start = i <= 40 ? 0 : gap > 0 && gap <= i ? gap : i - 40;
  const cut = t.lastIndexOf(" ", start + 120);
  const end = start + 120 >= t.length ? t.length : cut > Math.max(i, start) ? cut : start + 120;
  return (start ? "…" : "") + t.slice(start, end) + (end < t.length ? "…" : "");
}
