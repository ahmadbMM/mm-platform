import { upcoming, type RideSession } from "@/lib/rides";
import type { SiteContent } from "@/lib/site";
import { newestOf, savedAt, type SitemapDates } from "@/lib/sitemap-dates";
import { t100On } from "@/lib/t100";
import { XP_KINDS, type XpKind } from "./kinds";
import { xpV2Set } from "./switch";

// The kinds' own pages in the sitemap (the owner's pick XB03-B, 2026-12-01; app/sitemap.ts): /experiences/<kind> for
// each kind every visitor sees and the public texts name, and only while it has a date ahead that is open to everyone.
// Nothing at all until staff have switched the rebuilt Experiences on for everyone (lib/xp/switch.ts xpV2Set): before
// that the addresses are not found for a visitor, and a preview or a test run never puts them in front of a search
// engine. Never a kind only some visitors see, a kind with nothing ahead, or a single date's address (a date passes;
// its kind's page is the one that lasts).

const pathOf = (k: XpKind) => `/experiences/${k.slug}`;

/** The kinds listed: each with a date ahead that is open to everyone. */
function listed(content: SiteContent | null | undefined, sessions: readonly RideSession[], now: string) {
  if (!xpV2Set(content)) return [];
  const ahead = upcoming([...sessions], now);
  return XP_KINDS.filter((k) => k.public && k.nameKey)
    .filter((k) => ahead.some((s) => s.kind === k.kind && !s.members));
}

/** The sitemap's addresses for the kinds' pages; none while the switch is off. `now` is Riyadh's "YYYY-MM-DDTHH:MM". */
export function xpSitemapPaths(content: SiteContent | null | undefined, sessions: readonly RideSession[], now: string): string[] {
  return listed(content, sessions, now).map(pathOf);
}

/** When staff last saved the words a kind's page shows: its facts, its name, and the Details text that is its About while
 *  staff wrote no About of its own (lib/xp/facts.ts). */
function wordsSaved(content: SiteContent | null | undefined, k: XpKind, dates: SitemapDates | null): string | undefined {
  const about = content?.[`xp.${k.kind}.about`];
  const written = Object.values(about && typeof about === "object" ? about : { en: about }).some((v) => typeof v === "string" && v.trim());
  return savedAt(dates, `xp.${k.kind}.`, `experiences.dates.${k.nameKey}`, ...(k.aboutKey && !written ? [`experiences.${k.aboutKey}`] : []));
}

/** When each of those pages last changed, by address, and the list they stand under (/experiences): the newest day a date
 *  of it was added, or staff saved its words, whichever came later. Which pages are listed goes by the dates ahead; when
 *  one changed goes by every date it has had, so the day never goes back when a date passes. The Saudi Arabia T100 race's
 *  dates count once staff have switched it on (lib/t100.ts). */
export function xpSitemapChanged(content: SiteContent | null | undefined, sessions: readonly RideSession[], now: string, dates: SitemapDates | null): Map<string, string | undefined> {
  const seen = XP_KINDS.filter((k) => k.public && (k.kind !== "t100r" || t100On(content)));
  return new Map([
    ["/experiences", newestOf([...seen.map((k) => dates?.kinds[k.kind]?.any), savedAt(dates, "experiences.", "xp.", "page.experiences.")])],
    ...listed(content, sessions, now).map((k): [string, string | undefined] => [pathOf(k), newestOf([dates?.kinds[k.kind]?.open, wordsSaved(content, k, dates)])]),
  ]);
}
