import type { Metadata } from "next";
import { searchTitle } from "@/lib/search-title";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import BusinessBody, { type BizLogo, type BizService } from "@/components/business/BusinessBody";
import { LOGO_SIZES } from "@/components/business/logo-sizes";
import "@/components/business/business.css";
import "@/components/site/message-form.css";
import { businessSchema } from "@/content/pages/business";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { pageState } from "@/lib/page-state";
import { slugId } from "@/lib/slug";
import { waWith } from "@/lib/wa";
import { HOST_TAB } from "@/lib/links";
import { serverL } from "@/i18n/dicts";
import { ArrowIcon } from "@/components/site/Icons";

// micromobility.sa/business - what we do for companies; enquiries land in the staff page (Messages).
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);
const lines = (v: unknown) => S(v).split("\n").map((x) => x.trim()).filter(Boolean);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const { content, closed } = await pageState("business");
  const b = resolvePage(businessSchema, content, asLocale(locale));
  return pageMeta({ path: "/business", locale, ...searchTitle(content, locale, "business", `${S(b.hero.eyebrow)} · ${SITE_NAME}`), description: S(b.hero.text), closed, image: list(b.services.items).map((s) => S(s.image)).find(Boolean) }) // the first service's photo on a shared link;
}

export default async function BusinessPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const L = asLocale(locale);
  const { content, previewing, hidden } = await pageState("business");
  const site = resolvePage(siteSchema, content, L);
  const b = resolvePage(businessSchema, content, L);
  const tx = serverL(locale);
  const en = resolvePage(businessSchema, content, "en");
  const services: BizService[] = list(b.services.items).map((s, i) => ({
    id: slugId(S(list(en.services.items)[i]?.tab), `service-${i + 1}`), tab: S(s.tab), image: S(s.image), title: S(s.title), text: S(s.text), points: lines(s.points),
  })).filter((s) => s.tab && s.title);
  // "Host a breakfast", once staff have written what a host gives and what it gets
  const gives = lines(b.host.gives), gets = lines(b.host.gets), phone = S(b.host.phone).replace(/\D/g, "");
  if (gives.length && gets.length) {
    const wa = phone ? `https://wa.me/${phone}` : S(site.social.whatsapp);
    services.push({
      id: HOST_TAB, tab: S(b.host.tab), image: S(b.host.image), title: S(b.host.title), text: "", points: [],
      groups: [{ title: tx("What a host gives", "ما يقدمه المضيف"), points: gives }, { title: tx("What a host gets", "ما يحصل عليه المضيف"), points: gets }],
      wa: wa ? { href: waWith(wa, tx("Hello, we would like to host the Saturday breakfast.", "مرحباً، نرغب في استضافة إفطار السبت.")), label: tx("Message us on WhatsApp", "مراسلتنا عبر واتساب") } : undefined,
    });
  }
  const logos = (v: unknown): BizLogo[] => list(v).map((x) => ({ name: S(x.name), logo: S(x.logo), size: LOGO_SIZES[S(x.logo)] })).filter((x) => x.name || x.logo);
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden}>
      <div className="bz">
        <section className="bz-hero">
          <img src="/site/logo-dark.webp" alt="MicroMobility" />
          <span className="bz-eyebrow">{S(b.hero.eyebrow)}</span>
          <h1>{S(b.hero.title)}</h1>
          <p>{S(b.hero.text)}</p>
          {/* The way to talk to the team from the first screen: the form sat 1,700 px down, and the
              top of the page had no button. */}
          <div className="bz-hero-btns">
            {S(b.form.button) && <a href="#enquiry" className="bz-btn">{S(b.form.button)} <ArrowIcon size={17} /></a>}
            {S(site.social.whatsapp) && (
              <a href={S(site.social.whatsapp)} className="bz-btn bz-btn-line" target="_blank" rel="noopener noreferrer">{tx("Message us on WhatsApp", "مراسلتنا عبر واتساب")}</a>
            )}
          </div>
        </section>
        <BusinessBody
          locale={locale}
          whatsapp={S(site.social.whatsapp)}
          services={services}
          highlights={list(b.highlights.items).map((h) => ({ value: S(h.value), label: S(h.label) })).filter((h) => h.value)}
          clientsTitle={S(b.logos.clientsTitle)} clients={logos(b.logos.clients)}
          partnersTitle={S(b.logos.partnersTitle)} partners={logos(b.logos.partners)}
          form={{ eyebrow: S(b.form.eyebrow), title: S(b.form.title), text: S(b.form.text), button: S(b.form.button), doneTitle: S(b.form.doneTitle), doneText: S(b.form.doneText) }}
        />
      </div>
    </PageShell>
  );
}
