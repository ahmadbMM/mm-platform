import type { SearchItem } from "@/lib/site-search";
import { membersOnlyDate } from "@/lib/event-info";
import type { RideKind } from "@/lib/rides";
import type { XpWords } from "@/components/xp/xp.words";
import { xpFactLine } from "./kind-meta";
import { xpPriceText, xpShortDay } from "./kind-view";
import { XP_KINDS } from "./kinds";
import { resolveXp, type XpSession } from "./session";

// The rides in the site's search (the owner's pick 4, 2026-12-30): one entry for each kind every visitor may see
// (lib/xp/kinds.ts `public`) that has a date ahead, or runs weekly and is between two (lib/xp/weekly.ts), with its next date
// and its price. The answers are the same for everyone, so the sessions given are the ones a visitor who is not signed in is
// listed (lib/xp/load.ts loadXpAnyone): never a kind kept for members or for a tag's holders. Plain logic, so it can be tested.

/** What else people type for a kind, in English and Arabic; its names, place and weekdays are added from its dates. */
const WORDS: Partial<Record<RideKind, string>> = {
  jcc: "bike night nights evening circuit corniche jcc f1 track rent rental ride ليلة ليالي مساء مسائية حلبة كورنيش تأجير دراجة جولة",
  saturday: "social community group ride bike morning breakfast مجتمع جولة جماعية دراجة فطور",
  fri: "friday group ride bike الجمعة جولة جماعية دراجة",
  swim: "swim swimming pool triathlon سباحة مسبح ترايثلون",
  yoga: "yoga stretch class يوغا تمدد",
  workshop: "t100 triathlon training prep ترايثلون تدريب",
  t100r: "t100 triathlon race sprint relay run ترايثلون سباق جري",
  ktri: "kaust triathlon race ترايثلون كاوست سباق",
  runher: "run running women race جري ركض نساء",
  defe5k: "run running 5k race جري ركض سباق",
  vlap: "race circuit سباق حلبة",
  arena: "fitness race hybrid لياقة سباق",
  blood: "donate donation تبرع دم",
};

const weekday = (date: string, locale: string) => {
  try { return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`)); } catch { return ""; }
};

/** `names`: each kind's name in the page's language ("" for one it does not name); `also`: its names in English and Arabic;
 *  `weekly`: the kinds that ran weekly until lately and have no date now; `today`: Riyadh's day. The soonest first. */
export function xpSearchRides(o: { sessions: readonly XpSession[]; weekly: ReadonlySet<string>; names: Record<RideKind, string>; also: (kind: RideKind) => string; locale: string; today: string; words: XpWords }): SearchItem[] {
  const rows = XP_KINDS.filter((k) => k.public && o.names[k.kind]).flatMap((k) => {
    const at = resolveXp(o.sessions, k.slug)!, s = at.next ?? at.dates[0] ?? null;
    if (!s && !o.weekly.has(k.kind)) return [];
    const days = [...new Set(at.dates.map((x) => x.date))];
    const item: SearchItem = {
      // an event is known by its own title, never by the word Event
      title: k.kind === "event" && s ? s.name : o.names[k.kind],
      text: s ? xpFactLine([xpShortDay(s.date, o.locale, o.today), membersOnlyDate(s) ? o.words.members : "", xpPriceText(s, o.words, o.locale)]) : "",
      href: `/experiences/${k.slug}`,
      words: [o.also(k.kind), WORDS[k.kind] ?? "", ...new Set(at.dates.flatMap((x) => [x.name, x.place && !x.place.meet ? x.place.name : ""])),
        ...new Set(days.flatMap((d) => ["en", "ar", o.locale].map((l) => weekday(d, l))))].filter(Boolean).join(" "),
      first: true,
    };
    return [{ item, date: s?.date ?? "9999" }];
  });
  return rows.sort((a, b) => a.date.localeCompare(b.date)).map((r) => r.item);
}

/** The prices in one line, from the rides that say one: "Open Sports Day from SAR 57.50 per bike · ...". */
export function xpSearchPrices(o: Pick<Parameters<typeof xpSearchRides>[0], "sessions" | "names" | "locale" | "words">): string {
  return xpFactLine(XP_KINDS.filter((k) => k.public && o.names[k.kind]).map((k) => {
    const s = o.sessions.find((x) => x.slug === k.slug && x.priceFrom != null);
    return s ? `${k.kind === "event" ? s.name : o.names[k.kind]} ${xpPriceText(s, o.words, o.locale)}` : "";
  }));
}
