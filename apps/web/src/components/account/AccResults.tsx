import MyResults from "@/components/results/MyResults";
import { rsecWords } from "@/components/results/ResultsSection.words";
import { boardWords } from "@/components/leaderboard/Leaderboard.words";
import { fill } from "@/i18n/tx";
import { Link } from "@/i18n/navigation";
import { boardHref, figureText, isKmBoard, kmMi, type BoardPlace } from "@/lib/distance-board";
import { RESULTS_PATH, resultsYear, type MyResult } from "@/lib/results";
import AccIcon from "./AccIcon";
import "@/components/results/results.css";

// Account > My results (/account/results; the user, 2026-12-08: "in my account page change results to show only personal
// results that the account owner did"; the booking app's ACC_PAGES 'results'): ONLY the account owner's own. This year's
// numbers (races finished, kilometres this year, best finish), their place on each leaderboard (my_board_places, each
// opening Results > Leaderboards on that board), their personal bests and every result of theirs, newest first, each
// opening the race on their row (MyResults.tsx, my_results), and "Is this you?", which opens Results > Races to find a
// race not on the account yet. Nobody else's names or numbers, and no count of riders.
export default function AccResults({ locale, items, places, year, failed }: {
  locale: string;
  /** my_results (null: could not be read) */
  items: MyResult[] | null;
  /** my_board_places (null: could not be read, or a database without it) */
  places: { member: boolean; places: BoardPlace[] } | null;
  /** this year in Riyadh */
  year: number;
  /** what the account pages say of a read that failed, with Try again: shown in place of the results when they could not
   *  be read, never "no results yet" (a rider with results would think them lost) */
  failed: React.ReactNode;
}) {
  const rw = rsecWords(locale), bw = boardWords(locale);
  const fw = { km: bw.km, mi: bw.mi, ride1: rw.ride1, rides: rw.rides, sat1: rw.sat1, sats: rw.sats };
  const yearKm = places?.places.find((p) => p.board === "year")?.v ?? null;
  const y = resultsYear(items ?? [], year, yearKm);
  const name = (p: BoardPlace) => (isKmBoard(p.board) ? bw[p.board] : rw[p.board]);
  return (
    <div className="rsa">
      {(y.races > 0 || y.km != null) && (
        <section aria-labelledby="rsa-y-h">
          <h2 id="rsa-y-h" className="rsa-h">{fill(rw.yearT, String(year))}</h2>
          <div className="rsy">
            {items && <div className="rsy-c"><span>{rw.yRaces}</span><strong dir="ltr">{y.races}</strong></div>}
            {y.km != null && <div className="rsy-c"><span>{rw.yKm}</span><strong dir="ltr">{kmMi(y.km, bw)}</strong></div>}
            {y.best != null && <div className="rsy-c"><span>{rw.yBest}</span><strong dir="ltr">#{y.best}</strong></div>}
          </div>
        </section>
      )}

      {places && (
        <section aria-labelledby="rsa-p-h">
          <h2 id="rsa-p-h" className="rsa-h">{rw.placesT}</h2>
          {!places.member ? <p className="rsa-note">{rw.notMember}</p>
            : places.places.length === 0 ? <p className="rsa-note">{rw.placesNone}</p>
            : (
              <ul className="rsp">
                {places.places.map((p) => (
                  <li key={p.board}>
                    <Link href={boardHref({ b: p.board })}>
                      <span className="rsp-r" dir="ltr">#{p.r}</span>
                      <span className="rsp-n">{name(p)}</span>
                      <span className="rsp-v" dir="ltr">{figureText(p.unit, p.v, fw)}</span>
                      <AccIcon name="go" size={16} className="acm-row-go" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          <p className="rsa-note"><Link className="rsa-link" href={boardHref()}>{rw.seeBoards}</Link></p>
        </section>
      )}

      {items === null ? failed : items.length > 0 ? <MyResults items={items} title={rw.races} /> : <p className="rsa-note">{rw.noneYet}</p>}

      <section className="rsa-you" aria-labelledby="rsa-you-h">
        <div>
          <h2 id="rsa-you-h" className="rsa-h">{rw.isYouT}</h2>
          <p>{rw.isYouX}</p>
        </div>
        <Link className="rsa-go" href={RESULTS_PATH}>{rw.isYouGo}</Link>
      </section>
    </div>
  );
}
