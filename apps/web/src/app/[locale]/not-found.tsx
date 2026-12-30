import { getLocale } from "next-intl/server";
import PageShell, { navFrom } from "@/components/site/PageShell";
import { SearchField } from "@/components/site/SiteSearch";
import "@/components/pages/pages.css";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { bookingLink, localHref } from "@/lib/links";
import { pageState } from "@/lib/page-state";
import { titleName } from "@/lib/seo";
import { stagingTitle } from "@/lib/staging";
import { serverL } from "@/i18n/dicts";

// The site's 404: an address with no page (the catch-all beside it), or an article or page that
// is gone. Kept out of search engines (Next adds the noindex to every 404 itself: a second robots
// tag here only repeated it). It offers the ways on (the owner's pick 110, 2026-12-30): Book a ride, Help, WhatsApp and the
// site's search; the way back to Home is the header's logo.
export default async function NotFound() {
  const locale = await getLocale();
  const tx = serverL(locale);
  const { content, previewing, hidden } = await pageState();
  const site = resolvePage(siteSchema, content, asLocale(locale));
  const S = (v: unknown) => (typeof v === "string" ? v : "");
  const nav = navFrom(site as Record<string, Record<string, unknown>>), phone = S(site.contact.phone).replace(/\D/g, "");
  const wa = S(site.social.whatsapp) || (phone ? `https://wa.me/${phone}` : "");
  const book = hidden.includes("experiences") ? bookingLink(nav.booking, locale) : localHref("/experiences", locale);
  const title = tx("Page not found", "الصفحة غير موجودة");
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden} plain>
      <title>{stagingTitle(`${title} · ${titleName(locale)}`)}</title>
      <div className="pg pg-missing">
        <p className="pg-eyebrow">404</p>
        <h1>{title}</h1>
        <p className="pg-lead">{tx("The page you're looking for doesn't exist or has moved.", "الصفحة التي تبحث عنها غير موجودة أو نُقلت.")}</p>
        <p className="pg-actions">
          <a className="pg-btn" href={book}>{tx("Book a ride", "حجز جولة")}</a>
          {!hidden.includes("help") && <a className="pg-btn line" href={localHref("/help", locale)}>{tx("Help", "المساعدة")}</a>}
          {wa && <a className="pg-btn line" href={wa} target="_blank" rel="noopener noreferrer">{tx("WhatsApp", "واتساب")}</a>}
        </p>
        <SearchField locale={locale} hidden={hidden} labels={nav.labels} />
      </div>
    </PageShell>
  );
}
