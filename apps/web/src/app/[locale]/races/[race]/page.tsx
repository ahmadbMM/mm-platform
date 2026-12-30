import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageShell from "@/components/site/PageShell";
import "@/components/pages/pages.css";
import { rrWords, sportName } from "@/components/results/ResultsRework.words";
import { racesSchema } from "@/content/pages/races";
import { siteSchema } from "@/content/pages/site";
import { serverL } from "@/i18n/dicts";
import { asLocale, resolvePage } from "@/lib/content";
import { fill } from "@/lib/fill";
import { bg } from "@/lib/img";
import { localHref } from "@/lib/links";
import { openDates } from "@/lib/next-date";
import { pageState } from "@/lib/page-state";
import { loadRaces, raceCity, raceDay, raceIdOf, raceName, racePath } from "@/lib/races";
import { SPORTS, resultHref, type Sport } from "@/lib/results";
import { loadRides } from "@/lib/rides";
import { pageMeta, SITE_NAME } from "@/lib/seo";

// micromobility.sa/races/7-build-up-race: one past race, for whoever searches for it later (lib/races.ts). Its results stay
// behind the sign-in: "See your result" opens them there. The course's picture is staff's (Website > Past races).

type Params = Promise<{ locale: string; race: string }>;
async function raceOf(params: Params) {
  const { locale, race } = await params, id = raceIdOf(race);
  return { locale, r: id === null ? null : (await loadRaces()).find((x) => x.id === id) ?? null };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, r } = await raceOf(params);
  if (!r) return {};
  const { closed } = await pageState();
  const facts = [raceDay(r.date, locale), raceCity(r, locale), ...r.distances.map((d) => (locale === "ar" && d.ar) || d.en || d.ar)];
  return pageMeta({ path: racePath(r), locale, title: `${raceName(r, locale)} · ${SITE_NAME}`, description: facts.filter(Boolean).join(" · "), closed });
}

export default async function RacePage({ params }: { params: Params }) {
  const { locale, r } = await raceOf(params);
  if (!r) notFound();
  const tx = serverL(locale), L = asLocale(locale);
  const { content, previewing, hidden } = await pageState();
  const site = resolvePage(siteSchema, content, L);
  const own = resolvePage(racesSchema, content, L).list.items.find((x) => x.race === r.id);
  const next = r.kind && !hidden.includes("experiences") ? openDates(await loadRides(), content).find((d) => d.session.kind === r.kind) : undefined;
  const sport = (SPORTS as readonly string[]).includes(r.sport) && r.sport !== "other" ? sportName(r.sport as Sport, rrWords(locale)) : "";
  const facts = [
    [tx("Date", "التاريخ"), raceDay(r.date, locale)],
    [tx("Place", "المكان"), own?.place || raceCity(r, locale)],
    [tx("Distances", "المسافات"), r.distances.map((d) => (locale === "ar" && d.ar) || d.en || d.ar).join(" · ")],
  ].filter(([, v]) => v);
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
      <div className="pg">
        {sport && <p className="pg-eyebrow">{sport}</p>}
        <h1><bdi>{raceName(r, locale)}</bdi></h1>
        <dl className="pg-race-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><bdi>{v}</bdi></dd></div>)}</dl>
        {own?.course && <img className="pg-race-course" src={bg(own.course)} alt={tx("The course", "المسار")} />}
        <div className="pg-race-go">
          <a className="pg-btn" href={localHref(resultHref(r.id), locale)}>{tx("See your result", "عرض النتيجة")}</a>
          {next && <a className="pg-btn line" href={localHref(next.href, locale)}>{fill(tx("Next date: {day}", "الموعد القادم: {day}"), { day: raceDay(next.date, locale) })}</a>}
        </div>
      </div>
    </PageShell>
  );
}
