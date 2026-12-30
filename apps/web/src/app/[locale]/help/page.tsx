import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { searchTitle } from "@/lib/search-title";
import { helpAnswerIds } from "@/lib/help-links";
import PageShell from "@/components/site/PageShell";
import JsonLd from "@/components/site/JsonLd";
import { faqData } from "@/lib/structured-data";
import HelpBody, { type HelpTab } from "@/components/help/HelpBody";
import "@/components/help/help.css";
import "@/components/site/message-form.css";
import { HELP_TOPICS, helpAnchor, helpSchema } from "@/content/pages/help";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { pageState } from "@/lib/page-state";
import { serverL } from "@/i18n/dicts";
import { riyadhClock } from "@/lib/workshop-days";
import { weatherAnswers, withMore } from "@/lib/xp/weather-answers";

// micromobility.sa/help - answers, WhatsApp and a call, and a message form whose messages land in
// the staff page (Messages).
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const { content, closed } = await pageState("help");
  const h = resolvePage(helpSchema, content, asLocale(locale));
  return pageMeta({ path: "/help", locale, ...searchTitle(content, locale, "help", `${S(h.intro.eyebrow)} · ${SITE_NAME}`), description: S(h.intro.text), closed });
}

export default async function HelpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const L = asLocale(locale);
  const { content, previewing, hidden, closed } = await pageState("help");
  const site = resolvePage(siteSchema, content, L);
  const h = resolvePage(helpSchema, content, L);
  const tx = serverL(locale);
  const qas = (v: unknown) => list(v).map((x) => ({ q: S(x.q), a: S(x.a) }));
  const english = resolvePage(helpSchema, content, "en").topics as Sec;
  // the weather's questions, one text here and on every outdoor ride, once staff have answered them (the owner, 2026-12-30)
  const wx = weatherAnswers(content, L, riyadhClock(new Date()).slice(0, 10)).map((x, i) => ({ ...x, id: `weather-${i + 1}` }));
  const tabs: HelpTab[] = HELP_TOPICS.map((id) => {
    const en = qas(english[id]), ids = helpAnswerIds(en);
    return {
    id, label: S(h.topics[`${id}Tab`]),
    items: withMore<HelpTab["items"][number]>(qas(h.topics[id]).map((x, i) => ({ ...x, id: ids[i], anchor: helpAnchor(en[i]?.q ?? "") })).filter((x) => x.q && x.a), id === "rides" ? wx : []),
    };
  }).filter((x) => x.items.length > 0);
  const phone = S(site.contact.phone).replace(/[^\d+]/g, "");
  const wa = S(site.social.whatsapp) || (phone ? `https://wa.me/${phone.replace(/\D/g, "")}` : "");
  // the answers for search engines (FAQPage), while the page is open to them
  const faq = closed ? null : faqData(tabs.flatMap((x) => x.items));
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
      <section className="hp">
        {faq && <JsonLd data={faq} />}
        <div className="hp-ghost" aria-hidden="true">{tx("SUPPORT", "الدعم")}</div>
        <p className="hp-eyebrow">{S(h.intro.eyebrow)}</p>
        <h1>{S(h.intro.title)}</h1>
        <p className="hp-lead">{S(h.intro.text)}</p>
        <HelpBody
          locale={locale}
          tabs={tabs}
          mapWord={tx("Map", "الخريطة")}
          form={{ title: S(h.contact.formTitle), text: S(h.contact.formText), button: S(h.contact.button), doneTitle: S(h.contact.doneTitle), doneText: S(h.contact.doneText) }}
        />
        {(wa || phone) && (
          <div className="hp-cta">
            <div>
              <h3>{S(h.contact.ctaTitle)}</h3>
              <p>{S(h.contact.ctaText)}</p>
            </div>
            <div className="hp-cta-btns">
              {wa && <a className="wa" href={wa} target="_blank" rel="noopener noreferrer">{tx("WhatsApp us", "واتساب")}</a>}
              {phone && <a className="call" href={`tel:${phone}`}>{tx("Call us", "الاتصال بنا")}</a>}
            </div>
          </div>
        )}
      </section>
    </PageShell>
  );
}
