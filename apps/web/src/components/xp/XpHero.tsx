import type { XpSession } from "@/lib/xp/session";
import SessionRow from "./SessionRow";
import type { XpWords } from "./xp.words";

// The soonest open session as the page's hero (the owner's pick XL01-D): the list's builder owns this file. This first
// draft draws that session as a plain row, and nothing when no session can be booked.

export type XpHeroProps = { session: XpSession | null; locale: string; words: XpWords };

export default function XpHero({ session, locale, words }: XpHeroProps) {
  return session ? <SessionRow s={session} locale={locale} words={words} /> : null;
}
