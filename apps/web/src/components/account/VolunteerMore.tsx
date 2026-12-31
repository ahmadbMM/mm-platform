import type { ReactNode } from "react";
import { fmtClock } from "@/lib/clock";
import { intlOf } from "@/i18n/locales";
import type { VolunteerMe } from "./VolunteerCard";
import { volunteerPageWords } from "./VolunteerPage.words";

// The rest of My Account's Volunteering page, under VolunteerCard: the booking app's own cards (its rider part `volun`,
// 2027-01-01) - the shifts ahead, the open opportunities, the hours badges, what each event gave, what a volunteer gets, how
// it works and the questions. volunteer_me's answer, and volunteer_opportunities' while something is open. No head counts.
type Event = { id: string; title?: string | null; date?: string | null; time?: string | null; location?: string | null };
export type VolunteerShift = Event & {
  status?: string; role?: string | null; cancelled?: boolean; meet_point?: string | null; meet_map?: string | null; bring?: string | null; provided?: string | null;
  reward?: { code: string; expires_at: string | null; used?: boolean } | null; cert?: { serial: string } | null;
};
export type VolunteerOpening = Event & {
  about?: string | null; roles?: string[] | null; role_needs?: { name?: string }[] | null; min_age?: number | null; signup_open?: boolean; gender?: string | null;
};

const PORTAL = "/api/account/volunteer-portal"; // its redirect keeps the fragment, so #o/<session> opens that opportunity
const SUPPORT = "https://wa.me/966579543997"; // the volunteer portal's own
const LADDER = [10, 25, 50, 100] as const; // the database's _vol_badges
const https = (u: unknown) => (typeof u === "string" && /^https:\/\/[^\s<>"]+$/.test(u) ? u : null);

export default function VolunteerMore({ me, open, locale, today, title }: { me: VolunteerMe; open: VolunteerOpening[] | null; locale: string; today: string; title: string }) {
  const t = volunteerPageWords(locale), hours = Math.round((Number(me.hours) || 0) * 100) / 100;
  if (!hours && !me.status && !(me.promote && Number(me.open_count) > 0)) return null; // a part-timer's page is the points alone
  const can = !["paused", "removed", "expired"].includes(me.status ?? "");
  const day = (d: string | null | undefined) => {
    const at = new Date(`${String(d ?? "").slice(0, 10)}T12:00:00Z`);
    return Number.isNaN(at.getTime()) ? "" : new Intl.DateTimeFormat(intlOf(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(at);
  };
  const put = (s: string, v: string | number) => s.replace("{0}", () => String(v));
  const mine = Array.isArray(me.mine) ? me.mine : [];
  const ahead = mine.filter((x) => ["accepted", "interested", "reserve"].includes(x.status ?? "") && !x.cancelled && String(x.date ?? "").slice(0, 10) >= today).reverse();
  const gave = mine.filter((x) => x.reward || x.cert), certs = mine.filter((x) => x.cert).length, had = new Set(mine.map((x) => x.id));
  const openings = Number(me.open_count) > 0 ? open?.filter((x) => x.signup_open !== false && !had.has(x.id)) ?? null : [];
  const say = me.status === "applied" && me.profile ? t.wait : me.status === "paused" ? t.paused : me.status === "expired" ? t.ended : "";
  const next = LADDER.find((n) => hours < n), badge = { 0: t.b0, 10: t.b10, 25: t.b25, 50: t.b50, 100: t.b100 };

  const card = (id: string, head: string, body: ReactNode) => (
    <section className="acm-card av" aria-labelledby={`av-${id}-h`} id={`av-${id}`}><h3 id={`av-${id}-h`}>{head}</h3>{body}</section>
  );
  const event = (x: Event) => (
    <><strong><bdi>{x.title || title}</bdi></strong>
      <span>{[day(x.date), /^\d{2}:\d{2}/.test(x.time ?? "") ? fmtClock(String(x.time).slice(0, 5), locale) : "", x.location ?? ""].filter(Boolean).join(" · ")}</span></>
  );
  const fact = (k: string, v: string | null | undefined) => (v ? <span>{k}: <bdi>{v}</bdi></span> : null);

  return (
    <>
      {(certs > 0 || Number(me.sessions) > 0 || me.first_on || say) && card("yours", t.yours, <>
        {(certs > 0 || Number(me.sessions) > 0) && <dl className="acm-nums">
          {Number(me.sessions) > 0 && <div><dt>{t.evN}</dt><dd>{me.sessions}</dd></div>}
          {certs > 0 && <div><dt>{t.cert}</dt><dd>{certs}</dd></div>}
        </dl>}
        {me.first_on && <p>{put(t.since, day(me.first_on))}</p>}
        {say && <p><strong>{say}</strong></p>}
      </>)}
      {ahead.length > 0 && card("up", t.up, <ul className="av-l">{ahead.map((x) => {
        const ok = x.status === "accepted", map = ok ? https(x.meet_map) : null;
        return <li key={x.id}>{event(x)}
          <span className={ok ? "av-ok" : "av-st"}>{ok ? t.ok : x.status === "reserve" ? t.res : t.sent}</span>
          {x.role && <span>{put(t.role, x.role)}</span>}
          {ok && <>{fact(t.meet, x.meet_point)}{fact(t.bring, x.bring)}{fact(t.prov, x.provided)}</>}
          {map && <a className="av-a" href={map} target="_blank" rel="noopener noreferrer">{t.map}</a>}</li>;
      })}</ul>)}
      {can && openings && card("opps", t.opps, openings.length ? <ul className="av-l">{openings.map((x) => {
        const roles = [...new Set([...(x.roles ?? []), ...(x.role_needs ?? []).map((r) => r?.name)].filter(Boolean))];
        return <li key={x.id}>{event(x)}
          {x.about && <span className="av-ab" dir="auto">{x.about}</span>}
          {roles.length > 0 && <span>{put(t.roles, roles.join(", "))}</span>}
          {Number(x.min_age) > 0 && <span>{put(t.age, Number(x.min_age))}</span>}
          {(x.gender === "female" || x.gender === "male") && <span>{x.gender === "female" ? t.women : t.men}</span>}
          <a className="ac-go ac-vol-go" href={`${PORTAL}#o/${encodeURIComponent(x.id)}`} rel="nofollow">{t.help}</a></li>;
      })}</ul> : <p>{t.none}</p>)}
      {hours > 0 && card("badges", t.badges, <>
        {next && <div className="ac-wp"><p className="av-bar"><strong>{badge[next]}</strong><span dir="ltr">{hours}/{next}</span></p>
          <progress max={next} value={hours} aria-label={`${badge[next]} · ${hours}/${next}`} /></div>}
        <ul className="av-b">{([0, ...LADDER] as const).filter((n) => hours >= n).map((n) => <li key={n}>{badge[n]}</li>)}</ul>
      </>)}
      {gave.length > 0 && card("gave", t.gave, <ul className="av-l">{gave.map((x) => {
        const r = x.reward, d = String(r?.expires_at ?? "").slice(0, 10);
        return <li key={x.id}><strong><bdi>{x.title || title}</bdi></strong><span>{day(x.date)}</span>
          {x.cert && <span>{put(t.certNo, x.cert.serial)}</span>}
          {r && <span>{put(t.free, r.code)} · {r.used ? t.used : d && d < today ? t.gone : put(t.useBy, day(d))}</span>}</li>;
      })}</ul>)}
      {can && <>
        {card("get", t.get, <ul className="av-g"><li>{t.g1}</li><li>{t.g2}</li>{!!me.points?.levels?.length && <li>{t.g3}</li>}<li>{t.g4}</li></ul>)}
        {card("how", t.how, <ol className="av-g">{[t.h1, t.h2, t.h3, t.h4, t.h5].map((x) => <li key={x}>{x}</li>)}</ol>)}
        {card("qs", t.qs, <>
          {[[t.q1, t.a1], [t.q2, t.a2], [t.q3, t.a3], [t.q4, t.a4]].map(([q, a]) => <details key={q} className="av-q"><summary>{q}</summary><p>{a}</p></details>)}
          <a className="av-a" href={SUPPORT} target="_blank" rel="noopener noreferrer">{t.ask}</a>
        </>)}
      </>}
    </>
  );
}
