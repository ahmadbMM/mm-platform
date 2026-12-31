import PublicHours from "./PublicHours";
import type { ReactNode } from "react";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter, { type FooterContent } from "@/components/site/SiteFooter";
import PreviewBarNow from "@/components/site/PreviewBarNow";
import RainBand from "@/components/site/RainBand";
import { localeInfo } from "@/i18n/locales";
import { BOOKING_URL, STORE_CART_URL } from "@/lib/links";
import { loadSiteContent } from "@/lib/site";
import { storeOpen } from "@/lib/store-core";
import { waHref, waNumber } from "@/lib/store-sections";
import { serverLocalize } from "@/i18n/dicts";
import { T as SHOP } from "@/components/site/shop.text";
import { holidaysOf } from "@/lib/store-hours";
import { SUPPORT_HOURS_META } from "@/lib/support-hours";
import "@/components/site/site.css";

// The frame every inner page shares: header, the page, footer, and the staff preview bar.
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");

export function footerFrom(site: Record<string, Sec>): FooterContent {
  const c = site.contact, f = site.footer;
  const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);
  const links = (v: unknown) => list(v).map((l) => ({ label: S(l.label), href: S(l.href) }));
  return {
    contact: { address: S(c.address), mapsHref: S(c.mapsHref), jccName: S(c.jccName), jccAddress: S(c.jccAddress), jccHref: S(c.jccHref), jccHoursText: S(c.jccHoursText), email: S(c.email), phone: S(c.phone), supportPhone: S(c.supportPhone), communityPhone: S(c.communityPhone), hoursText: S(c.hoursText), holidays: holidaysOf(c) },
    social: Object.fromEntries(Object.entries(site.social).map(([k, x]) => [k, S(x)])),
    legal: { company: S(site.legal.company), vat: S(site.legal.vat), cr: S(site.legal.cr), legalName: S(site.legal.legalName), unified: S(site.legal.unified), address: S(site.legal.address) },
    // item for item, an empty one too: the footer matches them against the same list in English (lib/policies.ts keptTrust)
    trust: list(f.trust).map((t) => S(t.text)),
    columns: [
      { title: S(f.shopTitle), links: links(f.shop) },
      { title: S(f.exploreTitle), links: links(f.explore) },
      { title: S(f.companyTitle), links: links(f.company) },
    ],
  };
}

/** What the header needs from the site's settings (Website > Whole site): its words and the
 *  addresses staff set, else the site's own. */
export function navFrom(site: Record<string, Sec>): { labels: Record<string, string>; booking: string; cart: string; whatsapp: string } {
  const links = site.links ?? {};
  const phone = S(site.contact?.phone).replace(/\D/g, "");
  return {
    labels: Object.fromEntries(Object.entries(site.menu ?? {}).map(([k, v]) => [k, S(v)])),
    booking: S(links.booking) || BOOKING_URL,
    cart: S(links.cart) || STORE_CART_URL,
    whatsapp: S(site.social?.whatsapp) || (phone ? `https://wa.me/${phone}` : ""), // the footer's, else the phone's own, as the Help page
  };
}

/** staging (B01-D): the Shop menu's Trade in row, a WhatsApp chat with the store as a bike page's trade-in row opens
 *  (lib/store-sections.ts waNumber), its first message written; "" while the site has no WhatsApp number. */
export function tradeHref(site: Record<string, Sec>, locale: string): string {
  const wa = waNumber(site);
  return wa ? waHref(wa, serverLocalize(SHOP, locale).tradeMsg) : "";
}

/** `hidden`: the pages staff have not switched on, left out of the header and footer. `plain`: every page where
 *  nothing is sold - a registration form's, a ride's, the account's (sign-in, Forgot password, the live map, Results), feedback, a
 *  survey, the 404 - has no store cart in the header and a footer without the store's payment marks, returns and links (the owner,
 *  2026-12-25 and 30: a ride is paid at the booth). Home, Merch, Help and the pages about the company keep both.
 *  `hours`: the footer's store hours on a page that reads the account (StoreHours.tsx); absent, the everyday ones. */
export default async function PageShell({ locale, site, preview, hidden = [], plain = false, hours, children }: { locale: string; site: Record<string, Sec>; preview: boolean; hidden?: string[]; plain?: boolean; hours?: ReactNode; children: ReactNode }) {
  const shop = storeOpen(await loadSiteContent());
  const trade = shop ? tradeHref(site, locale) : "";
  return (
    <div className="mm-site" dir={localeInfo(locale).dir}>
      {/* for the sign-in's Forgot password, wherever on the site it opens; nothing while staff have set no hours */}
      {S(site.contact?.supportHours) && <meta name={SUPPORT_HOURS_META} content={S(site.contact?.supportHours)} />}
      <SiteNav locale={locale} hidden={hidden} {...navFrom(site)} shop={shop} noCart={plain} trade={trade} />
      <main id="mm-main" style={{ paddingTop: 52 }}><RainBand />{children}</main>
      <SiteFooter locale={locale} c={footerFrom(site)} hidden={hidden} booking={navFrom(site).booking} slim={plain} hours={hours ?? (S(site.contact?.hoursRam) ? <PublicHours hours={S(site.contact?.hoursText)} ram={S(site.contact?.hoursRam)} /> : undefined)} />
      {preview && <PreviewBarNow locale={locale} />}
    </div>
  );
}
