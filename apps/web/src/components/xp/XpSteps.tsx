// "What you'll do", a kind's steps in order (the owner's pick XF19, staff-written): the kind page's builder owns this
// file. This first draft is a plain numbered list, and nothing for a kind with none.

export type XpStepsProps = { steps: readonly string[] };

export default function XpSteps({ steps }: XpStepsProps) {
  if (!steps.length) return null;
  return <ol className="xp-steps">{steps.map((x, i) => <li key={i}>{x}</li>)}</ol>;
}
