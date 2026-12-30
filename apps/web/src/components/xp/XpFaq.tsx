import type { XpFaq as Faq } from "@/lib/xp/facts";
import XpkIcon from "./XpKindIcons";

// A kind's questions and answers, folded (the owner's pick XF18, 2026-12-01; staff write them in Experiences: session
// facts): the kind page's builder owns this file. Each question is a row that unfolds its answer in place - the
// browser's own <details>, so it works with the keyboard and with no script - and nothing at all, the heading
// included, for a kind with no question written.

export type XpFaqProps = { items: readonly Faq[]; title: string };

export default function XpFaq({ items, title }: XpFaqProps) {
  if (!items.length) return null;
  return (
    <section className="xpk-sec xpk-faq">
      <h2 className="xpk-h">{title}</h2>
      {items.map((x, i) => (
        <details key={i}>
          <summary><span dir="auto">{x.q}</span><XpkIcon name="down" size={18} /></summary>
          <p dir="auto">{x.a}</p>
          {x.link && <a className="xpk-faq-go" href={x.link.href}>{x.link.label}</a>}
        </details>
      ))}
    </section>
  );
}
