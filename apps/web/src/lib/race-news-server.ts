import { buBadge } from "@/content/rm10k-words";
import { T as RECORD } from "@/components/account/RideRecord.text";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { readBookings, rpcServer } from "./account";
import { firstNameOf } from "./share-picture";
import { accountName } from "./results-server";
import { badgeList, recordRows } from "./ride-record";
import { loadBadgeData, loadRecordSessions } from "./ride-record-data";
import { riyadhClock } from "./workshop-days";
import { loadXp } from "./xp/load";
import { xpShortDay } from "./xp/kind-view";
import { RACE_KINDS, type RaceMedal, type RaceNews, type RaceShow } from "./race-news";

// What the after-a-race pop-up needs that customer_race_news does not say (lib/race-news.ts): the medal's name in the
// page's language, whether a medal the database works out from the bookings is one this site counts too (a ride not marked
// paid earns none), the next race this account may book and the first name for the medal's picture.
type Session = { id: string; token: string };

async function counts(m: RaceMedal, s: Session): Promise<boolean> {
  if (m.given) return true;
  const [booked, badges, prof] = await Promise.all([
    readBookings(s), loadBadgeData({ ...s, name: "", email: "", phone: "" }), rpcServer<Record<string, unknown>[]>("customer_profile", { p_id: s.id, p_token: s.token }),
  ]);
  if (!booked) return false;
  const rows = recordRows(booked);
  const items = badgeList(rows, await loadRecordSessions(rows.map((r) => r.sessionId), s), badges, riyadhClock(new Date()).slice(0, 10), Array.isArray(prof.data) ? prof.data[0] ?? null : null);
  return items.some((x) => [x, ...(x.lv ?? [])].some((y) => y.slug === m.slug && y.on));
}

function named(m: RaceMedal, locale: string): RaceMedal {
  const own = m.slug === "rm_buildup" ? buBadge(serverL(locale)) : (serverLocalize(RECORD, locale).names as Record<string, readonly string[]>)[m.slug];
  return { ...m, name: String(own?.[0] || (locale === "ar" && m.nameAr) || m.name || m.slug) };
}

async function nextRace(locale: string): Promise<RaceShow["next"]> {
  try {
    const xp = await loadXp(locale);
    if (!xp || xp.closed || xp.hidden.includes("experiences")) return null;
    const s = xp.sessions.find((x) => RACE_KINDS.has(x.kind) && x.bookable && !x.held && (x.approval || x.status === "open" || x.status === "few"));
    return s ? { href: s.href, label: `${s.name} · ${xpShortDay(s.date, locale, xp.today)}` } : null;
  } catch { return null; }
}

/** The pop-up as the browser draws it, or null when there is nothing this site can stand behind. */
export async function raceShow(news: RaceNews, s: Session, locale: string): Promise<RaceShow | null> {
  let { medal, slugs } = news;
  if (medal && !(await counts(medal, s))) {
    if (news.why === "medal") return null;
    medal = null; slugs = [];
  }
  const [next, name] = await Promise.all([news.why === "all" ? null : nextRace(locale), medal ? accountName(s) : ""]);
  return { ...news, medal: medal && named(medal, locale), slugs, next, first: firstNameOf(name) };
}
