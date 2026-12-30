import { Fragment, type CSSProperties } from "react";
import "./coming-up.css";
import ComingUpList from "./ComingUpList";
import { KindIcon } from "@/components/experiences/KindArt";
import { xpAppHomeWords } from "@/components/xp/XpAppHome.words";
import { xpWords } from "@/components/xp/xp.words";
import { intlOf } from "@/i18n/locales";
import { fmtSar } from "@/lib/fill";
import { localHref } from "@/lib/links";
import { xpBookHref } from "@/lib/xp-list";
import { xpOver } from "@/lib/xp/coming-up";
import { xpKindFor } from "@/lib/xp/kinds";
import { xpTime, type XpSession } from "@/lib/xp/session";
import { xpWhen } from "@/lib/xp/when";

// Coming up, right under the headline (the owner's pick 3, 2026-12-30: rides before bikes for sale): the next three dates
// anyone can book, from Experiences' own data by its own rule (lib/xp/coming-up.ts). Each says its day, its name, its hours
// and its price as Experiences does, and has Book; the rest of the row opens the date's page. No places left, no status.
function dayBlock(date: string, locale: string): { wd: string; dn: string } {
  const d = new Date(`${date}T12:00:00Z`), f = (o: Intl.DateTimeFormatOptions) => { try { return new Intl.DateTimeFormat(locale === "en" ? "en-US" : intlOf(locale), { ...o, timeZone: "UTC" }).format(d); } catch { return ""; } };
  return { wd: f({ weekday: "short" }), dn: f({ day: "numeric" }) || date.slice(8) };
}

export default function ComingUp({ locale, sessions, today }: { locale: string; sessions: readonly XpSession[]; today: string }) {
  if (!sessions.length) return null;
  const w = xpWords(locale);
  const items = sessions.map((s) => {
    const { wd, dn } = dayBlock(s.date, locale), when = xpWhen(s, locale, today, w.day);
    const price = s.free ? w.free : s.priceFrom == null ? "" : (s.from ? w.price.from : "{0}").replace("{0}", fmtSar(s.priceFrom, locale));
    const line = [xpTime(s, locale), s.gender && s.gender !== "mixed" ? w.gender[s.gender] : ""].filter(Boolean);
    return {
      id: s.id, until: xpOver(s),
      row: (
        <li className="hm-up-d" style={{ "--hm-up-k": xpKindFor(s.kind).color } as CSSProperties} data-session={s.id}>
          <span className="hm-up-day"><span>{wd}</span><b>{dn}</b></span>
          <span className="hm-up-c">
            <a className="hm-up-t" href={localHref(s.href, locale)} aria-label={`${s.name} · ${when}`}><KindIcon kind={s.kind} size={18} /><bdi>{s.name}</bdi></a>
            {line.length > 0 && <span className="hm-up-s">{line.map((x, i) => <Fragment key={i}>{i > 0 && " "}<span><bdi>{x}</bdi></span></Fragment>)}</span>}
            {price && <span className="hm-up-p"><bdi>{price}</bdi></span>}
          </span>
          <a className="hm-up-go" href={localHref(xpBookHref(s), locale)} aria-label={`${w.book} · ${s.name} · ${when}`}>{w.book}</a>
        </li>
      ),
    };
  });
  return <ComingUpList title={xpAppHomeWords(locale).up} items={items} />;
}
