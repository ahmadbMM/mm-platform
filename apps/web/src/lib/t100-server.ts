import { genderViewer } from "@/lib/account";
import { xpWords } from "@/components/xp/xp.words";
import { isT100Id, t100Next, t100Train, type T100Mine } from "@/lib/t100";
import { loadXp, type XpPage } from "@/lib/xp/load";
import { xpWhen } from "@/lib/xp/when";

// What the T100 card on Home says to a rider registered for it (card 61): My race, and the next date they may book of the
// kinds staff count as training. Null to everyone else, who keep the card as it is, and while the bookings cannot be read.
export async function t100Mine(xp: XpPage | null, locale: string): Promise<T100Mine | null> {
  if (!xp || ![...xp.viewer.held.keys()].some(isT100Id)) return null;
  const s = t100Next(xp.sessions, t100Train(xp.content), { member: xp.viewer.member, gender: (await genderViewer())?.gender ?? null });
  return { train: s ? { href: s.href, name: s.name, when: xpWhen(s, locale, xp.today, xpWords(locale).day) } : null };
}
/** The same on the site's Home, which reads the sessions for it only while the card is up and somebody is signed in. */
export const t100MineAt = async (locale: string): Promise<T100Mine | null> => t100Mine(await loadXp(locale), locale);
