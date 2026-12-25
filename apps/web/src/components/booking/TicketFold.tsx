import type { ReactNode } from "react";
import StatusWord from "@/components/xp/StatusWord";
import type { XpWords } from "@/components/xp/xp.words";
import type { XpHeld } from "@/lib/xp/session";
import TicketFoldBox from "./TicketFoldBox";

// A booking ahead as one row that opens its whole ticket in place (the owner's pick XA02-B, 2026-12-01: "the next one
// whole, the rest as rows"): the day as a tile, the session's name, its time, how the booking stands as a word (Booked,
// Reserved, On the waitlist: the shared StatusWord, never a number or a place in the line) and how far off it is (XF15).
// A ticket is long, so it unfolds under its row rather than in a pop-up. The row is a <summary>: reached with Tab,
// opened with Enter or Space and announced open or closed by the browser itself, with no script; at least 44 px tall;
// laid out with logical properties, so Arabic and Urdu mirror (TicketXp.css). The ticket inside is the same card as
// ever, drawn once on the server. The one thing a script adds is the move from the row to the ticket (TicketFoldBox.tsx).

const Chev = () => (
  <svg className="xpt-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" /></svg>
);

export default function TicketFold({ sessionId, date, tile, name, time, held, soon, words, open = false, children }: {
  sessionId: string;
  /** The booking's day (YYYY-MM-DD) and the same day as a tile: short weekday, day number, short month. */
  date: string;
  tile: { wd: string; dn: string; mo: string };
  name: string;
  /** The time the row says, "" for none. */
  time: string;
  /** How the booking stands (lib/held.ts heldState). */
  held: XpHeld;
  /** "Tomorrow", "In 3 days"; "" for nothing to say. */
  soon: string;
  words: XpWords;
  /** Drawn open: a booking that asks something of the rider now. */
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <TicketFoldBox sessionId={sessionId} open={open}>
      <summary className="xpt-row">
        <span className="xpt-row-in">
          <time className="xpt-tile" dateTime={date}>
            <span className="xpt-tile-wd">{tile.wd}</span><span className="xpt-tile-dn">{tile.dn}</span><span className="xpt-tile-mo">{tile.mo}</span>
          </time>
          <span className="xpt-row-main">
            <span className="xpt-row-name"><bdi>{name}</bdi></span>
            <span className="xpt-row-sub">
              {time && <bdi className="xpt-row-time">{time}</bdi>}
              <StatusWord s={{ status: "open", held }} words={words} />
            </span>
          </span>
          <span className="xpt-row-end">
            {soon && <span className="xpt-soon">{soon}</span>}
            <Chev />
          </span>
        </span>
      </summary>
      <div className="xpt-fold-body">{children}</div>
    </TicketFoldBox>
  );
}
