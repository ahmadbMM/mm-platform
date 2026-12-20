import "./xp-app.css";

// The booking app's progress over each step (its reg-stepper cu-prog, round two 2026-11-08; the owner's picks E-B and
// S-A, 2026-12-20): the step's name and "Step 1 of 3" on one line over a green bar that fills a share a step. The event
// page draws step one (the date), the booking steps at /book the rest, so the count runs across both pages: the date
// is step one, then Your details for a visitor not signed in, then the riders where the kind asks who is coming, then
// the review (lib/booking-xp.ts xpSteps). A screen reader reads every step's name from the list, the current one
// marked, as the app's does. No hook: the server's event page and the browser's steps both draw it.

export type XpStepHeadProps = {
  /** Every step's short name, in order; `at` is the current one's place in it (0 first). */
  names: readonly string[];
  at: number;
  /** "Step {0} of {1}" in the page's language. */
  of: string;
};

export default function XpStepHead({ names, at, of }: XpStepHeadProps) {
  const n = names.length;
  const i = Math.min(Math.max(0, at), Math.max(0, n - 1));
  const said = of.replace("{0}", String(i + 1)).replace("{1}", String(n));
  return (
    <div className="xa-prog" role="group" aria-label={said} data-step={i + 1} data-steps={n}>
      <div className="xa-prog-l" aria-hidden="true"><span className="xa-prog-k">{names[i]}</span><span className="xa-prog-n">{said}</span></div>
      <span className="xa-prog-b" aria-hidden="true"><i style={{ width: `${n ? ((i + 1) / n) * 100 : 0}%` }} /></span>
      <ol className="mm-sr">{names.map((x, k) => <li key={k} aria-current={k === i ? "step" : undefined}>{x}</li>)}</ol>
    </div>
  );
}
