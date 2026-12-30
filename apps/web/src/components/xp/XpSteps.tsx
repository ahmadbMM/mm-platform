// "What you'll do", a kind's steps in order (the owner's pick XF19, 2026-12-01; staff write them in Experiences:
// session facts): the kind page's builder owns this file. A numbered list under its heading, each number drawn in
// the kind's colour; nothing at all, the heading included, for a kind with no step written. A trip's plan (the AlUla
// Trail Race Trip, the owner's pick 22, 2026-12-30) stands in its place: a row for each day, under the day's name.

export type XpStepsProps = { steps: readonly string[]; title: string; days?: readonly { name: string; text: string }[] };

export default function XpSteps({ steps, title, days = [] }: XpStepsProps) {
  if (!steps.length && !days.length) return null;
  return (
    <section className="xpk-sec xpk-steps">
      <h2 className="xpk-h">{title}</h2>
      {days.length > 0
        ? <ul className="xpk-days">{days.map((d) => <li key={d.name}><h3>{d.name}</h3><p>{d.text}</p></li>)}</ul>
        : <ol>{steps.map((x, i) => <li key={i}><span className="xpk-step-n" aria-hidden="true">{i + 1}</span><span>{x}</span></li>)}</ol>}
    </section>
  );
}
