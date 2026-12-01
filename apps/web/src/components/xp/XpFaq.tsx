import type { XpFaq as Faq } from "@/lib/xp/facts";

// A kind's folded questions and answers (the owner's pick XF18, staff-written): the kind page's builder owns this file.
// This first draft folds each answer under its question, and draws nothing for a kind with none.

export type XpFaqProps = { items: readonly Faq[] };

export default function XpFaq({ items }: XpFaqProps) {
  if (!items.length) return null;
  return <div className="xp-faq">{items.map((x, i) => <details key={i}><summary>{x.q}</summary><p>{x.a}</p></details>)}</div>;
}
