// "What you'll do", a kind's steps in order (the owner's pick XF19, 2026-12-01; staff write them in Experiences:
// session facts): the kind page's builder owns this file. A numbered list under its heading, each number drawn in
// the kind's colour; nothing at all, the heading included, for a kind with no step written.

export type XpStepsProps = { steps: readonly string[]; title: string };

export default function XpSteps({ steps, title }: XpStepsProps) {
  if (!steps.length) return null;
  return (
    <section className="xpk-sec xpk-steps">
      <h2 className="xpk-h">{title}</h2>
      <ol>{steps.map((x, i) => <li key={i}><span className="xpk-step-n" aria-hidden="true">{i + 1}</span><span>{x}</span></li>)}</ol>
    </section>
  );
}
