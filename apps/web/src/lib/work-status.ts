// The five answers above Profession and Company (the Learn to ride form here, and the community form in
// forms/community/design/app.js, which holds the same list): somebody who works gives both, and somebody who does not
// gives neither. The two questions stay required, in the database too, so the answer itself is what is kept for
// both of them, in English whatever the page's language, as every other choice is.

export const WORK = ["working", "student", "home", "retired", "looking"] as const;
export type Work = (typeof WORK)[number];

/** What is kept as the profession and the company of somebody without a job to name. */
export const WORK_KEPT: Readonly<Record<Exclude<Work, "working">, string>> = { student: "Student", home: "At home", retired: "Retired", looking: "Looking for work" };

/** The answer a kept profession stands for. The database tidies capitals ("Looking for Work"), so they are not compared. */
export function workOf(profession: string): Work | "" {
  const p = profession.trim().toLowerCase();
  if (!p) return "";
  const hit = (Object.entries(WORK_KEPT) as [Exclude<Work, "working">, string][]).find(([, v]) => v.toLowerCase() === p);
  return hit ? hit[0] : "working";
}

/** Profession and company once `w` is picked: the answer in both boxes, or both open again for somebody who works.
 *  `heldCompany`: a company the account holds already and the form is not asking about, which stays as it is. */
export function workBoxes(w: Work, now: { profession: string; workplace: string }, heldCompany = false): { profession: string; workplace: string } {
  const typed = (v: string) => (workOf(v) === "working" ? v : "");
  if (w === "working") return { profession: typed(now.profession), workplace: typed(now.workplace) };
  return { profession: WORK_KEPT[w], workplace: heldCompany && now.workplace ? now.workplace : WORK_KEPT[w] };
}
