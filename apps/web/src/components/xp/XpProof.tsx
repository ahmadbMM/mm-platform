import type { XpGeneral } from "@/lib/xp/facts";

// One line of proof, "rating on Google · since 2016", and unnamed quotes (the owner's pick XD05-D): the kind page's
// builder owns this file. This first draft says the line staff wrote, and only once they have filled the rating: a
// rating is never made up.

export type XpProofProps = { general: Pick<XpGeneral, "googleRating" | "googleUrl" | "sinceLine" | "quotesOn"> };

export default function XpProof({ general }: XpProofProps) {
  if (!(general.googleRating > 0) || !general.sinceLine) return null;
  return <p className="xp-line quiet">{general.sinceLine}</p>;
}
