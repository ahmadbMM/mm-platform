import type { XpSession } from "@/lib/xp/session";
import XpList from "./XpList";
import type { XpWords } from "./xp.words";

// The calendar view of the list (/experiences?view=calendar and /events, the owner's picks XB05-B and XL09-A): the list's
// builder owns this file. This first draft shows the same sessions as the plain list.

export type XpCalendarProps = { sessions: readonly XpSession[]; locale: string; today: string; words: XpWords; empty: string };

export default function XpCalendar(props: XpCalendarProps) {
  return <XpList {...props} />;
}
