import type { CSSProperties } from "react";
import { KindIcon } from "@/components/experiences/KindArt";
import { xpKindFor } from "@/lib/xp/kinds";
import { xpTime, type XpSession } from "@/lib/xp/session";
import Price from "./Price";
import StatusWord from "./StatusWord";
import type { XpWords } from "./xp.words";

// One session as a row (the owner's picks XL04-D and XL07-B, 2026-12-01): its kind's drawn mark, its name, its time from
// start to end, its status as a word when there is one to say (StatusWord), and its price and unit at the row's end
// (Price). Nothing else: where it is, how long, what is included live on its page. The whole row is one link, to the
// session's own address unless the caller names another (XL08-C: a kind with nothing to choose goes straight to its
// booking). Each row is as tall as its own words (never stretched to its neighbours), at least 44 px to the touch, and
// mirrors for Arabic and Urdu through logical properties alone (xp.css).

export default function SessionRow({ s, locale, words, href, current = false }: {
  s: XpSession;
  locale: string;
  words: XpWords;
  /** Where the row goes; the session's own address when not given. */
  href?: string;
  /** The row whose session is open beside the list (XL10-C). */
  current?: boolean;
}) {
  const time = xpTime(s, locale);
  return (
    <a className="xp-row" href={href ?? s.href} data-kind={s.kind} data-session={s.id} aria-current={current ? "true" : undefined}
      style={{ "--xp-k": xpKindFor(s.kind).color } as CSSProperties}>
      <span className="xp-row-mark"><KindIcon kind={s.kind} size={20} /></span>
      <span className="xp-row-main">
        <span className="xp-row-name">{s.name}</span>
        <span className="xp-row-sub">
          {time && <span className="xp-row-time">{time}</span>}
          <StatusWord s={s} words={words} />
          {s.why && <span className="xp-row-why">{words.why[s.why]}</span>}
        </span>
      </span>
      <span className="xp-row-end">{s.status !== "off" && <Price s={s} words={words} />}</span>
    </a>
  );
}
