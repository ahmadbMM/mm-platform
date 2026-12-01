import { upcoming, type RideSession } from "@/lib/rides";
import type { SiteContent } from "@/lib/site";
import { XP_KINDS } from "./kinds";
import { xpV2Set } from "./switch";

// The kinds' own pages in the sitemap (the owner's pick XB03-B, 2026-12-01; app/sitemap.ts): /experiences/<kind> for
// each kind every visitor sees and the public texts name, and only while it has a date ahead that is open to everyone.
// Nothing at all until staff have switched the rebuilt Experiences on for everyone (lib/xp/switch.ts xpV2Set): before
// that the addresses are not found for a visitor, and a preview or a test run never puts them in front of a search
// engine. Never a kind only some visitors see, a kind with nothing ahead, or a single date's address (a date passes;
// its kind's page is the one that lasts).

/** The sitemap's addresses for the kinds' pages; none while the switch is off. `now` is Riyadh's "YYYY-MM-DDTHH:MM". */
export function xpSitemapPaths(content: SiteContent | null | undefined, sessions: readonly RideSession[], now: string): string[] {
  if (!xpV2Set(content)) return [];
  const ahead = upcoming([...sessions], now);
  return XP_KINDS.filter((k) => k.public && k.nameKey && ahead.some((s) => s.kind === k.kind && !s.members)).map((k) => `/experiences/${k.slug}`);
}
