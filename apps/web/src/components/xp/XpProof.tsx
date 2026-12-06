import { StarIcon } from "@/components/site/Icons";
import { fill } from "@/i18n/tx";
import type { XpGeneral } from "@/lib/xp/facts";
import type { XpQuote } from "@/lib/xp/kind-proof";
import type { XpKindWords } from "./XpKind.words";

// Proof without a name or a head count (the owner's picks XD05-D and XF10, 2026-12-01): the kind page's builder owns
// this file. One line under the title: the kind's own average from the post-session ratings ("4.8 · rated by riders",
// "by participants" on a session without bikes; given only once enough ratings stand behind it), the rating on Google
// with its number of reviews as staff typed them from Google, a link to the reviews there (only once staff have filled
// the rating: a rating is never made up), and the line staff wrote beside it ("Riding in Jeddah since 2016"). Further
// down the page, up to two riders' own words, unnamed: "Rider · November 2026" (XpQuotes; lib/xp/kind-proof.ts takes
// only a published testimonial's words and month). With nothing to say, nothing is drawn.

const one = (n: number) => n.toFixed(1);

export type XpProofProps = {
  general: Pick<XpGeneral, "googleRating" | "googleCount" | "googleUrl" | "sinceLine">;
  /** The kind's own average out of 5, or null while there are too few ratings (XF10). */
  rating?: number | null;
  /** The kind hands out bikes: its people are riders, and the "since" line (about riding) is said. */
  rides: boolean;
  words: XpKindWords;
};

export default function XpProof({ general, rating = null, rides, words }: XpProofProps) {
  const google = general.googleRating > 0 ? fill(words.onGoogle, one(general.googleRating)) : "";
  const count = google && general.googleCount > 0 ? ` (${general.googleCount})` : "";
  const since = rides ? general.sinceLine : "";
  if (rating == null && !google && !since) return null;
  return (
    <p className="xpk-proof">
      {rating != null && <span className="xpk-proof-own" data-proof="own"><StarIcon size={14} /><bdi>{fill(rides ? words.ratedRiders : words.ratedParticipants, one(rating))}</bdi></span>}
      {google && (/^https:\/\//.test(general.googleUrl)
        ? <a className="xpk-proof-g" data-proof="google" href={general.googleUrl} target="_blank" rel="noopener"><StarIcon size={14} /><bdi>{google}{count}</bdi></a>
        : <span className="xpk-proof-g" data-proof="google"><StarIcon size={14} /><bdi>{google}{count}</bdi></span>)}
      {since && <span data-proof="since">{since}</span>}
    </p>
  );
}

/** Up to two unnamed quotes, each signed with who says it in one word and the month it was published. */
export function XpQuotes({ quotes, rides, words }: { quotes: readonly XpQuote[]; rides: boolean; words: XpKindWords }) {
  if (!quotes.length) return null;
  return (
    <div className="xpk-quotes">
      {quotes.slice(0, 2).map((q, i) => (
        <figure key={i} className="xpk-quote">
          <blockquote>{q.text}</blockquote>
          <figcaption>{rides ? words.rider : words.participant} · {q.when}</figcaption>
        </figure>
      ))}
    </div>
  );
}
