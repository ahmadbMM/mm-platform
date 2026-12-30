import PublicHours from "./PublicHours";
import type { ReactNode } from "react";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter, { type FooterContent } from "@/components/site/SiteFooter";
import PreviewBarNow from "@/components/site/PreviewBarNow";
import RainBand from "@/components/site/RainBand";
import { localeInfo } from "@/i18n/locales";
import { BOOKING_URL, STORE_CART_URL } from "@/lib/links";
import { holidaysOf } from "@/lib/store-hours";
import "@/components/site/site.css";

// The frame every inner page shares: header, the page, footer, and the staff preview bar.
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");

export function footerFrom(site: Record<string, Sec>): FooterContent {
  const c = site.contact, f = site.footer;
  const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);
  const links = (v: unknown) => list(v).map((l) => ({ label: S(l.label), href: S(l.href) }));
  return {
    contact: { address: S(c.address), mapsHref: S(c.mapsHref), jccName: S(c.jccName), jccAddress: S(c.jccAddress), jccHref: S(c.jccHref), email: S(c.email), phone: S(c.phone), supportPhone: S(c.supportPhone), communityPhone: S(c.communityPhone), hoursText: S(c.hoursText), holidays: holidaysOf(c) },
    social: Object.fromEntries(Object.entries(site.social).map(([k, x]) => [k, S(x)])),
    legal: { company: S(site.legal.company), vat: S(site.legal.vat), cr: S(site.legal.cr), legalName: S(site.legal.legalName), unified: S(site.legal.unified), address: S(site.legal.address) },
    payments: list(f.payments).map((p) => ({ name: S(p.name), logo: S(p.logo) })),
    showroom: f.showroom === true,
    trust: list(f.trust).map((t) => S(t.text)).filter(Boolean),
    columns: [
      { title: S(f.shopTitle), links: links(f.shop) },
      { title: S(f.exploreTitle), links: links(f.explore) },
      { title: S(f.companyTitle), links: links(f.company) },
    ],
  };
}

/** What the header needs from the site's settings (Website > Whole site): its words and the
 *  addresses staff set, else the site's own. */
export function navFrom(site: Record<string, Sec>): { labels: Record<string, string>; booking: string; cart: string } {
  const links = site.links ?? {};
  return {
    labels: Object.fromEntries(Object.entries(site.menu ?? {}).map(([k, v]) => [k, S(v)])),
    booking: S(links.booking) || BOOKING_URL,
    cart: S(links.cart) || STORE_CART_URL,
  };
}

/** `hidden`: the pages staff have not switched on, left out of the header and footer. `plain`: a registration form's
 *  page and every page a ride is found and booked on - no store cart in the header and a footer without
 *  the store's payment marks, returns and links (a ride is paid at the booth).
 *  `hours`: the footer's store hours on a page that reads the account (StoreHours.tsx); absent, the everyday ones. */
export default function PageShell({ locale, site, preview, hidden = [], plain = false, hours, children }: { locale: string; site: Record<string, Sec>; preview: boolean; hidden?: string[]; plain?: boolean; hours?: ReactNode; children: ReactNode }) {
  return (
    <div className="mm-site" dir={localeInfo(locale).dir}>
      <SiteNav locale={locale} hidden={hidden} {...navFrom(site)} noCart={plain} />
      <main id="mm-main" style={{ paddingTop: 52 }}><RainBand />{children}</main>
      <SiteFooter locale={locale} c={footerFrom(site)} hidden={hidden} booking={navFrom(site).booking} slim={plain} hours={hours ?? (S(site.contact?.hoursRam) ? <PublicHours hours={S(site.contact?.hoursText)} ram={S(site.contact?.hoursRam)} /> : undefined)} />
      {preview && <PreviewBarNow locale={locale} />}
    </div>
  );
}
