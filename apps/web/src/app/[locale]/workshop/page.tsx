import type { Metadata } from "next";
import { searchTitle } from "@/lib/search-title";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import WorkshopForm, { type Service } from "@/components/workshop/WorkshopForm";
import WorkshopTrack from "@/components/workshop/WorkshopTrack";
import "@/components/workshop/workshop.css";
import { siteSchema } from "@/content/pages/site";
import { workshopSchema } from "@/content/pages/workshop";
import { asLocale, resolvePage } from "@/lib/content";
import { pageState } from "@/lib/page-state";
import { payReady } from "@/lib/pay/config";
import { paySettings } from "@/lib/pay/settings";
import { slugId } from "@/lib/slug";
import { riyadhClock } from "@/lib/workshop-days";
import { DATE_STYLES, datePattern } from "@/lib/date-pattern";
import { bg } from "@/lib/img";
import { serverLocalize } from "@/i18n/dicts";
import { T as B4 } from "@/components/store/sx-B4.text";
import HolidayHours from "@/components/site/HolidayHours";
import { holidaysOf, hoursOf } from "@/lib/store-hours";

// micromobility.sa/workshop - a service request, received by the staff page (Workshop section).
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const N = (v: unknown) => (typeof v === "number" ? v : 0);
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);
const slug = (s: string, i: number) => slugId(s, `service-${i + 1}`);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const { content, closed } = await pageState("workshop");
  const w = resolvePage(workshopSchema, content, asLocale(locale));
  return pageMeta({ path: "/workshop", locale, ...searchTitle(content, locale, "workshop", `${S(w.intro.title).replace(/[.。।۔!]\s*$/, "")} · ${SITE_NAME}`), description: S(w.intro.text), closed, image: S(w.intro.image) || undefined });
}

export default async function WorkshopPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale } = await params;
  // ?checkup=MM-1234: the free first check-up of a bike the store sold (N12, builder B4; the order's page links here). It
  // is offered first, at no charge, and the notes name the order; the workshop checks the order when it confirms.
  const cq = (await searchParams).checkup;
  const checkup = typeof cq === "string" && /^MM-\d{1,9}$/.test(cq) ? cq : null;
  const cw = serverLocalize(B4, locale);
  const L = asLocale(locale);
  const { content, previewing, hidden } = await pageState("workshop");
  const site = resolvePage(siteSchema, content, L);
  const w = resolvePage(workshopSchema, content, L);
  // Service ids come from the English names so the staff page's list reads the same whatever
  // language the customer used.
  const enNames = resolvePage(workshopSchema, content, "en");
  const services: Service[] = list(w.services.items).map((s, i) => ({
    id: slug(S(list(enNames.services.items)[i]?.name), i), pos: i + 1, name: S(s.name), sub: S(s.sub), price: N(s.price), mins: N(s.mins),
    includes: S(s.includes).split("\n").map((x) => x.trim()).filter(Boolean),
  })).filter((s) => s.name);
  if (checkup) services.unshift({ id: "free-checkup", pos: 0, name: cw.checkupName, sub: checkup, price: 0, mins: 0, includes: [] });
  const parts = list(w.services.parts).map((p, i) => ({ id: slug(S(list(enNames.services.parts)[i]?.label), i).replace(/^service-/, "part-"), label: S(p.label), price: N(p.price) })).filter((p) => p.label);
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
      <section className="ws-grid">
        <div className="ws-intro">
          <span className="ws-eyebrow">{S(w.intro.eyebrow)}</span>
          <h1>{S(w.intro.title)}</h1>
          <p className="ws-lead">{S(w.intro.text)}</p>
          <ul className="ws-features">{list(w.intro.features).map((f, i) => S(f.label) && <li key={i}>{S(f.label)}</li>)}</ul>
          <div className="ws-photo" style={{ backgroundImage: `linear-gradient(to top,rgba(0,0,0,.55),transparent),url('${bg(S(w.intro.image))}')` }}>
            <div><strong>{S(w.intro.locTitle)}</strong><span>{S(site.contact.hoursText)}<HolidayHours locale={locale} holidays={holidaysOf(site.contact)} /></span></div>
          </div>
        </div>
        <WorkshopForm
          locale={locale}
          formTitle={S(w.booking.formTitle)} formSub={S(w.booking.formSub)}
          services={services}
          symptoms={list(w.services.symptoms).map((s) => ({ label: S(s.label), service: N(s.service) })).filter((s) => s.label)}
          parts={parts}
          wait={w.booking.wait === true} pickup={w.booking.pickup === true} pickupFee={N(w.booking.pickupFee)}
          now={riyadhClock(new Date())} days={N(w.booking.days) || 7}
          times={list(w.booking.times).map((x) => S(x.time)).filter((x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)).sort()}
          hours={hoursOf(site.contact)}
          dayFmt={datePattern(locale, DATE_STYLES.workshopDay)}
          doneTitle={S(w.booking.doneTitle)} doneText={S(w.booking.doneText)}
          startNotes={checkup ? cw.checkupNote(checkup) : undefined}
        />
        <WorkshopTrack locale={locale} whenFmt={datePattern(locale, DATE_STYLES.booked)} payOpen={paySettings(content).enabled && payReady()} />
      </section>
    </PageShell>
  );
}
