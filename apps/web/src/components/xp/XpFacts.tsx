import type { ReactNode } from "react";

// A kind's facts as labelled rows (the owner's pick XD02-A, 2026-12-01: facts first - when, how long, where, price,
// who, host - and further down what is included, what to bring, the cancel rule): the kind page's builder owns this
// file. Each fact is a label and its value, never a sentence under something else; a fact with nothing to say is
// left out, and with no fact at all nothing is drawn. A list (what is included, what to bring) is said one thing a
// line. The label leads and the value follows it in the page's direction, so Arabic and Urdu mirror by themselves.

export type XpFact = {
  /** A stable name for the row (its data-fact), for tests and styles. */
  k: string;
  label: string;
  /** What it says: text, a list of lines, or a drawn part (the price). Nothing, "" and an empty list hide the row. */
  value: ReactNode | readonly string[];
};
export type XpFactsProps = { rows: readonly XpFact[]; className?: string };

const empty = (v: XpFact["value"]) => v == null || v === false || v === "" || (Array.isArray(v) && v.length === 0);

export default function XpFacts({ rows, className = "" }: XpFactsProps) {
  const shown = rows.filter((r) => !empty(r.value));
  if (!shown.length) return null;
  return (
    <dl className={`xpk-facts${className ? ` ${className}` : ""}`}>
      {shown.map((r) => (
        <div key={r.k} className="xpk-fact" data-fact={r.k}>
          <dt>{r.label}</dt>
          <dd>{Array.isArray(r.value) ? (r.value.length > 1 ? <ul>{(r.value as readonly string[]).map((x, i) => <li key={i}>{x}</li>)}</ul> : r.value[0]) : (r.value as ReactNode)}</dd>
        </div>
      ))}
    </dl>
  );
}
