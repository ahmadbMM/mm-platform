import type { ReactNode } from "react";
import { bodyOf, contestName, eventOf, pick, resultDate, standingCols, type ResultPost } from "@/lib/results";
import { SportIcon } from "./RaceBits";
import type { ResultsWords } from "./Results.text";
import { sportName, type RrWords } from "./ResultsRework.words";

// One race-results post, as the booking app draws it (rider-results.js _rsfPostHtml): the photo or poster, the event and
// its date (and "Community members" on a members-only post), the text, the list of places - only the columns some place
// fills: Place, Name, Category, Time, full names as staff wrote them - and Full results, the organiser's own page in a
// new tab. No hooks: the /results page draws it on the server, the pop-up in the browser. The title is the caller's
// (the page's heading, the pop-up's).
// On its page, a post with the race's whole results (`board`, lib/results.ts readDetail) leaves its list of places to the
// results board under it (ResultsBoard.tsx) and adds Original results: the organiser's page of each contest, in a new tab.
// The top of a race (the Results rework, 2026-12-10, the owner's pick "banner and podium"; the booking app's
// rider-results.js): on its page (`top`: the title and the star, `rw`: the rework's words) the photo is a banner, then
// the title with the star, then chips: the sport, the city, the date (and Community members); the event's name stays a
// line of its own. The podium, the search and Filters follow in the board.

/** The booking app's flag (its _cuIc('flag')): what marks a results post. */
export const FlagIcon = ({ size = 16 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5.4 21V3.8M5.4 4.4h11.8l-2.4 4 2.4 4H5.4" />
  </svg>
);

/** A search (the board's box, the list's Search your result). */
export const SearchIcon = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.8-3.8" /></svg>
);
/** A link that opens another site in a new tab. */
export const OutIcon = ({ size = 15 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);

export default function ResultView({ post, locale, w, board = false, top, rw }: { post: ResultPost; locale: string; w: ResultsWords; board?: boolean; top?: ReactNode; rw?: RrWords }) {
  const city = pick(locale, post.city, post.cityAr);
  const ev = eventOf(post, locale), dt = resultDate(post.date, locale), body = bodyOf(post, locale);
  const orig = board && post.detail ? post.detail.contests.filter((c) => c.link) : [];
  const cols = board && post.detail ? [] : standingCols(post.standings);
  const head = { p: w.place, n: w.name, c: w.cat, t: w.time };
  return (
    <div className="rs-post">
      {post.photoUrl && <img className={top ? "rs-photo rs-banner" : "rs-photo"} src={post.photoUrl} alt="" decoding="async" />}
      {top}
      {top && rw ? (
        <>
          {(post.sport || city || dt || post.membersOnly) && (
            <ul className="rs-chips">
              {post.sport && <li><SportIcon sport={post.sport} size={15} />{sportName(post.sport, rw)}</li>}
              {city && <li><bdi>{city}</bdi></li>}
              {dt && <li><bdi>{dt}</bdi></li>}
              {post.membersOnly && <li className="rs-chip-mem">{w.members}</li>}
            </ul>
          )}
          {ev && <p className="rs-ev"><FlagIcon /><span><bdi>{ev}</bdi></span></p>}
        </>
      ) : (ev || dt || post.membersOnly) && (
        <p className="rs-ev">
          <FlagIcon />
          <span>
            {ev && <bdi>{ev}</bdi>}
            {ev && dt && " · "}
            {dt && <bdi>{dt}</bdi>}
            {post.membersOnly && <>{(ev || dt) && " · "}<span className="rs-mem">{w.members}</span></>}
          </span>
        </p>
      )}
      {body && <p className="rs-body" dir="auto">{body}</p>}
      {cols.length > 0 && (
        <div className="rs-tab-wrap">
          <table className="rs-tab">
            <thead><tr>{cols.map((k) => <th key={k} scope="col" className={`rs-c-${k}`}>{head[k]}</th>)}</tr></thead>
            <tbody>
              {post.standings.map((r, i) => (
                <tr key={i}>{cols.map((k) => <td key={k} className={`rs-c-${k}`}><bdi dir={k === "p" || k === "t" ? "ltr" : undefined}>{r[k]}</bdi></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {post.link && <a className="rs-full" href={post.link} target="_blank" rel="noopener noreferrer">{w.full}</a>}
      {orig.length > 0 && (
        <div className="rs-orig">
          <p className="rs-orig-h">{w.original}</p>
          <ul>
            {orig.map((c) => (
              <li key={c.k}><a href={c.link!} target="_blank" rel="noopener noreferrer"><bdi>{contestName(c, locale)}</bdi><OutIcon /></a></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
