import { expect } from "vitest";

/** The staging branch carries pages that are not live yet, with rings and sizes of their own: there what a rule of the
 *  stylesheets finds is said and never fails, so staging goes on deploying; on main, and in every branch for it, it fails.
 *  GitHub says the branch: the unit tests' step empties MM_ENV (.github/workflows/ci.yml), which is for a run by hand. */
export const onStaging = () => process.env.GITHUB_REF === "refs/heads/staging" || process.env.MM_ENV === "staging";

export function refuse(bad: string[], why: string) {
  if (!onStaging()) expect(bad, why).toEqual([]);
  else if (bad.length) console.log(`the staging branch: said, not refused - ${why}:\n${bad.join("\n")}`);
}
