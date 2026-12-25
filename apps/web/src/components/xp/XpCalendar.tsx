import type { CSSProperties } from "react";
import { Ic } from "@/components/experiences/BookIcons";
import { KindIcon } from "@/components/experiences/KindArt";
import { calLong, calTitle, calWeekdays } from "@/lib/reserve-calendar";
import { xpListHref, xpMonth } from "@/lib/xp-list";
import { xpKindFor } from "@/lib/xp/kinds";
import { XpDays, type XpRowsProps } from "./XpList";

// The calendar view of the list (/experiences?view=calendar, and /events: the owner's picks XB05-B and XL09-A,
// 2026-12-01): one month, weeks from Sunday with Friday and Saturday shaded as the weekend, each kind's icon in its
// colour on a day with sessions (2026-12-25: two at most, and a plus for more; one kind chosen, the day in its tint), a tick on a day the visitor is booked on, today ringed. A day with sessions is a link: picking
// it lists that day's sessions under the month, and picking it again lists the month's. No day is picked for the
// visitor (the owner's rule): until they pick one, every session of the month is listed there under its day. The arrows
// go to the month before or after that has sessions. Every choice is in the address (?month=, ?day=), so it all works
// without a script. Each day says itself in full to a screen reader: the date, its sessions' names, Booked on one the
// visitor holds.

export type XpCalendarProps = XpRowsProps & {
  /** The arrows' names, and Booked for a ticked day. */
  labels: { prev: string; next: string; booked: string; today: string };
  /** Said when the month has no session. */
  empty: string;
};

export default function XpCalendar({ labels, empty, ...p }: XpCalendarProps) {
  const { locale, q } = p;
  const m = xpMonth(p.sessions, p.today, { month: q.month, day: q.day });
  const to = (o: { month?: string | null; day?: string | null }) => xpListHref({ ...q, month: null, day: null, s: null, ...o });
  const arrow = (month: string | null, name: "back" | "go", label: string, cls: string) => (month
    ? <a className={`xpl-cal-nav ${cls}`} href={to({ month })} aria-label={label} data-xpl-soft=""><Ic name={name} size={18} /></a>
    : <span className={`xpl-cal-nav ${cls} off`} aria-hidden="true"><Ic name={name} size={18} /></span>);
  return (
    <div className="xpl-list xpl-calendar">
      <section className="xpl-cal" aria-labelledby="xpl-cal-t">
        <div className="xpl-cal-head">
          {arrow(m.prev, "back", labels.prev, "prev")}
          <h2 id="xpl-cal-t" className="xpl-cal-t">{calTitle(m.month, locale)}</h2>
          {arrow(m.next, "go", labels.next, "next")}
        </div>
        <div className="xpl-cal-grid">
          {calWeekdays(locale).map((w, i) => <span key={`w${i}`} className={`xpl-cal-dow${i >= 5 ? " we" : ""}`} aria-hidden="true">{w}</span>)}
          {Array.from({ length: m.lead }, (_, i) => <span key={`p${i}`} className="xpl-cal-pad" />)}
          {m.days.map((d) => {
            const one = q.kind && d.kinds[0] ? ({ "--xp-k": xpKindFor(d.kinds[0]).color } as CSSProperties) : undefined;
            const cls = `xpl-cal-day${d.weekend ? " we" : ""}${d.today ? " today" : ""}${d.past ? " past" : ""}`;
            if (!d.sessions.length) return <span key={d.date} className={cls}><span className="xpl-cal-n">{d.n}</span></span>;
            const on = d.date === m.day;
            const label = [calLong(d.date, locale), d.today ? labels.today : "", [...new Set(d.sessions.map((s) => s.name))].join(", "), d.booked ? labels.booked : ""].filter(Boolean).join(" · ");
            return (
              <a key={d.date} className={`${cls} has${one ? " one" : ""}${on ? " on" : ""}`} style={one} href={on ? to({ month: m.month }) : to({ day: d.date })} aria-label={label} aria-current={on ? "date" : undefined} data-day={d.date} data-xpl-soft="">
                <span className="xpl-cal-n">{d.n}</span>
                {!q.kind && (
                  <span className="xpl-cal-ics" aria-hidden="true">
                    {d.kinds.slice(0, d.kinds.length > 2 ? 1 : 2).map((k) => <i key={k} style={{ "--xp-k": xpKindFor(k).color } as CSSProperties}><KindIcon kind={k} size={15} /></i>)}
                    {d.kinds.length > 2 && <b>+</b>}
                  </span>
                )}
                {d.booked && <span className="xpl-cal-tick" aria-hidden="true"><Ic name="tick" size={11} /></span>}
              </a>
            );
          })}
        </div>
      </section>
      {m.shown.length > 0
        ? <XpDays {...p} sessions={m.shown} id="xpl-day" />
        : <p className="xp-line quiet xpl-empty">{empty}</p>}
    </div>
  );
}
