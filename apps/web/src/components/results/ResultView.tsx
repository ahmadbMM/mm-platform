import { bodyOf, eventOf, resultDate, standingCols, type ResultPost } from "@/lib/results";
import type { ResultsWords } from "./Results.text";

// One race-results post, as the booking app draws it (rider-results.js _rsfPostHtml): the photo or poster, the event and
// its date (and "Community members" on a members-only post), the text, the list of places - only the columns some place
// fills: Place, Name, Category, Time, full names as staff wrote them - and Full results, the organiser's own page in a
// new tab. No hooks: the /results page draws it on the server, the pop-up in the browser. The title is the caller's
// (the page's heading, the pop-up's).

/** The booking app's flag (its _cuIc('flag')): what marks a results post. */
export const FlagIcon = ({ size = 16 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5.4 21V3.8M5.4 4.4h11.8l-2.4 4 2.4 4H5.4" />
  </svg>
);

export default function ResultView({ post, locale, w }: { post: ResultPost; locale: string; w: ResultsWords }) {
  const ev = eventOf(post, locale), dt = resultDate(post.date, locale), body = bodyOf(post, locale);
  const cols = standingCols(post.standings);
  const head = { p: w.place, n: w.name, c: w.cat, t: w.time };
  return (
    <div className="rs-post">
      {post.photoUrl && <img className="rs-photo" src={post.photoUrl} alt="" decoding="async" />}
      {(ev || dt || post.membersOnly) && (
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
    </div>
  );
}
