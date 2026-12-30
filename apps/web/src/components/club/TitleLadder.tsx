import { fmtNum } from "@/lib/fill";
import { RIDER_TITLES } from "@/lib/rider-titles";
import { riderTitleWords, say } from "./RiderTitles.words";

// The five titles and the rides each is reached with (lib/rider-titles.ts), on /club: across the page for a visitor, one
// under the other on a phone and in the card beside a member's area.
export default function TitleLadder({ locale }: { locale: string }) {
  const w = riderTitleWords(locale);
  return (
    <ol className="club-ladder">
      {RIDER_TITLES.map((x) => (
        <li key={x.key} className={x.key === "legend" ? "legend" : undefined}>
          <strong>{w.names[x.key]}</strong>
          <span>{x.at ? say(w.from, x.at, locale, fmtNum(x.at, locale)) : w.upTo}</span>
        </li>
      ))}
    </ol>
  );
}
