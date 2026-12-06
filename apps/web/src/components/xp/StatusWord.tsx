import { Ic } from "@/components/experiences/BookIcons";
import type { XpSession } from "@/lib/xp/session";
import type { XpWords } from "./xp.words";

// A session's status as one word (the owner's pick XL06-B, 2026-12-01): never a number, on a row and on a page alike.
// In today's order (ExperienceSteps' stateOf): what the visitor already holds comes first - Booked behind a tick, On the
// waitlist, Reserved - then Fully booked, Not open yet behind a clock, Members book first behind a lock, Waitlist, Few
// spots left; a member's Members first mark on a date they may book early; and nothing at all on a date that is simply
// open. A drawn mark or the words themselves carry it, never the colour alone.

/** The status in words, or "" for an open date with nothing to say (the same choice the component draws). */
export function statusText(s: Pick<XpSession, "status" | "held" | "early">, words: XpWords): string {
  if (s.held) return words.held[s.held];
  if (s.status !== "open") return words.status[s.status];
  return s.early ? words.early : "";
}

export default function StatusWord({ s, words, className = "" }: { s: Pick<XpSession, "status" | "held" | "early">; words: XpWords; className?: string }) {
  const text = statusText(s, words);
  if (!text) return null;
  const state = s.held ? `held-${s.held}` : s.status === "open" ? "early" : s.status;
  const mark = s.held === "booked" ? "tick" : s.held ? null : s.status === "notOpen" ? "clock" : s.status === "membersFirst" ? "lock" : s.status === "open" ? "people" : null;
  return (
    <span className={`xp-status ${state}${className ? ` ${className}` : ""}`} data-status={s.held ? `held-${s.held}` : s.status}>
      {mark && <Ic name={mark} size={13} />}<span>{text}</span>
    </span>
  );
}
