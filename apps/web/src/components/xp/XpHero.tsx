import type { CSSProperties } from "react";
import { Ic } from "@/components/experiences/BookIcons";
import { KindIcon } from "@/components/experiences/KindArt";
import { sized, srcSet } from "@/lib/img";
import { xpBookHref } from "@/lib/xp-list";
import { xpKindFor } from "@/lib/xp/kinds";
import { xpDayLabel, xpTime, type XpSession } from "@/lib/xp/session";
import Price from "./Price";
import StatusWord from "./StatusWord";
import type { XpWords } from "./xp.words";

// The soonest session a visitor can book, as the page's one large card (the owner's pick XL01-D, 2026-12-01): its day,
// its name, its time and its price with the unit (or Free), its status word when there is one to say, who it is for
// when it is not for everyone, and one Book. In place of the old photo hero, which took more than half a phone's first
// screen and named no session. Its picture is the kind's first staff photo at 4:3 (XB06-C), beside the words; until
// staff upload one the kind's drawn mark stands there on a tint of its colour, on a smaller tile. Either way the card
// stays short and the list starts in the first screen. Book goes to the booking steps, or to the session's own page for
// a kind still handed on from there (lib/xp-list.ts xpBookHref). No sentence under anything: every fact is a word or a
// mark.

export type XpHeroProps = {
  /** The session that leads the page (lib/xp-list.ts xpHeroOf); null draws nothing. */
  session: XpSession | null;
  locale: string;
  /** Riyadh's day, YYYY-MM-DD. */
  today: string;
  words: XpWords;
};

/** One transparent pixel, a GIF. */
const EMPTY = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

export default function XpHero({ session: s, locale, today, words }: XpHeroProps) {
  if (!s) return null;
  const time = xpTime(s, locale);
  const who = s.gender && s.gender !== "mixed" ? words.gender[s.gender] : "";
  const lock = s.members && s.kind !== "t100r" && s.kind !== "fri";
  return (
    <section className={`xpl-hero${s.photo ? " has-photo" : ""}`} aria-labelledby="xpl-hero-h" data-session={s.id} data-kind={s.kind}
      style={{ "--xp-k": xpKindFor(s.kind).color } as CSSProperties}>
      <div className="xpl-hero-media">
        {s.photo
          // a phone, where the card is in the first screen, asks for it first and never lazily; from 768 px, where the pane
          // replaces the card (XpList.css: display none), the <source> is one empty pixel in the page itself, so a computer
          // downloads nothing. Its box is kept at 4:3 before it arrives
          ? (
            <picture>
              <source media="(min-width: 768px)" srcSet={EMPTY} />
              <img src={sized(s.photo.src, 640)} srcSet={srcSet(s.photo.src)} sizes="44vw" alt={s.photo.alt} width={640} height={480} fetchPriority="high" decoding="async" />
            </picture>
          )
          : <span className="xpl-hero-art" aria-hidden="true"><KindIcon kind={s.kind} size={48} /></span>}
      </div>
      <div className="xpl-hero-body">
        <p className="xpl-hero-day">{xpDayLabel(s.date, locale, today, words.day)}</p>
        <h2 id="xpl-hero-h" className="xpl-hero-name">{s.name}</h2>
        <p className="xpl-hero-facts">
          {time && <span className="xpl-hero-time">{time}</span>}
          <Price s={s} words={words} />
        </p>
        {(s.status !== "open" || s.early || lock || who) && (
          <p className="xpl-hero-marks">
            <StatusWord s={s} words={words} />
            {lock && <span className="xpl-mark"><Ic name="lock" size={13} /><span>{words.members}</span></span>}
            {who && <span className="xpl-mark">{who}</span>}
          </p>
        )}
      </div>
      <a className="xp-go xpl-hero-go" href={xpBookHref(s)}>{words.book}</a>
    </section>
  );
}
